import { PrismaService } from '../../prisma/prisma.service';
import { AdminStaffRolesService } from './admin-staff-roles.service';

// The rule "cannot remove, demote or suspend the last active superadmin" under two OVERLAPPING requests.
//
// The stand-in below is a tiny in-memory AdminUser table with real transaction behaviour for what matters here:
//  - reads and writes inside a transaction go to the one shared table, and every call yields to the other request first, so
//    two requests really do interleave;
//  - `SELECT ... FOR UPDATE` (the `$queryRaw` the service uses to lock the caller and every active superadmin) takes a lock
//    that is held until the transaction ends, and a second transaction asking for it waits;
//  - a transaction that throws has its writes undone.
// With the lock switched off (the control) the same two requests both succeed and leave no superadmin at all; that is what
// shows these tests can fail, and that the lock is what makes them pass.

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

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

function build(initial: Row[], opts: { lock: boolean }) {
  const table = new Map(initial.map((r) => [r.id, { ...r }]));
  let audit: Array<{ action: string; targetId: string }> = [];
  let tail: Promise<void> = Promise.resolve();
  const acquire = (): Promise<() => void> => {
    let release!: () => void;
    const previous = tail;
    tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    return previous.then(() => release);
  };

  const prisma = {
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const held: { release: (() => void) | null } = { release: null };
      const undo: Array<() => void> = [];
      const staged: Array<{ action: string; targetId: string }> = [];
      const tx = {
        adminUser: {
          findUnique: async ({ where }: { where: { id: string } }) => {
            await tick();
            const found = table.get(where.id);
            return found ? { ...found } : null;
          },
          count: async ({ where }: { where: { role: string; accountStatus: string; id: { not: string } } }) => {
            await tick();
            return [...table.values()].filter(
              (r) => r.role === where.role && r.accountStatus === where.accountStatus && r.id !== where.id.not,
            ).length;
          },
          update: async ({ where, data }: { where: { id: string; role?: string; accountStatus?: { not: string } }; data: Partial<Row> }) => {
            await tick();
            const row = table.get(where.id);
            if (!row || (where.role && row.role !== where.role) || (where.accountStatus && row.accountStatus === where.accountStatus.not)) {
              const { Prisma } = jest.requireActual('@prisma/client');
              throw new Prisma.PrismaClientKnownRequestError('gone', { code: 'P2025', clientVersion: 'x' });
            }
            const before = { ...row };
            undo.push(() => table.set(row.id, before));
            Object.assign(row, data);
            return { ...row };
          },
        },
        adminBackupCode: { deleteMany: async () => ({ count: 0 }) },
        // SELECT ... FOR UPDATE over the caller and every active superadmin.
        $queryRaw: async (_sql: unknown, callerId: string) => {
          if (opts.lock && !held.release) held.release = await acquire();
          await tick();
          return [...table.values()]
            .filter((r) => r.id === callerId || (r.role === 'superadmin' && r.accountStatus === 'active'))
            .map((r) => ({ id: r.id, role: r.role, accountStatus: r.accountStatus }));
        },
        __staged: staged,
      };
      try {
        const result = await fn(tx);
        audit = [...audit, ...staged];
        return result;
      } catch (err) {
        undo.reverse().forEach((u) => u());
        throw err;
      } finally {
        held.release?.();
      }
    }),
  } as unknown as PrismaService;

  const record = jest.fn(async (_adminId: string, action: string, _type: string, targetId: string, _notes?: string, tx?: { __staged: Array<{ action: string; targetId: string }> }) => {
    (tx ? tx.__staged : audit).push({ action, targetId });
  });
  const service = new AdminStaffRolesService(
    prisma,
    { record } as never,
    { hash: jest.fn().mockResolvedValue('hashed') } as never,
    { revokeAllSessionsForAdmin: jest.fn().mockResolvedValue(undefined) } as never,
    { resetAdmin: jest.fn() } as never,
    undefined,
    undefined,
    { sendLink: jest.fn().mockResolvedValue(undefined) } as never,
  );
  const activeSuperadmins = () => [...table.values()].filter((r) => r.role === 'superadmin' && r.accountStatus === 'active').map((r) => r.id);
  return { service, table, activeSuperadmins, audit: () => audit };
}

const two = () => [mk('sa-a', 'superadmin'), mk('sa-b', 'superadmin')];

async function settle(a: Promise<unknown>, b: Promise<unknown>) {
  return Promise.allSettled([a, b]);
}
const outcomes = (results: PromiseSettledResult<unknown>[]) => ({
  ok: results.filter((r) => r.status === 'fulfilled').length,
  refused: results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map((r) => (r.reason as { status?: number }).status),
});

