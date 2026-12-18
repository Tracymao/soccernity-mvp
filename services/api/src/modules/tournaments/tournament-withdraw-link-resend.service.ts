import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { GuardianRequestBudget } from '../guardian-consent-history/guardian-request-budget.service';
import { DEFAULT_CHILD_NAME } from './tournament-player.constants';
import { guardianAddressKey } from './tournament-player-clearance.service';
import { guardianWeMayAsk, handle, newLinkSecret, withdrawLinkHash } from './tournament-consent.util';
import { lockTournament } from './tournament-lock';

// The guardian asks for the withdraw link to be sent again (POST /public/tournament-consent/withdraw-link).
//
// The withdraw link is "{registrationId}.{secret}". The secret is never stored (only withdrawLinkHash(secret, address)
// is), so the link that was emailed cannot be rebuilt. A re-send therefore ROTATES the stored hash: it makes a new secret,
// replaces the hash and emails the new link to the guardian address on file. The link before it stops working from the
// moment the new hash is stored, and the email says so.
//
// Who is answered. The route answers the same words for every request (WITHDRAW_LINK_REQUEST_REPLY below) BEFORE any of
// this runs (the controller starts it with runInBackground, the way the other anonymous guardian-link routes do), so
// neither the reply nor the time it takes says anything about who is registered. A new link is made only for a registration whose guardian consent is given and not withdrawn, that is
// not removed, whose guardian is the one that approved (the address now on file is the one the consent was given to),
// is confirmed, has an address and has not had notices withheld. Any other state, an id that matches nothing, and an
// ask over the limit are a silent no-op: nothing is changed, nothing is counted against the registration that was not
// changed, and no email goes out.
//
// Order of work, and what can disagree.
//   1. In ONE transaction, under the tournament lock: read the registration, decide, count the ask against the
//      registration's limit (Redis), then replace the hash only if it is still the hash that was read. If the write does
//      not happen or the transaction fails, the count is given back.
//   2. After the commit: send the email.
// There is no outbox for this module, so the send cannot be part of the transaction. What can happen: the commit succeeds
// and the send fails (the provider is down, or is not configured). The stored hash is then new and no email carries it.
// Nothing is restored: the guardian asks again (each ask makes a new link and replaces the one before it, within the
// limit) and the new email carries the current one. The reverse cannot happen: no email is sent for a hash that was not
// committed. Two asks at the same moment are taken one at a time by the lock; the second replaces the first's hash, so
// exactly one stored hash is valid and it is the one in the last email made.
//
// History. The consent history has no event for this (its events describe consent being asked for or answered, and
// nothing about the registration's consent changes here), so no row is written. Nothing about the link is stored apart
// from the hash that was already stored.

/** The one answer, whatever the state of the registration (and sent before the work below starts). */
export const WITHDRAW_LINK_REQUEST_REPLY = { status: 'requested' } as const;

const SELECT = {
  id: true,
  removedAt: true,
  consentBy: true,
  consentStatus: true,
  consentGuardianKey: true,
  withdrawTokenHash: true,
  entry: {
    select: {
      tournamentId: true,
      team: { select: { name: true } },
      tournament: { select: { name: true } },
    },
  },
  user: {
    select: {
      username: true,
      guardian: { select: { email: true, consentStatus: true } },
      guardianNoticeWithhold: { select: { id: true } },
    },
  },
} satisfies Prisma.TournamentPlayerSelect;

type Row = Prisma.TournamentPlayerGetPayload<{ select: typeof SELECT }>;

interface Outcome {
  to: string;
  token: string;
  childName: string;
  tournamentName: string;
  teamName: string;
}

@Injectable()
export class TournamentWithdrawLinkResendService {
  private readonly logger = new Logger(TournamentWithdrawLinkResendService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: RegistrationEmailService,
    private readonly budget: GuardianRequestBudget,
  ) {}

  async resend(registrationId: string): Promise<void> {
    const first = await this.prisma.tournamentPlayer.findUnique({
      where: { id: registrationId },
      select: { entry: { select: { tournamentId: true } } },
    });
    if (!first) return;

    let counted = false;
    const outcome = await this.prisma
      .$transaction(async (tx): Promise<Outcome | null> => {
        await lockTournament(tx, first.entry.tournamentId);
        // Read again under the lock.
        const row = await tx.tournamentPlayer.findUnique({ where: { id: registrationId }, select: SELECT });
        const to = row ? this.addressToWrite(row) : null;
        if (!row || !to) return null;

        counted = await this.budget.reserveWithdrawLink(row.id);
        if (!counted) return null;

        const secret = newLinkSecret();
        const moved = await tx.tournamentPlayer.updateMany({
          where: {
            id: row.id,
            removedAt: null,
            consentBy: 'guardian',
            consentStatus: 'given',
            // Only if nothing has changed since the read: the same hash, and the same guardian's consent.
            withdrawTokenHash: row.withdrawTokenHash,
            consentGuardianKey: row.consentGuardianKey,
          },
          data: { withdrawTokenHash: withdrawLinkHash(secret, to) },
        });
        if (moved.count === 0) {
          await this.budget.releaseWithdrawLink(row.id);
          counted = false;
          return null;
        }
        return {
          to,
          token: `${row.id}.${secret}`,
          childName: handle(row.user.username, DEFAULT_CHILD_NAME),
          tournamentName: row.entry.tournament.name,
          teamName: row.entry.team.name,
        };
      })
      .catch(async (err: unknown) => {
        // The write did not commit: the count for it is given back.
        if (counted) await this.budget.releaseWithdrawLink(registrationId);
        throw err;
      });

    if (outcome) {
      const sent = await this.email.sendTournamentWithdrawLinkEmail(outcome.to, outcome.token, {
        childName: outcome.childName,
        tournamentName: outcome.tournamentName,
        teamName: outcome.teamName,
      });
      // The hash is already replaced. Nothing is undone; the guardian can ask again. No address, id or link is logged.
      if (!sent) this.logger.warn('A new withdraw link was stored but its email was not sent; the guardian can ask again.');
    }
  }

  // The address the new link is for, or null when this registration is not one a new link may be made for.
  private addressToWrite(row: Row): string | null {
    if (
      row.removedAt !== null ||
      row.consentBy !== 'guardian' ||
      row.consentStatus !== 'given' ||
      !row.withdrawTokenHash
    ) {
      return null;
    }
    const guardian = guardianWeMayAsk(row.user);
    if (!guardian) return null;
    // The consent stands only for the guardian it was given to.
    if (row.consentGuardianKey !== guardianAddressKey(guardian.email)) return null;
    return guardian.email;
  }
}
