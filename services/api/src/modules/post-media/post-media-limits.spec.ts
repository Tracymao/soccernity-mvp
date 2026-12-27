import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { stat, writeFile } from 'fs/promises';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService, StorageObjectChangedError } from '../../storage/direct-upload-storage.service';
import { MediaProcessor, ProcessingTimeoutError } from './media-processor';
import { MediaUploadLimiter } from './media-upload-limiter.service';
import { PostMediaConfig } from './post-media.config';
import { PostMediaService } from './post-media.service';

// The limits on the upload flow: the attempt throttle that is not undone when an upload is discarded, one confirm at
// a time per account, videos per hour, the ffmpeg time limit with its clean-up, and the read tied to the measured
// version of the object.

jest.mock('./post-media-cleanup.util', () => ({
  ...jest.requireActual('./post-media-cleanup.util'),
  keysToDeleteNow: jest.fn().mockResolvedValue([]),
}));

const NOW = new Date('2026-12-12T10:00:00Z');
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const MP4 = Buffer.from('0000001866747970' + '69736f6d00000200', 'hex');

interface Row {
  id: string;
  uploaderId: string;
  status: string;
  uploadState: string;
  quarantineKey?: string | null;
  kind?: string;
  declaredContentType?: string;
  declaredSize?: number;
  [k: string]: unknown;
}

function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    const value = row[key] ?? null;
    if (cond && typeof cond === 'object' && 'not' in (cond as object)) return value !== (cond as { not: unknown }).not;
    return value === cond;
  });
}

/** A counting stand-in for the limiter: an attempt is only ever taken back by releaseAttempt. */
function fakeLimiter(opts: { attemptsMax?: number; confirmBusy?: boolean; videoOk?: boolean } = {}) {
  let attempts = 0;
  const limiter = {
    reserveAttempt: jest.fn(async (_u: string, _n: Date, max: number) => {
      if (attempts >= (opts.attemptsMax ?? max)) return null;
      attempts += 1;
      return { member: `a${attempts}` };
    }),
    releaseAttempt: jest.fn(async () => {
      attempts -= 1;
    }),
    reserveConfirm: jest.fn(async () => (opts.confirmBusy ? null : { member: 'c1' })),
    releaseConfirm: jest.fn(async () => undefined),
    reserveVideo: jest.fn(async () => opts.videoOk !== false),
  };
  return limiter;
}

function build(existing: Row[], limiter: ReturnType<typeof fakeLimiter>, env: Record<string, string> = {}) {
  const rows: Row[] = [...existing];
  const prisma: Record<string, unknown> = {
    contestEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    competitionEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    postMedia: {
      create: jest.fn(async ({ data }: { data: Row }) => {
        rows.push({ ...data, status: data.status ?? 'pending', uploadState: data.uploadState ?? 'awaiting_upload' });
        return data;
      }),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const i = rows.findIndex((r) => r.id === where.id);
        if (i >= 0) rows.splice(i, 1);
        return {};
      }),
      findFirst: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => matches(r, where))),
      findUniqueOrThrow: jest.fn(async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id)),
      count: jest.fn(async () => 0),
      updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hit = rows.filter((r) => matches(r, where.OR ? { id: where.id } : where));
        hit.forEach((r) => Object.assign(r, data));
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
    createUploadUrl: jest.fn().mockResolvedValue({ url: 'https://upload.test/x', headers: {} }),
    head: jest.fn(async () => ({ size: 100, contentType: null, etag: '"v1"' })),
    downloadToFile: jest.fn(async (_key: string, dest: string) => writeFile(dest, bytes)),
    upload: jest.fn().mockResolvedValue(undefined),
    uploadFile: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    publicUrlFor: jest.fn((k: string) => `https://cdn.test/${k}`),
    createDownloadUrl: jest.fn().mockResolvedValue('https://signed.test/view'),
  };
  const processor = {
    assertVideoToolsAvailable: jest.fn().mockResolvedValue(undefined),
    sanitizeImage: jest.fn(async () => ({ buffer: PNG })),
    probeVideo: jest.fn().mockResolvedValue({ durationSeconds: 10, hasVideoStream: true }),
    stripVideo: jest.fn(async (_in: string, out: string) => writeFile(out, 'video-bytes')),
  };
  const service = new PostMediaService(
    prisma as unknown as PrismaService,
    storage as unknown as DirectUploadStorageService,
    processor as unknown as MediaProcessor,
    new PostMediaConfig(new ConfigService(env)),
    { now: () => NOW },
    limiter as unknown as MediaUploadLimiter,
  );
  return {
    service,
    rows,
    storage,
    processor,
    prisma,
    setBytes: (b: Buffer) => {
      bytes = b;
    },
  };
}

