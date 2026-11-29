import { deriveMomentum } from '../modules/sports/momentum.util';
import { normalizeProviderEvents } from './normalize-provider-events';
import { RawMatchEvent } from './sports-data-client';

const HOME = 'home-team-1';
const awayTeam = { id: 'away-team-1', name: 'Away' };

function event(overrides: Partial<RawMatchEvent> & Pick<RawMatchEvent, 'type'>): RawMatchEvent {
  return { team: { id: HOME, name: 'Home' }, time: '40', ...overrides };
}

const one = (row: RawMatchEvent) => normalizeProviderEvents([row])[0];

describe('normalizeProviderEvents', () => {
  it('swaps the two names of a substitution, so player is coming on', () => {
    expect(one(event({ type: 'Substitution', player: 'Off Man', substituted: 'On Man' }))).toMatchObject({
      player: 'On Man',
      substituted: 'Off Man',
    });
  });

  it('swaps the two ids with the names when the row has the second id', () => {
    const row = event({ type: 'Substitution', player: 'Off', substituted: 'On', playerId: 1, assistingPlayerId: 2 });

    expect(one(row)).toMatchObject({ playerId: 2, assistingPlayerId: 1 });
  });

  it('leaves the ids alone when the row has no second id', () => {
    const result = one(event({ type: 'Substitution', player: 'Off', substituted: 'On', playerId: 1 }));

    expect(result.playerId).toBe(1);
    expect(result.assistingPlayerId).toBeUndefined();
  });

  it.each(['(pen)', '(Pen.)', '(PENALTY)', '[pen]'])('reads a Goal tagged %s as a Penalty with a clean name', (tag) => {
    expect(one(event({ type: 'Goal', player: `A. Scorer ${tag}` }))).toMatchObject({ type: 'Penalty', player: 'A. Scorer' });
  });

  it.each(['(OG)', '(og.)', '(Own Goal)', '[og]'])('reads a Goal tagged %s as an Own Goal with a clean name', (tag) => {
    expect(one(event({ type: 'Goal', player: `A. Scorer ${tag}` }))).toMatchObject({ type: 'Own Goal', player: 'A. Scorer' });
  });

  it.each([
    ['(pen)', 'Penalty'],
    ['(OG)', 'Own Goal'],
  ])('finds %s in the assist, the type or a field the parsers do not list', (tag, type) => {
    expect(one(event({ type: 'Goal', player: 'A. Scorer', assist: tag }))).toMatchObject({
      type,
      player: 'A. Scorer',
      assist: null,
    });
    expect(one(event({ type: `Goal ${tag}`, player: 'A. Scorer' }))).toMatchObject({ type, player: 'A. Scorer' });
    const extra = { ...event({ type: 'Goal' }), note: `Header ${tag}` } as RawMatchEvent;
    expect(one(extra)).toMatchObject({ type, note: 'Header' });
  });

  it('treats a goal carrying both tags as an own goal', () => {
    expect(one(event({ type: 'Goal', player: 'A. Scorer (pen)', assist: '(OG)' }))).toMatchObject({
      type: 'Own Goal',
      player: 'A. Scorer',
      assist: null,
    });
  });

  it('leaves a plain goal, a literal Own Goal and unrelated types untouched', () => {
    const rows = [
      event({ type: 'Goal', player: 'A. Scorer', assist: 'B. Helper' }),
      event({ type: 'Own Goal', player: 'C. Unlucky' }),
      event({ type: 'Yellow Card', player: 'D. Booked (pen)' }),
      event({ type: 'VAR Penalty', player: 'E. Fouled' }),
      event({ type: 'Something New' }),
    ];

    expect(normalizeProviderEvents(rows)).toEqual(rows);
  });

  it.each(['Missed Penalty', 'penalty missed', 'Penalty Missed'])('files "%s" as Missed Penalty', (type) => {
    expect(one(event({ type })).type).toBe('Missed Penalty');
  });

  it('counts a Goal and a Penalty row for the same team and minute once, keeping the Goal', () => {
    const result = normalizeProviderEvents([event({ type: 'Penalty' }), event({ type: 'Goal' })]);

    expect(result.map((e) => e.type)).toEqual(['Goal']);
  });

  it('counts a Penalty row and a tagged Goal for the same team and minute as one penalty', () => {
    const result = normalizeProviderEvents([event({ type: 'Penalty' }), event({ type: 'Goal', player: 'A (pen)' })]);

    expect(result).toEqual([expect.objectContaining({ type: 'Penalty', player: 'A' })]);
  });

  it('lets one Goal absorb at most one Penalty', () => {
    const result = normalizeProviderEvents([event({ type: 'Penalty' }), event({ type: 'Penalty' }), event({ type: 'Goal' })]);

    expect(result.map((e) => e.type)).toEqual(['Penalty', 'Goal']);
  });

  it('does not merge two goals, or a goal and a penalty by different teams, in the same minute', () => {
    expect(normalizeProviderEvents([event({ type: 'Goal' }), event({ type: 'Goal' })])).toHaveLength(2);
    expect(normalizeProviderEvents([event({ type: 'Goal' }), event({ type: 'Goal', player: 'A (pen)' })])).toHaveLength(2);
    expect(normalizeProviderEvents([event({ type: 'Goal' }), event({ type: 'Penalty', team: awayTeam })])).toHaveLength(2);
  });

  it('returns an empty list for an empty list', () => {
    expect(normalizeProviderEvents([])).toEqual([]);
  });

  it('does not change the rows it was given', () => {
    const rows = [
      event({ type: 'Substitution', player: 'Off', substituted: 'On', playerId: 1, assistingPlayerId: 2 }),
      event({ type: 'Goal', player: 'A. Scorer (pen)' }),
      event({ type: 'Penalty', time: '70' }),
      event({ type: 'Goal', time: '70' }),
    ];
    const copy = structuredClone(rows);

    normalizeProviderEvents(rows);

    expect(rows).toEqual(copy);
  });

  describe('as read by the momentum chart', () => {
    const chartOf = (rows: RawMatchEvent[], score?: { home: number; away: number }) =>
      deriveMomentum(normalizeProviderEvents(rows), HOME, false, undefined, score);

    it('draws a tagged penalty once, as a goal with a marker', () => {
      const chart = chartOf([event({ type: 'Goal', player: 'Salah (pen)' })]);

      expect(chart.markers).toEqual([{ minute: 40, side: 'home', type: 'Penalty', label: 'Penalty: Salah' }]);
      expect(chart.bars[39].home).toBe(30);
    });

    it('marks a tagged own goal and credits the opposition', () => {
      const chart = chartOf([event({ type: 'Goal', player: 'Keane (OG)' })], { home: 0, away: 1 });

      expect(chart.markers).toEqual([{ minute: 40, side: 'away', type: 'Own Goal', label: 'Own Goal: Keane' }]);
      expect(chart.bars[39]).toMatchObject({ home: 0, away: 30 });
    });

    it('uses the de-duplicated goals to settle an own goal side', () => {
      const chart = chartOf(
        [event({ type: 'Goal' }), event({ type: 'Penalty' }), event({ type: 'Own Goal', time: '60', team: awayTeam })],
        { home: 2, away: 0 },
      );

      expect(chart.markers.find((m) => m.type === 'Own Goal')!.side).toBe('home');
    });
  });
});
