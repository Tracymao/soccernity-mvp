import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { EdgePurgeService } from './edge-purge.service';
import { S3StorageService } from './s3-storage.service';

// Decision Log #945. Deleting a PUBLISHED file (post-media/, profile-media/, media/) first queues the purge of its public
// address, then deletes the object as before. Like the other S3 specs this uses the real SDK with S3Client.send spied; the
// queue is a fake. Nothing here reaches a network.
const ZONE = '5d3f0a9c7b2e4816a0c9d7e1f4b8a263';
const TOKEN = 'Zt8Qw3Lk6Vn1Bx9Hs4Dc7Ym2Pf5Ra0Ug3Je6Ko8';
const base = {
  S3_BUCKET: 'pub',
  S3_PRIVATE_BUCKET: 'priv',
  S3_ACCESS_KEY: 'AKIAEXAMPLE',
  S3_SECRET_KEY: 'secret',
  S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
  S3_PUBLIC_BASE_URL: 'https://media.soccernity.com',
  EDGE_PURGE_ZONE_ID: ZONE,
  EDGE_PURGE_API_TOKEN: TOKEN,
};
const cfg = (values: Record<string, string | undefined>) => new ConfigService(values);

// Records the order of "queue" and "delete" so a spec can prove the request is recorded BEFORE the delete call.
function setup(over: { sendError?: Error; recordError?: unknown } = {}) {
  const order: string[] = [];
  const record = jest.fn(async (url: string) => {
    order.push(`record ${url}`);
    if (over.recordError) throw over.recordError;
  });
  const queue = { record } as unknown as EdgePurgeService;
  const sent: unknown[] = [];
  jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: unknown) => {
    sent.push(cmd);
    if (cmd instanceof DeleteObjectCommand) {
      order.push('delete');
      if (over.sendError) throw over.sendError;
    }
    return {};
  }) as never);
  return { order, record, queue, sent };
}