const image = (uploaderId = 'u1'): Row => ({
  id: 'new',
  uploaderId,
  status: 'pending',
  uploadState: 'awaiting_upload',
  quarantineKey: `quarantine/${uploaderId}/new`,
  kind: 'image',
  declaredContentType: 'image/png',
  declaredSize: 100,
});
const video = (uploaderId = 'u1'): Row => ({
  ...image(uploaderId),
  kind: 'video',
  declaredContentType: 'video/mp4',
});

describe('the upload attempt throttle counts the attempt, not the success', () => {
  it('takes the limit and window from configuration and refuses over it with the same code as before', async () => {
    const limiter = fakeLimiter({ attemptsMax: 0 });
    const { service, prisma, storage } = build([], limiter, { POST_MEDIA_UPLOAD_RATE_LIMIT_MAX: '3', POST_MEDIA_UPLOAD_RATE_LIMIT_WINDOW_SECONDS: '600' });
    await expect(service.createUpload('u1', { contentType: 'image/png', size: 10 })).rejects.toMatchObject({ status: 429, response: { code: 'upload_rate_limited' } });
    expect(limiter.reserveAttempt).toHaveBeenCalledWith('u1', NOW, 3, 600);
    expect(storage.createUploadUrl).not.toHaveBeenCalled();
    expect((prisma.postMedia as { create: jest.Mock }).create).not.toHaveBeenCalled();
  });

  it('a discarded upload does not give its attempt back', async () => {
    const limiter = fakeLimiter();
    const t = build([], limiter, { POST_MEDIA_UPLOAD_RATE_LIMIT_MAX: '1' });
    const link = await t.service.createUpload('u1', { contentType: 'image/png', size: 100 });
    // The file turns out not to be a picture: the confirm discards the row.
    t.setBytes(Buffer.from('this is not a picture at all, not even close.....'));
    await expect(t.service.confirmUpload('u1', link.id)).rejects.toMatchObject({ response: { code: 'unsupported_file' } });
    expect(t.rows).toHaveLength(0); // the row is gone ...
    expect(limiter.releaseAttempt).not.toHaveBeenCalled();
    // ... but the attempt still counts
    await expect(t.service.createUpload('u1', { contentType: 'image/png', size: 100 })).rejects.toMatchObject({ status: 429, response: { code: 'upload_rate_limited' } });
  });

  it('an upload the person removes does not give its attempt back either', async () => {
    const limiter = fakeLimiter();
    const t = build([], limiter, { POST_MEDIA_UPLOAD_RATE_LIMIT_MAX: '1' });
    const link = await t.service.createUpload('u1', { contentType: 'image/png', size: 100 });
    await t.service.deleteOwnUpload('u1', link.id);
    expect(t.rows).toHaveLength(0);
    await expect(t.service.createUpload('u1', { contentType: 'image/png', size: 100 })).rejects.toMatchObject({ status: 429 });
    expect(limiter.releaseAttempt).not.toHaveBeenCalled();
  });

  it('only a link that could not be issued at all gives the attempt back', async () => {
    const limiter = fakeLimiter();
    const t = build([], limiter);
    t.storage.createUploadUrl.mockRejectedValueOnce(new ServiceUnavailableException('no store'));
    await expect(t.service.createUpload('u1', { contentType: 'image/png', size: 10 })).rejects.toMatchObject({ status: 503, response: { code: 'uploads_unavailable' } });
    expect(limiter.releaseAttempt).toHaveBeenCalledTimes(1);

    (t.prisma.postMedia as { create: jest.Mock }).create.mockRejectedValueOnce(new Error('db down'));
    await expect(t.service.createUpload('u1', { contentType: 'image/png', size: 10 })).rejects.toThrow('db down');
    expect(limiter.releaseAttempt).toHaveBeenCalledTimes(2);
  });

  it('a request refused for its declaration (wrong type, too large) is not an attempt', async () => {
    const limiter = fakeLimiter();
    const { service } = build([], limiter);
    await expect(service.createUpload('u1', { contentType: 'image/gif', size: 10 })).rejects.toBeDefined();
    expect(limiter.reserveAttempt).not.toHaveBeenCalled();
  });
});

