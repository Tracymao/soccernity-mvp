import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminStaffRolesService } from './admin-staff-roles.service';
import { encodeAdminStaffRolesCursor } from './cursor.util';

// Mocked-Prisma unit tests, following admin-users.service.spec.ts /
// admin-staff-vetting.service.spec.ts's own convention.
const passwordServiceMock = { hash: jest.fn().mockResolvedValue('hashed-pw') };
// feat/admin-staff-status — only updateAdminStatus's deactivation branch
// ever calls this; every pre-existing call site above passes it through
// unused, matching passwordServiceMock's own "harmless if unused" shape.
const adminTokenServiceMock = { revokeAllSessionsForAdmin: jest.fn().mockResolvedValue(undefined) };
// backend/b086-two-factor (B-270): only resetTwoFactor ever calls this (see the resetTwoFactor block below).
const twoFactorMock = { resetAdmin: jest.fn() };
// The caller of a staff list in the tests that do not care who asks.
const SUPER = { id: 'super-0', role: 'superadmin' };

// Every caller in these tests is an active superadmin unless a test says otherwise (see `callers`).
const VETTING_CLEARED = { childSafetyVetted: false, vettedAt: null, vettedByAdminId: null };

function buildPrismaMock(callers: Record<string, { role: string; accountStatus?: string } | null> = {}) {
  const prisma = {
    adminUser: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
    },
  } as unknown as PrismaService;
  // TRN-4A2: the role and status writes run in one interactive transaction; the mock hands the same client to the callback.
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma));
  // The caller lock: ONE raw SELECT ... FOR UPDATE, whose first interpolated value is the caller's id. The mock answers with
  // that caller's row (an active superadmin unless `callers` says otherwise; `null` = no such row).
  (prisma as unknown as { $queryRaw: jest.Mock }).$queryRaw = jest.fn(async (_strings: unknown, callerId: string) => {
    const entry = callerId in callers ? callers[callerId] : { role: 'superadmin' };
    return entry ? [{ id: callerId, role: entry.role, accountStatus: entry.accountStatus ?? 'active' }] : [];
  });

  return prisma;
}

function buildAdminActionLogServiceMock() {
  return {
    record: jest.fn().mockResolvedValue(undefined),
  };
}

function admin(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'admin-1',
    email: 'mod@example.com',
    fullName: 'A Moderator',
    role: 'moderator',
    accountStatus: 'active',
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    // Vetting fields — not written by this service, only read back (see
    // ADMIN_STAFF_SELECT's own header comment on why they were added).
    childSafetyVetted: false,
    vettedAt: null,
    vettedByAdminId: null,
    ...overrides,
  };
}

