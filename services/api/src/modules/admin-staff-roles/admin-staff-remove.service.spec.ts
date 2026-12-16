import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { AdminStaffRolesService } from './admin-staff-roles.service';
import { FORMER_STAFF_NAME } from './admin-staff-roles.constants';

// sprint-6/admin-remove-staff-account (Decision Log #864): mocked-Prisma tests for removeStaff, same convention as
// admin-staff-roles.service.spec.ts.
const adminTokenServiceMock = { revokeAllSessionsForAdmin: jest.fn().mockResolvedValue(undefined) };
const passwordServiceMock = { hash: jest.fn() };
const twoFactorMock = { resetAdmin: jest.fn() };

function build(
  target: { id: string; role: string; accountStatus: string } | null,
  otherActiveSupers = 1,
  // The caller as the database holds them right now (read inside the transaction, under the row lock).
  caller: { id: string; role: string; accountStatus: string } | null = { id: 'super-1', role: 'superadmin', accountStatus: 'active' },
) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue(caller ? [caller] : []),
    adminUser: {
      findUnique: jest.fn().mockResolvedValue(target),
      update: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(otherActiveSupers),
      findMany: jest.fn().mockResolvedValue([]),
    },
    adminBackupCode: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) },
    adminActionLog: { create: jest.fn().mockResolvedValue({}) },
    // Every table that holds history: none of these may be written to.
    article: { update: jest.fn(), updateMany: jest.fn(), deleteMany: jest.fn() },
    report: { update: jest.fn(), updateMany: jest.fn(), deleteMany: jest.fn() },
  };
  const prisma = tx as unknown as PrismaService & { $transaction: jest.Mock };
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn(async (fn: (t: unknown) => unknown) => fn(tx));
  const service = new AdminStaffRolesService(
    prisma,
    // The real audit service: its row is written through the transaction client, so `tx.adminActionLog.create` shows it.
    new AdminActionLogService(prisma),
    passwordServiceMock as never,
    adminTokenServiceMock as never,
    twoFactorMock as never,
  );
  return { service, tx };
}

