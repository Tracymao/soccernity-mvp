import { Prisma } from '@prisma/client';
import { FIXTURE_MESSAGES, formatSlot } from './tournament-fixture.constants';
import { RESULT_STATUSES } from './tournament-match.constants';
import { conflict } from './tournament-problem';
import { resolveStageSettings } from './tournament-stage-settings';
import { STAGE_SELECT, TIE_MATCH_SELECT } from './tournament-stage.query';
import { tieOutcome, toTieLeg } from './tournament-tie';

// TRN-4B (Decision Log #805). WHAT A KNOCKOUT RESULT DOES TO THE BRACKET, inside the same transaction as the route that changed it.
//   afterConfirm   a tie is DECIDED when its every leg is confirmed: the winner is put into the next round's waiting slot(s). It is
//                  idempotent (a slot that has already been filled is no longer waiting, so a second call finds nothing to do).
//   beforeReopen   reopening a confirmed knockout result takes the winner back out of the next round and restores the waiting slot,
//                  PROVIDED the next match has no result yet; if it has one, the reopen is refused with a plain message naming it.
//   a stage        moves pending -> running when its first match gets a result, and to finished when every final that exists is confirmed.
// Nothing here changes the match state machine: it only reads statuses and writes the sides of a match that has no result.

type Tx = Prisma.TransactionClient;

interface ConfirmedMatch {
  id: string;
  stageId: string;
  areaId: string | null;
  tieNumber: number | null;
  round: number | null;
  groupLabel: string | null;
}

const hasResult = (m: { status: string; resultType: string | null }) => (RESULT_STATUSES as readonly string[]).includes(m.status) || m.resultType !== null;

async function stageOf(tx: Tx, stageId: string) {
  const stage = await tx.tournamentStage.findUnique({ where: { id: stageId }, select: STAGE_SELECT });
  if (!stage) throw new Error('stage missing');
  return { stage, settings: resolveStageSettings(stage) };
}

export async function afterConfirm(tx: Tx, m: ConfirmedMatch): Promise<void> {
  if (m.tieNumber === null) return;
  const { settings } = await stageOf(tx, m.stageId);
  const legs = await tx.tournamentMatch.findMany({ where: { stageId: m.stageId, areaId: m.areaId, tieNumber: m.tieNumber }, select: TIE_MATCH_SELECT });
  const outcome = tieOutcome(legs.map(toTieLeg), legs.length, settings.walkoverScore);
  if (!outcome.decided) {
    // Every leg is confirmed but the aggregate is level with no penalties: the confirm must not go through half-done.
    if (outcome.reason === 'level') throw conflict('tie_level', FIXTURE_MESSAGES.tieLevel);
    return;
  }
  const text = formatSlot({ kind: 'winner', tieNumber: m.tieNumber, twoLegs: legs.length > 1 });
  const waiting = await tx.tournamentMatch.findMany({
    where: { stageId: m.stageId, areaId: m.areaId, OR: [{ homeSlot: text }, { awaySlot: text }] },
    select: { id: true, homeSlot: true, awaySlot: true },
  });
  for (const w of waiting) {
    const data: Prisma.TournamentMatchUncheckedUpdateInput = {};
    if (w.homeSlot === text) Object.assign(data, { homeEntryId: outcome.winnerEntryId, homeSlot: null });
    if (w.awaySlot === text) Object.assign(data, { awayEntryId: outcome.winnerEntryId, awaySlot: null });
    await tx.tournamentMatch.update({ where: { id: w.id }, data });
  }
  await refreshFinished(tx, m.stageId);
}

export interface DependentMatch {
  id: string;
  matchNumber: number | null;
  roundLabel: string | null;
  status: string;
  resultType: string | null;
  homeEntryId: string | null;
  awayEntryId: string | null;
}

export interface DecidedTieDependents {
  winnerEntryId: string;
  twoLegs: boolean;
  /** The later-round matches that hold the winner. Normally one. */
  next: DependentMatch[];
  /** The first of them that already has a result: the one that makes a reopen refuse. */
  blocking: DependentMatch | undefined;
}

/**
 * THE ONE LOOKUP behind both the reopen guard (`beforeReopen`) and the warning the Reopen dialog shows (`reopenImpactOf`), so the two
 * can never disagree. Read-only. Null when the match is not part of a knockout tie, or the tie is not decided (every leg confirmed with a winner).
 */
export async function decidedTieDependents(tx: Tx, m: ConfirmedMatch, walkoverScore: number): Promise<DecidedTieDependents | null> {
  if (m.tieNumber === null) return null;
  const legs = await tx.tournamentMatch.findMany({ where: { stageId: m.stageId, areaId: m.areaId, tieNumber: m.tieNumber }, select: TIE_MATCH_SELECT });
  const outcome = tieOutcome(legs.map(toTieLeg), legs.length, walkoverScore);
  if (!outcome.decided) return null;
  const winner = outcome.winnerEntryId;
  const next: DependentMatch[] = m.round === null ? [] : await tx.tournamentMatch.findMany({
    where: { stageId: m.stageId, areaId: m.areaId, round: m.round + 1, tieNumber: { not: null }, OR: [{ homeEntryId: winner }, { awayEntryId: winner }] },
    select: { id: true, matchNumber: true, roundLabel: true, status: true, resultType: true, homeEntryId: true, awayEntryId: true },
  });
  return { winnerEntryId: winner, twoLegs: legs.length > 1, next, blocking: next.find(hasResult) };
}