describe('AdminStaffRolesService', () => {
  describe('listStaff', () => {
    it('applies an exact-match role filter alongside the cursor', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findMany as jest.Mock).mockResolvedValue([]);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await service.listStaff({ role: 'moderator', limit: 10 }, SUPER);

      expect(prisma.adminUser.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ accountStatus: { not: 'removed' } }, { role: 'moderator' }] },
          take: 11,
        }),
      );
    });

    it('returns a nextCursor only when there are more rows than the page size', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      const rows = Array.from({ length: 3 }, (_, i) =>
        admin({ id: `admin-${i}`, createdAt: new Date(2026, 8, i + 1) }),
      );
      (prisma.adminUser.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const page = await service.listStaff({ limit: 2 }, SUPER);

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).not.toBeNull();
    });

    it('returns no nextCursor when there are exactly as many rows as the page size', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      const rows = Array.from({ length: 2 }, (_, i) =>
        admin({ id: `admin-${i}`, createdAt: new Date(2026, 8, i + 1) }),
      );
      (prisma.adminUser.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const page = await service.listStaff({ limit: 2 }, SUPER);

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).toBeNull();
    });

    it('decodes a supplied cursor into an (createdAt, id) OR condition', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);
      const cursor = encodeAdminStaffRolesCursor({ createdAt: new Date('2026-09-01T00:00:00.000Z'), id: 'admin-9' });

      await service.listStaff({ cursor }, SUPER);

      expect(prisma.adminUser.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { accountStatus: { not: 'removed' } },
              {
                OR: [
                  { createdAt: { lt: new Date('2026-09-01T00:00:00.000Z') } },
                  { createdAt: new Date('2026-09-01T00:00:00.000Z'), id: { lt: 'admin-9' } },
                ],
              },
            ],
          },
        }),
      );
    });

    it('never leaks passwordHash — the select clause is an explicit allowlist', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await service.listStaff({}, SUPER);

      expect(prisma.adminUser.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            accountStatus: true,
            createdAt: true,
            childSafetyVetted: true,
            vettedAt: true,
            vettedByAdminId: true,
            totpEnabledAt: true,
          },
        }),
      );
    });

    it('passes through the vetting fields (read-only here — this module never writes them)', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findMany as jest.Mock).mockResolvedValue([
        admin({ childSafetyVetted: true, vettedAt: new Date('2026-09-20T00:00:00.000Z'), vettedByAdminId: 'superadmin-1' }),
      ]);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const page = await service.listStaff({}, SUPER);

      expect(page.items[0]).toMatchObject({
        childSafetyVetted: true,
        vettedByAdminId: 'superadmin-1',
      });
    });
  });

  describe('updateAdminRole', () => {
    it('404s when the target AdminUser does not exist, and never writes', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminRole('missing', 'superadmin-1', 'superadmin', { role: 'moderator' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.adminUser.update).not.toHaveBeenCalled();
      expect(adminActionLogService.record).not.toHaveBeenCalled();
    });

    it('promotes an editor to moderator', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'editor' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'moderator' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const result = await service.updateAdminRole('admin-1', 'superadmin-1', 'superadmin', { role: 'moderator' });

      expect(prisma.adminUser.update).toHaveBeenCalledWith({
        where: { id: 'admin-1', role: 'editor' },
        data: { role: 'moderator', ...VETTING_CLEARED },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          accountStatus: true,
          createdAt: true,
          childSafetyVetted: true,
          vettedAt: true,
          vettedByAdminId: true,
          totpEnabledAt: true,
        },
      });
      // Not a superadmin -> superadmin change, so the last-superadmin
      // guard's COUNT query is never even attempted.
      expect(prisma.adminUser.count).not.toHaveBeenCalled();
      expect(result.role).toBe('moderator');
      // The write's own select is the same widened ADMIN_STAFF_SELECT —
      // an existing vetting record survives a role change untouched.
      expect(result.childSafetyVetted).toBe(false);
    });

    it('promotes a moderator to superadmin (no guard needed on a promotion)', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'moderator' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'superadmin' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const result = await service.updateAdminRole('admin-1', 'superadmin-1', 'superadmin', { role: 'superadmin' });

      expect(prisma.adminUser.count).not.toHaveBeenCalled();
      expect(result.role).toBe('superadmin');
    });

    it('demotes a superadmin when other active superadmins remain', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(1);
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'editor' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const result = await service.updateAdminRole('admin-1', 'superadmin-1', 'superadmin', { role: 'editor' });

      expect(prisma.adminUser.count).toHaveBeenCalledWith({
        where: { role: 'superadmin', accountStatus: 'active', id: { not: 'admin-1' } },
      });
      expect(prisma.adminUser.update).toHaveBeenCalled();
      expect(result.role).toBe('editor');
    });

    it('rejects demoting the LAST active superadmin with 409, and never writes', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminRole('admin-1', 'admin-1', 'superadmin', { role: 'editor' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.adminUser.update).not.toHaveBeenCalled();
      expect(adminActionLogService.record).not.toHaveBeenCalled();
    });

    it('a superadmin may re-assign themselves to superadmin (a no-op write, not a demotion) without tripping the guard', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'superadmin-1', role: 'superadmin' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ id: 'superadmin-1', role: 'superadmin' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await service.updateAdminRole('superadmin-1', 'superadmin-1', 'superadmin', { role: 'superadmin' });

      expect(prisma.adminUser.count).not.toHaveBeenCalled();
    });

    it('the last-superadmin count excludes the target itself (so a genuinely sole superadmin cannot demote themselves)', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'superadmin-1', role: 'superadmin' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminRole('superadmin-1', 'superadmin-1', 'superadmin', { role: 'moderator' }),
      ).rejects.toThrow(ConflictException);
    });

    // ---------- AdminActionLog wiring (feat/admin-action-log) ----------

    it('records an AdminActionLog row after a successful write, with the CALLER as adminId and the TARGET admin as targetId', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'editor' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'moderator' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await service.updateAdminRole('admin-1', 'superadmin-1', 'superadmin', { role: 'moderator' });

      expect(adminActionLogService.record).toHaveBeenCalledTimes(1);
      expect(adminActionLogService.record).toHaveBeenCalledWith(
        'superadmin-1',
        'admin_user.role_changed',
        'admin_user',
        'admin-1',
        'role=moderator',
        prisma,
      );
    });

    it('never records an AdminActionLog row on the last-superadmin rejection', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminRole('admin-1', 'superadmin-1', 'superadmin', { role: 'editor' }),
      ).rejects.toThrow(ConflictException);
      expect(adminActionLogService.record).not.toHaveBeenCalled();
    });

    it('never records an AdminActionLog row for a non-existent target', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminRole('missing', 'superadmin-1', 'superadmin', { role: 'editor' }),
      ).rejects.toThrow(NotFoundException);
      expect(adminActionLogService.record).not.toHaveBeenCalled();
    });
  });

  describe('updateAdminStatus', () => {
    beforeEach(() => adminTokenServiceMock.revokeAllSessionsForAdmin.mockClear());

    it('404s when the target AdminUser does not exist, and never writes', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminStatus('missing', 'superadmin-1', 'superadmin', { status: 'deactivated' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.adminUser.update).not.toHaveBeenCalled();
      expect(adminActionLogService.record).not.toHaveBeenCalled();
      expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
    });

    it('deactivates an active editor and revokes every existing session for the target', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'editor', accountStatus: 'active' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ accountStatus: 'deactivated' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const result = await service.updateAdminStatus('admin-1', 'superadmin-1', 'superadmin', { status: 'deactivated' });

      expect(prisma.adminUser.update).toHaveBeenCalledWith({
        where: { id: 'admin-1', role: 'editor' },
        data: { accountStatus: 'deactivated', ...VETTING_CLEARED },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          accountStatus: true,
          createdAt: true,
          childSafetyVetted: true,
          vettedAt: true,
          vettedByAdminId: true,
          totpEnabledAt: true,
        },
      });
      // Not a superadmin, so the last-active-superadmin guard's COUNT
      // query is never even attempted.
      expect(prisma.adminUser.count).not.toHaveBeenCalled();
      expect(adminTokenServiceMock.revokeAllSessionsForAdmin).toHaveBeenCalledWith('admin-1');
      expect(result.accountStatus).toBe('deactivated');
    });

    it('reactivates a deactivated admin and does NOT revoke any session', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'editor', accountStatus: 'deactivated' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ accountStatus: 'active' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const result = await service.updateAdminStatus('admin-1', 'superadmin-1', 'superadmin', { status: 'active' });

      expect(prisma.adminUser.count).not.toHaveBeenCalled();
      expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
      expect(result.accountStatus).toBe('active');
    });

    it('deactivates a superadmin when other active superadmins remain', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin', accountStatus: 'active' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(1);
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'superadmin', accountStatus: 'deactivated' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      const result = await service.updateAdminStatus('admin-1', 'superadmin-1', 'superadmin', { status: 'deactivated' });

      expect(prisma.adminUser.count).toHaveBeenCalledWith({
        where: { role: 'superadmin', accountStatus: 'active', id: { not: 'admin-1' } },
      });
      expect(prisma.adminUser.update).toHaveBeenCalled();
      expect(result.accountStatus).toBe('deactivated');
    });

    it('rejects deactivating the LAST active superadmin with 409, and never writes or revokes', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin', accountStatus: 'active' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminStatus('admin-1', 'admin-1', 'superadmin', { status: 'deactivated' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.adminUser.update).not.toHaveBeenCalled();
      expect(adminActionLogService.record).not.toHaveBeenCalled();
      expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
    });

    it('the last-active-superadmin guard is skipped entirely for an ALREADY-deactivated superadmin target', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin', accountStatus: 'deactivated' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'superadmin', accountStatus: 'deactivated' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      // Re-sending the same deactivated status is a harmless no-op write
      // — the guard only ever fires when the target is currently active.
      await service.updateAdminStatus('admin-1', 'superadmin-1', 'superadmin', { status: 'deactivated' });

      expect(prisma.adminUser.count).not.toHaveBeenCalled();
    });

    it('a superadmin re-confirming their own status active->active never trips the guard', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'superadmin-1', role: 'superadmin', accountStatus: 'active' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ id: 'superadmin-1', role: 'superadmin', accountStatus: 'active' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await service.updateAdminStatus('superadmin-1', 'superadmin-1', 'superadmin', { status: 'active' });

      expect(prisma.adminUser.count).not.toHaveBeenCalled();
    });

    it('the last-active-superadmin count excludes the target itself (so a genuinely sole superadmin cannot deactivate themselves)', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'superadmin-1', role: 'superadmin', accountStatus: 'active' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminStatus('superadmin-1', 'superadmin-1', 'superadmin', { status: 'deactivated' }),
      ).rejects.toThrow(ConflictException);
    });

    // ---------- AdminActionLog wiring (feat/admin-action-log) ----------

    it('records an AdminActionLog row after a successful write, with the CALLER as adminId and the TARGET admin as targetId', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'editor', accountStatus: 'active' });
      (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ accountStatus: 'deactivated' }));
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await service.updateAdminStatus('admin-1', 'superadmin-1', 'superadmin', { status: 'deactivated' });

      expect(adminActionLogService.record).toHaveBeenCalledTimes(1);
      expect(adminActionLogService.record).toHaveBeenCalledWith(
        'superadmin-1',
        'admin_user.status_updated',
        'admin_user',
        'admin-1',
        'status=deactivated',
        prisma,
      );
    });

    it('never records an AdminActionLog row on the last-superadmin rejection', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-1', role: 'superadmin', accountStatus: 'active' });
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminStatus('admin-1', 'superadmin-1', 'superadmin', { status: 'deactivated' }),
      ).rejects.toThrow(ConflictException);
      expect(adminActionLogService.record).not.toHaveBeenCalled();
    });

    it('never records an AdminActionLog row for a non-existent target', async () => {
      const prisma = buildPrismaMock();
      const adminActionLogService = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new AdminStaffRolesService(prisma, adminActionLogService as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

      await expect(
        service.updateAdminStatus('missing', 'superadmin-1', 'superadmin', { status: 'deactivated' }),
      ).rejects.toThrow(NotFoundException);
      expect(adminActionLogService.record).not.toHaveBeenCalled();
    });
  });

  describe('createStaff', () => {
    function setup() {
      const prisma = buildPrismaMock();
      const log = buildAdminActionLogServiceMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.adminUser.create as jest.Mock).mockImplementation(async ({ data }) =>
        admin({ id: 'new-admin', email: data.email, fullName: data.fullName, role: data.role }),
      );
      const service = new AdminStaffRolesService(prisma, log as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);
      return { prisma, log, service };
    }

    beforeEach(() => passwordServiceMock.hash.mockClear());

    it('creates the account with a normalised email and hashed admin-set password, and does not echo the password', async () => {
      const { prisma, log, service } = setup();

      const res = await service.createStaff('super-1', 'superadmin', {
        email: '  New.Mod@Example.com ',
        fullName: ' New Mod ',
        role: 'moderator',
        temporaryPassword: 'admin-chosen-pw',
      });

      expect(passwordServiceMock.hash).toHaveBeenCalledWith('admin-chosen-pw');
      expect(prisma.adminUser.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { email: 'new.mod@example.com', fullName: 'New Mod', role: 'moderator', passwordHash: 'hashed-pw' },
        }),
      );
      expect(res.temporaryPassword).toBeUndefined();
      expect((res as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
      expect(log.record).toHaveBeenCalledWith('super-1', 'admin_user.created', 'admin_user', 'new-admin', 'role=moderator', prisma);
    });

    it('generates a password when none is supplied, hashes it, and returns it once', async () => {
      const { service, log } = setup();

      const res = await service.createStaff('super-1', 'superadmin', { email: 'a@b.com', fullName: 'A', role: 'editor' });

      expect(res.temporaryPassword).toEqual(expect.any(String));
      expect(res.temporaryPassword!.length).toBeGreaterThanOrEqual(16);
      expect(passwordServiceMock.hash).toHaveBeenCalledWith(res.temporaryPassword);
      // The password never reaches the audit log.
      expect(JSON.stringify(log.record.mock.calls)).not.toContain(res.temporaryPassword);
    });

    it('rejects a duplicate email with 409 before creating anything', async () => {
      const { prisma, log, service } = setup();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'existing' });

      await expect(
        service.createStaff('super-1', 'superadmin', { email: 'A@b.com', fullName: 'A', role: 'editor' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.adminUser.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { email: 'a@b.com' } }));
      expect(prisma.adminUser.create).not.toHaveBeenCalled();
      expect(log.record).not.toHaveBeenCalled();
    });

    it('maps a P2002 race on create to 409 and logs nothing', async () => {
      const { prisma, log, service } = setup();
      (prisma.adminUser.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }),
      );

      await expect(
        service.createStaff('super-1', 'superadmin', { email: 'a@b.com', fullName: 'A', role: 'editor' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(log.record).not.toHaveBeenCalled();
    });
  });
});

