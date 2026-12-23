import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { CLEARANCE_SELECT, hasContactOnFile, TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { ageProofKey, checkAgeProofFile, deleteAgeProofObjects, isDecodableAgeProofImage } from './tournament-age-proof-file.util';
import { bornOnOrAfter } from './tournament-eligibility.util';
import {
  AGE_PROOF_FILE_DAMAGED_MESSAGE,
  AGE_PROOF_FILE_REFUSED_MESSAGE,
  AGE_PROOF_NOT_ALLOWED_MESSAGE,
  AGE_PROOF_REASON_SENTENCES,
  AgeProofRejectReason,
  CONSENT_NOT_AVAILABLE_MESSAGE,
  PLAYER_NOT_FOUND_MESSAGE,
  SELF_APPROVAL_STATEMENTS,
} from './tournament-player.constants';

// TRN-3A, stage 5. The player's own screens. A player sees only their own registrations.
//
// The ONE place a person's age shows up is the eligibility date on their own screen ("you can play if you were born on or
// after X"). It is a date, computed from the tournament's start date and age limit, not their age and not their date of
// birth. Nothing here is returned to anyone else.
//
// The age proof (a photo of a document) goes to the PRIVATE bucket under tournament-age-proof/, by the file's
// signature and size, with no public URL, never through the post-media or image-check pipeline, and its name and bytes
// are never logged. The route works the same on a child's own device, where a guardian may use it: the child is signed in
// there, so nothing special is needed.

const LIST_MAX = 50;

const OWN_SELECT = {
  ...CLEARANCE_SELECT,
  ageProofRejectReason: true,
  ageProofKey: true,
  entry: {
    select: {
      ...CLEARANCE_SELECT.entry.select,
      team: { select: { name: true } },
      area: { select: { name: true } },
      tournament: {
        select: { ...CLEARANCE_SELECT.entry.select.tournament.select, id: true, name: true, areaLabel: true },
      },
    },
  },
} satisfies Prisma.TournamentPlayerSelect;

const isRejectReason = (v: string | null): v is AgeProofRejectReason => !!v && v in AGE_PROOF_REASON_SENTENCES;

export interface UploadedAgeProof {
  buffer: Buffer;
  mimetype?: string;
  size?: number;
  originalname?: string;
}

@Injectable()
export class MyTournamentPlayersService {
  private readonly logger = new Logger(MyTournamentPlayersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly clearance: TournamentPlayerClearanceService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async list(userId: string) {
    const rows = await this.prisma.tournamentPlayer.findMany({
      where: { userId, removedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIST_MAX,
      select: OWN_SELECT,
    });
    return {
      items: rows.map((r) => {
        const clearance = this.clearance.clearanceOf(r);
        const tournament = r.entry.tournament;
        const inPlay = clearance !== 'removed' && clearance !== 'not_eligible';
        const consentFrom = r.user.isMinor ? ('guardian' as const) : ('self' as const);
        // Consent is the guardian's for a minor and the player's own for an adult. A guardian who said no, or withdrew, is
        // not asked again from here (the organiser removes and adds the player to ask again); an adult always can.
        // An adult's own yes counts only while the details that came with it are still held: once they are deleted (a lost
        // place, then the team entered again) the adult is asked again.
        const consentGiven =
          r.consentStatus === 'given' && r.consentBy === consentFrom && (consentFrom === 'guardian' || hasContactOnFile(tournament.status, r));
        const consentNeeded =
          inPlay && !consentGiven && (consentFrom === 'self' || r.consentStatus === 'none' || r.consentStatus === 'pending');
        const rejected = r.ageProofStatus === 'rejected' && isRejectReason(r.ageProofRejectReason);
        return {
          id: r.id,
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          teamName: r.entry.team.name,
          areaLabel: tournament.areaLabel,
          areaName: r.entry.area.name,
          // The one place age appears: a date, on the person's own screen only.
          bornOnOrAfter: tournament.startDate ? bornOnOrAfter({ startDate: tournament.startDate, maxAgeYears: tournament.maxAgeYears }) : null,
          clearance,
          ageProofStatus: r.ageProofStatus,
          ageProofRejectReason: rejected ? r.ageProofRejectReason : null,
          ageProofRejectSentence: rejected ? AGE_PROOF_REASON_SENTENCES[r.ageProofRejectReason as AgeProofRejectReason] : null,
          consentNeeded,
          consentFrom,
          ...(consentNeeded && consentFrom === 'self' ? { consentStatements: SELF_APPROVAL_STATEMENTS } : {}),
        };
      }),
    };
  }

  /**
   * Uploads, or replaces, the person's age-proof document. Allowed while the status is none, rejected or submitted and
   * the registration is still waiting for one; not after approved. The new file is stored first, then the row points at
   * it (guarded, so a decision made a moment earlier wins), then the old file is deleted.
   */
  async submitAgeProof(userId: string, playerId: string, file: UploadedAgeProof | undefined): Promise<{ ageProofStatus: 'submitted' }> {
    const row = await this.prisma.tournamentPlayer.findFirst({
      where: { id: playerId, userId },
      select: { ...CLEARANCE_SELECT, ageProofKey: true },
    });
    if (!row) throw new NotFoundException(PLAYER_NOT_FOUND_MESSAGE);
    if (row.ageProofStatus === 'approved') throw new ConflictException(AGE_PROOF_NOT_ALLOWED_MESSAGE);
    // Only a registration that is still waiting for a proof: not removed, not too old, consent not withdrawn.
    if (this.clearance.clearanceOf(row) !== 'awaiting_age_proof') throw new ForbiddenException(CONSENT_NOT_AVAILABLE_MESSAGE);

    const type = checkAgeProofFile(file);
    if (!type || !file) throw new BadRequestException(AGE_PROOF_FILE_REFUSED_MESSAGE);
    if (!(await isDecodableAgeProofImage(file.buffer))) throw new BadRequestException(AGE_PROOF_FILE_DAMAGED_MESSAGE);

    const key = ageProofKey(playerId, type);
    await this.storage.upload(file.buffer, key, type);
    let moved: { count: number };
    try {
      moved = await this.prisma.tournamentPlayer.updateMany({
        where: {
          id: playerId,
          userId,
          removedAt: null,
          // Compare-and-swap on the exact state that was read (its status and its file): of two simultaneous uploads, or an
          // upload and a decision, one wins and the other gets the 409 below. The loser's new file is deleted again.
          ageProofStatus: row.ageProofStatus as 'none' | 'rejected' | 'submitted',
          ageProofKey: row.ageProofKey,
        },
        data: {
          ageProofStatus: 'submitted',
          ageProofKey: key,
          ageProofSubmittedAt: new Date(),
          ageProofDecidedAt: null,
          ageProofDecidedByAdminId: null,
          ageProofRejectReason: null,
        },
      });
    } catch (err) {
      await deleteAgeProofObjects(this.storage, this.logger, [key], { db: this.prisma, now: this.clock.now() });
      throw err;
    }
    if (moved.count === 0) {
      await deleteAgeProofObjects(this.storage, this.logger, [key], { db: this.prisma, now: this.clock.now() });
      throw new ConflictException(AGE_PROOF_NOT_ALLOWED_MESSAGE);
    }
    await deleteAgeProofObjects(this.storage, this.logger, [row.ageProofKey], { db: this.prisma, now: this.clock.now() });
    return { ageProofStatus: 'submitted' };
  }
}
