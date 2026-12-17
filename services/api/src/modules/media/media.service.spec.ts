import { BadRequestException, NotFoundException } from '@nestjs/common';
import { stat, writeFile } from 'fs/promises';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { MediaProcessor, ProcessingTimeoutError, UnprocessableMediaError } from '../post-media/media-processor';
import { PostMediaConfig } from '../post-media/post-media.config';
import { encodeMediaCursor } from './cursor.util';
import { MediaService, UploadedMediaFile } from './media.service';

// Mocked-Prisma unit tests, following admin-content.service.spec.ts /
// admin-users.service.spec.ts's own convention. StorageService is also
// mocked here — a real fake/in-memory implementation of the abstraction
// (per this PR's own task brief, item 4) rather than a real
// S3StorageService — so these tests never need real S3-compatible
// credentials. S3StorageService's own construction/URL-shape logic (the
// only genuinely S3-specific code in this PR) is covered separately in
// s3-storage.service.spec.ts; nothing here exercises a real network call.

function buildPrismaMock() {
  const prisma = {
    mediaAsset: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
    },
  } as unknown as PrismaService;

  return prisma;
}

const JPEG = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.from('fake-jpeg-bytes')]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.from('fake-gif-bytes')]);
const MP4 = Buffer.from('0000001866747970' + '69736f6d00000200', 'hex');

function buildFakeStorage() {
  const store = new Map<string, number>();
  return {
    store,
    upload: jest.fn(async (buf: Buffer, key: string, _contentType: string) => {
      store.set(key, buf.length);
      return '';
    }),
    uploadFile: jest.fn(async (file: string, key: string, _contentType: string) => {
      store.set(key, (await stat(file)).size);
      return '';
    }),
    copyObject: jest.fn(async (from: string, to: string, _contentType: string) => {
      store.set(to, store.get(from) as number);
    }),
    head: jest.fn(async (key: string) => (store.has(key) ? { size: store.get(key) as number, contentType: null } : null)),
    delete: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    publicUrlFor: jest.fn((key: string) => `https://cdn.example.com/${key}`),
  };
}

function buildProcessor() {
  return {
    assertVideoToolsAvailable: jest.fn().mockResolvedValue(undefined),
    sanitizeImage: jest.fn(async (_p: string, contentType: string) => ({ buffer: Buffer.from('clean-image'), contentType, width: 1, height: 1 })),
    probeVideo: jest.fn().mockResolvedValue({ durationSeconds: 10, hasVideoStream: true }),
    stripVideo: jest.fn(async (_in: string, out: string) => writeFile(out, 'clean-video')),
  };
}

function buildService(prisma: PrismaService, storage = buildFakeStorage(), processor = buildProcessor(), env: Record<string, string> = {}) {
  const service = new MediaService(
    storage as unknown as DirectUploadStorageService,
    prisma,
    processor as unknown as MediaProcessor,
    new PostMediaConfig(new ConfigService(env)),
  );
  return { service, storage, processor };
}

function mediaAsset(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'media-1',
    uploaderId: 'admin-1',
    url: 'https://cdn.example.com/media/admin-1/fake-key.jpg',
    type: 'image',
    size: 12345,
    createdAt: new Date('2026-09-15T10:00:00.000Z'),
    ...overrides,
  };
}

function uploadedFile(overrides: Partial<UploadedMediaFile> = {}): UploadedMediaFile {
  return {
    buffer: JPEG,
    mimetype: 'image/jpeg',
    size: 12345,
    originalname: 'photo.jpg',
    ...overrides,
  };
}

