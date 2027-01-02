import { PrismaService } from '../../prisma/prisma.service';
import { REPORT_ACTIONS } from '../moderation/moderation.constants';
import { NotificationsService } from './notifications.service';

// How a moderation_decision notification reads (moderation-notification.util.ts): the reader's side and the outcome, and
// nothing else. The real-Postgres counterpart, including the hidden rows, is test/moderation-notifications.e2e-spec.ts.

const CALLER = 'caller-1';
const row = (payloadRefId: string, id = 'n1') => ({
  id,
  userId: CALLER,
  type: 'moderation_decision',
  payloadRefId,
  read: false,
  createdAt: new Date('2026-12-27T10:00:00Z'),
});

function build(rows: unknown[], reports: unknown[]) {
  const prisma = {
    notification: { findMany: jest.fn().mockResolvedValue(rows), count: jest.fn().mockResolvedValue(0) },
    block: { findMany: jest.fn().mockResolvedValue([]) },
    report: { findMany: jest.fn().mockResolvedValue(reports) },
    $queryRaw: jest.fn().mockResolvedValue([]),
  } as unknown as PrismaService;
  return { prisma, service: new NotificationsService(prisma) };
}
const report = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  reporterId: CALLER,
  status: 'actioned',
  actionTaken: 'content_removed',
  ...over,
});

async function dataFor(ref: string, reports: unknown[]) {
  const { service } = build([row(ref)], reports);
  return (await service.listNotifications(CALLER, {})).items[0].data;
}

describe('moderation_decision notifications', () => {
  it.each(REPORT_ACTIONS)('tells the reporter the outcome %s', async (action) => {
    const status = action === 'dismissed' ? 'reviewed' : 'actioned';
    expect(await dataFor('r1', [report({ status, actionTaken: action })])).toEqual({
      moderation: { side: 'reporter', outcome: action },
    });
  });

  it.each(REPORT_ACTIONS.filter((a) => a !== 'dismissed'))('tells the reported person the outcome %s', async (action) => {
    expect(await dataFor('r1', [report({ reporterId: 'someone-else', actionTaken: action })])).toEqual({
      moderation: { side: 'reported', outcome: action },
    });
  });

  it('a public report has no reporter account, so the reader is the reported person', async () => {
    expect(await dataFor('r1', [report({ reporterId: null })])).toEqual({
      moderation: { side: 'reported', outcome: 'content_removed' },
    });
  });

  it('never says "dismissed" to the reported person', async () => {
    expect(await dataFor('r1', [report({ reporterId: 'x', status: 'reviewed', actionTaken: 'dismissed' })])).toBeNull();
  });

  it('an old row of a reopened report does not repeat the withdrawn decision', async () => {
    const reopened = { status: 'open', actionTaken: null };
    expect(await dataFor('r1', [report(reopened)])).toEqual({ moderation: { side: 'reporter', outcome: 'under_review' } });
  });

  it.each(['appeal_upheld', 'appeal_overturned'])('an %s row keeps its result, even once the report is gone', async (outcome) => {
    expect(await dataFor(`r1:${outcome}`, [])).toEqual({ moderation: { side: 'reported', outcome } });
    expect(await dataFor(`r1:${outcome}`, [report({ status: 'open', actionTaken: null })])).toEqual({
      moderation: { side: 'reported', outcome },
    });
  });

  it('an action row whose report has been removed has no data', async () => {
    expect(await dataFor('r1', [])).toBeNull();
  });

  it('returns the report id alone as payloadRefId, and reads only what it needs from the report', async () => {
    const { service, prisma } = build([row('r1:appeal_upheld')], [report()]);
    const page = await service.listNotifications(CALLER, {});
    expect(page.items[0].payloadRefId).toBe('r1');
    expect(prisma.report.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['r1'] } },
      select: { id: true, reporterId: true, status: true, actionTaken: true },
    });
  });
});
