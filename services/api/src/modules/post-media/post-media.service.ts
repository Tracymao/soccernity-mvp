import { Inject, Injectable, Logger, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { mkdtemp, open, rm, stat } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService, StorageObjectChangedError } from '../../storage/direct-upload-storage.service';
import { CreateUploadDto } from './dto/create-upload.dto';
import { MediaProcessor, ProcessingTimeoutError, UnprocessableMediaError } from './media-processor';
import { AttemptTicket, MediaUploadLimiter } from './media-upload-limiter.service';
import {
  POST_MEDIA_EXT_BY_TYPE,
  POST_MEDIA_KIND_BY_TYPE,
  PostMediaContentType,
  PostMediaKind,
  detectPostMedia,
  isHeicContentType,
  isPostMediaContentType,
  looksLikeHeic,
} from './media-signature.util';
import { PostMediaConfig } from './post-media.config';
import { deletableKeys, deleteStoredObjects, evidenceKeyOf, HASH_RECORD_CLEARED, keysToDeleteNow } from './post-media-cleanup.util';
import { partitionEvidence, suspectedMediaUnderProtection } from './rejected-media-evidence.util';
import { PRIVATE_PREFIX, PUBLIC_PREFIX, privateKeyFor, publicKeyFor } from './post-media-objects.service';
import {
  DUPLICATE_HELD_MESSAGE,
  DUPLICATE_REJECTED_MESSAGE,
  HEIC_NOT_SUPPORTED_MESSAGE,
  POST_MEDIA_CODES,   UPLOADS_UNAVAILABLE_MESSAGE,
  postMediaError,
} from './post-media.errors';

// backend/w14-post-media-pipeline (B-041; Decision Log #419). The upload half of the pipeline:
//
//   POST   /media/uploads             a one-time link into the QUARANTINE prefix (limits from configuration)
//   POST   /media/uploads/:id/confirm the server reads the object, checks magic bytes, size and (video)
//                                     duration, STRIPS metadata, writes to the PRIVATE prefix, deletes the
//                                     quarantined original, and queues the automatic check (the file reaches
//                                     the PUBLIC prefix only when it is approved: post-media-objects.service.ts)
//   GET    /media/uploads/:id         the uploader's own view of one upload (status, reason, url)
//   DELETE /media/uploads/:id         remove an upload (and its files) the uploader no longer wants
//
// An upload is 'pending' and invisible to everyone but its uploader until approved; nothing here ever
// approves anything (media-check.service.ts and, later, a moderator do).

export const QUARANTINE_PREFIX = 'quarantine';
export { PRIVATE_PREFIX, PUBLIC_PREFIX };
const PROCESSING_LEASE_MS = 10 * 60 * 1000;
const SIGNATURE_BYTES = 64;

/** What the uploader sees of one upload. Never the check labels, never anyone else's upload. */
export interface PostMediaView {
  id: string;
  kind: PostMediaKind;
  /** 'awaiting_upload' | 'processing' | 'ready' */
  uploadState: string;
  /** 'pending' | 'approved' | 'rejected'. 'pending' once ready means "under review". */
  status: string;
  rejectionReason: string | null;
  /**
   * The file's PUBLIC URL once ready, else null. Only ever returned to the uploader. It points at the
   * public prefix, where the file exists only after approval, so it is not fetchable while the file is under
   * review or rejected: use viewUrl to see the file now.
   */
  url: string | null;
  /**
   * A SHORT-LIVED signed link to the file's current location (private while under review or rejected,
   * public once approved) so the uploader can see their own file. Never stored, never returned to anyone
   * else; null when storage is unavailable or the file is not ready.
   */
  viewUrl: string | null;
  viewUrlExpiresAt: Date | null;
  contentType: string | null;
  byteSize: number | null;
  durationSeconds: number | null;
  postId: string | null;
  createdAt: Date;
}

export interface UploadLink {
  id: string;
  uploadUrl: string;
  uploadMethod: 'PUT';
  uploadHeaders: Record<string, string>;
  expiresAt: Date;
  maxBytes: number;
}

const VIEW_SELECT = {
  id: true,
  kind: true,
  uploadState: true,
  status: true,
  rejectionReason: true,
  publicUrl: true,
  publicKey: true,
  privateKey: true,
  publishedAt: true,
  contentType: true,
  byteSize: true,
  durationSeconds: true,
  postId: true,
  createdAt: true,
} as const;

