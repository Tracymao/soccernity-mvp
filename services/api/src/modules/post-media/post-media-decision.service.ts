import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import {
  POST_MEDIA_REJECTED_NOTIFICATION_TYPE,
} from './post-media-review.constants';
import { MEDIA_REVIEW_CODES, postMediaError } from './post-media.errors';
import { AUTO_REJECTION_REASON } from './media-moderation-decision.util';
import { POST_NOT_REMOVED_BY_MODERATION, PostMediaObjectsService } from './post-media-objects.service';
import { GuardianSecurityNoticeService } from '../guardian-security-notice/guardian-security-notice.service';

// backend/w15-media-review-queue (B-037; Decision Log #419 items 4 and 6). A MODERATOR's decision on one
// item. (The automatic check writes its own decisions in media-check.service.ts; both write the same
// uploader Notification through writeDecisionNotification below.)
//
// What a decision does, all in ONE transaction so the status, the reports and the notification cannot land
// apart:
//
//   approve  a pending item            -> approved (decisionSource 'moderator'); uploader notified "approved"
//            an approved, reported one -> KEPT: the reports are resolved and the hold lifted; the uploader is
//                                         NOT told (they never knew it was reported)
//   reject   a pending item, or an approved item with open reports
//                                      -> rejected (reason required); reports resolved; uploader notified
//
// Anything else is a 409 already_decided: the item is not waiting for a decision. The status test is in the
// WHERE of every write, so two moderators acting at once cannot both succeed (one notification, one winner)
// and repeating a request cannot duplicate its effects.
//
// A post becomes visible when ALL its media are approved and none is held (post-media-visibility.util.ts),
// so approving the last outstanding item publishes the post with no further write; a rejected item keeps
// the post author-only until the uploader removes that file.
//
// backend/media-privacy-vetting-followups (B-257; Decision Log #430 item 2). WHERE the file lives follows the
// decision (post-media-objects.service.ts):
//   approve  copies the file private -> public and VERIFIES it BEFORE writing 'approved'. FAILS CLOSED: if the
//            copy fails nothing changes, the item stays pending, and the moderator gets a retryable 503.
//   reject   writes 'rejected' first (the database gate hides the file at once), then moves a published file
//            back to the private prefix. A failed move is logged and retried by the reconciler. A moderator
//            Reject does not itself delete the file: it stays private until its post or upload is deleted or
//            its account is anonymised or purged, and is then deleted (B-283, Decision Log #464) unless the
//            uploader is under an active hold or the post has a report not yet closed.

export type ModeratorOutcome = 'approved' | 'kept' | 'rejected';

export interface ModeratorDecisionResult {
  id: string;
  outcome: ModeratorOutcome;
  /** The item's status after the decision. */
  status: 'approved' | 'rejected';
}

/** Runs inside a moderator decision's transaction, after the writes, with the decision's result (the audit row goes here). */
export type DecisionAudit = (tx: Prisma.TransactionClient, result: ModeratorDecisionResult) => Promise<unknown>;

/** The uploader's Notification for a decision (auto or moderator). Call inside the deciding transaction. */
export async function writeDecisionNotification(
  tx: Pick<Prisma.TransactionClient, 'notification'>,
  uploaderId: string,
  mediaId: string,
  outcome: 'approved' | 'rejected',
): Promise<void> {
  // Approved is silent, code-only (Decision Log #578, CH-H13): a passing check tells the user nothing; the file
  // just appears. Only a rejection is told. Signature and call sites are unchanged on purpose.
  if (outcome === 'approved') return;
  await tx.notification.create({
    data: {
      userId: uploaderId,
      type: POST_MEDIA_REJECTED_NOTIFICATION_TYPE,
      payloadRefId: mediaId,
    },
    select: { id: true },
  });
}

const alreadyDecided = () =>
  postMediaError(409, MEDIA_REVIEW_CODES.alreadyDecided, 'This item has already been decided or is not waiting for review.');

@Injectable()
export class PostMediaDecisionService {
  private readonly logger = new Logger(PostMediaDecisionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly objects: PostMediaObjectsService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // B-279 (Decision Log #456 A): a moderator REJECTING a minor's file is a platform action, so the minor's
    // guardian is told the kind of action (never the reason). Optional only so a spec that builds this service
    // without it keeps its shape; PostMediaModule always provides it.
    @Optional() private readonly guardianNotices?: GuardianSecurityNoticeService,
  ) {}

