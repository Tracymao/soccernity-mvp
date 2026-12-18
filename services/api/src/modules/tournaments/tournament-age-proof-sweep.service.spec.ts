import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService, StorageListNotPermittedError } from '../../storage/direct-upload-storage.service';
import { ORPHAN_MIN_AGE_HOURS, SWEEP_MAX_DELETES, TournamentAgeProofSweepService } from './tournament-age-proof-sweep.service';

// The daily clean-up of the private age-proof documents. Job 1 retries a delete that failed once (a row that still holds a
// key although its proof no longer waits). Job 2 lists the prefix and deletes an object nothing points at once it is older
// than 24 hours. Both go through the one delete path, so the set-aside evidence rule is asked first.

const NOW = new Date('2026-12-10T04:45:00.000Z');
const HOUR = 60 * 60 * 1000;
const old = new Date(NOW.getTime() - (ORPHAN_MIN_AGE_HOURS + 1) * HOUR);
const young = new Date(NOW.getTime() - (ORPHAN_MIN_AGE_HOURS - 1) * HOUR);
const key = (player: string, file: string) => `tournament-age-proof/${player}/${file}.jpg`;

interface Player {
  id: string;
  ageProofKey: string | null;
  ageProofStatus: string;
  removedAt: Date | null;
}
interface Listed {
  key: string;
  size: number;
  lastModified: Date | null;
}

