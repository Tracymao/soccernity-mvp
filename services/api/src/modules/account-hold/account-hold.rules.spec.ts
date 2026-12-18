import { HoldRuleConfig } from './account-hold.config';
import {
  InvolvedReport,
  appealWindowLapsed,
  isLiveMinorReport,
  reportCountsForSubject,
  reportIsTriaged,
  findActiveAccountHold,
  reportClosedAt,
  reportHoldType,
  resolveAccountHold,
  strongestHoldType,
  strongestReportHold,
} from './account-hold.rules';

// backend/w6-hold-rule-extension (B-044; Decision Log #376). The closure predicate and the hold rules, with
// `now` explicit at every boundary. NUMBERS here are the placeholder defaults (30 days, 6 months), passed in.

const CFG: HoldRuleConfig = { appealWindowDays: 30, postClosureMonths: 6, childSafetyMinAccountAgeDays: 7, untriagedMaxDays: 30 };
const d = (iso: string) => new Date(iso);

function report(over: Partial<InvolvedReport>): InvolvedReport {
  return {
    status: 'open',
    appealStatus: null,
    reviewedAt: null,
    appealReviewedAt: null,
    isReporter: false,
    isSubject: true,
    ...over,
  };
}

describe('reportClosedAt (the one closure predicate)', () => {
  it('open report: not closed', () => {
    expect(reportClosedAt(report({}), 30)).toBeNull();
  });

  it('dismissed (status reviewed): closed at reviewedAt', () => {
    const at = d('2026-11-01T10:00:00.000Z');
    expect(reportClosedAt(report({ status: 'reviewed', reviewedAt: at }), 30)).toEqual(at);
  });

  it('actioned with no appeal: closes at reviewedAt + the appeal window', () => {
    const at = d('2026-11-01T10:00:00.000Z');
    expect(reportClosedAt(report({ status: 'actioned', reviewedAt: at }), 30)).toEqual(d('2026-12-01T10:00:00.000Z'));
    expect(reportClosedAt(report({ status: 'actioned', reviewedAt: at }), 7)).toEqual(d('2026-11-08T10:00:00.000Z'));
  });

  it('actioned with an appeal still pending: not closed', () => {
    expect(reportClosedAt(report({ status: 'actioned', appealStatus: 'pending', reviewedAt: d('2026-11-01T00:00:00.000Z') }), 30)).toBeNull();
  });

  it('actioned with the appeal upheld: closed at appealReviewedAt (not reviewedAt + window)', () => {
    const closed = reportClosedAt(
      report({
        status: 'actioned',
        appealStatus: 'upheld',
        reviewedAt: d('2026-11-01T00:00:00.000Z'),
        appealReviewedAt: d('2026-11-10T09:00:00.000Z'),
      }),
      30,
    );
    expect(closed).toEqual(d('2026-11-10T09:00:00.000Z'));
  });

  it('overturned appeal: the report is open again, so not closed (and appealStatus is preserved as history)', () => {
    expect(
      reportClosedAt(report({ status: 'open', appealStatus: 'overturned', appealReviewedAt: d('2026-11-10T09:00:00.000Z') }), 30),
    ).toBeNull();
  });

  it('FAILS SAFE: a closed state missing its timestamp, or an unknown status, is not closed (held)', () => {
    expect(reportClosedAt(report({ status: 'reviewed', reviewedAt: null }), 30)).toBeNull();
    expect(reportClosedAt(report({ status: 'actioned', reviewedAt: null }), 30)).toBeNull();
    expect(reportClosedAt(report({ status: 'actioned', appealStatus: 'upheld', appealReviewedAt: null }), 30)).toBeNull();
    expect(reportClosedAt(report({ status: 'something_new' }), 30)).toBeNull();
  });
});

describe('appealWindowLapsed (boundary)', () => {
  const reviewed = d('2026-11-01T10:00:00.000Z');
  it('one millisecond before the deadline: still open', () => {
    expect(appealWindowLapsed(reviewed, 30, d('2026-12-01T09:59:59.999Z'))).toBe(false);
  });
  it('at the deadline instant: lapsed', () => {
    expect(appealWindowLapsed(reviewed, 30, d('2026-12-01T10:00:00.000Z'))).toBe(true);
  });
  it('after the deadline: lapsed; the window length is a parameter', () => {
    expect(appealWindowLapsed(reviewed, 30, d('2026-12-02T00:00:00.000Z'))).toBe(true);
    expect(appealWindowLapsed(reviewed, 60, d('2026-12-02T00:00:00.000Z'))).toBe(false);
  });
});

