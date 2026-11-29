import { RawMatchEvent } from '../../sports-data/sports-data-client';
import { deriveMomentum } from './momentum.util';

const HOME = 'home-team-1';
const AWAY = 'away-team-1';

function event(overrides: Partial<RawMatchEvent> & Pick<RawMatchEvent, 'time' | 'type'>): RawMatchEvent {
  return { team: { id: HOME, name: 'Home' }, ...overrides };
}

describe('deriveMomentum', () => {
  it('produces at least 90 bars for a match with no events (the MIN_BAR_COUNT floor)', () => {
    const chart = deriveMomentum([], HOME, false);
    expect(chart.bars).toHaveLength(90);
    expect(chart.bars.every((b) => b.home === 0 && b.away === 0)).toBe(true);
    expect(chart.markers).toHaveLength(0);
  });

  it('attributes a goal to the correct side by comparing event.team.id against homeTeamId', () => {
    const events = [event({ time: '23', type: 'Goal', team: { id: HOME, name: 'Home' }, player: 'Salah' })];
    const chart = deriveMomentum(events, HOME, false);

    const bar23 = chart.bars.find((b) => b.minute === 23)!;
    expect(bar23.home).toBeGreaterThan(0);
    expect(bar23.away).toBe(0);
  });

  it('spreads a goal contribution across a decaying window of minutes, not just the exact minute', () => {
    const events = [event({ time: '50', type: 'Goal', team: { id: HOME, name: 'Home' } })];
    const chart = deriveMomentum(events, HOME, false);

    const at50 = chart.bars.find((b) => b.minute === 50)!.home;
    const at48 = chart.bars.find((b) => b.minute === 48)!.home;
    const at60 = chart.bars.find((b) => b.minute === 60)!.home; // far outside the spread window

    expect(at50).toBeGreaterThan(at48);
    expect(at48).toBeGreaterThan(0);
    expect(at60).toBe(0);
  });

  it('gives an away-team goal a NEGATIVE effect on nothing else — it only ever adds to the away bar, never subtracts from home', () => {
    const events = [event({ time: '10', type: 'Goal', team: { id: AWAY, name: 'Away' } })];
    const chart = deriveMomentum(events, HOME, false);

    const bar10 = chart.bars.find((b) => b.minute === 10)!;
    expect(bar10.away).toBeGreaterThan(0);
    expect(bar10.home).toBe(0);
  });

  it('applies a negative dip for a red card to the carded team only', () => {
    const events = [event({ time: '76', type: 'Red Card', team: { id: AWAY, name: 'Away' } })];
    const chart = deriveMomentum(events, HOME, false);

    const bar76 = chart.bars.find((b) => b.minute === 76)!;
    expect(bar76.away).toBeLessThan(0);
    expect(bar76.home).toBe(0);
  });

  it('ignores an event type with no configured weight (e.g. Substitution) for intensity, but still creates no marker for it either', () => {
    const events = [event({ time: '55', type: 'Substitution', substituted: 'Player A', player: 'Player B' })];
    const chart = deriveMomentum(events, HOME, false);

    expect(chart.bars.every((b) => b.home === 0 && b.away === 0)).toBe(true);
    expect(chart.markers).toHaveLength(0);
  });

  it('creates a marker for every goal, card and VAR decision, but not for substitutions', () => {
    const events: RawMatchEvent[] = [
      event({ time: '23', type: 'Goal', player: 'Salah' }),
      event({ time: '33', type: 'Yellow Card', player: 'Caicedo' }),
      event({ time: '66', type: 'VAR Decision: Goal Disallowed' }),
      event({ time: '76', type: 'Red Card', player: 'Fernández' }),
      event({ time: '55', type: 'Substitution' }),
    ];
    const chart = deriveMomentum(events, HOME, false);

    expect(chart.markers.map((m) => m.type)).toEqual(['Goal', 'Yellow Card', 'VAR Decision: Goal Disallowed', 'Red Card']);
  });

  it('parses stoppage-time minute strings like "45+1" as their base minute for bucketing', () => {
    const events = [event({ time: '45+1', type: 'Goal' })];
    const chart = deriveMomentum(events, HOME, false);

    const marker = chart.markers[0];
    expect(marker.minute).toBe(45);
  });

  it('extends bar count beyond 90 when a live match minute is later than 90', () => {
    const chart = deriveMomentum([], HOME, true, 95);
    expect(chart.bars).toHaveLength(95);
  });

  it('extends bar count beyond 90 when the last event minute itself is later than 90 (a finished match with stoppage time)', () => {
    const events = [event({ time: '94', type: 'Goal' })];
    const chart = deriveMomentum(events, HOME, false);
    expect(chart.bars.length).toBeGreaterThanOrEqual(94);
  });

  const at = (chart: ReturnType<typeof deriveMomentum>, minute: number) => chart.bars.find((b) => b.minute === minute)!;
  const awayTeam = { id: AWAY, name: 'Away' };

  it('treats a scored penalty as a goal: same bar and a marker', () => {
    const chart = deriveMomentum([event({ time: '30', type: 'Penalty', player: 'Salah' })], HOME, false);

    expect(at(chart, 30).home).toBe(30);
    expect(chart.markers).toEqual([{ minute: 30, side: 'home', type: 'Penalty', label: 'Penalty: Salah' }]);
  });

  it('keeps an own goal on the filed side when only that reading matches the score', () => {
    const chart = deriveMomentum([event({ time: '12', type: 'Own Goal' })], HOME, false, undefined, { home: 1, away: 0 });

    expect(chart.markers[0].side).toBe('home');
    expect(at(chart, 12)).toMatchObject({ home: 30, away: 0 });
  });

  it('credits an own goal to the other side when only that reading matches the score', () => {
    const chart = deriveMomentum([event({ time: '12', type: 'Own Goal' })], HOME, false, undefined, { home: 0, away: 1 });

    expect(chart.markers[0].side).toBe('away');
    expect(at(chart, 12)).toMatchObject({ home: 0, away: 30 });
  });

  it.each([
    ['there is no score', undefined],
    ['the score is not known yet', { home: null, away: null }],
    ['neither reading matches', { home: 3, away: 3 }],
  ])('draws a neutral own goal marker with no bar when %s', (_name, score) => {
    const chart = deriveMomentum([event({ time: '12', type: 'Own Goal' })], HOME, false, undefined, score);

    expect(chart.markers).toEqual([{ minute: 12, side: null, type: 'Own Goal', label: 'Own Goal' }]);
    expect(chart.bars.every((b) => b.home === 0 && b.away === 0)).toBe(true);
  });

  it('leaves own goals neutral when both readings match the score', () => {
    const events = [event({ time: '12', type: 'Own Goal' }), event({ time: '70', type: 'Own Goal', team: awayTeam })];
    const chart = deriveMomentum(events, HOME, false, undefined, { home: 1, away: 1 });

    expect(chart.markers.map((m) => m.side)).toEqual([null, null]);
  });

  it('counts a Goal and a Penalty row for the same team and minute once, keeping the Goal', () => {
    const events = [event({ time: '40', type: 'Penalty' }), event({ time: '40', type: 'Goal' })];
    const chart = deriveMomentum(events, HOME, false);

    expect(chart.markers.map((m) => m.type)).toEqual(['Goal']);
    expect(at(chart, 40).home).toBe(30);
  });

  it('uses the de-duplicated goals to settle an own goal side', () => {
    const events = [
      event({ time: '40', type: 'Goal' }),
      event({ time: '40', type: 'Penalty' }),
      event({ time: '60', type: 'Own Goal', team: awayTeam }),
    ];
    const chart = deriveMomentum(events, HOME, false, undefined, { home: 2, away: 0 });

    expect(chart.markers.find((m) => m.type === 'Own Goal')!.side).toBe('home');
  });

  it('does not merge two goals, or a goal and a penalty by different teams, in the same minute', () => {
    const goals = deriveMomentum([event({ time: '40', type: 'Goal' }), event({ time: '40', type: 'Goal' })], HOME, false);
    const teams = deriveMomentum(
      [event({ time: '40', type: 'Goal' }), event({ time: '40', type: 'Penalty', team: awayTeam })],
      HOME,
      false,
    );

    expect(goals.markers).toHaveLength(2);
    expect(teams.markers).toHaveLength(2);
  });

  it('ignores a missed penalty', () => {
    const chart = deriveMomentum([event({ time: '30', type: 'Missed Penalty' })], HOME, false);

    expect(chart.markers).toHaveLength(0);
    expect(chart.bars.every((b) => b.home === 0 && b.away === 0)).toBe(true);
  });

  it('gives a yellow card a marker and keeps its small dip', () => {
    const chart = deriveMomentum([event({ time: '33', type: 'Yellow Card', player: 'Caicedo' })], HOME, false);

    expect(chart.markers[0]).toMatchObject({ type: 'Yellow Card', side: 'home', label: 'Yellow Card: Caicedo' });
    expect(at(chart, 33).home).toBe(-5);
  });
});
