import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { givenSourceFor } from '../points/points.constants';
import { PublicTalentsService, SLATE_SIZE, SPONSORED_FIRST_POSITION } from './public-talents.service';
import {
  FEATURE_MIN_AGE,
  FeaturePost,
  findEligiblePosts,
  needsGuardianBadge,
  publishedVideoWhere,
  readableAge,
} from './talent-eligibility.util';
import {
  defaultSource,
  inCooldown,
  isWeekStart,
  nextWeekStart,
  TalentSource,
  weekNumberOf,
  weekStartFor,
  weekStatus,
} from './talent-week.util';

const DAY = 24 * 60 * 60 * 1000;
export const COMMUNITY_WINDOW_MS = 7 * DAY;
export const NEW_ACCOUNT_MS = 7 * DAY;
export const CLUB_CAP = 2;
export const CONTEST_CAP = 2;
export const SCORE_PICKS = 6;
export const RISING_PICKS = 2;
const SHORTLIST_LIMIT = 30;
const CANDIDATE_LIMIT = 300;
export const FEATURE_ASK_TYPE = 'talents_feature_ask';

export type SlotType = 'organic' | 'editor_pick' | 'sponsored';

export interface ShortlistEntry {
  postId: string;
  username: string;
  mediaUrl: string;
  durationSeconds: number | null;
  score: number | null;
  why: string[];
  suggested: 'score' | 'rising' | null;
  velocitySpike: boolean;
  guardianApproved: boolean;
  contestName: string | null;
}

/** Interactions weighed against audience size, so small accounts can win. */
export function communityScore(
  n: { views: number; likers: number; commenters: number; saves: number; follows: number },
  followers: number,
): number {
  const raw = n.views + 3 * n.likers + 4 * n.commenters + 5 * n.saves + 6 * n.follows;
  return Math.round((raw * 100) / Math.sqrt(followers + 10)) / 10;
}

/** 20 or more interactions with 60% of them inside one hour: worth a human look. */
export function hasVelocitySpike(times: Date[]): boolean {
  if (times.length < 20) return false;
  const sorted = times.map((t) => t.getTime()).sort((a, b) => a - b);
  let start = 0;
  let most = 0;
  for (let end = 0; end < sorted.length; end += 1) {
    while (sorted[end] - sorted[start] > 60 * 60 * 1000) start += 1;
    most = Math.max(most, end - start + 1);
  }
  return most / sorted.length >= 0.6;
}

interface SlotRef {
  authorId: string;
  clubId: string | null;
  contestId: string | null;
}

const clubOf = (p: FeaturePost) => p.author.representedClubId ?? p.author.clubAffiliationId ?? null;
const refOf = (p: FeaturePost): SlotRef => ({
  authorId: p.authorId,
  clubId: clubOf(p),
  contestId: p.contestEntry?.cycleId ?? null,
});

/** Why `next` cannot join `chosen`, or null when it can. The club is never named. */
export function capProblem(source: TalentSource, chosen: SlotRef[], next: SlotRef): string | null {
  if (chosen.some((c) => c.authorId === next.authorId)) return 'This player already has a clip in this week.';
  if (source === 'community' && next.clubId && chosen.filter((c) => c.clubId === next.clubId).length >= CLUB_CAP) {
    return 'This clip would break the two-per-club limit.';
  }
  if (source === 'contest' && next.contestId && chosen.filter((c) => c.contestId === next.contestId).length >= CONTEST_CAP) {
    return 'There are already two clips from this contest.';
  }
  return null;
}

type WeekRow = Prisma.TalentWeekGetPayload<{ include: { items: true } }>;

