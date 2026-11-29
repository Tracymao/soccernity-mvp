import { Inject, Injectable } from '@nestjs/common';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { findEligiblePosts } from './talent-eligibility.util';
import { TalentSource, weekStartFor } from './talent-week.util';

export const WEEKEND_CLIPS_CACHE_MS = 60_000;
export const SLATE_SIZE = 10;
// Sponsored clips never take the first three places.
export const SPONSORED_FIRST_POSITION = 4;

export interface WeekendClip {
  position: number;
  mediaUrl: string;
  durationSeconds: number | null;
  headline: string;
  username: string;
  slotType: string;
  sponsorName: string | null;
  // The contest's title on a contest week, otherwise null.
  sourceLabel: string | null;
}

export interface WeekendClipsResponse {
  source: TalentSource | null;
  items: WeekendClip[];
}

const NOTHING: WeekendClipsResponse = { source: null, items: [] };

/**
 * Keeps the first three places for unsponsored clips even after some clips have
 * dropped out. With fewer than three unsponsored clips, no sponsored one is shown.
 */
export function placeSponsored<T extends { slotType: string }>(ordered: T[]): T[] {
  const talent = ordered.filter((i) => i.slotType !== 'sponsored');
  if (talent.length < SPONSORED_FIRST_POSITION - 1) return talent;
  const head = talent.slice(0, SPONSORED_FIRST_POSITION - 1);
  return [...head, ...ordered.filter((i) => !head.includes(i))];
}

@Injectable()
export class PublicTalentsService {
  private cached: { at: number; value: WeekendClipsResponse } | null = null;
  private pending: Promise<WeekendClipsResponse> | null = null;
  // Bumped by purge(), so a read that started before a takedown is not cached after it.
  private generation = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  // Cached in memory for 60 s, one copy per API instance. Publishing, pulling, ending
  // a week and withdrawing consent call purge(); other takedowns leave within 60 s.
  async weekendClips(): Promise<WeekendClipsResponse> {
    const now = this.clock.now();
    if (this.cached && now.getTime() - this.cached.at < WEEKEND_CLIPS_CACHE_MS) return this.cached.value;
    if (this.pending) return this.pending;
    const generation = this.generation;
    const pending = this.load(now)
      .then((value) => {
        if (generation === this.generation) this.cached = { at: now.getTime(), value };
        return value;
      })
      .finally(() => {
        if (this.pending === pending) this.pending = null;
      });
    this.pending = pending;
    return pending;
  }

  purge(): void {
    this.generation += 1;
    this.cached = null;
    this.pending = null;
  }

  private async load(now: Date): Promise<WeekendClipsResponse> {
    // The current week's slate if a person has published one, otherwise the last
    // published week before it. Drafts are never read.
    const week = await this.prisma.talentWeek.findFirst({
      where: { publishedAt: { not: null }, weekStart: { lte: weekStartFor(now) } },
      orderBy: { weekStart: 'desc' },
      select: {
        source: true,
        items: {
          where: { pulledAt: null },
          orderBy: { position: 'asc' },
          select: { postId: true, headline: true, slotType: true, sponsorName: true },
        },
      },
    });
    if (!week || week.items.length === 0) return NOTHING;

    const posts = await findEligiblePosts(this.prisma, this.dobEncryption, now, {
      id: { in: week.items.map((i) => i.postId) },
    });
    const byId = new Map(posts.map((p) => [p.id, p]));
    const source = week.source as TalentSource;

    const visible = week.items.flatMap((item) => {
      const post = byId.get(item.postId);
      return post ? [{ ...item, post }] : [];
    });
    const items = placeSponsored(visible)
      .slice(0, SLATE_SIZE)
      .map((item, index) => ({
        position: index + 1,
        mediaUrl: item.post.media[0].publicUrl as string,
        durationSeconds: item.post.media[0].durationSeconds,
        headline: item.headline,
        username: item.post.author.username as string,
        slotType: item.slotType,
        sponsorName: item.slotType === 'sponsored' ? item.sponsorName : null,
        sourceLabel: source === 'contest' ? (item.post.contestEntry?.cycle.title ?? null) : null,
      }));
    return { source: items.length > 0 ? source : null, items };
  }
}
