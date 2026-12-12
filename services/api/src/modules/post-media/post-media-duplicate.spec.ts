import { ConfigService } from '@nestjs/config';
import { writeFile } from 'fs/promises';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { MediaProcessor } from './media-processor';
import { PostMediaConfig } from './post-media.config';
import { PostMediaService } from './post-media.service';

// sprint-6/media-upload-fixes (Decision Log #914). Repeat uploads by the SAME uploader: a file matching one of their
// own media records that is held (pending) or rejected is refused at confirm with a distinct code and creates no
// review item. Another uploader with the same bytes is never matched, and nothing is matched across users.

// Only the "which stored objects may be deleted now" lookup (holds, reports) is stubbed; it is not what is tested here.
jest.mock('./post-media-cleanup.util', () => ({
  ...jest.requireActual('./post-media-cleanup.util'),
  keysToDeleteNow: jest.fn().mockResolvedValue([]),
}));

const NOW = new Date('2026-12-12T10:00:00Z');
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const OTHER_PNG = Buffer.concat([PNG, Buffer.from('different')]);

interface Row {
  id: string;
  uploaderId: string;
  status: string;
  uploadState: string;
  contentHash?: string | null;
  quarantineKey?: string | null;
  kind?: string;
  declaredContentType?: string;
  declaredSize?: number;
  [k: string]: unknown;
}

// A small in-memory PostMedia table that really applies the `where` the service sends, so a match scoped to the
// wrong user (or to the wrong status) would show up as a wrong answer rather than a passing mock.
function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    const value = row[key];
    if (cond && typeof cond === 'object' && 'not' in (cond as object)) return value !== (cond as { not: unknown }).not;
    return value === cond;
  });
}

function build(existing: Row[]) {
  const rows: Row[] = [...existing];
  const reviewQueue: string[] = [];
  const prisma: Record<string, unknown> = {
    contestEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    competitionEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    postMedia: {
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const i = rows.findIndex((r) => r.id === where.id);
        if (i >= 0) rows.splice(i, 1);
        return {};
      }),
      findFirst: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => matches(r, where))),
      findUniqueOrThrow: jest.fn(async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id)),
      updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hit = rows.filter((r) => matches(r, where.OR ? { id: where.id } : where));
        hit.forEach((r) => {
          Object.assign(r, data);
          if (data.checkState === 'queued') reviewQueue.push(r.id);
        });
        return { count: hit.length };
      }),
      update: jest.fn(async () => ({})),
      deleteMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const keep = rows.filter((r) => !matches(r, where));
        const count = rows.length - keep.length;
        rows.splice(0, rows.length, ...keep);
        return { count };
      }),
    },
  };
  let bytes: Buffer = PNG;
  const storage = {
    head: jest.fn(async () => ({ size: 100 })),
    downloadToFile: jest.fn(async (_key: string, dest: string) => writeFile(dest, bytes)),
    upload: jest.fn().mockResolvedValue(undefined),
    uploadFile: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    publicUrlFor: jest.fn((k: string) => `https://cdn.test/${k}`),
    createDownloadUrl: jest.fn().mockResolvedValue('https://signed.test/view'),
  };
  const processor = {
    sanitizeImage: jest.fn(async () => ({ buffer: bytes })),
  };
  const service = new PostMediaService(
    prisma as unknown as PrismaService,
    storage as unknown as DirectUploadStorageService,
    processor as unknown as MediaProcessor,
    new PostMediaConfig(new ConfigService({})),
    { now: () => NOW },
  );
  return {
    service,
    rows,
    reviewQueue,
    storage,
    setBytes: (b: Buffer) => {
      bytes = b;
    },
  };
}

const fresh = (uploaderId: string): Row => ({
  id: 'new',
  uploaderId,
  status: 'pending',
  uploadState: 'awaiting_upload',
  quarantineKey: `quarantine/${uploaderId}/new`,
  kind: 'image',
  declaredContentType: 'image/png',
  declaredSize: 100,
});

