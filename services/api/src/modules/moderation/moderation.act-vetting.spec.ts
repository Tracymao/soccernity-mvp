import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CHILD_SAFETY_VETTING_REQUIRED_CODE } from './moderation.constants';
import { ModerationService } from './moderation.service';

// backend/b297-vetting-to-act-on-child-message-reports (B-297, Decision Log #491): only a child-safety-vetted admin
// may ACT on a message report whose reported sender or any conversation participant is under 18. Mocked Prisma.

const MESSAGE_ID = '11111111-1111-4111-8111-111111111111';

type Users = { id: string; isMinor: boolean }[];

function build(opts: {
  vetted?: boolean;
  users?: Users;
  messageMissing?: boolean;
  report?: Record<string, unknown>;
  targetIsMinor?: boolean;
  enquiry?: { category: string; user: { isMinor: boolean } | null };
} = {}) {
  const participants = ['u-reporter', 'u-sender'];
  const users = opts.users ?? participants.map((id) => ({ id, isMinor: false }));
  const report = {
    id: 'report-1',
    reporterId: 'u-reporter',
    targetType: 'message',
    targetId: MESSAGE_ID,
    status: 'open',
    concernsMinor: false,
    appealStatus: 'pending',
    reviewedByAdminId: 'admin-original',
    ...opts.report,
  };
  const prisma = {
    report: { findUnique: jest.fn().mockResolvedValue(report), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    adminUser: { findUnique: jest.fn().mockResolvedValue({ childSafetyVetted: opts.vetted ?? false }) },
    message: {
      findUnique: jest
        .fn()
        .mockResolvedValue(opts.messageMissing ? null : { senderId: 'u-sender', conversation: { participantIds: participants } }),
    },
    user: {
      findMany: jest.fn().mockResolvedValue(users),
      // The person a non-message report is about: resolveReportedUserId asks for the id, the gate then asks isMinor.
      findUnique: jest.fn(async ({ select }: { select: Record<string, boolean> }) =>
        select.isMinor ? { isMinor: opts.targetIsMinor === true } : { id: 'u-target' },
      ),
    },
    post: { findUnique: jest.fn().mockResolvedValue({ authorId: 'u-target' }) },
    comment: { findUnique: jest.fn().mockResolvedValue({ authorId: 'u-target' }) },
    contactEnquiry: { findUnique: jest.fn().mockResolvedValue(opts.enquiry ?? null) },
  } as unknown as PrismaService & {
    adminUser: { findUnique: jest.Mock };
    message: { findUnique: jest.Mock };
    user: { findMany: jest.Mock; findUnique: jest.Mock };
    post: { findUnique: jest.Mock };
    comment: { findUnique: jest.Mock };
    contactEnquiry: { findUnique: jest.Mock };
  };
  const service = new ModerationService(
    prisma,
    { sendPublicReportAcknowledgementEmail: jest.fn(), sendReportActionedEmail: jest.fn(), sendAppealDecisionEmail: jest.fn() } as never,
    { record: jest.fn() } as never,
    { setRoomStatus: jest.fn() } as never,
    { notifyInBackground: jest.fn() } as never,
    { applySuspensionInTx: jest.fn(), completeSuspension: jest.fn(), applyReinstatementInTx: jest.fn(), completeReinstatement: jest.fn() } as never,
  );
  return { prisma, service, report };
}

async function expectVettingRefusal(p: Promise<unknown>) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ForbiddenException);
  expect((err as ForbiddenException).getResponse()).toMatchObject({ code: CHILD_SAFETY_VETTING_REQUIRED_CODE });
}

const minorSender: Users = [
  { id: 'u-reporter', isMinor: false },
  { id: 'u-sender', isMinor: true },
];
const minorParticipant: Users = [
  { id: 'u-reporter', isMinor: true },
  { id: 'u-sender', isMinor: false },
];

