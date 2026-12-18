import { ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Competition, Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { markOpensNotificationsRead } from './competition-notification.util';
import { COMPETITION_MAX_FIXTURES, COMPETITION_MIN_FIXTURES, CompetitionStatus } from './competition.constants';
import { badRequest, hasVoting } from './competition.rules';

// R115 (B-100): the Competition state machine, one guarded method per transition.
//
//   draft -> open -> closed -> scored (prediction) | judged (commentary) -> published
//   cancel: from anything except published
//
// Every method locks the competition row, so two callers (an admin, and later R117's scheduler)
// serialise. A call whose target state the competition is ALREADY in changes nothing and returns
// changed: false; any other illegal call is a 409 competition_illegal_transition. All instants are UTC.
// Scoring, ranking and points are passed in as `work` (CompetitionResultsService, R117), so they commit or
// roll back together with the status change; no notification here.

export type CompetitionAction = 'open' | 'close' | 'score' | 'judge' | 'publish' | 'cancel';

const TRANSITIONS: Record<CompetitionAction, { from: readonly CompetitionStatus[]; to: CompetitionStatus }> = {
  open: { from: ['draft'], to: 'open' },
  close: { from: ['open'], to: 'closed' },
  score: { from: ['closed'], to: 'scored' },
  judge: { from: ['closed'], to: 'judged' },
  publish: { from: ['scored', 'judged'], to: 'published' },
  cancel: { from: ['draft', 'open', 'closed', 'scored', 'judged'], to: 'cancelled' },
};

export interface TransitionResult {
  competition: Competition;
  changed: boolean;
}

/** Run inside the transition's transaction, with the competition row locked, before the status changes. */
export type TransitionWork = (tx: Prisma.TransactionClient, competition: Competition) => Promise<void>;

/**
 * Run inside the same transaction, after the competition row was updated, and only when something really changed (a
 * repeat that changes nothing does not run it). The admin routes write their audit row here, so the change and its
 * record commit or roll back together. Receives the updated competition.
 */
export type TransitionAudit = (tx: Prisma.TransactionClient, competition: Competition) => Promise<unknown>;

// Scoring or tallying a large competition takes far longer than Prisma's 5-second default.
const TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 } as const;

export interface ExtendClosingInput {
  closesAt?: Date;
  votingClosesAt?: Date;
}

export function competitionConflict(code: string, message: string, extra: Record<string, unknown> = {}): ConflictException {
  return new ConflictException({ statusCode: 409, error: 'Conflict', code, message, ...extra });
}

export function competitionNotFound(): NotFoundException {
  return new NotFoundException({ statusCode: 404, error: 'Not Found', code: 'competition_not_found', message: 'Competition not found' });
}

/** Locks the competition row for the transaction and returns it, or 404. */
export async function lockCompetition(tx: Prisma.TransactionClient, id: string): Promise<Competition> {
  await tx.$queryRaw`SELECT 1 FROM "Competition" WHERE "id" = ${id} FOR UPDATE`;
  const competition = await tx.competition.findUnique({ where: { id } });
  if (!competition) throw competitionNotFound();
  return competition;
}

