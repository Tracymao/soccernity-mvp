import { accountAgeInDays, followLimitsForAge, followLimitsFor } from './follow-pacing.constants';

// The pacing table, at every boundary. If the anchor numbers are retuned in follow-pacing.constants.ts, this is the
// spec to update.
describe('follow pacing table', () => {
  it.each([
    // [account day, tier, per day, per hour]
    [0, 'new', 20, 10],
    [1, 'new', 22, 10], // 20 + 80 * 1/27 = 22.96, rounded down
    [13, 'new', 58, 10], // 20 + 80 * 13/27 = 58.5
    [26, 'new', 97, 10], // 20 + 80 * 26/27 = 97.03
    [27, 'new', 100, 10],
    [28, 'established', 150, 25],
    [29, 'established', 150, 25], // 150 + 50 * 1/151 = 150.33
    [100, 'established', 173, 25], // 150 + 50 * 72/151 = 173.8
    [178, 'established', 199, 25], // 150 + 50 * 150/151 = 199.5
    [179, 'established', 200, 25],
    [180, 'well_established', 200, 50],
    [181, 'well_established', 201, 50], // 200 + 300 * 1/185 = 201.6
    [272, 'well_established', 349, 50], // 200 + 300 * 92/185 = 349.2
    [364, 'well_established', 498, 50], // 200 + 300 * 184/185 = 498.9
    [365, 'well_established', 500, 50],
    [366, 'well_established', 500, 50],
    [2000, 'well_established', 500, 50],
  ])('day %i is tier %s with %i a day and %i an hour', (day, tier, perDay, perHour) => {
    expect(followLimitsForAge(day)).toEqual({ tier, perDay, perHour });
  });

  it('the hourly limit steps up at day 28 and again at day 180, and not before', () => {
    expect(followLimitsForAge(27).perHour).toBe(10);
    expect(followLimitsForAge(28).perHour).toBe(25);
    expect(followLimitsForAge(179).perHour).toBe(25);
    expect(followLimitsForAge(180).perHour).toBe(50);
  });

  it('the daily limit never goes down as an account gets older', () => {
    let previous = 0;
    for (let day = 0; day <= 400; day += 1) {
      const { perDay } = followLimitsForAge(day);
      expect(perDay).toBeGreaterThanOrEqual(previous);
      previous = perDay;
    }
  });

  it('counts the age in whole days, and an account stamped slightly in the future is day 0', () => {
    const now = new Date('2026-12-17T12:00:00.000Z');
    expect(accountAgeInDays(new Date('2026-12-17T11:59:00.000Z'), now)).toBe(0);
    expect(accountAgeInDays(new Date('2026-12-16T12:00:00.000Z'), now)).toBe(1);
    expect(accountAgeInDays(new Date('2026-12-16T12:00:00.001Z'), now)).toBe(0);
    expect(accountAgeInDays(new Date('2026-12-18T12:00:00.000Z'), now)).toBe(0);
    expect(followLimitsFor(new Date('2026-11-19T12:00:00.000Z'), now)).toMatchObject({ tier: 'established' }); // day 28
  });
});
