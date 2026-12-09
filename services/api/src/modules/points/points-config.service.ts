import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_DAILY_CAP_GIVEN_POINTS,
  DEFAULT_DAILY_CAP_RECEIVED_POINTS,
} from './points.constants';
import { pointsToQuarters } from './quarter-points.util';

// backend/w12-points (B-093, spec 9b: "admin-configurable settings, not hardcoded"), made admin-editable by
// CH-H53 (Decision Log #862). The two daily caps, in whole points, are resolved in this order:
//   1. the value an admin saved (PlatformSetting rows points.daily_cap_given / points.daily_cap_received);
//   2. the environment value POINTS_DAILY_CAP_GIVEN / POINTS_DAILY_CAP_RECEIVED;
//   3. the spec's built-in default (40 / 20).
// A missing, blank, non-numeric, non-integer, non-positive or out-of-range value at any step falls through to the
// next one rather than disabling the cap: a typo must never switch the anti-spam cap off.
// The saved values are cached for at most CAPS_CACHE_TTL_MS (a minute), so a change takes effect without a restart.
// `caps` stays a synchronous getter (the feed and view-qualification engines read it inside their own
// transactions): it returns the cached resolution and, when the cache is older than the TTL, starts a refresh in
// the background. A change applies from the next award only; past awards are never rewritten.

export const POINTS_CAP_GIVEN_KEY = 'points.daily_cap_given';
export const POINTS_CAP_RECEIVED_KEY = 'points.daily_cap_received';
/** Admin-saved values must lie in this range (whole points per day). */
export const POINTS_CAP_MIN = 1;
export const POINTS_CAP_MAX = 1000;
export const CAPS_CACHE_TTL_MS = 60_000;

/** The daily caps, in QUARTER units, ready to compare with ledger sums. */
export interface PointsCaps {
  givenQuarters: number;
  receivedQuarters: number;
}

export const DEFAULT_POINTS_CAPS: PointsCaps = {
  givenQuarters: pointsToQuarters(DEFAULT_DAILY_CAP_GIVEN_POINTS),
  receivedQuarters: pointsToQuarters(DEFAULT_DAILY_CAP_RECEIVED_POINTS),
};

function readPositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

function validStored(value: number | undefined): number | undefined {
  return value !== undefined && Number.isInteger(value) && value >= POINTS_CAP_MIN && value <= POINTS_CAP_MAX
    ? value
    : undefined;
}

/** The caps in whole points, as an admin sees them. */
export interface PointsCapsInPoints {
  given: number;
  received: number;
}

@Injectable()
export class PointsConfig implements OnModuleInit {
  private readonly logger = new Logger(PointsConfig.name);
  private stored: { given?: number; received?: number } = {};
  private loadedAt = 0;
  private refreshing: Promise<void> | null = null;

  constructor(
    private readonly config: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  /** The clock, replaceable in a unit test. */
  now: () => number = () => Date.now();

  async onModuleInit(): Promise<void> {
    await this.refresh();
  }

  /** The environment value, then the built-in default (what applies when nothing is saved). */
  get fallbackPoints(): PointsCapsInPoints {
    return {
      given: readPositiveInt(this.config.get<string>('POINTS_DAILY_CAP_GIVEN'), DEFAULT_DAILY_CAP_GIVEN_POINTS),
      received: readPositiveInt(this.config.get<string>('POINTS_DAILY_CAP_RECEIVED'), DEFAULT_DAILY_CAP_RECEIVED_POINTS),
    };
  }

  /** What applies right now, in whole points (a saved value first). Reads the cache. */
  get capsInPoints(): PointsCapsInPoints {
    const fallback = this.fallbackPoints;
    return {
      given: validStored(this.stored.given) ?? fallback.given,
      received: validStored(this.stored.received) ?? fallback.received,
    };
  }

  get caps(): PointsCaps {
    if (this.prisma && this.now() - this.loadedAt >= CAPS_CACHE_TTL_MS) void this.refresh();
    const points = this.capsInPoints;
    return { givenQuarters: pointsToQuarters(points.given), receivedQuarters: pointsToQuarters(points.received) };
  }

  /** Reload the saved values now. Never throws: on a read error the previous values stay in force. */
  refresh(): Promise<void> {
    if (!this.prisma) return Promise.resolve();
    if (this.refreshing) return this.refreshing;
    // Mark the attempt first so a failing database is retried once a TTL, not on every award.
    this.loadedAt = this.now();
    this.refreshing = this.prisma.platformSetting
      .findMany({ where: { key: { in: [POINTS_CAP_GIVEN_KEY, POINTS_CAP_RECEIVED_KEY] } } })
      .then((rows) => {
        const next: { given?: number; received?: number } = {};
        for (const row of rows) {
          if (row.key === POINTS_CAP_GIVEN_KEY) next.given = row.intValue;
          if (row.key === POINTS_CAP_RECEIVED_KEY) next.received = row.intValue;
        }
        this.stored = next;
      })
      .catch((error: unknown) => {
        this.logger.warn(`Could not read the saved point caps; keeping the previous values (${String(error)})`);
      })
      .finally(() => {
        this.refreshing = null;
      });
    return this.refreshing;
  }
}