describe('S3StorageService.delete and the edge purge queue (Decision Log #945)', () => {
  let errorLog: jest.SpyInstance;
  beforeEach(() => {
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('a published file', () => {
    it.each([
      ['post-media/u1/a.jpg'],
      ['profile-media/u1/a.webp'],
      ['media/admin-1/a.mp4'],
    ])('%s: one request is recorded, then the object is deleted', async (key) => {
      const { order, record, queue, sent } = setup();
      await new S3StorageService(cfg(base), queue).delete(key);
      expect(record).toHaveBeenCalledTimes(1);
      expect(order).toEqual([`record https://media.soccernity.com/${key}`, 'delete']);
      const del = sent.find((c) => c instanceof DeleteObjectCommand) as DeleteObjectCommand;
      expect(del.input).toEqual({ Bucket: 'pub', Key: key });
    });

    it('records exactly the address upload() returns for that key (no query string, no trailing slash doubled)', async () => {
      const { record, queue } = setup();
      const s = new S3StorageService(cfg({ ...base, S3_PUBLIC_BASE_URL: ' https://media.soccernity.com/// ' }), queue);
      const key = 'post-media/u1/file-1.jpg';
      const url = await s.upload(Buffer.from('x'), key, 'image/jpeg');
      await s.delete(key);
      expect(record).toHaveBeenCalledWith(url);
      expect(record.mock.calls[0][0]).toBe('https://media.soccernity.com/post-media/u1/file-1.jpg');
      expect(record.mock.calls[0][0]).not.toContain('?');
    });

    it('keeps the delete call, the bucket and the Cache-Control on upload exactly as they were', async () => {
      const { queue, sent } = setup();
      const s = new S3StorageService(cfg(base), queue);
      await s.upload(Buffer.from('x'), 'post-media/u1/a.jpg', 'image/jpeg');
      await s.delete('post-media/u1/a.jpg');
      const put = sent.find((c) => c instanceof PutObjectCommand) as PutObjectCommand;
      expect(put.input.Bucket).toBe('pub');
      expect(put.input.CacheControl).toBe('public, max-age=31536000, immutable');
      const del = sent.find((c) => c instanceof DeleteObjectCommand) as DeleteObjectCommand;
      expect(del.input).toEqual({ Bucket: 'pub', Key: 'post-media/u1/a.jpg' });
    });
  });

  describe('a private key', () => {
    it.each([['private-media/u1/a.jpg'], ['private-profile/u1/a.jpg'], ['quarantine/u1/a'], ['data-export/u1/a.json'], ['avatars/u1/a'], ['tournament-age-proof/p1/a.jpg']])(
      '%s: nothing is recorded and the object is still deleted from the private bucket',
      async (key) => {
        const { order, record, queue, sent } = setup();
        await new S3StorageService(cfg(base), queue).delete(key);
        expect(record).not.toHaveBeenCalled();
        expect(order).toEqual(['delete']);
        expect((sent[0] as DeleteObjectCommand).input).toEqual({ Bucket: 'priv', Key: key });
      },
    );
  });

  describe('edge purge not on: nothing is recorded and the delete goes ahead', () => {
    it.each([
      ['S3_PUBLIC_BASE_URL unset', { S3_PUBLIC_BASE_URL: undefined }],
      ['S3_PUBLIC_BASE_URL blank', { S3_PUBLIC_BASE_URL: '   ' }],
      ['S3_PUBLIC_BASE_URL a placeholder', { S3_PUBLIC_BASE_URL: 'replace-me' }],
      ['EDGE_PURGE_ZONE_ID unset', { EDGE_PURGE_ZONE_ID: undefined }],
      ['EDGE_PURGE_ZONE_ID a placeholder', { EDGE_PURGE_ZONE_ID: 'replace-me' }],
      ['EDGE_PURGE_API_TOKEN unset', { EDGE_PURGE_API_TOKEN: undefined }],
      ['EDGE_PURGE_API_TOKEN blank', { EDGE_PURGE_API_TOKEN: '' }],
      ['both purge settings unset', { EDGE_PURGE_ZONE_ID: undefined, EDGE_PURGE_API_TOKEN: undefined }],
    ])('%s', async (_label, over) => {
      const { order, record, queue } = setup();
      await new S3StorageService(cfg({ ...base, ...over }), queue).delete('post-media/u1/a.jpg');
      expect(record).not.toHaveBeenCalled();
      expect(order).toEqual(['delete']);
      expect(errorLog).not.toHaveBeenCalled();
    });

    it('a service built without a queue (as the older specs do) just deletes', async () => {
      const { order } = setup();
      await new S3StorageService(cfg(base)).delete('post-media/u1/a.jpg');
      expect(order).toEqual(['delete']);
    });
  });

  describe('a problem with the queue never stops or fails a deletion', () => {
    it('when recording fails, the delete is still made, the call succeeds and one line is logged with no address, key or setting', async () => {
      const err = Object.assign(new Error(`insert failed for https://media.soccernity.com/post-media/u1/a.jpg token ${TOKEN}`), { code: 'P1001' });
      const { order, queue } = setup({ recordError: err });
      await expect(new S3StorageService(cfg(base), queue).delete('post-media/u1/a.jpg')).resolves.toBeUndefined();
      expect(order).toEqual(['record https://media.soccernity.com/post-media/u1/a.jpg', 'delete']);
      expect(errorLog).toHaveBeenCalledTimes(1);
      const text = String(errorLog.mock.calls[0][0]);
      expect(text).toContain('could not record an edge purge request');
      for (const secret of ['media.soccernity.com', 'post-media', 'u1', 'a.jpg', TOKEN, ZONE]) expect(text).not.toContain(secret);
    });

    it('when the delete fails, the request is already recorded and the delete error reaches the caller unchanged', async () => {
      const boom = new Error('the store said no');
      const { order, record, queue } = setup({ sendError: boom });
      await expect(new S3StorageService(cfg(base), queue).delete('post-media/u1/a.jpg')).rejects.toBe(boom);
      expect(record).toHaveBeenCalledTimes(1);
      expect(order).toEqual(['record https://media.soccernity.com/post-media/u1/a.jpg', 'delete']);
    });

    it('when storage is not configured, delete() still answers 503 and records nothing', async () => {
      const { record, queue } = setup();
      const s = new S3StorageService(cfg({ S3_PUBLIC_BASE_URL: base.S3_PUBLIC_BASE_URL, EDGE_PURGE_ZONE_ID: ZONE, EDGE_PURGE_API_TOKEN: TOKEN }), queue);
      await expect(s.delete('post-media/u1/a.jpg')).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(record).not.toHaveBeenCalled();
    });
  });
});
