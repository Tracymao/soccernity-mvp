import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { APP_CLOCK, Clock, systemClock } from '../clock/clock';
import { PrismaService } from '../prisma/prisma.service';
import { EdgePurgeSettings, edgePurgeSettings } from './edge-purge.config';

// Decision Log #945. The sending half of the edge purge queue (the writing half is EdgePurgeService, called from
// S3StorageService.delete()). Every minute it claims the rows that are due and asks Cloudflare to drop those addresses from
// its cache, 30 at a time:
//
//   POST https://api.cloudflare.com/client/v4/zones/<EDGE_PURGE_ZONE_ID>/purge_cache   { "files": [ ...addresses ] }
//   Authorization: Bearer <EDGE_PURGE_API_TOKEN>        (10 second timeout)
//
//   success (HTTP 2xx and "success": true)   the rows are deleted.
//   anything else (network error, timeout, 429, 5xx, "success": false, a 4xx)
//                                            attempts + 1, nextAttemptAt pushed out by a backoff (1 minute, doubling, at
//                                            most 1 hour), rows kept. A 4xx other than 429 (a wrong token or zone) also logs
//                                            ONE error line per run with the status code only.
//   a row older than 24 hours                deleted unsent, with one error line giving the count. The 7-day edge limit
//                                            (post-media README, "Founder steps") is the backstop after that.
//
// A run stops after the first failed batch (a refusal or a rate limit will not get better within the same minute); the rows
// not yet tried stay due and go next minute.
//
// Claiming: a row is taken with an UPDATE that only matches the nextAttemptAt that was read (compare and set), moving it
// forward by CLAIM_LEASE_MS. Two instances can therefore never send the same row; a crash after the claim just makes the row
// due again once the lease has passed. There is one instance today.
//
// Logging: counts only. No address (it holds an account id), never the token or the zone id, and never an error's own text
// (a network error can quote the request URL, which contains the zone id).

export const EDGE_PURGE_BATCH_SIZE = 30;
/** At most this many batches (so 300 addresses) per run; the rest go in the next minute's run. */
export const EDGE_PURGE_MAX_BATCHES_PER_RUN = 10;
export const EDGE_PURGE_TIMEOUT_MS = 10_000;
export const EDGE_PURGE_BACKOFF_BASE_MS = 60_000;
export const EDGE_PURGE_BACKOFF_MAX_MS = 60 * 60_000;
export const EDGE_PURGE_GIVE_UP_AFTER_MS = 24 * 60 * 60_000;
/** How long a claimed row is held back from other runs while its batch is being sent. */
export const EDGE_PURGE_CLAIM_LEASE_MS = 5 * 60_000;

export const EDGE_PURGE_API_BASE = 'https://api.cloudflare.com/client/v4';

/** Lets a spec pass a fake `fetch`; production leaves it unprovided and the global `fetch` is used. */
export const EDGE_PURGE_FETCH = Symbol('EDGE_PURGE_FETCH');

export interface EdgePurgeRunResult {
  /** Addresses put in a request to Cloudflare this run. */
  sent: number;
  /** Of those, the ones Cloudflare accepted (their rows are gone). */
  purged: number;
  /** Of those, the ones that failed (rows kept, retried later). */
  failed: number;
  /** Rows older than 24 hours deleted unsent. */
  gaveUp: number;
}

type SendOutcome = { ok: true } | { ok: false; reason: 'timeout' | 'network' | 'http' | 'rejected'; status?: number };

/** Minutes of delay after the nth failed attempt: 1, 2, 4, 8 ... capped at 60. */
export function edgePurgeBackoffMs(attempts: number): number {
  const n = Math.max(1, attempts);
  return Math.min(EDGE_PURGE_BACKOFF_BASE_MS * 2 ** Math.min(n - 1, 20), EDGE_PURGE_BACKOFF_MAX_MS);
}

function errorName(err: unknown): string {
  return err instanceof Error && err.name ? err.name : 'error';
}

