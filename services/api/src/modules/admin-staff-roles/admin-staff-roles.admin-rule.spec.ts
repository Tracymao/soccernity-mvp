import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_USER_ROLES, AdminUserRole } from './admin-staff-roles.constants';
import { AdminStaffRolesService } from './admin-staff-roles.service';
import { isSuperadminManagedRole, mayActOnStaffRole, staffActionsAllowed } from './admin-staff-roles.rules';

// TRN-4A2 (Decision Log #803, founder-decided 2026-12-06 late): only a superadmin creates, promotes to, changes, deactivates,
// reactivates or resets the two-factor of an `admin` or a `superadmin` account. An admin manages editor, moderator and
// tournament_coordinator accounts. Every refusal is the same coded 403 `superadmin_only`. The target's role is read fresh from
// the database, in the transaction that writes.

const SUPERADMIN_ONLY = { status: 403, response: { code: 'superadmin_only' } };
const MANAGED: readonly string[] = ['admin', 'superadmin'];
const UNMANAGED = ADMIN_USER_ROLES.filter((r) => !MANAGED.includes(r));
const CALLER_ID = 'caller-1';

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'target-1',
    email: 't@example.com',
    fullName: 'Target',
    role: 'editor',
    accountStatus: 'active',
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    childSafetyVetted: false,
    vettedAt: null,
    vettedByAdminId: null,
    totpEnabledAt: null,
    ...overrides,
  };
}

/** A service over a mocked database whose target account has `targetRole`. */
function setup(targetRole: string, targetId = 'target-1') {
  const target = { id: targetId, role: targetRole, accountStatus: 'active' };
  // The CALLER's row as the database holds it. The service reads it inside the transaction (under the row lock) and ignores
  // the role the request carries; in this file the two agree, so each call below sets the stored role from the role it
  // passes (see `service`). admin-staff-roles.session-and-audit.spec.ts covers a stored role that disagrees with the request.
  const caller = { id: CALLER_ID, role: 'superadmin', accountStatus: 'active' };
  const prisma = {
    $queryRaw: jest.fn(async () => [caller]),
    adminUser: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === CALLER_ID && targetId !== CALLER_ID ? caller : target,
      ),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockImplementation(async ({ data }) => row({ id: targetId, role: targetRole, ...data })),
      create: jest.fn().mockImplementation(async ({ data }) => row({ id: 'new-1', ...data })),
      count: jest.fn().mockResolvedValue(1), // another active superadmin exists: the last-superadmin guard is not what is under test
    },
  } as unknown as PrismaService;
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma));
  const log = { record: jest.fn().mockResolvedValue(undefined) };
  const tokens = { revokeAllSessionsForAdmin: jest.fn().mockResolvedValue(undefined) };
  const twoFactor = {
    // Runs the audit callback against the same mocked client, as the real repository does inside its transaction.
    resetAdmin: jest.fn(async (_id: string, extra: (tx: unknown) => Promise<void>) => {
      await extra({ adminActionLog: { create: jest.fn() }, adminUser: prisma.adminUser });
      return true;
    }),
  };
  const passwords = { hash: jest.fn().mockResolvedValue('hash') };
  const passwordReset = { sendLink: jest.fn().mockResolvedValue(undefined) };
  const real = new AdminStaffRolesService(
    prisma,
    log as never,
    passwords as never,
    tokens as never,
    twoFactor as never,
    undefined,
    undefined,
    passwordReset as never,
  );
  // Every method takes the caller's role as one of its arguments (second for createStaff, third for the others): store it as the
  // caller's role in the mocked database before the call.
  const service = new Proxy(real, {
    get(obj, name) {
      const value = (obj as unknown as Record<string | symbol, unknown>)[name];
      if (typeof value !== 'function') return value;
      const roleAt = name === 'createStaff' ? 1 : 2;
      return (...args: unknown[]) => {
        if (['createStaff', 'updateAdminRole', 'updateAdminStatus', 'resetTwoFactor', 'sendPasswordResetLink', 'removeStaff'].includes(String(name))) {
          caller.role = String(args[roleAt]);
        }
        return (value as (...a: unknown[]) => unknown).apply(obj, args);
      };
    },
  });
  return { prisma, log, tokens, twoFactor, passwordReset, service, caller };
}

type Attempt = (s: AdminStaffRolesService, callerRole: string, targetId: string, targetRole: string) => Promise<unknown>;