describe('confirms: one at a time per account', () => {
  it('a second confirm while one is running is a 429 with its own code, and the upload stays confirmable', async () => {
    const limiter = fakeLimiter({ confirmBusy: true });
    const { service, rows, storage } = build([image()], limiter);
    await expect(service.confirmUpload('u1', 'new')).rejects.toMatchObject({ status: 429, response: { code: 'media_confirm_busy' } });
    expect(storage.head).not.toHaveBeenCalled(); // nothing was read or processed
    expect(rows[0].uploadState).toBe('awaiting_upload'); // the claim was handed back
    expect(storage.delete).not.toHaveBeenCalled(); // and the original is untouched
  });

  it('asks for the configured number of slots, leased for as long as the claim', async () => {
    const limiter = fakeLimiter();
    const { service } = build([image()], limiter, { POST_MEDIA_CONFIRM_CONCURRENCY: '2' });
    await service.confirmUpload('u1', 'new');
    expect(limiter.reserveConfirm).toHaveBeenCalledWith('u1', NOW, 2, 10 * 60 * 1000);
  });

  it('the slot is given back after a success and after a failure', async () => {
    const ok = fakeLimiter();
    await build([image()], ok).service.confirmUpload('u1', 'new');
    expect(ok.releaseConfirm).toHaveBeenCalledTimes(1);

    const bad = fakeLimiter();
    const t = build([image()], bad);
    t.storage.head.mockRejectedValueOnce(new Error('store down'));
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toThrow('store down');
    expect(bad.releaseConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('videos: at most 3 per hour reach ffmpeg', () => {
  it('asks for the configured number, counted when the run is about to start', async () => {
    const limiter = fakeLimiter();
    const t = build([video()], limiter, { POST_MEDIA_VIDEO_CONFIRMS_PER_HOUR: '5' });
    t.setBytes(MP4);
    await t.service.confirmUpload('u1', 'new');
    expect(limiter.reserveVideo).toHaveBeenCalledWith('u1', NOW, 5);
    expect(t.processor.stripVideo).toHaveBeenCalledTimes(1);
  });

  it('over the hourly limit: 429, ffmpeg never runs, the file is kept and the same confirm works later', async () => {
    const limiter = fakeLimiter({ videoOk: false });
    const t = build([video()], limiter);
    t.setBytes(MP4);
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toMatchObject({ status: 429, response: { code: 'video_confirm_limit' } });
    expect(t.processor.probeVideo).not.toHaveBeenCalled();
    expect(t.processor.stripVideo).not.toHaveBeenCalled();
    expect(t.rows[0].uploadState).toBe('awaiting_upload');
    expect(t.storage.delete).not.toHaveBeenCalled();
  });

  it('an image is never counted against the video limit', async () => {
    const limiter = fakeLimiter({ videoOk: false });
    await build([image()], limiter).service.confirmUpload('u1', 'new');
    expect(limiter.reserveVideo).not.toHaveBeenCalled();
  });
});

describe('a video that runs into the ffmpeg time limit', () => {
  it('is discarded with its own code, and its partly written output is removed with the temp directory', async () => {
    const limiter = fakeLimiter();
    const t = build([video()], limiter);
    t.setBytes(MP4);
    let outputPath = '';
    t.processor.stripVideo.mockImplementation(async (_in: string, out: string) => {
      outputPath = out;
      await writeFile(out, 'half-written');
      throw new ProcessingTimeoutError();
    });
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toMatchObject({
      status: 400,
      response: { code: 'video_processing_timeout', message: 'That video took too long to process. Please try a shorter or smaller one.' },
    });
    expect(t.rows).toHaveLength(0); // the row is discarded
    expect(t.storage.delete).toHaveBeenCalledWith('quarantine/u1/new');
    expect(t.storage.uploadFile).not.toHaveBeenCalled(); // nothing partial reached the store
    // the temp directory (source and partial output) is gone
    await expect(stat(outputPath)).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(stat(path.dirname(outputPath))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(limiter.releaseConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('the read is tied to the measured version of the object', () => {
  it('reads with If-Match set to the version tag the size check saw', async () => {
    const t = build([image()], fakeLimiter());
    await t.service.confirmUpload('u1', 'new');
    expect(t.storage.downloadToFile).toHaveBeenCalledWith('quarantine/u1/new', expect.any(String), { ifMatch: '"v1"' });
  });

  it('a store that gives no tag is read as before', async () => {
    const t = build([image()], fakeLimiter());
    t.storage.head.mockResolvedValue({ size: 100, contentType: null } as never);
    await t.service.confirmUpload('u1', 'new');
    expect(t.storage.downloadToFile).toHaveBeenCalledWith('quarantine/u1/new', expect.any(String));
  });

  it('an object written again between the check and the read is discarded: nothing is stored from it', async () => {
    const t = build([image()], fakeLimiter());
    t.storage.downloadToFile.mockRejectedValueOnce(new StorageObjectChangedError());
    await expect(t.service.confirmUpload('u1', 'new')).rejects.toMatchObject({ status: 400, response: { code: 'unsupported_file' } });
    expect(t.rows).toHaveLength(0);
    expect(t.storage.delete).toHaveBeenCalledWith('quarantine/u1/new');
    expect(t.storage.upload).not.toHaveBeenCalled();
  });

  it('once confirmed, a later PUT to the same upload link changes nothing: the row is ready and a confirm only reads it back', async () => {
    const t = build([image()], fakeLimiter());
    await t.service.confirmUpload('u1', 'new');
    const downloads = t.storage.downloadToFile.mock.calls.length;
    const again = await t.service.confirmUpload('u1', 'new');
    expect(again.uploadState).toBe('ready');
    expect(t.storage.downloadToFile.mock.calls.length).toBe(downloads); // not read, not processed again
  });
});