interface ViewRow {
  id: string;
  kind: string;
  uploadState: string;
  status: string;
  rejectionReason: string | null;
  publicUrl: string | null;
  publicKey: string | null;
  privateKey: string | null;
  publishedAt: Date | null;
  contentType: string | null;
  byteSize: number | null;
  durationSeconds: number | null;
  postId: string | null;
  createdAt: Date;
}

/** Where the file is right now: the public object once published, else the private one. */
export function currentObjectKey(row: { publishedAt: Date | null; publicKey: string | null; privateKey: string | null }): string | null {
  return row.publishedAt && row.publicKey ? row.publicKey : row.privateKey;
}

function toView(row: ViewRow, viewUrl: string | null, viewUrlExpiresAt: Date | null): PostMediaView {
  return {
    id: row.id,
    kind: row.kind as PostMediaKind,
    uploadState: row.uploadState,
    status: row.status,
    rejectionReason: row.rejectionReason,
    url: row.uploadState === 'ready' ? row.publicUrl : null,
    viewUrl,
    viewUrlExpiresAt,
    contentType: row.contentType,
    byteSize: row.byteSize,
    durationSeconds: row.durationSeconds,
    postId: row.postId,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PostMediaService {
  private readonly logger = new Logger(PostMediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DirectUploadStorageService,
    private readonly processor: MediaProcessor,
    private readonly config: PostMediaConfig,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // The per-account upload, confirm and video limits (Redis). Optional only so a spec that builds this service
    // without it keeps its shape; PostMediaModule always provides it.
    @Optional() private readonly limiter?: MediaUploadLimiter,
  ) {}

  // ---- POST /media/uploads ----------------------------------------------------------------------

  async createUpload(userId: string, dto: CreateUploadDto): Promise<UploadLink> {
    if (isHeicContentType(dto.contentType)) {
      throw postMediaError(400, POST_MEDIA_CODES.heicNotSupported, HEIC_NOT_SUPPORTED_MESSAGE);
    }
    if (!isPostMediaContentType(dto.contentType)) {
      throw postMediaError(400, POST_MEDIA_CODES.unsupportedFile, 'Please choose a JPEG, PNG or WebP picture, or an MP4, WebM or MOV video.');
    }
    const kind = POST_MEDIA_KIND_BY_TYPE[dto.contentType];
    const limits = this.config.limits;
    const maxBytes = kind === 'image' ? limits.imageMaxBytes : limits.videoMaxBytes;
    if (dto.size > maxBytes) {
      throw postMediaError(
        400,
        POST_MEDIA_CODES.fileTooLarge,
        `That file is too large. ${kind === 'image' ? 'Pictures' : 'Videos'} can be up to ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
      );
    }
    // Fail closed BEFORE issuing a link: a video is never accepted on a host that cannot strip it.
    if (kind === 'video') await this.processor.assertVideoToolsAvailable();

    const now = this.clock.now();
    // The attempt is counted here, once, and stays counted whatever becomes of the upload afterwards (a discarded,
    // removed or never-used upload does not give the slot back). Only a failure to issue a link at all does.
    const ticket = await this.reserveUploadAttempt(userId, now);

    const id = randomUUID();
    const quarantineKey = `${QUARANTINE_PREFIX}/${userId}/${id}`;
    const ttl = this.config.uploadLinkTtlSeconds;
    let link: { url: string; headers: Record<string, string> };
    try {
      link = await this.storage.createUploadUrl(quarantineKey, dto.contentType, dto.size, ttl);
    } catch (err) {
      await this.releaseUploadAttempt(userId, ticket);
      if (err instanceof ServiceUnavailableException) {
        this.logger.warn(`Upload link refused (storage unavailable): ${err.message}`);
        throw postMediaError(503, 'uploads_unavailable', UPLOADS_UNAVAILABLE_MESSAGE);
      }
      throw err;
    }

    try {
      await this.prisma.postMedia.create({
        data: {
          id,
          uploaderId: userId,
          kind,
          declaredContentType: dto.contentType,
          declaredSize: dto.size,
          quarantineKey,
          // From the app clock (not the database's now()) so the 24 h purge is measured on the same clock the
          // e2e suite can drive.
          createdAt: now,
        },
      });
    } catch (err) {
      await this.releaseUploadAttempt(userId, ticket);
      throw err;
    }
    return {
      id,
      uploadUrl: link.url,
      uploadMethod: 'PUT',
      uploadHeaders: link.headers,
      expiresAt: new Date(now.getTime() + ttl * 1000),
      maxBytes,
    };
  }

  /** A short-lived signed link to the file's current object, or null (not ready, or storage unavailable). */
  private async signedView(row: ViewRow): Promise<{ viewUrl: string | null; viewUrlExpiresAt: Date | null }> {
    const key = row.uploadState === 'ready' ? currentObjectKey(row) : null;
    if (!key) return { viewUrl: null, viewUrlExpiresAt: null };
    const ttl = this.config.viewUrlTtlSeconds;
    try {
      const viewUrl = await this.storage.createDownloadUrl(key, ttl);
      return { viewUrl, viewUrlExpiresAt: new Date(this.clock.now().getTime() + ttl * 1000) };
    } catch (err) {
      if (err instanceof ServiceUnavailableException) return { viewUrl: null, viewUrlExpiresAt: null };
      throw err;
    }
  }

  private async view(row: ViewRow): Promise<PostMediaView> {
    const { viewUrl, viewUrlExpiresAt } = await this.signedView(row);
    return toView(row, viewUrl, viewUrlExpiresAt);
  }

  /**
   * Per-user throttle: at most N upload ATTEMPTS in the window (configuration). The count is kept apart from the
   * upload rows (media-upload-limiter.service.ts), so discarding, removing or purging an upload never undoes it.
   */
  private async reserveUploadAttempt(userId: string, now: Date): Promise<AttemptTicket | null> {
    if (!this.limiter) return null;
    const { max, windowSeconds } = this.config.uploadRateLimit;
    const ticket = await this.limiter.reserveAttempt(userId, now, max, windowSeconds);
    if (!ticket) {
      throw postMediaError(429, POST_MEDIA_CODES.uploadRateLimited, 'You have started a lot of uploads recently. Please try again later.');
    }
    return ticket;
  }

  private async releaseUploadAttempt(userId: string, ticket: AttemptTicket | null): Promise<void> {
    if (this.limiter && ticket) await this.limiter.releaseAttempt(userId, ticket);
  }

  // ---- POST /media/uploads/:id/confirm -----------------------------------------------------------

  async confirmUpload(userId: string, id: string): Promise<PostMediaView> {
    const row = await this.prisma.postMedia.findFirst({ where: { id, uploaderId: userId, removedByUserAt: null } });
    if (!row) throw new NotFoundException('Upload not found');
    if (row.uploadState === 'ready') return this.view(row);
    if (!row.quarantineKey) throw postMediaError(409, POST_MEDIA_CODES.uploadNotReceived, 'That upload is no longer available. Please start again.');

    const now = this.clock.now();
    const claim = await this.prisma.postMedia.updateMany({
      where: {
        id,
        OR: [{ uploadState: 'awaiting_upload' }, { uploadState: 'processing', processingUntil: { lt: now } }],
      },
      data: { uploadState: 'processing', processingUntil: new Date(now.getTime() + PROCESSING_LEASE_MS) },
    });
    if (claim.count === 0) {
      const again = await this.prisma.postMedia.findFirst({ where: { id, uploaderId: userId, removedByUserAt: null } });
      if (again?.uploadState === 'ready') return this.view(again);
      throw postMediaError(409, POST_MEDIA_CODES.uploadInProgress, 'That upload is already being processed.');
    }

    let slot: AttemptTicket | null = null;
    let dir: string | null = null;
    let finished = false;
    try {
      // At most N confirms running per account at the same time (default 1). The slot is leased for as long as the
      // claim is, so a process that dies cannot hold it any longer than it holds the claim.
      if (this.limiter) {
        slot = await this.limiter.reserveConfirm(userId, now, this.config.confirmConcurrency, PROCESSING_LEASE_MS);
        if (!slot) {
          throw postMediaError(429, POST_MEDIA_CODES.confirmBusy, 'Your previous upload is still being processed. Please wait a moment and try again.');
        }
      }
      dir = await mkdtemp(path.join(tmpdir(), 'post-media-'));
      const view = await this.processClaimed(row, dir);
      finished = true;
      return view;
    } finally {
      // A failure that is not a permanent rejection of the file (storage hiccup, missing video tools,
      // object not uploaded yet) hands the claim back so the client can simply confirm again.
      if (!finished) await this.releaseClaim(id);
      if (this.limiter && slot) await this.limiter.releaseConfirm(userId, slot);
      // The temp directory holds the download and any partly written output, so a run that was stopped part-way
      // leaves nothing behind.
      if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  private async releaseClaim(id: string): Promise<void> {
    await this.prisma.postMedia
      .updateMany({ where: { id, uploadState: 'processing' }, data: { uploadState: 'awaiting_upload', processingUntil: null } })
      .catch(() => undefined);
  }

  private async processClaimed(
    row: { id: string; uploaderId: string; kind: string; declaredContentType: string; declaredSize: number; quarantineKey: string | null },
    dir: string,
  ): Promise<PostMediaView> {
    const quarantineKey = row.quarantineKey as string;
    const kind = row.kind as PostMediaKind;
    const limits = this.config.limits;
    const maxBytes = kind === 'image' ? limits.imageMaxBytes : limits.videoMaxBytes;

    const head = await this.storage.head(quarantineKey);
    if (!head) {
      throw postMediaError(409, POST_MEDIA_CODES.uploadNotReceived, "We haven't received the file yet. Please upload it, then confirm.");
    }
    // The signed link pins the length; this is the authoritative re-check of what actually arrived.
    if (head.size !== row.declaredSize || head.size > maxBytes) {
      throw await this.discard(row.id, quarantineKey, postMediaError(400, POST_MEDIA_CODES.fileTooLarge, 'The uploaded file is not the size you declared or is too large.'));
    }

    const source = path.join(dir, 'source');
    try {
      // The read is tied to the exact object version that was measured above: if the object is written again between
      // the size check and the read, the store refuses and the upload is discarded, so the file that is verified,
      // checked and stored is the one that was measured.
      if (head.etag) await this.storage.downloadToFile(quarantineKey, source, { ifMatch: head.etag });
      else await this.storage.downloadToFile(quarantineKey, source);
    } catch (err) {
      if (err instanceof StorageObjectChangedError) {
        throw await this.discard(row.id, quarantineKey, postMediaError(400, POST_MEDIA_CODES.unsupportedFile, 'That file changed while it was being checked. Please choose it again.'));
      }
      throw err;
    }
    const head64 = await readHead(source);
    const detected = detectPostMedia(head64);
    if (!detected && looksLikeHeic(head64)) {
      // A HEIC still sent under another declared type: the same plain message, and the file is discarded.
      throw await this.discard(row.id, quarantineKey, postMediaError(400, POST_MEDIA_CODES.heicNotSupported, HEIC_NOT_SUPPORTED_MESSAGE));
    }
    if (!detected || detected.contentType !== row.declaredContentType || detected.kind !== kind) {
      throw await this.discard(row.id, quarantineKey, postMediaError(400, POST_MEDIA_CODES.unsupportedFile, "That file isn't a supported picture or video."));
    }

    // The processed file goes to the PRIVATE prefix. The public key and URL are only the file's future
    // public location (so a post can point at it): nothing exists there until the file is approved.
    const ext = POST_MEDIA_EXT_BY_TYPE[detected.contentType];
    const privateKey = privateKeyFor(row.uploaderId, row.id, ext);
    const publicKey = publicKeyFor(row.uploaderId, row.id, ext);
    const publicUrl = this.storage.publicUrlFor(publicKey);
    let byteSize: number;
    let contentHash: string;
    let durationSeconds: number | null = null;
    const contentType: PostMediaContentType = detected.contentType;

    try {
      if (kind === 'image') {
        const clean = await this.processor.sanitizeImage(source, contentType);
        byteSize = clean.buffer.length;
        contentHash = createHash('sha256').update(clean.buffer).digest('hex');
        await this.refuseSameUploaderDuplicate(row, contentHash, quarantineKey);
        await this.storage.upload(clean.buffer, privateKey, contentType);
      } else {
        // Fail closed (503, nothing stored) when ffmpeg/ffprobe are missing.
        await this.processor.assertVideoToolsAvailable();
        // At most N videos per account per hour reach ffmpeg (default 3). Counted when the run is about to start.
        // Not a discard: the file stays where it is and the same confirm works once the hour has room.
        if (this.limiter && !(await this.limiter.reserveVideo(row.uploaderId, this.clock.now(), this.config.videoConfirmsPerHour))) {
          throw postMediaError(429, POST_MEDIA_CODES.videoConfirmLimit, "You've uploaded several videos recently. Please try again a little later.");
        }
        const probe = await this.processor.probeVideo(source);
        if (!probe.hasVideoStream || probe.durationSeconds <= 0) {
          throw new UnprocessableMediaError('No video stream');
        }
        if (probe.durationSeconds > limits.videoMaxSeconds) {
          throw await this.discard(
            row.id,
            quarantineKey,
            postMediaError(400, POST_MEDIA_CODES.videoTooLong, `Videos can be up to ${limits.videoMaxSeconds} seconds long.`),
          );
        }
        durationSeconds = probe.durationSeconds;
        const stripped = path.join(dir, 'stripped');
        await this.processor.stripVideo(source, stripped, contentType);
        byteSize = (await stat(stripped)).size;
        contentHash = await sha256OfFile(stripped);
        await this.refuseSameUploaderDuplicate(row, contentHash, quarantineKey);
        await this.storage.uploadFile(stripped, privateKey, contentType);
      }
    } catch (err) {
      if (err instanceof ProcessingTimeoutError) {
        // The run was stopped at the time limit: its partial output sits in the temp directory, which the caller removes.
        this.logger.warn(`Video processing of ${row.id} stopped at the time limit.`);
        throw await this.discard(
          row.id,
          quarantineKey,
          postMediaError(400, POST_MEDIA_CODES.videoProcessingTimeout, 'That video took too long to process. Please try a shorter or smaller one.'),
        );
      }
      if (err instanceof UnprocessableMediaError) {
        throw await this.discard(row.id, quarantineKey, postMediaError(400, POST_MEDIA_CODES.unsupportedFile, "That file couldn't be read as a picture or video."));
      }
      throw err;
    }

    const now = this.clock.now();
    const done = await this.prisma.postMedia.updateMany({
      where: { id: row.id, uploadState: 'processing' },
      data: {
        uploadState: 'ready',
        processingUntil: null,
        publicKey,
        publicUrl,
        byteSize,
        contentType,
        contentHash,
        durationSeconds,
        confirmedAt: now,
        privateKey,
        // Queue the automatic check. Nothing is approved here.
        checkState: 'queued',
        checkNextAt: now,
      },
    });
    if (done.count === 0) {
      // Deleted (or finished by another confirm) while we worked: drop the object we just wrote.
      await deleteStoredObjects(this.storage, this.logger, [privateKey], `Confirm of ${row.id}`);
      throw postMediaError(409, POST_MEDIA_CODES.uploadInProgress, 'That upload changed while it was being processed.');
    }

    // The original (which may carry metadata) is deleted now; if that fails the key stays on the row and
    // the quarantine purge removes it within 24 hours.
    try {
      await this.storage.delete(quarantineKey);
      await this.prisma.postMedia.update({ where: { id: row.id }, data: { quarantineKey: null } });
    } catch (err) {
      this.logger.warn(`Quarantined original ${quarantineKey} not deleted yet (${err instanceof Error ? err.message : String(err)}); the purge will retry.`);
    }

    const fresh = await this.prisma.postMedia.findUniqueOrThrow({ where: { id: row.id }, select: VIEW_SELECT });
    return this.view(fresh);
  }

  /**
   * Repeat upload by the SAME uploader. If this uploader already has a media record with the same content hash
   * that is held (pending) or rejected, refuse at once with a distinct code: nothing is stored, the new row and
   * its quarantine original are discarded, and no moderator review item is created (the queue is only entered
   * after confirm succeeds). Scoped to `uploaderId` on purpose: no cross-user match and no shared list (that is
   * cross-user detection, gated by the B-206 counsel work). Approved matches are allowed. A held match wins over a
   * rejected one when both exist.
   *
   * sprint-6/remove-keeps-hash (#916): a row the uploader REMOVED still matches, on purpose, and gives the same
   * messages: a removed HELD file is still pending and ready, and a removed REJECTED file is the kept hash record
   * (status 'rejected', contentHash set). So this query deliberately has no removedByUserAt condition.
   */
  private async refuseSameUploaderDuplicate(
    row: { id: string; uploaderId: string },
    contentHash: string,
    quarantineKey: string,
  ): Promise<void> {
    const matches = await this.prisma.postMedia.findMany({
      where: {
        uploaderId: row.uploaderId,
        contentHash,
        id: { not: row.id },
        OR: [{ status: 'rejected' }, { status: 'pending', uploadState: 'ready' }],
      },
      select: { status: true },
      take: 10,
    });
    if (matches.length === 0) return;
    const held = matches.some((m) => m.status === 'pending');
    throw await this.discard(
      row.id,
      quarantineKey,
      held
        ? postMediaError(409, POST_MEDIA_CODES.duplicateHeld, DUPLICATE_HELD_MESSAGE)
        : postMediaError(409, POST_MEDIA_CODES.duplicateRejected, DUPLICATE_REJECTED_MESSAGE),
    );
  }

  /** A permanently invalid upload: the original and the row are removed. Returns the error to throw. */
  private async discard(id: string, quarantineKey: string, error: Error): Promise<Error> {
    await deleteStoredObjects(this.storage, this.logger, [quarantineKey], `Discard of ${id}`);
    await this.prisma.postMedia.deleteMany({ where: { id, uploadState: 'processing' } });
    return error;
  }

  // ---- GET / DELETE /media/uploads/:id -----------------------------------------------------------

  async getOwnUpload(userId: string, id: string): Promise<PostMediaView> {
    // A removed file (held, or kept as a hash record) is not the person's any more: the same 404 as a missing id (#916).
    const row = await this.prisma.postMedia.findFirst({ where: { id, uploaderId: userId, removedByUserAt: null }, select: VIEW_SELECT });
    if (!row) throw new NotFoundException('Upload not found');
    return this.view(row);
  }

  async deleteOwnUpload(userId: string, id: string): Promise<void> {
    const row = await this.prisma.postMedia.findFirst({
      // A file already removed (held, or kept as a hash record) is gone for the person: the same 404 (#916).
      where: { id, uploaderId: userId, removedByUserAt: null },
      select: {
        id: true,
        uploaderId: true,
        contentHash: true,
        uploadState: true,
        postId: true,
        publicUrl: true,
        status: true,
        publishedAt: true,
        publicKey: true,
        privateKey: true,
        quarantineKey: true,
      },
    });
    if (!row) throw new NotFoundException('Upload not found');
    if (row.uploadState === 'processing') {
      throw postMediaError(409, POST_MEDIA_CODES.uploadInProgress, 'That upload is being processed. Please try again in a moment.');
    }
    if (row.postId) {
      const entry = await this.prisma.contestEntry.findUnique({ where: { postId: row.postId }, select: { id: true } });
      if (entry) {
        throw postMediaError(409, POST_MEDIA_CODES.mediaInContestEntry, "A contest entry's file can't be removed.");
      }
      // R120: a competition entry's file likewise, whatever the competition's state (a moderator-removed
      // entry included).
      const competitionEntry = await this.prisma.competitionEntry.findUnique({
        where: { postId: row.postId },
        select: { id: true },
      });
      if (competitionEntry) {
        throw postMediaError(409, POST_MEDIA_CODES.mediaInCompetitionEntry, "A competition entry's file can't be removed.");
      }
    }
    // sprint-6/remove-keeps-hash (#916). A READY file that is held (pending) or rejected (and has a hash) is not
    // deleted: the row stays so the repeat check still catches the same file. Anything else is deleted as before.
    const keepsRow = row.uploadState === 'ready' && (row.status === 'pending' || (row.status === 'rejected' && !!row.contentHash));
    let keys: string[] = [];
    try {
      await this.prisma.$transaction(async (tx) => {
        if (row.postId && row.publicUrl) {
          await tx.$executeRaw`UPDATE "Post" SET "mediaUrls" = array_remove("mediaUrls", ${row.publicUrl}) WHERE "id" = ${row.postId}`;
        }
        if (!keepsRow) {
          await tx.postMedia.delete({ where: { id: row.id } });
          // B-283: a REJECTED file's private object is deleted too, unless the uploader is under an active hold or
          // the post has a report not yet closed; then a deferral record is written in this same transaction.
          keys = await keysToDeleteNow(tx, [row], this.clock.now());
          return;
        }
        const now = this.clock.now();
        if (row.status === 'pending') {
          // HELD: hidden from the person and detached from any post. The file, the row and the review item stay until
          // a moderator (or the automatic check) decides; PostMediaObjectsService.finalizeRemoved handles the decision.
          const hidden = await tx.postMedia.updateMany({
            where: { id: row.id, uploaderId: userId, status: 'pending', removedByUserAt: null },
            data: { removedByUserAt: now, postId: null },
          });
          if (hidden.count === 0) throw new RemoveRaceError();
          return;
        }
        // REJECTED: delete the stored objects, keep the row as the hash record. keysToDeleteNow applies the same
        // protection rule as before (hold, open report, suspected-illegal set-aside) and records a deferral for any
        // object it holds back, in this transaction, so clearing the keys on the row loses nothing.
        keys = await keysToDeleteNow(tx, [row], now);
        const kept = await tx.postMedia.updateMany({
          where: { id: row.id, uploaderId: userId, status: 'rejected', removedByUserAt: null },
          data: { ...HASH_RECORD_CLEARED, removedByUserAt: now },
        });
        if (kept.count === 0) throw new RemoveRaceError();
      });
    } catch (err) {
      // A moderator (or the check) decided the file between the read and the write: read it again and redo. The
      // status only moves forward, so this settles after one pass.
      if (err instanceof RemoveRaceError) return this.deleteOwnUpload(userId, id);
      throw err;
    }
    await deleteStoredObjects(this.storage, this.logger, keys, `Delete of upload ${row.id}`);
  }

  // ---- housekeeping ------------------------------------------------------------------------------

  /**
   * Removes quarantine objects older than the configured age (24 h). A link that was never used loses
   * its object and its row; a confirmed upload whose original could not be deleted at the time only loses
   * the original. Returns how many were handled.
   */
  async purgeQuarantine(now: Date = this.clock.now()): Promise<{ purged: number }> {
    const cutoff = new Date(now.getTime() - this.config.quarantineMaxAgeHours * 3600 * 1000);
    let purged = 0;
    // Rows left alone this run (a rejected file under the B-283 protection rule): excluded from the next batch
    // so the loop cannot spin on them, and picked up again by the next run.
    const heldBackIds: string[] = [];
    for (;;) {
      const batch = await this.prisma.postMedia.findMany({
        where: { quarantineKey: { not: null }, createdAt: { lt: cutoff }, id: { notIn: heldBackIds } },
        select: { id: true, quarantineKey: true, uploadState: true, uploaderId: true, postId: true, status: true, privateKey: true },
        take: 200,
        orderBy: { createdAt: 'asc' },
      });
      if (batch.length === 0) break;
      // B-206 (backend/suspected-illegal-imagery-path): a file set aside as suspected illegal imagery is never touched.
      const setAside = await suspectedMediaUnderProtection(
        this.prisma,
        batch.map((r) => r.id),
        now,
      );
      for (const r of batch) {
        if (setAside.has(r.id)) {
          heldBackIds.push(r.id);
          continue;
        }
        const key = r.quarantineKey as string;
        // B-283: when this row is a REJECTED file that is already processed, its private object goes with the
        // leftover original, unless the uploader is under an active hold or the post has a report not yet
        // closed (then the whole row is left for the next run).
        const evidence = r.uploadState === 'ready' ? evidenceKeyOf(r) : null;
        if (evidence) {
          const { protectedItems } = await partitionEvidence(
            this.prisma,
            [{ mediaId: r.id, uploaderId: r.uploaderId, postId: r.postId, key: evidence }],
            now,
          );
          if (protectedItems.length > 0) {
            heldBackIds.push(r.id);
            continue;
          }
        }
        try {
          await this.storage.delete(key);
          if (evidence) await this.storage.delete(evidence);
        } catch (err) {
          this.logger.warn(`Quarantine purge: media ${r.id} not fully deleted (${err instanceof Error ? err.message : String(err)}).`);
          return { purged }; // storage is down; stop and retry next run instead of spinning
        }
        if (r.uploadState === 'ready') {
          await this.prisma.postMedia.update({ where: { id: r.id }, data: { quarantineKey: null, ...(evidence ? { privateKey: null } : {}) } });
        } else {
          await this.prisma.postMedia.delete({ where: { id: r.id } });
        }
        purged += 1;
      }
      if (batch.length < 200) break;
    }
    return { purged };
  }

  /**
   * backend/media-privacy-vetting-followups (B-259; Decision Log #430 item 4). Removes confirmed uploads that
   * were never attached to a post once they are older than POST_MEDIA_UNATTACHED_MAX_AGE_DAYS (default 7):
   * the objects first, then the row. A deletion failure is logged and the row is left for the next run.
   *
   * backend/b283-delete-rejected-media (B-283; Decision Log #464): a REJECTED item is now purged too, its
   * private object included. The exception is the protection rule (rejected-media-evidence.util.ts): an
   * uploader under an active hold keeps the whole row and object, which the next run tries again. (An
   * unattached item has no post, so there is no report to check.)
   *
   * sprint-6/remove-keeps-hash (Decision Log #916): this is also the purge of the HASH RECORD a Remove of a rejected
   * file leaves behind (config POST_MEDIA_UNATTACHED_MAX_AGE_DAYS, default 7, counted from the Remove). A removed file
   * that is still held (pending) is never purged here; it waits for a moderator's decision.
   */
  async purgeUnattached(now: Date = this.clock.now()): Promise<{ purged: number; failed: number; heldBack: number }> {
    const cutoff = new Date(now.getTime() - this.config.unattachedMaxAgeDays * 24 * 3600 * 1000);
    const failedIds: string[] = [];
    const heldBackIds: string[] = [];
    let purged = 0;
    for (;;) {
      const batch = await this.prisma.postMedia.findMany({
        where: {
          uploadState: 'ready',
          postId: null,
          // sprint-6/remove-keeps-hash (#916). An ordinary unattached file is purged unattachedMaxAgeDays after it was
          // confirmed (unchanged). A file its uploader REMOVED is purged that many days after the Remove instead (so the
          // kept hash record always lasts the full period), and never while it is still HELD (pending): it waits for a
          // moderator.
          OR: [
            { removedByUserAt: null, confirmedAt: { lt: cutoff } },
            { removedByUserAt: { lt: cutoff }, status: { not: 'pending' } },
          ],
          id: { notIn: [...failedIds, ...heldBackIds] },
        },
        select: {
          id: true,
          uploaderId: true,
          postId: true,
          status: true,
          publishedAt: true,
          publicKey: true,
          privateKey: true,
          quarantineKey: true,
        },
        take: 200,
        orderBy: { confirmedAt: 'asc' },
      });
      if (batch.length === 0) break;
      const evidenceItems = batch.flatMap((r) => {
        const key = evidenceKeyOf(r);
        return key ? [{ mediaId: r.id, uploaderId: r.uploaderId, postId: r.postId, key }] : [];
      });
      const { protectedItems } = await partitionEvidence(this.prisma, evidenceItems, now);
      const protectedIds = new Set(protectedItems.map((i) => i.mediaId));
      // B-206: a set-aside file is held back whatever its keys are (the record protects every object it has).
      for (const id of await suspectedMediaUnderProtection(
        this.prisma,
        batch.map((r) => r.id),
        now,
      )) {
        protectedIds.add(id);
      }
      for (const r of batch) {
        if (protectedIds.has(r.id)) {
          heldBackIds.push(r.id);
          continue;
        }
        try {
          for (const key of [...deletableKeys(r), ...(evidenceKeyOf(r) ? [evidenceKeyOf(r) as string] : [])]) {
            await this.storage.delete(key);
          }
        } catch (err) {
          this.logger.warn(`Unattached purge: media ${r.id} not removed (${err instanceof Error ? err.message : String(err)}); will retry.`);
          failedIds.push(r.id);
          continue;
        }
        // Still unattached and in the status we read at the moment of the delete (a post may have claimed it, or
        // a moderator may have just rejected it: then the row stays and the next run handles it).
        const gone = await this.prisma.postMedia.deleteMany({ where: { id: r.id, postId: null, status: r.status } });
        purged += gone.count;
      }
      if (batch.length < 200) break;
    }
    return { purged, failed: failedIds.length, heldBack: heldBackIds.length };
  }
}

/** Thrown inside deleteOwnUpload's transaction when the file's status changed after it was read. */
class RemoveRaceError extends Error {}

async function sha256OfFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

async function readHead(filePath: string): Promise<Buffer> {
  const handle = await open(filePath, 'r');
  try {
    const buf = Buffer.alloc(SIGNATURE_BYTES);
    const { bytesRead } = await handle.read(buf, 0, SIGNATURE_BYTES, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}
