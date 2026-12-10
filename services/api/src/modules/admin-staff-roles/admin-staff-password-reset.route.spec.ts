import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminStaffRolesService } from './admin-staff-roles.service';

// TRN-4O1: POST /admin/staff/:id/password-reset, the refusals of AdminStaffRolesService.sendPasswordResetLink. The caller-role x
// target-role matrix for the hint and the managed-role rule is in admin-staff-roles.admin-rule.spec.ts.

function setup(target: Record<string, unknown> | null) {
  const prisma = { adminUser: { findUnique: jest.fn().mockResolvedValue(target) } };
  const passwordReset = { sendLink: jest.fn().mockResolvedValue(undefined) };
  const service = new AdminStaffRolesService(prisma as never, {} as never, {} as never, {} as never, {} as never, undefined, undefined, passwordReset as never);
  return { service, prisma, passwordReset };
}
const staff = (over: Record<string, unknown> = {}) => ({ id: 't1', role: 'editor', accountStatus: 'active', email: 'e@club.test', fullName: 'Ed Itor', ...over });

describe('AdminStaffRolesService.sendPasswordResetLink', () => {
  it('a superadmin sends the link for an editor and gets { sent: true } only', async () => {
    const { service, passwordReset } = setup(staff());
    await expect(service.sendPasswordResetLink('t1', 'super-1', 'superadmin')).resolves.toEqual({ sent: true });
    expect(passwordReset.sendLink).toHaveBeenCalledWith('super-1', expect.objectContaining({ id: 't1', email: 'e@club.test' }));
  });

  it.each(['admin', 'superadmin'])('a superadmin may send it to a %s account', async (role) => {
    const { service } = setup(staff({ role }));
    await expect(service.sendPasswordResetLink('t1', 'super-1', 'superadmin')).resolves.toEqual({ sent: true });
  });

  it.each(['admin', 'superadmin'])('an admin is refused 403 superadmin_only for a %s target, nothing sent', async (role) => {
    const { service, passwordReset } = setup(staff({ role }));
    await expect(service.sendPasswordResetLink('t1', 'admin-1', 'admin')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.sendPasswordResetLink('t1', 'admin-1', 'admin')).rejects.toMatchObject({ response: { code: 'superadmin_only' } });
    expect(passwordReset.sendLink).not.toHaveBeenCalled();
  });

  it.each(['editor', 'moderator', 'tournament_coordinator'])('an admin may send it to a %s account (the existing rule for lower roles)', async (role) => {
    const { service } = setup(staff({ role }));
    await expect(service.sendPasswordResetLink('t1', 'admin-1', 'admin')).resolves.toEqual({ sent: true });
  });

  it('refuses yourself with a plain sentence, before anything is read', async () => {
    const { service, prisma, passwordReset } = setup(staff({ id: 'super-1' }));
    await expect(service.sendPasswordResetLink('super-1', 'super-1', 'superadmin')).rejects.toBeInstanceOf(ConflictException);
    await expect(service.sendPasswordResetLink('super-1', 'super-1', 'superadmin')).rejects.toMatchObject({
      response: { code: 'cannot_reset_own_password', message: expect.stringContaining('Change password') },
    });
    expect(prisma.adminUser.findUnique).not.toHaveBeenCalled();
    expect(passwordReset.sendLink).not.toHaveBeenCalled();
  });

  it.each([['unknown', null], ['removed', staff({ accountStatus: 'removed' })]])('a %s account is not found', async (_l, target) => {
    const { service, passwordReset } = setup(target);
    await expect(service.sendPasswordResetLink('t1', 'super-1', 'superadmin')).rejects.toBeInstanceOf(NotFoundException);
    expect(passwordReset.sendLink).not.toHaveBeenCalled();
  });

  it('a deactivated (suspended) account is refused with a plain sentence, nothing sent', async () => {
    const { service, passwordReset } = setup(staff({ accountStatus: 'deactivated' }));
    await expect(service.sendPasswordResetLink('t1', 'super-1', 'superadmin')).rejects.toBeInstanceOf(ConflictException);
    await expect(service.sendPasswordResetLink('t1', 'super-1', 'superadmin')).rejects.toMatchObject({ response: { code: 'staff_account_not_active' } });
    expect(passwordReset.sendLink).not.toHaveBeenCalled();
  });

  it('the authority refusal comes before the deactivated refusal (an admin learns nothing about an admin target)', async () => {
    const { service } = setup(staff({ role: 'superadmin', accountStatus: 'deactivated' }));
    await expect(service.sendPasswordResetLink('t1', 'admin-1', 'admin')).rejects.toMatchObject({ response: { code: 'superadmin_only' } });
  });
});
