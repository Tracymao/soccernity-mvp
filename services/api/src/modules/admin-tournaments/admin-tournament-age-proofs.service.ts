import { Readable } from 'node:stream';
import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { StorageService } from '../../storage/storage.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { decodeAdminContentCursor, encodeAdminContentCursor } from '../admin-content/cursor.util';
import { assertAdminChildSafetyVetted } from '../moderation/child-safety-vetting.util';
import { SuspectedIllegalMediaService } from '../suspected-illegal-media/suspected-illegal-media.service';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { isLegacyPdfKey, removeAgeProofFiles, servedTypeOf } from '../tournaments/tournament-age-proof-file.util';
import { readDateOfBirth } from '../tournaments/tournament-eligibility.util';
import { createTournamentNotice } from '../tournaments/tournament-notice';
import { ADMIN_AGE_PROOFS_PAGE_SIZE, AGE_PROOF_MAX_BYTES, AgeProofRejectReason } from '../tournaments/tournament-player.constants';
import { ListAgeProofsQueryDto } from './dto/tournament.dto';

// TRN-3A, stage 6. Staff review of the age-proof documents a player uploaded. Moderator and superadmin only (the
// controller). What this screen is and is not:
//   - the LIST has no date of birth and no age: public name, username, tournament, team, status and dates;
//   - the DETAIL decrypts the date of birth, because the reviewer must compare it with the document. Every open writes
//     a user.dob_viewed row (the same action the user screen writes) and a tournament.age_proof_viewed row, BEFORE
//     anything is returned, so an unaudited read is not possible. It also shows the account's name, to compare with
//     the document;
//   - the FILE is served through the API (no link to the store, no public address), "Cache-Control: no-store",
//     inline, and each open is logged. It is read into memory (at most the upload size cap) and never written to disk, so
//     no copy of the document is ever left in a temporary directory;
//   - APPROVE and REJECT are guarded updateManys from `submitted` inside one transaction with the audit row and the
//     player's in-app notice. They delete the file after the commit and clear its key once it is gone (a delete that
//     failed leaves the key, and the daily sweep retries it), and keep who decided, when and the outcome. The
//     player is told the outcome in plain words; a rejection carries only the reason CODE, which the player reads as a
//     fixed sentence. The reviewer's optional note is staff-only: it goes into the audit row and nowhere else;
//   - there is NO way here to correct a wrong date of birth. A reviewer rejects with `dob_mismatch` and the player
//     writes to Contact Us;
//   - TRN-3D1: every method below starts with assertAdminChildSafetyVetted (coded 403 child_safety_vetting_required,
//     read fresh from Postgres, an unvetted superadmin blocked like an unvetted moderator). It is the FIRST line of
//     each method, so a route added later cannot forget it. Every audit action this file writes is in
//     ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS (a spec fails if one is missing), so an unvetted reader never sees the rows;
//   - TRN-3D1: SUSPECTED ILLEGAL IMAGERY (B-206 extended). The reviewer may set a waiting proof aside; the work is
//     SuspectedIllegalMediaService.setAsideTournamentAgeProof (one transaction, one record, the file held, not deleted).
// Nothing here is logged with a name, a date of birth, a file name or the file's bytes. The account's name
// (`accountName`, as the account holder typed it) is returned by the DETAIL route only, to compare with the document.
// It is in no list, no other admin route, and no manager, guardian, player or public route, and in no audit note.

type Tx = Prisma.TransactionClient;
const ACTIONS = ADMIN_ACTION_LOG_ACTIONS;
const TARGET = ADMIN_ACTION_LOG_TARGET_TYPES;

function problem(status: HttpStatus, label: string, code: string, message: string) {
  return new HttpException({ statusCode: status, error: label, code, message }, status);
}
const notFound = () => problem(HttpStatus.NOT_FOUND, 'Not Found', 'age_proof_not_found', 'Age proof not found');
const alreadyDecided = () =>
  problem(HttpStatus.CONFLICT, 'Conflict', 'age_proof_already_decided', 'This age proof is no longer waiting for a decision.');

const REVIEW_SELECT = {
  id: true,
  userId: true,
  removedAt: true,
  ageProofStatus: true,
  ageProofKey: true,
  ageProofSubmittedAt: true,
  entry: { select: { status: true, team: { select: { name: true } } } },
  tournament: { select: { id: true, name: true, status: true, startDate: true, maxAgeYears: true } },
  user: { select: { ...PUBLIC_NAME_SELECT, displayName: true, accountStatus: true, dateOfBirth: true } },
} satisfies Prisma.TournamentPlayerSelect;
type ReviewRow = Prisma.TournamentPlayerGetPayload<{ select: typeof REVIEW_SELECT }>;

