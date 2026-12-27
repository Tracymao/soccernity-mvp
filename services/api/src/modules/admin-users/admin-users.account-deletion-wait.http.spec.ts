import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AccountSuspensionService } from '../account-suspension/account-suspension.service';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminUserDetailService } from './admin-user-detail.service';
import { AdminUserDobCorrectionService } from './admin-user-dob-correction.service';
import { AdminUserUsernameRevokeService } from './admin-user-username-revoke.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

// PATCH /admin/users/:id with status 'active' for an account that is waiting to be deleted, and the "suspended while
// waiting" case, through the real controller guards, the real AdminUsersService and the real AccountSuspensionService
// over a small in-memory user row.

const WAITING_SINCE = new Date('2026-12-01T00:00:00.000Z');

function makeApp(initial: Record<string, unknown>) {
  const row: Record<string, unknown> = {
    id: 'user-1',
    displayName: 'Ada Player',
    email: 'ada@example.com',
    isMinor: false,
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    suspendedByReportId: null,
    pendingDeletionAt: null,
    ...initial,
  };
  const pick = (select: Record<string, boolean> | undefined) => {
    if (!select) return { ...row };
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(select)) out[k] = row[k];
    return out;
  };
  const prisma = {
    user: {
      findUnique: jest.fn(async (args: { select?: Record<string, boolean> }) => pick(args.select)),
      findUniqueOrThrow: jest.fn(async (args: { select?: Record<string, boolean> }) => pick(args.select)),
      updateMany: jest.fn(async (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        for (const [k, v] of Object.entries(args.where)) if (row[k] !== v) return { count: 0 };
        Object.assign(row, args.data);
        return { count: 1 };
      }),
    },
    pointsLedgerEntry: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    accountHold: { findMany: jest.fn().mockResolvedValue([]) },
    suspectedIllegalMedia: { findFirst: jest.fn().mockResolvedValue(null) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  };
  // A transaction that rolls the row back when the callback throws (as a real one does).
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
    const before = { ...row };
    try {
      return await fn(prisma);
    } catch (err) {
      Object.assign(row, before);
      throw err;
    }
  });
  const tokenService = { revokeAllSessionsForUser: jest.fn().mockResolvedValue(undefined) };
  const guardianNotices = { prepare: jest.fn().mockResolvedValue(null), notifyInBackground: jest.fn() };
  const email = { sendAccountSuspendedEmail: jest.fn().mockResolvedValue(undefined), sendAccountReinstatedEmail: jest.fn().mockResolvedValue(undefined) };
  const adminActionLog = { record: jest.fn().mockResolvedValue(undefined), recordReads: jest.fn().mockResolvedValue(undefined) };
  const sweep = { anonymizeUser: jest.fn(), listStalledHolds: jest.fn().mockResolvedValue([]) };
  const suspension = new AccountSuspensionService(prisma as never, tokenService as never, guardianNotices as never, email as never);
  const service = new AdminUsersService(prisma as never, tokenService as never, sweep as never, adminActionLog as never, guardianNotices as never, suspension);
  return { row, prisma, tokenService, guardianNotices, email, adminActionLog, sweep, service };
}

describe('PATCH /admin/users/:id with status active: accounts that are waiting to be deleted', () => {
  let app: INestApplication;
  let currentAdmin: { sub: string; role: string; aud: string };
  let ctx: ReturnType<typeof makeApp>;

  async function boot(initial: Record<string, unknown>) {
    ctx = makeApp(initial);
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        { provide: AdminUsersService, useValue: ctx.service },
        { provide: AdminUserDetailService, useValue: {} },
        { provide: AdminUserDobCorrectionService, useValue: {} },
        { provide: AdminUserUsernameRevokeService, useValue: {} },
        AdminRolesGuard,
      ],
    })
      .overrideGuard(AdminJwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().admin = currentAdmin;
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  }

  afterEach(async () => {
    await app?.close();
  });

  const patchActive = () => request(app.getHttpServer()).patch('/admin/users/user-1').send({ status: 'active' });
  const settle = () => new Promise((r) => setImmediate(r));

  describe.each(['moderator', 'superadmin'])('as a %s', (role) => {
    beforeEach(() => {
      currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' };
    });

    it.each([
      ['an adult', { isMinor: false }],
      ['a child whose guardian refused consent', { isMinor: true, guardianId: 'guardian-1' }],
    ])('answers 409 account_deletion_pending for %s, writes nothing and records nothing', async (_label, extra) => {
      await boot({ accountStatus: 'pending_deletion', pendingDeletionAt: WAITING_SINCE, ...extra });
      const before = { ...ctx.row };

      const res = await patchActive().expect(409);

      expect(res.body).toMatchObject({
        statusCode: 409,
        code: 'account_deletion_pending',
        message:
          "This account is waiting to be deleted. The person can cancel by signing in. For a child whose guardian refused consent, the guardian's reinstatement link is the way back.",
      });
      expect(ctx.row).toEqual(before);
      expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(ctx.adminActionLog.record).not.toHaveBeenCalled();
      await settle();
      expect(ctx.email.sendAccountReinstatedEmail).not.toHaveBeenCalled();
      expect(ctx.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    });

    it.each(['deactivated', 'suspended'])('still sets a %s account (no deletion date) to active', async (accountStatus) => {
      await boot({ accountStatus, suspendedByReportId: accountStatus === 'suspended' ? 'report-1' : null });

      const res = await patchActive().expect(200);

      expect(ctx.row.accountStatus).toBe('active');
      expect(ctx.row.suspendedByReportId).toBeNull();
      expect(res.body.user.accountStatus).toBe('active');
      expect(ctx.adminActionLog.record).toHaveBeenCalledWith('admin-1', 'user.status_updated', 'user', 'user-1', 'status=active', expect.anything());
      await settle();
      // Only a lifted suspension tells the person and the guardian.
      expect(ctx.email.sendAccountReinstatedEmail).toHaveBeenCalledTimes(accountStatus === 'suspended' ? 1 : 0);
    });

    it('puts a suspended account that was waiting to be deleted back to waiting, with the same date, and sends nothing', async () => {
      await boot({ accountStatus: 'suspended', suspendedByReportId: 'report-1', pendingDeletionAt: WAITING_SINCE });

      const res = await patchActive().expect(200);

      expect(ctx.row.accountStatus).toBe('pending_deletion');
      expect(ctx.row.pendingDeletionAt).toBe(WAITING_SINCE);
      expect(ctx.row.suspendedByReportId).toBeNull();
      expect(res.body.user.accountStatus).toBe('pending_deletion');
      expect(ctx.adminActionLog.record).toHaveBeenCalledWith(
        'admin-1',
        'user.status_updated',
        'user',
        'user-1',
        'status=active; resultingStatus=pending_deletion',
        expect.anything(),
      );
      await settle();
      expect(ctx.email.sendAccountReinstatedEmail).not.toHaveBeenCalled();
      expect(ctx.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    });

    it('still suspends an account that is waiting to be deleted and keeps its date', async () => {
      await boot({ accountStatus: 'pending_deletion', pendingDeletionAt: WAITING_SINCE });

      await request(app.getHttpServer()).patch('/admin/users/user-1').send({ status: 'suspended', reasonCategory: 'other' }).expect(200);

      expect(ctx.row.accountStatus).toBe('suspended');
      expect(ctx.row.pendingDeletionAt).toBe(WAITING_SINCE);
    });
  });
});
