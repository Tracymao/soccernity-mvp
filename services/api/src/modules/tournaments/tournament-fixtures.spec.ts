import {
  bracketOrder,
  dealIntoGroups,
  FixtureError,
  generateFixtures,
  GeneratedMatch,
  groupSizes,
  nextPowerOfTwo,
  roundRobinRounds,
} from './tournament-fixtures';
import { parseSlot } from './tournament-fixture.constants';
import { newSeed, seededShuffle } from './tournament-seeded-random';
import { resolveStageSettings, ResolvedStageSettings, StageSettingsRow } from './tournament-stage-settings';

// TRN-4B. Fixture generation is pure, so these are tables: the numbers (rounds, byes, groups, qualifiers, matches) are
// worked out from the number of teams in each row, never read from the code.

const ids = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);
const settings = (row: StageSettingsRow = {}): ResolvedStageSettings => resolveStageSettings(row);
const gen = (format: string, n: number, row: StageSettingsRow = {}, extra: Partial<Parameters<typeof generateFixtures>[0]> = {}) =>
  generateFixtures({ format, entries: ids(n), settings: settings(row), seed: 'fixed-seed', firstMatchNumber: 1, firstTieNumber: 1, ...extra });
const refusal = (fn: () => unknown): FixtureError => {
  try {
    fn();
  } catch (e) {
    if (e instanceof FixtureError) return e;
    throw e;
  }
  throw new Error('expected a refusal');
};
const teamsIn = (m: GeneratedMatch) => [m.homeEntryId, m.awayEntryId].filter((x): x is string => !!x);

describe('the knockout bracket order', () => {
  it.each([
    [2, [1, 2]],
    [4, [1, 4, 2, 3]],
    [8, [1, 8, 4, 5, 2, 7, 3, 6]],
  ])('size %i', (size, expected) => expect(bracketOrder(size)).toEqual(expected));
  it('keeps seeds 1 and 2 in different halves for every size', () => {
    for (const size of [4, 8, 16, 32, 64]) {
      const order = bracketOrder(size);
      expect(order.indexOf(1)).toBeLessThan(size / 2);
      expect(order.indexOf(2)).toBeGreaterThanOrEqual(size / 2);
    }
  });
});

