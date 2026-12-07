import { localTimeToUtc } from './tournament-time.util';
import { planSchedule, ScheduleMatch } from './tournament-schedule';

// TRN-4B. Scheduling help: one match per interval, across venues, a team never in two matches at once, and local time in the
// tournament's own timezone turned into UTC.

const m = (id: string, round: number, home: string | null, away: string | null, n = Number(id.replace(/\D/g, '')), leg: number | null = null): ScheduleMatch => ({
  id,
  matchNumber: n,
  round,
  leg,
  homeEntryId: home,
  awayEntryId: away,
});
const start = Date.UTC(2027, 5, 1, 9, 0);
const at = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
const plan = (matches: ScheduleMatch[], extra: Partial<Parameters<typeof planSchedule>[0]> = {}) =>
  planSchedule({ matches, startMs: start, intervalMinutes: 90, venues: [], slotsPerVenue: 1, busy: [], ...extra });

describe('local time in the tournament’s own timezone', () => {
  it.each([
    ['Europe/London', '2027-07-01T10:00', '2027-07-01T09:00:00.000Z'],
    ['Europe/London', '2027-01-15T10:00', '2027-01-15T10:00:00.000Z'],
    ['Africa/Lagos', '2027-07-01T10:00', '2027-07-01T09:00:00.000Z'],
    ['America/New_York', '2027-03-14T10:00', '2027-03-14T14:00:00.000Z'],
    ['America/New_York', '2027-03-13T10:00', '2027-03-13T15:00:00.000Z'],
    ['Asia/Kolkata', '2027-07-01T10:00', '2027-07-01T04:30:00.000Z'],
    ['Pacific/Auckland', '2027-07-01T10:00', '2027-06-30T22:00:00.000Z'],
    ['UTC', '2027-07-01T10:00:30', '2027-07-01T10:00:30.000Z'],
  ])('%s %s -> %s', (zone, local, utc) => {
    expect(localTimeToUtc(local, zone)?.toISOString()).toBe(utc);
  });
  it.each(['2027-13-01T10:00', '2027-02-30T10:00', '2027-07-01T25:00', '2027-07-01', 'tomorrow', '2027-07-01T10:00Z', '2027-07-01T10:00+01:00'])('refuses %s', (text) => {
    expect(localTimeToUtc(text, 'UTC')).toBeNull();
  });
});

describe('planSchedule', () => {
  it('gives matches a time one interval apart, in match order, with no venue', () => {
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd'), m('m3', 1, 'e', 'f')]);
    expect(out.placed.map((p) => [p.id, p.scheduledAt.toISOString(), p.venueName])).toEqual([
      ['m1', at(0), null],
      ['m2', at(90), null],
      ['m3', at(180), null],
    ]);
    expect(out.unplaced).toEqual([]);
  });
  it('puts matches side by side across venues round robin, a slot at a time', () => {
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd'), m('m3', 1, 'e', 'f'), m('m4', 1, 'g', 'h'), m('m5', 1, 'i', 'j')], { venues: ['North', 'South'] });
    expect(out.placed.map((p) => [p.id, p.scheduledAt.toISOString(), p.venueName])).toEqual([
      ['m1', at(0), 'North'],
      ['m2', at(0), 'South'],
      ['m3', at(90), 'North'],
      ['m4', at(90), 'South'],
      ['m5', at(180), 'North'],
    ]);
  });
  it('slotsPerVenue is how many matches a venue holds at once', () => {
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd'), m('m3', 1, 'e', 'f')], { venues: ['Main'], slotsPerVenue: 2 });
    expect(out.placed.map((p) => p.scheduledAt.toISOString())).toEqual([at(0), at(0), at(90)]);
    expect(out.placed.every((p) => p.venueName === 'Main')).toBe(true);
  });
  it('a later round never starts before the earlier one has been given its last slot', () => {
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd'), m('m3', 2, 'a', 'c')], { venues: ['One', 'Two', 'Three'] });
    expect(out.placed.find((p) => p.id === 'm3')?.scheduledAt.toISOString()).toBe(at(90));
  });
  it('a second leg comes after every first leg of the round', () => {
    const out = plan([m('m1', 1, 'a', 'b', 1, 1), m('m2', 1, 'c', 'd', 2, 1), m('m3', 1, 'b', 'a', 3, 2), m('m4', 1, 'd', 'c', 4, 2)]);
    const times = Object.fromEntries(out.placed.map((p) => [p.id, p.scheduledAt.getTime()]));
    expect(Math.max(times.m1, times.m2)).toBeLessThan(Math.min(times.m3, times.m4));
  });
  it('never puts a team in two matches at once: the clash moves to the next free slot (a team already booked elsewhere)', () => {
    // a is already playing at the first two slots in another stage.
    const busy = [{ entryId: 'a', at: start }, { entryId: 'a', at: start + 90 * 60_000 }];
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd')], { venues: ['One', 'Two'], busy });
    const m1 = out.placed.find((p) => p.id === 'm1')!;
    expect(m1.scheduledAt.toISOString()).toBe(at(180));
    expect(out.placed.find((p) => p.id === 'm2')?.scheduledAt.toISOString()).toBe(at(0));
  });
  it('a booking inside one interval of a slot counts as a clash (the slot is as long as the interval)', () => {
    const out = plan([m('m1', 1, 'a', 'b')], { busy: [{ entryId: 'b', at: start - 30 * 60_000 }] });
    expect(out.placed[0].scheduledAt.toISOString()).toBe(at(90));
  });
  it('the same team twice in one round (a hand-made fixture list) is put in different slots, never together', () => {
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'a', 'c')], { venues: ['One', 'Two'] });
    const [x, y] = out.placed.map((p) => p.scheduledAt.getTime());
    expect(x).not.toBe(y);
  });
  it('returns the matches it could not place instead of inventing a time', () => {
    const busy = Array.from({ length: 400 }, (_, i) => ({ entryId: 'a', at: start + i * 90 * 60_000 }));
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd')], { busy });
    expect(out.unplaced).toEqual([{ id: 'm1', matchNumber: 1, reason: 'team_clash' }]);
    expect(out.placed.map((p) => p.id)).toEqual(['m2']);
  });
  it('a match with a waiting slot (no team yet) cannot clash and is simply placed in order', () => {
    const out = plan([m('m1', 1, 'a', 'b'), m('m2', 2, null, null)]);
    expect(out.placed.map((p) => p.scheduledAt.toISOString())).toEqual([at(0), at(90)]);
  });
  it('is deterministic', () => {
    const list = [m('m3', 1, 'e', 'f'), m('m1', 1, 'a', 'b'), m('m2', 1, 'c', 'd')];
    expect(plan(list)).toEqual(plan([...list].reverse()));
  });
});
