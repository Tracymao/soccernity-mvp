import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { Clearance } from './tournament-player.constants';
import { isEligibleByAge, readDateOfBirth } from './tournament-eligibility.util';

// TRN-3A. WHETHER A PLAYER MAY BE NAMED ON A TEAM SHEET. This file is the only place that decides.
//
// It is computed on EVERY read from current data and never stored, so a changed start date or age limit, a withdrawn
// consent, a replaced guardian, a suspended account, a player who has left the roster or an entry that is no longer
// approved takes effect at once, with nothing to refresh. Anything unclear fails closed (talent-eligibility.util.ts
// precedent: "anything unclear is excluded").
//
// Order of evaluation, first match wins:
//   removed             the row is removed, the entry is not approved, the tournament is cancelled, the account is not
//                       active, or the person is no longer an ACTIVE member of the team's roster (a minor's membership
//                       also needs the guardian's approval, guardianApprovedAt)
//   not_eligible        too old on the tournament's start date, or the date of birth cannot be read
//   consent_withdrawn   consent was declined or withdrawn
//   awaiting_age_proof  no approved age proof
//   awaiting_guardian   a minor whose guardian has not (validly) consented, or the emergency contact is missing (not asked once the
//                       tournament is finished: the contact is released then, TRN-4F1)
//   awaiting_player_consent   the same for an adult, who consents for themselves
//   cleared             everything above passes
//
// Age uses the account's encrypted date of birth and the tournament's startDate (calculateAge). The stored
// User.isMinor flag is NOT used for eligibility; it only decides WHO gives consent.

