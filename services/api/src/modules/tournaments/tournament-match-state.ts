import { TOURNAMENT_MATCH_STATUSES, TournamentMatchStatus } from './tournament-match.constants';

// TRN-4A (Decision Log #798). THE WHOLE STATE MACHINE OF A TOURNAMENT MATCH, in one pure module. No route, service or
// query re-implements it: they ask `transitionFor` which status an action leads to, and refuse when the answer is null.
// A spec (tournament-match-state.spec.ts) walks the full table, so a transition cannot appear or disappear unnoticed.
//
// The actions, who may do them and where they lead:
//
//   postpone         scheduled      -> postponed        coordinator, superadmin
//   cancel           scheduled, postponed -> cancelled  coordinator, superadmin
//   reschedule       postponed      -> scheduled        coordinator, superadmin  (a new time)
//   enter_result     scheduled      -> result_entered   coordinator, superadmin
//   correct_result   result_entered -> result_entered   coordinator, superadmin  (audited with the old and new scores)
//   dispute          result_entered -> disputed         the team's manager (inside the tournament's window, once)
//   resolve_with_result  disputed   -> result_entered   coordinator, superadmin  (the corrected or the same result)
//   confirm          result_entered -> confirmed        coordinator, superadmin
//   confirm_after_review disputed   -> confirmed        coordinator, superadmin  (the original result stands)
//   reopen_result    confirmed      -> result_entered   superadmin only (audited)
//   reopen_cancelled cancelled      -> scheduled        superadmin only (audited)
//
// A postponed match cannot take a result: it must be rescheduled first. A confirmed match is never edited in place: a
// superadmin reopens it first.

export const MATCH_ACTIONS = [
  'postpone',
  'cancel',
  'reschedule',
  'enter_result',
  'correct_result',
  'dispute',
  'resolve_with_result',
  'confirm',
  'confirm_after_review',
  'reopen_result',
  'reopen_cancelled',
] as const;
export type MatchAction = (typeof MATCH_ACTIONS)[number];

export type MatchActor = 'coordinator' | 'superadmin' | 'manager';

export interface MatchTransition {
  action: MatchAction;
  from: TournamentMatchStatus;
  to: TournamentMatchStatus;
  actors: readonly MatchActor[];
}

const STAFF: readonly MatchActor[] = ['coordinator', 'superadmin'];
const SUPERADMIN_ONLY: readonly MatchActor[] = ['superadmin'];

export const MATCH_TRANSITIONS: readonly MatchTransition[] = [
  { action: 'postpone', from: 'scheduled', to: 'postponed', actors: STAFF },
  { action: 'cancel', from: 'scheduled', to: 'cancelled', actors: STAFF },
  { action: 'cancel', from: 'postponed', to: 'cancelled', actors: STAFF },
  { action: 'reschedule', from: 'postponed', to: 'scheduled', actors: STAFF },
  { action: 'enter_result', from: 'scheduled', to: 'result_entered', actors: STAFF },
  { action: 'correct_result', from: 'result_entered', to: 'result_entered', actors: STAFF },
  { action: 'dispute', from: 'result_entered', to: 'disputed', actors: ['manager'] },
  { action: 'resolve_with_result', from: 'disputed', to: 'result_entered', actors: STAFF },
  { action: 'confirm', from: 'result_entered', to: 'confirmed', actors: STAFF },
  { action: 'confirm_after_review', from: 'disputed', to: 'confirmed', actors: STAFF },
  { action: 'reopen_result', from: 'confirmed', to: 'result_entered', actors: SUPERADMIN_ONLY },
  { action: 'reopen_cancelled', from: 'cancelled', to: 'scheduled', actors: SUPERADMIN_ONLY },
];

/** The status `action` leads to from `from` for `actor`, or null when that is not allowed. */
export function transitionFor(action: MatchAction, from: string, actor: MatchActor): TournamentMatchStatus | null {
  const t = MATCH_TRANSITIONS.find((x) => x.action === action && x.from === from);
  if (!t || !t.actors.includes(actor)) return null;
  return t.to;
}

/** Why an action is refused, so a route can answer 403-like (wrong actor) or 409 (wrong state) without guessing. */
export function refusalFor(action: MatchAction, from: string, actor: MatchActor): 'wrong_state' | 'wrong_actor' | null {
  const rows = MATCH_TRANSITIONS.filter((x) => x.action === action);
  const fromState = rows.find((x) => x.from === from);
  if (!fromState) return 'wrong_state';
  return fromState.actors.includes(actor) ? null : 'wrong_actor';
}

/** The statuses an action may start from (for a guarded `updateMany` `where`). */
export function statesFor(action: MatchAction): TournamentMatchStatus[] {
  return MATCH_TRANSITIONS.filter((x) => x.action === action).map((x) => x.from);
}

export function isMatchStatus(value: string): value is TournamentMatchStatus {
  return (TOURNAMENT_MATCH_STATUSES as readonly string[]).includes(value);
}