describe('AdminStaffRolesService.resetTwoFactor (B-270, Decision Log #446)', () => {
  function setup() {
    const prisma = buildPrismaMock();
    const log = buildAdminActionLogServiceMock();
    const twoFactor = { resetAdmin: jest.fn() };
    const tokens = { revokeAllSessionsForAdmin: jest.fn().mockResolvedValue(undefined) };
    (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'target-1', role: 'moderator', accountStatus: 'active' });
    const service = new AdminStaffRolesService(prisma, log as never, passwordServiceMock as never, tokens as never, twoFactor as never);
    return { prisma, log, twoFactor, tokens, service };
  }

  it('NOBODY can reset their own: 403 with a code, and nothing is read, cleared or revoked', async () => {
    const { prisma, twoFactor, tokens, service } = setup();
    await expect(service.resetTwoFactor('super-1', 'super-1', 'superadmin')).rejects.toMatchObject({
      status: 403,
      response: { code: 'cannot_reset_own_two_factor' },
    });
    expect(prisma.adminUser.findUnique).not.toHaveBeenCalled();
    expect(twoFactor.resetAdmin).not.toHaveBeenCalled();
    expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('is a 404 for an admin that does not exist (nothing cleared)', async () => {
    const { prisma, twoFactor, service } = setup();
    (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.resetTwoFactor('ghost', 'super-1', 'superadmin')).rejects.toBeInstanceOf(NotFoundException);
    expect(twoFactor.resetAdmin).not.toHaveBeenCalled();
  });

  // The transaction handed to the callback: a stand-in table where the CALLER is an active superadmin and the target a moderator.
  function txStub(callerRow: { id: string; role: string; accountStatus: string } | null = { id: 'super-1', role: 'superadmin', accountStatus: 'active' }) {
    return {
      adminUser: {
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'super-1' ? callerRow : { id: 'target-1', role: 'moderator', accountStatus: 'active' },
        ),
      },
    };
  }

  it('a peer superadmin clears the target, writes the audit row INSIDE the same transaction, then ends every session', async () => {
    const { log, twoFactor, tokens, service } = setup();
    const tx = txStub();
    twoFactor.resetAdmin.mockImplementation(async (_id: string, extra: (tx: unknown) => Promise<void>) => {
      await extra(tx);
      return true;
    });

    const result = await service.resetTwoFactor('target-1', 'super-1', 'superadmin');

    expect(result).toEqual({ id: 'target-1', twoFactorEnabled: false });
    expect(twoFactor.resetAdmin).toHaveBeenCalledWith('target-1', expect.any(Function));
    // The audit row goes through the audit service with the SAME transaction client the reset ran in.
    expect(log.record).toHaveBeenCalledTimes(1);
    expect(log.record).toHaveBeenCalledWith(
      'super-1', // the CALLER, not the target
      'admin_user.two_factor_reset',
      'admin_user',
      'target-1',
      'sessions_ended',
      tx,
    );
    expect(tokens.revokeAllSessionsForAdmin).toHaveBeenCalledWith('target-1');
  });

  it('re-reads the CALLER inside the transaction: a caller who is no longer an active superadmin changes nothing', async () => {
    const { log, twoFactor, tokens, service } = setup();
    for (const callerRow of [
      { id: 'super-1', role: 'moderator', accountStatus: 'active' }, // demoted since the token was issued
      { id: 'super-1', role: 'superadmin', accountStatus: 'deactivated' },
      null,
    ]) {
      log.record.mockClear();
      twoFactor.resetAdmin.mockImplementation(async (_id: string, extra: (tx: unknown) => Promise<void>) => {
        await extra(txStub(callerRow));
        return true;
      });
      const attempt = service.resetTwoFactor('target-1', 'super-1', 'superadmin');
      await expect(attempt).rejects.toMatchObject({ status: callerRow && callerRow.accountStatus === 'active' ? 403 : 401 });
      expect(log.record).not.toHaveBeenCalled();
      expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
    }
  });

  it('the audit notes carry no secret, code, hash or password', async () => {
    const { log, twoFactor, service } = setup();
    twoFactor.resetAdmin.mockImplementation(async (_id: string, extra: (tx: unknown) => Promise<void>) => {
      await extra(txStub());
      return true;
    });
    await service.resetTwoFactor('target-1', 'super-1', 'superadmin');
    const notes = String(log.record.mock.calls[0][4]);
    expect(notes).not.toMatch(/secret|code|hash|password|totp/i);
  });

  it('is a 409 when the target has no two-factor to reset: no audit row, no sessions ended', async () => {
    const { log, twoFactor, tokens, service } = setup();
    twoFactor.resetAdmin.mockResolvedValue(false);
    await expect(service.resetTwoFactor('target-1', 'super-1', 'superadmin')).rejects.toMatchObject({
      status: 409,
      response: { code: 'two_factor_not_enabled' },
    });
    expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
    expect(log.record).not.toHaveBeenCalled();
  });
});