@Injectable()
export class TalentsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    private readonly actionLog: AdminActionLogService,
    private readonly publicTalents: PublicTalentsService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  // ---- reads --------------------------------------------------------------

  /** The current week, the next three, and every earlier week that has a slate. */
  async listWeeks() {
    const now = this.clock.now();
    const upcoming = [weekStartFor(now)];
    while (upcoming.length < 4) upcoming.push(nextWeekStart(upcoming[upcoming.length - 1]));
    const rows = await this.prisma.talentWeek.findMany({
      orderBy: { weekStart: 'desc' },
      take: 52,
      include: { items: true },
    });
    const byStart = new Map(rows.map((r) => [r.weekStart, r]));
    const starts = [...new Set([...upcoming, ...rows.map((r) => r.weekStart)])].sort().reverse();
    return {
      weeks: starts.map((weekStart) => {
        const row = byStart.get(weekStart);
        return {
          ...this.summary(weekStart, row ?? null, now),
          filled: row ? row.items.filter((i) => !i.pulledAt).length : 0,
          slots: SLATE_SIZE,
        };
      }),
    };
  }

  async getWeek(weekStart: string) {
    const now = this.clock.now();
    const row = await this.findWeek(weekStart);
    const active = this.activeItems(row);
    const postIds = active.map((i) => i.postId);
    const [eligible, posts] = await Promise.all([
      findEligiblePosts(this.prisma, this.dobEncryption, now, { id: { in: postIds } }),
      // For clips that stopped qualifying: just enough to name the slot.
      this.prisma.post.findMany({
        where: { id: { in: postIds } },
        select: {
          id: true,
          author: { select: { username: true } },
          media: { where: publishedVideoWhere(), take: 1, select: { publicUrl: true } },
          contestEntry: { select: { cycle: { select: { title: true } } } },
        },
      }),
    ]);
    const eligibleById = new Map(eligible.map((p) => [p.id, p]));
    const postById = new Map(posts.map((p) => [p.id, p]));
    return {
      ...this.summary(weekStart, row, now),
      slots: SLATE_SIZE,
      items: active.map((item) => {
        const post = postById.get(item.postId);
        const ok = eligibleById.get(item.postId);
        return {
          id: item.id,
          postId: item.postId,
          position: item.position,
          headline: item.headline,
          slotType: item.slotType,
          sponsorName: item.sponsorName,
          username: post?.author.username ?? '',
          mediaUrl: ok?.media[0]?.publicUrl ?? null,
          qualifies: !!ok,
          guardianApproved: ok ? needsGuardianBadge(ok, this.dobEncryption, now) : false,
          contestName: row?.source === 'contest' ? (post?.contestEntry?.cycle.title ?? null) : null,
        };
      }),
    };
  }

  /** Suggestions only. Nothing here reaches the public without a person adding and publishing it. */
  async shortlist(weekStart: string): Promise<{ source: TalentSource; entries: ShortlistEntry[] }> {
    const now = this.clock.now();
    const row = await this.findWeek(weekStart);
    const source = this.sourceOf(weekStart, row);
    const { posts, chosen, featuredBefore } = await this.pool(weekStart, row, source, now);
    const available = posts.filter((p) => !capProblem(source, chosen, refOf(p)));
    const entries =
      source === 'community'
        ? await this.rankCommunity(available, featuredBefore, now)
        : this.rankContest(available, chosen, now);
    return { source, entries: entries.slice(0, SHORTLIST_LIMIT) };
  }

  // ---- writes -------------------------------------------------------------

  async setSource(adminId: string, weekStart: string, source: TalentSource) {
    const now = this.clock.now();
    const row = await this.editableWeek(weekStart, now);
    if (row && this.activeItems(row).length > 0) {
      throw new ConflictException('Remove the clips before changing the source.');
    }
    // Every write below and its audit row are one transaction.
    await this.prisma.$transaction(async (tx) => {
      await tx.talentWeek.upsert({
        where: { weekStart },
        create: { weekStart, source },
        update: { source },
      });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_WEEK_SOURCE_SET, weekStart, source, tx);
    });
    return this.getWeek(weekStart);
  }

  async addItem(
    adminId: string,
    weekStart: string,
    input: { postId: string; headline: string; slotType?: SlotType; sponsorName?: string; checked?: boolean },
  ) {
    const now = this.clock.now();
    const existing = await this.editableWeek(weekStart, now);
    const source = this.sourceOf(weekStart, existing);
    if (existing?.publishedAt && !input.checked) {
      throw new BadRequestException('This week is published. Confirm that you have checked the clip.');
    }
    const row =
      existing ??
      (await this.prisma.talentWeek.upsert({
        where: { weekStart },
        create: { weekStart, source },
        update: {},
        include: { items: true },
      }));
    const active = this.activeItems(row);
    if (active.length >= SLATE_SIZE) throw new ConflictException('All ten slots are filled.');
    if (row.items.some((i) => i.postId === input.postId)) {
      throw new ConflictException('This clip is already in this week, or was pulled from it.');
    }
    const { posts, chosen } = await this.pool(weekStart, row, source, now);
    const post = posts.find((p) => p.id === input.postId);
    if (!post) throw new ConflictException('This clip does not qualify for this week.');
    const problem = capProblem(source, chosen, refOf(post));
    if (problem) throw new ConflictException(problem);

    const position = active.length + 1;
    const slot = this.slotFields(input.headline, input.slotType ?? 'organic', input.sponsorName, position);
    await this.prisma.$transaction(async (tx) => {
      await tx.talentSlateItem.create({
        data: { weekId: row.id, postId: input.postId, position, addedById: adminId, ...slot },
      });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_CLIP_ADDED, weekStart, `post ${input.postId} at ${position} (${slot.slotType})`, tx);
    });
    this.publicTalents.purge();
    return this.getWeek(weekStart);
  }

  async updateItem(
    adminId: string,
    weekStart: string,
    itemId: string,
    input: { headline?: string; slotType?: SlotType; sponsorName?: string },
  ) {
    const { item } = await this.editableItem(weekStart, itemId);
    const slot = this.slotFields(
      input.headline ?? item.headline,
      input.slotType ?? (item.slotType as SlotType),
      input.sponsorName ?? item.sponsorName ?? undefined,
      item.position,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.talentSlateItem.update({ where: { id: itemId }, data: slot });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_CLIP_EDITED, weekStart, `post ${item.postId} (${slot.slotType})`, tx);
    });
    this.publicTalents.purge();
    return this.getWeek(weekStart);
  }

  async moveItem(adminId: string, weekStart: string, itemId: string, direction: 'up' | 'down') {
    const { row, item } = await this.editableItem(weekStart, itemId);
    const order = this.activeItems(row);
    const from = order.findIndex((i) => i.id === itemId);
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= order.length) return this.getWeek(weekStart);
    [order[from], order[to]] = [order[to], order[from]];
    if (order.some((i, index) => i.slotType === 'sponsored' && index + 1 < SPONSORED_FIRST_POSITION)) {
      throw new ConflictException('Sponsored clips can only sit in positions 4 to 10.');
    }
    await this.prisma.$transaction(async (tx) => {
      await this.writeOrder(tx, order);
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_CLIP_MOVED, weekStart, `post ${item.postId} ${direction}`, tx);
    });
    this.publicTalents.purge();
    return this.getWeek(weekStart);
  }

  /** Removes a clip from a draft. In a published week this is a pull. */
  async removeItem(adminId: string, weekStart: string, itemId: string) {
    const { row, item } = await this.editableItem(weekStart, itemId);
    if (row.publishedAt) return this.pullItem(adminId, weekStart, itemId);
    await this.prisma.$transaction(async (tx) => {
      await tx.talentSlateItem.delete({ where: { id: itemId } });
      await this.writeOrder(tx, this.activeItems(row).filter((i) => i.id !== itemId));
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_CLIP_REMOVED, weekStart, `post ${item.postId}`, tx);
    });
    return this.getWeek(weekStart);
  }

  /** Immediate takedown. Allowed in any week, including an ended one still on show. */
  async pullItem(adminId: string, weekStart: string, itemId: string) {
    const row = await this.findWeek(weekStart);
    const item = row?.items.find((i) => i.id === itemId && !i.pulledAt);
    if (!row || !item) throw new NotFoundException('Clip not found in this week.');
    await this.prisma.$transaction(async (tx) => {
      await tx.talentSlateItem.update({
        where: { id: itemId },
        data: { pulledAt: this.clock.now(), pulledById: adminId },
      });
      await this.writeOrder(tx, this.activeItems(row).filter((i) => i.id !== itemId));
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_CLIP_PULLED, weekStart, `post ${item.postId}`, tx);
    });
    this.publicTalents.purge();
    return this.getWeek(weekStart);
  }

  async publish(adminId: string, weekStart: string, checked: boolean) {
    const now = this.clock.now();
    if (!checked) throw new BadRequestException('Confirm that you have checked every clip.');
    const row = await this.editableWeek(weekStart, now);
    if (!row) throw new ConflictException('Add at least one clip before publishing.');
    if (row.publishedAt) throw new ConflictException('This week is already published.');
    const order = this.activeItems(row);
    if (order.length === 0) throw new ConflictException('Add at least one clip before publishing.');
    order.forEach((item, index) => this.slotFields(item.headline, item.slotType as SlotType, item.sponsorName ?? undefined, index + 1));
    const eligible = await findEligiblePosts(this.prisma, this.dobEncryption, now, {
      id: { in: order.map((i) => i.postId) },
    });
    const ok = new Map(eligible.map((p) => [p.id, p]));
    const bad = order.filter((i) => !ok.has(i.postId));
    if (bad.length > 0) {
      throw new ConflictException(`Slot ${bad.map((i) => i.position).join(', ')} no longer qualifies. Replace it first.`);
    }
    // Again here: another week may have been published since these clips were added.
    const source = this.sourceOf(weekStart, row);
    const { cooling } = await this.history(weekStart, source);
    const chosen: SlotRef[] = [];
    for (const item of order) {
      const ref = refOf(ok.get(item.postId) as FeaturePost);
      const problem = cooling.has(ref.authorId) ? 'This player was featured too recently.' : capProblem(source, chosen, ref);
      if (problem) throw new ConflictException(`Slot ${item.position}: ${problem}`);
      chosen.push(ref);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.talentWeek.update({
        where: { id: row.id },
        data: { publishedAt: now, publishedById: adminId },
      });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_WEEK_PUBLISHED, weekStart, `${order.length} clips`, tx);
    });
    this.publicTalents.purge();
    return this.getWeek(weekStart);
  }

  async endWeek(adminId: string, weekStart: string) {
    const row = await this.findWeek(weekStart);
    if (!row?.publishedAt || row.endedAt) throw new ConflictException('Only a published week can be ended.');
    await this.prisma.$transaction(async (tx) => {
      await tx.talentWeek.update({ where: { id: row.id }, data: { endedAt: this.clock.now() } });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_WEEK_ENDED, weekStart, undefined, tx);
    });
    this.publicTalents.purge();
    return this.getWeek(weekStart);
  }

  async discard(adminId: string, weekStart: string) {
    const row = await this.findWeek(weekStart);
    if (!row) throw new NotFoundException('There is no draft for this week.');
    if (row.publishedAt) throw new ConflictException('A published week cannot be discarded.');
    await this.prisma.$transaction(async (tx) => {
      await tx.talentWeek.delete({ where: { id: row.id } });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_WEEK_DISCARDED, weekStart, undefined, tx);
    });
    return { discarded: true };
  }

  /**
   * Asks the owners of past stage 2 entries who have never answered whether their
   * clip may be featured. One notification per entry, ever.
   */
  async askPermission(adminId: string, weekStart: string) {
    this.assertWeek(weekStart);
    const entries = await this.prisma.contestEntry.findMany({
      where: {
        qualified: true,
        round: { status: 'judged' },
        cycle: { status: 'completed' },
        post: {
          featureConsent: { is: null },
          removedByModerationAt: null,
          media: { some: publishedVideoWhere() },
          author: { accountStatus: 'active', anonymizedAt: null, pendingDeletionAt: null },
        },
      },
      select: { id: true, postId: true, userId: true, user: { select: { dateOfBirth: true } } },
    });
    const now = this.clock.now();
    const data = entries
      .filter((e) => (readableAge(e.user.dateOfBirth, this.dobEncryption, now) ?? 0) >= FEATURE_MIN_AGE)
      .map((e) => ({
        userId: e.userId,
        type: FEATURE_ASK_TYPE,
        payloadRefId: e.postId,
        dedupeKey: `${FEATURE_ASK_TYPE}:${e.id}`,
      }));
    const count = await this.prisma.$transaction(async (tx) => {
      const created = data.length ? await tx.notification.createMany({ data, skipDuplicates: true }) : { count: 0 };
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.TALENTS_PERMISSION_ASKED, weekStart, `${created.count} notifications`, tx);
      return created.count;
    });
    return { asked: count };
  }

  // ---- internals ----------------------------------------------------------

  /** Everything that may be added to this week, before the per-week caps. */
  private async pool(weekStart: string, row: WeekRow | null, source: TalentSource, now: Date) {
    const inWeek = new Set(row?.items.map((i) => i.postId) ?? []);
    const where: Prisma.PostWhereInput =
      source === 'community'
        ? { createdAt: { gte: new Date(now.getTime() - COMMUNITY_WINDOW_MS), lte: now } }
        : { contestEntry: { is: { qualified: true, round: { is: { status: 'judged' } }, cycle: { is: { status: 'completed' } } } } };
    // A contest pool has no age limit, so it is not cut to the newest candidates.
    const limit = source === 'community' ? CANDIDATE_LIMIT : undefined;
    const [found, { featuredBefore, cooling }] = await Promise.all([
      findEligiblePosts(this.prisma, this.dobEncryption, now, where, limit),
      this.history(weekStart, source),
    ]);
    const activeIds = this.activeItems(row).map((i) => i.postId);
    const chosenPosts = activeIds.length
      ? await this.prisma.post.findMany({
          where: { id: { in: activeIds } },
          select: {
            authorId: true,
            author: { select: { representedClubId: true, clubAffiliationId: true } },
            contestEntry: { select: { cycleId: true } },
          },
        })
      : [];
    const chosen: SlotRef[] = chosenPosts.map((p) => ({
      authorId: p.authorId,
      clubId: p.author.representedClubId ?? p.author.clubAffiliationId ?? null,
      contestId: p.contestEntry?.cycleId ?? null,
    }));
    const posts = found.filter((p) => !inWeek.has(p.id) && !cooling.has(p.authorId));
    return { posts, chosen, featuredBefore };
  }

  /** Every other published week: who has been (or is about to be) featured. */
  private async history(weekStart: string, source: TalentSource) {
    const weeks = await this.prisma.talentWeek.findMany({
      where: { publishedAt: { not: null }, weekStart: { not: weekStart } },
      select: { weekStart: true, items: { select: { post: { select: { authorId: true } } } } },
    });
    const featuredBefore = new Set<string>();
    const cooling = new Set<string>();
    for (const week of weeks) {
      for (const item of week.items) {
        featuredBefore.add(item.post.authorId);
        if (inCooldown(weekStart, week.weekStart, source)) cooling.add(item.post.authorId);
      }
    }
    return { featuredBefore, cooling };
  }

  private async rankCommunity(posts: FeaturePost[], featuredBefore: Set<string>, now: Date): Promise<ShortlistEntry[]> {
    if (posts.length === 0) return [];
    const ids = posts.map((p) => p.id);
    const authorIds = [...new Set(posts.map((p) => p.authorId))];
    // Interactions from accounts under 7 days old do not count.
    const settled = { createdAt: { lte: new Date(now.getTime() - NEW_ACCOUNT_MS) } };
    const [views, likes, comments, saves, follows, followerCounts] = await Promise.all([
      // Qualified views only: the ledger row the view-qualification module writes when a
      // viewer meets the watch threshold (one per viewer per clip, subject to daily caps).
      this.prisma.pointsLedgerEntry.findMany({
        where: { postId: { in: ids }, source: givenSourceFor('view'), revokedAt: null, user: settled },
        select: { postId: true, userId: true, occurredAt: true },
      }),
      this.prisma.like.findMany({
        where: { postId: { in: ids }, user: settled },
        select: { postId: true, userId: true, likedAt: true },
      }),
      this.prisma.comment.findMany({
        where: { postId: { in: ids }, hidden: false, removedByModerationAt: null, author: settled },
        select: { postId: true, authorId: true, createdAt: true },
      }),
      this.prisma.savedPost.findMany({
        where: { postId: { in: ids }, user: settled },
        select: { postId: true, userId: true, savedAt: true },
      }),
      this.prisma.follow.findMany({
        where: {
          followeeId: { in: authorIds },
          follower: settled,
          createdAt: { gte: new Date(now.getTime() - COMMUNITY_WINDOW_MS) },
        },
        select: { followeeId: true, createdAt: true },
      }),
      this.prisma.follow.groupBy({ by: ['followeeId'], where: { followeeId: { in: authorIds } }, _count: { _all: true } }),
    ]);
    const followers = new Map(followerCounts.map((f) => [f.followeeId, f._count._all]));

    const scored = posts.map((post) => {
      const others = <T extends { postId: string | null }>(rows: T[], who: (r: T) => string | null) =>
        rows.filter((r) => r.postId === post.id && who(r) !== post.authorId);
      const v = others(views, (r) => r.userId);
      const l = others(likes, (r) => r.userId);
      const c = others(comments, (r) => r.authorId);
      const s = others(saves, (r) => r.userId);
      const f = follows.filter((r) => r.followeeId === post.authorId && r.createdAt >= post.createdAt);
      const n = {
        views: v.length,
        likers: l.length,
        commenters: new Set(c.map((r) => r.authorId)).size,
        saves: s.length,
        follows: f.length,
      };
      return {
        post,
        score: communityScore(n, followers.get(post.authorId) ?? 0),
        why: [
          `${n.views} views`,
          `${n.likers + n.commenters} reactions`,
          `${n.saves} saves`,
          `${n.follows} follows`,
        ],
        velocitySpike: hasVelocitySpike([
          ...v.map((r) => r.occurredAt),
          ...l.map((r) => r.likedAt),
          ...c.map((r) => r.createdAt),
          ...s.map((r) => r.savedAt),
        ]),
      };
    });
    scored.sort((a, b) => b.score - a.score);

    // Suggested mix: 6 by score and 2 first-timers, one clip a player, two a club.
    // The other 2 places are left for the editors.
    const picked: SlotRef[] = [];
    const tag = new Map<string, 'score' | 'rising'>();
    const take = (kind: 'score' | 'rising', limit: number, allow: (p: FeaturePost) => boolean) => {
      for (const { post } of scored) {
        if ([...tag.values()].filter((t) => t === kind).length >= limit) return;
        if (tag.has(post.id) || !allow(post) || capProblem('community', picked, refOf(post))) continue;
        tag.set(post.id, kind);
        picked.push(refOf(post));
      }
    };
    take('score', SCORE_PICKS, () => true);
    take('rising', RISING_PICKS, (p) => !featuredBefore.has(p.authorId));

    const order = { score: 0, rising: 1 };
    return scored
      .map((s) => this.entry(s.post, now, s.score, s.why, tag.get(s.post.id) ?? null, s.velocitySpike))
      .sort((a, b) => (a.suggested ? order[a.suggested] : 2) - (b.suggested ? order[b.suggested] : 2));
  }

  private rankContest(posts: FeaturePost[], chosen: SlotRef[], now: Date): ShortlistEntry[] {
    const place = (p: FeaturePost) => p.contestEntry?.winner?.position ?? Number.MAX_SAFE_INTEGER;
    const votes = (p: FeaturePost) => p.contestEntry?._count.votes ?? 0;
    const ranked = [...posts].sort((a, b) => place(a) - place(b) || votes(b) - votes(a));
    const picked = [...chosen];
    return ranked.map((post) => {
      const suggest = picked.length < SLATE_SIZE && !capProblem('contest', picked, refOf(post));
      if (suggest) picked.push(refOf(post));
      const e = post.contestEntry;
      const why = [
        ...(e?.winner ? [`Placed ${e.winner.position}`] : []),
        `${votes(post)} votes`,
        ...(e ? [e.cycle.title] : []),
      ];
      return this.entry(post, now, null, why, suggest ? 'score' : null, false);
    });
  }

  private entry(
    post: FeaturePost,
    now: Date,
    score: number | null,
    why: string[],
    suggested: 'score' | 'rising' | null,
    velocitySpike: boolean,
  ): ShortlistEntry {
    return {
      postId: post.id,
      username: post.author.username as string,
      mediaUrl: post.media[0].publicUrl as string,
      durationSeconds: post.media[0].durationSeconds,
      score,
      why,
      suggested,
      velocitySpike,
      guardianApproved: needsGuardianBadge(post, this.dobEncryption, now),
      contestName: post.contestEntry?.cycle.title ?? null,
    };
  }

  private slotFields(headline: string, slotType: SlotType, sponsorName: string | undefined, position: number) {
    const line = headline.replace(/\s+/g, ' ').trim();
    if (!line) throw new BadRequestException('Every clip needs a headline.');
    if (slotType !== 'sponsored') return { headline: line, slotType, sponsorName: null };
    const sponsor = (sponsorName ?? '').replace(/\s+/g, ' ').trim();
    if (!sponsor) throw new BadRequestException('A sponsored clip needs a sponsor name.');
    if (position < SPONSORED_FIRST_POSITION) {
      throw new BadRequestException('Sponsored clips can only sit in positions 4 to 10.');
    }
    return { headline: line, slotType, sponsorName: sponsor };
  }

  // Runs in the caller's transaction (the audit row of the change that reorders is in it too).
  private async writeOrder(tx: Prisma.TransactionClient, order: { id: string }[]): Promise<void> {
    for (const [index, item] of order.entries()) {
      await tx.talentSlateItem.update({ where: { id: item.id }, data: { position: index + 1 } });
    }
  }

  private activeItems(row: WeekRow | null) {
    return row ? row.items.filter((i) => !i.pulledAt).sort((a, b) => a.position - b.position) : [];
  }

  private assertWeek(weekStart: string): void {
    if (!isWeekStart(weekStart)) throw new BadRequestException('A week starts on day 1, 8, 15 or 22.');
  }

  private findWeek(weekStart: string): Promise<WeekRow | null> {
    this.assertWeek(weekStart);
    return this.prisma.talentWeek.findUnique({ where: { weekStart }, include: { items: true } });
  }

  private async editableWeek(weekStart: string, now: Date): Promise<WeekRow | null> {
    const row = await this.findWeek(weekStart);
    if (row?.endedAt || weekStart < weekStartFor(now)) throw new ConflictException('This week has ended.');
    return row;
  }

  private async editableItem(weekStart: string, itemId: string) {
    const row = await this.editableWeek(weekStart, this.clock.now());
    const item = row?.items.find((i) => i.id === itemId && !i.pulledAt);
    if (!row || !item) throw new NotFoundException('Clip not found in this week.');
    return { row, item };
  }

  private sourceOf(weekStart: string, row: WeekRow | null): TalentSource {
    return (row?.source as TalentSource | undefined) ?? defaultSource(weekStart);
  }

  private summary(weekStart: string, row: WeekRow | null, now: Date) {
    return {
      weekStart,
      weekEnd: nextWeekStart(weekStart),
      weekNumber: weekNumberOf(weekStart),
      source: this.sourceOf(weekStart, row),
      status: weekStatus(
        { weekStart, publishedAt: row?.publishedAt ?? null, endedAt: row?.endedAt ?? null },
        now,
      ),
      published: !!row?.publishedAt,
    };
  }

  private async log(adminId: string, action: string, weekStart: string, notes: string | undefined, tx: Prisma.TransactionClient): Promise<void> {
    await this.actionLog.record(adminId, action, ADMIN_ACTION_LOG_TARGET_TYPES.TALENT_WEEK, weekStart, notes, tx);
  }
}
