import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CopyObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mkdtemp, readFile, rm, stat, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { StorageListNotPermittedError, StorageObjectChangedError } from './direct-upload-storage.service';
import { S3StorageService } from './s3-storage.service';

// backend/w14-post-media-pipeline (B-041): the direct-to-storage half of S3StorageService. Unlike
// s3-storage.service.spec.ts this does NOT mock the SDK: a presigned URL is computed locally from the
// credentials (no network), so the real signing is exercised; S3Client.send is spied for the calls that
// would reach the network.
const base = { S3_BUCKET: 'b', S3_ACCESS_KEY: 'AKIAEXAMPLE', S3_SECRET_KEY: 'secret', S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com' };
const cfg = (values: Record<string, string | undefined>) => new ConfigService(values);

describe('S3StorageService direct upload', () => {
  afterEach(() => jest.restoreAllMocks());

  describe('createUploadUrl', () => {
    it('signs a PUT link into the bucket and key, bound to the content type and the exact length, with the requested expiry', async () => {
      const service = new S3StorageService(cfg(base));
      const out = await service.createUploadUrl('quarantine/u1/abc', 'image/jpeg', 1234, 900);

      const url = new URL(out.url);
      expect(url.origin).toBe('https://acct.r2.cloudflarestorage.com');
      expect(url.pathname).toBe('/b/quarantine/u1/abc');
      expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
      expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
      const signed = (url.searchParams.get('X-Amz-SignedHeaders') ?? '').split(';');
      expect(signed).toEqual(expect.arrayContaining(['content-length', 'content-type', 'host']));
      expect(out.headers).toEqual({ 'Content-Type': 'image/jpeg' });
    });

    it('a different length gives a different signature (the length is really part of the signed request)', async () => {
      const service = new S3StorageService(cfg(base));
      const a = new URL((await service.createUploadUrl('k', 'image/jpeg', 100, 900)).url).searchParams.get('X-Amz-Signature');
      const b = new URL((await service.createUploadUrl('k', 'image/jpeg', 101, 900)).url).searchParams.get('X-Amz-Signature');
      expect(a).not.toBe(b);
    });

    it('is a 503 when no store is configured', async () => {
      const service = new S3StorageService(cfg({ S3_BUCKET: 'replace-me', S3_ACCESS_KEY: 'replace-me', S3_SECRET_KEY: 'replace-me' }));
      await expect(service.createUploadUrl('k', 'image/jpeg', 1, 60)).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(service.head('k')).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(service.downloadToFile('k', 'x')).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(service.uploadFile('x', 'k', 'image/jpeg')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('head', () => {
    it('returns the size and content type', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: unknown) => {
        expect(cmd).toBeInstanceOf(HeadObjectCommand);
        return { ContentLength: 42, ContentType: 'image/png', ETag: '"abc"' };
      }) as never);
      expect(await new S3StorageService(cfg(base)).head('k')).toEqual({ size: 42, contentType: 'image/png', etag: '"abc"' });
    });

    it('returns null for a missing object (NotFound / NoSuchKey / 404) and rethrows anything else', async () => {
      const service = new S3StorageService(cfg(base));
      const send = jest.spyOn(S3Client.prototype, 'send');
      for (const err of [{ name: 'NotFound' }, { name: 'NoSuchKey' }, { name: 'Other', $metadata: { httpStatusCode: 404 } }]) {
        send.mockRejectedValueOnce(err as never);
        expect(await service.head('k')).toBeNull();
      }
      send.mockRejectedValueOnce(Object.assign(new Error('boom'), { name: 'InternalError', $metadata: { httpStatusCode: 500 } }) as never);
      await expect(service.head('k')).rejects.toThrow('boom');
    });
  });

  describe('downloadToFile and uploadFile', () => {
    let dir: string;
    beforeEach(async () => {
      dir = await mkdtemp(path.join(tmpdir(), 's3-direct-'));
    });
    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('streams the object into a file', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: unknown) => {
        expect(cmd).toBeInstanceOf(GetObjectCommand);
        return { Body: Readable.from([Buffer.from('hello '), Buffer.from('world')]) };
      }) as never);
      const dest = path.join(dir, 'out.bin');
      await new S3StorageService(cfg(base)).downloadToFile('k', dest);
      expect((await readFile(dest)).toString()).toBe('hello world');
    });

    it('uploads a file with its exact length and returns the public URL', async () => {
      const sent: PutObjectCommand[] = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: PutObjectCommand) => {
        sent.push(cmd);
        return {};
      }) as never);
      const file = path.join(dir, 'in.bin');
      await writeFile(file, Buffer.alloc(10, 1));
      const url = await new S3StorageService(cfg({ ...base, S3_PUBLIC_BASE_URL: 'https://media.example.com' })).uploadFile(file, 'post-media/u1/x.mp4', 'video/mp4');
      expect(url).toBe('https://media.example.com/post-media/u1/x.mp4');
      expect(sent[0].input).toMatchObject({ Bucket: 'b', Key: 'post-media/u1/x.mp4', ContentType: 'video/mp4', ContentLength: 10 });
    });
  });

  describe('Cache-Control', () => {
    const PUBLIC = 'public, max-age=31536000, immutable';

    it('a published object is cacheable for good, a private or under-review one is never stored by a cache', async () => {
      const sent: PutObjectCommand[] = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: PutObjectCommand) => {
        sent.push(cmd);
        return {};
      }) as never);
      const service = new S3StorageService(cfg(base));
      await service.upload(Buffer.from('x'), 'post-media/u1/a.jpg', 'image/jpeg');
      await service.upload(Buffer.from('x'), 'media/admin/a.jpg', 'image/jpeg');
      await service.upload(Buffer.from('x'), 'profile-media/u1/a.jpg', 'image/jpeg');
      await service.upload(Buffer.from('x'), 'private-media/u1/a.jpg', 'image/jpeg');
      await service.upload(Buffer.from('x'), 'quarantine/u1/a', 'image/jpeg');
      await service.upload(Buffer.from('x'), 'data-export/u1/a.json', 'application/json');
      expect(sent.map((c) => c.input.CacheControl)).toEqual([PUBLIC, PUBLIC, PUBLIC, 'no-store', 'no-store', 'no-store']);
    });

    it('uploadFile and both copy paths carry it too (a copy REPLACES the metadata, so it must be set on the copy)', async () => {
      const sent: Array<PutObjectCommand | CopyObjectCommand> = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: PutObjectCommand | CopyObjectCommand) => {
        sent.push(cmd);
        return {};
      }) as never);
      const dir = await mkdtemp(path.join(tmpdir(), 's3-cache-'));
      try {
        const file = path.join(dir, 'in.bin');
        await writeFile(file, Buffer.alloc(4, 1));
        const service = new S3StorageService(cfg(base));
        await service.uploadFile(file, 'private-media/u1/x.mp4', 'video/mp4');
        await service.copyObject('private-media/u1/x.mp4', 'post-media/u1/x.mp4', 'video/mp4'); // publish
        await service.copyObject('post-media/u1/x.mp4', 'private-media/u1/x.mp4', 'video/mp4'); // withdraw
        expect(sent.map((c) => c.input.CacheControl)).toEqual(['no-store', PUBLIC, 'no-store']);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });

    it('the cross-bucket fallback (read, then write) sets it on the written copy', async () => {
      const two = { ...base, S3_PRIVATE_BUCKET: 'priv' };
      const sent: unknown[] = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: unknown) => {
        sent.push(cmd);
        if (cmd instanceof CopyObjectCommand) throw Object.assign(new Error('nope'), { name: 'NotImplemented' });
        if (cmd instanceof GetObjectCommand) return { Body: Readable.from([Buffer.from('abc')]) };
        return {};
      }) as never);
      await new S3StorageService(cfg(two)).copyObject('private-media/u1/x.jpg', 'post-media/u1/x.jpg', 'image/jpeg');
      const put = sent.find((c) => c instanceof PutObjectCommand) as PutObjectCommand;
      expect(put.input).toMatchObject({ Bucket: 'b', Key: 'post-media/u1/x.jpg', CacheControl: PUBLIC });
    });
  });

  describe('a read tied to the measured version', () => {
    let dir: string;
    beforeEach(async () => {
      dir = await mkdtemp(path.join(tmpdir(), 's3-ifmatch-'));
    });
    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('sends If-Match with the version tag from head()', async () => {
      const sent: GetObjectCommand[] = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: GetObjectCommand) => {
        sent.push(cmd);
        return { Body: Readable.from([Buffer.from('x')]) };
      }) as never);
      await new S3StorageService(cfg(base)).downloadToFile('quarantine/u1/a', path.join(dir, 'o'), { ifMatch: '"abc"' });
      expect(sent[0].input).toMatchObject({ Key: 'quarantine/u1/a', IfMatch: '"abc"' });
    });

    it('an object written again in between (412 PreconditionFailed) is StorageObjectChangedError and writes nothing', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockRejectedValue(Object.assign(new Error('pf'), { name: 'PreconditionFailed', $metadata: { httpStatusCode: 412 } }) as never);
      const dest = path.join(dir, 'o');
      await expect(new S3StorageService(cfg(base)).downloadToFile('quarantine/u1/a', dest, { ifMatch: '"abc"' })).rejects.toBeInstanceOf(StorageObjectChangedError);
      await expect(stat(dest)).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('without ifMatch any other failure passes through unchanged', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockRejectedValue(Object.assign(new Error('pf'), { name: 'PreconditionFailed' }) as never);
      await expect(new S3StorageService(cfg(base)).downloadToFile('k', path.join(dir, 'o'))).rejects.toThrow('pf');
    });
  });

  // backend/b283-delete-rejected-media (B-283; Decision Log #464): the list the stray sweep needs.
  describe('listObjects', () => {
    it('lists one page under the prefix and reports the next token (only while truncated)', async () => {
      const sent: ListObjectsV2Command[] = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: ListObjectsV2Command) => {
        sent.push(cmd);
        return {
          IsTruncated: true,
          NextContinuationToken: 'tok2',
          Contents: [
            { Key: 'private-media/u1/a.jpg', Size: 5, LastModified: new Date('2026-11-01T00:00:00Z') },
            { Key: 'private-media/u1/b.jpg' },
            { Size: 9 }, // no key: dropped
          ],
        };
      }) as never);
      const page = await new S3StorageService(cfg(base)).listObjects('private-media/', { maxKeys: 50, continuationToken: 'tok1' });
      expect(sent[0]).toBeInstanceOf(ListObjectsV2Command);
      expect(sent[0].input).toMatchObject({ Bucket: 'b', Prefix: 'private-media/', MaxKeys: 50, ContinuationToken: 'tok1' });
      expect(page.nextToken).toBe('tok2');
      expect(page.objects).toEqual([
        { key: 'private-media/u1/a.jpg', size: 5, lastModified: new Date('2026-11-01T00:00:00Z') },
        { key: 'private-media/u1/b.jpg', size: 0, lastModified: null },
      ]);
    });

    it('the last page has no next token, and an empty prefix is an empty page', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockResolvedValue({ IsTruncated: false } as never);
      expect(await new S3StorageService(cfg(base)).listObjects('x/')).toEqual({ objects: [], nextToken: null });
    });

    it('a refused list (AccessDenied / 403) becomes StorageListNotPermittedError; any other failure passes through', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'AccessDenied' }) as never);
      await expect(new S3StorageService(cfg(base)).listObjects('x/')).rejects.toBeInstanceOf(StorageListNotPermittedError);
      jest.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(Object.assign(new Error('x'), { $metadata: { httpStatusCode: 403 } }) as never);
      await expect(new S3StorageService(cfg(base)).listObjects('x/')).rejects.toBeInstanceOf(StorageListNotPermittedError);
      jest.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(new Error('boom') as never);
      await expect(new S3StorageService(cfg(base)).listObjects('x/')).rejects.toThrow('boom');
    });

    it('is a 503 when no store is configured', async () => {
      const service = new S3StorageService(cfg({ S3_BUCKET: 'replace-me', S3_ACCESS_KEY: 'replace-me', S3_SECRET_KEY: 'replace-me' }));
      await expect(service.listObjects('x/')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  // backend/media-privacy-vetting-followups (B-257; Decision Log #430 item 2).
  describe('copyObject and publicUrlFor', () => {
    it('copies server-side within the bucket (the bytes never pass through the API) and keeps the content type', async () => {
      const sent: CopyObjectCommand[] = [];
      jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (cmd: CopyObjectCommand) => {
        sent.push(cmd);
        return {};
      }) as never);
      await new S3StorageService(cfg(base)).copyObject('private-media/u1/a b.jpg', 'post-media/u1/a b.jpg', 'image/jpeg');
      expect(sent[0]).toBeInstanceOf(CopyObjectCommand);
      expect(sent[0].input).toMatchObject({
        Bucket: 'b',
        // the source is "<bucket>/<key>", URL-encoded per path segment (the space becomes %20, the slashes stay)
        CopySource: 'b/private-media/u1/a%20b.jpg',
        Key: 'post-media/u1/a b.jpg',
        ContentType: 'image/jpeg',
        MetadataDirective: 'REPLACE',
      });
    });

    it('propagates a failed copy (the caller treats it as "do not publish")', async () => {
      jest.spyOn(S3Client.prototype, 'send').mockRejectedValue(new Error('AccessDenied') as never);
      await expect(new S3StorageService(cfg(base)).copyObject('a', 'b', 'image/png')).rejects.toThrow('AccessDenied');
    });

    it('is a 503 when no store is configured', async () => {
      const service = new S3StorageService(cfg({ S3_BUCKET: 'replace-me', S3_ACCESS_KEY: 'replace-me', S3_SECRET_KEY: 'replace-me' }));
      await expect(service.copyObject('a', 'b', 'image/png')).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(() => service.publicUrlFor('k')).toThrow(ServiceUnavailableException);
    });

    it('publicUrlFor builds the same URL upload() returns, from the public base when set, with NO network call', () => {
      const send = jest.spyOn(S3Client.prototype, 'send');
      expect(new S3StorageService(cfg({ ...base, S3_PUBLIC_BASE_URL: 'https://media.example.com/' })).publicUrlFor('post-media/u1/x.jpg')).toBe(
        'https://media.example.com/post-media/u1/x.jpg',
      );
      expect(new S3StorageService(cfg(base)).publicUrlFor('post-media/u1/x.jpg')).toBe('https://acct.r2.cloudflarestorage.com/b/post-media/u1/x.jpg');
      expect(send).not.toHaveBeenCalled();
    });
  });
});
