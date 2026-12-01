import { Inject, Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { competitionNotFound } from '../competition/competition-lifecycle.service';
import { COMPETITION_LIVE_ENTRY } from '../competition/competition-visibility.filters';
import { conflict, notFound } from './competition-player.errors';
import { isPlayerVisible, votingState } from './competition-player.rules';

// R116 (B-100; #661 item 3, "voting rules reuse the Contest"). The Contest's rules
// (contest-voting.service.ts), per competition instead of per round:
//   * ONE vote per voter per competition (@@unique([competitionId, voterId])); own entry allowed.
//   * The same entry again is a no-op; another entry is 409 competition_already_voted.
//   * Cast or remove at any time while voting is open, and not after. A retraction deletes the row and the
//     event log keeps the history.
//   * Who counts is decided when the tally is taken (CONTEST_ELIGIBLE_USER, R117), not here; the guards on the
//     routes are the write block.
// Unlike the Contest, no response carries a vote count (counts are not shown while voting is open).

export interface CompetitionVoteState {
  competitionId: string;
  entryId: string;
  voted: boolean;
  callerVote: string | null;
}

@Injectable()
export class CompetitionVotingService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  /** POST /competitions/:id/votes */
  async castVote(voterId: string, competitionId: string, entryId: string): Promise<CompetitionVoteState> {
    try {
      await this.withVotingOpen(competitionId, entryId, async (tx, now) => {
        // Checked inside the lock: a removal takes the competition row FOR UPDATE, so a vote either commits
        // first (and is then freed) or waits, sees the removal here and is refused.
        const live = await tx.competitionEntry.count({ where: { id: entryId, ...COMPETITION_LIVE_ENTRY } });
        if (live === 0) throw this.notVotable();
        const existing = await tx.competitionVote.findUnique({
          where: { competitionId_voterId: { competitionId, voterId } },
        });
        if (existing) {
          if (existing.entryId === entryId) return;
          throw this.alreadyVoted(existing.entryId);
        }
        await tx.competitionVote.create({ data: { competitionId, voterId, entryId, createdAt: now } });
        await tx.competitionVoteEvent.create({
          data: { competitionId, voterId, entryId, action: 'cast', occurredAt: now },
        });
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError)) throw err;
      // The entry was deleted (its post, or its author's account) between the check and the insert.
      if (err.code === 'P2003') throw this.notVotable();
      if (err.code !== 'P2002') throw err;
      // A concurrent cast by the same account won the race.
      const winner = await this.prisma.competitionVote.findUnique({
        where: { competitionId_voterId: { competitionId, voterId } },
      });
      if (winner?.entryId !== entryId) throw this.alreadyVoted(winner?.entryId ?? null);
    }
    return this.stateFor(competitionId, entryId, voterId);
  }

  /** DELETE /competitions/:id/votes/:entryId. Idempotent: a no-op if the caller's vote is not on this entry. */
  async retractVote(voterId: string, competitionId: string, entryId: string): Promise<CompetitionVoteState> {
    await this.withVotingOpen(competitionId, entryId, async (tx, now) => {
      const existing = await tx.competitionVote.findUnique({
        where: { competitionId_voterId: { competitionId, voterId } },
      });
      if (!existing || existing.entryId !== entryId) return;
      await tx.competitionVote.delete({ where: { id: existing.id } });
      await tx.competitionVoteEvent.create({
        data: { competitionId, voterId, entryId, action: 'retract', occurredAt: now },
      });
    });
    return this.stateFor(competitionId, entryId, voterId);
  }

  // A SHARE lock on the competition row: an admin cancel, an extension and a moderator removal all take it
  // FOR UPDATE, so voting is judged against a state nobody is changing.
  private async withVotingOpen(
    competitionId: string,
    entryId: string,
    work: (tx: Prisma.TransactionClient, now: Date) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Competition" WHERE "id" = ${competitionId} FOR SHARE`;
      const c = await tx.competition.findUnique({
        where: { id: competitionId },
        select: { type: true, mechanism: true, status: true, votingClosesAt: true },
      });
      if (!c || !isPlayerVisible(c.status)) throw competitionNotFound();
      const now = this.clock.now();
      const state = votingState(c, now);
      if (state === 'not_available') throw conflict('competition_voting_not_available', 'This competition has no voting.');
      if (state === 'not_open') throw conflict('competition_voting_not_open', 'Voting has not opened yet.');
      if (state === 'closed') throw conflict('competition_voting_closed', 'Voting has closed.');
      const entry = await tx.competitionEntry.findFirst({ where: { id: entryId, competitionId }, select: { id: true } });
      if (!entry) throw notFound('competition_entry_not_found', 'Competition entry not found');
      await work(tx, now);
    });
  }

  private notVotable() {
    return conflict('competition_entry_not_votable', 'This entry cannot be voted on.');
  }

  private alreadyVoted(votedEntryId: string | null) {
    return conflict('competition_already_voted', 'You have already voted. Remove your vote first to vote for another entry.', {
      votedEntryId,
    });
  }

  private async stateFor(competitionId: string, entryId: string, voterId: string): Promise<CompetitionVoteState> {
    const mine = await this.prisma.competitionVote.findFirst({
      where: { competitionId, voterId, entry: COMPETITION_LIVE_ENTRY },
      select: { entryId: true },
    });
    return { competitionId, entryId, voted: mine?.entryId === entryId, callerVote: mine?.entryId ?? null };
  }
}
