import {
  DEFAULT_ACCOUNT_HOLD_POST_CLOSURE_MONTHS,
  DEFAULT_BAD_FAITH_HOLD_MONTHS,
  DEFAULT_REPORT_APPEAL_WINDOW_DAYS,
  addDays,
  addUtcMonths,
  resolveAccountHoldPostClosureMonths,
  resolveBadFaithHoldMonths,
  resolveHoldRuleConfig,
  resolveReportAppealWindowDays,
  resolveReportHoldChildSafetyMinAccountAgeDays,
  resolveReportHoldUntriagedMaxDays,
} from './account-hold.config';

// backend/w6-hold-rule-extension (B-044). The three numbers are placeholders, so what matters here is that
// they are configuration, validated, and fall back to the default.

describe('account-hold configuration', () => {
  const names = ['REPORT_APPEAL_WINDOW_DAYS', 'ACCOUNT_HOLD_POST_CLOSURE_MONTHS', 'BAD_FAITH_HOLD_MONTHS'] as const;
  const original: Record<string, string | undefined> = {};
  beforeEach(() => names.forEach((n) => (original[n] = process.env[n])));
  afterEach(() =>
    names.forEach((n) => {
      if (original[n] === undefined) delete process.env[n];
      else process.env[n] = original[n];
    }),
  );

  it('defaults are 30 days, 6 months and 6 months', () => {
    expect(DEFAULT_REPORT_APPEAL_WINDOW_DAYS).toBe(30);
    expect(DEFAULT_ACCOUNT_HOLD_POST_CLOSURE_MONTHS).toBe(6);
    expect(DEFAULT_BAD_FAITH_HOLD_MONTHS).toBe(6);
    expect(resolveReportAppealWindowDays(undefined)).toBe(30);
    expect(resolveAccountHoldPostClosureMonths(undefined)).toBe(6);
    expect(resolveBadFaithHoldMonths(undefined)).toBe(6);
  });

  it('is overridable from the environment, read at call time', () => {
    process.env.REPORT_APPEAL_WINDOW_DAYS = '14';
    process.env.ACCOUNT_HOLD_POST_CLOSURE_MONTHS = '3';
    process.env.BAD_FAITH_HOLD_MONTHS = '12';
    expect(resolveReportAppealWindowDays()).toBe(14);
    expect(resolveAccountHoldPostClosureMonths()).toBe(3);
    expect(resolveBadFaithHoldMonths()).toBe(12);
    expect(resolveHoldRuleConfig()).toEqual({
      appealWindowDays: 14,
      postClosureMonths: 3,
      childSafetyMinAccountAgeDays: 7,
      untriagedMaxDays: 30,
    });
  });

  it.each([[''], ['  '], ['abc'], ['-5'], ['0'], ['1.5'], ['30 days'], ['1e3']])(
    'falls back to the default for an unusable value (%p)',
    (raw) => {
      expect(resolveReportAppealWindowDays(raw)).toBe(30);
      expect(resolveAccountHoldPostClosureMonths(raw)).toBe(6);
      expect(resolveBadFaithHoldMonths(raw)).toBe(6);
    },
  );

  it('the child-safety report numbers default to 7 days and 30 days, are overridable, and fall back when unusable', () => {
    expect(resolveReportHoldChildSafetyMinAccountAgeDays(undefined)).toBe(7);
    expect(resolveReportHoldUntriagedMaxDays(undefined)).toBe(30);
    expect(resolveReportHoldChildSafetyMinAccountAgeDays('3')).toBe(3);
    expect(resolveReportHoldUntriagedMaxDays('45')).toBe(45);
    for (const raw of ['', 'abc', '0', '-1', '2.5']) {
      expect(resolveReportHoldChildSafetyMinAccountAgeDays(raw)).toBe(7);
      expect(resolveReportHoldUntriagedMaxDays(raw)).toBe(30);
    }
    process.env.REPORT_HOLD_CHILD_SAFETY_MIN_ACCOUNT_AGE_DAYS = '5';
    process.env.REPORT_HOLD_UNTRIAGED_MAX_DAYS = '20';
    try {
      expect(resolveHoldRuleConfig()).toMatchObject({ childSafetyMinAccountAgeDays: 5, untriagedMaxDays: 20 });
    } finally {
      delete process.env.REPORT_HOLD_CHILD_SAFETY_MIN_ACCOUNT_AGE_DAYS;
      delete process.env.REPORT_HOLD_UNTRIAGED_MAX_DAYS;
    }
  });

  it('addDays / addUtcMonths do not mutate their input and use UTC calendar months', () => {
    const base = new Date('2026-08-31T12:00:00.000Z');
    expect(addDays(base, 1).toISOString()).toBe('2026-09-01T12:00:00.000Z');
    expect(addUtcMonths(new Date('2026-04-15T12:00:00.000Z'), 6).toISOString()).toBe('2026-10-15T12:00:00.000Z');
    expect(addUtcMonths(new Date('2026-10-15T12:00:00.000Z'), 6).toISOString()).toBe('2027-04-15T12:00:00.000Z');
    expect(base.toISOString()).toBe('2026-08-31T12:00:00.000Z');
  });
});
