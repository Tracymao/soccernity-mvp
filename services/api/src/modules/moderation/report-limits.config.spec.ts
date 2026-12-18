import { DEFAULT_REPORT_DAILY_LIMIT, resolveReportDailyLimit } from './report-limits.config';

describe('resolveReportDailyLimit', () => {
  it('defaults to 20', () => {
    expect(DEFAULT_REPORT_DAILY_LIMIT).toBe(20);
    expect(resolveReportDailyLimit(undefined)).toBe(20);
    expect(resolveReportDailyLimit('')).toBe(20);
  });

  it('takes a positive whole number', () => {
    expect(resolveReportDailyLimit('5')).toBe(5);
    expect(resolveReportDailyLimit(' 30 ')).toBe(30);
  });

  it.each(['0', '-3', '2.5', 'abc', '1e2'])('falls back to the default for %s', (raw) => {
    expect(resolveReportDailyLimit(raw)).toBe(20);
  });

  it('reads REPORT_DAILY_LIMIT when given nothing', () => {
    const before = process.env.REPORT_DAILY_LIMIT;
    try {
      process.env.REPORT_DAILY_LIMIT = '7';
      expect(resolveReportDailyLimit()).toBe(7);
    } finally {
      if (before === undefined) delete process.env.REPORT_DAILY_LIMIT;
      else process.env.REPORT_DAILY_LIMIT = before;
    }
  });
});
