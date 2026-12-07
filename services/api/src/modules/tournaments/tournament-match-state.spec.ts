import { TOURNAMENT_MATCH_STATUSES } from './tournament-match.constants';
import { MATCH_ACTIONS, MATCH_TRANSITIONS, MatchActor, refusalFor, statesFor, transitionFor } from './tournament-match-state';

// TRN-4A. The whole state machine as a table. Every (status, action, actor) is listed here, so a transition cannot appear
// or disappear without this table changing. `tournament-match-state.ts` is the only place the machine lives.

const ACTORS: MatchActor[] = ['coordinator', 'superadmin', 'manager'];

// action -> from -> { to, who }
const EXPECTED: Array<[string, string, string, MatchActor[]]> = [
  ['postpone', 'scheduled', 'postponed', ['coordinator', 'superadmin']],
  ['cancel', 'scheduled', 'cancelled', ['coordinator', 'superadmin']],
  ['cancel', 'postponed', 'cancelled', ['coordinator', 'superadmin']],
  ['reschedule', 'postponed', 'scheduled', ['coordinator', 'superadmin']],
  ['enter_result', 'scheduled', 'result_entered', ['coordinator', 'superadmin']],
  ['correct_result', 'result_entered', 'result_entered', ['coordinator', 'superadmin']],
  ['dispute', 'result_entered', 'disputed', ['manager']],
  ['resolve_with_result', 'disputed', 'result_entered', ['coordinator', 'superadmin']],
  ['confirm', 'result_entered', 'confirmed', ['coordinator', 'superadmin']],
  ['confirm_after_review', 'disputed', 'confirmed', ['coordinator', 'superadmin']],
  ['reopen_result', 'confirmed', 'result_entered', ['superadmin']],
  ['reopen_cancelled', 'cancelled', 'scheduled', ['superadmin']],
];

describe('tournament match state machine', () => {
  it('has exactly the transitions in the table, no more and no fewer', () => {
    expect(MATCH_TRANSITIONS.map((t) => [t.action, t.from, t.to, [...t.actors]])).toEqual(EXPECTED);
  });

  it('answers every (action, status, actor) the way the table says', () => {
    for (const action of MATCH_ACTIONS) {
      for (const from of TOURNAMENT_MATCH_STATUSES) {
        for (const actor of ACTORS) {
          const row = EXPECTED.find((e) => e[0] === action && e[1] === from);
          const expected = row && row[3].includes(actor) ? row[2] : null;
          expect({ action, from, actor, to: transitionFor(action, from, actor) }).toEqual({ action, from, actor, to: expected });
        }
      }
    }
  });

  it('a postponed match cannot take a result; it must be rescheduled first', () => {
    expect(transitionFor('enter_result', 'postponed', 'coordinator')).toBeNull();
    expect(transitionFor('reschedule', 'postponed', 'coordinator')).toBe('scheduled');
  });

  it('a confirmed match changes only by a superadmin reopening it', () => {
    for (const action of MATCH_ACTIONS) {
      for (const actor of ['coordinator', 'manager'] as MatchActor[]) {
        expect(transitionFor(action, 'confirmed', actor)).toBeNull();
      }
    }
    expect(transitionFor('reopen_result', 'confirmed', 'coordinator')).toBeNull();
    expect(transitionFor('reopen_result', 'confirmed', 'superadmin')).toBe('result_entered');
  });

  it('a cancelled match is final except a superadmin reopening it to scheduled', () => {
    const live = MATCH_ACTIONS.filter((a) => a !== 'reopen_cancelled');
    for (const action of live) for (const actor of ACTORS) expect(transitionFor(action, 'cancelled', actor)).toBeNull();
    expect(transitionFor('reopen_cancelled', 'cancelled', 'coordinator')).toBeNull();
    expect(transitionFor('reopen_cancelled', 'cancelled', 'superadmin')).toBe('scheduled');
  });

  it('only a manager disputes, and only a result that has been entered', () => {
    for (const from of TOURNAMENT_MATCH_STATUSES) {
      for (const actor of ACTORS) {
        const expected = from === 'result_entered' && actor === 'manager' ? 'disputed' : null;
        expect(transitionFor('dispute', from, actor)).toBe(expected);
      }
    }
  });

  it('a disputed match leaves only by a coordinator or superadmin: a result again, or confirmed', () => {
    expect(transitionFor('resolve_with_result', 'disputed', 'coordinator')).toBe('result_entered');
    expect(transitionFor('confirm_after_review', 'disputed', 'coordinator')).toBe('confirmed');
    expect(transitionFor('confirm', 'disputed', 'coordinator')).toBeNull(); // the dispute must be resolved with a note
    expect(transitionFor('correct_result', 'disputed', 'coordinator')).toBeNull();
  });

  it('refusalFor tells a wrong state from a wrong actor', () => {
    expect(refusalFor('reopen_result', 'confirmed', 'coordinator')).toBe('wrong_actor');
    expect(refusalFor('reopen_result', 'scheduled', 'superadmin')).toBe('wrong_state');
    expect(refusalFor('confirm', 'result_entered', 'coordinator')).toBeNull();
  });

  it('statesFor lists where an action may start from', () => {
    expect(statesFor('cancel')).toEqual(['scheduled', 'postponed']);
    expect(statesFor('dispute')).toEqual(['result_entered']);
  });

  it('every status can be reached and none is a dead end except through the table', () => {
    const reached = new Set(MATCH_TRANSITIONS.map((t) => t.to));
    for (const s of TOURNAMENT_MATCH_STATUSES) if (s !== 'scheduled') expect(reached.has(s)).toBe(true);
    expect(reached.has('scheduled')).toBe(true); // by reschedule or a reopen
  });
});