describe('AdminStaffRolesService.removeStaff', () => {
  beforeEach(() => adminTokenServiceMock.revokeAllSessionsForAdmin.mockClear());

  it('removes and anonymises the account, deletes backup codes, writes one audit row and revokes every session', async () => {
    const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'active' });

    await expect(service.removeStaff('ed-1', 'super-1', 'superadmin')).resolves.toEqual({ id: 'ed-1', removed: true });

    const arg = tx.adminUser.update.mock.calls[0][0];
    expect(arg.where).toEqual({ id: 'ed-1', role: 'editor', accountStatus: { not: 'removed' } });
    expect(arg.data).toMatchObject({
      accountStatus: 'removed',
      removedByAdminId: 'super-1',
      fullName: FORMER_STAFF_NAME,
      email: 'removed-ed-1@removed.invalid',
      phone: null,
      passwordHash: '!removed',
      totpSecretEncrypted: null,
      totpEnabledAt: null,
      totpLastUsedStep: null,
    });
    expect(arg.data.removedAt).toBeInstanceOf(Date);
    // The vetting record is a safeguarding fact: never written.
    expect(arg.data).not.toHaveProperty('childSafetyVetted');
    expect(arg.data).not.toHaveProperty('vettedAt');
    expect(tx.adminBackupCode.deleteMany).toHaveBeenCalledWith({ where: { adminId: 'ed-1' } });
    expect(tx.adminActionLog.create).toHaveBeenCalledTimes(1);
    expect(tx.adminActionLog.create.mock.calls[0][0].data).toEqual({
      adminId: 'super-1',
      action: 'admin_user.staff_removed',
      targetType: 'admin_user',
      targetId: 'ed-1',
      notes: 'staff_removed',
    });
    expect(adminTokenServiceMock.revokeAllSessionsForAdmin).toHaveBeenCalledWith('ed-1');
  });

  it('leaves the history rows untouched (articles, reports): nothing is written to them', async () => {
    const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'active' });
    await service.removeStaff('ed-1', 'super-1', 'superadmin');
    for (const t of [tx.article, tx.report]) {
      expect(t.update).not.toHaveBeenCalled();
      expect(t.updateMany).not.toHaveBeenCalled();
      expect(t.deleteMany).not.toHaveBeenCalled();
    }
  });

  it('is for a superadmin only: the admin role gets 403 and nothing is read or written', async () => {
    const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'active' });
    await expect(service.removeStaff('ed-1', 'admin-9', 'admin')).rejects.toMatchObject({ status: 403 });
    expect(tx.adminUser.findUnique).not.toHaveBeenCalled();
    expect(tx.adminUser.update).not.toHaveBeenCalled();
  });

  it('refuses to remove yourself, before reading anything', async () => {
    const { service, tx } = build({ id: 'super-1', role: 'superadmin', accountStatus: 'active' });
    await expect(service.removeStaff('super-1', 'super-1', 'superadmin')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.adminUser.findUnique).not.toHaveBeenCalled();
    expect(tx.adminUser.update).not.toHaveBeenCalled();
    expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('refuses the last active superadmin with no side effect', async () => {
    const { service, tx } = build({ id: 'super-2', role: 'superadmin', accountStatus: 'active' }, 0, { id: 'admin-9', role: 'superadmin', accountStatus: 'active' });
    await expect(service.removeStaff('super-2', 'admin-9', 'superadmin')).rejects.toThrow(/last active super admin/);
    expect(tx.adminUser.update).not.toHaveBeenCalled();
    expect(tx.adminActionLog.create).not.toHaveBeenCalled();
    expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('takes the superadmin row lock before it counts the remaining superadmins', async () => {
    const { service, tx } = build({ id: 'super-2', role: 'superadmin', accountStatus: 'active' }, 1);
    await service.removeStaff('super-2', 'super-1', 'superadmin');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.adminUser.count.mock.invocationCallOrder[0]);
  });

  it('judges the caller on the role the database holds now: a demoted caller who still sends "superadmin" changes nothing', async () => {
    const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'active' }, 1, { id: 'super-1', role: 'admin', accountStatus: 'active' });
    await expect(service.removeStaff('ed-1', 'super-1', 'superadmin')).rejects.toMatchObject({ status: 403 });
    expect(tx.adminUser.update).not.toHaveBeenCalled();
    expect(tx.adminActionLog.create).not.toHaveBeenCalled();
    expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('a caller who is no longer active gets the invalid-token 401', async () => {
    for (const caller of [null, { id: 'super-1', role: 'superadmin', accountStatus: 'deactivated' }]) {
      const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'active' }, 1, caller);
      await expect(service.removeStaff('ed-1', 'super-1', 'superadmin')).rejects.toMatchObject({ status: 401 });
      expect(tx.adminUser.update).not.toHaveBeenCalled();
    }
  });

  it('an audit-row failure undoes nothing it should keep: the error reaches the caller and no sessions are ended', async () => {
    const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'active' });
    tx.adminActionLog.create.mockRejectedValueOnce(new Error('audit unavailable'));
    await expect(service.removeStaff('ed-1', 'super-1', 'superadmin')).rejects.toThrow('audit unavailable');
    expect(adminTokenServiceMock.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('refuses a second removal of the same account', async () => {
    const { service, tx } = build({ id: 'ed-1', role: 'editor', accountStatus: 'removed' });
    await expect(service.removeStaff('ed-1', 'super-1', 'superadmin')).rejects.toThrow(/already been removed/);
    expect(tx.adminUser.update).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown id', async () => {
    const { service } = build(null);
    await expect(service.removeStaff('nope', 'super-1', 'superadmin')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('treats a removed account as not found on the role and status routes, so it cannot be reactivated', async () => {
    const { service } = build({ id: 'ed-1', role: 'editor', accountStatus: 'removed' });
    await expect(service.updateAdminStatus('ed-1', 'super-1', 'superadmin', { status: 'active' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateAdminRole('ed-1', 'super-1', 'superadmin', { role: 'moderator' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('the list excludes removed accounts', async () => {
    const { service, tx } = build(null);
    await service.listStaff({}, { id: 'super-1', role: 'superadmin' });
    expect(tx.adminUser.findMany.mock.calls[0][0].where).toEqual({ AND: [{ accountStatus: { not: 'removed' } }] });
  });

  it('flags each row the caller cannot remove: their own, and the last active superadmin', async () => {
    const { service, tx } = build(null);
    const row = (id: string, role: string) => ({ id, email: `${id}@x.com`, fullName: id, role, accountStatus: 'active', createdAt: new Date(), childSafetyVetted: false, vettedAt: null, vettedByAdminId: null, totpEnabledAt: null });
    tx.adminUser.findMany.mockResolvedValue([row('super-1', 'superadmin'), row('super-2', 'superadmin'), row('ed-1', 'editor')]);
    tx.adminUser.count.mockResolvedValue(2);
    const two = await service.listStaff({}, { id: 'super-1', role: 'superadmin' });
    expect(two.items.map((i) => i.removeBlockedReason)).toEqual(['self', null, null]);
    tx.adminUser.count.mockResolvedValue(1);
    const one = await service.listStaff({}, { id: 'ed-1', role: 'superadmin' });
    expect(one.items.map((i) => i.removeBlockedReason)).toEqual(['last_superadmin', 'last_superadmin', 'self']);
  });

  it('shows "Former staff member" as the name any article or decision byline reads from AdminUser.fullName', () => {
    expect(FORMER_STAFF_NAME).toBe('Former staff member');
  });
});
