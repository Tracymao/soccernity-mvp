import { Prisma } from '@prisma/client';
import { FIXTURE_MESSAGES } from './tournament-fixture.constants';
import { badRequest, notFound } from './tournament-problem';

// TRN-4B. The reads every fixtures, standings, progression and bracket path shares, so a stage and its area are checked one way.

export const STAGE_SELECT = {
  id: true,
  tournamentId: true,
  name: true,
  scope: true,
  format: true,
  status: true,
  position: true,
  groupCount: true,
  groupSize: true,
  qualifiersPerGroup: true,
  bestRunnersUp: true,
  qualifiersPerArea: true,
  legs: true,
  pointsWin: true,
  pointsDraw: true,
  pointsLoss: true,
  tieBreakers: true,
  walkoverScore: true,
  matchLengthMinutes: true,
  seedingMode: true,
} satisfies Prisma.TournamentStageSelect;
export type StageRow = Prisma.TournamentStageGetPayload<{ select: typeof STAGE_SELECT }>;

export const TABLE_MATCH_SELECT = {
  id: true,
  matchNumber: true,
  groupLabel: true,
  tieNumber: true,
  scheduledAt: true,
  resultEnteredAt: true,
  homeEntryId: true,
  awayEntryId: true,
  status: true,
  resultType: true,
  homeScore: true,
  awayScore: true,
  walkoverWinnerEntryId: true,
} satisfies Prisma.TournamentMatchSelect;

export const TIE_MATCH_SELECT = {
  id: true,
  matchNumber: true,
  round: true,
  leg: true,
  tieNumber: true,
  areaId: true,
  status: true,
  resultType: true,
  homeEntryId: true,
  awayEntryId: true,
  homeScore: true,
  awayScore: true,
  homePenalties: true,
  awayPenalties: true,
  winnerEntryId: true,
  walkoverWinnerEntryId: true,
  homeSlot: true,
  awaySlot: true,
} satisfies Prisma.TournamentMatchSelect;

type Db = Prisma.TransactionClient | { tournamentStage: Prisma.TransactionClient['tournamentStage']; tournamentArea: Prisma.TransactionClient['tournamentArea'] };

export async function loadStage(db: Db, tournamentId: string, stageId: string): Promise<StageRow> {
  const stage = await db.tournamentStage.findFirst({ where: { id: stageId, tournamentId }, select: STAGE_SELECT });
  if (!stage) throw notFound('tournament_stage_not_found', 'Stage not found');
  return stage;
}

/** The area a request means for this stage: required for a per_area stage, refused for an overall one. */
export async function resolveArea(db: Db, tournamentId: string, stage: Pick<StageRow, 'scope'>, areaId: string | null | undefined): Promise<string | null> {
  if (stage.scope === 'overall') {
    if (areaId) throw badRequest('stage_area_not_allowed', FIXTURE_MESSAGES.areaNotAllowed);
    return null;
  }
  if (!areaId) throw badRequest('stage_area_required', FIXTURE_MESSAGES.areaRequired);
  const area = await db.tournamentArea.findFirst({ where: { id: areaId, tournamentId }, select: { id: true } });
  if (!area) throw badRequest('stage_area_invalid', FIXTURE_MESSAGES.areaInvalid);
  return areaId;
}

