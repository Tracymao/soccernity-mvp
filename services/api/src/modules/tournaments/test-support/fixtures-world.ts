import { TournamentWorld } from './in-memory-tournament-db';

// TRN-4B test support. Builds a tournament with areas of approved teams and one stage, in whatever shape a spec asks for, and records
// results on its matches. Every name is invented; nothing here knows a place, a count or a format of its own.

export interface LeagueOptions {
  id?: string;
  status?: string;
  timezone?: string;
  /** One entry per area: its name and how many approved teams it has. */
  areas: Array<[string, number]>;
  stage?: Record<string, unknown>;
  tournament?: Record<string, unknown>;
  /** Give every team an active organiser account (the public pages show a team only while its organiser is active). */
  organisers?: boolean;
}

export interface League {
  tournamentId: string;
  stageId: string;
  areaIds: string[];
  /** The entry ids of each area, in the order they were approved. */
  entries: string[][];
}

export function buildLeague(world: TournamentWorld, o: LeagueOptions): League {
  const tournamentId = o.id ?? 'trn-1';
  world.addTournament(tournamentId, { status: o.status ?? 'running', timezone: o.timezone ?? 'Europe/London', ...o.tournament });
  const areaIds = o.areas.map(([name]) => world.addArea(tournamentId, name));
  const stageId = world.addStage(tournamentId, 'League', undefined, { scope: 'per_area', format: 'round_robin', ...o.stage });
  const entries = o.areas.map(([name, count], a) =>
    Array.from({ length: count }, (_, i) => {
      const key = `${tournamentId}-${name}-${i + 1}`;
      if (o.organisers) world.addUser(`org-${key}`);
      const teamId = world.addTeam(key, o.organisers ? `org-${key}` : null, { name: `${name} Team ${i + 1}` });
      return world.addEntry(tournamentId, teamId, areaIds[a], 'approved', { decidedAt: new Date(Date.UTC(2026, 11, 1, 9, a * 60 + i)) });
    }),
  );
  return { tournamentId, stageId, areaIds, entries };
}

/** Records a confirmed, played result straight on the row (the matches service has its own specs). */
export function confirm(world: TournamentWorld, matchId: string, home: number, away: number, extra: Record<string, unknown> = {}) {
  const m = world.tournamentMatches.find((x) => x.id === matchId) as Record<string, any>;
  const winner = home === away ? null : home > away ? m.homeEntryId : m.awayEntryId;
  Object.assign(m, { status: 'confirmed', resultType: 'played', homeScore: home, awayScore: away, winnerEntryId: winner, resultEnteredAt: new Date('2026-12-05T12:00:00Z'), confirmedAt: new Date('2026-12-05T12:30:00Z'), ...extra });
}

export const matchesOf = (world: TournamentWorld, stageId: string, areaId: string | null = null) =>
  world.tournamentMatches.filter((m) => m.stageId === stageId && (m.areaId ?? null) === areaId);
