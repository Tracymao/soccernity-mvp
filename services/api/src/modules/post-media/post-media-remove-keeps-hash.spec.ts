import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { writeFile } from 'fs/promises';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { MediaProcessor } from './media-processor';
import { NOT_A_HASH_RECORD } from './post-media-cleanup.util';
import { loadAttachableMedia } from './post-media-attach.util';
import { PostMediaObjectsService } from './post-media-objects.service';
import { PostMediaConfig } from './post-media.config';
import { PostMediaService } from './post-media.service';

// sprint-6/remove-keeps-hash (Decision Log #916). Remove no longer loses the content hash:
//   held (pending)  -> hidden from the person; file, row and review item stay until a decision
//   rejected        -> stored objects deleted, row kept as a hash record until the unattached purge
//   approved        -> deleted as before
// The repeat check (same uploader only) still matches both kept kinds. Nothing here runs a database: a small in-memory
// PostMedia table applies the real `where` the code sends, so a wrong filter shows up as a wrong answer.

const DAY = 24 * 3600 * 1000;
const NOW = new Date('2026-12-12T10:00:00Z');
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const HASH = createHash('sha256').update(PNG).digest('hex');

type Row = Record<string, unknown> & { id: string; uploaderId: string; status: string; uploadState: string };

function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    if (key === 'AND') return (cond as Record<string, unknown>[]).every((w) => matches(row, w));
    if (key === 'NOT') return !matches(row, cond as Record<string, unknown>);
    const v = (row[key] ?? null) as unknown;
    if (cond === null) return v === null;
    if (typeof cond !== 'object' || cond instanceof Date) return v === cond;
    return Object.entries(cond as Record<string, unknown>).every(([op, arg]) => {
      switch (op) {
        case 'not':
          return arg === null ? v !== null : v !== arg;
        case 'lt':
          return v !== null && (v as Date) < (arg as Date);
        case 'gte':
          return v !== null && (v as Date) >= (arg as Date);
        case 'in':
          return (arg as unknown[]).includes(v);
        case 'notIn':
          return !(arg as unknown[]).includes(v);
        default:
          throw new Error(`matcher: unsupported operator ${op}`);
      }
    });
  });
}

function build(initial: Row[], opts: { setAside?: string[]; entry?: 'contest' | 'competition' } = {}) {
  const rows: Row[] = initial.map((r) => ({ ...r }));
  const reviewQueue: string[] = [];
  const deferrals: { objectKey: string; mediaId: string }[] = [];
  const prisma: Record<string, unknown> = {
    contestEntry: { findUnique: jest.fn().mockResolvedValue(opts.entry === 'contest' ? { id: 'e' } : null) },
    competitionEntry: { findUnique: jest.fn().mockResolvedValue(opts.entry === 'competition' ? { id: 'e' } : null) },
    // the evidence rule's own lookups (hold, open report, suspected-illegal set-aside, deferral records)
    accountHold: { findMany: jest.fn().mockResolvedValue([]) },
    report: { findMany: jest.fn().mockResolvedValue([]) },
    suspectedIllegalMedia: {
      findMany: jest.fn(async ({ where }: { where: { mediaId: { in: string[] } } }) =>
        (opts.setAside ?? []).filter((id) => where.mediaId.in.includes(id)).map((mediaId) => ({ mediaId })),
      ),
    },
    postMediaDeferredDeletion: {
      createMany: jest.fn(async ({ data }: { data: { objectKey: string; mediaId: string }[] }) => {
        deferrals.push(...data);
        return { count: data.length };
      }),
    },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    postMedia: {
      findFirst: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => matches(r, where))),
      findUniqueOrThrow: jest.fn(async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id)),
      count: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => matches(r, where)).length),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const r = rows.find((x) => x.id === where.id);
        if (r) Object.assign(r, data);
        return r;
      }),
      updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        // The claim in confirmUpload carries an OR on uploadState; it is matched by id alone, as in the sibling spec.
        const hit = rows.filter((r) => matches(r, 'OR' in where && !('uploaderId' in where) ? { id: where.id } : where));
        hit.forEach((r) => {
          Object.assign(r, data);
          if (data.checkState === 'queued') reviewQueue.push(r.id);
        });
        return { count: hit.length };
      }),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const i = rows.findIndex((r) => r.id === where.id);
        if (i >= 0) rows.splice(i, 1);
        return {};
      }),
      deleteMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const keep = rows.filter((r) => !matches(r, where));
        const count = rows.length - keep.length;
        rows.splice(0, rows.length, ...keep);
        return { count };
      }),
    },
  };
  const storage = {
    head: jest.fn(async () => ({ size: 100 })),
    downloadToFile: jest.fn(async (_key: string, dest: string) => writeFile(dest, PNG)),
    upload: jest.fn().mockResolvedValue(undefined),
    uploadFile: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    publicUrlFor: jest.fn((k: string) => `https://cdn.test/${k}`),
    createDownloadUrl: jest.fn().mockResolvedValue('https://signed.test/view'),
  };
  const processor = { sanitizeImage: jest.fn(async () => ({ buffer: PNG })) };
  const clock = { now: () => now };
  let now = NOW;
  const service = new PostMediaService(
    prisma as unknown as PrismaService,
    storage as unknown as DirectUploadStorageService,
    processor as unknown as MediaProcessor,
    new PostMediaConfig(new ConfigService({})),
    clock,
  );
  const objects = new PostMediaObjectsService(prisma as unknown as PrismaService, storage as unknown as DirectUploadStorageService, clock);
  return {
    service,
    objects,
    prisma,
    rows,
    storage,
    reviewQueue,
    deferrals,
    at: (d: Date) => {
      now = d;
    },
    row: (id: string) => rows.find((r) => r.id === id),
  };
}