describe('MediaService', () => {
  describe('uploadMedia', () => {
    it('rejects when no file was attached', async () => {
      const { service, storage } = buildService(buildPrismaMock());
      await expect(service.uploadMedia('admin-1', undefined)).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('rejects an unsupported MIME type before ever calling storage', async () => {
      const { service, storage } = buildService(buildPrismaMock());
      await expect(service.uploadMedia('admin-1', uploadedFile({ mimetype: 'application/pdf' }))).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('a file whose bytes are not the kind it claims is refused, nothing is stored (the client-stated type is only a hint)', async () => {
      const { service, storage, processor } = buildService(buildPrismaMock());
      await expect(service.uploadMedia('admin-1', uploadedFile({ buffer: Buffer.from('<html>not a picture</html>') }))).rejects.toBeInstanceOf(BadRequestException);
      // an MP4 sent as an image, and a picture sent as a video
      await expect(service.uploadMedia('admin-1', uploadedFile({ buffer: MP4 }))).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.uploadMedia('admin-1', uploadedFile({ mimetype: 'video/mp4', originalname: 'a.mp4', buffer: JPEG }))).rejects.toBeInstanceOf(BadRequestException);
      expect(processor.sanitizeImage).not.toHaveBeenCalled();
      expect(storage.upload).not.toHaveBeenCalled();
      expect(storage.store.size).toBe(0);
    });

    it('re-encodes an image, writes it to a PRIVATE key first, publishes it to the public key, then removes the private one', async () => {
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.create as jest.Mock).mockResolvedValue(mediaAsset());
      const { service, storage, processor } = buildService(prisma);

      const result = await service.uploadMedia('admin-1', uploadedFile());

      expect(processor.sanitizeImage).toHaveBeenCalledWith(expect.any(String), 'image/jpeg');
      const [, privateKey, type] = storage.upload.mock.calls[0];
      expect(privateKey).toMatch(/^private-admin-media\/admin-1\/[0-9a-f-]+-photo\.jpg$/);
      expect(type).toBe('image/jpeg'); // from the checked file, not the client
      const [from, to] = storage.copyObject.mock.calls[0];
      expect(from).toBe(privateKey);
      expect(to).toBe(privateKey.replace('private-admin-media/', 'media/'));
      expect(storage.delete).toHaveBeenCalledWith(privateKey); // the private original is gone
      expect([...storage.store.keys()]).toEqual([to]); // only the public object remains
      expect(prisma.mediaAsset.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { uploaderId: 'admin-1', type: 'image', size: 'clean-image'.length, url: `https://cdn.example.com/${to}`, key: to },
        }),
      );
      expect(result).toEqual(mediaAsset());
    });

    it('sets the content type and extension from the CHECKED file: a PNG sent as photo.jpg with image/jpeg is stored as a PNG', async () => {
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.create as jest.Mock).mockResolvedValue(mediaAsset());
      const { service, storage } = buildService(prisma);
      const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('rest')]);
      await service.uploadMedia('admin-1', uploadedFile({ buffer: png, mimetype: 'image/jpeg', originalname: 'photo.jpg' }));
      const [, privateKey, type] = storage.upload.mock.calls[0];
      expect(type).toBe('image/png');
      expect(privateKey).toMatch(/-photo\.png$/);
    });

    it('still accepts a GIF (a type the library accepts today), checked by its signature and re-encoded', async () => {
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.create as jest.Mock).mockResolvedValue(mediaAsset());
      const { service, processor, storage } = buildService(prisma);
      await service.uploadMedia('admin-1', uploadedFile({ buffer: GIF, mimetype: 'image/gif', originalname: 'loop.gif' }));
      expect(processor.sanitizeImage).toHaveBeenCalledWith(expect.any(String), 'image/gif');
      expect(storage.upload.mock.calls[0][2]).toBe('image/gif');
    });

    it('a video goes through the probe and the full re-encode, with the same duration limit as a member upload', async () => {
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.create as jest.Mock).mockResolvedValue(mediaAsset({ type: 'video' }));
      const { service, processor, storage } = buildService(prisma);

      await service.uploadMedia('admin-1', uploadedFile({ mimetype: 'video/mp4', originalname: 'clip.mp4', buffer: MP4 }));

      expect(processor.assertVideoToolsAvailable).toHaveBeenCalled();
      expect(processor.probeVideo).toHaveBeenCalled();
      expect(processor.stripVideo).toHaveBeenCalledWith(expect.any(String), expect.any(String), 'video/mp4');
      expect(storage.uploadFile.mock.calls[0][1]).toMatch(/^private-admin-media\/admin-1\//);
      expect(prisma.mediaAsset.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: 'video', size: 'clean-video'.length }) }));

      const long = buildService(buildPrismaMock());
      long.processor.probeVideo.mockResolvedValue({ durationSeconds: 121, hasVideoStream: true });
      await expect(long.service.uploadMedia('admin-1', uploadedFile({ mimetype: 'video/mp4', originalname: 'c.mp4', buffer: MP4 }))).rejects.toBeInstanceOf(BadRequestException);
      expect(long.processor.stripVideo).not.toHaveBeenCalled();
      expect(long.storage.store.size).toBe(0);
    });

    it('a broken or timed-out file is a 400 and leaves nothing in the store', async () => {
      const broken = buildService(buildPrismaMock());
      broken.processor.sanitizeImage.mockRejectedValue(new UnprocessableMediaError('bad'));
      await expect(broken.service.uploadMedia('admin-1', uploadedFile())).rejects.toBeInstanceOf(BadRequestException);

      const slow = buildService(buildPrismaMock());
      slow.processor.stripVideo.mockRejectedValue(new ProcessingTimeoutError());
      await expect(slow.service.uploadMedia('admin-1', uploadedFile({ mimetype: 'video/mp4', originalname: 'c.mp4', buffer: MP4 }))).rejects.toBeInstanceOf(BadRequestException);
      expect(slow.storage.store.size).toBe(0);
    });

    it('when ffmpeg is missing a video fails closed (503) and nothing is stored', async () => {
      const { service, processor, storage } = buildService(buildPrismaMock());
      processor.assertVideoToolsAvailable.mockRejectedValue(new Error('no ffmpeg'));
      await expect(service.uploadMedia('admin-1', uploadedFile({ mimetype: 'video/mp4', originalname: 'c.mp4', buffer: MP4 }))).rejects.toThrow('no ffmpeg');
      expect(storage.store.size).toBe(0);
    });

    it('a public copy that does not match is removed and nothing is recorded; a failed record removes the public object', async () => {
      const bad = buildService(buildPrismaMock());
      bad.storage.copyObject.mockImplementation(async (_from: string, to: string) => {
        bad.storage.store.set(to, 1); // wrong size
      });
      await expect(bad.service.uploadMedia('admin-1', uploadedFile())).rejects.toThrow('does not match');
      expect(bad.storage.store.size).toBe(0);

      const prisma = buildPrismaMock();
      (prisma.mediaAsset.create as jest.Mock).mockRejectedValue(new Error('db down'));
      const failed = buildService(prisma);
      await expect(failed.service.uploadMedia('admin-1', uploadedFile())).rejects.toThrow('db down');
      expect(failed.storage.store.size).toBe(0);
    });

    it('sanitizes an unsafe original filename into the generated key', async () => {
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.create as jest.Mock).mockResolvedValue(mediaAsset());
      const { service, storage } = buildService(prisma);

      await service.uploadMedia('admin-1', uploadedFile({ originalname: '../../etc/passwd.jpg' }));

      const [, key] = storage.upload.mock.calls[0];
      expect(key).not.toMatch(/\.\./);
      expect(key).toMatch(/^private-admin-media\/admin-1\/[0-9a-f-]+-passwd\.jpg$/);
    });
  });

  describe('listMedia', () => {
    it('applies an exact-match type filter alongside the cursor', async () => {
      const storage = buildFakeStorage();
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.findMany as jest.Mock).mockResolvedValue([]);
      const { service } = buildService(prisma, storage);

      const cursor = encodeMediaCursor({ createdAt: new Date('2026-09-01T00:00:00.000Z'), id: 'media-0' });
      await service.listMedia({ type: 'video', cursor, limit: 10 });

      expect(prisma.mediaAsset.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { type: 'video' },
              {
                OR: [
                  { createdAt: { lt: new Date('2026-09-01T00:00:00.000Z') } },
                  { createdAt: new Date('2026-09-01T00:00:00.000Z'), id: { lt: 'media-0' } },
                ],
              },
            ],
          },
          take: 11,
        }),
      );
    });

    it('returns a nextCursor only when more rows exist beyond the page', async () => {
      const storage = buildFakeStorage();
      const prisma = buildPrismaMock();
      const rows = Array.from({ length: 3 }, (_, i) => mediaAsset({ id: `media-${i}` }));
      (prisma.mediaAsset.findMany as jest.Mock).mockResolvedValue(rows);
      const { service } = buildService(prisma, storage);

      const page = await service.listMedia({ limit: 2 });

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).not.toBeNull();
    });

    it('returns a null nextCursor on the last page', async () => {
      const storage = buildFakeStorage();
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.findMany as jest.Mock).mockResolvedValue([mediaAsset()]);
      const { service } = buildService(prisma, storage);

      const page = await service.listMedia({ limit: 20 });

      expect(page.items).toHaveLength(1);
      expect(page.nextCursor).toBeNull();
    });
  });

  describe('getMediaById', () => {
    it('returns the media asset when it exists', async () => {
      const storage = buildFakeStorage();
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue(mediaAsset());
      const { service } = buildService(prisma, storage);

      const result = await service.getMediaById('media-1');

      expect(prisma.mediaAsset.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'media-1' } }),
      );
      expect(result).toEqual(mediaAsset());
    });

    it('throws NotFoundException for a non-existent id', async () => {
      const storage = buildFakeStorage();
      const prisma = buildPrismaMock();
      (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue(null);
      const { service } = buildService(prisma, storage);

      await expect(service.getMediaById('does-not-exist')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