// Every route that acts on a staff account (other than create, covered separately), as one attempt each.
const ROUTES: Array<{ name: string; attempt: Attempt }> = [
  { name: 'change role (to editor)', attempt: (s, c, id) => s.updateAdminRole(id, CALLER_ID, c, { role: 'editor' }) },
  { name: 'deactivate', attempt: (s, c, id) => s.updateAdminStatus(id, CALLER_ID, c, { status: 'deactivated' }) },
  { name: 'reactivate', attempt: (s, c, id) => s.updateAdminStatus(id, CALLER_ID, c, { status: 'active' }) },
  { name: 'reset two-factor', attempt: (s, c, id) => s.resetTwoFactor(id, CALLER_ID, c) },
  { name: 'send a password-reset link (TRN-4O1)', attempt: (s, c, id) => s.sendPasswordResetLink(id, CALLER_ID, c) },
];

describe('the admin-rule helpers (admin-staff-roles.rules.ts)', () => {
  it('names exactly admin and superadmin as the roles only a superadmin manages', () => {
    expect(ADMIN_USER_ROLES.filter(isSuperadminManagedRole).sort()).toEqual(['admin', 'superadmin']);
  });

  it('a superadmin may act on every role; an admin on editor, moderator and tournament_coordinator only', () => {
    for (const role of ADMIN_USER_ROLES) {
      expect(mayActOnStaffRole('superadmin', role)).toBe(true);
      expect(mayActOnStaffRole('admin', role)).toBe(!MANAGED.includes(role));
    }
  });
});

