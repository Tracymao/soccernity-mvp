import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { hasBlockBetween, notBlockedWith } from '../block/block.util';
import {
  GUARDIAN_ASKED_TOO_OFTEN_MESSAGE,
  GUARDIAN_SAID_NO_RECENTLY_MESSAGE,
} from '../guardian-consent-history/guardian-consent-history.constants';
import { guardianSaidNoRecently, recordConsentEvent } from '../guardian-consent-history/guardian-consent-history';
import { BudgetReservation, GuardianRequestBudget } from '../guardian-consent-history/guardian-request-budget.service';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { AddTournamentPlayerDto } from './dto/tournament-player.dto';
import {
  ageProofFieldsAfterRelease,
  RELEASED_PERSONAL_DATA,
} from './tournament-player-release';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import {
  CANNOT_ADD_PLAYER_MESSAGE,
  GUARDIAN_CANT_BE_ASKED_MESSAGE,
  GUARDIAN_CONSENT_TOKEN_MS,
  PLAYER_NOT_FOUND_MESSAGE,
  PLAYERS_CLOSED_MESSAGE,
  RESEND_NOT_AVAILABLE_MESSAGE,
} from './tournament-player.constants';
import { consentLinkHash, guardianWeMayAsk, handle, newLinkSecret } from './tournament-consent.util';
import { deleteAgeProofObjects, removeAgeProofFiles } from './tournament-age-proof-file.util';
import { isEligibleByAge, readDateOfBirth } from './tournament-eligibility.util';
import { lockTournament } from './tournament-lock';
import { createTournamentNotice } from './tournament-notice';

// TRN-3A, stage 3. A team's organiser registers players from the team's roster for a tournament, removes them, and asks
// their guardian again. Rules every path here keeps:
//   - the caller must be the team's createdById (read inside the transaction holding the tournament lock), an active
//     adult, and the entry must be APPROVED. A new player can be added while the tournament is a draft or open
//     (even after team registration closed); never once it is running;
//   - adding fails with ONE plain answer for every reason (an unknown person, not on the roster, not active, blocked,
//     already registered, or not eligible by age), so the route never says which and never discloses an age;
//   - what comes back about a person is their public name (the username), the username and a clearance value. No age,
//     no date of birth, no contact detail, no guardian detail, no reject reason, no phone;
//   - the guardian phone the organiser may type for a minor is stored and returned by NO route in this phase;
//   - the guardian email is sent after the commit, so a link never goes out for a change that was rolled back.

const ADD_STATUSES = ['draft', 'open'];
const CHANGE_STATUSES = ['draft', 'open', 'running'];

const refused = () => new ForbiddenException(CANNOT_ADD_PLAYER_MESSAGE);
const notFound = () => new NotFoundException(PLAYER_NOT_FOUND_MESSAGE);

interface GuardianMail {
  to: string;
  token: string;
  childName: string;
  tournamentName: string;
  teamName: string;
}

@Injectable()
export class TournamentPlayersService {
  private readonly logger = new Logger(TournamentPlayersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: RegistrationEmailService,
    private readonly storage: StorageService,
    private readonly clearance: TournamentPlayerClearanceService,
    private readonly dobEncryption: DobEncryptionService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
    private readonly budget: GuardianRequestBudget,
  ) {}

  // ---------- Read ----------

