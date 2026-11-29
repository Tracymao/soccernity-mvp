import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { calculateAge } from '../auth/registration/age.util';
import { POST_MEDIA_ALL_APPROVED } from '../post-media/post-media-visibility.util';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';

export const WEEKEND_CLIPS_MAX = 3;
export const WEEKEND_CLIPS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const WEEKEND_CLIPS_CACHE_MS = 60_000;
export const CAPTION_MAX = 100;
const ADULT_AGE = 18;
// More than 3 are read because the report, set-aside and age checks run after the query.
const CANDIDATE_LIMIT = 50;

export interface WeekendClip {
  postId: string;
  mediaUrl: string;
  // No poster image is stored for uploaded video yet, so this is always null.
  poster: string | null;
  durationSeconds: number | null;
  displayName: string;
  caption: string;
}

export interface WeekendClipsResponse {
  items: WeekendClip[];
}

// SAFEGUARDING. This feeds a page anyone on the internet can read without an
// account, so every rule is an allow-rule and anything unclear is excluded:
//   a. adult: isMinor and isUnder16 false AND the stored date of birth says 18+
//      (no date of birth, or one that cannot be read, excludes the author)
//   b. public profile switched on
//   c. every file on the post approved and not held; the clip actually published;
//      no open media report; author has not marked their media sensitive
//   d. post not removed, not still hidden, no open report or open appeal on it
//   e. author active, not suspended, not pending deletion, no account hold, no open
//      report on the account, no media of theirs set aside as suspected illegal.
//      (Block is between two users; an anonymous visitor has none.)
// Contest entries are left out: featuring some entries on Home would favour them in
// the vote. Never select or return age, date of birth, club or real name.
export function weekendClipPostWhere(now: Date): Prisma.PostWhereInput {
  return {
    AND: [
      { createdAt: { gte: new Date(now.getTime() - WEEKEND_CLIPS_WINDOW_MS), lte: now } },
      { removedByModerationAt: null },
      { OR: [{ visibleFrom: null }, { visibleFrom: { lte: now } }] },
      { contestEntry: { is: null } },
      { OR: [{ banterRoomId: null }, { banterRoom: { is: { status: 'active' } } }] },
      POST_MEDIA_ALL_APPROVED,
      { media: { none: { reportCount: { gt: 0 } } } },
      { media: { some: publishedVideoWhere() } },
      {
        author: {
          is: {
            accountStatus: 'active',
            anonymizedAt: null,
            pendingDeletionAt: null,
            suspendedByReportId: null,
            isMinor: false,
            isUnder16: false,
            isProfilePublic: true,
            mediaSensitive: false,
            username: { not: null },
            dateOfBirth: { not: null },
            accountHolds: { none: { liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } },
          },
        },
      },
    ],
  };
}

function publishedVideoWhere(): Prisma.PostMediaWhereInput {
  return {
    kind: 'video',
    uploadState: 'ready',
    status: 'approved',
    hiddenPendingReview: false,
    publishedAt: { not: null },
    publicUrl: { not: null },
    deletedByModerationAt: null,
  };
}

/** The first non-empty line of the post, spaces collapsed, cut to CAPTION_MAX. */
export function oneLineCaption(text: string): string {
  const line =
    text
      .split(/\r?\n/)
      .map((part) => part.replace(/\s+/g, ' ').trim())
      .find((part) => part !== '') ?? '';
  const chars = Array.from(line);
  return chars.length > CAPTION_MAX ? `${chars.slice(0, CAPTION_MAX - 1).join('').trimEnd()}…` : line;
}

@Injectable()
export class PublicTalentsService {
  private cached: { at: number; value: WeekendClipsResponse } | null = null;
  private pending: Promise<WeekendClipsResponse> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  // Cached in memory for 60 s (one copy per API instance), so a takedown can take up
  // to 60 s to leave this list. A failed read is not cached.
  async weekendClips(): Promise<WeekendClipsResponse> {
    const now = this.clock.now();
    if (this.cached && now.getTime() - this.cached.at < WEEKEND_CLIPS_CACHE_MS) return this.cached.value;
    this.pending ??= this.load(now)
      .then((value) => {
        this.cached = { at: now.getTime(), value };
        return value;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  private async load(now: Date): Promise<WeekendClipsResponse> {
    const posts = await this.prisma.post.findMany({
      where: weekendClipPostWhere(now),
      orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }],
      take: CANDIDATE_LIMIT,
      select: {
        id: true,
        authorId: true,
        contentText: true,
        author: { select: { ...PUBLIC_NAME_SELECT, dateOfBirth: true } },
        media: {
          where: publishedVideoWhere(),
          orderBy: { sequence: 'asc' },
          take: 1,
          select: { publicUrl: true, durationSeconds: true },
        },
      },
    });
    if (posts.length === 0) return { items: [] };

    const postIds = posts.map((p) => p.id);
    const authorIds = [...new Set(posts.map((p) => p.authorId))];
    const [reports, setAside] = await Promise.all([
      this.prisma.report.findMany({
        where: {
          AND: [
            {
              OR: [
                { targetType: 'post', targetId: { in: postIds } },
                { targetType: 'user', targetId: { in: authorIds } },
              ],
            },
            { OR: [{ status: 'open' }, { appealStatus: 'pending' }, { escalatedToAuthority: true }] },
          ],
        },
        select: { targetType: true, targetId: true },
      }),
      this.prisma.suspectedIllegalMedia.findMany({
        where: { uploaderId: { in: authorIds } },
        select: { uploaderId: true },
      }),
    ]);
    const reportedPosts = new Set(reports.filter((r) => r.targetType === 'post').map((r) => r.targetId));
    const excludedAuthors = new Set([
      ...reports.filter((r) => r.targetType === 'user').map((r) => r.targetId),
      ...setAside.map((s) => s.uploaderId),
    ]);

    const items: WeekendClip[] = [];
    for (const post of posts) {
      if (items.length === WEEKEND_CLIPS_MAX) break;
      const video = post.media[0];
      if (!video?.publicUrl) continue;
      if (reportedPosts.has(post.id) || excludedAuthors.has(post.authorId)) continue;
      if (!post.author.username || !this.isAdult(post.author.dateOfBirth, now)) continue;
      items.push({
        postId: post.id,
        mediaUrl: video.publicUrl,
        poster: null,
        durationSeconds: video.durationSeconds,
        displayName: resolvePublicName(post.author),
        caption: oneLineCaption(post.contentText),
      });
    }
    return { items };
  }

  private isAdult(storedDob: string | null, now: Date): boolean {
    if (!storedDob) return false;
    try {
      // NaN (an unreadable date) fails the comparison, so it excludes.
      return calculateAge(this.dobEncryption.decrypt(storedDob), now) >= ADULT_AGE;
    } catch {
      // Nothing is logged: the value and the author are personal data.
      return false;
    }
  }
}