describe('reportHoldType -- the reported person / author of reported content', () => {
  it('open report: held (open_report)', () => {
    expect(reportHoldType(report({}), d('2026-11-01T00:00:00.000Z'), CFG)).toBe('open_report');
  });

  it('overturned appeal: back in the open queue, so held as open_report again', () => {
    const r = report({ status: 'open', appealStatus: 'overturned', appealReviewedAt: d('2026-11-10T00:00:00.000Z') });
    expect(reportHoldType(r, d('2027-06-01T00:00:00.000Z'), CFG)).toBe('open_report');
  });

  it('actioned, appeal pending: held (appeal_window) however much time passes', () => {
    const r = report({ status: 'actioned', appealStatus: 'pending', reviewedAt: d('2026-01-01T00:00:00.000Z') });
    expect(reportHoldType(r, d('2030-01-01T00:00:00.000Z'), CFG)).toBe('appeal_window');
  });

  it('actioned, no appeal: appeal_window until the window lapses, then post_closure, then released', () => {
    const r = report({ status: 'actioned', reviewedAt: d('2026-11-01T10:00:00.000Z') });
    // window closes 2026-12-01T10:00; post-closure runs 6 calendar months to 2027-06-01T10:00
    expect(reportHoldType(r, d('2026-12-01T09:59:59.999Z'), CFG)).toBe('appeal_window');
    expect(reportHoldType(r, d('2026-12-01T10:00:00.000Z'), CFG)).toBe('post_closure');
    expect(reportHoldType(r, d('2027-06-01T09:59:59.999Z'), CFG)).toBe('post_closure');
    expect(reportHoldType(r, d('2027-06-01T10:00:00.000Z'), CFG)).toBeNull();
  });

  it('dismissed: held for the post-closure months from reviewedAt, then released (boundary exact)', () => {
    const r = report({ status: 'reviewed', reviewedAt: d('2026-11-01T00:00:00.000Z') });
    expect(reportHoldType(r, d('2026-11-01T00:00:00.000Z'), CFG)).toBe('post_closure');
    expect(reportHoldType(r, d('2027-04-30T23:59:59.999Z'), CFG)).toBe('post_closure');
    expect(reportHoldType(r, d('2027-05-01T00:00:00.000Z'), CFG)).toBeNull();
  });

  it('appeal upheld: post-closure months count from appealReviewedAt', () => {
    const r = report({
      status: 'actioned',
      appealStatus: 'upheld',
      reviewedAt: d('2026-01-01T00:00:00.000Z'),
      appealReviewedAt: d('2026-11-10T00:00:00.000Z'),
    });
    expect(reportHoldType(r, d('2027-05-09T23:59:59.999Z'), CFG)).toBe('post_closure');
    expect(reportHoldType(r, d('2027-05-10T00:00:00.000Z'), CFG)).toBeNull();
  });

  it('uses the configured numbers (3 months here), not constants', () => {
    const r = report({ status: 'reviewed', reviewedAt: d('2026-11-01T00:00:00.000Z') });
    const cfg = { ...CFG, postClosureMonths: 3 };
    expect(reportHoldType(r, d('2027-01-31T23:59:59.999Z'), cfg)).toBe('post_closure');
    expect(reportHoldType(r, d('2027-02-01T00:00:00.000Z'), cfg)).toBeNull();
  });

  it('the post-closure months are calendar months in UTC (no DST drift across the October clock change)', () => {
    const r = report({ status: 'reviewed', reviewedAt: d('2026-04-15T12:00:00.000Z') });
    expect(reportHoldType(r, d('2026-10-15T11:59:59.999Z'), CFG)).toBe('post_closure');
    expect(reportHoldType(r, d('2026-10-15T12:00:00.000Z'), CFG)).toBeNull();
  });
});