const ready = (over: Partial<Row> & { id: string; status: string }): Row => ({
  uploaderId: 'u1',
  uploadState: 'ready',
  kind: 'image',
  contentHash: HASH,
  postId: null,
  confirmedAt: new Date(NOW.getTime() - DAY),
  privateKey: `private-media/u1/${over.id}.png`,
  publicKey: `public-media/u1/${over.id}.png`,
  publicUrl: `https://cdn.test/public-media/u1/${over.id}.png`,
  publishedAt: null,
  quarantineKey: null,
  ...over,
});

const fresh = (): Row => ({
  id: 'new',
  uploaderId: 'u1',
  status: 'pending',
  uploadState: 'awaiting_upload',
  quarantineKey: 'quarantine/u1/new',
  kind: 'image',
  declaredContentType: 'image/png',
  declaredSize: 100,
});

describe('Remove of a HELD file', () => {
  const held = () => ready({ id: 'h', status: 'pending', reviewEnteredAt: NOW });

  it('hides it and keeps the file, the row and the review item', async () => {
    const t = build([held()]);
    await t.service.deleteOwnUpload('u1', 'h');
    expect(t.row('h')).toMatchObject({ status: 'pending', removedByUserAt: NOW, postId: null, reviewEnteredAt: NOW });
    expect(t.row('h')?.privateKey).toBe('private-media/u1/h.png');
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(t.deferrals).toEqual([]);
  });

  it('is no longer the person\'s: read, confirm, a second Remove, attach and signed links all say not found', async () => {
    const t = build([held()]);
    await t.service.deleteOwnUpload('u1', 'h');
    await expect(t.service.getOwnUpload('u1', 'h')).rejects.toMatchObject({ status: 404 });
    await expect(t.service.confirmUpload('u1', 'h')).rejects.toMatchObject({ status: 404 });
    await expect(t.service.deleteOwnUpload('u1', 'h')).rejects.toMatchObject({ status: 404 });
    await expect(loadAttachableMedia(t.prisma as never, 'u1', ['h'])).rejects.toMatchObject({ response: { code: 'media_not_attachable' } });
  });

  it('no longer counts against the per-person upload limit', async () => {
    const max = new PostMediaConfig(new ConfigService({})).uploadRateLimit.max;
    const removed = Array.from({ length: max }, (_, i) => ready({ id: `r${i}`, status: 'pending', removedByUserAt: NOW, createdAt: NOW }));
    const t = build(removed);
    const limit = (t.service as unknown as { enforceUploadRateLimit(u: string, n: Date): Promise<void> }).enforceUploadRateLimit.bind(t.service);
    await expect(limit('u1', NOW)).resolves.toBeUndefined();
    // the same number of ordinary rows would block, so the exclusion is what lets it through
    const live = build(Array.from({ length: max }, (_, i) => ready({ id: `l${i}`, status: 'pending', createdAt: NOW })));
    const liveLimit = (live.service as unknown as { enforceUploadRateLimit(u: string, n: Date): Promise<void> }).enforceUploadRateLimit.bind(live.service);
    await expect(liveLimit('u1', NOW)).rejects.toMatchObject({ status: 429 });
  });

  it('the repeat check still matches it ("already under review"), for the same uploader only', async () => {
    const t = build([{ ...held(), removedByUserAt: NOW }, fresh()]);
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toMatchObject({
      status: 409,
      response: { code: 'duplicate_media_held', message: 'This file is already under review. Choose a different one or wait for the decision.' },
    });
    expect(t.reviewQueue).toEqual([]);
    const other = build([{ ...held(), removedByUserAt: NOW }, { ...fresh(), uploaderId: 'u2', quarantineKey: 'quarantine/u2/new' }]);
    await expect(other.service.confirmUpload('u2', 'new')).resolves.toBeDefined();
  });

  it('is never purged while it waits, however old it is', async () => {
    const t = build([{ ...held(), removedByUserAt: new Date(NOW.getTime() - 40 * DAY), confirmedAt: new Date(NOW.getTime() - 40 * DAY) }]);
    const r = await t.service.purgeUnattached(NOW);
    expect(r.purged).toBe(0);
    expect(t.row('h')).toBeDefined();
    expect(t.storage.delete).not.toHaveBeenCalled();
  });

  it('after a moderator APPROVES it, it is deleted as an unattached removed upload (objects and row)', async () => {
    const t = build([{ ...held(), removedByUserAt: NOW, status: 'approved', decisionSource: 'moderator' }]);
    await expect(t.objects.finalizeRemoved('h')).resolves.toBe('deleted');
    expect(t.rows).toEqual([]);
    expect(t.storage.delete).toHaveBeenCalledWith('private-media/u1/h.png');
  });

  it('after a moderator REJECTS it, it becomes the hash record: objects deleted, keys cleared, hash kept', async () => {
    const t = build([{ ...held(), removedByUserAt: NOW, status: 'rejected', decisionSource: 'moderator' }]);
    await expect(t.objects.finalizeRemoved('h')).resolves.toBe('kept_record');
    expect(t.storage.delete).toHaveBeenCalledWith('private-media/u1/h.png');
    expect(t.row('h')).toMatchObject({
      status: 'rejected',
      contentHash: HASH,
      uploaderId: 'u1',
      removedByUserAt: NOW,
      privateKey: null,
      publicKey: null,
      publicUrl: null,
      quarantineKey: null,
      postId: null,
    });
  });

  it('is left alone while still pending, and a file nobody removed is never touched by finalise', async () => {
    const t = build([{ ...held(), removedByUserAt: NOW }, ready({ id: 'n', status: 'rejected' })]);
    await expect(t.objects.finalizeRemoved('h')).resolves.toBe('noop');
    await expect(t.objects.finalizeRemoved('n')).resolves.toBe('noop');
    expect(t.storage.delete).not.toHaveBeenCalled();
  });

  it('a held file on a post is detached from it', async () => {
    const t = build([{ ...held(), postId: 'p1' }]);
    await t.service.deleteOwnUpload('u1', 'h');
    expect(t.prisma.$executeRaw).toHaveBeenCalled(); // its URL leaves Post.mediaUrls, as Remove always did
    expect(t.row('h')?.postId).toBeNull();
  });
});

