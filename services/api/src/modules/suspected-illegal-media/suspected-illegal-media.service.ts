import { ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { AdminMediaReviewService } from '../admin-media-review/admin-media-review.service';
import { formatProfileItemId, isProfileItemId } from '../admin-media-review/profile-image-item-id';
import { ProfileImageReviewService } from '../admin-media-review/profile-image-review.service';
import { assertAdminChildSafetyVetted } from '../moderation/child-safety-vetting.util';
import { PostMediaConfig } from '../post-media/post-media.config';
import { postMediaError } from '../post-media/post-media.errors';
import { PostMediaDecisionService } from '../post-media/post-media-decision.service';
import { currentObjectKey } from '../post-media/post-media.service';
import { AUTO_REJECTION_REASON } from '../post-media/media-moderation-decision.util';
import { UserImageReviewService } from '../users/user-image-review.service';
import { ageProofItemIdOf } from '../tournaments/tournament-age-proof-file.util';
import { createTournamentNotice } from '../tournaments/tournament-notice';
import { OTHER_BODY_KEY, suggestedBodiesFor, SuggestedBody } from './receiving-bodies.constants';
import {
  SUSPECTED_MEDIA_CODES,
  SUSPECTED_MEDIA_DEFAULT_PAGE_SIZE,
  SUSPECTED_MEDIA_MAX_PAGE_SIZE,
  SuspectedMediaStatus,
} from './suspected-illegal-media.constants';
import { ListSuspectedIllegalQueryDto } from './dto/list-suspected-illegal-query.dto';
import { RecordFiledDto } from './dto/record-filed.dto';
import { RecordNotFiledDto } from './dto/record-not-filed.dto';
import { SetAsideSuspectedIllegalDto } from './dto/set-aside-suspected-illegal.dto';

// backend/suspected-illegal-imagery-path (B-206; founder decision 2026-11-15).
//
// When a child-safety-vetted admin sees an image or video that may be illegal imagery, they SET IT ASIDE: the file is
// rejected through the existing generic rejection (the uploader sees only the usual "didn't meet our rules"), a
// SuspectedIllegalMedia record is written, and the file is then PROTECTED from every private-object deletion path
// until counsel decides evidence handling and the preservation period ends (rejected-media-evidence.util.ts). A
// human then records whether the report was FILED with a receiving body outside this system, or that it was
// decided NOT to file, with the reason. This code never contacts an authority, never auto-actions on a Rekognition
// label and never matches hashes.
//
// Who may act or read: a child-safety-vetted admin (any role among moderator / superadmin), for EVERY file, whoever
// uploaded it (an adult's included: the check is the admin's vetting, never the uploader's age). A non-vetted admin gets
// ONE answer on every route here, the coded 403 `child_safety_vetting_required`, whether the item is a child's, an
// adult's or does not exist: the check runs before anything about the item is looked up, so the answer tells them
// nothing about it. A 404 is for a vetted admin and a thing that genuinely does not exist.

const RECORD_SELECT = {
  id: true,
  mediaId: true,
  uploaderId: true,
  postId: true,
  reportId: true,
  kind: true,
  reason: true,
  uploaderCountry: true,
  uploaderIsMinor: true,
  status: true,
  setAsideByAdminId: true,
  setAsideAt: true,
  preserveUntil: true,
  decidedByAdminId: true,
  decidedAt: true,
  bodyKey: true,
  bodyOther: true,
  reference: true,
  filedAt: true,
  note: true,
  notFiledReason: true,
} satisfies Prisma.SuspectedIllegalMediaSelect;

type RecordRow = Prisma.SuspectedIllegalMediaGetPayload<{ select: typeof RECORD_SELECT }>;

export interface SuspectedIllegalRecord extends RecordRow {
  suggestedBodies: SuggestedBody[];
}

export interface SuspectedIllegalDetail extends SuspectedIllegalRecord {
  /** A short-lived signed link to the file while a stored object still exists; null otherwise. */
  viewUrl: string | null;
  viewUrlExpiresAt: Date | null;
}

export interface SuspectedIllegalPage {
  items: SuspectedIllegalRecord[];
  nextCursor: string | null;
}

/** The two record kinds a profile picture or cover is stored under (a post-media record carries the file's kind). */
const PROFILE_KINDS = ['profile_avatar', 'profile_cover'];
function isProfileKind(kind: string): boolean {
  return PROFILE_KINDS.includes(kind);
}

/**
 * TRN-3D1 (B-206 extended): the record kind of a tournament age-proof document. `kind` is a free string, so this needed
 * no migration. mediaId is the TournamentPlayer id and objectKey the private "tournament-age-proof/..." key.
 */
export const TOURNAMENT_AGE_PROOF_KIND = 'tournament_age_proof';

/** A record whose file is named by its own objectKey, not by a PostMedia row (a profile picture, an age proof). */
function hasOwnObjectKey(kind: string): boolean {
  return isProfileKind(kind) || kind === TOURNAMENT_AGE_PROOF_KIND;
}

function encodeCursor(row: { setAsideAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify({ t: row.setAsideAt.toISOString(), id: row.id }), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): { t: Date; id: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { t?: unknown; id?: unknown };
    const t = typeof parsed.t === 'string' ? new Date(parsed.t) : null;
    if (t && !Number.isNaN(t.getTime()) && typeof parsed.id === 'string') return { t, id: parsed.id };
  } catch {
    // fall through
  }
  throw postMediaError(400, SUSPECTED_MEDIA_CODES.cursorInvalid, 'The cursor is not valid.');
}

@Injectable()
export class SuspectedIllegalMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly decisions: PostMediaDecisionService,
    private readonly mediaReview: AdminMediaReviewService,
    private readonly config: PostMediaConfig,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // B-206 (profile pictures and covers). Optional so a spec that only covers post media keeps its shape.
    @Optional() private readonly profileImages?: ProfileImageReviewService,
    @Optional() private readonly profileRejections?: UserImageReviewService,
  ) {}

  // ---- POST /admin/media-review/:id/suspected-illegal --------------------------------------------

  async setAside(mediaId: string, adminId: string, dto: SetAsideSuspectedIllegalDto): Promise<SuspectedIllegalRecord> {
    // A profile picture or cover has its own id ("avatar:<user>:<file>") and its own storage: own branch, same rules.
    // The vetting check comes FIRST, before the id is looked at, so an unvetted admin learns nothing about the item.
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    if (isProfileItemId(mediaId)) return this.setAsideProfileImage(mediaId, adminId, dto);
    if (dto.reportId) {
      const report = await this.prisma.report.findUnique({ where: { id: dto.reportId }, select: { id: true } });
      if (!report) throw postMediaError(404, SUSPECTED_MEDIA_CODES.reportNotFound, 'Report not found');
    }

    const now = this.clock.now();
    const preserveUntil = new Date(now.getTime() + this.config.suspectedMediaPreserveDays * 24 * 3600 * 1000);
    let outcome: { record: RecordRow; uploaderId: string; changed: boolean };
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.suspectedIllegalMedia.findUnique({ where: { mediaId }, select: { id: true } });
        if (existing) throw this.alreadyRecorded();

        const rejection = await this.decisions.rejectForSetAside(tx, mediaId, adminId, now);
        const uploader = await tx.user.findUnique({
          where: { id: rejection.uploaderId },
          select: { isMinor: true, derivedCountry: true, declaredCountry: true },
        });
        const record = await tx.suspectedIllegalMedia.create({
          data: {
            mediaId,
            uploaderId: rejection.uploaderId,
            postId: rejection.postId,
            reportId: dto.reportId ?? null,
            objectKey: rejection.objectKey,
            kind: rejection.kind,
            reason: dto.reason,
            uploaderCountry: uploader?.derivedCountry ?? uploader?.declaredCountry ?? null,
            uploaderIsMinor: uploader?.isMinor ?? false,
            status: 'set_aside',
            setAsideByAdminId: adminId,
            setAsideAt: now,
            preserveUntil,
          },
          select: RECORD_SELECT,
        });
        // The audit row, in the SAME transaction (AdminActionLogService.record is not transactional). No reason text.
        await tx.adminActionLog.create({
          data: {
            adminId,
            action: ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_SET_ASIDE,
            targetType: ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA,
            targetId: mediaId,
            notes: `record=${record.id}; kind=${rejection.kind}${dto.reportId ? `; report=${dto.reportId}` : ''}`,
          },
        });
        return { record, uploaderId: rejection.uploaderId, changed: rejection.changed };
      });
    } catch (err) {
      // Two simultaneous set-asides: mediaId is unique, the loser is the same 409.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw this.alreadyRecorded();
      throw err;
    }
    await this.decisions.afterSetAside(mediaId, outcome.uploaderId, outcome.changed);
    return this.withSuggestions(outcome.record);
  }

  /**
   * A profile picture or cover (backend/suspected-illegal-profile-images). Same outcome as for post media: the file is
   * rejected through the generic rejection (the person sees the same "not approved", the guardian notice is the one a
   * rejection already sends, no new notification, no account hold), a record is written, and the stored file is
   * protected from every deletion path.
   *
   * ONE transaction: UserImageReviewService.rejectProfileImage runs the record and the audit row INSIDE its own
   * transaction, so they land with the rejection or not at all. It is given the file the moderator was shown, so a
   * re-upload since is a 404 and nothing is set aside.
   *
   * If the picture is PUBLISHED, rejectProfileImage first withdraws it to the private prefix (copy, verify, delete the
   * public object). That step can fail with a 503 BEFORE anything is rejected; then nothing is recorded and the
   * moderator can simply try again. An already-REJECTED picture (the automatic check's own rejections are the ones
   * most worth keeping) is recorded without a second rejection.
   */
  private async setAsideProfileImage(
    id: string,
    adminId: string,
    dto: SetAsideSuspectedIllegalDto,
  ): Promise<SuspectedIllegalRecord> {
    if (!this.profileImages || !this.profileRejections) throw postMediaError(404, 'media_not_found', 'Media not found');
    // 404 for a malformed id, an unknown person or a file that is no longer their current one (the caller is vetted).
    const target = await this.profileImages.locate(id);
    if (dto.reportId) {
      const report = await this.prisma.report.findUnique({ where: { id: dto.reportId }, select: { id: true } });
      if (!report) throw postMediaError(404, SUSPECTED_MEDIA_CODES.reportNotFound, 'Report not found');
    }
    const mediaId = formatProfileItemId(target.kind, target.userId, target.key);
    // Cheap pre-check, before a published file is withdrawn; the in-transaction check below is the real one.
    if (await this.prisma.suspectedIllegalMedia.findUnique({ where: { mediaId }, select: { id: true } })) {
      throw this.alreadyRecorded();
    }

    const now = this.clock.now();
    const preserveUntil = new Date(now.getTime() + this.config.suspectedMediaPreserveDays * 24 * 3600 * 1000);
    const kind = target.kind === 'avatar' ? 'profile_avatar' : 'profile_cover';
    const writeRecord = async (tx: Prisma.TransactionClient, endKey: string): Promise<RecordRow> => {
      if (await tx.suspectedIllegalMedia.findUnique({ where: { mediaId }, select: { id: true } })) {
        throw this.alreadyRecorded();
      }
      const uploader = await tx.user.findUnique({
        where: { id: target.userId },
        select: { isMinor: true, derivedCountry: true, declaredCountry: true },
      });
      const record = await tx.suspectedIllegalMedia.create({
        data: {
          mediaId,
          uploaderId: target.userId,
          postId: null,
          reportId: dto.reportId ?? null,
          objectKey: endKey,
          kind,
          reason: dto.reason,
          uploaderCountry: uploader?.derivedCountry ?? uploader?.declaredCountry ?? null,
          uploaderIsMinor: uploader?.isMinor ?? false,
          status: 'set_aside',
          setAsideByAdminId: adminId,
          setAsideAt: now,
          preserveUntil,
        },
        select: RECORD_SELECT,
      });
      // targetId is the PERSON, so the audit log reader can apply its child-safety rule (as for approve / reject).
      await tx.adminActionLog.create({
        data: {
          adminId,
          action: ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_SET_ASIDE,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE,
          targetId: target.userId,
          notes: `record=${record.id}; kind=${kind}${dto.reportId ? `; report=${dto.reportId}` : ''}`,
        },
      });
      return record;
    };

    try {
      if (target.status === 'rejected') {
        // Already rejected (for example by the automatic check): keep the evidence, reject nothing a second time.
        const record = await this.prisma.$transaction(async (tx) => {
          const live = await tx.user.findUnique({
            where: { id: target.userId },
            select: { avatarKey: true, avatarStatus: true, coverKey: true, coverStatus: true },
          });
          const key = live ? (target.kind === 'avatar' ? live.avatarKey : live.coverKey) : null;
          const status = live ? (target.kind === 'avatar' ? live.avatarStatus : live.coverStatus) : null;
          // The row must still be exactly the rejected file the moderator was shown.
          if (!key || key !== target.key || status !== 'rejected') {
            throw postMediaError(404, 'media_not_found', 'Media not found');
          }
          return writeRecord(tx, key);
        });
        return this.withSuggestions(record);
      }
      const holder: { record?: RecordRow } = {};
      await this.profileRejections.rejectProfileImage(target.userId, target.kind, AUTO_REJECTION_REASON, target.key, {
        // A withdrawn copy may be the only copy of the evidence: never discard it if the transaction fails.
        keepWithdrawnCopyOnFailure: true,
        inTransaction: async (tx, endKey) => {
          holder.record = await writeRecord(tx, endKey);
        },
      });
      if (!holder.record) throw this.alreadyRecorded();
      return this.withSuggestions(holder.record);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw this.alreadyRecorded();
      // rejectProfileImage speaks Nest's plain 404 / 409 (the picture was replaced, removed or rejected meanwhile).
      if (err instanceof NotFoundException) throw postMediaError(404, 'media_not_found', 'Media not found');
      if (err instanceof ConflictException) throw postMediaError(404, 'media_not_found', 'Media not found');
      throw err;
    }
  }

  // ---- POST /admin/tournaments/age-proofs/:playerId/suspected-illegal (TRN-3D1) --------------------

  /**
   * A tournament age-proof document (founder decision 2026-12-06, extending B-206). Same outcome as for any other file:
   * the proof is rejected through the generic rejection, a record is written, and the stored file is PROTECTED from every
   * deletion path (the same rule: set_aside, or now < preserveUntil). Nothing is sent to an authority.
   *
   * ONE transaction: the proof moves from `submitted` to `rejected` with the reason code `other` (the player reads the
   * generic sentence and learns nothing about why), the record is written with kind `tournament_age_proof`, mediaId the
   * document's own id (registration id and file id, see ageProofItemIdOf), postId null, uploaderId the player's user id, objectKey the private key, and the audit row
   * `media.suspected_illegal_set_aside` (targetType tournament_player, targetId the registration id, notes
   * `record=<id>; kind=tournament_age_proof`, never the reason). The row's own key is nulled (the record now holds it)
   * and the file is NOT deleted. The player gets the in-app notice a normal rejection gives, and nothing else: no extra
   * notice, no account hold, no mention of imagery, nothing to the manager and nothing to the guardian.
   *
   * 404 when there is no such registration; 409 when its proof is not waiting (a decided proof has no file left to set
   * aside) or that very file already has a record.
   */
  async setAsideTournamentAgeProof(
    playerId: string,
    adminId: string,
    dto: { reason: string },
  ): Promise<SuspectedIllegalRecord> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const now = this.clock.now();
    const preserveUntil = new Date(now.getTime() + this.config.suspectedMediaPreserveDays * 24 * 3600 * 1000);
    try {
      const record = await this.prisma.$transaction(async (tx) => {
        const player = await tx.tournamentPlayer.findUnique({
          where: { id: playerId },
          select: {
            id: true,
            userId: true,
            removedAt: true,
            ageProofStatus: true,
            ageProofKey: true,
            user: { select: { isMinor: true, derivedCountry: true, declaredCountry: true } },
          },
        });
        if (!player || player.removedAt !== null) throw this.ageProofNotFound();
        if (player.ageProofStatus !== 'submitted' || !player.ageProofKey) throw this.ageProofNotWaiting();
        // One record per DOCUMENT, not per registration: the id names this file (registration id and file id), so a second,
        // different document of the same registration is not blocked by an earlier record. Setting aside the same file
        // twice is still the one 409.
        const mediaId = ageProofItemIdOf(player.ageProofKey) ?? playerId;
        if (await tx.suspectedIllegalMedia.findUnique({ where: { mediaId }, select: { id: true } })) {
          throw this.alreadyRecorded();
        }
        // Guarded on the very file that was read: a player who replaced it a moment ago is not set aside blind.
        const moved = await tx.tournamentPlayer.updateMany({
          where: { id: playerId, removedAt: null, ageProofStatus: 'submitted', ageProofKey: player.ageProofKey },
          data: {
            ageProofStatus: 'rejected',
            ageProofDecidedAt: now,
            ageProofDecidedByAdminId: adminId,
            ageProofRejectReason: 'other',
            ageProofKey: null,
          },
        });
        if (moved.count === 0) throw this.ageProofNotWaiting();
        const created = await tx.suspectedIllegalMedia.create({
          data: {
            mediaId,
            uploaderId: player.userId,
            postId: null,
            reportId: null,
            objectKey: player.ageProofKey,
            kind: TOURNAMENT_AGE_PROOF_KIND,
            reason: dto.reason,
            uploaderCountry: player.user.derivedCountry ?? player.user.declaredCountry ?? null,
            uploaderIsMinor: player.user.isMinor,
            status: 'set_aside',
            setAsideByAdminId: adminId,
            setAsideAt: now,
            preserveUntil,
          },
          select: RECORD_SELECT,
        });
        await tx.adminActionLog.create({
          data: {
            adminId,
            action: ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_SET_ASIDE,
            targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_PLAYER,
            targetId: playerId,
            notes: `record=${created.id}; kind=${TOURNAMENT_AGE_PROOF_KIND}`,
          },
        });
        // Exactly the notice a normal rejection gives (same type, same ref shape as AdminTournamentAgeProofsService.decide).
        await createTournamentNotice(tx, {
          userId: player.userId,
          actorId: null,
          type: 'tournament_age_proof_rejected',
          refId: `${playerId}:other`,
        });
        return created;
      });
      return this.withSuggestions(record);
    } catch (err) {
      // Two simultaneous set-asides: mediaId is unique, the loser is the same 409.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw this.alreadyRecorded();
      throw err;
    }
  }

  // ---- GET /admin/suspected-illegal-media --------------------------------------------------------

  async list(query: ListSuspectedIllegalQueryDto, adminId: string): Promise<SuspectedIllegalPage> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const limit = Math.min(query.limit ?? SUSPECTED_MEDIA_DEFAULT_PAGE_SIZE, SUSPECTED_MEDIA_MAX_PAGE_SIZE);
    const conditions: Prisma.SuspectedIllegalMediaWhereInput[] = [];
    if (query.status) conditions.push({ status: query.status });
    if (query.cursor) {
      const c = decodeCursor(query.cursor);
      conditions.push({ OR: [{ setAsideAt: { lt: c.t } }, { setAsideAt: c.t, id: { lt: c.id } }] });
    }
    const rows = await this.prisma.suspectedIllegalMedia.findMany({
      where: conditions.length > 0 ? { AND: conditions } : undefined,
      orderBy: [{ setAsideAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: RECORD_SELECT,
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map((r) => this.withSuggestions(r)),
      nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
    };
  }

  // ---- GET /admin/suspected-illegal-media/:id ----------------------------------------------------

  async get(id: string, adminId: string): Promise<SuspectedIllegalDetail> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const row = await this.prisma.suspectedIllegalMedia.findUnique({ where: { id }, select: RECORD_SELECT });
    if (!row) throw this.notFound();
    // The file may be gone (its row is deleted with the post): then there is simply no link.
    let key: string | null;
    if (hasOwnObjectKey(row.kind)) {
      // A profile picture or an age proof has no PostMedia row: the record itself names the private file it ended at,
      // and that file is what the evidence rule protects (it survives the person replacing the picture, or the
      // registration or the account being deleted).
      const stored = await this.prisma.suspectedIllegalMedia.findUnique({ where: { id }, select: { objectKey: true } });
      key = stored?.objectKey ?? null;
    } else {
      const media = await this.prisma.postMedia.findUnique({
        where: { id: row.mediaId },
        select: { publishedAt: true, publicKey: true, privateKey: true },
      });
      key = media ? currentObjectKey(media) : null;
    }
    const link = await this.mediaReview.viewLinkForObject(key);
    // One audit row per evidence link issued, written before it is returned (no reason text, no content). Same targets as
    // this record's other rows, so the audit reader's child-safety rule treats them alike.
    if (link.url) {
      await this.prisma.adminActionLog.create({
        data: {
          adminId,
          action: ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_EVIDENCE_VIEWED,
          targetType: isProfileKind(row.kind)
            ? ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE
            : row.kind === TOURNAMENT_AGE_PROOF_KIND
              ? ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_PLAYER
              : ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA,
          targetId: isProfileKind(row.kind) ? row.uploaderId : row.mediaId,
          notes: null,
        },
      });
    }
    return { ...this.withSuggestions(row), viewUrl: link.url, viewUrlExpiresAt: link.expiresAt };
  }

  // ---- POST /admin/suspected-illegal-media/:id/filed | not-filed ---------------------------------

  async recordFiled(id: string, adminId: string, dto: RecordFiledDto): Promise<SuspectedIllegalRecord> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    if (dto.bodyKey === OTHER_BODY_KEY && !dto.bodyOther) {
      throw postMediaError(400, SUSPECTED_MEDIA_CODES.bodyOtherRequired, 'Name the body when you choose "other".');
    }
    const now = this.clock.now();
    const filedAt = dto.filedAt ? new Date(dto.filedAt) : now;
    if (Number.isNaN(filedAt.getTime()) || filedAt.getTime() > now.getTime() + 60_000) {
      throw postMediaError(400, SUSPECTED_MEDIA_CODES.filedAtInvalid, 'The filing time cannot be in the future.');
    }
    return this.decide(id, adminId, now, {
      data: {
        status: 'filed',
        bodyKey: dto.bodyKey,
        bodyOther: dto.bodyKey === OTHER_BODY_KEY ? dto.bodyOther ?? null : null,
        reference: dto.reference,
        filedAt,
        note: dto.note ? dto.note : null,
      },
      action: ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_FILED,
      // The reference number and the note are NOT copied into the audit log.
      notes: `body=${dto.bodyKey}`,
    });
  }

  async recordNotFiled(id: string, adminId: string, dto: RecordNotFiledDto): Promise<SuspectedIllegalRecord> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const now = this.clock.now();
    return this.decide(id, adminId, now, {
      data: { status: 'not_filed', notFiledReason: dto.reason },
      action: ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_NOT_FILED,
      notes: 'reason recorded',
    });
  }

  // The status test is in the WHERE, so two admins deciding at once cannot both win (the loser is the 409), and a
  // decided record can never be decided again.
  private async decide(
    id: string,
    adminId: string,
    now: Date,
    change: { data: Prisma.SuspectedIllegalMediaUpdateManyMutationInput; action: string; notes: string },
  ): Promise<SuspectedIllegalRecord> {
    const row = await this.prisma.$transaction(async (tx) => {
      const status: SuspectedMediaStatus = 'set_aside';
      const updated = await tx.suspectedIllegalMedia.updateMany({
        where: { id, status },
        data: { ...change.data, decidedAt: now, decidedByAdminId: adminId },
      });
      if (updated.count === 0) {
        const exists = await tx.suspectedIllegalMedia.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw this.notFound();
        throw postMediaError(409, SUSPECTED_MEDIA_CODES.alreadyDecided, 'This record has already been decided.');
      }
      const record = await tx.suspectedIllegalMedia.findUniqueOrThrow({ where: { id }, select: RECORD_SELECT });
      await tx.adminActionLog.create({
        data: {
          adminId,
          action: change.action,
          // A profile picture's audit row is about the PERSON (so the audit log reader applies its child-safety rule).
          // An age proof's is about the registration (targetType tournament_player, targetId the player row id, the
          // same as when it was set aside); the action itself is a child-safety row, hidden from an unvetted reader.
          targetType: isProfileKind(record.kind)
            ? ADMIN_ACTION_LOG_TARGET_TYPES.PROFILE_IMAGE
            : record.kind === TOURNAMENT_AGE_PROOF_KIND
              ? ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_PLAYER
              : ADMIN_ACTION_LOG_TARGET_TYPES.POST_MEDIA,
          targetId: isProfileKind(record.kind) ? record.uploaderId : record.mediaId,
          notes: `record=${id}; ${change.notes}`,
        },
      });
      return record;
    });
    return this.withSuggestions(row);
  }

  // ---- helpers -----------------------------------------------------------------------------------

  private withSuggestions(row: RecordRow): SuspectedIllegalRecord {
    return { ...row, suggestedBodies: suggestedBodiesFor(row.uploaderCountry) };
  }

  private alreadyRecorded() {
    return postMediaError(409, SUSPECTED_MEDIA_CODES.alreadyRecorded, 'This file has already been set aside.');
  }

  private notFound() {
    return postMediaError(404, SUSPECTED_MEDIA_CODES.notFound, 'Record not found');
  }

  // The age-proof set-aside speaks the same codes the age-proof review already uses.
  private ageProofNotFound() {
    return postMediaError(404, 'age_proof_not_found', 'Age proof not found');
  }

  private ageProofNotWaiting() {
    return postMediaError(409, 'age_proof_already_decided', 'This age proof is no longer waiting for a decision.');
  }
}