import { createHash } from 'crypto';
const HASH = createHash('sha256').update(PNG).digest('hex');

describe('PostMediaService.confirmUpload: repeat uploads by the same uploader', () => {
  it('stores the server-computed SHA-256 of the processed bytes on a first upload', async () => {
    const { service, rows } = build([fresh('u1')]);
    await service.confirmUpload('u1', 'new');
    expect(rows.find((r) => r.id === 'new')?.contentHash).toBe(HASH);
  });

  it('refuses a file matching one of the uploader\'s own HELD files, with its own code, and queues nothing', async () => {
    const held: Row = { id: 'old', uploaderId: 'u1', status: 'pending', uploadState: 'ready', contentHash: HASH };
    const { service, rows, reviewQueue, storage } = build([held, fresh('u1')]);
    await expect(service.confirmUpload('u1', 'new')).rejects.toMatchObject({
      status: 409,
      response: {
        code: 'duplicate_media_held',
        message: 'This file is already under review. Choose a different one or wait for the decision.',
      },
    });
    expect(reviewQueue).toEqual([]);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(rows.map((r) => r.id)).toEqual(['old']); // the new row is discarded, the held one is untouched
  });

  it('refuses a file matching one of the uploader\'s own REJECTED files, with its own code', async () => {
    const rejected: Row = { id: 'old', uploaderId: 'u1', status: 'rejected', uploadState: 'ready', contentHash: HASH };
    const { service, reviewQueue } = build([rejected, fresh('u1')]);
    await expect(service.confirmUpload('u1', 'new')).rejects.toMatchObject({
      status: 409,
      response: { code: 'duplicate_media_rejected', message: "This file wasn't approved before. Choose a different one." },
    });
    expect(reviewQueue).toEqual([]);
  });

  it('does NOT match another uploader\'s held or rejected file with the same bytes', async () => {
    const theirs: Row[] = [
      { id: 'a', uploaderId: 'u2', status: 'pending', uploadState: 'ready', contentHash: HASH },
      { id: 'b', uploaderId: 'u2', status: 'rejected', uploadState: 'ready', contentHash: HASH },
    ];
    const { service, reviewQueue } = build([...theirs, fresh('u1')]);
    const view = await service.confirmUpload('u1', 'new');
    expect(view).toBeDefined();
    expect(reviewQueue).toEqual(['new']); // it goes on to the normal check
  });

  it('does not match the uploader\'s own APPROVED file, a different file, or an old row with no hash', async () => {
    const { service, setBytes } = build([
      { id: 'a', uploaderId: 'u1', status: 'approved', uploadState: 'ready', contentHash: HASH },
      { id: 'b', uploaderId: 'u1', status: 'rejected', uploadState: 'ready', contentHash: null },
      fresh('u1'),
    ]);
    await expect(service.confirmUpload('u1', 'new')).resolves.toBeDefined();
    const other = build([{ id: 'c', uploaderId: 'u1', status: 'rejected', uploadState: 'ready', contentHash: HASH }, fresh('u1')]);
    other.setBytes(OTHER_PNG);
    await expect(other.service.confirmUpload('u1', 'new')).resolves.toBeDefined();
    setBytes(PNG);
  });

  // FINDING for the founder (see the Decision Log entry): Remove deletes the whole PostMedia row, so the hash goes with
  // it. Nothing is invented to keep it: after Remove, the same file is accepted again.
  it('after the person presses Remove the record and its hash are gone, so the same file is NOT refused', async () => {
    const rejected: Row = { id: 'old', uploaderId: 'u1', status: 'rejected', uploadState: 'ready', contentHash: HASH, postId: null };
    const { service, rows } = build([rejected, fresh('u1')]);
    await expect(service.confirmUpload('u1', 'new')).rejects.toMatchObject({ response: { code: 'duplicate_media_rejected' } });
    await service.deleteOwnUpload('u1', 'old');
    expect(rows).toEqual([]);
    rows.push(fresh('u1'));
    await expect(service.confirmUpload('u1', 'new')).resolves.toBeDefined();
  });
});