describe('Remove of a REJECTED file', () => {
  const rejected = () => ready({ id: 'x', status: 'rejected', quarantineKey: 'quarantine/u1/x' });

  it('deletes the stored objects and keeps the row as a hash record', async () => {
    const t = build([rejected()]);
    await t.service.deleteOwnUpload('u1', 'x');
    const deleted = t.storage.delete.mock.calls.map((c) => c[0]).sort();
    expect(deleted).toEqual(['private-media/u1/x.png', 'quarantine/u1/x']);
    expect(t.row('x')).toMatchObject({
      status: 'rejected',
      contentHash: HASH,
      uploaderId: 'u1',
      removedByUserAt: NOW,
      privateKey: null,
      quarantineKey: null,
      publicKey: null,
      publicUrl: null,
      publishedAt: null,
      postId: null,
    });
  });

  it('a repeat of the same file after Remove is still refused, with the same message as before', async () => {
    const t = build([rejected(), fresh()]);
    await t.service.deleteOwnUpload('u1', 'x');
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toMatchObject({
      status: 409,
      response: { code: 'duplicate_media_rejected', message: "This file wasn't approved before. Choose a different one." },
    });
    expect(t.reviewQueue).toEqual([]);
  });

  it('the hash record is never shown, attached or counted', async () => {
    const t = build([rejected()]);
    await t.service.deleteOwnUpload('u1', 'x');
    await expect(t.service.getOwnUpload('u1', 'x')).rejects.toMatchObject({ status: 404 });
    await expect(t.service.confirmUpload('u1', 'x')).rejects.toMatchObject({ status: 404 });
    await expect(loadAttachableMedia(t.prisma as never, 'u1', ['x'])).rejects.toMatchObject({ status: 400 });
    // and it is not a moderator item either
    const visibleToModerators = t.rows.filter((r) => matches(r, NOT_A_HASH_RECORD as never));
    expect(visibleToModerators).toEqual([]);
  });

  it('is kept for the purge period counted from the Remove, then purged; the same file then goes through the normal check', async () => {
    const t = build([{ ...rejected(), confirmedAt: new Date(NOW.getTime() - 30 * DAY) }, fresh()]);
    await t.service.deleteOwnUpload('u1', 'x'); // confirmed long ago, removed now
    expect((await t.service.purgeUnattached(new Date(NOW.getTime() + 6 * DAY))).purged).toBe(0);
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toMatchObject({ response: { code: 'duplicate_media_rejected' } });
    t.at(new Date(NOW.getTime() + 8 * DAY));
    expect((await t.service.purgeUnattached(new Date(NOW.getTime() + 8 * DAY))).purged).toBe(1);
    expect(t.row('x')).toBeUndefined();
    t.rows.push(fresh());
    await expect(t.service.confirmUpload('u1', 'new')).resolves.toBeDefined();
    expect(t.reviewQueue).toEqual(['new']); // queued for the automatic check, as any new file
  });

  it('a rejected file with no hash (a row from before the hash existed) is simply deleted, as before', async () => {
    const t = build([{ ...rejected(), contentHash: null }]);
    await t.service.deleteOwnUpload('u1', 'x');
    expect(t.rows).toEqual([]);
  });

  it('a file SET ASIDE as suspected illegal imagery keeps exactly its protection: no object deleted, deferral recorded', async () => {
    const t = build([rejected()], { setAside: ['x'] });
    await t.service.deleteOwnUpload('u1', 'x');
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(t.deferrals.map((d) => d.objectKey).sort()).toEqual(['private-media/u1/x.png', 'quarantine/u1/x']);
    // the row is the hash record; the deferral record (not the row) is what keeps the retry alive
    expect(t.row('x')).toMatchObject({ status: 'rejected', removedByUserAt: NOW, privateKey: null });
  });
});

