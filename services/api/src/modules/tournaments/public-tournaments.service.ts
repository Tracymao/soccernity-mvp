import { openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_NAME_SELECT } from '../users/public-name.util';
import { PublicAreaTeamsQueryDto, PublicTournamentsQueryDto } from './dto/public-tournaments-query.dto';
import { PUBLIC_AREA_TEAMS_MAX, PUBLIC_TOURNAMENT_STATUSES, PUBLIC_TOURNAMENTS_MAX } from './tournament.constants';
import {
  decodePublicAreaTeamCursor,
  decodePublicTournamentCursor,
  encodePublicAreaTeamCursor,
  encodePublicTournamentCursor,
} from './tournament.cursor';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { dateToDay, todayIn } from './tournament-time.util';
import { ADMIN_ACTION_LOG_ACTIONS as ACTIONS } from '../admin-action-log/admin-action-log.constants';

// TRN-2A. What a signed-out visitor may read. Allow-rules, the public-talents precedent: a field or a row is shown
// only if it is named here, and anything unclear is left out.
//   - Only an open, running or finished tournament. Never a draft, never a cancelled one, and a hidden one answers
//     exactly like one that does not exist.
//   - Only an APPROVED entry, and only if the team is still run by an active account (a team nobody runs, or whose
//     organiser is not active, is not shown: it is unclear who it speaks for). The same filter feeds the counts, so
//     a number never disagrees with the list.
//   - A team is its name and its city. Nothing about any person: no organiser, no member, no age, no id of a user.
//   - TRN-4E: the detail read carries each stage's id (and only the id, name and status), because the public standings and
//     bracket routes are read by stage id. The list read does not: nothing in the web reads a stage id from a list.
//   - maxAgeYears is a rule of the tournament, not a fact about anyone, and is shown.
//   - TRN-3A: a team's CLEARED players are listed by public name only when the tournament's showPlayerNames switch is on
//     (superadmin only) AND the caller is signed in, and every allow-rule is evaluated again on every read (see teamPlayers).
//   - TRN-2D1: both lists page with a keyset cursor. With no `limit` a page is as long as the server cap (so a client
//     that sends nothing sees what it always saw); a `limit` above the cap is clamped, never refused.

const TOURNAMENT_NOT_FOUND = 'Tournament not found';

const SHOWN_ENTRY: Prisma.TournamentEntryWhereInput = {
  status: 'approved',
  team: { is: { createdBy: { is: { accountStatus: 'active' } } } },
};

const PUBLIC_TOURNAMENT_SELECT = {
  id: true,
  name: true,
  country: true,
  regionName: true,
  areaLabel: true,
  maxAgeYears: true,
  status: true,
  startDate: true,
  registrationClosedAt: true,
  stages: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { name: true, status: true } },
} satisfies Prisma.TournamentSelect;

type PublicTournamentRow = Prisma.TournamentGetPayload<{ select: typeof PUBLIC_TOURNAMENT_SELECT }>;

function shape(t: PublicTournamentRow) {
  return {
    id: t.id,
    name: t.name,
    country: t.country,
    regionName: t.regionName,
    areaLabel: t.areaLabel,
    maxAgeYears: t.maxAgeYears,
    status: t.status,
    startDate: t.startDate ? dateToDay(t.startDate) : null,
    registrationOpen: t.status === 'open' && t.registrationClosedAt === null,
    stages: t.stages.map((s) => ({ name: s.name, status: s.status })),
  };
}

// No `limit` gives a full page of `max`; a limit above `max` is clamped to it.
function pageSize(requested: number | undefined, max: number): number {
  return Math.min(requested ?? max, max);
}

