import { isVoidingMatch, Placeable, placeEntries, scoreEntry, scorePrediction } from './competition-ranking.util';

// R117 (B-100): the pure scoring and ranking rules.

const g = (home: number, away: number) => ({ home, away });
const at = (hour: number) => new Date(Date.UTC(2027, 0, 1, hour));

const entry = (entryId: string, score: number | null, over: Partial<Placeable> = {}): Placeable => ({
  entryId,
  userId: `u-${entryId}`,
  score,
  reachedAt: null,
  submittedAt: at(10),
  picks: null,
  ...over,
});
const order = (entries: Placeable[], min?: number) => placeEntries(entries, min).map((p) => p.entryId);

describe('scorePrediction', () => {
  it.each([
    ['exact home win', g(2, 1), g(2, 1), 3, true],
    ['exact draw', g(0, 0), g(0, 0), 3, true],
    ['right home win', g(3, 0), g(2, 1), 1, true],
    ['right away win', g(0, 1), g(1, 4), 1, true],
    ['right draw', g(1, 1), g(2, 2), 1, true],
    ['wrong winner', g(2, 1), g(1, 2), 0, false],
    ['draw predicted, a winner', g(1, 1), g(1, 0), 0, false],
    ['missing', null, g(0, 0), 0, false],
  ])('%s', (_label, prediction, result, points, outcomeCorrect) => {
    expect(scorePrediction(prediction, result)).toEqual({ points, outcomeCorrect });
  });
});

describe('scoreEntry', () => {
  const results = new Map([
    ['f1', g(2, 1)],
    ['f2', g(0, 0)],
    ['f3', g(1, 3)],
  ]);

  it('sums the points and gives right outcomes as a percentage of the non-void fixtures', () => {
    const predictions = new Map([
      ['f1', g(2, 1)], // exact
      ['f2', g(1, 1)], // outcome
    ]);
    // f3 is missing: it scores 0 and still counts in the percentage.
    expect(scoreEntry(results, predictions)).toEqual({ score: 4, accuracy: 67 });
  });

  it('ignores a prediction on a void fixture (one that is not in the results)', () => {
    expect(scoreEntry(new Map([['f1', g(2, 1)]]), new Map([['f1', g(2, 1)], ['void', g(5, 5)]]))).toEqual({
      score: 3,
      accuracy: 100,
    });
  });

  it('every fixture void: no points and no accuracy', () => {
    expect(scoreEntry(new Map(), new Map([['f1', g(1, 0)]]))).toEqual({ score: 0, accuracy: null });
  });
});

describe('isVoidingMatch', () => {
  it.each([
    ['postponed', 'Postponed', true],
    ['cancelled', 'Cancelled', true],
    // derivePhase files an abandoned match under 'live'.
    ['live', 'Abandoned', true],
    ['live', 'Match ABANDONED', true],
    ['live', 'Second half', false],
    ['live', 'Suspended', false],
    ['finished', 'Finished', false],
    ['scheduled', null, false],
  ])('%s / %s -> %s', (status, statusDetail, expected) => {
    expect(isVoidingMatch({ status, statusDetail })).toBe(expected);
  });
});

describe('placeEntries', () => {
  it('ranks by score, highest first, 1-based', () => {
    expect(placeEntries([entry('low', 1), entry('high', 9), entry('mid', 4)])).toEqual([
      { entryId: 'high', userId: 'u-high', rank: 1 },
      { entryId: 'mid', userId: 'u-mid', rank: 2 },
      { entryId: 'low', userId: 'u-low', rank: 3 },
    ]);
  });

  it('a tie goes to the earlier submission, then the entry id', () => {
    expect(order([entry('b', 5, { submittedAt: at(11) }), entry('c', 5), entry('a', 5)])).toEqual(['a', 'c', 'b']);
  });

  it('a vote tie goes to whoever reached the count first, before the earlier submission', () => {
    expect(
      order([
        entry('early-submit', 2, { reachedAt: at(15), submittedAt: at(1) }),
        entry('early-reach', 2, { reachedAt: at(12), submittedAt: at(9) }),
      ]),
    ).toEqual(['early-reach', 'early-submit']);
  });

  it('a player places once: the next player takes the next rank', () => {
    expect(placeEntries([entry('x1', 9, { userId: 'x' }), entry('x2', 8, { userId: 'x' }), entry('y', 7)])).toEqual([
      { entryId: 'x1', userId: 'x', rank: 1 },
      { entryId: 'y', userId: 'u-y', rank: 2 },
    ]);
  });

  it('community vote: no votes at all places nobody', () => {
    expect(placeEntries([entry('a', 0), entry('b', 0)], 1)).toEqual([]);
  });

  it('community vote: one vote is enough, and the unvoted entry does not place', () => {
    expect(order([entry('a', 0), entry('b', 1)], 1)).toEqual(['b']);
  });

  it('custom scores: a zero places, an unscored entry does not', () => {
    expect(order([entry('zero', 0), entry('none', null), entry('ten', 10)])).toEqual(['ten', 'zero']);
  });
});

// R120: a Prediction entry needs at least one saved pick to place.
describe('placeEntries and saved picks', () => {
  it('never places a Prediction entry with no pick, even when fewer than three did better', () => {
    expect(order([entry('none', 0, { picks: 0 }), entry('one', 0, { picks: 1 })])).toEqual(['one']);
  });

  it('places nobody when nobody picked', () => {
    expect(order([entry('a', 0, { picks: 0 }), entry('b', 0, { picks: 0 })])).toEqual([]);
  });

  it('does not take the player’s one place with a pickless entry', () => {
    expect(order([entry('a1', 0, { userId: 'a', picks: 0 }), entry('a2', 0, { userId: 'a', picks: 3 })])).toEqual(['a2']);
  });

  it('leaves Commentary (picks null) to the vote rule', () => {
    expect(order([entry('voted', 1), entry('none', 0)], 1)).toEqual(['voted']);
  });
});
