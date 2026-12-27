import { ConflictException, Logger } from '@nestjs/common';
import { AccountSuspensionService } from './account-suspension.service';

// B-291 (Decision Log #485): the shared suspend / reinstate path used by the admin user page AND by a report's
// user_suspended action and the overturn of its appeal. Real database behaviour is in
// test/b291-suspension-on-report.e2e-spec.ts.

function build(initial: { accountStatus: string; suspendedByReportId?: string | null; email?: string | null; pendingDeletionAt?: Date | null }) {
  const row = { accountStatus: initial.accountStatus, suspendedByReportId: initial.suspendedByReportId ?? null, pendingDeletionAt: initial.pendingDeletionAt ?? null, email: 'email' in initial ? initial.email : 'p@example.com' };
  const prisma = {
    user: {
      findUnique: jest.fn().mockImplementation(async (args: { select: Record<string, boolean> }) => {
        const out: Record<string, unknown> = {};
        for (const k of Object.keys(args.select)) out[k] = (row as Record<string, unknown>)[k];
        return out;
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn().mockResolvedValue({}),
    },
    pointsLedgerEntry: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
  const tokenService = { revokeAllSessionsForUser: jest.fn().mockResolvedValue(undefined) };
  const guardianNotices = { notifyInBackground: jest.fn() };
  const email = {
    sendAccountSuspendedEmail: jest.fn().mockResolvedValue(undefined),
    sendAccountReinstatedEmail: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AccountSuspensionService(prisma as never, tokenService as never, guardianNotices as never, email as never);
  return { service, prisma, tokenService, guardianNotices, email, row };
}

// The email is queued in the background; let the detached promise settle.
const flush = () => new Promise((r) => setImmediate(r));

describe('AccountSuspensionService', () => {
  describe('applySuspensionInTx', () => {
    it.each(['active', 'deactivated'])('suspends a %s account with a status-guarded write', async (accountStatus) => {
      const { service, prisma } = build({ accountStatus });

      const out = await service.applySuspensionInTx(prisma as never, 'u-1');

      expect(out).toEqual({ userId: 'u-1', outcome: 'suspended', previousStatus: accountStatus });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus },
        data: { accountStatus: 'suspended' },
      });
    });

    it('leaves pendingDeletionAt alone when the account was pending deletion (a suspension does not erase the request)', async () => {
      const { service, prisma } = build({ accountStatus: 'pending_deletion', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      const out = await service.applySuspensionInTx(prisma as never, 'u-1');
      expect(out.outcome).toBe('suspended');
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus: 'pending_deletion' },
        data: { accountStatus: 'suspended' },
      });
      expect(JSON.stringify(prisma.user.updateMany.mock.calls[0][0].data)).not.toContain('pendingDeletionAt');
    });

    it('records the report link ONLY when a report causes the suspension', async () => {
      const a = build({ accountStatus: 'active' });
      await a.service.applySuspensionInTx(a.prisma as never, 'u-1', { reportId: 'report-9' });
      expect(a.prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus: 'active' },
        data: { accountStatus: 'suspended', suspendedByReportId: 'report-9' },
      });

      const b = build({ accountStatus: 'active' });
      await b.service.applySuspensionInTx(b.prisma as never, 'u-1');
      expect(JSON.stringify(b.prisma.user.updateMany.mock.calls[0][0].data)).not.toContain('suspendedByReportId');
    });

    it('an account that is already suspended is not written again, and an existing link is never overwritten', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1' });

      const out = await service.applySuspensionInTx(prisma as never, 'u-1', { reportId: 'report-2' });

      expect(out).toEqual({ userId: 'u-1', outcome: 'already_suspended', previousStatus: 'suspended' });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('a deleted (anonymised) account is never touched', async () => {
      const { service, prisma } = build({ accountStatus: 'deleted' });
      const out = await service.applySuspensionInTx(prisma as never, 'u-1', { reportId: 'report-1' });
      expect(out.outcome).toBe('deleted');
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('an unknown user is reported as not_found', async () => {
      const { service, prisma } = build({ accountStatus: 'active' });
      prisma.user.findUnique.mockResolvedValue(null);
      expect((await service.applySuspensionInTx(prisma as never, 'u-1')).outcome).toBe('not_found');
    });

    it('losing a race to a concurrent suspension resolves to already_suspended, not a second set of side effects', async () => {
      const { service, prisma, row } = build({ accountStatus: 'active' });
      prisma.user.updateMany.mockImplementationOnce(async () => {
        row.accountStatus = 'suspended';
        return { count: 0 };
      });
      expect((await service.applySuspensionInTx(prisma as never, 'u-1')).outcome).toBe('already_suspended');
    });

    it('gives up with a 409 if the status keeps changing underneath it', async () => {
      const { service, prisma } = build({ accountStatus: 'active' });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.applySuspensionInTx(prisma as never, 'u-1')).rejects.toThrow(ConflictException);
    });
  });

  describe('completeSuspension', () => {
    it('ends sessions, revokes baseline points, tells the guardian ONCE and emails the person with the category', async () => {
      const { service, tokenService, prisma, guardianNotices, email } = build({ accountStatus: 'suspended' });

      await service.completeSuspension(
        { userId: 'u-1', outcome: 'suspended', previousStatus: 'active' },
        { reasonCategory: 'spam_or_scam' },
      );
      await flush();

      expect(tokenService.revokeAllSessionsForUser).toHaveBeenCalledWith('u-1');
      expect(prisma.pointsLedgerEntry.updateMany).toHaveBeenCalled();
      expect(guardianNotices.notifyInBackground).toHaveBeenCalledTimes(1);
      expect(guardianNotices.notifyInBackground).toHaveBeenCalledWith('u-1', 'account_suspended');
      expect(email.sendAccountSuspendedEmail).toHaveBeenCalledTimes(1);
      expect(email.sendAccountSuspendedEmail).toHaveBeenCalledWith('p@example.com', 'spam_or_scam');
    });

    it('a missing category is passed as null (the generic line)', async () => {
      const { service, email } = build({ accountStatus: 'suspended' });
      await service.completeSuspension({ userId: 'u-1', outcome: 'suspended', previousStatus: 'active' });
      await flush();
      expect(email.sendAccountSuspendedEmail).toHaveBeenCalledWith('p@example.com', null);
    });

    it.each(['already_suspended', 'deleted', 'not_found'] as const)(
      'does nothing at all for outcome %s: no sessions, points, notice or email',
      async (outcome) => {
        const { service, tokenService, prisma, guardianNotices, email } = build({ accountStatus: 'suspended' });

        await service.completeSuspension({ userId: 'u-1', outcome, previousStatus: 'suspended' }, { reasonCategory: 'other' });
        await flush();

        expect(tokenService.revokeAllSessionsForUser).not.toHaveBeenCalled();
        expect(prisma.pointsLedgerEntry.updateMany).not.toHaveBeenCalled();
        expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
        expect(email.sendAccountSuspendedEmail).not.toHaveBeenCalled();
      },
    );

    it('a session-revocation failure is thrown (a suspended account with live sessions must not pass silently) and sends nothing', async () => {
      const { service, tokenService, guardianNotices, email } = build({ accountStatus: 'suspended' });
      tokenService.revokeAllSessionsForUser.mockRejectedValue(new Error('redis down'));

      await expect(
        service.completeSuspension({ userId: 'u-1', outcome: 'suspended', previousStatus: 'active' }),
      ).rejects.toThrow('redis down');
      await flush();

      expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
      expect(email.sendAccountSuspendedEmail).not.toHaveBeenCalled();
    });

    it('an email failure is logged and never thrown', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const { service, email } = build({ accountStatus: 'suspended' });
      email.sendAccountSuspendedEmail.mockRejectedValue(new Error('postmark down'));

      await expect(
        service.completeSuspension({ userId: 'u-1', outcome: 'suspended', previousStatus: 'active' }),
      ).resolves.toBeUndefined();
      await flush();

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('postmark down'));
      warn.mockRestore();
    });

    it('never emails an anonymised account or one with no address', async () => {
      for (const over of [{ accountStatus: 'deleted' }, { accountStatus: 'suspended', email: null }]) {
        const { service, email } = build(over);
        await service.completeSuspension({ userId: 'u-1', outcome: 'suspended', previousStatus: 'active' });
        await flush();
        expect(email.sendAccountSuspendedEmail).not.toHaveBeenCalled();
      }
    });
  });

  describe('applyReinstatementInTx: the user page (no report option)', () => {
    it('reinstates a suspended account and clears the stored report link', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1' });

      const out = await service.applyReinstatementInTx(prisma as never, 'u-1');

      expect(out).toEqual({ userId: 'u-1', outcome: 'reinstated', previousStatus: 'suspended' });
      // guarded on the status that was read
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus: 'suspended' },
        data: { accountStatus: 'active', suspendedByReportId: null },
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('moving a deactivated account to active is not a reinstatement and sends nothing', async () => {
      const { service, prisma } = build({ accountStatus: 'deactivated' });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1');
      expect(out).toEqual({ userId: 'u-1', outcome: 'activated', previousStatus: 'deactivated' });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus: 'deactivated' },
        data: { accountStatus: 'active' },
      });
    });

    it('refuses an account that is waiting to be deleted with a 409 and writes nothing', async () => {
      const { service, prisma } = build({ accountStatus: 'pending_deletion', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      const err = await service.applyReinstatementInTx(prisma as never, 'u-1').catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getStatus()).toBe(409);
      expect(err.getResponse()).toEqual({
        statusCode: 409,
        error: 'Conflict',
        code: 'account_deletion_pending',
        message:
          "This account is waiting to be deleted. The person can cancel by signing in. For a child whose guardian refused consent, the guardian's reinstatement link is the way back.",
      });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('a suspended account that still carries a deletion date goes back to pending_deletion with the SAME date', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1');
      expect(out).toEqual({ userId: 'u-1', outcome: 'reinstated_pending_deletion', previousStatus: 'suspended' });
      // guarded on the status that was read; the link is cleared; the date is not written at all
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus: 'suspended' },
        data: { accountStatus: 'pending_deletion', suspendedByReportId: null },
      });
      expect(JSON.stringify(prisma.user.updateMany.mock.calls[0][0].data)).not.toContain('pendingDeletionAt');
    });

    it('a suspended account with no deletion date goes to active, as before', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: null });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1');
      expect(out.outcome).toBe('reinstated');
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', accountStatus: 'suspended' },
        data: { accountStatus: 'active', suspendedByReportId: null },
      });
    });

    it('a lost race for a suspended account with a date is read again: the retry still goes back to pending_deletion', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      prisma.user.updateMany.mockResolvedValueOnce({ count: 0 });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1');
      expect(out.outcome).toBe('reinstated_pending_deletion');
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(2);
    });

    it('a suspended account that went to pending_deletion between the read and the write is refused on the re-read', async () => {
      const { service, prisma, row } = build({ accountStatus: 'suspended', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      prisma.user.updateMany.mockImplementationOnce(async () => {
        row.accountStatus = 'pending_deletion';
        return { count: 0 };
      });
      await expect(service.applyReinstatementInTx(prisma as never, 'u-1')).rejects.toThrow(ConflictException);
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
    });

    it('does not write when the status changed after it was read, and re-reads: a concurrent change is resolved on the second read', async () => {
      const { service, prisma, row } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1' });
      prisma.user.updateMany.mockImplementationOnce(async () => {
        row.accountStatus = 'active';
        return { count: 0 };
      });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1');
      expect(out).toEqual({ userId: 'u-1', outcome: 'activated', previousStatus: 'active' });
      expect(prisma.user.updateMany).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { id: 'u-1', accountStatus: 'active' } }));
    });

    it('gives up with a 409 if the status keeps changing underneath it', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended' });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.applyReinstatementInTx(prisma as never, 'u-1')).rejects.toThrow(ConflictException);
    });

    it('a deleted account is not resurrected', async () => {
      const { service, prisma } = build({ accountStatus: 'deleted' });
      expect((await service.applyReinstatementInTx(prisma as never, 'u-1')).outcome).toBe('deleted');
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('applyReinstatementInTx: an overturned appeal (onlyIfSuspendedByReportId)', () => {
    it('reinstates only when the stored link is THIS report, and clears the link in the same write', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1' });

      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });

      expect(out).toEqual({ userId: 'u-1', outcome: 'reinstated', previousStatus: 'suspended' });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', suspendedByReportId: 'report-1', accountStatus: 'suspended' },
        data: { accountStatus: 'active', suspendedByReportId: null },
      });
    });

    it('a suspended account that still carries a deletion date goes back to pending_deletion with the same date, link cleared', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });

      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });

      expect(out).toEqual({ userId: 'u-1', outcome: 'reinstated_pending_deletion', previousStatus: 'suspended' });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', suspendedByReportId: 'report-1', accountStatus: 'suspended' },
        data: { accountStatus: 'pending_deletion', suspendedByReportId: null },
      });
      expect(JSON.stringify(prisma.user.updateMany.mock.calls[0][0].data)).not.toContain('pendingDeletionAt');
    });

    it('a lost race on the status is read again and still ends in pending_deletion', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      prisma.user.updateMany.mockResolvedValueOnce({ count: 0 });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });
      expect(out.outcome).toBe('reinstated_pending_deletion');
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(2);
    });

    it('an account that is waiting to be deleted (not suspended) and holds the link only has the link cleared, status and date untouched', async () => {
      const { service, prisma } = build({ accountStatus: 'pending_deletion', suspendedByReportId: 'report-1', pendingDeletionAt: new Date('2026-12-01T00:00:00Z') });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });
      expect(out.outcome).toBe('link_cleared');
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', suspendedByReportId: 'report-1', accountStatus: 'pending_deletion' },
        data: { suspendedByReportId: null },
      });
    });

    it('a suspended account with no deletion date goes to active, as before', async () => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: null });
      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });
      expect(out.outcome).toBe('reinstated');
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', suspendedByReportId: 'report-1', accountStatus: 'suspended' },
        data: { accountStatus: 'active', suspendedByReportId: null },
      });
    });

    it.each([
      ['a different report holds the link', 'report-2'],
      ['no report holds the link (a manual suspension, or one already cleared)', null],
    ])('changes nothing when %s', async (_label, link) => {
      const { service, prisma } = build({ accountStatus: 'suspended', suspendedByReportId: link });

      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });

      expect(out.outcome).toBe('not_linked');
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('if the account is no longer suspended (deleted, or reinstated by hand) only the link is cleared', async () => {
      const { service, prisma } = build({ accountStatus: 'deleted', suspendedByReportId: 'report-1' });

      const out = await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' });

      expect(out.outcome).toBe('link_cleared');
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u-1', suspendedByReportId: 'report-1', accountStatus: 'deleted' },
        data: { suspendedByReportId: null },
      });
    });

    it('losing a race on the link is not_linked, not an error', async () => {
      const { service, prisma, row } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1' });
      prisma.user.updateMany.mockImplementationOnce(async () => {
        row.suspendedByReportId = null; // someone cleared the link between the read and the write
        return { count: 0 };
      });
      expect((await service.applyReinstatementInTx(prisma as never, 'u-1', { onlyIfSuspendedByReportId: 'report-1' })).outcome).toBe('not_linked');
    });
  });

  describe('completeReinstatement', () => {
    it('tells the guardian once and emails the person, only when a suspension was really lifted', async () => {
      const { service, guardianNotices, email } = build({ accountStatus: 'active' });

      await service.completeReinstatement({ userId: 'u-1', outcome: 'reinstated', previousStatus: 'suspended' });
      await flush();

      expect(guardianNotices.notifyInBackground).toHaveBeenCalledTimes(1);
      expect(guardianNotices.notifyInBackground).toHaveBeenCalledWith('u-1', 'account_reinstated');
      expect(email.sendAccountReinstatedEmail).toHaveBeenCalledWith('p@example.com');
    });

    it.each(['activated', 'reinstated_pending_deletion', 'link_cleared', 'not_linked', 'deleted', 'not_found'] as const)(
      'sends nothing for outcome %s',
      async (outcome) => {
        const { service, guardianNotices, email } = build({ accountStatus: 'active' });
        await service.completeReinstatement({ userId: 'u-1', outcome, previousStatus: 'x' });
        await flush();
        expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
        expect(email.sendAccountReinstatedEmail).not.toHaveBeenCalled();
      },
    );
  });

  describe('the user-page conveniences run apply and complete around one transaction', () => {
    it('suspend()', async () => {
      const { service, prisma, tokenService, email } = build({ accountStatus: 'active' });
      const out = await service.suspend('u-1', { reasonCategory: 'other' });
      await flush();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(out.outcome).toBe('suspended');
      expect(tokenService.revokeAllSessionsForUser).toHaveBeenCalledWith('u-1');
      expect(email.sendAccountSuspendedEmail).toHaveBeenCalledWith('p@example.com', 'other');
    });

    it('suspend() of an already-suspended account does nothing more', async () => {
      const { service, tokenService, guardianNotices, email } = build({ accountStatus: 'suspended' });
      const out = await service.suspend('u-1', { reasonCategory: 'other' });
      await flush();
      expect(out.outcome).toBe('already_suspended');
      expect(tokenService.revokeAllSessionsForUser).not.toHaveBeenCalled();
      expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
      expect(email.sendAccountSuspendedEmail).not.toHaveBeenCalled();
    });

    it('reinstate() of a suspended account that was waiting to be deleted sends no email and no guardian notice', async () => {
      const { service, guardianNotices, email, prisma } = build({
        accountStatus: 'suspended',
        suspendedByReportId: 'report-1',
        pendingDeletionAt: new Date('2026-12-01T00:00:00Z'),
      });
      const out = await service.reinstate('u-1');
      await flush();
      expect(out.outcome).toBe('reinstated_pending_deletion');
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
      expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
      expect(email.sendAccountReinstatedEmail).not.toHaveBeenCalled();
    });

    it('reinstate() of a suspended account', async () => {
      const { service, prisma, email } = build({ accountStatus: 'suspended', suspendedByReportId: 'report-1' });
      const out = await service.reinstate('u-1');
      await flush();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(out.outcome).toBe('reinstated');
      expect(email.sendAccountReinstatedEmail).toHaveBeenCalledTimes(1);
    });
  });
});
