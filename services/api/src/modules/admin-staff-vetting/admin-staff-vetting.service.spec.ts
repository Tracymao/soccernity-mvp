import { ConflictException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminStaffVettingService, FIRST_GRANT_AUDIT_NOTE } from './admin-staff-vetting.service';

// Unit tests over a small in-memory AdminUser table that behaves like a transaction: writes made inside `$transaction` are kept
// only when the callback finishes and are thrown away when it throws. The audit service stand-in writes to whichever client it
// is handed, so a test can tell an audit row written INSIDE the transaction from one written on its own.

type Row = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  accountStatus: string;
  childSafetyVetted: boolean;
  vettedAt: Date | null;
  vettedByAdminId: string | null;
};
type AuditRow = { adminId: string; action: string; targetType: string; targetId: string; notes?: string };

const mk = (id: string, role: string, extra: Partial<Row> = {}): Row => ({
  id,
  email: `${id}@example.com`,
  fullName: id,
  role,
  accountStatus: 'active',
  childSafetyVetted: false,
  vettedAt: null,
  vettedByAdminId: null,
  ...extra,
});
const vetted = (id: string, role = 'superadmin', by = 'someone'): Row => mk(id, role, { childSafetyVetted: true, vettedAt: new Date('2026-10-01T00:00:00.000Z'), vettedByAdminId: by });

function build(initial: Row[]) {
  let table = new Map(initial.map((r) => [r.id, { ...r }]));
  let audit: AuditRow[] = [];
  const lockCalls: string[] = [];

  const clientFor = (t: Map<string, Row>, a: AuditRow[]) => ({
    adminUser: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const found = t.get(where.id);
        return found ? { ...found } : null;
      }),
      count: jest.fn(async ({ where }: { where: { role: string; accountStatus: string; childSafetyVetted: boolean } }) => {
        lockCalls.push('count');
        return [...t.values()].filter(
          (r) => r.role === where.role && r.accountStatus === where.accountStatus && r.childSafetyVetted === where.childSafetyVetted,
        ).length;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const row = t.get(where.id)!;
        Object.assign(row, data);
        return { ...row };
      }),
    },
    $queryRaw: jest.fn(async (_s: unknown, callerId: string) => {
      lockCalls.push('lock');
      return [...t.values()]
        .filter((r) => r.id === callerId || (r.role === 'superadmin' && r.accountStatus === 'active'))
        .map((r) => ({ id: r.id, role: r.role, accountStatus: r.accountStatus }));
    }),
    __audit: a,
  });

  const prisma = {
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const stagedTable = new Map([...table].map(([k, v]) => [k, { ...v }]));
      const stagedAudit: AuditRow[] = [];
      const result = await fn(clientFor(stagedTable, stagedAudit));
      table = stagedTable;
      audit = [...audit, ...stagedAudit];
      return result;
    }),
  } as unknown as PrismaService;

  const record = jest.fn(async (adminId: string, action: string, targetType: string, targetId: string, notes?: string, tx?: { __audit: AuditRow[] }) => {
    (tx ? tx.__audit : audit).push({ adminId, action, targetType, targetId, notes });
  });
  const service = new AdminStaffVettingService(prisma, { record } as never);
  return { service, record, lockCalls, rows: () => table, audit: () => audit };
}

const ON = { childSafetyVetted: true };
const OFF = { childSafetyVetted: false };

