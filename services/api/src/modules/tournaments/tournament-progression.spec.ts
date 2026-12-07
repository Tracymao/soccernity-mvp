import { BEST_RUNNERS_UP_LABEL } from './tournament-fixture.constants';
import { selectGroupsKnockout, selectRoundRobin } from './tournament-progression';
import { StandingsRow, StandingsTable } from './tournament-standings';
import { resolveStageSettings, StageSettingsRow } from './tournament-stage-settings';

// TRN-4B. Who advances: the top of a table, the top of each group plus the best runners-up, and the ties that block it.

const row = (id: string, position: number, extra: Partial<StandingsRow> = {}): StandingsRow => ({
  entryId: id,
  teamId: `team-${id}`,
  teamName: `Team ${id}`,
  areaName: null,
  withdrawn: false,
  played: 3,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  goalDifference: 0,
  points: 0,
  form: [],
  position,
  tiedUnresolved: false,
  manualOrder: false,
  ...extra,
});
const tableOf = (groupLabel: string | null, rows: StandingsRow[]): StandingsTable => ({ groupLabel, rows });
const settings = (s: StageSettingsRow) => resolveStageSettings(s);

describe('round robin', () => {
  const rows = [row('a', 1, { points: 9 }), row('b', 2, { points: 6 }), row('c', 3, { points: 3 }), row('d', 4, { points: 0 })];
  it.each([
    [1, ['a']],
    [2, ['a', 'b']],
    [3, ['a', 'b', 'c']],
  ])('qualifiersPerArea %i takes the top %i', (n, expected) => {
    const sel = selectRoundRobin(tableOf(null, rows), settings({ qualifiersPerArea: n }));
    expect(sel.qualifiers.map((q) => q.entryId)).toEqual(expected);
    expect(sel.qualifiers.map((q) => q.fromPosition)).toEqual(expected.map((_, i) => i + 1));
    expect(sel.blockers).toEqual([]);
  });
  it('a tie across the cut line blocks; a tie below it, or one wholly inside it, does not', () => {
    const across = [row('a', 1), row('b', 2, { tiedUnresolved: true }), row('c', 2, { tiedUnresolved: true }), row('d', 4)];
    expect(selectRoundRobin(tableOf(null, across), settings({ qualifiersPerArea: 2 })).blockers).toEqual([{ code: 'tie_unresolved', groupLabel: null, fromPosition: 2 }]);
    expect(selectRoundRobin(tableOf(null, across), settings({ qualifiersPerArea: 3 })).blockers).toEqual([]);
    expect(selectRoundRobin(tableOf(null, across), settings({ qualifiersPerArea: 1 })).blockers).toEqual([]);
    const below = [row('a', 1), row('b', 2), row('c', 3, { tiedUnresolved: true }), row('d', 3, { tiedUnresolved: true })];
    expect(selectRoundRobin(tableOf(null, below), settings({ qualifiersPerArea: 2 })).blockers).toEqual([]);
  });
});