describe('a knockout stage, 2 to 33 teams', () => {
  const rows = Array.from({ length: 32 }, (_, i) => i + 2).map((n) => {
    const size = nextPowerOfTwo(n);
    return { n, size, rounds: Math.log2(size), byes: size - n, firstRoundTies: n - size / 2, ties: n - 1 };
  });

  it.each(rows)('$n teams: $rounds rounds, $byes byes, $ties ties, nobody lost', ({ n, rounds, byes, firstRoundTies, ties }) => {
    const out = gen('knockout', n);
    expect(out.summary).toMatchObject({ entries: n, rounds, byes, knockoutSize: nextPowerOfTwo(n), matches: ties });
    expect(out.matches).toHaveLength(ties);
    const round1 = out.matches.filter((m) => m.round === 1);
    expect(round1).toHaveLength(firstRoundTies);
    // Every team is in exactly one place in the draw: a round-1 tie, or (with a bye) seated directly in round 2.
    const seats = out.matches.flatMap(teamsIn);
    expect([...seats].sort()).toEqual([...ids(n)].sort());
    // Numbering: matches 1..n-1 in order, ties the same; every match must have a winner.
    expect(out.matches.map((m) => m.matchNumber)).toEqual(Array.from({ length: ties }, (_, i) => i + 1));
    expect(out.matches.every((m) => m.mustHaveWinner && m.tieNumber !== null && m.leg === 1)).toBe(true);
    expect(new Set(out.matches.map((m) => m.round)).size).toBe(rounds);
  });

  it('names the rounds from the end: Final, Semi-final, Quarter-final, then Round of N', () => {
    const out = gen('knockout', 32);
    const label = (round: number) => out.matches.find((m) => m.round === round)?.roundLabel;
    expect([1, 2, 3, 4, 5].map(label)).toEqual(['Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final']);
    expect(gen('knockout', 2).matches.map((m) => m.roundLabel)).toEqual(['Final']);
    expect(gen('knockout', 3).matches.map((m) => m.roundLabel)).toEqual(['Semi-final', 'Final']);
    expect(gen('knockout', 5).matches.map((m) => m.roundLabel)).toEqual(['Quarter-final', 'Semi-final', 'Semi-final', 'Final']);
  });

  it('later rounds wait on parseable slots that point at real earlier ties', () => {
    const out = gen('knockout', 11);
    const tieNumbers = new Set(out.matches.map((m) => m.tieNumber));
    for (const m of out.matches) {
      for (const slot of [m.homeSlot, m.awaySlot]) {
        if (!slot) continue;
        const ref = parseSlot(slot);
        expect(ref?.kind).toBe('winner');
        if (ref?.kind === 'winner') {
          expect(tieNumbers.has(ref.tieNumber)).toBe(true);
          const feeder = out.matches.find((x) => x.tieNumber === ref.tieNumber) as GeneratedMatch;
          expect(feeder.round).toBe(m.round - 1);
        }
      }
    }
    expect(out.matches.find((m) => m.homeSlot)?.homeSlot).toMatch(/^winner of match \d+$/);
  });

  it('gives the byes to the highest seeds (by_entry_order: e1, e2, ... are the seeds)', () => {
    const out = gen('knockout', 6, { seedingMode: 'by_entry_order' });
    const round1 = new Set(out.matches.filter((m) => m.round === 1).flatMap(teamsIn));
    // Six teams in a field of eight: seeds 1 and 2 have the byes.
    expect([...round1].sort()).toEqual(['e3', 'e4', 'e5', 'e6']);
    const round2 = out.matches.filter((m) => m.round === 2).flatMap(teamsIn);
    expect(round2.sort()).toEqual(['e1', 'e2']);
  });

  it.each([2, 3, 5, 8, 13, 16])('two legs with %i teams: two matches a tie, only the second leg must have a winner, sides swapped', (n) => {
    const out = gen('knockout', n, { legs: 2 });
    expect(out.matches).toHaveLength(2 * (n - 1));
    const byTie = new Map<number, GeneratedMatch[]>();
    for (const m of out.matches) byTie.set(m.tieNumber as number, [...(byTie.get(m.tieNumber as number) ?? []), m]);
    expect(byTie.size).toBe(n - 1);
    for (const [, legs] of byTie) {
      expect(legs.map((l) => l.leg)).toEqual([1, 2]);
      expect(legs.map((l) => l.mustHaveWinner)).toEqual([false, true]);
      expect(legs[0].homeEntryId).toBe(legs[1].awayEntryId);
      expect(legs[0].homeSlot).toBe(legs[1].awaySlot);
      expect(legs[0].round).toBe(legs[1].round);
    }
    // The slot text says "tie" for a two-legged tie and still parses.
    const waiting = out.matches.find((m) => m.homeSlot);
    if (waiting) expect(parseSlot(waiting.homeSlot)).toMatchObject({ kind: 'winner', twoLegs: true });
  });
});

