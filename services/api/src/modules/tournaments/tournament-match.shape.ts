import { Prisma } from '@prisma/client';
import { RESULT_STATUSES } from './tournament-match.constants';

// TRN-4A. How a match row becomes a response, shared by the admin, manager and public routes so a side or a result is
// spelled one way everywhere. Nothing here reads or returns an admin id, a note, or anything about a person.

export const SIDE_ENTRY_SELECT = {
  select: { id: true, team: { select: { id: true, name: true } }, area: { select: { id: true, name: true } } },
} satisfies { select: Prisma.TournamentEntrySelect };

type SideEntry = Prisma.TournamentEntryGetPayload<typeof SIDE_ENTRY_SELECT>;

export interface MatchSide {
  /** The entry, for staff routes. Public and manager routes leave it out (see `exposeIds`). */
  entryId?: string | null;
  teamId: string | null;
  teamName: string | null;
  areaName: string | null;
  /** Text for a slot that is waiting for a result (TRN-4B defines what it stores). Null when a team is set. */
  slot: string | null;
}

export function shapeSide(entry: SideEntry | null, slot: string | null, exposeEntryId: boolean): MatchSide {
  const side: MatchSide = {
    teamId: entry?.team.id ?? null,
    teamName: entry?.team.name ?? null,
    areaName: entry?.area.name ?? null,
    slot: entry ? null : slot,
  };
  if (exposeEntryId) side.entryId = entry?.id ?? null;
  return side;
}

export interface MatchResultView {
  type: 'played' | 'walkover';
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  /** home, away, or null for a draw. A walkover always has a winner. */
  winner: 'home' | 'away' | null;
}

export interface MatchResultFields {
  status: string;
  resultType: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  winnerEntryId: string | null;
  homeEntryId: string | null;
  awayEntryId: string | null;
}

/** The result as everyone but staff sees it, or null while there is none. */
export function shapeResult(m: MatchResultFields): MatchResultView | null {
  if (!(RESULT_STATUSES as readonly string[]).includes(m.status) || (m.resultType !== 'played' && m.resultType !== 'walkover')) return null;
  const winner = m.winnerEntryId === null ? null : m.winnerEntryId === m.homeEntryId ? 'home' : m.winnerEntryId === m.awayEntryId ? 'away' : null;
  return {
    type: m.resultType,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    homePenalties: m.homePenalties,
    awayPenalties: m.awayPenalties,
    winner,
  };
}