describe('reportHoldType -- the REPORTER', () => {
  const rep = (over: Partial<InvolvedReport>) => report({ isReporter: true, isSubject: false, ...over });

  it('held while the report is open, and while its appeal is pending', () => {
    expect(reportHoldType(rep({}), d('2026-11-01T00:00:00.000Z'), CFG)).toBe('open_report');
    expect(reportHoldType(rep({ status: 'actioned', appealStatus: 'pending', reviewedAt: d('2026-11-01T00:00:00.000Z') }), d('2026-11-02T00:00:00.000Z'), CFG)).toBe('appeal_window');
  });

  it('NOT held after closure: dismissed, upheld, or actioned and un-appealed (no post-closure hold for a reporter)', () => {
    const at = d('2026-11-01T00:00:00.000Z');
    const later = d('2026-11-02T00:00:00.000Z');
    expect(reportHoldType(rep({ status: 'reviewed', reviewedAt: at }), later, CFG)).toBeNull();
    expect(reportHoldType(rep({ status: 'actioned', appealStatus: 'upheld', reviewedAt: at, appealReviewedAt: later }), later, CFG)).toBeNull();
    // even during the appeal window of an actioned, un-appealed report
    expect(reportHoldType(rep({ status: 'actioned', reviewedAt: at }), later, CFG)).toBeNull();
  });

  it('a reporter whose report was overturned back to open is held again', () => {
    expect(reportHoldType(rep({ status: 'open', appealStatus: 'overturned' }), d('2027-01-01T00:00:00.000Z'), CFG)).toBe('open_report');
  });

  it('someone who is BOTH reporter and subject gets the stricter of the two', () => {
    const r = report({ isReporter: true, isSubject: true, status: 'reviewed', reviewedAt: d('2026-11-01T00:00:00.000Z') });
    expect(reportHoldType(r, d('2026-12-01T00:00:00.000Z'), CFG)).toBe('post_closure');
  });

  it('an uninvolved row is never a hold', () => {
    expect(reportHoldType(report({ isReporter: false, isSubject: false }), d('2026-11-01T00:00:00.000Z'), CFG)).toBeNull();
  });
});

describe('strongest hold', () => {
  it('orders legal_hold > bad_faith > open_report > appeal_window > post_closure', () => {
    expect(strongestHoldType(['post_closure', 'appeal_window'])).toBe('appeal_window');
    expect(strongestHoldType(['appeal_window', 'open_report', 'post_closure'])).toBe('open_report');
    expect(strongestHoldType(['open_report', 'bad_faith'])).toBe('bad_faith');
    expect(strongestHoldType(['bad_faith', 'legal_hold', 'open_report'])).toBe('legal_hold');
    expect(strongestHoldType([])).toBeNull();
  });

  it('strongestReportHold takes the strongest across several reports, ignoring released ones', () => {
    const now = d('2026-12-01T00:00:00.000Z');
    const reports = [
      report({ status: 'reviewed', reviewedAt: d('2025-01-01T00:00:00.000Z') }), // long released
      report({ status: 'reviewed', reviewedAt: d('2026-11-15T00:00:00.000Z') }), // post_closure
      report({ status: 'open' }), // open_report
    ];
    expect(strongestReportHold(reports, now, CFG)).toBe('open_report');
    expect(strongestReportHold(reports.slice(0, 2), now, CFG)).toBe('post_closure');
    expect(strongestReportHold(reports.slice(0, 1), now, CFG)).toBeNull();
  });
});

