import {
  GUARDIAN_CONTACT_CEILING_ESTABLISHED,
  GUARDIAN_CONTACT_CEILING_NEW_ACCOUNT,
  GUARDIAN_CONTACT_NEW_ACCOUNT_DAYS,
  accountAgeDays,
  guardianContactCeilingFor,
} from './guardian-contact-ceiling.constants';

const NOW = new Date('2026-12-17T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

describe('guardian contact ceiling constants', () => {
  it('is 50 a day for a new account and 200 for an established one, over 24 hours', () => {
    expect(GUARDIAN_CONTACT_CEILING_NEW_ACCOUNT).toEqual({ perDay: 50, windowSeconds: 86_400 });
    expect(GUARDIAN_CONTACT_CEILING_ESTABLISHED).toEqual({ perDay: 200, windowSeconds: 86_400 });
    expect(GUARDIAN_CONTACT_NEW_ACCOUNT_DAYS).toBe(28);
  });

  it('treats an account under 28 days old as new, and 28 days or more as established', () => {
    expect(guardianContactCeilingFor(daysAgo(0), NOW).perDay).toBe(50);
    expect(guardianContactCeilingFor(daysAgo(27), NOW).perDay).toBe(50);
    expect(guardianContactCeilingFor(daysAgo(28), NOW).perDay).toBe(200);
    expect(guardianContactCeilingFor(daysAgo(900), NOW).perDay).toBe(200);
  });

  it('counts whole days and never goes negative', () => {
    expect(accountAgeDays(new Date(NOW.getTime() - 27.9 * 86_400_000), NOW)).toBe(27);
    expect(accountAgeDays(new Date(NOW.getTime() + 86_400_000), NOW)).toBe(0);
  });
});