describe('AdminStaffRolesService: an admin does not manage admins or superadmins (TRN-4A2)', () => {
  describe.each(ROUTES)('$name', ({ attempt }) => {
    it.each(MANAGED)('an admin gets 403 superadmin_only on a %s target, and nothing is written, revoked or logged', async (role) => {
      const { prisma, log, tokens, twoFactor, passwordReset, service } = setup(role);
      await expect(attempt(service, 'admin', 'target-1', role)).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(prisma.adminUser.update).not.toHaveBeenCalled();
      expect(twoFactor.resetAdmin).not.toHaveBeenCalled();
      expect(passwordReset.sendLink).not.toHaveBeenCalled();
      expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
      expect(log.record).not.toHaveBeenCalled();
    });

    it.each(UNMANAGED)('an admin succeeds on a %s target', async (role) => {
      const { service } = setup(role);
      await expect(attempt(service, 'admin', 'target-1', role)).resolves.toBeDefined();
    });

    it.each(ADMIN_USER_ROLES)('a superadmin succeeds on a %s target', async (role) => {
      const { service } = setup(role);
      await expect(attempt(service, 'superadmin', 'target-1', role)).resolves.toBeDefined();
    });
  });

  describe('create', () => {
    const create = (s: AdminStaffRolesService, callerRole: string, role: AdminUserRole) =>
      s.createStaff(CALLER_ID, callerRole, { email: 'n@example.com', fullName: 'New Person', role } as never);

    it.each(MANAGED)('an admin cannot create a %s: refused before anything is read or written', async (role) => {
      const { prisma, service } = setup('editor');
      await expect(create(service, 'admin', role as AdminUserRole)).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(prisma.adminUser.findUnique).not.toHaveBeenCalled();
      expect(prisma.adminUser.create).not.toHaveBeenCalled();
    });

    it.each(UNMANAGED)('an admin can create a %s', async (role) => {
      const { prisma, service } = setup('editor');
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null); // no duplicate email
      await expect(create(service, 'admin', role as AdminUserRole)).resolves.toMatchObject({ role });
    });

    it.each(ADMIN_USER_ROLES)('a superadmin can create a %s', async (role) => {
      const { prisma, service } = setup('editor');
      (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(create(service, 'superadmin', role)).resolves.toMatchObject({ role });
    });
  });

  describe('change role: the role being assigned', () => {
    it.each(MANAGED)('an admin cannot promote an editor to %s', async (newRole) => {
      const { prisma, service } = setup('editor');
      await expect(service.updateAdminRole('target-1', CALLER_ID, 'admin', { role: newRole as AdminUserRole })).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(prisma.adminUser.update).not.toHaveBeenCalled();
    });

    it('an admin cannot promote themselves (to admin or superadmin), and cannot change their own role at all', async () => {
      const own = setup('admin', CALLER_ID);
      await expect(own.service.updateAdminRole(CALLER_ID, CALLER_ID, 'admin', { role: 'superadmin' })).rejects.toMatchObject(SUPERADMIN_ONLY);
      await expect(own.service.updateAdminRole(CALLER_ID, CALLER_ID, 'admin', { role: 'editor' })).rejects.toMatchObject(SUPERADMIN_ONLY);
      await expect(own.service.updateAdminRole(CALLER_ID, CALLER_ID, 'admin', { role: 'admin' })).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(own.prisma.adminUser.update).not.toHaveBeenCalled();
      // And an admin cannot reach their own account through status either.
      await expect(own.service.updateAdminStatus(CALLER_ID, CALLER_ID, 'admin', { status: 'deactivated' })).rejects.toMatchObject(SUPERADMIN_ONLY);
    });

    it('an admin can move a moderator to editor or tournament_coordinator; a superadmin can promote to admin', async () => {
      const a = setup('moderator');
      await expect(a.service.updateAdminRole('target-1', CALLER_ID, 'admin', { role: 'tournament_coordinator' })).resolves.toMatchObject({ role: 'tournament_coordinator' });
      const b = setup('moderator');
      await expect(b.service.updateAdminRole('target-1', CALLER_ID, 'superadmin', { role: 'admin' })).resolves.toMatchObject({ role: 'admin' });
    });
  });

  describe('the target role is read fresh from the database, in the transaction that writes', () => {
    it('ignores anything the caller could send: only the stored role decides, the write runs inside $transaction', async () => {
      // The body says `editor`; the stored role of the target is `admin`. The stored role wins.
      const { prisma, service } = setup('admin');
      await expect(service.updateAdminRole('target-1', CALLER_ID, 'admin', { role: 'editor' })).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.adminUser.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'target-1' } }));
    });

    it('the role is checked before the last-active-superadmin guard and before any 409: an admin on the last superadmin gets 403, not 409', async () => {
      const { prisma, service } = setup('superadmin');
      (prisma.adminUser.count as jest.Mock).mockResolvedValue(0);
      await expect(service.updateAdminRole('target-1', CALLER_ID, 'admin', { role: 'editor' })).rejects.toMatchObject(SUPERADMIN_ONLY);
      await expect(service.updateAdminStatus('target-1', CALLER_ID, 'admin', { status: 'deactivated' })).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(prisma.adminUser.count).not.toHaveBeenCalled();
    });

    it('a reset of an admin with no two-factor is a 403 for an admin (not the "not enabled" 409), and the reset is never started', async () => {
      const { twoFactor, service } = setup('admin');
      twoFactor.resetAdmin.mockResolvedValue(false);
      await expect(service.resetTwoFactor('target-1', CALLER_ID, 'admin')).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(twoFactor.resetAdmin).not.toHaveBeenCalled();
    });

    it('a role or status write only applies while the target still has the role the rule was checked against; otherwise 409 and nothing changes', async () => {
      const { prisma, log, service } = setup('editor');
      (prisma.adminUser.update as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('not found', { code: 'P2025', clientVersion: 'test' }),
      );
      await expect(service.updateAdminRole('target-1', CALLER_ID, 'admin', { role: 'moderator' })).rejects.toMatchObject({ status: 409 });
      await expect(service.updateAdminStatus('target-1', CALLER_ID, 'admin', { status: 'deactivated' })).rejects.toMatchObject({ status: 409 });
      expect(prisma.adminUser.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'target-1', role: 'editor' } }));
      expect(log.record).not.toHaveBeenCalled();
    });

    it('a target promoted to admin between the first read and the reset write is refused INSIDE the reset transaction (the clearing rolls back)', async () => {
      const { prisma, tokens, service, caller } = setup('editor');
      // First (outside) read of the target: editor. Second (inside the transaction): admin. The caller's row is unchanged.
      let targetReads = 0;
      (prisma.adminUser.findUnique as jest.Mock).mockImplementation(async ({ where }: { where: { id: string } }) =>
        where.id === CALLER_ID ? caller : { id: 'target-1', role: ++targetReads === 1 ? 'editor' : 'admin', accountStatus: 'active' },
      );
      await expect(service.resetTwoFactor('target-1', CALLER_ID, 'admin')).rejects.toMatchObject(SUPERADMIN_ONLY);
      expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
    });
  });

  describe('self-service is untouched', () => {
    it('nobody resets their own two-factor through the staff route (admin or superadmin): a separate coded 403, as before', async () => {
      for (const role of ['admin', 'superadmin']) {
        const { service } = setup(role, CALLER_ID);
        await expect(service.resetTwoFactor(CALLER_ID, CALLER_ID, role)).rejects.toMatchObject({
          status: 403,
          response: { code: 'cannot_reset_own_two_factor' },
        });
      }
    });
    // An admin's own password, profile and two-factor go through admin/auth/* and admin/profile, which name no role, take the
    // account from the token and never the staff service: admin-role-matrix.spec.ts pins them as open to every admin.
  });
});