@Injectable()
export class CompetitionLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  open(id: string, now: Date = this.clock.now(), audit?: TransitionAudit): Promise<TransitionResult> {
    return this.transition(id, 'open', audit, async (tx, c) => {
      if (c.closesAt.getTime() <= now.getTime()) {
        throw competitionConflict('competition_closes_at_passed', 'The closing date has passed; change it before opening');
      }
      if (c.type === 'prediction') {
        const fixtures = await tx.competitionFixture.count({ where: { competitionId: c.id, voidedAt: null } });
        if (fixtures < COMPETITION_MIN_FIXTURES || fixtures > COMPETITION_MAX_FIXTURES) {
          throw competitionConflict('competition_fixtures_required', 'A prediction competition needs 1 to 10 fixtures to open');
        }
      }
      return { openedAt: now };
    });
  }

  close(id: string, now: Date = this.clock.now(), audit?: TransitionAudit): Promise<TransitionResult> {
    return this.transition(id, 'close', audit, async () => ({ closedAt: now }));
  }

  /** The scheduler's close: refused unless closesAt has passed, judged under the lock (it may just have moved). */
  closeIfDue(id: string, now: Date = this.clock.now()): Promise<TransitionResult> {
    return this.transition(id, 'close', undefined, async (_tx, c) => {
      if (c.closesAt.getTime() > now.getTime()) {
        throw competitionConflict('competition_not_due', 'closesAt has not passed');
      }
      return { closedAt: now };
    });
  }

  markScored(id: string, now: Date = this.clock.now(), work?: TransitionWork, audit?: TransitionAudit): Promise<TransitionResult> {
    return this.transition(id, 'score', audit, async (tx, c) => {
      this.assertType(c, 'prediction', 'score');
      await work?.(tx, c);
      return { resultsReadyAt: now };
    });
  }

  markJudged(id: string, now: Date = this.clock.now(), work?: TransitionWork, audit?: TransitionAudit): Promise<TransitionResult> {
    return this.transition(id, 'judge', audit, async (tx, c) => {
      this.assertType(c, 'commentary', 'judge');
      if (hasVoting(c.mechanism) && c.votingClosesAt && now.getTime() < c.votingClosesAt.getTime()) {
        throw competitionConflict('competition_voting_still_open', 'Voting has not closed yet');
      }
      await work?.(tx, c);
      return { resultsReadyAt: now };
    });
  }

  publish(id: string, now: Date = this.clock.now(), work?: TransitionWork, audit?: TransitionAudit): Promise<TransitionResult> {
    return this.transition(id, 'publish', audit, async (tx, c) => {
      await work?.(tx, c);
      return { publishedAt: now };
    });
  }

  cancel(id: string, now: Date = this.clock.now(), audit?: TransitionAudit): Promise<TransitionResult> {
    return this.transition(id, 'cancel', audit, async (tx) => {
      await markOpensNotificationsRead(tx, id);
      return { cancelledAt: now };
    });
  }

  /**
   * The only edit after Open. closesAt moves later while the competition is open; votingClosesAt moves
   * later while it is open or closed (voting runs after entries close) and before voting has ended.
   * Repeating the stored value is not a change.
   */
  async extendClosingDate(
    id: string,
    input: ExtendClosingInput,
    now: Date = this.clock.now(),
    audit?: TransitionAudit,
  ): Promise<TransitionResult> {
    return this.prisma.$transaction(async (tx) => {
      const c = await lockCompetition(tx, id);
      if (c.status !== 'open' && c.status !== 'closed') {
        throw competitionConflict('competition_not_extendable', `A ${c.status} competition's dates cannot be extended`, {
          from: c.status,
        });
      }
      const data: { closesAt?: Date; votingClosesAt?: Date } = {};

      if (input.closesAt && input.closesAt.getTime() !== c.closesAt.getTime()) {
        if (c.status !== 'open') {
          throw competitionConflict('competition_not_extendable', 'Entries have closed; closesAt can no longer change', {
            from: c.status,
          });
        }
        if (input.closesAt.getTime() < c.closesAt.getTime() || input.closesAt.getTime() <= now.getTime()) {
          throw badRequest('competition_not_an_extension', 'closesAt can only move later, to a time in the future');
        }
        data.closesAt = input.closesAt;
      }

      if (input.votingClosesAt && input.votingClosesAt.getTime() !== c.votingClosesAt?.getTime()) {
        if (!hasVoting(c.mechanism) || !c.votingClosesAt) {
          throw badRequest('competition_voting_not_applicable', 'votingClosesAt is only for a community-voted competition');
        }
        if (c.status === 'closed' && now.getTime() >= c.votingClosesAt.getTime()) {
          throw competitionConflict('competition_voting_already_closed', 'Voting has already closed');
        }
        if (input.votingClosesAt.getTime() < c.votingClosesAt.getTime()) {
          throw badRequest('competition_not_an_extension', 'votingClosesAt can only move later');
        }
        data.votingClosesAt = input.votingClosesAt;
      }

      if (Object.keys(data).length === 0) return { competition: c, changed: false };

      const closesAt = data.closesAt ?? c.closesAt;
      const votingClosesAt = data.votingClosesAt ?? c.votingClosesAt;
      if (votingClosesAt && votingClosesAt.getTime() <= closesAt.getTime()) {
        throw badRequest('competition_voting_closes_too_early', 'votingClosesAt must be after closesAt');
      }
      const updated = await tx.competition.update({ where: { id }, data });
      if (audit) await audit(tx, updated);
      return { competition: updated, changed: true };
    });
  }

  private assertType(c: Competition, type: string, action: CompetitionAction): void {
    if (c.type !== type) {
      throw competitionConflict('competition_illegal_transition', `A ${c.type} competition cannot be ${TRANSITIONS[action].to}`, {
        from: c.status,
        action,
      });
    }
  }

  private async transition(
    id: string,
    action: CompetitionAction,
    audit: TransitionAudit | undefined,
    guard: (tx: Prisma.TransactionClient, c: Competition) => Promise<Prisma.CompetitionUpdateInput>,
  ): Promise<TransitionResult> {
    const { from, to } = TRANSITIONS[action];
    return this.prisma.$transaction(async (tx) => {
      const c = await lockCompetition(tx, id);
      if (c.status === to) {
        return { competition: c, changed: false };
      }
      if (!from.includes(c.status as CompetitionStatus)) {
        throw competitionConflict('competition_illegal_transition', `A ${c.status} competition cannot be ${to}`, {
          from: c.status,
          action,
        });
      }
      const data = await guard(tx, c);
      const updated = await tx.competition.update({ where: { id }, data: { ...data, status: to } });
      if (audit) await audit(tx, updated);
      return { competition: updated, changed: true };
    }, TX_OPTIONS);
  }
}
