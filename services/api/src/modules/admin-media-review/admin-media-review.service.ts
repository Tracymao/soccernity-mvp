import { Inject, Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { childSafetyVettingRequired, isAdminChildSafetyVetted } from '../moderation/child-safety-vetting.util';
import { PostMediaConfig } from '../post-media/post-media.config';
import { postMediaError } from '../post-media/post-media.errors';
import { ModeratorDecisionResult, PostMediaDecisionService } from '../post-media/post-media-decision.service';
import { PostMediaReviewSource } from '../post-media/post-media-review.constants';
import { currentObjectKey } from '../post-media/post-media.service';
import { NOT_A_HASH_RECORD } from '../post-media/post-media-cleanup.util';
import { PUBLIC_NAME_SELECT, toPublicUser } from '../users/public-name.util';
import { ListMediaReviewQueryDto } from './dto/list-media-review-query.dto';
import { MEDIA_REVIEW_STATS_DEFAULT_DAYS } from './dto/media-review-stats-query.dto';
import { decodeMediaReviewPosition, encodeMediaReviewPosition, MediaReviewPosition } from './media-review.cursor';
import { MediaReviewItem, MediaReviewPage } from './media-review.types';
import { ProfileImageReviewService, ProfileQueueRow } from './profile-image-review.service';
import { isProfileItemId } from './profile-image-item-id';
import { setAsidePostMediaIds } from './set-aside-media.util';

export { MediaReviewItem, MediaReviewItemType, MediaReviewPage } from './media-review.types';

// backend/w15-media-review-queue (B-037; Decision Log #419 item 4). The moderator side of the media review
// queue. The queue holds ONLY:
//   - pending items the automatic check left uncertain, gave up on, or never ran for (reviewEnteredAt set), and
//   - approved items users have reported (reportCount > 0).
// Everything else (an item the check approved or rejected on its own, an item still waiting for the check)
// is not here. See README.md.
//
// What a moderator sees: the uploader's PUBLIC name and id (never their email or real name), the file's kind,
// size and age, why it is here, the check's category labels, and a short-lived link to view the file. What
// they never get: any contact detail of the uploader or of a reporter.
//
// backend/media-privacy-vetting-followups (B-257, B-258; Decision Log #430 items 2 and 3):
//   - the view link is a short-lived SIGNED link to the file's CURRENT object: the private prefix while the item
//     awaits a decision or is rejected, the public one once approved (a pending or rejected file is never
//     public, so there is no public URL to hand a reviewer);
//   - an item whose uploader is a MINOR is visible to, and decidable by, a child-safety-vetted admin ONLY
//     (the same rule as moderation of reports that concern a minor, child-safety-vetting.util.ts). To anyone
//     else it does not exist: it is left out of the list and is a 404 (not a 403) by id, so nothing leaks.
//     The statistics counts stay accurate and are counts only;
//   - what reporters wrote (the optional reason) is shown here and nowhere else, never with who wrote it.

// backend/b037-profile-image-review (B-037; Decision Log #411 item 1, #468). The queue also holds PROFILE PICTURES
// (an avatar or a cover photo the automatic check left undecided; profile-image-review.service.ts). Both kinds come
// back in ONE list with ONE cursor: the post-media stream (ordered by its insertion sequence, exactly as before) and
// the profile stream (ordered by upload time) are merged by time. The list shows profile pictures only for the
// default 'pending' status and only for the automatic-check source (they are never reported and have no decision
// history). The statistics card stays post and contest media only. A picture's id names its FILE
// (profile-image-item-id.ts); everything else about an id (a UUID) is as before.
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const ROW_SELECT = {
  id: true,
  sequence: true,
  kind: true,
  contentType: true,
  byteSize: true,
  durationSeconds: true,
  status: true,
  decisionSource: true,
  decidedAt: true,
  rejectionReason: true,
  checkLabels: true,
  publicKey: true,
  postId: true,
  confirmedAt: true,
  createdAt: true,
  privateKey: true,
  publishedAt: true,
  reviewEnteredAt: true,
  reviewEntrySource: true,
  reportCount: true,
  hiddenPendingReview: true,
  uploader: { select: { id: true, isMinor: true, ...PUBLIC_NAME_SELECT } },
  _count: { select: { reports: true } },
  // Reporters' optional reasons, newest first. Reason text only: never the reporter.
  reports: {
    where: { reason: { not: null } },
    select: { reason: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  },
} satisfies Prisma.PostMediaSelect;

type Row = Prisma.PostMediaGetPayload<{ select: typeof ROW_SELECT }>;

export interface MediaReviewStats {
  windowDays: number;
  from: Date;
  to: Date;
  autoApproved: number;
  autoRejected: number;
  /** Items the automatic check sent to a person (uncertain, gave up, or never ran). */
  sentToReview: number;
  /** Distinct items that received at least one user report in the window. */
  reported: number;
  /** Moderator decisions (approve, keep and reject) recorded in the admin action log. */
  decidedByModerator: number;
}

/** A signed link just issued to a staff member, with what decides which audit row it earns. */
interface IssuedLink {
  targetType: string;
  targetId: string;
  /** The file belongs to a minor. */
  minor: boolean;
  /** The file is suspected-illegal evidence (a set-aside record exists for it). */
  evidence: boolean;
}

/** The person and kind a (well-formed) profile item id names, for the audit row. */
function profileTarget(id: string): { userId: string; kind: string } {
  const [kind, userId] = id.split(':');
  return { userId, kind };
}

@Injectable()
export class AdminMediaReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DirectUploadStorageService,
    private readonly decisions: PostMediaDecisionService,
    private readonly actionLog: AdminActionLogService,
    private readonly config: PostMediaConfig,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // Last and optional so a spec that builds this service for post media alone keeps its shape (and a queue with
    // no profile stream behaves exactly as before B-037); AdminMediaReviewModule always provides it.
    @Optional() private readonly profileImages?: ProfileImageReviewService,
  ) {}

  // ---- GET /admin/media-review -------------------------------------------------------------------

  async list(query: ListMediaReviewQueryDto, adminId: string): Promise<MediaReviewPage> {
    const limit = Math.min(query.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    const order = query.order ?? 'newest';
    const status = query.status ?? 'pending';
    const position: MediaReviewPosition = query.cursor ? decodeMediaReviewPosition(query.cursor) : {};
    const conditions: Prisma.PostMediaWhereInput[] = [{ uploadState: 'ready' }, NOT_A_HASH_RECORD, this.statusWhere(status)];
    const vetted = await isAdminChildSafetyVetted(this.prisma, adminId);
    // A minor's items are for child-safety-vetted admins only (B-258): left out of the list, not flagged.
    if (!vetted) conditions.push({ uploader: { is: { isMinor: false } } });
    // A file set aside as suspected illegal imagery is for a vetted admin only, whoever uploaded it.
    if (!vetted) {
      const setAside = await setAsidePostMediaIds(this.prisma);
      if (setAside.length > 0) conditions.push({ id: { notIn: setAside } });
    }

    if (query.source === 'auto_check') {
      conditions.push({ reviewEntrySource: 'auto_check' });
    } else if (query.source === 'user_report') {
      conditions.push({
        OR: [{ reviewEntrySource: 'user_report' }, { reports: { some: {} } }],
      });
    }
    if (position.sequence !== undefined) {
      conditions.push({
        sequence: order === 'newest' ? { lt: position.sequence } : { gt: position.sequence },
      });
    }

    const rows = await this.prisma.postMedia.findMany({
      where: { AND: conditions },
      orderBy: { sequence: order === 'newest' ? 'desc' : 'asc' },
      take: limit + 1,
      select: ROW_SELECT,
    });

    // Profile pictures: only the waiting ones, only for the automatic-check source (see the header comment).
    const includeProfile = !!this.profileImages && status === 'pending' && (!query.source || query.source === 'auto_check');
    const profileRows: ProfileQueueRow[] = includeProfile
      ? await (this.profileImages as ProfileImageReviewService).listCandidates({
          order,
          after: position.profile,
          limit: limit + 1,
          vetted,
        })
      : [];

    // Merge the two streams by upload time. Each stream keeps its own order; ties go to post media.
    const timeOfPost = (r: Row) => (r.confirmedAt ?? r.createdAt).getTime();
    const timeOfProfile = (r: ProfileQueueRow) => r.uploadedAt?.getTime() ?? 0;
    const taken: Array<{ post: Row } | { profile: ProfileQueueRow }> = [];
    let i = 0;
    let j = 0;
    while (taken.length < limit && (i < rows.length || j < profileRows.length)) {
      let takePost: boolean;
      if (i >= rows.length) takePost = false;
      else if (j >= profileRows.length) takePost = true;
      else {
        const p = timeOfPost(rows[i]);
        const q = timeOfProfile(profileRows[j]);
        takePost = order === 'newest' ? p >= q : p <= q;
      }
      if (takePost) taken.push({ post: rows[i++] });
      else taken.push({ profile: profileRows[j++] });
    }
    const hasMore = i < rows.length || j < profileRows.length;

    const now = this.clock.now();
    const takenProfile = taken.flatMap((t) => ('profile' in t ? [t.profile] : []));
    const profileItems = takenProfile.length > 0 ? await (this.profileImages as ProfileImageReviewService).toItems(takenProfile, now) : [];
    let nextProfileItem = 0;
    const items = await Promise.all(
      taken.map((t) => ('post' in t ? this.toItem(t.post) : Promise.resolve(profileItems[nextProfileItem++]))),
    );

    // One audit row per link issued for a child's picture or video or for suspected-illegal evidence (no content, no
    // reason), written before the page is returned: a link that cannot be recorded is not handed out.
    const profileMinors = takenProfile.length > 0 ? await this.minorUserIds(takenProfile.map((r) => r.userId)) : new Set<string>();
    const postIdsWithLink = taken.flatMap((t, idx) => ('post' in t && items[idx].viewUrl ? [t.post.id] : []));
    const evidenceIds = vetted ? await this.setAsideAmong(postIdsWithLink) : new Set<string>();
    await this.recordLinks(
      adminId,
      taken.flatMap((t, idx): IssuedLink[] => {
        if (!items[idx].viewUrl) return [];
        if ('post' in t) {
          return [{ targetType: ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA, targetId: t.post.id, minor: t.post.uploader.isMinor, evidence: evidenceIds.has(t.post.id) }];
        }
        return [{ targetType: ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE, targetId: t.profile.userId, minor: profileMinors.has(t.profile.userId), evidence: false }];
      }),
    );

    // Where each stream stopped: the last item taken from it, else wherever it already was.
    let nextCursor: string | null = null;
    if (hasMore) {
      const lastPost = [...taken].reverse().find((t): t is { post: Row } => 'post' in t);
      const lastProfile = takenProfile[takenProfile.length - 1];
      const next: MediaReviewPosition = {};
      const sequence = lastPost ? lastPost.post.sequence : position.sequence;
      if (sequence !== undefined) next.sequence = sequence;
      const profile = lastProfile ? ProfileImageReviewService.positionOf(lastProfile) : position.profile;
      if (profile !== undefined) next.profile = profile;
      nextCursor = encodeMediaReviewPosition(next);
    }
    return { items, nextCursor };
  }

  /** The review state a status filter names. 'pending' = waiting for a decision. */
  private statusWhere(status: 'pending' | 'approved' | 'rejected'): Prisma.PostMediaWhereInput {
    if (status === 'pending') {
      return {
        OR: [{ status: 'pending', reviewEnteredAt: { not: null } }, { reportCount: { gt: 0 } }],
      };
    }
    return { status, reviewEnteredAt: { not: null }, reportCount: 0 };
  }

  // ---- GET /admin/media-review/:id ---------------------------------------------------------------

  async get(id: string, adminId: string): Promise<MediaReviewItem> {
    const vetted = await isAdminChildSafetyVetted(this.prisma, adminId);
    if (isProfileItemId(id) && this.profileImages) {
      const profileItem = await this.profileImages.get(id, vetted, this.clock.now());
      // B-206: read-only, whether this picture has been set aside as suspected illegal imagery.
      const profileRecord = await this.prisma.suspectedIllegalMedia.findUnique({
        // The record's mediaId IS the item id (kind:user:file).
        where: { mediaId: id },
        select: { id: true, status: true },
      });
      const profileOwner = profileTarget(id).userId;
      if (profileItem.viewUrl) {
        const ownerIsMinor = (await this.minorUserIds([profileOwner])).has(profileOwner);
        await this.recordLinks(adminId, [
          { targetType: ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE, targetId: profileOwner, minor: ownerIsMinor, evidence: profileRecord !== null },
        ]);
      }
      return { ...profileItem, suspectedIllegalRecord: profileRecord ?? null };
    }
    // Only items that have been through the queue: this is not a general browser of everyone's uploads.
    const conditions: Prisma.PostMediaWhereInput[] = [
      { id, uploadState: 'ready' },
      NOT_A_HASH_RECORD,
      { OR: [{ reviewEnteredAt: { not: null } }, { reportCount: { gt: 0 } }] },
    ];
    if (!vetted) conditions.push({ uploader: { is: { isMinor: false } } });
    const row = await this.prisma.postMedia.findFirst({
      where: { AND: conditions },
      select: ROW_SELECT,
    });
    if (!row) throw postMediaError(404, 'media_not_found', 'Media not found');
    // B-206: read-only, whether this file has been set aside as suspected illegal imagery.
    const record = await this.prisma.suspectedIllegalMedia.findUnique({
      where: { mediaId: row.id },
      select: { id: true, status: true },
    });
    // A set-aside file is for a vetted admin only, whoever uploaded it: the coded 403, before any view link is made.
    if (record && !vetted) throw childSafetyVettingRequired();
    const item = await this.toItem(row);
    if (item.viewUrl) {
      await this.recordLinks(adminId, [
        { targetType: ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA, targetId: row.id, minor: row.uploader.isMinor, evidence: record !== null },
      ]);
    }
    return { ...item, suspectedIllegalRecord: record ?? null };
  }

  // The audit rows for signed links just issued: one row per link. A link to suspected-illegal evidence is the evidence
  // action (whoever uploaded it); otherwise a link to a minor's picture or video is the minor-media action; any other
  // link writes nothing. Rows carry no notes.
  private async recordLinks(adminId: string, issued: readonly IssuedLink[]): Promise<void> {
    const evidence = issued.filter((i) => i.evidence);
    const minor = issued.filter((i) => !i.evidence && i.minor);
    if (evidence.length > 0) {
      await this.actionLog.recordReads(adminId, ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_EVIDENCE_VIEWED, evidence);
    }
    if (minor.length > 0) {
      await this.actionLog.recordReads(adminId, ADMIN_ACTION_LOG_ACTIONS.MEDIA_MINOR_VIEWED, minor);
    }
  }

  private async minorUserIds(userIds: string[]): Promise<Set<string>> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(userIds)] }, isMinor: true },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  private async setAsideAmong(mediaIds: string[]): Promise<Set<string>> {
    if (mediaIds.length === 0) return new Set();
    const rows = await this.prisma.suspectedIllegalMedia.findMany({ where: { mediaId: { in: mediaIds } }, select: { mediaId: true } });
    return new Set(rows.map((r) => r.mediaId));
  }

  /**
   * A non-vetted admin cannot decide a minor's item, and cannot learn it exists: the SAME 404 a missing id
   * gets. Costs one fresh vetting read per decision; a vetted admin pays only that read.
   */
  private async assertMayActOn(id: string, adminId: string): Promise<void> {
    if (await isAdminChildSafetyVetted(this.prisma, adminId)) return;
    const minorItem = await this.prisma.postMedia.findFirst({
      where: { id, uploader: { is: { isMinor: true } } },
      select: { id: true },
    });
    if (minorItem) throw postMediaError(404, 'media_not_found', 'Media not found');
  }

  // ---- POST /admin/media-review/:id/approve | reject ---------------------------------------------

  async approve(id: string, adminId: string): Promise<ModeratorDecisionResult> {
    if (isProfileItemId(id) && this.profileImages) {
      // targetId is the person (so the audit log can apply the child-safety rule to it); the kind goes in the note. The
      // row is written in the same transaction as the decision.
      const target = profileTarget(id);
      return this.profileImages.approve(id, await isAdminChildSafetyVetted(this.prisma, adminId), (tx) =>
        this.actionLog.record(
          adminId,
          ADMIN_ACTION_LOG_ACTIONS.MEDIA_APPROVED,
          ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE,
          target.userId,
          target.kind,
          tx,
        ),
      );
    }
    await this.assertMayActOn(id, adminId);
    // The audit row is written in the same transaction as the decision.
    return this.decisions.approve(id, adminId, (tx, result) =>
      this.actionLog.record(
        adminId,
        ADMIN_ACTION_LOG_ACTIONS.MEDIA_APPROVED,
        ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA,
        id,
        result.outcome === 'kept' ? 'kept after user reports' : undefined,
        tx,
      ),
    );
  }

  async reject(id: string, adminId: string, reason: string): Promise<ModeratorDecisionResult> {
    if (isProfileItemId(id) && this.profileImages) {
      // The row is written in the same transaction as the rejection.
      const target = profileTarget(id);
      const rejected = await this.profileImages.reject(
        id,
        await isAdminChildSafetyVetted(this.prisma, adminId),
        reason,
        (tx) =>
          this.actionLog.record(
            adminId,
            ADMIN_ACTION_LOG_ACTIONS.MEDIA_REJECTED,
            ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE,
            target.userId,
            `${target.kind}: ${reason}`,
            tx,
          ),
      );
      // The person and kind the result also carries stay inside the service (they are not part of the response).
      return { id: rejected.id, outcome: rejected.outcome, status: rejected.status };
    }
    await this.assertMayActOn(id, adminId);
    return this.decisions.reject(id, adminId, reason, (tx) =>
      this.actionLog.record(adminId, ADMIN_ACTION_LOG_ACTIONS.MEDIA_REJECTED, ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA, id, reason, tx),
    );
  }

  // ---- GET /admin/media-review/stats -------------------------------------------------------------

  /** Aggregates only: counts over the window, never a row or a person. */
  async stats(days: number = MEDIA_REVIEW_STATS_DEFAULT_DAYS): Promise<MediaReviewStats> {
    const to = this.clock.now();
    const from = new Date(to.getTime() - days * 24 * 3600 * 1000);
    const inWindow = { gte: from, lte: to };

    const [autoApproved, autoRejected, sentToReview, reportedGroups, decidedByModerator] = await Promise.all([
      this.prisma.postMedia.count({
        where: {
          decisionSource: 'auto',
          status: 'approved',
          decidedAt: inWindow,
        },
      }),
      this.prisma.postMedia.count({
        where: {
          decisionSource: 'auto',
          status: 'rejected',
          decidedAt: inWindow,
        },
      }),
      this.prisma.postMedia.count({
        where: { reviewEntrySource: 'auto_check', reviewEnteredAt: inWindow },
      }),
      this.prisma.postMediaReport.groupBy({
        by: ['mediaId'],
        where: { createdAt: inWindow },
      }),
      this.prisma.adminActionLog.count({
        where: {
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA,
          action: {
            in: [ADMIN_ACTION_LOG_ACTIONS.MEDIA_APPROVED, ADMIN_ACTION_LOG_ACTIONS.MEDIA_REJECTED],
          },
          createdAt: inWindow,
        },
      }),
    ]);
    return {
      windowDays: days,
      from,
      to,
      autoApproved,
      autoRejected,
      sentToReview,
      reported: reportedGroups.length,
      decidedByModerator,
    };
  }

  // ---- shaping -----------------------------------------------------------------------------------

  private async toItem(row: Row): Promise<MediaReviewItem> {
    const sources: PostMediaReviewSource[] = [];
    if (row.reviewEntrySource === 'auto_check') sources.push('auto_check');
    if (row.reviewEntrySource === 'user_report' || row._count.reports > 0) sources.push('user_report');

    const { url, expiresAt } = await this.viewLink(
      currentObjectKey({
        publishedAt: row.publishedAt,
        publicKey: row.publicKey,
        privateKey: row.privateKey,
      }),
    );
    const uploadedAt = row.confirmedAt ?? row.createdAt;
    return {
      id: row.id,
      type: 'post_media',
      kind: row.kind,
      contentType: row.contentType,
      sizeBytes: row.byteSize,
      durationSeconds: row.durationSeconds,
      status: row.status,
      awaitingDecision: (row.status === 'pending' && row.reviewEnteredAt !== null) || row.reportCount > 0,
      sources,
      reportCount: row.reportCount,
      hiddenPendingReview: row.hiddenPendingReview,
      reportReasons: row.reports.map((r) => r.reason).filter((r): r is string => typeof r === 'string'),
      checkLabels: Array.isArray(row.checkLabels) ? row.checkLabels.filter((l): l is string => typeof l === 'string') : [],
      uploader: toPublicUser(row.uploader),
      postId: row.postId,
      uploadedAt,
      ageSeconds: Math.max(0, Math.floor((this.clock.now().getTime() - uploadedAt.getTime()) / 1000)),
      enteredQueueAt: row.reviewEnteredAt,
      decidedAt: row.decidedAt,
      decisionSource: row.decisionSource,
      rejectionReason: row.rejectionReason,
      viewUrl: url,
      viewUrlExpiresAt: expiresAt,
    };
  }

  /** The same signed-link helper for other admin modules (B-206 suspected-illegal-media detail). */
  viewLinkForObject(objectKey: string | null): Promise<{ url: string | null; expiresAt: Date | null }> {
    return this.viewLink(objectKey);
  }

  /** A short-lived signed link to the CURRENT object, never stored. A storage outage degrades the item to "no link", not an error. */
  private async viewLink(objectKey: string | null): Promise<{ url: string | null; expiresAt: Date | null }> {
    if (!objectKey) return { url: null, expiresAt: null };
    const ttl = this.config.reviewViewUrlTtlSeconds;
    try {
      const url = await this.storage.createDownloadUrl(objectKey, ttl);
      return {
        url,
        expiresAt: new Date(this.clock.now().getTime() + ttl * 1000),
      };
    } catch (err) {
      if (err instanceof ServiceUnavailableException) return { url: null, expiresAt: null };
      throw err;
    }
  }
}
