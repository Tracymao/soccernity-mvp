import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { MediaProcessor } from './media-processor';
import { MODERATION_MAX_IMAGE_BYTES, MediaModerationClient } from './media-moderation-client';
import { AUTO_REJECTION_REASON, ModerationLabel, decideModeration, sampleFrameTimes } from './media-moderation-decision.util';
import { POST_MEDIA_DEFAULTS, PostMediaConfig } from './post-media.config';
import { writeDecisionNotification } from './post-media-decision.service';
import { GuardianSecurityNoticeService } from '../guardian-security-notice/guardian-security-notice.service';
import { POST_NOT_REMOVED_BY_MODERATION, PostMediaObjectsService } from './post-media-objects.service';
import { PostMediaService } from './post-media.service';

// backend/w14-post-media-pipeline (B-036; Decision Log #419 item 4). The automatic check, run in the
// background by a sweep (like the other lifecycle sweeps) after an upload is confirmed:
//
//   images  -> Amazon Rekognition DetectModerationLabels (an image over the API's byte limit is
//              downscaled for the CHECK ONLY; the stored file is untouched)
//   videos  -> sampled into frames (interval and maximum count in configuration); every frame is checked
//
// Three outcomes from configuration thresholds (stricter for a minor uploader):
//   every label on every frame below the pass threshold  -> approved   (decisionSource 'auto')
//   a reject category at or above the reject threshold   -> rejected   (decisionSource 'auto', generic reason)
//   anything between                                     -> stays pending, for the moderator queue
//
// NOTHING IS EVER APPROVED BY DEFAULT. If Rekognition is not configured the sweep does not run the
// check at all and the rows stay queued (pending); if a check throws, the row is retried with back-off
// and, after the configured attempts, is left pending ('gave_up') for a moderator. A decision is only
// written if nobody (a moderator) decided first.
//
// backend/media-privacy-vetting-followups (B-257; Decision Log #430 item 2). The check reads the file from the
// PRIVATE prefix. An automatic APPROVAL first copies the file to the public prefix and verifies the copy
// (post-media-objects.service.ts); if that fails the approval is NOT written, the failure is recorded like
// any other check failure (retried with back-off, then handed to a moderator), and nothing is public. An
// automatic rejection moves nothing: the file is already private and stays there.

export type CheckOutcome = 'approved' | 'rejected' | 'pending' | 'retry' | 'gave_up' | 'skipped';

// Exported so the avatar/cover check (users/profile-image-check.service.ts) backs off by the same schedule.
export const CHECK_BACKOFF_BASE_MS = 60_000;
export const CHECK_BACKOFF_MAX_MS = 60 * 60_000;

@Injectable()
export class MediaCheckService {
  private readonly logger = new Logger(MediaCheckService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DirectUploadStorageService,
    private readonly processor: MediaProcessor,
    private readonly moderation: MediaModerationClient,
    private readonly config: PostMediaConfig,
    private readonly objects: PostMediaObjectsService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // B-279 (Decision Log #456 A): an AUTOMATIC rejection of a minor's file (image screening) is a platform
    // action, so the minor's guardian is told the kind of action (never the labels or reason). Optional only so
    // a spec that builds this service without it keeps its shape; PostMediaModule always provides it.
    @Optional() private readonly guardianNotices?: GuardianSecurityNoticeService,
  ) {}

  /**
   * One pass: claims up to a batch of due rows and checks each. Does nothing when the moderation client is
   * not configured (the rows simply wait). Returns the outcomes, for tests and the log line.
   */
  async runDueChecks(now: Date = this.clock.now()): Promise<{ checked: number; outcomes: Record<string, number> }> {
    if (!this.moderation.isConfigured) {
      // Nothing is ever approved by default, and a row that is never checked would never reach a human.
      // After a configured wait, hand the unchecked rows to the moderator queue (B-037).
      await this.sendUncheckedToReview(now);
      return { checked: 0, outcomes: {} };
    }

    const due = await this.prisma.postMedia.findMany({
      where: {
        uploadState: 'ready',
        status: 'pending',
        decisionSource: null,
        OR: [
          { checkState: 'queued', checkNextAt: { lte: now } },
          { checkState: 'checking', checkLeaseUntil: { lt: now } },
        ],
      },
      select: { id: true },
      orderBy: { sequence: 'asc' },
      take: this.config.checkBatchSize,
    });

    const outcomes: Record<string, number> = {};
    for (const { id } of due) {
      const outcome = await this.checkOne(id, now);
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    }
    return { checked: due.length, outcomes };
  }