  // `audit`, when given, runs inside the decision's own transaction with its result, so a moderator's audit row commits
  // or rolls back with the decision (the admin media review passes it).
  async approve(mediaId: string, adminId: string, audit?: DecisionAudit): Promise<ModeratorDecisionResult> {
    // Publish FIRST, outside any transaction (a storage copy must not hold a database transaction open).
    const before = await this.prisma.postMedia.findFirst({
      where: { id: mediaId, uploadState: 'ready' },
      select: {
        id: true,
        status: true,
        reportCount: true,
        reviewEnteredAt: true,
        contentType: true,
        privateKey: true,
        publicKey: true,
        publishedAt: true,
        // sprint-6/remove-keeps-hash (#916): a file its uploader removed while it was held is never published.
        removedByUserAt: true,
        // B-296: whether the post is removed by moderation decides whether the file may go public at all.
        post: { select: { removedByModerationAt: true } },
      },
    });
    if (!before) throw postMediaError(404, 'media_not_found', 'Media not found');
    if (before.reviewEnteredAt === null) {
      throw postMediaError(409, MEDIA_REVIEW_CODES.notInQueue, 'This item is not in the review queue.');
    }
    const willBeVisible = before.status === 'pending' || (before.status === 'approved' && before.reportCount > 0);
    if (!willBeVisible) throw alreadyDecided();
    // B-296 (Decision Log #484): a file whose post is removed by moderation is approved but NOT published, so it
    // stays private (republishForPost brings it back if the removal is overturned). No copy is made at all.
    const copied = !before.post?.removedByModerationAt && !before.removedByUserAt;
    try {
      if (copied) await this.objects.copyToPublic(before);
    } catch (err) {
      // FAIL CLOSED: nothing was approved and nothing is public. The moderator can simply try again.
      this.logger.error(`Approval of media ${mediaId} not applied: publishing failed (${err instanceof Error ? err.message : String(err)}).`);
      throw postMediaError(503, MEDIA_REVIEW_CODES.publishFailed, "The file couldn't be published right now. It is still waiting for review; please try again.");
    }

    let outcome: { result: ModeratorDecisionResult; published: boolean };
    try {
      outcome = await this.approveInTransaction(mediaId, adminId, copied, audit);
      // A decided file its uploader removed is deleted (#916). Also covers a removal that landed after the read above.
      // Never throws; reconcile() retries.
      await this.objects.finalizeRemoved(mediaId);
    } catch (err) {
      // Lost a race (or the write failed): the public copy was never recorded.
      if (copied && before.publicKey && !before.publishedAt) await this.objects.discardUnrecordedCopy(mediaId, before.publicKey);
      throw err;
    }
    if (outcome.published) {
      await this.objects.finishPublish(mediaId);
    } else if (copied && before.publicKey && !before.publishedAt) {
      // The post was removed between the check above and the write: the copy made is not live. Take it out again.
      await this.objects.discardUnrecordedCopy(mediaId, before.publicKey);
    }
    return outcome.result;
  }