describe('reads', () => {
  const now = d('2026-12-01T00:00:00.000Z');

  function db(over: { holds?: unknown[]; reports?: unknown[] }) {
    return {
      accountHold: { findMany: jest.fn().mockResolvedValue(over.holds ?? []) },
      $queryRaw: jest.fn().mockResolvedValue(over.reports ?? []),
    } as never;
  }

  it('findActiveAccountHold asks for not-lifted, not-expired holds as of `now`, and prefers legal over bad faith', async () => {
    const holds = [
      { id: 'b', type: 'bad_faith', reportId: 'r', expiresAt: d('2027-01-01T00:00:00.000Z') },
      { id: 'l', type: 'legal_hold', reportId: 'r', expiresAt: null },
    ];
    const handle = db({ holds });
    const out = await findActiveAccountHold(handle, 'u1', now);
    expect(out).toEqual({ id: 'l', type: 'legal_hold', reportId: 'r', expiresAt: null });
    expect((handle as never as { accountHold: { findMany: jest.Mock } }).accountHold.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } }),
    );
  });

  it('findActiveAccountHold is null when nothing is active', async () => {
    expect(await findActiveAccountHold(db({}), 'u1', now)).toBeNull();
  });

  it('resolveAccountHold: an admin hold wins and the reports are never read', async () => {
    const handle = db({ holds: [{ id: 'l', type: 'legal_hold', reportId: null, expiresAt: null }], reports: [report({})] });
    expect(await resolveAccountHold(handle, 'u1', now, CFG)).toEqual({ type: 'legal_hold', kind: 'admin', holdId: 'l', reportId: null });
    expect((handle as never as { $queryRaw: jest.Mock }).$queryRaw).not.toHaveBeenCalled();
  });

  it('resolveAccountHold: with no admin hold it falls back to the report rule, and says kind=report', async () => {
    const rows = [{ status: 'open', appealStatus: null, reviewedAt: null, appealReviewedAt: null, isReporter: false, isSubject: true }];
    expect(await resolveAccountHold(db({ reports: rows }), 'u1', now, CFG)).toEqual({
      type: 'open_report',
      kind: 'report',
      holdId: null,
      reportId: null,
    });
  });

  it('resolveAccountHold: a minor with only an un-triaged report from a trusted-looking row is not held; once triaged it is', async () => {
    const base = {
      status: 'open',
      appealStatus: null,
      reviewedAt: null,
      appealReviewedAt: null,
      isReporter: false,
      isSubject: true,
      subjectIsMinor: true,
      createdAt: d('2026-01-01T00:00:00.000Z'),
      reasonCategory: 'harassment_or_bullying',
      concernsMinor: false,
      reporterId: 'rep',
      reporterVerificationStatus: 'verified',
      reporterCreatedAt: d('2025-01-01T00:00:00.000Z'),
    };
    expect(await resolveAccountHold(db({ reports: [{ ...base, triagedAt: null }] }), 'u1', now, CFG)).toBeNull();
    expect(await resolveAccountHold(db({ reports: [{ ...base, triagedAt: d('2026-02-01T00:00:00.000Z') }] }), 'u1', now, CFG)).toMatchObject({
      type: 'open_report',
    });
  });

  it('the report read carries the new columns and joins the reporter, so the rule has what it needs', async () => {
    const handle = db({});
    await resolveAccountHold(handle, 'u1', now, CFG);
    const sql = ((handle as never as { $queryRaw: jest.Mock }).$queryRaw.mock.calls[0][0] as string[]).join('?');
    expect(sql).toContain('"triagedAt"');
    expect(sql).toContain('LEFT JOIN "User" rep');
    expect(sql).toContain('"isMinor"');
  });

  it('resolveAccountHold: nothing holds it -> null', async () => {
    expect(await resolveAccountHold(db({}), 'u1', now, CFG)).toBeNull();
  });
});