describe('AdminStaffVettingService.setChildSafetyVetting', () => {
  describe('the caller is read from the database inside the transaction', () => {
    it('a caller who is no longer an active superadmin is refused and nothing changes', async () => {
      for (const [caller, status] of [
        [mk('sa-1', 'moderator'), 403],
        [mk('sa-1', 'admin'), 403], // the admin role does not pass: this route stays with the superadmin alone
        [mk('sa-1', 'superadmin', { accountStatus: 'deactivated' }), 401],
      ] as const) {
        const { service, rows, audit } = build([caller, vetted('sa-2'), mk('mod-1', 'moderator')]);
        await expect(service.setChildSafetyVetting('mod-1', 'sa-1', ON)).rejects.toMatchObject({ status });
        expect(rows().get('mod-1')!.childSafetyVetted).toBe(false);
        expect(audit()).toHaveLength(0);
      }
    });

    it('a caller whose row is gone gets the invalid-token 401', async () => {
      const { service } = build([vetted('sa-2'), mk('mod-1', 'moderator')]);
      await expect(service.setChildSafetyVetting('mod-1', 'sa-1', ON)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('takes the superadmin row lock before it counts vetted superadmins', async () => {
      const { service, lockCalls } = build([mk('sa-1', 'superadmin')]);
      await service.setChildSafetyVetting('sa-1', 'sa-1', ON);
      expect(lockCalls.indexOf('lock')).toBe(0);
      expect(lockCalls.indexOf('lock')).toBeLessThan(lockCalls.indexOf('count'));
    });
  });

  describe('the target', () => {
    it('404s for a missing or removed account and writes nothing', async () => {
      const { service, audit } = build([mk('sa-1', 'superadmin'), mk('gone-1', 'editor', { accountStatus: 'removed' })]);
      await expect(service.setChildSafetyVetting('missing', 'sa-1', ON)).rejects.toThrow(NotFoundException);
      await expect(service.setChildSafetyVetting('gone-1', 'sa-1', ON)).rejects.toThrow(NotFoundException);
      expect(audit()).toHaveLength(0);
    });

    it('refuses to grant vetting to a deactivated account (409); withdrawing it from one is allowed', async () => {
      const { service, rows } = build([mk('sa-1', 'superadmin'), mk('mod-1', 'moderator', { accountStatus: 'deactivated' })]);
      await expect(service.setChildSafetyVetting('mod-1', 'sa-1', ON)).rejects.toBeInstanceOf(ConflictException);
      await expect(service.setChildSafetyVetting('mod-1', 'sa-1', OFF)).resolves.toMatchObject({ childSafetyVetted: false });
      expect(rows().get('mod-1')!.childSafetyVetted).toBe(false);
    });
  });

  describe('granting', () => {
    it('writes vetted, a date and the CALLING superadmin as who vetted (not the target), with one audit row', async () => {
      const { service, audit } = build([mk('sa-1', 'superadmin'), mk('mod-1', 'moderator')]);
      const result = await service.setChildSafetyVetting('mod-1', 'sa-1', ON);
      expect(result).toMatchObject({ id: 'mod-1', childSafetyVetted: true, vettedByAdminId: 'sa-1' });
      expect(result.vettedAt).toBeInstanceOf(Date);
      expect(audit()).toEqual([
        { adminId: 'sa-1', action: 'admin_user.child_safety_vetting_updated', targetType: 'admin_user', targetId: 'mod-1', notes: 'childSafetyVetted=true' },
      ]);
    });

    it('a superadmin cannot grant vetting to themselves while another active superadmin is vetted', async () => {
      const { service, rows, audit } = build([mk('sa-1', 'superadmin'), vetted('sa-2')]);
      await expect(service.setChildSafetyVetting('sa-1', 'sa-1', ON)).rejects.toMatchObject({
        status: 403,
        response: { code: 'cannot_vet_self' },
      });
      expect(rows().get('sa-1')!.childSafetyVetted).toBe(false);
      expect(audit()).toHaveLength(0);
    });

    it('only an ACTIVE vetted SUPERADMIN closes the first grant (a deactivated or non-superadmin vetted account does not)', async () => {
      const { service } = build([mk('sa-1', 'superadmin'), vetted('sa-2', 'superadmin'), { ...vetted('sa-3'), accountStatus: 'deactivated' }]);
      // sa-2 is active and vetted, so the first-grant exception is closed.
      await expect(service.setChildSafetyVetting('sa-1', 'sa-1', ON)).rejects.toMatchObject({ response: { code: 'cannot_vet_self' } });
      const { service: s2 } = build([mk('sa-1', 'superadmin'), { ...vetted('sa-3'), accountStatus: 'deactivated' }, vetted('mod-1', 'moderator')]);
      // A vetted non-superadmin does not close it either: only an active VETTED SUPERADMIN does.
      await expect(s2.setChildSafetyVetting('sa-1', 'sa-1', ON)).resolves.toMatchObject({ childSafetyVetted: true });
    });

    it('first grant: with no active vetted superadmin at all, a superadmin may vet themselves once, recorded as first_grant', async () => {
      const { service, rows, audit } = build([mk('sa-1', 'superadmin'), mk('sa-2', 'superadmin')]);
      const result = await service.setChildSafetyVetting('sa-1', 'sa-1', ON);
      expect(result).toMatchObject({ childSafetyVetted: true, vettedByAdminId: 'sa-1' });
      expect(rows().get('sa-1')!.childSafetyVetted).toBe(true);
      expect(audit()).toHaveLength(1);
      expect(audit()[0].notes).toBe(FIRST_GRANT_AUDIT_NOTE);
      expect(FIRST_GRANT_AUDIT_NOTE).toBe('first_grant');
      // Once there is a vetted superadmin the exception is closed: the other superadmin cannot do the same.
      await expect(service.setChildSafetyVetting('sa-2', 'sa-2', ON)).rejects.toMatchObject({ response: { code: 'cannot_vet_self' } });
    });

    it('another superadmin can grant vetting to a superadmin without the first-grant note', async () => {
      const { service, audit } = build([mk('sa-1', 'superadmin'), mk('sa-2', 'superadmin')]);
      await service.setChildSafetyVetting('sa-2', 'sa-1', ON);
      expect(audit()[0].notes).toBe('childSafetyVetted=true');
    });
  });

  describe('withdrawing', () => {
    it('clears vettedAt and vettedByAdminId along with the flag, and records childSafetyVetted=false', async () => {
      const { service, rows, audit } = build([mk('sa-1', 'superadmin'), vetted('mod-1', 'moderator', 'sa-1')]);
      const result = await service.setChildSafetyVetting('mod-1', 'sa-1', OFF);
      expect(result).toMatchObject({ childSafetyVetted: false, vettedAt: null, vettedByAdminId: null });
      expect(rows().get('mod-1')!.vettedAt).toBeNull();
      expect(audit()[0].notes).toBe('childSafetyVetted=false');
    });

    it('a superadmin may withdraw their own vetting', async () => {
      const { service, rows } = build([vetted('sa-1'), vetted('sa-2')]);
      await service.setChildSafetyVetting('sa-1', 'sa-1', OFF);
      expect(rows().get('sa-1')!.childSafetyVetted).toBe(false);
    });
  });

  describe('the audit row is part of the write', () => {
    it('is written through the transaction client, in the same transaction as the update', async () => {
      const { service, record } = build([mk('sa-1', 'superadmin'), mk('mod-1', 'moderator')]);
      await service.setChildSafetyVetting('mod-1', 'sa-1', ON);
      expect(record).toHaveBeenCalledTimes(1);
      expect(record.mock.calls[0][5]).toBeDefined();
    });

    it('a failing audit write undoes the vetting change', async () => {
      const { service, record, rows } = build([mk('sa-1', 'superadmin'), mk('mod-1', 'moderator')]);
      record.mockRejectedValueOnce(new Error('audit unavailable'));
      await expect(service.setChildSafetyVetting('mod-1', 'sa-1', ON)).rejects.toThrow('audit unavailable');
      expect(rows().get('mod-1')!.childSafetyVetted).toBe(false);
    });

    it('fails when a write succeeds but its audit row is missing', async () => {
      const { service, audit } = build([mk('sa-1', 'superadmin'), mk('mod-1', 'moderator')]);
      await service.setChildSafetyVetting('mod-1', 'sa-1', ON);
      expect(audit().filter((a) => a.action === 'admin_user.child_safety_vetting_updated' && a.targetId === 'mod-1')).toHaveLength(1);
    });

    it('a refused request writes no audit row', async () => {
      const { service, audit } = build([mk('sa-1', 'superadmin'), vetted('sa-2')]);
      await expect(service.setChildSafetyVetting('sa-1', 'sa-1', ON)).rejects.toBeInstanceOf(ForbiddenException);
      expect(audit()).toHaveLength(0);
    });
  });
});