describe('assertVettedToActOn (B-297)', () => {
  describe('unvetted admin', () => {
    it.each([
      ['a minor sender', { users: minorSender }],
      ['a minor participant', { users: minorParticipant }],
      ['a missing message row (fails closed)', { messageMissing: true }],
      ['a participant with no User row (fails closed)', { users: [{ id: 'u-reporter', isMinor: false }] }],
    ])('is refused on a message report with %s', async (_label, o) => {
      const { service, report } = build(o);
      await expectVettingRefusal(service.assertVettedToActOn(report as never, 'admin-1'));
    });

    it('is allowed on an adult-only thread', async () => {
      const { service, report } = build();
      await expect(service.assertVettedToActOn(report as never, 'admin-1')).resolves.toBeUndefined();
    });

    it('is refused on a concernsMinor message report (unchanged rule), without reading the thread', async () => {
      const { service, report, prisma } = build({ report: { concernsMinor: true } });
      await expectVettingRefusal(service.assertVettedToActOn(report as never, 'admin-1'));
      expect(prisma.message.findUnique).not.toHaveBeenCalled();
    });

    it('is allowed on a non-message report about an adult and the thread is never read', async () => {
      const { service, report, prisma } = build({ report: { targetType: 'post' }, users: minorSender });
      await expect(service.assertVettedToActOn(report as never, 'admin-1')).resolves.toBeUndefined();
      expect(prisma.message.findUnique).not.toHaveBeenCalled();
    });

    it('is refused on a concernsMinor non-message report', async () => {
      const { service, report } = build({ report: { targetType: 'post', concernsMinor: true } });
      await expectVettingRefusal(service.assertVettedToActOn(report as never, 'admin-1'));
    });
  });

  // The gate reads the report's TARGET, not only what the reporter ticked: a report with concernsMinor false that is about
  // a person under 18 needs a vetted admin.
  describe('a report that ticks nothing but targets a child', () => {
    it.each([
      ['a user', { targetType: 'user', targetId: 'u-target' }],
      ['a post by a child', { targetType: 'post', targetId: 'p-1' }],
      ['a comment by a child', { targetType: 'comment', targetId: 'c-1' }],
    ])('is refused for an unvetted admin: %s', async (_label, over) => {
      const { service, report } = build({ report: { concernsMinor: false, ...over }, targetIsMinor: true });
      await expectVettingRefusal(service.assertVettedToActOn(report as never, 'admin-1'));
    });

    it.each([
      ['a user', { targetType: 'user', targetId: 'u-target' }],
      ['a post by an adult', { targetType: 'post', targetId: 'p-1' }],
    ])('is allowed for an unvetted admin when the target is an adult: %s', async (_label, over) => {
      const { service, report } = build({ report: { concernsMinor: false, ...over }, targetIsMinor: false });
      await expect(service.assertVettedToActOn(report as never, 'admin-1')).resolves.toBeUndefined();
    });

    it('a target that cannot be resolved to a person (the content is gone) is not gated', async () => {
      const { service, report, prisma } = build({ report: { concernsMinor: false, targetType: 'post', targetId: 'gone' }, targetIsMinor: true });
      prisma.post.findUnique.mockResolvedValue(null);
      await expect(service.assertVettedToActOn(report as never, 'admin-1')).resolves.toBeUndefined();
    });

    it('is never blocked for a vetted admin, and the target is not looked up for them', async () => {
      const { service, report, prisma } = build({
        vetted: true,
        report: { concernsMinor: false, targetType: 'user', targetId: 'u-target' },
        targetIsMinor: true,
      });
      await expect(service.assertVettedToActOn(report as never, 'admin-1')).resolves.toBeUndefined();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    describe('a report made from a Contact Us enquiry', () => {
      const enquiryReport = { concernsMinor: false, targetType: 'enquiry', targetId: 'enq-1' };

      it('is refused for an unvetted admin when the enquiry\'s linked person is under 18', async () => {
        const { service, report } = build({ report: enquiryReport, enquiry: { category: 'enquiries', user: { isMinor: true } } });
        await expectVettingRefusal(service.assertVettedToActOn(report as never, 'admin-1'));
      });

      it('is allowed when the linked person is an adult, or the enquiry has no linked person', async () => {
        const adult = build({ report: enquiryReport, enquiry: { category: 'enquiries', user: { isMinor: false } } });
        await expect(adult.service.assertVettedToActOn(adult.report as never, 'admin-1')).resolves.toBeUndefined();
        const guest = build({ report: enquiryReport, enquiry: { category: 'enquiries', user: null } });
        await expect(guest.service.assertVettedToActOn(guest.report as never, 'admin-1')).resolves.toBeUndefined();
      });
    });

    it('is wired into actionReport: an unticked report about a child is refused to an unvetted admin before any status check', async () => {
      const { service } = build({
        report: { concernsMinor: false, targetType: 'user', targetId: 'u-target', status: 'actioned' },
        targetIsMinor: true,
      });
      await expectVettingRefusal(service.actionReport('report-1', 'admin-1', { action: 'dismissed' } as never));
    });
  });

  describe('vetted admin', () => {
    it.each([
      ['a minor sender', { users: minorSender }],
      ['a minor participant', { users: minorParticipant }],
      ['a missing message row', { messageMissing: true }],
      ['an adult-only thread', {}],
      ['a concernsMinor message report', { report: { concernsMinor: true } }],
      ['a non-message report', { report: { targetType: 'comment' } }],
    ])('is never blocked (%s) and the thread is not looked up', async (_label, o) => {
      const { service, report, prisma } = build({ vetted: true, ...o });
      await expect(service.assertVettedToActOn(report as never, 'admin-1')).resolves.toBeUndefined();
      expect(prisma.message.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });
  });

  describe('wired into actionReport and decideAppeal', () => {
    it('actionReport refuses an unvetted admin on a child-involved message report before any status check', async () => {
      const { service } = build({ users: minorSender, report: { status: 'actioned' } });
      // status 'actioned' would be a 409; the 403 must come first.
      await expectVettingRefusal(service.actionReport('report-1', 'admin-1', { action: 'dismissed' } as never));
    });

    it('decideAppeal refuses an unvetted admin on a child-involved message report before the appeal checks', async () => {
      const { service } = build({ users: minorParticipant, report: { status: 'actioned', appealStatus: null } });
      await expectVettingRefusal(service.decideAppeal('report-1', 'admin-1', { decision: 'upheld' } as never));
    });

    it('getReportById is NOT gated for an unvetted admin on a child-involved message report (viewing stays open)', async () => {
      const { service, prisma } = build({ users: minorSender });
      // getReportById reads more than this fake provides; it must not throw the vetting 403 before those reads.
      (prisma as unknown as { reportContextMessage: unknown }).reportContextMessage = { findMany: jest.fn().mockResolvedValue([]) };
      prisma.message.findUnique.mockImplementation((args: { select: Record<string, unknown> }) =>
        'conversation' in args.select
          ? Promise.resolve({ senderId: 'u-sender', conversation: { participantIds: ['u-reporter', 'u-sender'] } })
          : Promise.resolve({
              id: MESSAGE_ID,
              sentAt: new Date(),
              contentText: 't',
              originalContentText: null,
              editedAt: null,
              deletedForEveryoneAt: null,
              removedByModerationAt: null,
              sender: { username: 's', displayName: 'S' },
            }),
      );
      const detail = await service.getReportById('report-1', 'admin-1');
      expect(detail.contextHidden).toBe(true);
    });
  });
});