/** Identifies the guardian address a consent was given to, without storing the address twice. */
export function guardianAddressKey(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/**
 * Whether the registration still holds what a consent came with. The emergency contact is released when a place is lost (the
 * person is then asked again) and when a tournament is finished (nobody is asked then, TRN-4F1).
 */
export function hasContactOnFile(tournamentStatus: string, player: { emergencyName: string | null; emergencyPhone: string | null }): boolean {
  return tournamentStatus === 'finished' || (filled(player.emergencyName) && filled(player.emergencyPhone));
}

/** Exactly what the evaluator reads. `dateOfBirth` is the ENCRYPTED stored value; it is never returned by any route. */
export const CLEARANCE_SELECT = {
  id: true,
  removedAt: true,
  ageProofStatus: true,
  consentBy: true,
  consentStatus: true,
  consentGuardianKey: true,
  emergencyName: true,
  emergencyPhone: true,
  entry: {
    select: {
      status: true,
      teamId: true,
      tournament: { select: { status: true, startDate: true, maxAgeYears: true } },
    },
  },
  user: {
    select: {
      accountStatus: true,
      isMinor: true,
      dateOfBirth: true,
      guardian: { select: { email: true, consentStatus: true } },
      guardianNoticeWithhold: { select: { id: true } },
      grassrootsMemberships: { select: { teamId: true, status: true, guardianApprovedAt: true } },
    },
  },
} satisfies Prisma.TournamentPlayerSelect;

export type ClearancePlayer = Prisma.TournamentPlayerGetPayload<{ select: typeof CLEARANCE_SELECT }>;

const filled = (v: string | null | undefined): boolean => typeof v === 'string' && v.trim().length > 0;

/**
 * The decision, as a pure function of one loaded player (so every branch is unit-testable with no database).
 * `dob` is the decrypted date of birth, or null when it is missing or unreadable.
 */
export function evaluateClearance(player: ClearancePlayer, dob: Date | null): Clearance {
  const { entry, user } = player;
  const tournament = entry.tournament;

  // removed
  if (player.removedAt !== null) return 'removed';
  if (entry.status !== 'approved') return 'removed';
  if (tournament.status === 'cancelled') return 'removed';
  if (user.accountStatus !== 'active') return 'removed';
  const place = user.grassrootsMemberships.find((m) => m.teamId === entry.teamId && m.status === 'active');
  if (!place) return 'removed';
  if (user.isMinor && place.guardianApprovedAt === null) return 'removed';

  // not_eligible (fails closed on a missing date of birth or start date)
  if (!isEligibleByAge(dob, tournament)) return 'not_eligible';

  if (player.consentStatus === 'withdrawn' || player.consentStatus === 'declined') return 'consent_withdrawn';

  if (player.ageProofStatus !== 'approved') return 'awaiting_age_proof';

  // TRN-4F1 (Decision Log #808, DEFAULT): the emergency contact is released when a tournament is finished ("kept for this
  // tournament only"), so on a finished tournament the contact is no longer a condition: without this every player of a
  // finished tournament would drop off the public squad, the public team sheets and the scorers. Everything else above and
  // below still has to hold (consent given and not withdrawn, an approved age proof, age, the roster place, the account).
  const contactOnFile = hasContactOnFile(tournament.status, player);

  if (user.isMinor) {
    const guardian = user.guardian;
    const consented =
      player.consentBy === 'guardian' &&
      player.consentStatus === 'given' &&
      !!guardian &&
      guardian.consentStatus === 'confirmed' &&
      filled(guardian.email) &&
      player.consentGuardianKey === guardianAddressKey(guardian.email) &&
      user.guardianNoticeWithhold === null;
    return consented && contactOnFile ? 'cleared' : 'awaiting_guardian';
  }

  const consented = player.consentBy === 'self' && player.consentStatus === 'given';
  return consented && contactOnFile ? 'cleared' : 'awaiting_player_consent';
}

/**
 * A Prisma `where` fragment for "cleared", for phase 4's team sheets and the public squad to put in a query. It is a
 * PREFILTER: it carries every rule a database can check, but not the three that need code (the roster place on THIS
 * team, a consent still bound to the guardian's current address, and age, which needs the decrypted date of birth).
 * A row that passes it is NOT yet cleared. Always run the rows through `clearanceOf` / `findCleared`, which is why this
 * is the only way the service hands them out.
 */
export function clearedPlayerWhere(): Prisma.TournamentPlayerWhereInput {
  return {
    removedAt: null,
    ageProofStatus: 'approved',
    consentStatus: 'given',
    // The contact is a condition until the tournament is finished (TRN-4F1: it is released then).
    AND: [
      {
        OR: [
          { emergencyName: { not: null }, emergencyPhone: { not: null } },
          { entry: { is: { tournament: { is: { status: 'finished' } } } } },
        ],
      },
    ],
    entry: { is: { status: 'approved', tournament: { is: { status: { not: 'cancelled' } } } } },
    OR: [
      { consentBy: 'self', user: { is: { accountStatus: 'active', isMinor: false } } },
      {
        consentBy: 'guardian',
        user: {
          is: {
            accountStatus: 'active',
            isMinor: true,
            guardian: { is: { consentStatus: 'confirmed' } },
            guardianNoticeWithhold: { is: null },
          },
        },
      },
    ],
  };
}

@Injectable()
export class TournamentPlayerClearanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
  ) {}

  /** The clearance of one loaded player (select it with CLEARANCE_SELECT). */
  clearanceOf(player: ClearancePlayer): Clearance {
    return evaluateClearance(player, readDateOfBirth(player.user.dateOfBirth, this.dobEncryption));
  }

  /** Loads the player and decides. A player that does not exist is `removed`. */
  async clearanceOfId(playerId: string): Promise<Clearance> {
    const player = await this.prisma.tournamentPlayer.findUnique({ where: { id: playerId }, select: CLEARANCE_SELECT });
    return player ? this.clearanceOf(player) : 'removed';
  }

  async isPlayerCleared(playerId: string): Promise<boolean> {
    return (await this.clearanceOfId(playerId)) === 'cleared';
  }

  /**
   * The players matching `where` that are cleared RIGHT NOW: the database prefilter first, then the full decision on
   * every row it lets through. This is how phase 4 and the public squad ask "who is cleared".
   */
  async findCleared<S extends Prisma.TournamentPlayerSelect>(
    where: Prisma.TournamentPlayerWhereInput,
    select: S,
    options: { orderBy?: Prisma.TournamentPlayerOrderByWithRelationInput[]; take?: number } = {},
  ): Promise<Array<Prisma.TournamentPlayerGetPayload<{ select: S }>>> {
    const rows = await this.prisma.tournamentPlayer.findMany({
      where: { AND: [where, clearedPlayerWhere()] },
      orderBy: options.orderBy,
      // Rows that fail the full decision are dropped after the read, so a page is read generously and cut here.
      select: { ...CLEARANCE_SELECT, ...(select as object) } as Prisma.TournamentPlayerSelect,
    });
    const cleared = rows.filter((r) => this.clearanceOf(r as unknown as ClearancePlayer) === 'cleared');
    return (options.take ? cleared.slice(0, options.take) : cleared) as unknown as Array<
      Prisma.TournamentPlayerGetPayload<{ select: S }>
    >;
  }
}