@Injectable()
export class PublicTournamentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
  ) {}

  async list(query: PublicTournamentsQueryDto) {
    // The route's validation already refuses a draft or cancelled status; this is the second lock. A status that is
    // not public is never queried at all.
    const isPublic = (s: string) => (PUBLIC_TOURNAMENT_STATUSES as readonly string[]).includes(s);
    if (query.status !== undefined && !isPublic(query.status)) return { items: [], nextCursor: null };
    const limit = pageSize(query.limit, PUBLIC_TOURNAMENTS_MAX);
    // Public route, no sign-in: the signed-out page limit applies. Past it the answer is an empty last page.
    const opened = openCursor(query.cursor, 'tournaments:list', false);
    if (opened.exhausted) return { items: [], nextCursor: null };
    const cursor = opened.inner ? decodePublicTournamentCursor(opened.inner) : null;
    const rows = await this.prisma.tournament.findMany({
      where: {
        status: query.status ?? { in: [...PUBLIC_TOURNAMENT_STATUSES] },
        country: query.country,
        ...(cursor && {
          OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { ...PUBLIC_TOURNAMENT_SELECT, createdAt: true },
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(shape),
      nextCursor:
        rows.length > limit && last
          ? sealCursor(encodePublicTournamentCursor({ createdAt: last.createdAt, id: last.id }), 'tournaments:list', opened.pages + 1)
          : null,
    };
  }

  async detail(id: string) {
    const t = await this.visible(id, {
      ...PUBLIC_TOURNAMENT_SELECT,
      stages: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, name: true, status: true } },
      areas: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, name: true } },
      timezone: true,
    });
    const counts = await this.prisma.tournamentEntry.groupBy({
      by: ['areaId'],
      where: { tournamentId: id, ...SHOWN_ENTRY },
      _count: { _all: true },
    });
    const byArea = new Map(counts.map((c) => [c.areaId, c._count._all]));
    const { areas, timezone, ...rest } = t;
    return {
      ...shape(rest),
      // TRN-4L1 (Decision Log #853): the day the tournament was really started, in its own timezone, read from the
      // `tournament.started` audit row. An added field only. Null for a tournament that has not started, or one whose
      // start left no row; the web then keeps saying only "Started". No column, no migration.
      startedOn: await this.startedOn(id, t.status, timezone),
      // TRN-4E: the detail read adds each stage's id (see the note at the top). Nothing else of a stage is added.
      stages: t.stages.map((s) => ({ id: s.id, name: s.name, status: s.status })),
      areas: areas.map((a) => ({ id: a.id, name: a.name, approvedTeamCount: byArea.get(a.id) ?? 0 })),
    };
  }

  private async startedOn(id: string, status: string, timezone: string): Promise<string | null> {
    if (status !== 'running' && status !== 'finished') return null;
    const row = await this.prisma.adminActionLog.findFirst({
      where: { action: ACTIONS.TOURNAMENT_STARTED, targetType: 'tournament', targetId: id },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
    return row ? todayIn(timezone, row.createdAt) : null;
  }

  async areaTeams(id: string, areaId: string, query: PublicAreaTeamsQueryDto = {}) {
    const tournament = await this.visible(id, { id: true, showPlayerNames: true });
    const area = await this.prisma.tournamentArea.findFirst({ where: { id: areaId, tournamentId: id }, select: { id: true, name: true } });
    if (!area) throw new NotFoundException('Area not found');
    // Read after the two lookups above, so a hidden tournament answers the same whatever the cursor says.
    const limit = pageSize(query.limit, PUBLIC_AREA_TEAMS_MAX);
    const opened = openCursor(query.cursor, 'tournaments:area-teams', false);
    if (opened.exhausted) return { areaName: area.name, teams: [], nextCursor: null };
    const cursor = opened.inner ? decodePublicAreaTeamCursor(opened.inner) : null;
    const rows = await this.prisma.tournamentEntry.findMany({
      where: {
        tournamentId: id,
        areaId,
        AND: [
          SHOWN_ENTRY,
          ...(cursor
            ? [{ OR: [{ team: { is: { name: { gt: cursor.name } } } }, { team: { is: { name: cursor.name } }, teamId: { gt: cursor.teamId } }] }]
            : []),
        ],
      },
      // By team name, then team id (one entry per team per tournament, so this is a total order). The entry id is neither
      // read nor put in a cursor: a cursor is readable by whoever holds it.
      orderBy: [{ team: { name: 'asc' } }, { teamId: 'asc' }],
      take: limit + 1,
      select: { team: { select: { id: true, name: true, city: true } } },
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    // TRN-3A: teamId lets a page ask for the squad; playersShown says whether the tournament shows player names at all.
    // Neither is a fact about a person.
    return {
      areaName: area.name,
      teams: page.map((r) => ({
        teamId: r.team.id,
        name: r.team.name,
        city: r.team.city,
        playersShown: tournament.showPlayerNames,
      })),
      nextCursor:
        rows.length > limit && last
          ? sealCursor(encodePublicAreaTeamCursor({ name: last.team.name, teamId: last.team.id }), 'tournaments:area-teams', opened.pages + 1)
          : null,
    };
  }

  /**
   * TRN-3A. The cleared players of one approved team, by public name. Anything unclear is excluded and every rule is
   * evaluated on every read, so a guardian who withdraws, an account that is suspended or a start date that moves takes
   * a player off the page on the next request.
   *
   * It is empty unless ALL of these hold: the caller is signed in; the tournament is open, running or finished; its showPlayerNames switch is on;
   * the team's entry is approved and the team is still run by an active account; the player's clearance is `cleared`
   * (the one decision, TournamentPlayerClearanceService); and the player has a username (a person with none would show
   * as a placeholder, which is unclear, so they are left out). Each item is `{ publicName }`: no avatar, no id, no age,
   * no position, no contact. A tournament that is hidden, unknown or has the switch off all answer the same empty list.
   */
  async teamPlayers(id: string, teamId: string, viewerId?: string): Promise<{ players: Array<{ publicName: string }> }> {
    const empty = { players: [] };
    // Names are for signed-in visitors only. A signed-out visitor gets the same empty list a switched-off tournament gives.
    if (!viewerId) return empty;
    const tournament = await this.prisma.tournament.findFirst({
      where: { id, status: { in: [...PUBLIC_TOURNAMENT_STATUSES] }, showPlayerNames: true },
      select: { id: true },
    });
    if (!tournament) return empty;
    const entry = await this.prisma.tournamentEntry.findFirst({
      where: { tournamentId: id, teamId, ...SHOWN_ENTRY },
      select: { id: true },
    });
    if (!entry) return empty;
    const cleared = await this.clearance.findCleared(
      { entryId: entry.id, user: { is: { username: { not: null } } } },
      { user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } } },
    );
    const names = cleared.map((p) => p.user.username).filter((n): n is string => !!n);
    names.sort((a, b) => a.localeCompare(b));
    return { players: names.slice(0, PUBLIC_AREA_TEAMS_MAX).map((publicName) => ({ publicName })) };
  }

  // A tournament that is not public answers exactly like one that does not exist.
  private async visible<S extends Prisma.TournamentSelect>(id: string, select: S) {
    const t = await this.prisma.tournament.findFirst({
      where: { id, status: { in: [...PUBLIC_TOURNAMENT_STATUSES] } },
      select,
    });
    if (!t) throw new NotFoundException(TOURNAMENT_NOT_FOUND);
    return t as unknown as Prisma.TournamentGetPayload<{ select: S }>;
  }
}