@Injectable()
export class AdminTournamentAgeProofsService {
  private readonly logger = new Logger(AdminTournamentAgeProofsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    private readonly storage: StorageService,
    private readonly files: DirectUploadStorageService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
    private readonly suspected: SuspectedIllegalMediaService,
  ) {}

  /** The queue, oldest first. No date of birth, no age, no file name. */
  async list(adminId: string, query: ListAgeProofsQueryDto) {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const status = query.status ?? 'submitted';
    const limit = query.limit ?? ADMIN_AGE_PROOFS_PAGE_SIZE;
    const cursor = query.cursor ? decodeAdminContentCursor(query.cursor) : null;
    const rows = await this.prisma.tournamentPlayer.findMany({
      where: {
        ageProofStatus: status,
        tournamentId: query.tournamentId,
        ...(cursor && {
          OR: [
            { ageProofSubmittedAt: { gt: cursor.createdAt } },
            { ageProofSubmittedAt: cursor.createdAt, id: { gt: cursor.id } },
          ],
        }),
      },
      orderBy: [{ ageProofSubmittedAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      select: {
        id: true,
        ageProofStatus: true,
        ageProofSubmittedAt: true,
        ageProofDecidedAt: true,
        ageProofRejectReason: true,
        removedAt: true,
        tournament: { select: { id: true, name: true } },
        entry: { select: { team: { select: { name: true } } } },
        user: { select: PUBLIC_NAME_SELECT },
      },
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        playerId: r.id,
        publicName: resolvePublicName(r.user),
        username: r.user.username ?? null,
        tournamentId: r.tournament.id,
        tournamentName: r.tournament.name,
        teamName: r.entry.team.name,
        status: r.ageProofStatus,
        submittedAt: r.ageProofSubmittedAt,
        decidedAt: r.ageProofDecidedAt,
        rejectReason: r.ageProofStatus === 'rejected' ? r.ageProofRejectReason : null,
        removed: r.removedAt !== null,
      })),
      nextCursor:
        rows.length > limit && last && last.ageProofSubmittedAt
          ? encodeAdminContentCursor({ createdAt: last.ageProofSubmittedAt, id: last.id })
          : null,
    };
  }

  /**
   * One proof waiting for a decision. Returns the decrypted date of birth, so the audit rows are written first and a
   * failure to write them fails the request with nothing returned.
   */
  async detail(adminId: string, playerId: string) {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const row = await this.waiting(this.prisma, playerId);
    const dob = readDateOfBirth(row.user.dateOfBirth, this.dobEncryption);
    await this.prisma.$transaction(async (tx) => {
      await tx.adminActionLog.create({
        data: { adminId, action: ACTIONS.TOURNAMENT_AGE_PROOF_VIEWED, targetType: TARGET.TOURNAMENT_PLAYER, targetId: playerId, notes: null },
      });
      if (dob) {
        await tx.adminActionLog.create({
          data: { adminId, action: ACTIONS.USER_DOB_VIEWED, targetType: TARGET.USER, targetId: row.userId, notes: null },
        });
      }
    });
    return {
      playerId: row.id,
      publicName: resolvePublicName(row.user),
      username: row.user.username ?? null,
      // The account's own name, AS THE ACCOUNT HOLDER TYPED IT (User.displayName, not the public name), so the reviewer
      // can compare it with the document. Returned here and nowhere else; never copied into an audit note.
      accountName: row.user.displayName,
      dateOfBirth: dob ? dob.toISOString().slice(0, 10) : null,
      tournament: {
        id: row.tournament.id,
        name: row.tournament.name,
        startDate: row.tournament.startDate ? row.tournament.startDate.toISOString().slice(0, 10) : null,
        maxAgeYears: row.tournament.maxAgeYears,
      },
      teamName: row.entry.team.name,
      status: row.ageProofStatus,
      submittedAt: row.ageProofSubmittedAt,
      // A proof stored as a PDF before TRN-4N reports 'application/pdf' so the page can say so; its file route is 404.
      fileType: row.ageProofKey ? (isLegacyPdfKey(row.ageProofKey) ? 'application/pdf' : servedTypeOf(row.ageProofKey)) : null,
    };
  }

