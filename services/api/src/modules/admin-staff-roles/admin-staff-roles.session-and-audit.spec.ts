import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminStaffRolesService, SESSIONS_NOT_ENDED_WARNING } from './admin-staff-roles.service';

// The write paths of the staff service, against a small in-memory stand-in for the AdminUser table that behaves like a
// transaction: writes made inside `$transaction` are kept only when the callback finishes, and thrown away when it throws.
// That lets these tests check what the database ends up holding (including the audit table), not only which calls were made.

type Row = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  accountStatus: string;
  createdAt: Date;
  childSafetyVetted: boolean;
  vettedAt: Date | null;
  vettedByAdminId: string | null;
  totpEnabledAt: Date | null;
};
type AuditRow = { adminId: string; action: string; targetType: string; targetId: string; notes?: string };

const mk = (id: string, role: string, extra: Partial<Row> = {}): Row => ({
  id,
  email: `${id}@example.com`,
  fullName: id,
  role,
  accountStatus: 'active',
  createdAt: new Date('2026-09-01T10:00:00.000Z'),
  childSafetyVetted: false,
  vettedAt: null,
  vettedByAdminId: null,
  totpEnabledAt: null,
  ...extra,
});

function build(initial: Row[], opts: { revokeFails?: boolean } = {}) {
  let table = new Map(initial.map((r) => [r.id, { ...r }]));
  let audit: AuditRow[] = [];
  const lockCalls: string[] = [];

  const clientFor = (t: Map<string, Row>, a: AuditRow[]) => ({
    adminUser: {
      // a copy, like a real read: later writes in the same transaction must not change what was already read
      findUnique: jest.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        const found = [...t.values()].find((r) => (where.id ? r.id === where.id : r.email === where.email));
        return found ? { ...found } : null;
      }),
      count: jest.fn(async ({ where }: { where: { role: string; accountStatus: string; id: { not: string } } }) => {
        lockCalls.push('count');
        return [...t.values()].filter(
          (r) => r.role === where.role && r.accountStatus === where.accountStatus && r.id !== where.id.not,
        ).length;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string; role?: string }; data: Partial<Row> }) => {
        const row = t.get(where.id);
        if (!row || (where.role && row.role !== where.role)) {
          const { Prisma } = jest.requireActual('@prisma/client');
          throw new Prisma.PrismaClientKnownRequestError('gone', { code: 'P2025', clientVersion: 'x' });
        }
        Object.assign(row, data);
        return { ...row };
      }),
      create: jest.fn(async ({ data }: { data: Partial<Row> & { email: string } }) => {
        const row = mk(`new-${t.size}`, data.role ?? 'editor', { email: data.email, fullName: data.fullName ?? '' });
        t.set(row.id, row);
        return { ...row };
      }),
    },
    adminBackupCode: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    $queryRaw: jest.fn(async (_s: unknown, callerId: string) => {
      lockCalls.push('lock');
      return [...t.values()]
        .filter((r) => r.id === callerId || (r.role === 'superadmin' && r.accountStatus === 'active'))
        .map((r) => ({ id: r.id, role: r.role, accountStatus: r.accountStatus }));
    }),
    // what the audit service does with the client it is handed
    __audit: a,
  });

  const prisma = {
    ...clientFor(table, audit),
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const stagedTable = new Map([...table].map(([k, v]) => [k, { ...v }]));
      const stagedAudit: AuditRow[] = [];
      const tx = clientFor(stagedTable, stagedAudit);
      const result = await fn(tx);
      table = stagedTable; // committed
      audit = [...audit, ...stagedAudit];
      return result;
    }),
  } as unknown as PrismaService;

  // A record() that writes to the audit list of whichever client it is handed (the transaction's, or the plain one).
  const record = jest.fn(async (adminId: string, action: string, targetType: string, targetId: string, notes?: string, tx?: { __audit: AuditRow[] }) => {
    (tx ? tx.__audit : audit).push({ adminId, action, targetType, targetId, notes });
  });
  const revoke = jest.fn(async () => {
    if (opts.revokeFails) throw new Error('redis down');
  });
  const service = new AdminStaffRolesService(
    prisma,
    { record } as never,
    { hash: jest.fn().mockResolvedValue('hashed') } as never,
    { revokeAllSessionsForAdmin: revoke } as never,
    { resetAdmin: jest.fn() } as never,
    undefined,
    undefined,
    { sendLink: jest.fn().mockResolvedValue(undefined) } as never,
  );
  return { service, record, revoke, lockCalls, rows: () => table, audit: () => audit };
}

const SA1 = mk('sa-1', 'superadmin');
const SA2 = mk('sa-2', 'superadmin');

