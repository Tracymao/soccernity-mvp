import { conflict } from './tournament-problem';

// TRN-4F1 (Decision Log #808). What "finished" means to the match write routes, and the one place that says so.
//
// A tournament becomes finished only by POST admin/tournaments/:id/finish (an admin or a superadmin, never automatically).
// From then on every match write refuses with ONE plain 409, for every role, whatever it was about to do. The single
// exception is the existing match reopen (admin and superadmin), which stays allowed and audited so a mistake can be put
// right; it passes `allowFinished` to the helper that asks.
//
// This file names no place, no count and no format.

// The same code every other "this tournament takes no match changes" refusal has always carried (nothing keyed on it has to change); the
// message and `tournamentStatus: 'finished'` are what say why.
export const TOURNAMENT_FINISHED_CODE = 'tournament_matches_closed';
export const TOURNAMENT_FINISHED_MESSAGE = 'This tournament is finished.';

export const isFinishedTournament = (status: string): boolean => status === 'finished';

/** The refusal every match write gives once the tournament is finished: 409, the same code and words on every route. */
export function tournamentFinishedRefusal() {
  return conflict(TOURNAMENT_FINISHED_CODE, TOURNAMENT_FINISHED_MESSAGE, { tournamentStatus: 'finished' });
}

/** Throws the finished refusal when `status` is finished; does nothing otherwise (other closed states keep their own words). */
export function assertNotFinished(status: string): void {
  if (isFinishedTournament(status)) throw tournamentFinishedRefusal();
}

// ---- The finish check ----

/** How many matches the tournament has in each state (every match, published or not). Keys are the camel-case names the API returns. */
export interface FinishCounts {
  scheduled: number;
  postponed: number;
  resultEntered: number;
  disputed: number;
  confirmed: number;
  cancelled: number;
}

export interface FinishBlocker {
  code: 'tournament_not_running' | 'tournament_disputed_matches';
  message: string;
  count?: number;
}

export interface FinishAssessment {
  /** True when the finish route would succeed if it were called with acknowledgeOpenMatches: true. */
  canFinish: boolean;
  status: string;
  counts: FinishCounts;
  /** Everything that refuses the finish outright, whatever the caller acknowledges. Empty when canFinish. */
  blockers: FinishBlocker[];
  /** Matches that are not confirmed and not cancelled and not disputed: scheduled, postponed and result entered. They are left exactly as they are. */
  openMatches: number;
  /** True when openMatches is above zero: the finish route then needs acknowledgeOpenMatches: true. */
  needsAcknowledgement: boolean;
}

const MATCH_STATUS_KEYS: Record<string, keyof FinishCounts> = {
  scheduled: 'scheduled',
  postponed: 'postponed',
  result_entered: 'resultEntered',
  disputed: 'disputed',
  confirmed: 'confirmed',
  cancelled: 'cancelled',
};

/** Turns the groupBy rows of a tournament's matches into the six counts (a status with no row is 0; an unknown status is ignored). */
export function countsFromGroups(rows: Array<{ status: string; _count: { _all: number } }>): FinishCounts {
  const counts: FinishCounts = { scheduled: 0, postponed: 0, resultEntered: 0, disputed: 0, confirmed: 0, cancelled: 0 };
  for (const r of rows) {
    const key = MATCH_STATUS_KEYS[r.status];
    if (key) counts[key] += r._count._all;
  }
  return counts;
}

export const openMatchCount = (c: FinishCounts): number => c.scheduled + c.postponed + c.resultEntered;

const matchesWord = (n: number) => (n === 1 ? '1 match is' : `${n} matches are`);

/** The pure rule. Both the check route and the finish route call it, so the button and the action can never disagree. */
export function assessFinish(status: string, counts: FinishCounts): FinishAssessment {
  const blockers: FinishBlocker[] = [];
  if (status !== 'running') {
    blockers.push({ code: 'tournament_not_running', message: 'Only a running tournament can be finished.' });
  }
  if (counts.disputed > 0) {
    blockers.push({
      code: 'tournament_disputed_matches',
      message: `${matchesWord(counts.disputed)} disputed. Resolve ${counts.disputed === 1 ? 'it' : 'each one'} before finishing the tournament.`,
      count: counts.disputed,
    });
  }
  const open = openMatchCount(counts);
  return { canFinish: blockers.length === 0, status, counts, blockers, openMatches: open, needsAcknowledgement: open > 0 };
}

/** The audit note: counts only, never a name. */
export function finishNote(counts: FinishCounts, acknowledged: boolean, playersReleased: number): string {
  return (
    `from=running scheduled=${counts.scheduled} postponed=${counts.postponed} resultEntered=${counts.resultEntered} ` +
    `disputed=${counts.disputed} confirmed=${counts.confirmed} cancelled=${counts.cancelled} ` +
    `acknowledgedOpenMatches=${acknowledged} playersReleased=${playersReleased}`
  );
}