  /**
   * The document, streamed through the API from the private store. The caller (controller) sets no-store and inline.
   * The type comes from the extension WE wrote when the signature was checked, never from a client value.
   */
  async file(adminId: string, playerId: string): Promise<{ stream: Readable; contentType: string }> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const row = await this.waiting(this.prisma, playerId);
    const key = row.ageProofKey;
    const contentType = key ? servedTypeOf(key) : null;
    if (!key || !contentType) throw notFound();
    await this.prisma.adminActionLog.create({
      data: { adminId, action: ACTIONS.TOURNAMENT_AGE_PROOF_FILE_VIEWED, targetType: TARGET.TOURNAMENT_PLAYER, targetId: playerId, notes: null },
    });
    // In memory only: a decrypted copy of an identity document must never be written to the shared temp directory.
    let buffer: Buffer;
    try {
      buffer = await this.files.downloadToBuffer(key, AGE_PROOF_MAX_BYTES);
    } catch (err) {
      this.logger.warn('A tournament age-proof file could not be read from storage.');
      throw err;
    }
    return { stream: Readable.from([buffer]), contentType };
  }

  async approve(adminId: string, playerId: string): Promise<{ ageProofStatus: 'approved' }> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    await this.decide(adminId, playerId, { outcome: 'approved' });
    return { ageProofStatus: 'approved' };
  }

  async reject(
    adminId: string,
    playerId: string,
    dto: { reason: AgeProofRejectReason; note?: string },
  ): Promise<{ ageProofStatus: 'rejected' }> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    await this.decide(adminId, playerId, { outcome: 'rejected', reason: dto.reason, note: dto.note?.trim() || undefined });
    return { ageProofStatus: 'rejected' };
  }

  /**
   * "Suspected illegal imagery". Vetted admins only. From `submitted` only (a decided proof has no file left): 409
   * otherwise. The file is HELD, not deleted, and the player sees only the generic rejection. The reason is staff-only
   * and goes on the record, never into an audit note. See SuspectedIllegalMediaService.setAsideTournamentAgeProof.
   */
  async setAsideSuspectedIllegal(adminId: string, playerId: string, dto: { reason: string }) {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    return this.suspected.setAsideTournamentAgeProof(playerId, adminId, dto);
  }

  // ---------- Helpers ----------

  private async decide(
    adminId: string,
    playerId: string,
    d: { outcome: 'approved' } | { outcome: 'rejected'; reason: AgeProofRejectReason; note?: string },
  ): Promise<void> {
    const key = await this.prisma.$transaction(async (tx) => {
      const row = await this.waiting(tx, playerId);
      const now = this.clock.now();
      // Guarded: only from `submitted`, and only the very file that was read (a player who replaced it a moment ago
      // is not decided on blind).
      const moved = await tx.tournamentPlayer.updateMany({
        where: { id: playerId, removedAt: null, ageProofStatus: 'submitted', ageProofKey: row.ageProofKey },
        data: {
          ageProofStatus: d.outcome,
          ageProofDecidedAt: now,
          ageProofDecidedByAdminId: adminId,
          ageProofRejectReason: d.outcome === 'rejected' ? d.reason : null,
          // The key stays until the file is deleted (below): a delete that fails is then found again, not forgotten.
        },
      });
      if (moved.count === 0) throw alreadyDecided();
      await tx.adminActionLog.create({
        data: {
          adminId,
          action: d.outcome === 'approved' ? ACTIONS.TOURNAMENT_AGE_PROOF_APPROVED : ACTIONS.TOURNAMENT_AGE_PROOF_REJECTED,
          targetType: TARGET.TOURNAMENT_PLAYER,
          targetId: playerId,
          // The staff note lives here and only here.
          notes: d.outcome === 'rejected' ? `reason=${d.reason}${d.note ? `; note=${d.note}` : ''}` : null,
        },
      });
      await createTournamentNotice(tx, {
        userId: row.userId,
        actorId: null,
        type: d.outcome === 'approved' ? 'tournament_age_proof_approved' : 'tournament_age_proof_rejected',
        refId: d.outcome === 'approved' ? playerId : `${playerId}:${d.reason}`,
      });
      return row.ageProofKey;
    });
    // The decision stands even if the store is down. The file is deleted first and the row's key is cleared only when that
    // worked; if it did not, the key stays and the daily sweep deletes the file. The evidence rule is asked first: a file
    // set aside as suspected illegal imagery is kept, not deleted.
    await removeAgeProofFiles(this.storage, this.logger, [key], { db: this.prisma, now: this.clock.now() });
  }

  /** A registration whose proof is waiting for a decision, for a person who is still in play. Anything else is a 404. */
  private async waiting(db: Tx | PrismaService, playerId: string): Promise<ReviewRow> {
    const row = await db.tournamentPlayer.findUnique({ where: { id: playerId }, select: REVIEW_SELECT });
    if (
      !row ||
      row.removedAt !== null ||
      row.ageProofStatus !== 'submitted' ||
      !row.ageProofKey ||
      row.entry.status !== 'approved' ||
      row.tournament.status === 'cancelled' ||
      row.user.accountStatus !== 'active'
    ) {
      throw notFound();
    }
    return row;
  }
}