  /** Unconfigured check: ready, pending, undecided, never-queued-for-review rows older than the wait go to the queue. */
  private async sendUncheckedToReview(now: Date): Promise<void> {
    const waitMs = this.config.uncheckedToReviewAfterMinutes * 60_000;
    await this.prisma.postMedia.updateMany({
      where: {
        uploadState: 'ready',
        status: 'pending',
        decisionSource: null,
        reviewEnteredAt: null,
        confirmedAt: { lte: new Date(now.getTime() - waitMs) },
      },
      data: { reviewEnteredAt: now, reviewEntrySource: 'auto_check' },
    });
  }

  /** Claims and checks one row. Safe to call concurrently from several workers: only one wins the claim. */
  async checkOne(id: string, now: Date = this.clock.now()): Promise<CheckOutcome> {
    const lease = new Date(now.getTime() + POST_MEDIA_DEFAULTS.checkLeaseSeconds * 1000);
    const claimed = await this.prisma.postMedia.updateMany({
      where: {
        id,
        uploadState: 'ready',
        status: 'pending',
        decisionSource: null,
        OR: [
          { checkState: 'queued', checkNextAt: { lte: now } },
          { checkState: 'checking', checkLeaseUntil: { lt: now } },
        ],
      },
      data: { checkState: 'checking', checkLeaseUntil: lease },
    });
    if (claimed.count === 0) return 'skipped';

    const row = await this.prisma.postMedia.findUnique({
      where: { id },
      select: {
        id: true,
        uploaderId: true,
        kind: true,
        contentType: true,
        privateKey: true,
        publicKey: true,
        publishedAt: true,
        durationSeconds: true,
        // The seed of the frame schedule (a re-check of the same file takes the same frames).
        contentHash: true,
        checkAttempts: true,
        uploader: { select: { isMinor: true } },
        // sprint-6/remove-keeps-hash (#916): a file its uploader removed while it was held is never published.
        removedByUserAt: true,
        // B-296: whether the post is removed by moderation decides whether an approved file may go public.
        post: { select: { removedByModerationAt: true } },
      },
    });

    // The post (and so this row) can be deleted between the claim and this read.
    if (!row) return 'skipped';

    try {
      const decision = await this.evaluate(row);
      return await this.apply(row, decision, now);
    } catch (err) {
      return this.recordFailure(id, row.checkAttempts, err, now);
    }
  }