describe('AdminStaffRolesService: twoFactorEnabled (backend/two-factor-api-codes)', () => {
  const build = () => {
    const prisma = buildPrismaMock();
    const service = new AdminStaffRolesService(
      prisma,
      buildAdminActionLogServiceMock() as never,
      passwordServiceMock as never,
      adminTokenServiceMock as never,
      twoFactorMock as never,
    );
    return { prisma, service };
  };

  it('listStaff returns twoFactorEnabled per row, derived from totpEnabledAt, and never leaks totpEnabledAt', async () => {
    const { prisma, service } = build();
    (prisma.adminUser.findMany as jest.Mock).mockResolvedValue([
      admin({ id: 'a-on', totpEnabledAt: new Date('2026-10-01T00:00:00.000Z') }),
      admin({ id: 'a-off', totpEnabledAt: null }),
      admin({ id: 'a-absent' }),
    ]);

    const page = await service.listStaff({ limit: 10 }, SUPER);

    expect(page.items.map((i) => [i.id, i.twoFactorEnabled])).toEqual([
      ['a-on', true],
      ['a-off', false],
      ['a-absent', false],
    ]);
    for (const item of page.items) {
      expect(item).not.toHaveProperty('totpEnabledAt');
      expect(item).not.toHaveProperty('totpSecretEncrypted');
      expect(item).not.toHaveProperty('passwordHash');
    }
  });

  it('is one findMany for the whole page: no per-row query and no secret read', async () => {
    const { prisma, service } = build();
    (prisma.adminUser.findMany as jest.Mock).mockResolvedValue([admin({ id: 'a1' }), admin({ id: 'a2' })]);

    await service.listStaff({ limit: 10 }, SUPER);

    expect(prisma.adminUser.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.adminUser.findUnique).not.toHaveBeenCalled();
    const { select } = (prisma.adminUser.findMany as jest.Mock).mock.calls[0][0];
    expect(select.totpEnabledAt).toBe(true);
    expect(select).not.toHaveProperty('totpSecretEncrypted');
    expect(select).not.toHaveProperty('passwordHash');
  });

  it('the create, role and status responses carry the same field', async () => {
    const { prisma, service } = build();
    (prisma.adminUser.findUnique as jest.Mock).mockResolvedValueOnce(null);
    (prisma.adminUser.create as jest.Mock).mockResolvedValue(admin({ totpEnabledAt: null }));
    const created = await service.createStaff('super-1', 'superadmin', { email: 'n@example.com', fullName: 'New', role: 'editor' } as never);
    expect(created.twoFactorEnabled).toBe(false);
    expect(created).not.toHaveProperty('totpEnabledAt');

    (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(admin({ role: 'editor' }));
    (prisma.adminUser.update as jest.Mock).mockResolvedValue(admin({ role: 'moderator', totpEnabledAt: new Date() }));
    const roled = await service.updateAdminRole('admin-1', 'super-1', 'superadmin', { role: 'moderator' });
    expect(roled.twoFactorEnabled).toBe(true);
    expect(roled).not.toHaveProperty('totpEnabledAt');

    (prisma.adminUser.update as jest.Mock).mockResolvedValue(
      admin({ accountStatus: 'deactivated', totpEnabledAt: new Date() }),
    );
    const statused = await service.updateAdminStatus('admin-1', 'super-1', 'superadmin', { status: 'deactivated' });
    expect(statused.twoFactorEnabled).toBe(true);
    expect(statused).not.toHaveProperty('totpEnabledAt');
  });

  describe('getStaffDisplayName', () => {
    const build = (prisma: PrismaService) =>
      new AdminStaffRolesService(prisma, buildAdminActionLogServiceMock() as never, passwordServiceMock as never, adminTokenServiceMock as never, twoFactorMock as never);

    it('answers the name, reading only the id, name and email', async () => {
      const prisma = buildPrismaMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-9', fullName: 'Ada Lovelace', email: 'ada@example.com' });
      await expect(build(prisma).getStaffDisplayName('admin-9')).resolves.toEqual({ id: 'admin-9', displayName: 'Ada Lovelace' });
      expect(prisma.adminUser.findUnique).toHaveBeenCalledWith({ where: { id: 'admin-9' }, select: { id: true, fullName: true, email: true } });
    });

    it('falls back to the email when the name is blank', async () => {
      const prisma = buildPrismaMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue({ id: 'admin-9', fullName: '  ', email: 'ada@example.com' });
      await expect(build(prisma).getStaffDisplayName('admin-9')).resolves.toEqual({ id: 'admin-9', displayName: 'ada@example.com' });
    });

    it('answers 404 for an id that is no account', async () => {
      const prisma = buildPrismaMock();
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(build(prisma).getStaffDisplayName('nobody')).rejects.toThrow(NotFoundException);
    });
  });
});
