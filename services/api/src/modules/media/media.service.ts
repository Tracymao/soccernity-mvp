import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { mkdtemp, rm, stat, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { PUBLIC_ADMIN_MEDIA_PREFIX } from '../../storage/storage-prefixes';
import { MediaProcessor, ProcessingTimeoutError, SanitizableImageType, UnprocessableMediaError } from '../post-media/media-processor';
import { PostMediaContentType, PostMediaKind, detectPostMedia, POST_MEDIA_EXT_BY_TYPE } from '../post-media/media-signature.util';
import { PostMediaConfig } from '../post-media/post-media.config';
import { decodeMediaCursor, encodeMediaCursor } from './cursor.util';
import { ListMediaQueryDto } from './dto/list-media-query.dto';
import {
  MEDIA_ALLOWED_MIME_TYPES,
  MEDIA_DEFAULT_PAGE_SIZE,
  MEDIA_MAX_PAGE_SIZE,
  MediaAllowedMimeType,
  MediaType,
} from './media.constants';

// GET /admin/media response shape — lean, list-appropriate columns only
// (Section 5.5's low-bandwidth discipline, the same reasoning
// ARTICLE_LIST_SELECT / CLUB_SELECT already follow). `key` (the raw S3
// object key) is deliberately NOT selected — an internal storage detail
// the frontend has no use for; `url` already carries everything a caller
// needs to view/download the file.
const MEDIA_LIST_SELECT = {
  id: true,
  uploaderId: true,
  url: true,
  type: true,
  size: true,
  createdAt: true,
} as const;

export type MediaListItem = Prisma.MediaAssetGetPayload<{ select: typeof MEDIA_LIST_SELECT }>;

export interface MediaListPage {
  items: MediaListItem[];
  nextCursor: string | null;
}

// A file shape this service accepts — matches Express.Multer.File's own
// real surface (buffer/mimetype/size/originalname) without importing the
// Express namespace here, so this file stays testable with a plain object
// literal in media.service.spec.ts rather than a real multipart request.
export interface UploadedMediaFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

// Sanitizes an uploaded file's own name into something safe to embed in
// an S3 object key — strips any path components a crafted `originalname`
// might carry (Express/multer never guarantees this is a bare filename)
// and any character outside a small safe set, then bounds the length.
// The leading randomUUID() this feeds into (see buildMediaKey below)
// already guarantees a unique key on its own; this is purely for a
// human-readable trailing segment, not the actual collision-avoidance
// mechanism.
function sanitizeFileNameSegment(originalName: string): string {
  const base = originalName.split(/[\\/]/).pop() ?? '';
  const safe = base.replace(/[^a-zA-Z0-9.\-_]/g, '_').slice(0, 100);
  return safe || 'file';
}

// The private prefix a staff upload is written to first (it does not start with "media", so the public address does
// not serve it). It is NOT in the public allow-list of storage-prefixes.ts, so it lives in the private bucket.
export const PRIVATE_ADMIN_MEDIA_PREFIX = 'private-admin-media';

const GIF_EXT = 'gif';

// The key's last segment is the sanitised original name with its extension replaced by the one for the type the file
// REALLY is, so a name that claims one type for another type's bytes never reaches the store.
function buildMediaKeys(uploaderId: string, originalName: string, ext: string): { privateKey: string; publicKey: string } {
  const base = sanitizeFileNameSegment(originalName).replace(/\.[A-Za-z0-9]{1,8}$/, '') || 'file';
  const leaf = `${randomUUID()}-${base}.${ext}`;
  return {
    privateKey: `${PRIVATE_ADMIN_MEDIA_PREFIX}/${uploaderId}/${leaf}`,
    publicKey: `${PUBLIC_ADMIN_MEDIA_PREFIX}/${uploaderId}/${leaf}`,
  };
}

/** The real type of a file from its first bytes: a post type (JPEG, PNG, WebP, MP4, MOV, WebM) or GIF (staff library only). */
function detectAdminMedia(head: Buffer): { kind: PostMediaKind; contentType: PostMediaContentType | 'image/gif'; ext: string } | null {
  if (head.length >= 6 && /^GIF8[79]a$/.test(head.subarray(0, 6).toString('ascii'))) {
    return { kind: 'image', contentType: 'image/gif', ext: GIF_EXT };
  }
  const detected = detectPostMedia(head);
  return detected ? { kind: detected.kind, contentType: detected.contentType, ext: POST_MEDIA_EXT_BY_TYPE[detected.contentType] } : null;
}

function deriveMediaType(mimetype: string): MediaType {
  return mimetype.startsWith('image/') ? 'image' : 'video';
}

// Build Plan Section 4.8 (Admin Service) — Media library. See
// README.md for the full endpoint table, the StorageService abstraction
// this depends on, and every Decision Log candidate this module surfaces
// (the storage-provider choice itself; GET /admin/media beyond Section
// 4.8's literal upload-only line; MediaAsset.key).
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly storage: DirectUploadStorageService,
    private readonly prisma: PrismaService,
    private readonly processor: MediaProcessor,
    private readonly postMediaConfig: PostMediaConfig,
  ) {}

  // POST /admin/media/upload (AdminRolesGuard('editor', 'superadmin')).
  // `uploaderId` comes from the caller's own verified access token
  // (@CurrentAdmin()), never the body — same discipline as
  // CreateArticleDto.authorAdminId / CreateTeamDto.createdById.
  //
  // Validation order, deliberately: (1) a file was actually attached —
  // FileInterceptor makes `file` optional at the type level even on a
  // required upload, since a caller can submit the multipart request
  // with no file part at all; (2) the file's own reported MIME type is
  // on the allow-list — checked BEFORE calling out to storage, so a
  // rejected file never reaches a real (or real-503) network call.
  // File-size enforcement happens one layer up, inside multer itself
  // (FileInterceptor's own `limits.fileSize`, see
  // admin-media.controller.ts) — NestJS already converts that into a
  // clean 413 before this method ever runs, so no redundant size check
  // is repeated here.
  async uploadMedia(uploaderId: string, file: UploadedMediaFile | undefined): Promise<MediaListItem> {
    if (!file) {
      throw new BadRequestException('No file was attached to this upload.');
    }
    if (!MEDIA_ALLOWED_MIME_TYPES.includes(file.mimetype as MediaAllowedMimeType)) {
      throw new BadRequestException(
        `Unsupported file type: ${file.mimetype}. Allowed types are JPEG/PNG/GIF/WEBP images and MP4/MOV/WEBM video.`,
      );
    }

    // The same checks and the same re-encode as a member's upload (post-media), then the same private-then-public
    // flow: the file is read from its first bytes (the type the client states is only a hint and is never what is
    // stored), cleaned by a full re-encode with no metadata, written to a PRIVATE key, copied to the public key and
    // verified, and only then recorded. Staff uploads are not sent to the automatic moderation check.
    const declaredKind = deriveMediaType(file.mimetype);
    const dir = await mkdtemp(path.join(tmpdir(), 'admin-media-'));
    let privateKey: string | null = null;
    let publicKey: string | null = null;
    try {
      const source = path.join(dir, 'source');
      await writeFile(source, file.buffer);
      const detected = detectAdminMedia(file.buffer.subarray(0, 64));
      if (!detected || detected.kind !== declaredKind) {
        throw new BadRequestException("That file isn't a supported picture or video.");
      }

      const keys = buildMediaKeys(uploaderId, file.originalname, detected.ext);
      privateKey = keys.privateKey;
      publicKey = keys.publicKey;
      let size: number;
      try {
        if (detected.kind === 'image') {
          const clean = await this.processor.sanitizeImage(source, detected.contentType as SanitizableImageType);
          size = clean.buffer.length;
          await this.storage.upload(clean.buffer, privateKey, clean.contentType);
        } else {
          // Fails closed (503, nothing stored) when ffmpeg/ffprobe are missing.
          await this.processor.assertVideoToolsAvailable();
          const probe = await this.processor.probeVideo(source);
          if (!probe.hasVideoStream || probe.durationSeconds <= 0) throw new UnprocessableMediaError('No video stream');
          const maxSeconds = this.postMediaConfig.limits.videoMaxSeconds;
          if (probe.durationSeconds > maxSeconds) {
            throw new BadRequestException(`Videos can be up to ${maxSeconds} seconds long.`);
          }
          const stripped = path.join(dir, 'stripped');
          await this.processor.stripVideo(source, stripped, detected.contentType as PostMediaContentType);
          size = (await stat(stripped)).size;
          await this.storage.uploadFile(stripped, privateKey, detected.contentType);
        }
      } catch (err) {
        if (err instanceof ProcessingTimeoutError) {
          throw new BadRequestException('That video took too long to process. Please try a shorter or smaller one.');
        }
        if (err instanceof UnprocessableMediaError) {
          throw new BadRequestException("That file couldn't be read as a picture or video.");
        }
        throw err;
      }

      // Publish: copy private -> public, verify the copy, then drop the private original.
      await this.publish(privateKey, publicKey, detected.contentType, size);
      const url = this.storage.publicUrlFor(publicKey);
      try {
        return await this.prisma.mediaAsset.create({
          data: { uploaderId, url, key: publicKey, type: detected.kind, size },
          select: MEDIA_LIST_SELECT,
        });
      } catch (err) {
        await this.deleteQuietly(publicKey);
        throw err;
      }
    } finally {
      if (privateKey) await this.deleteQuietly(privateKey);
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  private async publish(privateKey: string, publicKey: string, contentType: string, size: number): Promise<void> {
    await this.storage.copyObject(privateKey, publicKey, contentType);
    const copy = await this.storage.head(publicKey);
    if (!copy || copy.size !== size) {
      await this.deleteQuietly(publicKey);
      throw new Error('The public copy of an uploaded file does not match the original');
    }
  }

  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (err) {
      this.logger.warn(`Could not delete ${key} (${err instanceof Error ? err.message : String(err)}).`);
    }
  }

  // GET /admin/media (AdminRolesGuard('editor', 'superadmin') — see
  // README.md's "who may view" section). Keyset-paginated, newest-first,
  // one optional exact-match `type` filter.
  async listMedia(query: ListMediaQueryDto): Promise<MediaListPage> {
    const limit = Math.min(query.limit ?? MEDIA_DEFAULT_PAGE_SIZE, MEDIA_MAX_PAGE_SIZE);

    const conditions: Prisma.MediaAssetWhereInput[] = [];
    if (query.type) {
      conditions.push({ type: query.type });
    }
    if (query.cursor) {
      const cursor = decodeMediaCursor(query.cursor);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }

    const where: Prisma.MediaAssetWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const rows = await this.prisma.mediaAsset.findMany({
      where,
      select: MEDIA_LIST_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeMediaCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items, nextCursor };
  }

  // GET /admin/media/:id (AdminRolesGuard('editor', 'superadmin') — same
  // class-level guard as list/upload). The single-resource fetch that
  // used to not exist anywhere — MediaPreviewPage.tsx previously worked
  // around this via a router-state handoff plus a bounded
  // findMediaById() re-list-and-search fallback (see README.md's own
  // "What this PR does NOT do" entry, now superseded). A non-existent id
  // is a genuine 404, same as ModerationService.getReportById /
  // GrassrootsService.getTeamById's own precedent for this shape of gap —
  // no additional gate beyond existence, unlike a Report's
  // concernsMinor/child-safety-vetting check: MediaAsset carries no
  // analogous restricted-content concept.
  async getMediaById(id: string): Promise<MediaListItem> {
    const media = await this.prisma.mediaAsset.findUnique({ where: { id }, select: MEDIA_LIST_SELECT });
    if (!media) {
      throw new NotFoundException('Media not found');
    }
    return media;
  }
}