  // `copied` is true when the public copy exists (it was just made, or the file was already published). The write that
  // records publication carries the post-not-removed condition IN ITS WHERE, so a removal that lands after the
  // check in approve() cannot be missed: that write then matches nothing, and the same approval is written without
  // publishing (the file stays private; republishForPost or the reconciler publishes it when the post is restored).
  private async approveInTransaction(
    mediaId: string,
    adminId: string,
    copied: boolean,
    audit?: DecisionAudit,
  ): Promise<{ result: ModeratorDecisionResult; published: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const row = await this.load(tx, mediaId);
      const now = this.clock.now();

      if (row.status === 'pending') {
        const guard = { id: mediaId, status: 'pending', decisionSource: null } as const;
        const base = {
          status: 'approved',
          decisionSource: 'moderator',
          decidedAt: now,
          decidedBy: adminId,
          reportCount: 0,
          hiddenPendingReview: false,
        } as const;
        let published = false;
        let count = 0;
        if (copied) {
          count = (
            await tx.postMedia.updateMany({
              where: { ...guard, ...POST_NOT_REMOVED_BY_MODERATION, removedByUserAt: null },
              data: { ...base, publishedAt: now },
            })
          ).count;
          published = count === 1;
        }
        if (count === 0) count = (await tx.postMedia.updateMany({ where: guard, data: base })).count;
        if (count === 0) throw alreadyDecided();
        await this.resolveReports(tx, mediaId, now);
        // No "approved" notice for a file the person removed (it is deleted straight after).
        if (!row.removedByUserAt) await writeDecisionNotification(tx, row.uploaderId, mediaId, 'approved');
        const approved = { id: mediaId, outcome: 'approved', status: 'approved' } as const;
        if (audit) await audit(tx, approved);
        return { result: approved, published };
      }

      if (row.status === 'approved' && row.reportCount > 0) {
        const guard = { id: mediaId, status: 'approved', reportCount: { gt: 0 } } as const;
        const base = { reportCount: 0, hiddenPendingReview: false } as const;
        let published = false;
        let count = 0;
        if (copied) {
          count = (
            await tx.postMedia.updateMany({
              where: { ...guard, ...POST_NOT_REMOVED_BY_MODERATION },
              data: { ...base, publishedAt: row.publishedAt ?? now },
            })
          ).count;
          published = count === 1;
        }
        if (count === 0) count = (await tx.postMedia.updateMany({ where: guard, data: base })).count;
        if (count === 0) throw alreadyDecided();
        await this.resolveReports(tx, mediaId, now);
        const kept = { id: mediaId, outcome: 'kept', status: 'approved' } as const;
        if (audit) await audit(tx, kept);
        return { result: kept, published };
      }

      throw alreadyDecided();
    });
  }

  async reject(mediaId: string, adminId: string, reason: string, audit?: DecisionAudit): Promise<ModeratorDecisionResult> {
    const { result, uploaderId } = await this.rejectInTransaction(mediaId, adminId, reason, audit);
    this.guardianNotices?.notifyInBackground(uploaderId, 'media_not_approved');
    // The status is written, so the database gate already hides the file. If it was published, move it back
    // to the private prefix. Never throws: a failure is retried by the reconciler. Reject does not delete the
    // file (see the header: the lifecycle deletion paths do, B-283).
    await this.objects.withdraw(mediaId).catch((err) => {
      this.logger.warn(`Rejected media ${mediaId} not yet moved back to the private prefix (${err instanceof Error ? err.message : String(err)}).`);
    });
    // A rejected file its uploader removed while it was held: its objects are deleted (same protection rule as every
    // other path) and the row stays as the hash record (#916). Never throws; reconcile() retries.
    await this.objects.finalizeRemoved(mediaId);
    return result;
  }

  private async rejectInTransaction(
    mediaId: string,
    adminId: string,
    reason: string,
    audit?: DecisionAudit,
  ): Promise<{ result: ModeratorDecisionResult; uploaderId: string }> {
    return this.prisma.$transaction(async (tx) => {
      const row = await this.load(tx, mediaId);
      const now = this.clock.now();
      const data = {
        status: 'rejected',
        decisionSource: 'moderator',
        decidedAt: now,
        decidedBy: adminId,
        rejectionReason: reason,
        reportCount: 0,
        hiddenPendingReview: false,
      };

      let changed = 0;
      if (row.status === 'pending') {
        changed = (await tx.postMedia.updateMany({ where: { id: mediaId, status: 'pending', decisionSource: null }, data })).count;
      } else if (row.status === 'approved' && row.reportCount > 0) {
        changed = (await tx.postMedia.updateMany({ where: { id: mediaId, status: 'approved', reportCount: { gt: 0 } }, data })).count;
      }
      if (changed === 0) throw alreadyDecided();

      await this.resolveReports(tx, mediaId, now);
      await writeDecisionNotification(tx, row.uploaderId, mediaId, 'rejected');
      const rejected = { id: mediaId, outcome: 'rejected', status: 'rejected' } as const;
      if (audit) await audit(tx, rejected);
      return { result: rejected, uploaderId: row.uploaderId };
    });
  }

  // backend/suspected-illegal-imagery-path (B-206). Rejecting a file a child-safety-vetted admin SET ASIDE as suspected
  // illegal imagery. Unlike reject(), this works on a pending, an approved (published) and an already-rejected file
  // and needs no queue entry: a person who sees such an image must be able to act at once, wherever it is.
  //
  // It runs INSIDE the caller's transaction (the set-aside route writes the record and the audit row in the same
  // one) and returns what the record needs. The EFFECTS ARE EXACTLY THE EXISTING GENERIC REJECTION'S: status
  // 'rejected', decisionSource 'moderator', the existing generic reason (never the admin's text), open reports
  // resolved, and the uploader's ordinary "not approved" notification. A file that is ALREADY rejected is left as
  // it is (nothing changes, no second notification). Nothing new is sent to anyone: no extra notification, no
  // guardian notice beyond the one the generic rejection already sends, and no account hold.
  async rejectForSetAside(
    tx: Prisma.TransactionClient,
    mediaId: string,
    adminId: string,
    now: Date,
  ): Promise<{ changed: boolean; uploaderId: string; postId: string | null; kind: string; objectKey: string | null }> {
    const row = await tx.postMedia.findFirst({
      where: { id: mediaId, uploadState: 'ready' },
      select: { id: true, uploaderId: true, postId: true, kind: true, status: true, publishedAt: true, publicKey: true, privateKey: true },
    });
    if (!row) throw postMediaError(404, 'media_not_found', 'Media not found');
    let changed = false;
    if (row.status !== 'rejected') {
      const count = (
        await tx.postMedia.updateMany({
          where: { id: mediaId, status: { not: 'rejected' } },
          data: {
            status: 'rejected',
            decisionSource: 'moderator',
            decidedAt: now,
            decidedBy: adminId,
            rejectionReason: AUTO_REJECTION_REASON,
            reportCount: 0,
            hiddenPendingReview: false,
          },
        })
      ).count;
      changed = count === 1;
      if (changed) {
        await this.resolveReports(tx, mediaId, now);
        await writeDecisionNotification(tx, row.uploaderId, mediaId, 'rejected');
      }
    }
    return {
      changed,
      uploaderId: row.uploaderId,
      postId: row.postId,
      kind: row.kind,
      objectKey: row.publishedAt && row.publicKey ? row.publicKey : row.privateKey,
    };
  }

  /** After the set-aside transaction commits: the guardian notice the generic rejection sends, and the move back to private. */
  async afterSetAside(mediaId: string, uploaderId: string, changed: boolean): Promise<void> {
    if (changed) this.guardianNotices?.notifyInBackground(uploaderId, 'media_not_approved');
    await this.objects.withdraw(mediaId).catch((err) => {
      this.logger.warn(`Set-aside media ${mediaId} not yet moved back to the private prefix (${err instanceof Error ? err.message : String(err)}).`);
    });
    // (A removed upload that is set aside is finalised by reconcile(): keysToDeleteNow defers every object while the
    // set-aside record protects it, so nothing is deleted. Left to reconcile on purpose: no second code path here.)
  }

  /** The item must exist and be a ready file; anything else is the same 404 a missing id gets. */
  private async load(tx: Prisma.TransactionClient, mediaId: string) {
    const row = await tx.postMedia.findFirst({
      where: { id: mediaId, uploadState: 'ready' },
      select: { id: true, uploaderId: true, status: true, reportCount: true, reviewEnteredAt: true, publishedAt: true, removedByUserAt: true },
    });
    if (!row) throw postMediaError(404, 'media_not_found', 'Media not found');
    // The queue holds only what the automatic check left to a person, or what users reported: a pending
    // file the check has not finished with is not a moderator's to decide.
    if (row.reviewEnteredAt === null) {
      throw postMediaError(409, MEDIA_REVIEW_CODES.notInQueue, 'This item is not in the review queue.');
    }
    return row;
  }

  private async resolveReports(tx: Prisma.TransactionClient, mediaId: string, now: Date): Promise<void> {
    await tx.postMediaReport.updateMany({ where: { mediaId, resolvedAt: null }, data: { resolvedAt: now } });
  }
}