describe('the `actionsAllowed` hint matches what the routes allow (every caller role x every target role)', () => {
  const callers = ['superadmin', 'admin'] as const;

  describe.each(callers)('caller: %s', (callerRole) => {
    describe.each(ADMIN_USER_ROLES)('target: %s', (targetRole) => {
      // Another person's row, and (for a role the caller holds) the caller's own row.
      const cases = [{ label: 'someone else', targetId: 'target-1' }, ...(targetRole === callerRole ? [{ label: 'their own row', targetId: CALLER_ID }] : [])];

      it.each(cases)('the hint on $label equals what a real attempt does', async ({ targetId }) => {
        const hint = staffActionsAllowed({ id: CALLER_ID, role: callerRole }, { id: targetId, role: targetRole });
        const attempted = async (fn: () => Promise<unknown>): Promise<'ok' | 'superadmin_only' | 'own_two_factor' | 'own_password' | 'other'> => {
          try {
            await fn();
            return 'ok';
          } catch (err) {
            const code = (err as { response?: { code?: string } }).response?.code;
            if (code === 'superadmin_only') return 'superadmin_only';
            if (code === 'cannot_reset_own_two_factor') return 'own_two_factor';
            if (code === 'cannot_reset_own_password') return 'own_password';
            return 'other';
          }
        };

        // change role: to every role. Allowed exactly for the roles in `assignableRoles`, and only when the row's role may be changed.
        for (const newRole of ADMIN_USER_ROLES) {
          const { service } = setup(targetRole, targetId);
          const result = await attempted(() => service.updateAdminRole(targetId, CALLER_ID, callerRole, { role: newRole }));
          expect(result === 'ok').toBe(hint.changeRole && hint.assignableRoles.includes(newRole));
          expect(['ok', 'superadmin_only']).toContain(result);
        }
        if (!hint.changeRole) expect(hint.assignableRoles).toEqual([]);

        // deactivate and reactivate.
        for (const status of ['deactivated', 'active'] as const) {
          const { service } = setup(targetRole, targetId);
          const result = await attempted(() => service.updateAdminStatus(targetId, CALLER_ID, callerRole, { status }));
          expect(result === 'ok').toBe(hint.deactivate);
          expect(['ok', 'superadmin_only']).toContain(result);
        }

        // reset two-factor: allowed, refused as superadmin-only, or refused as the caller's own.
        const { service } = setup(targetRole, targetId);
        const reset = await attempted(() => service.resetTwoFactor(targetId, CALLER_ID, callerRole));
        expect(reset === 'ok').toBe(hint.resetTwoFactor);
        expect(['ok', 'superadmin_only', 'own_two_factor']).toContain(reset);

        // send a password-reset link (TRN-4O1): allowed, refused as superadmin-only, or refused as the caller's own.
        const { service: resetService } = setup(targetRole, targetId);
        const link = await attempted(() => resetService.sendPasswordResetLink(targetId, CALLER_ID, callerRole));
        expect(link === 'ok').toBe(hint.sendPasswordReset);
        expect(['ok', 'superadmin_only', 'own_password']).toContain(link);
      });
    });
  });

  it('an admin sees an admin or superadmin row with every action off, and an editor row with every action on', () => {
    const admin = { id: CALLER_ID, role: 'admin' };
    for (const role of MANAGED) {
      expect(staffActionsAllowed(admin, { id: 'x', role })).toEqual({ changeRole: false, assignableRoles: [], deactivate: false, resetTwoFactor: false, sendPasswordReset: false });
    }
    expect(staffActionsAllowed(admin, { id: 'x', role: 'editor' })).toEqual({
      changeRole: true,
      assignableRoles: ['editor', 'moderator', 'tournament_coordinator'],
      deactivate: true,
      resetTwoFactor: true,
      sendPasswordReset: true,
    });
  });

  it('a superadmin may do everything except reset their own two-factor', () => {
    const own = staffActionsAllowed({ id: CALLER_ID, role: 'superadmin' }, { id: CALLER_ID, role: 'superadmin' });
    expect(own).toEqual({ changeRole: true, assignableRoles: [...ADMIN_USER_ROLES], deactivate: true, resetTwoFactor: false, sendPasswordReset: false });
  });

  it('listStaff returns admin and superadmin rows to an admin, each with its hint, on the existing endpoint shape', async () => {
    const { prisma, service } = setup('editor');
    (prisma.adminUser.findMany as jest.Mock).mockResolvedValue([
      row({ id: 's1', role: 'superadmin' }),
      row({ id: CALLER_ID, role: 'admin' }),
      row({ id: 'e1', role: 'editor' }),
    ]);
    const page = await service.listStaff({ limit: 10 }, { id: CALLER_ID, role: 'admin' });
    expect(page.items.map((i) => [i.id, i.actionsAllowed.changeRole, i.actionsAllowed.deactivate, i.actionsAllowed.resetTwoFactor, i.actionsAllowed.sendPasswordReset])).toEqual([
      ['s1', false, false, false, false],
      [CALLER_ID, false, false, false, false],
      ['e1', true, true, true, true],
    ]);
    for (const item of page.items) expect(item).not.toHaveProperty('totpEnabledAt');
  });
});