  private async evaluate(row: {
    id: string;
    kind: string;
    contentHash: string | null;
    privateKey: string | null;
    durationSeconds: number | null;
    uploader: { isMinor: boolean };
  }): Promise<{ outcome: 'approved' | 'rejected' | 'pending'; categories: string[] }> {
    if (!row.privateKey) throw new Error('The stored file is missing');

    const dir = await mkdtemp(path.join(tmpdir(), 'media-check-'));
    try {
      const source = path.join(dir, 'source');
      await this.storage.downloadToFile(row.privateKey, source);

      let images: Buffer[];
      if (row.kind === 'image') {
        images = [await readFile(source)];
      } else {
        await this.processor.assertVideoToolsAvailable();
        const sampling = this.config.videoSampling;
        // The frames are chosen from the duration measured by decoding the stored file, not the duration the file
        // (or the row) states, and from a schedule that varies per file but is stable for the same file.
        const measured = await this.processor.measureDecodedDuration(source);
        const times = sampleFrameTimes(measured, sampling.intervalSeconds, sampling.maxFrames, row.contentHash ?? row.id);
        images = await this.processor.extractFrames(source, times);
      }
      return await this.moderateImages(images, row.uploader.isMinor);
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /**
   * The automatic check for ONE stored image at `key`, for callers other than post media (the avatar and cover
   * check, B-036): reads the file from storage, runs the SAME moderation steps and thresholds a post image gets
   * (stricter for a minor), and returns the decision. Throws on any failure (the caller decides what a failure
   * means); never writes anything.
   */
  async checkStoredImage(
    key: string,
    uploaderIsMinor: boolean,
  ): Promise<{ outcome: 'approved' | 'rejected' | 'pending'; categories: string[] }> {
    const dir = await mkdtemp(path.join(tmpdir(), 'media-check-'));
    try {
      const source = path.join(dir, 'source');
      await this.storage.downloadToFile(key, source);
      return await this.moderateImages([await readFile(source)], uploaderIsMinor);
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Frames in, decision out: shrink for the API limit, detect labels, apply the thresholds. Shared by post media and profile pictures. */
  private async moderateImages(
    images: Buffer[],
    uploaderIsMinor: boolean,
  ): Promise<{ outcome: 'approved' | 'rejected' | 'pending'; categories: string[] }> {
    const thresholds = this.config.thresholdsFor(uploaderIsMinor);
    // Ask Rekognition for labels down to the LOWER of the two thresholds, or a label that should have
    // kept the file out of auto-approval would never be returned.
    const minConfidence = Math.min(thresholds.pass, thresholds.reject);
    const frames: ModerationLabel[][] = [];
    for (const image of images) {
      const forApi = await this.processor.shrinkForModeration(image, MODERATION_MAX_IMAGE_BYTES);
      frames.push(await this.moderation.detectModerationLabels(forApi, minConfidence));
    }
    return decideModeration(frames, thresholds);
  }

  /**
   * Writes the outcome, but only if no moderator decided while the check ran. An automatic approval or
   * rejection writes the uploader's Notification in the SAME transaction (B-037); an uncertain result enters
   * the moderator queue.
   */
  private async apply(
    row: {
      id: string;
      uploaderId: string;
      contentType: string | null;
      privateKey: string | null;
      publicKey: string | null;
      publishedAt: Date | null;
      removedByUserAt?: Date | null;
      post?: { removedByModerationAt: Date | null } | null;
    },
    decision: { outcome: 'approved' | 'rejected' | 'pending'; categories: string[] },
    now: Date,
  ): Promise<CheckOutcome> {
    const { id, uploaderId } = row;
    const labels = decision.categories as unknown as Prisma.InputJsonValue;
    const guard = { id, status: 'pending', decisionSource: null } as const;
    const done = { checkState: 'done', checkedAt: now, checkLeaseUntil: null, checkError: null, checkLabels: labels };

    if (decision.outcome === 'approved' || decision.outcome === 'rejected') {
      const outcome = decision.outcome;
      // FAIL CLOSED: an approval publishes the file first. If the copy fails this throws, checkOne records
      // it as a check failure, and the item stays pending and private.
      // B-296 (Decision Log #484): a file whose post is removed by moderation is approved but NOT published: no
      // public copy is made and it stays private (republishForPost / the reconciler publishes it if the removal is
      // overturned). The write that records publication carries the post-not-removed condition IN ITS WHERE, so a
      // removal landing after this check cannot be missed; that write then matches nothing and the approval is
      // written without publishing.
      // sprint-6/remove-keeps-hash (#916): nor is a file the uploader removed while it was held (it is deleted below).
      const removedByUser = !!row.removedByUserAt;
      const copied = outcome === 'approved' && !row.post?.removedByModerationAt && !removedByUser;
      if (copied) await this.objects.copyToPublic(row);
      let written: boolean;
      let published = false;
      try {
        written = await this.prisma.$transaction(async (tx) => {
          let count = 0;
          if (outcome === 'rejected') {
            count = (
              await tx.postMedia.updateMany({
                where: guard,
                data: { ...done, status: 'rejected', decisionSource: 'auto', decidedAt: now, rejectionReason: AUTO_REJECTION_REASON },
              })
            ).count;
          } else {
            const approvedData = { ...done, status: 'approved', decisionSource: 'auto', decidedAt: now } as const;
            if (copied) {
              count = (
                await tx.postMedia.updateMany({
                  where: { ...guard, ...POST_NOT_REMOVED_BY_MODERATION, removedByUserAt: null },
                  data: { ...approvedData, publishedAt: now },
                })
              ).count;
              published = count === 1;
            }
            if (count === 0) count = (await tx.postMedia.updateMany({ where: guard, data: approvedData })).count;
          }
          // No "approved" notice for a file the person removed (it is deleted straight after); a rejection is still told.
          if (count === 1 && !(removedByUser && outcome === 'approved')) await writeDecisionNotification(tx, uploaderId, id, outcome);
          return count === 1;
        });
      } catch (err) {
        if (copied && row.publicKey && !row.publishedAt) await this.objects.discardUnrecordedCopy(id, row.publicKey);
        throw err;
      }
      if (outcome === 'rejected' && written) this.guardianNotices?.notifyInBackground(uploaderId, 'media_not_approved');
      if (outcome === 'approved') {
        if (written && published) await this.objects.finishPublish(id);
        else if (copied && row.publicKey && !row.publishedAt) await this.objects.discardUnrecordedCopy(id, row.publicKey);
      }
      // sprint-6/remove-keeps-hash (#916): a decided file its uploader removed is deleted (approved) or reduced to its
      // hash record (rejected). Checked from the row, so it also covers a removal that landed during the check.
      // Never throws; reconcile() retries.
      if (written) await this.objects.finalizeRemoved(id);
      return written ? outcome : 'skipped';
    }
    // Between the thresholds: stays pending and enters the moderator queue.
    await this.prisma.postMedia.updateMany({
      where: guard,
      data: { ...done, reviewEnteredAt: now, reviewEntrySource: 'auto_check' },
    });
    return 'pending';
  }

  private async recordFailure(id: string, attemptsBefore: number, err: unknown, now: Date): Promise<CheckOutcome> {
    const attempts = attemptsBefore + 1;
    // Not `instanceof Error`: an error from another realm (or a vendor SDK) is still an error with a name.
    const name = (err as { name?: unknown } | null)?.name;
    const errorName = typeof name === 'string' && name.length > 0 ? name.slice(0, 80) : 'Error';
    this.logger.warn(`Media check ${id} failed (attempt ${attempts}): ${err instanceof Error ? err.message : String(err)}`);
    if (attempts >= this.config.checkMaxAttempts) {
      await this.prisma.postMedia.updateMany({
        where: { id, status: 'pending', decisionSource: null },
        data: {
          checkState: 'gave_up',
          checkAttempts: attempts,
          checkLeaseUntil: null,
          checkError: errorName,
          checkedAt: now,
          // Gave up: a person has to look at it (B-037).
          reviewEnteredAt: now,
          reviewEntrySource: 'auto_check',
        },
      });
      return 'gave_up';
    }
    const delay = Math.min(CHECK_BACKOFF_BASE_MS * 2 ** (attempts - 1), CHECK_BACKOFF_MAX_MS);
    await this.prisma.postMedia.updateMany({
      where: { id, status: 'pending', decisionSource: null },
      data: {
        checkState: 'queued',
        checkAttempts: attempts,
        checkNextAt: new Date(now.getTime() + delay),
        checkLeaseUntil: null,
        checkError: errorName,
      },
    });
    return 'retry';
  }
}

// The sweeps. Kept in their own provider so the services above stay free of scheduling concerns (and the
// e2e specs call the services directly with a fake clock, as the other lifecycle sweeps are tested).
@Injectable()
export class PostMediaSweepService {
  private readonly logger = new Logger(PostMediaSweepService.name);

  constructor(
    private readonly checks: MediaCheckService,
    private readonly media: PostMediaService,
    private readonly objects: PostMediaObjectsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async runChecks(): Promise<void> {
    try {
      const r = await this.checks.runDueChecks();
      if (r.checked > 0) this.logger.log(`Media check pass: ${JSON.stringify(r.outcomes)}`);
    } catch (err) {
      this.logger.error(`Media check pass failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Restores "a public object exists iff the item is approved and not held" after any failed move, and
   * deletes the private original of an approved item. Never touches a rejected item's private object.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async reconcileObjects(): Promise<void> {
    try {
      const r = await this.objects.reconcile();
      if (r.withdrawn + r.published + r.cleaned > 0) this.logger.log(`Media object reconcile: ${JSON.stringify(r)}`);
    } catch (err) {
      this.logger.error(`Media object reconcile failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Confirmed uploads never attached to a post are removed after POST_MEDIA_UNATTACHED_MAX_AGE_DAYS (7). */
  @Cron(CronExpression.EVERY_HOUR)
  async purgeUnattached(): Promise<void> {
    try {
      const r = await this.media.purgeUnattached();
      if (r.purged > 0 || r.failed > 0 || r.heldBack > 0) {
        this.logger.log(`Unattached upload purge: removed ${r.purged}, failed ${r.failed}, held back ${r.heldBack}.`);
      }
    } catch (err) {
      this.logger.error(`Unattached upload purge failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async purgeQuarantine(): Promise<void> {
    try {
      const r = await this.media.purgeQuarantine();
      if (r.purged > 0) this.logger.log(`Quarantine purge removed ${r.purged} object(s).`);
    } catch (err) {
      this.logger.error(`Quarantine purge failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