describe('groups then knockout, 4 groups with best runners-up', () => {
  // Four groups; the 3rd-place team of each group: points 4, 4, 3, 1 (so the best two are from groups A and B... decided by goals).
  const groups = ['Group A', 'Group B', 'Group C', 'Group D'].map((label, g) =>
    tableOf(label, [
      row(`${label[6]}1`, 1, { points: 9 }),
      row(`${label[6]}2`, 2, { points: 6 }),
      row(`${label[6]}3`, 3, { points: [4, 4, 3, 1][g], goalDifference: [2, 1, 0, -3][g] }),
      row(`${label[6]}4`, 4),
    ]),
  );
  it('takes the top two of every group and the best two third places, and says which slot each fills', () => {
    const sel = selectGroupsKnockout(groups, settings({ qualifiersPerGroup: 2, bestRunnersUp: 2 }), []);
    expect(sel.qualifiers).toHaveLength(10);
    expect(sel.qualifiers.filter((q) => q.kind === 'place').map((q) => `${q.groupLabel}:${q.fromPosition}`)).toEqual([
      'Group A:1', 'Group A:2', 'Group B:1', 'Group B:2', 'Group C:1', 'Group C:2', 'Group D:1', 'Group D:2',
    ]);
    expect(sel.qualifiers.filter((q) => q.kind === 'best').map((q) => [q.entryId, q.groupLabel, q.fromPosition])).toEqual([['A3', 'Group A', 3], ['B3', 'Group B', 3]]);
    expect(sel.slots['Group C, 1st']).toBe('C1');
    expect(sel.slots['Group D, 2nd']).toBe('D2');
    expect(sel.slots['Best 3rd place, no. 1']).toBe('A3');
    expect(sel.slots['Best 3rd place, no. 2']).toBe('B3');
    expect(sel.blockers).toEqual([]);
    expect(sel.runnersUp?.groupLabel).toBe(BEST_RUNNERS_UP_LABEL);
  });
  it('with no runners-up it takes only the places (the default)', () => {
    const sel = selectGroupsKnockout(groups, settings({}), []);
    expect(sel.qualifiers).toHaveLength(8);
    expect(sel.runnersUp).toBeNull();
  });
  it('a tie between the best runners-up that straddles the cut blocks, until a manual order names them', () => {
    const tied = groups.map((g) => ({ ...g, rows: g.rows.map((r) => (r.position === 3 ? { ...r, points: 4, goalDifference: 0, goalsFor: 2, goalsAgainst: 2, won: 1 } : r)) }));
    const sel = selectGroupsKnockout(tied, settings({ qualifiersPerGroup: 2, bestRunnersUp: 2 }), []);
    expect(sel.blockers).toEqual([{ code: 'tie_unresolved', groupLabel: BEST_RUNNERS_UP_LABEL, fromPosition: 1 }]);
    const resolved = selectGroupsKnockout(
      tied,
      settings({ qualifiersPerGroup: 2, bestRunnersUp: 2 }),
      ['C3', 'A3', 'B3', 'D3'].map((entryId, i) => ({ groupLabel: BEST_RUNNERS_UP_LABEL, position: i + 1, entryId })),
    );
    expect(resolved.blockers).toEqual([]);
    expect(resolved.slots['Best 3rd place, no. 1']).toBe('C3');
    expect(resolved.slots['Best 3rd place, no. 2']).toBe('A3');
    // Three of the four tied is not a straddle when the cut falls after all of them are in: quota 4 of 4.
    expect(selectGroupsKnockout(tied, settings({ qualifiersPerGroup: 2, bestRunnersUp: 4 }), []).blockers).toEqual([]);
  });
  it('a tie inside a group across the cut blocks; so does a tie that hides which team is a group’s runner-up', () => {
    const inGroup = [tableOf('Group A', [row('a1', 1), row('a2', 2, { tiedUnresolved: true }), row('a3', 2, { tiedUnresolved: true })]), groups[1]];
    expect(selectGroupsKnockout(inGroup, settings({ qualifiersPerGroup: 2 }), []).blockers).toEqual([{ code: 'tie_unresolved', groupLabel: 'Group A', fromPosition: 2 }]);
    const hides = [tableOf('Group A', [row('a1', 1), row('a2', 2), row('a3', 3, { tiedUnresolved: true }), row('a4', 3, { tiedUnresolved: true })]), groups[1]];
    expect(selectGroupsKnockout(hides, settings({ qualifiersPerGroup: 2, bestRunnersUp: 1 }), []).blockers).toEqual([{ code: 'tie_unresolved', groupLabel: 'Group A', fromPosition: 3 }]);
    expect(selectGroupsKnockout(hides, settings({ qualifiersPerGroup: 2, bestRunnersUp: 0 }), []).blockers).toEqual([]);
  });
  it('a group with no place after the qualifying ones gives no runner-up', () => {
    const small = [tableOf('Group A', [row('a1', 1), row('a2', 2)]), groups[1]];
    const sel = selectGroupsKnockout(small, settings({ qualifiersPerGroup: 2, bestRunnersUp: 1 }), []);
    expect(sel.qualifiers.filter((q) => q.kind === 'best').map((q) => q.entryId)).toEqual(['B3']);
  });
});
