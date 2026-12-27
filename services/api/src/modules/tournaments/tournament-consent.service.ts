import { ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { EmergencyContactDto, GuardianApproveDto } from './dto/tournament-player.dto';
import { ageProofFieldsAfterRelease, RELEASED_PERSONAL_DATA } from './tournament-player-release';
import { guardianAddressKey, hasContactOnFile } from './tournament-player-clearance.service';
import {
  CONSENT_NOT_AVAILABLE_MESSAGE,
  DEFAULT_CHILD_NAME,
  GUARDIAN_APPROVAL_STATEMENTS,
  PLAYER_NOT_FOUND_MESSAGE,
} from './tournament-player.constants';
import {
  consentLinkHash,
  deadLink,
  guardianWeMayAsk,
  handle,
  newLinkSecret,
  sameHash,
  splitToken,
  withdrawLinkHash,
} from './tournament-consent.util';
import { recordConsentEvent } from '../guardian-consent-history/guardian-consent-history';
import { removeAgeProofFiles } from './tournament-age-proof-file.util';
import { lockTournament } from './tournament-lock';
import { createTournamentNotice } from './tournament-notice';

// TRN-3A, stage 4. Consent. For a MINOR it is the account's confirmed guardian, by a single-use emailed link; for an
// ADULT it is the player themselves, signed in. The emergency contact is typed by whoever consents, never by the
// organiser.
//
// Rules every path here keeps:
//   - the link is "{playerId}.{secret}"; only a hash of the secret and the guardian's CURRENT address is stored; it
//     lives 14 days, is cleared on use, there is one live link per player, and a replaced guardian kills it. Unknown,
//     expired, used, replaced and wrong-guardian links all get the same 404;
//   - opening the link (GET) changes nothing; only a POST does;
//   - approving, declining and withdrawing a MINOR's consent is the guardian's alone. A minor has no route that does
//     any of it, and the signed-in routes refuse anyone the stored flag says is a minor (and any registration whose
//     consent is the guardian's), with one plain answer that never says why;
//   - the withdraw link is separate, bound to the guardian's address, and has no expiry. It stops working when consent
//     is withdrawn, the player is removed, or the guardian is replaced;
//   - withdrawing deletes the emergency contact, the phone and the proof file, kills both tokens, notifies the
//     organiser and the player in-app, and takes effect on every public read at once because clearance is computed;
//   - emails go out after the commit.
//
// WORDING. Every sentence a guardian or a player reads (GUARDIAN_APPROVAL_STATEMENTS, SELF_APPROVAL_STATEMENTS, the
// emails) is plain functional copy.

type Tx = Prisma.TransactionClient;

const OPEN_STATUSES = ['draft', 'open', 'running'];

const CONSENT_SELECT = {
  id: true,
  userId: true,
  removedAt: true,
  consentBy: true,
  consentStatus: true,
  emergencyName: true,
  emergencyPhone: true,
  consentTokenHash: true,
  consentTokenExpiresAt: true,
  withdrawTokenHash: true,
  ageProofKey: true,
  ageProofStatus: true,
  entry: {
    select: {
      status: true,
      tournamentId: true,
      team: { select: { name: true, createdById: true } },
      tournament: { select: { name: true, status: true, showPlayerNames: true } },
    },
  },
  user: {
    select: {
      username: true,
      accountStatus: true,
      isMinor: true,
      guardian: { select: { email: true, consentStatus: true } },
      guardianNoticeWithhold: { select: { id: true } },
    },
  },
} satisfies Prisma.TournamentPlayerSelect;

type ConsentRow = Prisma.TournamentPlayerGetPayload<{ select: typeof CONSENT_SELECT }>;

interface Mail {
  to: string;
  childName: string;
  tournamentName: string;
  teamName: string;
}

@Injectable()
export class TournamentConsentService {
  private readonly logger = new Logger(TournamentConsentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: RegistrationEmailService,
    private readonly storage: StorageService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  // ---------- The guardian's pages (no account; the single-use token is the authority) ----------

  /** Changes nothing. Shows what approving means, and for whom. */
  async guardianView(token: string) {
    const { row } = await this.byConsentToken(this.prisma, token);
    return {
      tournamentName: row.entry.tournament.name,
      teamName: row.entry.team.name,
      playerName: handle(row.user.username, DEFAULT_CHILD_NAME),
      statements: GUARDIAN_APPROVAL_STATEMENTS,
    };
  }

  async guardianApprove(dto: GuardianApproveDto): Promise<{ status: 'approved' }> {
    const first = await this.byConsentToken(this.prisma, dto.token);
    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, first.row.entry.tournamentId);
      // Read again under the lock.
      const { row, guardian, hash } = await this.byConsentToken(tx, dto.token);
      const now = this.clock.now();
      const withdrawSecret = newLinkSecret();
      const moved = await tx.tournamentPlayer.updateMany({
        where: {
          id: row.id,
          removedAt: null,
          consentStatus: 'pending',
          consentTokenHash: hash,
          consentTokenExpiresAt: { gt: now },
        },
        data: {
          consentBy: 'guardian',
          consentStatus: 'given',
          consentGivenAt: now,
          consentWithdrawnAt: null,
          consentGuardianKey: guardianAddressKey(guardian.email),
          consentTokenHash: null,
          consentTokenExpiresAt: null,
          withdrawTokenHash: withdrawLinkHash(withdrawSecret, guardian.email),
          ...contactData(dto),
        },
      });
      if (moved.count === 0) throw deadLink();
      await recordConsentEvent(tx, { kind: 'tournament_player', subjectId: row.id, event: 'given', token: dto.token, at: now });
      return { withdrawToken: `${row.id}.${withdrawSecret}`, mail: mailOf(row, guardian.email) };
    });
    await this.email.sendTournamentConsentGivenEmail(outcome.mail.to, outcome.withdrawToken, outcome.mail);
    return { status: 'approved' };
  }

  async guardianDecline(token: string): Promise<{ status: 'declined' }> {
    const first = await this.byConsentToken(this.prisma, token);
    const keys = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, first.row.entry.tournamentId);
      const { row, hash } = await this.byConsentToken(tx, token);
      const now = this.clock.now();
      // A guardian's no also releases the child's age-proof file, through the same release the withdrawal and a removal
      // use (tournament-player-release.ts): the file is deleted after the commit and the key is cleared once it is gone, and a proof
      // that was waiting for a decision goes back to "none" so the registration leaves the age-proof queue. Everything
      // else on the registration stays as it was.
      const moved = await tx.tournamentPlayer.updateMany({
        where: { id: row.id, removedAt: null, consentStatus: 'pending', consentTokenHash: hash },
        data: {
          consentStatus: 'declined',
          consentTokenHash: null,
          consentTokenExpiresAt: null,
          ...ageProofFieldsAfterRelease(row.ageProofStatus),
        },
      });
      if (moved.count === 0) throw deadLink();
      await recordConsentEvent(tx, { kind: 'tournament_player', subjectId: row.id, event: 'declined', token, at: now });
      return [row.ageProofKey];
    });
    await removeAgeProofFiles(this.storage, this.logger, keys, { db: this.prisma, now: this.clock.now() });
    return { status: 'declined' };
  }

  /**
   * TRN-3D1. Opening the guardian's withdraw link (GET). Changes nothing. It answers 200 exactly when POSTing the same
   * token would work today, and returns only what names the child and the tournament (the same three fields the consent
   * page gets) and that the consent is `given`: no emergency contact, no phone, no date of birth, no address.
   *
   * A link whose consent has been withdrawn is DEAD, like every other dead link: withdrawing clears the withdraw link's
   * hash (the POST is unchanged), so a later GET cannot tell a withdrawn registration from a made-up token and answers
   * the one 404. The page treats that 404 as "this link is no longer active".
   */
  async guardianWithdrawView(token: string): Promise<{
    tournamentName: string;
    teamName: string;
    playerName: string;
    consent: 'given';
  }> {
    const { id, secret } = splitToken(token);
    const row = await this.prisma.tournamentPlayer.findUnique({ where: { id }, select: CONSENT_SELECT });
    // The same conditions guardianWithdraw applies, bound to the guardian's address NOW.
    const email = row?.user.guardian?.email?.trim();
    if (!row || !row.withdrawTokenHash || row.consentStatus !== 'given' || !email) throw deadLink();
    if (!sameHash(withdrawLinkHash(secret, email), row.withdrawTokenHash)) throw deadLink();
    return {
      tournamentName: row.entry.tournament.name,
      teamName: row.entry.team.name,
      playerName: handle(row.user.username, DEFAULT_CHILD_NAME),
      consent: 'given',
    };
  }

  /** The guardian's separate link. Works at any time while the consent it belongs to stands. */
  async guardianWithdraw(token: string): Promise<{ status: 'withdrawn' }> {
    const { id, secret } = splitToken(token);
    const first = await this.prisma.tournamentPlayer.findUnique({ where: { id }, select: CONSENT_SELECT });
    if (!first) throw deadLink();
    const result = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, first.entry.tournamentId);
      const row = await tx.tournamentPlayer.findUnique({ where: { id }, select: CONSENT_SELECT });
      // Bound to the guardian's address NOW: a replaced guardian's link no longer works.
      const email = row?.user.guardian?.email?.trim();
      if (!row || !row.withdrawTokenHash || row.consentStatus !== 'given' || !email) throw deadLink();
      const hash = withdrawLinkHash(secret, email);
      if (!sameHash(hash, row.withdrawTokenHash)) throw deadLink();

      const keys = await this.withdraw(tx, row, { withdrawTokenHash: hash });
      await recordConsentEvent(tx, { kind: 'tournament_player', subjectId: row.id, event: 'withdrawn', token, at: this.clock.now() });
      return { keys, mail: mailOf(row, email) };
    });
    await removeAgeProofFiles(this.storage, this.logger, result.keys, { db: this.prisma, now: this.clock.now() });
    await this.email.sendTournamentConsentWithdrawnEmail(result.mail.to, result.mail);
    return { status: 'withdrawn' };
  }

  // ---------- The adult player's own routes (signed in) ----------

  async selfConsent(userId: string, playerId: string, contact: EmergencyContactDto): Promise<{ status: 'given' }> {
    await this.inTournamentLock(playerId, userId, async (tx, row) => {
      this.assertOwnAdult(row, userId);
      if (row.removedAt !== null || row.entry.status !== 'approved' || !OPEN_STATUSES.includes(row.entry.tournament.status)) {
        throw new ForbiddenException(CONSENT_NOT_AVAILABLE_MESSAGE);
      }
      // Already given by this player and the details are still held: nothing to do. They are asked again when the details were
      // deleted (a lost place, then the team entered again). A guardian's earlier consent (the person has since become an
      // adult) is NOT the player's own, so they give it again.
      if (row.consentStatus === 'given' && row.consentBy === 'self' && hasContactOnFile(row.entry.tournament.status, row)) {
        throw new ForbiddenException(CONSENT_NOT_AVAILABLE_MESSAGE);
      }
      const now = this.clock.now();
      const moved = await tx.tournamentPlayer.updateMany({
        where: { id: row.id, userId, removedAt: null },
        data: {
          consentBy: 'self',
          consentStatus: 'given',
          consentGivenAt: now,
          consentWithdrawnAt: null,
          consentGuardianKey: null,
          consentTokenHash: null,
          consentTokenExpiresAt: null,
          withdrawTokenHash: null,
          ...contactData(contact),
        },
      });
      if (moved.count === 0) throw new ForbiddenException(CONSENT_NOT_AVAILABLE_MESSAGE);
    });
    return { status: 'given' };
  }

  async selfWithdraw(userId: string, playerId: string): Promise<{ status: 'withdrawn' }> {
    const keys = await this.inTournamentLock(playerId, userId, async (tx, row) => {
      this.assertOwnAdult(row, userId);
      if (row.removedAt !== null || row.consentStatus !== 'given' || row.consentBy !== 'self') {
        throw new ForbiddenException(CONSENT_NOT_AVAILABLE_MESSAGE);
      }
      return this.withdraw(tx, row, {});
    });
    await removeAgeProofFiles(this.storage, this.logger, keys, { db: this.prisma, now: this.clock.now() });
    return { status: 'withdrawn' };
  }

  // ---------- Helpers ----------

  // Withdrawal, the same for a guardian and an adult: the consent is withdrawn, what was typed or uploaded for this
  // registration is deleted, both tokens die, and the organiser and the player are told in-app. Returns the file keys
  // to remove after the commit.
  private async withdraw(
    tx: Tx,
    row: ConsentRow,
    guard: { withdrawTokenHash?: string },
  ): Promise<Array<string | null>> {
    const moved = await tx.tournamentPlayer.updateMany({
      where: { id: row.id, consentStatus: 'given', ...guard },
      data: {
        consentStatus: 'withdrawn',
        consentWithdrawnAt: this.clock.now(),
        ...RELEASED_PERSONAL_DATA,
        ...ageProofFieldsAfterRelease(row.ageProofStatus),
      },
    });
    if (moved.count === 0) throw deadLink();
    const organiserId = row.entry.team.createdById;
    if (organiserId) {
      await createTournamentNotice(tx, { userId: organiserId, actorId: null, type: 'tournament_consent_withdrawn', refId: row.id });
    }
    await createTournamentNotice(tx, { userId: row.userId, actorId: null, type: 'tournament_consent_withdrawn', refId: row.id });
    return [row.ageProofKey];
  }

  // The guardian-link lookup. Every failure is the same 404.
  private async byConsentToken(db: Tx | PrismaService, token: string) {
    const { id, secret } = splitToken(token);
    const row = await db.tournamentPlayer.findUnique({ where: { id }, select: CONSENT_SELECT });
    if (
      !row ||
      row.removedAt !== null ||
      row.consentStatus !== 'pending' ||
      !row.consentTokenHash ||
      !row.consentTokenExpiresAt ||
      row.consentTokenExpiresAt.getTime() <= this.clock.now().getTime() ||
      row.entry.status !== 'approved' ||
      !OPEN_STATUSES.includes(row.entry.tournament.status) ||
      row.user.accountStatus !== 'active' ||
      !row.user.isMinor
    ) {
      throw deadLink();
    }
    const guardian = guardianWeMayAsk(row.user);
    if (!guardian) throw deadLink();
    const hash = consentLinkHash(secret, guardian.email);
    if (!sameHash(hash, row.consentTokenHash)) throw deadLink();
    return { row, guardian, hash };
  }

  // A signed-in player's own registration, read under the tournament lock. Anything that is not theirs is a 404.
  private async inTournamentLock<T>(
    playerId: string,
    userId: string,
    work: (tx: Tx, row: ConsentRow) => Promise<T>,
  ): Promise<T> {
    const first = await this.prisma.tournamentPlayer.findFirst({
      where: { id: playerId, userId },
      select: { entry: { select: { tournamentId: true } } },
    });
    if (!first) throw new NotFoundException(PLAYER_NOT_FOUND_MESSAGE);
    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, first.entry.tournamentId);
      const row = await tx.tournamentPlayer.findFirst({ where: { id: playerId, userId }, select: CONSENT_SELECT });
      if (!row) throw new NotFoundException(PLAYER_NOT_FOUND_MESSAGE);
      return work(tx, row);
    });
  }

  // A minor can never approve, decline or withdraw for themselves, and neither can an account that is not active. Both
  // the stored flag and consentBy are checked, and the refusal never says which.
  private assertOwnAdult(row: ConsentRow, userId: string): void {
    if (
      row.userId !== userId ||
      row.user.accountStatus !== 'active' ||
      row.user.isMinor ||
      row.consentBy === 'none'
    ) {
      throw new ForbiddenException(CONSENT_NOT_AVAILABLE_MESSAGE);
    }
  }
}

function contactData(contact: EmergencyContactDto) {
  return {
    emergencyName: contact.emergencyName.trim(),
    emergencyRelationship: contact.emergencyRelationship.trim(),
    emergencyPhone: contact.emergencyPhone.trim(),
  };
}

function mailOf(row: ConsentRow, to: string): Mail {
  return {
    to,
    childName: handle(row.user.username, DEFAULT_CHILD_NAME),
    tournamentName: row.entry.tournament.name,
    teamName: row.entry.team.name,
  };
}