// Item: a report nobody has looked at does not freeze a child's account. Every combination of (subject minor or adult) x
// (triaged or not) x (child-safety concern or not) x (reporter: signed out, new, old and verified, old and unverified).
describe('reportCountsForSubject / the subject side for a minor', () => {
  const T0 = d('2026-11-01T00:00:00.000Z');
  const day = (n: number) => new Date(T0.getTime() + n * 24 * 3600 * 1000);
  const minorReport = (over: Partial<InvolvedReport> = {}) =>
    report({ subjectIsMinor: true, createdAt: T0, childSafetyConcern: false, reporterSignedIn: true, reporterVerified: true, reporterCreatedAt: day(-30), ...over });

  describe('an adult subject keeps today\'s behaviour, whatever the new fields say', () => {
    it.each([
      ['untriaged, not child safety, signed out', { childSafetyConcern: false, reporterSignedIn: false }],
      ['untriaged, child safety, new account', { childSafetyConcern: true, reporterCreatedAt: day(0) }],
      ['untriaged, 90 days old', { createdAt: day(-90) }],
    ])('%s: an open report still holds', (_name, over) => {
      const r = report({ subjectIsMinor: false, createdAt: T0, ...over });
      expect(reportCountsForSubject(r, day(60), CFG)).toBe(true);
      expect(reportHoldType(r, day(60), CFG)).toBe('open_report');
    });
  });

  describe('a minor, a moderator has looked at it (triagedAt set)', () => {
    it('counts, with any reporter and any category, for as long as the report is live', () => {
      for (const over of [
        { reporterSignedIn: false },
        { reporterCreatedAt: day(0) },
        { reporterVerified: false },
        { childSafetyConcern: true },
        { childSafetyConcern: false },
      ]) {
        const r = minorReport({ triagedAt: day(1), ...over });
        expect(reportCountsForSubject(r, day(200), CFG)).toBe(true);
        expect(reportHoldType(r, day(200), CFG)).toBe('open_report');
      }
    });

    it('an actioned report keeps its appeal-window and post-closure holds exactly as before', () => {
      const r = minorReport({ triagedAt: day(1), status: 'actioned', reviewedAt: day(1) });
      expect(reportHoldType(r, day(10), CFG)).toBe('appeal_window');
      expect(reportHoldType(r, day(31 + 100), CFG)).toBe('post_closure');
      expect(reportHoldType(r, day(31 + 400), CFG)).toBeNull();
    });

    it('a report reopened by an overturned appeal stays triaged (triagedAt is never cleared)', () => {
      const r = minorReport({ triagedAt: day(1), status: 'open', appealStatus: 'overturned', appealReviewedAt: day(5) });
      expect(reportIsTriaged(r)).toBe(true);
      expect(reportHoldType(r, day(300), CFG)).toBe('open_report');
    });
  });

  describe('a minor, nobody has looked at it (triagedAt null, status open)', () => {
    it('a child-safety concern from a signed-in, verified account at least 7 days old counts, with no end date', () => {
      const r = minorReport({ childSafetyConcern: true, reporterCreatedAt: day(-7) });
      expect(reportCountsForSubject(r, T0, CFG)).toBe(true);
      expect(reportCountsForSubject(r, day(500), CFG)).toBe(true);
      expect(reportHoldType(r, day(500), CFG)).toBe('open_report');
    });

    it('the 7th day is the boundary, judged when the report was made: 6 days 23 hours old does not qualify, 7 days does', () => {
      const made = day(100);
      const justUnder = minorReport({ childSafetyConcern: true, createdAt: made, reporterCreatedAt: new Date(made.getTime() - 7 * 24 * 3600 * 1000 + 1) });
      const exactly = minorReport({ childSafetyConcern: true, createdAt: made, reporterCreatedAt: new Date(made.getTime() - 7 * 24 * 3600 * 1000) });
      // 200 days later only the "trusted reporter" route can still be keeping it counting.
      expect(reportCountsForSubject(justUnder, day(300), CFG)).toBe(false);
      expect(reportCountsForSubject(exactly, day(300), CFG)).toBe(true);
    });

    it('a child-safety concern from a signed-out reporter counts for 30 days, then stops', () => {
      const r = minorReport({ childSafetyConcern: true, reporterSignedIn: false, reporterVerified: false, reporterCreatedAt: null });
      expect(reportCountsForSubject(r, day(0), CFG)).toBe(true);
      expect(reportCountsForSubject(r, new Date(day(30).getTime() - 1), CFG)).toBe(true);
      expect(reportCountsForSubject(r, day(30), CFG)).toBe(false);
      expect(reportHoldType(r, day(31), CFG)).toBeNull();
    });

    it('a child-safety concern from a new account counts for 30 days, then stops; from an old but unverified account likewise', () => {
      for (const over of [{ reporterCreatedAt: day(-2) }, { reporterVerified: false, reporterCreatedAt: day(-400) }]) {
        const r = minorReport({ childSafetyConcern: true, ...over });
        expect(reportCountsForSubject(r, day(10), CFG)).toBe(true);
        expect(reportCountsForSubject(r, day(30), CFG)).toBe(false);
      }
    });

    it('an account that was new when it reported does not become trusted by ageing afterwards', () => {
      const r = minorReport({ childSafetyConcern: true, reporterCreatedAt: day(-3) });
      expect(reportCountsForSubject(r, day(5), CFG)).toBe(true);
      expect(reportCountsForSubject(r, day(60), CFG)).toBe(false);
    });

    it('anything that is not a child-safety concern does not count, from any reporter', () => {
      for (const over of [{ reporterSignedIn: false }, { reporterCreatedAt: day(-400) }, { reporterVerified: false }]) {
        const r = minorReport({ childSafetyConcern: false, ...over });
        expect(reportCountsForSubject(r, day(1), CFG)).toBe(false);
        expect(reportHoldType(r, day(1), CFG)).toBeNull();
      }
    });

    it('uses the configured numbers', () => {
      const cfg = { ...CFG, childSafetyMinAccountAgeDays: 3, untriagedMaxDays: 10 };
      const trusted = minorReport({ childSafetyConcern: true, reporterCreatedAt: day(-4) });
      expect(reportCountsForSubject(trusted, day(400), cfg)).toBe(true);
      const signedOut = minorReport({ childSafetyConcern: true, reporterSignedIn: false });
      expect(reportCountsForSubject(signedOut, day(9), cfg)).toBe(true);
      expect(reportCountsForSubject(signedOut, day(10), cfg)).toBe(false);
    });

    it('a report with no known date fails safe and keeps counting', () => {
      const r = minorReport({ childSafetyConcern: true, reporterSignedIn: false, createdAt: undefined });
      expect(reportCountsForSubject(r, day(900), CFG)).toBe(true);
    });
  });

  describe('the reporter side is unchanged', () => {
    it('an un-triaged report still holds its own reporter, even when the reporter is a minor', () => {
      const r = minorReport({ isReporter: true, isSubject: false, childSafetyConcern: false });
      expect(reportHoldType(r, day(100), CFG)).toBe('open_report');
    });

    it('someone who is both: the reporter side still holds even when the subject side no longer counts', () => {
      const r = minorReport({ isReporter: true, isSubject: true, childSafetyConcern: false });
      expect(reportHoldType(r, day(100), CFG)).toBe('open_report');
    });
  });

  it('a report that already left open is treated as triaged even if triagedAt is missing (older rows, partial fixtures)', () => {
    const r = minorReport({ status: 'reviewed', reviewedAt: day(1), triagedAt: null });
    expect(reportIsTriaged(r)).toBe(true);
    expect(reportHoldType(r, day(2), CFG)).toBe('post_closure');
  });
});