export interface ReopenImpact {
  matchNumber: number | null;
  roundLabel: string | null;
  winnerName: string;
  hasResult: boolean;
}

/**
 * What reopening this match would do to the next one, for the Reopen dialog. Null unless the match is confirmed, a knockout tie, decided,
 * and its winner is already in a later match. Uses `decidedTieDependents`, the lookup `beforeReopen` refuses on. Sends nothing but the
 * match number, the round label, the winner's entry name and whether that match has a result.
 */
export async function reopenImpactOf(tx: Tx, m: ConfirmedMatch & { status: string }): Promise<ReopenImpact | null> {
  if (m.status !== 'confirmed' || m.tieNumber === null) return null;
  const { settings } = await stageOf(tx, m.stageId);
  const dep = await decidedTieDependents(tx, m, settings.walkoverScore);
  const target = dep?.blocking ?? dep?.next[0];
  if (!dep || !target) return null;
  const entry = await tx.tournamentEntry.findUnique({ where: { id: dep.winnerEntryId }, select: { team: { select: { name: true } } } });
  return { matchNumber: target.matchNumber, roundLabel: target.roundLabel, winnerName: entry?.team.name ?? '', hasResult: dep.blocking !== undefined };
}

export async function beforeReopen(tx: Tx, m: ConfirmedMatch): Promise<void> {
  const { stage, settings } = await stageOf(tx, m.stageId);
  if (m.tieNumber === null) {
    // A group or round-robin result decides who went through: once progression is applied it is not reopened from here.
    if (stage.format !== 'knockout') {
      const applied = await tx.tournamentStageAdvance.count({ where: { stageId: m.stageId, areaId: m.areaId } });
      if (applied > 0) throw conflict('progression_applied', FIXTURE_MESSAGES.progressionApplied);
    }
    return;
  }
  const dep = await decidedTieDependents(tx, m, settings.walkoverScore);
  if (dep) {
    const { winnerEntryId: winner, next, blocking, twoLegs } = dep;
    if (blocking) throw conflict('dependent_has_result', FIXTURE_MESSAGES.dependentHasResult(blocking.matchNumber), { matchNumber: blocking.matchNumber });
    if (next.length === 0 && stage.format === 'knockout') {
      // The final: its winner may already have been passed on.
      const applied = await tx.tournamentStageAdvance.count({ where: { stageId: m.stageId, areaId: m.areaId } });
      if (applied > 0) throw conflict('progression_applied', FIXTURE_MESSAGES.progressionApplied);
    }
    const text = formatSlot({ kind: 'winner', tieNumber: m.tieNumber, twoLegs });
    for (const n of next) {
      const data: Prisma.TournamentMatchUncheckedUpdateInput = {};
      if (n.homeEntryId === winner) Object.assign(data, { homeEntryId: null, homeSlot: text });
      if (n.awayEntryId === winner) Object.assign(data, { awayEntryId: null, awaySlot: text });
      await tx.tournamentMatch.update({ where: { id: n.id }, data });
    }
  }
  // A stage that finished on its final is running again once that result is open.
  await tx.tournamentStage.updateMany({ where: { id: m.stageId, status: 'finished' }, data: { status: 'running' } });
}

/** pending -> running when the stage's first match gets a result. Never moves a stage backwards or out of finished. */
export async function markRunning(tx: Tx, stageId: string): Promise<void> {
  await tx.tournamentStage.updateMany({ where: { id: stageId, status: 'pending' }, data: { status: 'running' } });
}

/** finished when every area that has knockout matches has its final (the last round) confirmed. Only moves forward. */
export async function refreshFinished(tx: Tx, stageId: string): Promise<void> {
  const stage = await tx.tournamentStage.findUnique({ where: { id: stageId }, select: { status: true, format: true } });
  if (!stage || stage.status === 'finished' || stage.format === 'round_robin') return;
  const ko = await tx.tournamentMatch.findMany({ where: { stageId, tieNumber: { not: null } }, select: { areaId: true, round: true, status: true } });
  if (ko.length === 0) return;
  const areas = new Map<string, typeof ko>();
  for (const r of ko) areas.set(r.areaId ?? '', [...(areas.get(r.areaId ?? '') ?? []), r]);
  const done = [...areas.values()].every((rows) => {
    const last = Math.max(...rows.map((r) => r.round ?? 0));
    return rows.filter((r) => (r.round ?? 0) === last).every((r) => r.status === 'confirmed');
  });
  if (done) await tx.tournamentStage.updateMany({ where: { id: stageId, status: { not: 'finished' } }, data: { status: 'finished' } });
}