describe('a round-robin stage, 2 to 12 teams', () => {
  const rows = Array.from({ length: 11 }, (_, i) => i + 2).flatMap((n) => [1, 2].map((legs) => ({ n, legs, rounds: (n % 2 === 0 ? n - 1 : n) * legs, pairs: (n * (n - 1)) / 2 })));

  it.each(rows)('$n teams, $legs leg(s): $rounds rounds, every pair $legs time(s), once a round', ({ n, legs, rounds, pairs }) => {
    const out = gen('round_robin', n, { legs });
    expect(out.matches).toHaveLength(pairs * legs);
    expect(out.summary.rounds).toBe(rounds);
    const byRound = new Map<number, GeneratedMatch[]>();
    for (const m of out.matches) byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
    expect(byRound.size).toBe(rounds);
    for (const matchesInRound of byRound.values()) {
      const seats = matchesInRound.flatMap(teamsIn);
      expect(new Set(seats).size).toBe(seats.length); // nobody plays twice in a round
      // An even field plays everyone each round; an odd field leaves exactly one team out.
      expect(seats.length).toBe(n % 2 === 0 ? n : n - 1);
    }
    const count = new Map<string, number>();
    for (const m of out.matches) {
      const key = [m.homeEntryId, m.awayEntryId].sort().join('|');
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    expect(count.size).toBe(pairs);
    expect([...count.values()].every((c) => c === legs)).toBe(true);
    if (legs === 2) {
      // The return fixtures reverse home and away.
      const home = new Map(out.matches.map((m) => [`${m.homeEntryId}>${m.awayEntryId}`, true]));
      for (const m of out.matches) expect(home.has(`${m.awayEntryId}>${m.homeEntryId}`)).toBe(true);
    }
    expect(out.matches.every((m) => !m.mustHaveWinner && m.tieNumber === null && m.leg === null)).toBe(true);
  });

  it('gives every team a bye round in an odd field, once', () => {
    const out = gen('round_robin', 7);
    const rest = ids(7).map((e) => out.matches.filter((m) => !teamsIn(m).includes(e)).map((m) => m.round));
    for (const rounds of rest) {
      const sitting = new Set(out.matches.map((m) => m.round));
      const played = ids(7).length;
      expect(played).toBe(7);
      expect(sitting.size).toBe(7);
      expect(rounds.length).toBeGreaterThan(0);
    }
    for (const e of ids(7)) {
      const playedIn = new Set(out.matches.filter((m) => teamsIn(m).includes(e)).map((m) => m.round));
      expect(playedIn.size).toBe(6); // seven rounds, one of them the team's bye
    }
  });
});

describe('group sizes', () => {
  it.each([
    [8, 2, null, [4, 4]],
    [9, 2, null, [5, 4]],
    [10, 3, null, [4, 3, 3]],
    [13, 4, null, [4, 3, 3, 3]],
    [10, null, null, [5, 5]], // default: groups of the default size, the remainder spread
    [11, null, null, [6, 5]],
    [7, null, null, [7]],
    [23, null, null, [5, 5, 5, 4, 4]],
    [10, null, 4, [4, 3, 3]], // groupSize: the count that gets closest to it
    [9, null, 4, [5, 4]],
    [16, null, 4, [4, 4, 4, 4]],
    [14, null, 6, [7, 7]],
  ] as Array<[number, number | null, number | null, number[]]>)('%i teams, groupCount %s, groupSize %s -> %j', (n, count, size, expected) => {
    expect(groupSizes(n, count, size)).toEqual(expected);
  });
  it('refuses more groups than teams can fill (a group needs two teams)', () => {
    expect(refusal(() => groupSizes(5, 3, null)).code).toBe('fixtures_groups_too_many');
  });
  it('deals the seeds forward then back, so the top seeds are in different groups, and respects uneven sizes', () => {
    expect(dealIntoGroups(['s1', 's2', 's3', 's4', 's5', 's6', 's7'], [3, 2, 2])).toEqual([
      ['s1', 's6', 's7'],
      ['s2', 's5'],
      ['s3', 's4'],
    ]);
    const total = dealIntoGroups(ids(10), [4, 3, 3]);
    expect(total.map((g) => g.length)).toEqual([4, 3, 3]);
    expect(total.flat().sort()).toEqual(ids(10).sort());
  });
});

describe('a groups-then-knockout stage', () => {
  it('worked example: 16 teams, 4 groups of 4, 2 through each, no runners-up', () => {
    const out = gen('groups_knockout', 16, { groupCount: 4 });
    expect(out.summary).toMatchObject({ groups: [4, 4, 4, 4], qualifiers: 8, knockoutSize: 8, byes: 0 });
    const groupMatches = out.matches.filter((m) => m.groupLabel);
    expect(groupMatches).toHaveLength(4 * 6);
    expect([...new Set(groupMatches.map((m) => m.groupLabel))]).toEqual(['Group A', 'Group B', 'Group C', 'Group D']);
    const ko = out.matches.filter((m) => m.tieNumber !== null);
    expect(ko).toHaveLength(7);
    // The first knockout round comes after the last group round and names group places.
    const maxGroupRound = Math.max(...groupMatches.map((m) => m.round));
    expect(Math.min(...ko.map((m) => m.round))).toBe(maxGroupRound + 1);
    const firstRound = ko.filter((m) => m.round === maxGroupRound + 1);
    expect(firstRound.map((m) => [m.homeSlot, m.awaySlot])).toEqual([
      ['Group A, 1st', 'Group D, 2nd'],
      ['Group D, 1st', 'Group A, 2nd'],
      ['Group B, 1st', 'Group C, 2nd'],
      ['Group C, 1st', 'Group B, 2nd'],
    ]);
    expect(ko.map((m) => m.roundLabel)).toEqual(['Quarter-final', 'Quarter-final', 'Quarter-final', 'Quarter-final', 'Semi-final', 'Semi-final', 'Final']);
    // Match numbers are one unbroken run, group matches in matchday order.
    expect(out.matches.map((m) => m.matchNumber)).toEqual(Array.from({ length: out.matches.length }, (_, i) => i + 1));
  });

  it.each([
    // teams, row, groups, qualifiers, knockout size, byes, group sizes
    { n: 14, row: { groupCount: 3 }, sizes: [5, 5, 4], q: 6, size: 8, byes: 2 },
    { n: 13, row: { groupCount: 4, bestRunnersUp: 2 }, sizes: [4, 3, 3, 3], q: 10, size: 16, byes: 6 },
    { n: 12, row: { groupCount: 4, qualifiersPerGroup: 1 }, sizes: [3, 3, 3, 3], q: 4, size: 4, byes: 0 },
    { n: 17, row: { groupCount: 5, bestRunnersUp: 3 }, sizes: [4, 4, 3, 3, 3], q: 13, size: 16, byes: 3 },
    { n: 6, row: { groupCount: 2, qualifiersPerGroup: 1, bestRunnersUp: 1 }, sizes: [3, 3], q: 3, size: 4, byes: 1 },
  ])('$n teams, $row: groups $sizes, $q qualifiers, a field of $size with $byes bye(s)', ({ n, row, sizes, q, size, byes }) => {
    const out = gen('groups_knockout', n, row);
    expect(out.summary).toMatchObject({ groups: sizes, qualifiers: q, knockoutSize: size, byes });
    const ko = out.matches.filter((m) => m.tieNumber !== null);
    expect(ko).toHaveLength(q - 1);
    // Every qualifying place appears exactly once as a waiting slot somewhere in the knockout.
    const slots = ko.flatMap((m) => [m.homeSlot, m.awaySlot]).filter((s): s is string => !!s).map((s) => parseSlot(s));
    const places = slots.filter((s) => s && s.kind !== 'winner');
    expect(places).toHaveLength(q);
    expect(new Set(places.map((p) => JSON.stringify(p))).size).toBe(q);
    for (const group of out.matches.filter((m) => m.groupLabel)) expect(group.mustHaveWinner).toBe(false);
  });

  it('names the best runners-up as ranked slots, from the place after the qualifying places', () => {
    const out = gen('groups_knockout', 12, { groupCount: 4, bestRunnersUp: 2 });
    const slots = out.matches.flatMap((m) => [m.homeSlot, m.awaySlot]).filter((s): s is string => !!s);
    expect(slots).toContain('Best 3rd place, no. 1');
    expect(slots).toContain('Best 3rd place, no. 2');
  });

  it('never meets two places of one group in round 1 when it can be avoided (odd number of groups)', () => {
    const out = gen('groups_knockout', 15, { groupCount: 3 });
    const first = out.matches.filter((m) => m.tieNumber !== null && !m.homeSlot?.startsWith('winner'));
    for (const m of first) {
      const a = parseSlot(m.homeSlot);
      const b = parseSlot(m.awaySlot);
      if (a?.kind === 'group_place' && b?.kind === 'group_place') expect(a.groupLabel).not.toBe(b.groupLabel);
    }
  });

  it('uses two legs for groups (double round robin) and for the knockout ties', () => {
    const out = gen('groups_knockout', 8, { groupCount: 2, legs: 2 });
    expect(out.matches.filter((m) => m.groupLabel)).toHaveLength(2 * 6 * 2);
    expect(out.matches.filter((m) => m.tieNumber !== null)).toHaveLength(2 * 3);
  });

  it.each([
    [{ groupCount: 2, qualifiersPerGroup: 4 }, 6, 'fixtures_qualifiers_too_many'],
    [{ groupCount: 2, qualifiersPerGroup: 3 }, 6, 'fixtures_runners_up_too_many'],
    [{ groupCount: 2, qualifiersPerGroup: 1, bestRunnersUp: 3 }, 6, 'fixtures_runners_up_too_many'],
    [{ groupCount: 4 }, 6, 'fixtures_groups_too_many'],
    [{ groupCount: 1, qualifiersPerGroup: 1 }, 5, 'fixtures_too_few_qualifiers'],
  ] as Array<[StageSettingsRow, number, string]>)('refuses %j with %i teams: %s', (row, n, code) => {
    // qualifiersPerGroup 3 with groups of 3 leaves no next place for a runners-up default of 0, so make the case explicit.
    const withRunnersUp = code === 'fixtures_runners_up_too_many' && row.bestRunnersUp === undefined ? { ...row, bestRunnersUp: 1 } : row;
    expect(refusal(() => gen('groups_knockout', n, withRunnersUp)).code).toBe(code);
  });
});

describe('seeding', () => {
  it('a random draw is reproduced by its seed, and a different seed gives a different draw', () => {
    const a = gen('knockout', 16, {}, { seed: 'abc' });
    const b = gen('knockout', 16, {}, { seed: 'abc' });
    const c = gen('knockout', 16, {}, { seed: 'abd' });
    expect(b).toEqual(a);
    expect(c).not.toEqual(a);
    expect(seededShuffle(ids(20), 'x')).toEqual(seededShuffle(ids(20), 'x'));
    expect(newSeed()).not.toBe(newSeed());
    expect(newSeed()).toMatch(/^[0-9a-f]+$/);
  });
  it('by_entry_order ignores the seed and seeds in approval order', () => {
    const a = gen('knockout', 8, { seedingMode: 'by_entry_order' }, { seed: 'one' });
    const b = gen('knockout', 8, { seedingMode: 'by_entry_order' }, { seed: 'two' });
    expect(a).toEqual(b);
    // 1 v 8, 4 v 5, 2 v 7, 3 v 6.
    expect(a.matches.slice(0, 4).map((m) => [m.homeEntryId, m.awayEntryId])).toEqual([['e1', 'e8'], ['e4', 'e5'], ['e2', 'e7'], ['e3', 'e6']]);
  });
  it('the random draw never loses or repeats a team (many seeds)', () => {
    for (let i = 0; i < 30; i++) {
      const out = gen('round_robin', 9, {}, { seed: `s${i}` });
      expect(new Set(out.matches.flatMap(teamsIn)).size).toBe(9);
    }
  });
  it('manual: the pairings are the round-1 ties, the unpaired teams take the byes, and bad pairings are refused', () => {
    const s = { seedingMode: 'manual' as const };
    // 6 teams: 2 ties in round 1, 2 byes (e5, e6).
    const out = gen('knockout', 6, s, { pairings: [{ homeEntryId: 'e1', awayEntryId: 'e4' }, { homeEntryId: 'e3', awayEntryId: 'e2' }] });
    const round1 = out.matches.filter((m) => m.round === 1);
    expect(round1.map((m) => [m.homeEntryId, m.awayEntryId])).toEqual([['e1', 'e4'], ['e3', 'e2']]);
    expect(out.matches.filter((m) => m.round === 2).flatMap(teamsIn).sort()).toEqual(['e5', 'e6']);
    const bad = (pairings: Array<{ homeEntryId: string; awayEntryId: string }>) => refusal(() => gen('knockout', 6, s, { pairings })).code;
    expect(bad([{ homeEntryId: 'e1', awayEntryId: 'e4' }])).toBe('fixtures_manual_pairings');
    expect(bad([{ homeEntryId: 'e1', awayEntryId: 'e1' }, { homeEntryId: 'e3', awayEntryId: 'e2' }])).toBe('fixtures_manual_invalid');
    expect(bad([{ homeEntryId: 'e1', awayEntryId: 'e4' }, { homeEntryId: 'e4', awayEntryId: 'e2' }])).toBe('fixtures_manual_invalid');
    expect(bad([{ homeEntryId: 'e1', awayEntryId: 'zz' }, { homeEntryId: 'e3', awayEntryId: 'e2' }])).toBe('fixtures_manual_invalid');
    expect(refusal(() => gen('round_robin', 6, s)).code).toBe('fixtures_manual_only_knockout');
  });
});

describe('refusals', () => {
  it.each([0, 1])('%i team: a plain refusal that says how many there are, never an invented fixture', (n) => {
    const e = refusal(() => gen('knockout', n));
    expect(e.code).toBe('fixtures_too_few_entries');
    expect(e.message).toContain(n === 1 ? 'is 1' : 'are 0');
  });
  it('refuses an unknown format and an enormous field', () => {
    expect(refusal(() => gen('league_of_stars', 4)).code).toBe('fixtures_format_unknown');
    expect(refusal(() => gen('round_robin', 300)).code).toBe('fixtures_too_many_entries');
    expect(refusal(() => gen('round_robin', 100, { legs: 2 })).code).toBe('fixtures_too_many_matches');
  });
  it('roundRobinRounds on its own: 4 teams, 3 rounds, 6 pairs', () => {
    const rounds = roundRobinRounds(['a', 'b', 'c', 'd'], 1);
    expect(rounds).toHaveLength(3);
    expect(rounds.flat()).toHaveLength(6);
  });
});