describe('Remove of an APPROVED file, and what stays unchanged', () => {
  it('an approved file not on a post is deleted fully, objects and row', async () => {
    const t = build([ready({ id: 'a', status: 'approved', publishedAt: NOW })]);
    await t.service.deleteOwnUpload('u1', 'a');
    expect(t.rows).toEqual([]);
    expect(t.storage.delete.mock.calls.map((c) => c[0]).sort()).toEqual(['private-media/u1/a.png', 'public-media/u1/a.png']);
  });

  it.each(['contest', 'competition'] as const)('a file inside a %s entry still cannot be removed, whatever its status', async (entry) => {
    for (const status of ['approved', 'pending', 'rejected']) {
      const t = build([ready({ id: 'e', status, postId: 'p1' })], { entry });
      await expect(t.service.deleteOwnUpload('u1', 'e')).rejects.toMatchObject({ status: 409 });
      expect(t.row('e')?.postId).toBe('p1');
      expect(t.row('e')?.removedByUserAt).toBeUndefined();
      expect(t.storage.delete).not.toHaveBeenCalled();
    }
  });

  it('a file still being processed cannot be removed, and another person\'s file is not found', async () => {
    const t = build([{ ...fresh(), id: 'p', uploadState: 'processing' }, ready({ id: 'o', status: 'rejected', uploaderId: 'u2' })]);
    await expect(t.service.deleteOwnUpload('u1', 'p')).rejects.toMatchObject({ status: 409 });
    await expect(t.service.deleteOwnUpload('u1', 'o')).rejects.toMatchObject({ status: 404 });
  });
});

describe('purgeUnattached with the new rows', () => {
  it('purges an ordinary unattached file by confirmedAt exactly as before, and an approved removed leftover by the Remove date', async () => {
    const t = build([
      ready({ id: 'old', status: 'approved', confirmedAt: new Date(NOW.getTime() - 8 * DAY) }),
      ready({ id: 'young', status: 'approved', confirmedAt: new Date(NOW.getTime() - 1 * DAY) }),
      ready({ id: 'leftover', status: 'approved', confirmedAt: new Date(NOW.getTime() - 30 * DAY), removedByUserAt: new Date(NOW.getTime() - 1 * DAY) }),
    ]);
    const r = await t.service.purgeUnattached(NOW);
    expect(r.purged).toBe(1);
    expect(t.rows.map((x) => x.id).sort()).toEqual(['leftover', 'young']);
  });
});