describe('AdminStaffRolesService: sessions, caller re-read, lock and audit', () => {
  describe('role change', () => {
    it('ends every session of the target after the role write, and says so', async () => {
      const { service, revoke, rows } = build([SA1, mk('ed-1', 'editor')]);
      const res = await service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' });
      expect(rows().get('ed-1')!.role).toBe('moderator');
      expect(revoke).toHaveBeenCalledWith('ed-1');
      expect(res.sessionsEnded).toBe(true);
      expect(res.warning).toBeUndefined();
    });

    it('a role that does not change ends nothing and clears nothing', async () => {
      const { service, revoke, rows } = build([SA1, mk('ed-1', 'editor', { childSafetyVetted: true, vettedAt: new Date(), vettedByAdminId: 'sa-1' })]);
      const res = await service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'editor' });
      expect(revoke).not.toHaveBeenCalled();
      expect(res.sessionsEnded).toBeUndefined();
      expect(rows().get('ed-1')!.childSafetyVetted).toBe(true);
    });

    it('clears child-safety vetting in the same write when the role changes', async () => {
      const { service, rows, audit } = build([SA1, mk('mod-1', 'moderator', { childSafetyVetted: true, vettedAt: new Date(), vettedByAdminId: 'sa-1' })]);
      await service.updateAdminRole('mod-1', 'sa-1', 'superadmin', { role: 'editor' });
      const row = rows().get('mod-1')!;
      expect(row.childSafetyVetted).toBe(false);
      expect(row.vettedAt).toBeNull();
      expect(row.vettedByAdminId).toBeNull();
      expect(audit()[0].notes).toBe('role=editor;vetting_cleared');
    });

    it('when the sessions cannot be ended the role change stays committed and the answer says so', async () => {
      const { service, rows } = build([SA1, mk('ed-1', 'editor')], { revokeFails: true });
      const res = await service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' });
      expect(rows().get('ed-1')!.role).toBe('moderator');
      expect(res.sessionsEnded).toBe(false);
      expect(res.warning).toBe(SESSIONS_NOT_ENDED_WARNING);
    });
  });

  describe('deactivation and reactivation', () => {
    it('deactivation: status, vetting clearing and the audit row land together, then sessions end', async () => {
      const { service, revoke, rows, audit } = build([SA1, mk('mod-1', 'moderator', { childSafetyVetted: true, vettedAt: new Date(), vettedByAdminId: 'sa-1' })]);
      const res = await service.updateAdminStatus('mod-1', 'sa-1', 'superadmin', { status: 'deactivated' });
      const row = rows().get('mod-1')!;
      expect(row.accountStatus).toBe('deactivated');
      expect(row.childSafetyVetted).toBe(false);
      expect(row.vettedAt).toBeNull();
      expect(row.vettedByAdminId).toBeNull();
      expect(audit()).toEqual([
        { adminId: 'sa-1', action: 'admin_user.status_updated', targetType: 'admin_user', targetId: 'mod-1', notes: 'status=deactivated;vetting_cleared' },
      ]);
      expect(revoke).toHaveBeenCalledWith('mod-1');
      expect(res.sessionsEnded).toBe(true);
    });

    it('when the sessions cannot be ended the status change stays committed and the answer says so (no silent pass)', async () => {
      const { service, rows, audit } = build([SA1, mk('mod-1', 'moderator')], { revokeFails: true });
      const res = await service.updateAdminStatus('mod-1', 'sa-1', 'superadmin', { status: 'deactivated' });
      expect(rows().get('mod-1')!.accountStatus).toBe('deactivated');
      expect(audit()).toHaveLength(1);
      expect(res.sessionsEnded).toBe(false);
      expect(res.warning).toBe(SESSIONS_NOT_ENDED_WARNING);
    });

    it('reactivation ends nothing and does not restore vetting', async () => {
      const { service, revoke, rows } = build([SA1, mk('mod-1', 'moderator', { accountStatus: 'deactivated' })]);
      const res = await service.updateAdminStatus('mod-1', 'sa-1', 'superadmin', { status: 'active' });
      expect(rows().get('mod-1')!.accountStatus).toBe('active');
      expect(rows().get('mod-1')!.childSafetyVetted).toBe(false);
      expect(revoke).not.toHaveBeenCalled();
      expect(res.sessionsEnded).toBeUndefined();
    });
  });

  describe('the caller is read from the database inside the transaction', () => {
    const stale = [
      ['demoted to moderator', mk('sa-1', 'moderator'), 403],
      ['deactivated', mk('sa-1', 'superadmin', { accountStatus: 'deactivated' }), 401],
    ] as const;

    it.each(stale)('a caller who has been %s since the token was issued changes nothing', async (_l, caller, status) => {
      const { service, revoke, audit, rows } = build([caller, SA2, mk('ed-1', 'editor')]);
      const calls = [
        () => service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' }),
        () => service.updateAdminStatus('ed-1', 'sa-1', 'superadmin', { status: 'deactivated' }),
        () => service.createStaff('sa-1', 'superadmin', { email: 'x@example.com', fullName: 'X', role: 'editor' }),
        () => service.removeStaff('ed-1', 'sa-1', 'superadmin'),
      ];
      for (const call of calls) {
        await expect(call()).rejects.toMatchObject({ status });
      }
      expect(rows().get('ed-1')!.role).toBe('editor');
      expect(rows().get('ed-1')!.accountStatus).toBe('active');
      expect(audit()).toHaveLength(0);
      expect(revoke).not.toHaveBeenCalled();
    });

    it('a caller whose row is gone is refused with the invalid-token 401', async () => {
      const { service } = build([SA2, mk('ed-1', 'editor')]);
      await expect(service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' })).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('a caller promoted since the token was issued is judged on the role they have now', async () => {
      // The request says "moderator" nothing; the database says superadmin: the write goes through.
      const { service, rows } = build([SA1, mk('ed-1', 'editor')]);
      await service.updateAdminRole('ed-1', 'sa-1', 'moderator', { role: 'moderator' });
      expect(rows().get('ed-1')!.role).toBe('moderator');
    });

    it('the role the REQUEST claims is never trusted: a demoted caller who still sends "superadmin" is refused', async () => {
      const { service } = build([mk('sa-1', 'editor'), SA2, mk('ed-1', 'editor')]);
      await expect(service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' })).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('last active superadmin', () => {
    it('takes the lock before it counts, for a role change, a deactivation and a removal', async () => {
      for (const act of [
        (s: AdminStaffRolesService) => s.updateAdminRole('sa-2', 'sa-1', 'superadmin', { role: 'editor' }),
        (s: AdminStaffRolesService) => s.updateAdminStatus('sa-2', 'sa-1', 'superadmin', { status: 'deactivated' }),
        (s: AdminStaffRolesService) => s.removeStaff('sa-2', 'sa-1', 'superadmin'),
      ]) {
        const { service, lockCalls } = build([SA1, SA2]);
        await act(service);
        expect(lockCalls.indexOf('lock')).toBeGreaterThanOrEqual(0);
        expect(lockCalls.indexOf('lock')).toBeLessThan(lockCalls.indexOf('count'));
      }
    });

    it('two changes that would each leave one superadmin: the second finds one left and is refused', async () => {
      const { service, rows } = build([SA1, SA2]);
      await service.updateAdminRole('sa-2', 'sa-1', 'superadmin', { role: 'editor' });
      await expect(service.updateAdminStatus('sa-1', 'sa-2', 'superadmin', { status: 'deactivated' })).rejects.toBeInstanceOf(
        ForbiddenException, // sa-2 is no longer a superadmin: the caller re-read refuses first
      );
      // And the remaining one cannot demote themselves either.
      await expect(service.updateAdminRole('sa-1', 'sa-1', 'superadmin', { role: 'editor' })).rejects.toBeInstanceOf(ConflictException);
      expect(rows().get('sa-1')!.role).toBe('superadmin');
    });
  });

  describe('the audit row is part of the write', () => {
    it('one audit row per successful write, written through the transaction client', async () => {
      const { service, record } = build([SA1, mk('ed-1', 'editor')]);
      await service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' });
      expect(record).toHaveBeenCalledTimes(1);
      expect(record.mock.calls[0][5]).toBeDefined(); // the transaction client was handed over
    });

    it('fails when a write succeeds but its audit row is missing (every staff action)', async () => {
      const cases: Array<[string, (s: AdminStaffRolesService) => Promise<unknown>, string]> = [
        ['create', (s) => s.createStaff('sa-1', 'superadmin', { email: 'n@example.com', fullName: 'N', role: 'editor' }), 'admin_user.created'],
        ['role', (s) => s.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' }), 'admin_user.role_changed'],
        ['status', (s) => s.updateAdminStatus('ed-1', 'sa-1', 'superadmin', { status: 'deactivated' }), 'admin_user.status_updated'],
        ['remove', (s) => s.removeStaff('ed-1', 'sa-1', 'superadmin'), 'admin_user.staff_removed'],
        ['reset link', (s) => s.sendPasswordResetLink('ed-1', 'sa-1', 'superadmin'), 'admin.staff_password_reset_requested'],
      ];
      for (const [label, act, action] of cases) {
        const { service, audit } = build([SA1, mk('ed-1', 'editor')]);
        await act(service).catch(() => undefined); // the reset link needs the email service; its audit row is written first
        const rows = audit().filter((a) => a.action === action);
        expect({ label, count: rows.length }).toEqual({ label, count: 1 });
        expect(rows[0].adminId).toBe('sa-1');
      }
    });

    it('a failing audit write undoes the change: nothing is left half done', async () => {
      const { service, record, rows } = build([SA1, mk('ed-1', 'editor')]);
      record.mockRejectedValueOnce(new Error('audit table unavailable'));
      await expect(service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'moderator' })).rejects.toThrow('audit table unavailable');
      expect(rows().get('ed-1')!.role).toBe('editor');
    });

    it('a refused request writes no audit row', async () => {
      const { service, audit } = build([SA1, mk('ed-1', 'editor')]);
      await expect(service.updateAdminRole('ed-1', 'sa-1', 'superadmin', { role: 'superadmin' })).resolves.toBeDefined();
      audit().length = 0;
      await expect(service.updateAdminRole('missing', 'sa-1', 'superadmin', { role: 'editor' })).rejects.toThrow();
      expect(audit()).toHaveLength(0);
    });
  });
});