describe('the last active superadmin cannot be removed, demoted or suspended by two overlapping requests', () => {
  describe('with the lock (as the service runs)', () => {
    it('two superadmins demoting each other at once: one succeeds, one is refused, one active superadmin is left', async () => {
      const t = build(two(), { lock: true });
      const results = await settle(
        t.service.updateAdminRole('sa-b', 'sa-a', 'superadmin', { role: 'editor' }),
        t.service.updateAdminRole('sa-a', 'sa-b', 'superadmin', { role: 'editor' }),
      );
      const { ok, refused } = outcomes(results);
      expect(ok).toBe(1);
      expect(refused).toHaveLength(1);
      expect([401, 403, 409]).toContain(refused[0]);
      expect(t.activeSuperadmins()).toHaveLength(1);
      expect(t.audit().filter((a) => a.action === 'admin_user.role_changed')).toHaveLength(1);
    });

    it('two superadmins deactivating each other at once: one succeeds, one is refused, one active superadmin is left', async () => {
      const t = build(two(), { lock: true });
      const results = await settle(
        t.service.updateAdminStatus('sa-b', 'sa-a', 'superadmin', { status: 'deactivated' }),
        t.service.updateAdminStatus('sa-a', 'sa-b', 'superadmin', { status: 'deactivated' }),
      );
      const { ok, refused } = outcomes(results);
      expect(ok).toBe(1);
      expect(refused).toHaveLength(1);
      expect(t.activeSuperadmins()).toHaveLength(1);
      expect(t.audit().filter((a) => a.action === 'admin_user.status_updated')).toHaveLength(1);
    });

    it('two superadmins removing each other at once: one succeeds, one is refused, one active superadmin is left', async () => {
      const t = build(two(), { lock: true });
      const results = await settle(t.service.removeStaff('sa-b', 'sa-a', 'superadmin'), t.service.removeStaff('sa-a', 'sa-b', 'superadmin'));
      const { ok, refused } = outcomes(results);
      expect(ok).toBe(1);
      expect(refused).toHaveLength(1);
      expect(t.activeSuperadmins()).toHaveLength(1);
      expect(t.audit().filter((a) => a.action === 'admin_user.staff_removed')).toHaveLength(1);
    });

    it('a demotion and a deactivation (different routes) overlapping: still exactly one active superadmin', async () => {
      const t = build(two(), { lock: true });
      const results = await settle(
        t.service.updateAdminRole('sa-b', 'sa-a', 'superadmin', { role: 'moderator' }),
        t.service.updateAdminStatus('sa-a', 'sa-b', 'superadmin', { status: 'deactivated' }),
      );
      expect(outcomes(results).ok).toBe(1);
      expect(t.activeSuperadmins()).toHaveLength(1);
    });

    it('a removal and a demotion overlapping: still exactly one active superadmin', async () => {
      const t = build(two(), { lock: true });
      const results = await settle(
        t.service.removeStaff('sa-b', 'sa-a', 'superadmin'),
        t.service.updateAdminRole('sa-a', 'sa-b', 'superadmin', { role: 'editor' }),
      );
      expect(outcomes(results).ok).toBe(1);
      expect(t.activeSuperadmins()).toHaveLength(1);
    });

    it('the loser changes nothing and writes no audit row (its writes are undone)', async () => {
      const t = build(two(), { lock: true });
      await settle(
        t.service.updateAdminStatus('sa-b', 'sa-a', 'superadmin', { status: 'deactivated' }),
        t.service.updateAdminStatus('sa-a', 'sa-b', 'superadmin', { status: 'deactivated' }),
      );
      const deactivated = [...t.table.values()].filter((r) => r.accountStatus === 'deactivated');
      expect(deactivated).toHaveLength(1);
      expect(t.audit()).toHaveLength(1);
    });

    it('with three superadmins two overlapping demotions can both go through, and one is always left', async () => {
      const t = build([...two(), mk('sa-c', 'superadmin')], { lock: true });
      const results = await settle(
        t.service.updateAdminRole('sa-b', 'sa-a', 'superadmin', { role: 'editor' }),
        t.service.updateAdminRole('sa-c', 'sa-a', 'superadmin', { role: 'editor' }),
      );
      expect(outcomes(results).ok).toBe(2);
      expect(t.activeSuperadmins()).toEqual(['sa-a']);
    });

    it('a request on its own that would remove the last one is refused with the 409', async () => {
      const t = build([mk('sa-a', 'superadmin'), mk('sa-b', 'superadmin', { accountStatus: 'deactivated' })], { lock: true });
      await expect(t.service.updateAdminRole('sa-a', 'sa-a', 'superadmin', { role: 'editor' })).rejects.toMatchObject({ status: 409 });
      expect(t.activeSuperadmins()).toEqual(['sa-a']);
    });
  });

  // The control: the same stand-in with the lock taken away. If the lock were not there, the same two requests would both
  // pass the check against the same snapshot and leave nobody able to sign in as a superadmin.
  describe('without the lock (control: proves the overlap is real and the tests can fail)', () => {
    it.each([
      [
        'demoting',
        (t: ReturnType<typeof build>) => [
          t.service.updateAdminRole('sa-b', 'sa-a', 'superadmin', { role: 'editor' }),
          t.service.updateAdminRole('sa-a', 'sa-b', 'superadmin', { role: 'editor' }),
        ],
      ],
      [
        'deactivating',
        (t: ReturnType<typeof build>) => [
          t.service.updateAdminStatus('sa-b', 'sa-a', 'superadmin', { status: 'deactivated' }),
          t.service.updateAdminStatus('sa-a', 'sa-b', 'superadmin', { status: 'deactivated' }),
        ],
      ],
      [
        'removing',
        (t: ReturnType<typeof build>) => [t.service.removeStaff('sa-b', 'sa-a', 'superadmin'), t.service.removeStaff('sa-a', 'sa-b', 'superadmin')],
      ],
    ])('two superadmins %s each other: both succeed and none is left', async (_name, calls) => {
      const t = build(two(), { lock: false });
      const [a, b] = calls(t);
      await settle(a, b);
      expect(t.activeSuperadmins()).toHaveLength(0);
    });
  });
});