  /** The registered players of one of the caller's own entries: public name, username and clearance. Nothing else. */
  async list(callerId: string, teamId: string, entryId: string) {
    const entry = await this.prisma.tournamentEntry.findFirst({
      where: { id: entryId, teamId, team: { is: { createdById: callerId } } },
      select: { id: true },
    });
    if (!entry) throw notFound();
    const rows = await this.prisma.tournamentPlayer.findMany({
      where: { entryId, removedAt: null, user: { is: notBlockedWith(callerId) } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { ...CLEARANCE_SELECT, user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } } },
    });
    return {
      items: rows.map((r) => ({
        id: r.id,
        publicName: resolvePublicName(r.user),
        username: r.user.username ?? null,
        clearance: this.clearance.clearanceOf(r),
      })),
    };
  }

  // ---------- Add ----------

  async add(callerId: string, teamId: string, entryId: string, dto: AddTournamentPlayerDto) {
    // The per-address allowance reserved inside the transaction, given back if the transaction does not commit.
    let reserved: BudgetReservation | null = null;
    const outcome = await this.prisma.$transaction(async (tx) => {
      const found = await tx.tournamentEntry.findFirst({ where: { id: entryId, teamId }, select: { tournamentId: true } });
      if (!found) throw refused();
      await lockTournament(tx, found.tournamentId);

      const entry = await tx.tournamentEntry.findFirst({
        where: { id: entryId, teamId, status: 'approved' },
        select: {
          id: true,
          tournamentId: true,
          team: { select: { createdById: true, name: true } },
          tournament: { select: { name: true, status: true, startDate: true, maxAgeYears: true } },
        },
      });
      if (!entry || entry.team.createdById !== callerId || !ADD_STATUSES.includes(entry.tournament.status)) throw refused();

      const caller = await tx.user.findUnique({ where: { id: callerId }, select: { accountStatus: true, isMinor: true } });
      if (!caller || caller.accountStatus !== 'active' || caller.isMinor) throw refused();

      const person = await tx.user.findUnique({
        where: { id: dto.userId },
        select: {
          id: true,
          ...PUBLIC_NAME_SELECT,
          accountStatus: true,
          isMinor: true,
          dateOfBirth: true,
          guardian: { select: { email: true, consentStatus: true } },
          guardianNoticeWithhold: { select: { id: true } },
          grassrootsMemberships: { where: { teamId }, select: { status: true, guardianApprovedAt: true } },
        },
      });
      if (!person || person.accountStatus !== 'active') throw refused();
      // An active place on THIS team's roster (a minor's place also needs the guardian's approval of the roster).
      const place = person.grassrootsMemberships[0];
      if (!place || place.status !== 'active' || (person.isMinor && place.guardianApprovedAt === null)) throw refused();
      if (await hasBlockBetween(tx, callerId, person.id)) throw refused();
      // Eligible by age ON THE START DATE, from the encrypted date of birth. isMinor is not used for this.
      if (!isEligibleByAge(readDateOfBirth(person.dateOfBirth, this.dobEncryption), entry.tournament)) throw refused();

      const existing = await tx.tournamentPlayer.findUnique({
        where: { tournamentId_userId: { tournamentId: entry.tournamentId, userId: person.id } },
        select: { id: true, removedAt: true },
      });
      // Already registered in this tournament (on this team or another).
      if (existing && existing.removedAt === null) throw refused();

      const id = existing?.id ?? randomUUID();
      const guardian = person.isMinor ? guardianWeMayAsk(person) : null;
      // A guardian who said no (declined or withdrew) in the last 30 days is not asked again, and one address gets only
      // so many new requests a day. Either way the player is still added; the manager is told why no email went out.
      let notAsked: string | null = null;
      if (guardian && (await guardianSaidNoRecently(tx, 'tournament_player', id, this.clock.now()))) {
        notAsked = GUARDIAN_SAID_NO_RECENTLY_MESSAGE;
      } else if (guardian) {
        reserved = await this.budget.reserveNew(guardian.email);
        if (!reserved) notAsked = GUARDIAN_ASKED_TOO_OFTEN_MESSAGE;
      }
      const link = guardian && !notAsked ? this.newLink(id, guardian.email) : null;
      // A fresh row, or the removed row reset: consent is asked again and nothing from the earlier registration carries
      // over (the proof, the consent status, the contact, the tokens, the phone). The earlier consent timestamps
      // (consentGivenAt, consentWithdrawnAt) are NOT reset: they stay as the record of what happened before.
      const fresh = {
        entryId: entry.id,
        addedById: callerId,
        removedAt: null,
        guardianPhone: person.isMinor ? (dto.guardianPhone?.trim() || null) : null,
        ageProofStatus: 'none',
        ageProofKey: null,
        ageProofSubmittedAt: null,
        ageProofDecidedAt: null,
        ageProofDecidedByAdminId: null,
        ageProofRejectReason: null,
        consentBy: person.isMinor ? 'guardian' : 'self',
        consentStatus: link ? 'pending' : 'none',
        consentTokenHash: link?.hash ?? null,
        consentTokenExpiresAt: link?.expiresAt ?? null,
        consentGuardianKey: null,
        withdrawTokenHash: null,
        emergencyName: null,
        emergencyRelationship: null,
        emergencyPhone: null,
      };
      let oldKey: string | null = null;
      if (existing) {
        oldKey = (await tx.tournamentPlayer.findUnique({ where: { id }, select: { ageProofKey: true } }))?.ageProofKey ?? null;
        await tx.tournamentPlayer.update({ where: { id }, data: fresh });
      } else {
        await tx.tournamentPlayer.create({ data: { id, tournamentId: entry.tournamentId, userId: person.id, ...fresh } });
      }
      await createTournamentNotice(tx, { userId: person.id, actorId: callerId, type: 'tournament_player_added', refId: id });
      if (link) await recordConsentEvent(tx, { kind: 'tournament_player', subjectId: id, event: 'requested', token: link.token, at: this.clock.now() });

      const mail: GuardianMail | null =
        guardian && link
          ? {
              to: guardian.email,
              token: link.token,
              childName: handle(person.username, 'Your child'),
              tournamentName: entry.tournament.name,
              teamName: entry.team.name,
            }
          : null;
      return {
        id,
        publicName: resolvePublicName(person),
        username: person.username ?? null,
        mail,
        guardianCantBeAsked: person.isMinor && !link,
        notAsked,
        oldKey,
      };
    }).catch(async (err: unknown) => {
      await this.budget.release(reserved);
      throw err;
    });

    if (outcome.mail) await this.email.sendTournamentGuardianConsentEmail(outcome.mail.to, outcome.mail.token, outcome.mail);
    await deleteAgeProofObjects(this.storage, this.logger, [outcome.oldKey], { db: this.prisma, now: this.clock.now() });
    return {
      id: outcome.id,
      publicName: outcome.publicName,
      username: outcome.username,
      clearance: await this.clearance.clearanceOfId(outcome.id),
      ...(outcome.guardianCantBeAsked ? { notice: outcome.notAsked ?? GUARDIAN_CANT_BE_ASKED_MESSAGE } : {}),
    };
  }

  // ---------- Remove ----------

  /**
   * Sets removedAt, deletes the private proof file and clears the emergency contact, the phone and every token. The
   * consent timestamps and the guardian key stay, for the audit. Adding the same person again reuses the row and resets
   * it. Not allowed once the tournament is over.
   */
  async remove(callerId: string, teamId: string, entryId: string, playerId: string): Promise<void> {
    const key = await this.prisma.$transaction(async (tx) => {
      const found = await tx.tournamentEntry.findFirst({
        where: { id: entryId, teamId, team: { is: { createdById: callerId } } },
        select: { tournamentId: true },
      });
      if (!found) throw notFound();
      await lockTournament(tx, found.tournamentId);

      const player = await tx.tournamentPlayer.findFirst({
        where: {
          id: playerId,
          entryId,
          removedAt: null,
          entry: { is: { team: { is: { createdById: callerId } } } },
        },
        select: { ageProofKey: true, ageProofStatus: true, consentStatus: true, tournament: { select: { status: true } } },
      });
      if (!player) throw notFound();
      if (!CHANGE_STATUSES.includes(player.tournament.status)) throw new ConflictException(PLAYERS_CLOSED_MESSAGE);

      const moved = await tx.tournamentPlayer.updateMany({
        where: { id: playerId, entryId, removedAt: null },
        data: { removedAt: this.clock.now(), ...RELEASED_PERSONAL_DATA, ...ageProofFieldsAfterRelease(player.ageProofStatus) },
      });
      if (moved.count === 0) throw notFound();
      // A request the guardian had not answered yet is cancelled by this removal (its link dies with the row's tokens).
      if (player.consentStatus === 'pending') {
        await recordConsentEvent(tx, { kind: 'tournament_player', subjectId: playerId, event: 'cancelled', at: this.clock.now() });
      }
      return player.ageProofKey;
    });
    // The file first; the registration's pointer is cleared only once it is gone, so a failed delete is retried.
    await removeAgeProofFiles(this.storage, this.logger, [key], { db: this.prisma, now: this.clock.now() });
  }

  // ---------- Resend ----------

  /** Replaces the guardian link (the old one dies) and emails the guardian again. */
  async resendConsent(callerId: string, teamId: string, entryId: string, playerId: string) {
    // The per-registration and per-address allowance reserved inside the transaction, given back if it does not commit.
    let reserved: BudgetReservation | null = null;
    const mail = await this.prisma.$transaction(async (tx) => {
      const found = await tx.tournamentEntry.findFirst({
        where: { id: entryId, teamId, team: { is: { createdById: callerId } } },
        select: { tournamentId: true },
      });
      if (!found) throw notFound();
      await lockTournament(tx, found.tournamentId);

      const player = await tx.tournamentPlayer.findFirst({
        where: { id: playerId, entryId, removedAt: null, entry: { is: { team: { is: { createdById: callerId } } } } },
        select: {
          ...CLEARANCE_SELECT,
          user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } },
          entry: {
            select: {
              ...CLEARANCE_SELECT.entry.select,
              team: { select: { name: true } },
              tournament: { select: { ...CLEARANCE_SELECT.entry.select.tournament.select, name: true } },
            },
          },
        },
      });
      if (!player) throw notFound();
      if (!CHANGE_STATUSES.includes(player.entry.tournament.status)) throw new ConflictException(PLAYERS_CLOSED_MESSAGE);

      const now = this.clearance.clearanceOf(player);
      // A link is only worth sending for a person who is still in play and whose guardian has not already answered.
      if (
        !player.user.isMinor ||
        now === 'removed' ||
        now === 'not_eligible' ||
        (player.consentStatus !== 'none' && player.consentStatus !== 'pending')
      ) {
        throw new ConflictException(RESEND_NOT_AVAILABLE_MESSAGE);
      }
      const guardian = guardianWeMayAsk(player.user);
      if (!guardian) throw new ForbiddenException(GUARDIAN_CANT_BE_ASKED_MESSAGE);
      // A guardian who said no in the last 30 days is not asked again, and a registration and an address can only be
      // sent so many requests a day. The IP limit on the route stays as it was.
      if (await guardianSaidNoRecently(tx, 'tournament_player', player.id, this.clock.now())) {
        throw new ConflictException(GUARDIAN_SAID_NO_RECENTLY_MESSAGE);
      }
      reserved = await this.budget.reserveResend(player.id, guardian.email);
      if (!reserved) throw new HttpException(GUARDIAN_ASKED_TOO_OFTEN_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);

      const link = this.newLink(player.id, guardian.email);
      const moved = await tx.tournamentPlayer.updateMany({
        where: { id: player.id, removedAt: null, consentStatus: { in: ['none', 'pending'] } },
        data: {
          consentBy: 'guardian',
          consentStatus: 'pending',
          consentTokenHash: link.hash,
          consentTokenExpiresAt: link.expiresAt,
        },
      });
      if (moved.count === 0) throw new ConflictException(RESEND_NOT_AVAILABLE_MESSAGE);
      await recordConsentEvent(tx, { kind: 'tournament_player', subjectId: player.id, event: 'requested', token: link.token, at: this.clock.now() });
      return {
        to: guardian.email,
        token: link.token,
        childName: handle(player.user.username, 'Your child'),
        tournamentName: player.entry.tournament.name,
        teamName: player.entry.team.name,
      } satisfies GuardianMail;
    }).catch(async (err: unknown) => {
      await this.budget.release(reserved);
      throw err;
    });
    await this.email.sendTournamentGuardianConsentEmail(mail.to, mail.token, mail);
    return { guardianAsked: true as const };
  }

  // ---------- Helpers ----------

  private newLink(playerId: string, guardianEmail: string) {
    const secret = newLinkSecret();
    return {
      token: `${playerId}.${secret}`,
      hash: consentLinkHash(secret, guardianEmail),
      expiresAt: new Date(this.clock.now().getTime() + GUARDIAN_CONSENT_TOKEN_MS),
    };
  }
}
