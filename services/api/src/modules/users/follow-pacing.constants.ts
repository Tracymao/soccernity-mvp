// How many follows an account may create, by how old the account is. The ONLY signal used is the account's age
// (User.createdAt); nothing else about the account changes these numbers. Every new follow counts: a direct follow of
// an adult, a direct follow of a minor, and a follow request to a minor all count the same. To tune the pacing, edit
// the numbers in FOLLOW_PACING_TIERS and nothing else; follow-pacing.constants.spec.ts pins the boundaries.
//
// Daily limits rise evenly, one step a day, from the tier's first day to its last, and are rounded down:
//   limit(day) = floor(startPerDay + (endPerDay - startPerDay) * (day - fromDay) / (toDay - fromDay))
// "day" is the number of whole days since the account was created (day 0 is the first 24 hours). The hourly limit is
// flat inside a tier.
//
//   Tier              Account age        Per day (rolling 24 hours)               Per hour (rolling 60 minutes)
//   new               0-27 days          20 on day 0 rising to 100 on day 27      10
//   established       28-179 days        150 on day 28 rising to 200 on day 179   25
//   well_established  180 days or more   200 on day 180 rising to 500 on day 365,  50
//                                        then 500
export interface FollowPacingTier {
  readonly name: 'new' | 'established' | 'well_established';
  /** First account day of the tier (inclusive). */
  readonly fromDay: number;
  /** Last account day on which the daily limit still rises (inclusive). For the last tier, the plateau starts here. */
  readonly toDay: number;
  readonly startPerDay: number;
  readonly endPerDay: number;
  readonly perHour: number;
}

export const FOLLOW_PACING_TIERS: readonly FollowPacingTier[] = [
  { name: 'new', fromDay: 0, toDay: 27, startPerDay: 20, endPerDay: 100, perHour: 10 },
  { name: 'established', fromDay: 28, toDay: 179, startPerDay: 150, endPerDay: 200, perHour: 25 },
  { name: 'well_established', fromDay: 180, toDay: 365, startPerDay: 200, endPerDay: 500, perHour: 50 },
];

export const FOLLOW_PACING_DAY_MS = 24 * 60 * 60 * 1000;
export const FOLLOW_PACING_HOUR_MS = 60 * 60 * 1000;

export interface FollowLimits {
  tier: FollowPacingTier['name'];
  perDay: number;
  perHour: number;
}

/** Whole days between two instants (never negative; a clock slightly behind the account's own timestamp is day 0). */
export function accountAgeInDays(createdAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / FOLLOW_PACING_DAY_MS));
}

export function followLimitsForAge(ageDays: number): FollowLimits {
  const day = Math.max(0, Math.floor(ageDays));
  const tier = [...FOLLOW_PACING_TIERS].reverse().find((t) => day >= t.fromDay) ?? FOLLOW_PACING_TIERS[0];
  const into = Math.min(day, tier.toDay) - tier.fromDay;
  const span = tier.toDay - tier.fromDay;
  const perDay = Math.floor(tier.startPerDay + ((tier.endPerDay - tier.startPerDay) * into) / span);
  return { tier: tier.name, perDay, perHour: tier.perHour };
}

export function followLimitsFor(createdAt: Date, now: Date = new Date()): FollowLimits {
  return followLimitsForAge(accountAgeInDays(createdAt, now));
}

// The words a person sees when over a limit. The same for every target, so it says nothing about who was tried.
export const FOLLOW_TOO_QUICKLY_MESSAGE = "You're following people too quickly. Please wait a little and try again.";

// A declined follow request cannot be repeated for this long; the request then answers the same words as a pending one.
export const FOLLOW_REQUEST_REPEAT_AFTER_DECLINE_DAYS = 30;