@Injectable()
export class EdgePurgeSweepService {
  private readonly logger = new Logger(EdgePurgeSweepService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    @Optional() @Inject(EDGE_PURGE_FETCH) private readonly fetchFn?: typeof fetch,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async run(now: Date = this.clock.now()): Promise<EdgePurgeRunResult> {
    const result: EdgePurgeRunResult = { sent: 0, purged: 0, failed: 0, gaveUp: 0 };
    if (this.running) return result;
    this.running = true;
    try {
      // Without both settings nothing is sent, but the 24-hour limit below still applies to any row left from earlier.
      const settings = edgePurgeSettings({
        EDGE_PURGE_ZONE_ID: this.config.get<string>('EDGE_PURGE_ZONE_ID'),
        EDGE_PURGE_API_TOKEN: this.config.get<string>('EDGE_PURGE_API_TOKEN'),
      });
      if (settings) await this.sendDue(settings, now, result);
      const old = await this.prisma.edgePurgeRequest.deleteMany({
        where: { createdAt: { lt: new Date(now.getTime() - EDGE_PURGE_GIVE_UP_AFTER_MS) } },
      });
      result.gaveUp = old.count;
      if (old.count > 0) {
        this.logger.error(`Edge purge gave up on ${old.count} request(s) that were still not purged after 24 hours.`);
      }
    } catch (err) {
      this.logger.error(`Edge purge run failed (${errorName(err)}).`);
    } finally {
      this.running = false;
    }
    if (result.sent > 0 || result.failed > 0) {
      const line = `Edge purge: ${result.sent} sent, ${result.purged} purged, ${result.failed} failed (kept for a retry).`;
      if (result.failed > 0) this.logger.warn(line);
      else this.logger.log(line);
    }
    return result;
  }

  private async sendDue(settings: EdgePurgeSettings, now: Date, result: EdgePurgeRunResult): Promise<void> {
    for (let batch = 0; batch < EDGE_PURGE_MAX_BATCHES_PER_RUN; batch++) {
      const due = await this.prisma.edgePurgeRequest.findMany({
        where: { nextAttemptAt: { lte: now } },
        orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
        take: EDGE_PURGE_BATCH_SIZE,
      });
      if (due.length === 0) return;

      // Claim each row with a guarded update on the nextAttemptAt that was read.
      const claimed: typeof due = [];
      const leaseUntil = new Date(now.getTime() + EDGE_PURGE_CLAIM_LEASE_MS);
      for (const row of due) {
        const taken = await this.prisma.edgePurgeRequest.updateMany({
          where: { id: row.id, nextAttemptAt: row.nextAttemptAt },
          data: { nextAttemptAt: leaseUntil },
        });
        if (taken.count === 1) claimed.push(row);
      }
      if (claimed.length === 0) return;

      result.sent += claimed.length;
      const outcome = await this.send(settings, claimed.map((r) => r.url));
      if (outcome.ok) {
        await this.prisma.edgePurgeRequest.deleteMany({ where: { id: { in: claimed.map((r) => r.id) } } });
        result.purged += claimed.length;
        continue;
      }

      for (const row of claimed) {
        const attempts = row.attempts + 1;
        await this.prisma.edgePurgeRequest.update({
          where: { id: row.id },
          data: { attempts, nextAttemptAt: new Date(now.getTime() + edgePurgeBackoffMs(attempts)) },
        });
      }
      result.failed += claimed.length;
      if (outcome.reason === 'http' && outcome.status !== undefined && outcome.status >= 400 && outcome.status < 500 && outcome.status !== 429) {
        this.logger.error(`Edge purge was refused with HTTP ${outcome.status}. Check EDGE_PURGE_ZONE_ID and the permissions of EDGE_PURGE_API_TOKEN.`);
      }
      return;
    }
  }

  private async send(settings: EdgePurgeSettings, files: string[]): Promise<SendOutcome> {
    const doFetch = this.fetchFn ?? ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => globalThis.fetch(input, init));
    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await doFetch(`${EDGE_PURGE_API_BASE}/zones/${encodeURIComponent(settings.zoneId)}/purge_cache`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${settings.apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ files }),
        signal: AbortSignal.timeout(EDGE_PURGE_TIMEOUT_MS),
      });
    } catch (err) {
      const name = errorName(err);
      return { ok: false, reason: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
    }
    if (!res.ok) {
      await res.text?.().catch(() => undefined);
      return { ok: false, reason: 'http', status: res.status };
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { ok: false, reason: 'rejected', status: res.status };
    }
    return (body as { success?: unknown } | null)?.success === true ? { ok: true } : { ok: false, reason: 'rejected', status: res.status };
  }
}