describe('isLiveMinorReport (the immediate delete refuses these)', () => {
  const T0 = d('2026-11-01T00:00:00.000Z');
  const day = (n: number) => new Date(T0.getTime() + n * 24 * 3600 * 1000);
  const live = (over: Partial<InvolvedReport>) => isLiveMinorReport(report({ concernsMinor: true, ...over }), day(3), CFG);

  it('an open report about a minor is live; one that does not concern a minor is not', () => {
    expect(live({})).toBe(true);
    expect(live({ concernsMinor: false })).toBe(false);
  });

  it('an escalated report is live until it is closed (appeal window running counts as not closed)', () => {
    expect(live({ status: 'actioned', reviewedAt: day(1), escalatedAt: day(1) })).toBe(true);
    expect(isLiveMinorReport(report({ concernsMinor: true, status: 'actioned', reviewedAt: day(1), escalatedAt: day(1) }), day(40), CFG)).toBe(false);
    expect(live({ status: 'actioned', appealStatus: 'pending', reviewedAt: day(1), escalatedAt: day(1) })).toBe(true);
  });

  it('a decided report that was never escalated is not live', () => {
    expect(live({ status: 'reviewed', reviewedAt: day(1) })).toBe(false);
    expect(live({ status: 'actioned', reviewedAt: day(1) })).toBe(false);
  });

  it('a report reopened by an overturned appeal is live again', () => {
    expect(live({ status: 'open', appealStatus: 'overturned' })).toBe(true);
  });

  it('an open report about a minor\'s own account is live even when it is not flagged as concerning a minor', () => {
    const about = (over: Partial<InvolvedReport>) => isLiveMinorReport(report({ ...over }), day(3), CFG);
    expect(about({ subjectIsMinor: true })).toBe(true);
    expect(about({ subjectIsMinor: false })).toBe(false);
    // Only the person it is about: a minor who filed an unflagged report is not made undeletable by it.
    expect(about({ subjectIsMinor: true, isSubject: false, isReporter: true })).toBe(false);
  });
});