function build(opts: { players?: Player[]; objects?: Listed[]; records?: Array<{ objectKey: string; mediaId: string }>; deferrals?: string[]; heldIds?: string[] } = {}) {
  const players = opts.players ?? [];
  const store = new Map((opts.objects ?? []).map((o) => [o.key, o]));
  const records = opts.records ?? [];
  const deferrals = opts.deferrals ?? [];
  const held = new Set(opts.heldIds ?? []);
  const prisma = {
    tournamentPlayer: {
      findMany: jest.fn(async ({ where }: any) => {
        if (where.ageProofKey?.in) return players.filter((p) => where.ageProofKey.in.includes(p.ageProofKey)).map((p) => ({ ageProofKey: p.ageProofKey }));
        return players.filter((p) => p.ageProofKey && (p.ageProofStatus !== 'submitted' || p.removedAt !== null)).map((p) => ({ ageProofKey: p.ageProofKey }));
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const p of players) {
          if (p.ageProofKey && where.ageProofKey.in.includes(p.ageProofKey)) {
            p.ageProofKey = data.ageProofKey;
            count += 1;
          }
        }
        return { count };
      }),
    },
    suspectedIllegalMedia: {
      findMany: jest.fn(async ({ where }: any) => {
        if (where.objectKey?.in) return records.filter((r) => where.objectKey.in.includes(r.objectKey)).map((r) => ({ objectKey: r.objectKey }));
        // The evidence rule: which ids are held.
        return (where.mediaId?.in ?? []).filter((id: string) => held.has(id)).map((id: string) => ({ mediaId: id, uploaderId: 'u1' }));
      }),
    },
    postMediaDeferredDeletion: {
      findMany: jest.fn(async ({ where }: any) => deferrals.filter((k) => where.objectKey.in.includes(k)).map((objectKey) => ({ objectKey }))),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const storage = {
    delete: jest.fn(async (k: string) => {
      store.delete(k);
    }),
    listObjects: jest.fn(async () => ({ objects: [...store.values()], nextToken: null as string | null })),
  };
  const service = new TournamentAgeProofSweepService(prisma as unknown as PrismaService, storage as unknown as DirectUploadStorageService, { now: () => NOW });
  return { service, prisma, storage, players, store };
}

describe('TournamentAgeProofSweepService: objects nothing points at', () => {
  it('deletes an object older than 24 hours that no registration, record or deferral names', async () => {
    const t = build({ objects: [{ key: key('gone-reg', 'a'), size: 10, lastModified: old }] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).toHaveBeenCalledWith(key('gone-reg', 'a'));
    expect(out).toMatchObject({ scanned: 1, orphansRemoved: 1, orphansFailed: 0, listOutcome: 'ok' });
  });

  it('lists only the age-proof prefix', async () => {
    const t = build();
    await t.service.sweep(NOW);
    expect(t.storage.listObjects).toHaveBeenCalledWith('tournament-age-proof/', expect.objectContaining({ maxKeys: expect.any(Number) }));
  });

  it('keeps an object younger than 24 hours: it may still be being written', async () => {
    const t = build({ objects: [{ key: key('p', 'new'), size: 10, lastModified: young }] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(out.skippedTooYoung).toBe(1);
  });

  it('keeps an object when the store does not say how old it is', async () => {
    const t = build({ objects: [{ key: key('p', 'x'), size: 10, lastModified: null }] });
    await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
  });

  it('keeps the file a live registration points at', async () => {
    const k = key('p1', 'live');
    const t = build({ objects: [{ key: k, size: 1, lastModified: old }], players: [{ id: 'p1', ageProofKey: k, ageProofStatus: 'submitted', removedAt: null }] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(out.skippedReferenced).toBe(1);
  });

  it('keeps a file a suspected-illegal record names, and one with a deferred deletion', async () => {
    const a = key('p1', 'rec');
    const b = key('p2', 'def');
    const t = build({
      objects: [
        { key: a, size: 1, lastModified: old },
        { key: b, size: 1, lastModified: old },
      ],
      records: [{ objectKey: a, mediaId: 'p1:rec' }],
      deferrals: [b],
    });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(out.skippedReferenced).toBe(2);
  });

  it('never deletes a key that does not have the shape this code writes', async () => {
    const t = build({
      objects: [
        { key: 'tournament-age-proof/only-two', size: 1, lastModified: old },
        { key: 'tournament-age-proof/a/b/c.jpg', size: 1, lastModified: old },
      ],
    });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(out.unrecognised).toBe(2);
  });

  it('a file still held by the evidence rule is not deleted: a deferral is recorded instead', async () => {
    const k = key('p9', 'held');
    const t = build({ objects: [{ key: k, size: 1, lastModified: old }], heldIds: ['p9:held'] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(out.orphansDeferred).toBe(1);
    expect(t.prisma.postMediaDeferredDeletion.createMany).toHaveBeenCalled();
  });

  it('a failed delete is counted and the object stays for the next run', async () => {
    const t = build({ objects: [{ key: key('p', 'a'), size: 1, lastModified: old }] });
    t.storage.delete.mockRejectedValueOnce(new Error('down'));
    const out = await t.service.sweep(NOW);
    expect(out).toMatchObject({ orphansRemoved: 0, orphansFailed: 1 });
    expect(t.store.size).toBe(1);
  });

  it('deletes at most the per-run cap and says so', async () => {
    const objects = Array.from({ length: SWEEP_MAX_DELETES + 5 }, (_v, i) => ({ key: key(`p${i}`, 'f'), size: 1, lastModified: old }));
    const t = build({ objects });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).toHaveBeenCalledTimes(SWEEP_MAX_DELETES);
    expect(out.capped).toBe(true);
  });

  it('follows the continuation token across pages', async () => {
    const t = build();
    t.storage.listObjects
      .mockResolvedValueOnce({ objects: [{ key: key('a', '1'), size: 1, lastModified: old }], nextToken: 'next' })
      .mockResolvedValueOnce({ objects: [{ key: key('b', '2'), size: 1, lastModified: old }], nextToken: null });
    const out = await t.service.sweep(NOW);
    expect(t.storage.listObjects).toHaveBeenCalledTimes(2);
    expect(t.storage.listObjects.mock.calls[1]).toEqual(['tournament-age-proof/', expect.objectContaining({ continuationToken: 'next' })]);
    expect(out.orphansRemoved).toBe(2);
  });

  it('reports a missing list permission and deletes nothing from the listing', async () => {
    const t = build();
    t.storage.listObjects.mockRejectedValueOnce(new StorageListNotPermittedError());
    expect((await t.service.sweep(NOW)).listOutcome).toBe('list_not_permitted');
  });

  it('reports an unavailable store and any other list failure without throwing', async () => {
    const t = build();
    t.storage.listObjects.mockRejectedValueOnce(new ServiceUnavailableException());
    expect((await t.service.sweep(NOW)).listOutcome).toBe('storage_unavailable');
    t.storage.listObjects.mockRejectedValueOnce(new Error('boom'));
    expect((await t.service.sweep(NOW)).listOutcome).toBe('failed');
  });

  it('with no object store wired it does nothing and says so', async () => {
    const prisma = {} as unknown as PrismaService;
    const service = new TournamentAgeProofSweepService(prisma, undefined, { now: () => NOW });
    expect((await service.sweep(NOW)).listOutcome).toBe('no_storage');
  });
});

describe('TournamentAgeProofSweepService: a pointer whose delete failed once', () => {
  it('deletes the file, then clears the pointer, for a decided proof that still holds a key', async () => {
    const k = key('p1', 'decided');
    const t = build({ players: [{ id: 'p1', ageProofKey: k, ageProofStatus: 'approved', removedAt: null }], objects: [{ key: k, size: 1, lastModified: young }] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).toHaveBeenCalledWith(k);
    expect(t.players[0].ageProofKey).toBeNull();
    expect(out.pointersRemoved).toBe(1);
    expect(t.storage.delete.mock.invocationCallOrder[0]).toBeLessThan(t.prisma.tournamentPlayer.updateMany.mock.invocationCallOrder[0]);
  });

  it('does the same for a removed registration, whatever its proof status', async () => {
    const k = key('p2', 'removed');
    const t = build({ players: [{ id: 'p2', ageProofKey: k, ageProofStatus: 'submitted', removedAt: old }] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).toHaveBeenCalledWith(k);
    expect(t.players[0].ageProofKey).toBeNull();
    expect(out.pointersRemoved).toBe(1);
  });

  it('leaves a waiting proof of a live registration alone', async () => {
    const k = key('p3', 'waiting');
    const t = build({ players: [{ id: 'p3', ageProofKey: k, ageProofStatus: 'submitted', removedAt: null }] });
    await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(t.players[0].ageProofKey).toBe(k);
  });

  it('a delete that fails again keeps the pointer for the next run', async () => {
    const k = key('p4', 'stuck');
    const t = build({ players: [{ id: 'p4', ageProofKey: k, ageProofStatus: 'rejected', removedAt: null }] });
    t.storage.delete.mockRejectedValueOnce(new Error('down'));
    const out = await t.service.sweep(NOW);
    expect(t.players[0].ageProofKey).toBe(k);
    expect(out.pointersFailed).toBe(1);
    const again = await t.service.sweep(NOW);
    expect(t.players[0].ageProofKey).toBeNull();
    expect(again.pointersRemoved).toBe(1);
  });

  it('a file held by a set-aside record is not deleted, and its pointer is handed over to the deferred job', async () => {
    const k = key('p5', 'held');
    const t = build({ players: [{ id: 'p5', ageProofKey: k, ageProofStatus: 'rejected', removedAt: null }], heldIds: ['p5:held'] });
    const out = await t.service.sweep(NOW);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(out.pointersDeferred).toBe(1);
    expect(t.players[0].ageProofKey).toBeNull();
  });
});

describe('TournamentAgeProofSweepService.scheduledSweep', () => {
  it('logs counts only: never a key, an id or a person', async () => {
    const t = build({ objects: [{ key: key('secret-player', 'secret-file'), size: 1, lastModified: old }] });
    const log = jest.spyOn((t.service as any).logger, 'log').mockImplementation(() => undefined);
    const err = jest.spyOn((t.service as any).logger, 'error').mockImplementation(() => undefined);
    await t.service.scheduledSweep();
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([...log.mock.calls, ...err.mock.calls])).not.toMatch(/secret|tournament-age-proof/);
  });

  it('never throws: a failure is logged without the key', async () => {
    const t = build();
    t.prisma.tournamentPlayer.findMany.mockRejectedValueOnce(new Error('db down tournament-age-proof/secret'));
    const err = jest.spyOn((t.service as any).logger, 'error').mockImplementation(() => undefined);
    await expect(t.service.scheduledSweep()).resolves.toBeUndefined();
    expect(JSON.stringify(err.mock.calls)).not.toMatch(/secret|tournament-age-proof/);
  });

  it('runs once a day at 04:45', () => {
    const meta = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', TournamentAgeProofSweepService.prototype.scheduledSweep);
    expect(meta?.cronTime).toBe('0 45 4 * * *');
  });
});
