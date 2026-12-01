import { Injectable, Logger } from '@nestjs/common';
import { SportsDataBudgetService } from '../../sports-data/sports-data-budget.service';
import { SportsRefreshLock } from '../../sports-data/sports-refresh-lock';
import { SportsService } from './sports.service';

// R120 (B-100): refreshes ONE match so the Competition pick lock is not judged on an old kickoff or status.
//
// FRESHNESS is a Redis marker, not MatchData.updatedAt: that column also moves when stats, lineups or events
// are cached, which do not re-read the kickoff. The marker lasts 14 minutes, so a job running every 15 finds
// it expired.
//
// QUOTA: one provider call per match per refresh, out of the one daily budget the Sports Hub shares
// (HIGHLIGHTLY_DAILY_REQUEST_BUDGET, 100 by default). Nothing is spent once the remaining budget is at or
// under the purpose's reserve: half of it for the 15-minute job, a tenth for a pick being saved.

export const FIXTURE_REFRESH_MARKER_SECONDS = 14 * 60;
export const FIXTURE_REFRESH_TIMEOUT_MS = 3_000;
export const FIXTURE_REFRESH_RESERVE = { submit: 0.1, scheduled: 0.5 } as const;

export type FixtureRefreshPurpose = keyof typeof FIXTURE_REFRESH_RESERVE;
export type FixtureRefreshOutcome = 'refreshed' | 'recent' | 'budget' | 'failed';

export function fixtureRefreshMarkerKey(externalRef: string): string {
  return `sports:refresh:pick-lock:${externalRef}`;
}

@Injectable()
export class FixtureRefreshService {
  private readonly logger = new Logger(FixtureRefreshService.name);

  constructor(
    private readonly sports: SportsService,
    private readonly lock: SportsRefreshLock,
    private readonly budget: SportsDataBudgetService,
  ) {}

  /** Never throws: on any failure the stored row stands. */
  async refresh(
    externalRef: string,
    purpose: FixtureRefreshPurpose,
    timeoutMs: number = FIXTURE_REFRESH_TIMEOUT_MS,
  ): Promise<FixtureRefreshOutcome> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const reserve = Math.ceil(this.budget.dailyLimit * FIXTURE_REFRESH_RESERVE[purpose]);
      if ((await this.budget.getRemainingRequests()) <= reserve) return 'budget';
      if (!(await this.lock.tryAcquire(fixtureRefreshMarkerKey(externalRef), FIXTURE_REFRESH_MARKER_SECONDS))) {
        return 'recent';
      }
      // A call that outlives the timeout may still land and update the row; that is harmless.
      await Promise.race([
        this.sports.refreshMatch(externalRef),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), timeoutMs);
        }),
      ]);
      return 'refreshed';
    } catch (err) {
      this.logger.warn(`Fixture refresh failed for match ${externalRef}: ${(err as Error).message}`);
      return 'failed';
    } finally {
      clearTimeout(timer);
    }
  }
}
