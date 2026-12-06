import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PublicAreaTeamsQueryDto, PublicTournamentsQueryDto } from './dto/public-tournaments-query.dto';
import { PUBLIC_AREA_TEAMS_MAX, PUBLIC_TOURNAMENT_STATUSES, PUBLIC_TOURNAMENTS_MAX } from './tournament.constants';
import {
  decodePublicAreaTeamCursor,
  decodePublicTournamentCursor,
  encodePublicAreaTeamCursor,
  encodePublicTournamentCursor,
} from './tournament.cursor';
import { dateToDay } from './tournament-time.util';

// TRN-2A. What a signed-out visitor may read. Allow-rules, the public-talents precedent: a field or a row is shown
// only if it is named here, and anything unclear is left out.
//   - Only an open, running or finished tournament. Never a draft, never a cancelled one, and a hidden one answers
//     exactly like one that does not exist.
//   - Only an APPROVED entry, and only if the team is still run by an active account (a team nobody runs, or whose
//     organiser is not active, is not shown: it is unclear who it speaks for). The same filter feeds the counts, so
//     a number never disagrees with the list.
//   - A team is its name and its city. Nothing about any person: no organiser, no member, no age, no id of a user.
//   - maxAgeYears is a rule of the tournament, not a fact about anyone, and is shown.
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
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PublicTournamentsQueryDto) {
    // The route's validation already refuses a draft or cancelled status; this is the second lock. A status that is
    // not public is never queried at all.
    const isPublic = (s: string) => (PUBLIC_TOURNAMENT_STATUSES as readonly string[]).includes(s);
    if (query.status !== undefined && !isPublic(query.status)) return { items: [], nextCursor: null };
    const limit = pageSize(query.limit, PUBLIC_TOURNAMENTS_MAX);
    const cursor = query.cursor ? decodePublicTournamentCursor(query.cursor) : null;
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
      nextCursor: rows.length > limit && last ? encodePublicTournamentCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async detail(id: string) {
    const t = await this.visible(id, {
      ...PUBLIC_TOURNAMENT_SELECT,
      areas: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, name: true } },
    });
    const counts = await this.prisma.tournamentEntry.groupBy({
      by: ['areaId'],
      where: { tournamentId: id, ...SHOWN_ENTRY },
      _count: { _all: true },
    });
    const byArea = new Map(counts.map((c) => [c.areaId, c._count._all]));
    const { areas, ...rest } = t;
    return {
      ...shape(rest),
      areas: areas.map((a) => ({ id: a.id, name: a.name, approvedTeamCount: byArea.get(a.id) ?? 0 })),
    };
  }

  async areaTeams(id: string, areaId: string, query: PublicAreaTeamsQueryDto = {}) {
    await this.visible(id, { id: true });
    const area = await this.prisma.tournamentArea.findFirst({ where: { id: areaId, tournamentId: id }, select: { id: true, name: true } });
    if (!area) throw new NotFoundException('Area not found');
    // Read after the two lookups above, so a hidden tournament answers the same whatever the cursor says.
    const limit = pageSize(query.limit, PUBLIC_AREA_TEAMS_MAX);
    const cursor = query.cursor ? decodePublicAreaTeamCursor(query.cursor) : null;
    const rows = await this.prisma.tournamentEntry.findMany({
      where: {
        tournamentId: id,
        areaId,
        AND: [
          SHOWN_ENTRY,
          ...(cursor
            ? [{ OR: [{ team: { is: { name: { gt: cursor.name } } } }, { team: { is: { name: cursor.name } }, id: { gt: cursor.id } }] }]
            : []),
        ],
      },
      orderBy: [{ team: { name: 'asc' } }, { id: 'asc' }],
      take: limit + 1,
      // The entry id is read only to build the next cursor. It is never put in the answer.
      select: { id: true, team: { select: { name: true, city: true } } },
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      areaName: area.name,
      teams: page.map((r) => ({ name: r.team.name, city: r.team.city })),
      nextCursor: rows.length > limit && last ? encodePublicAreaTeamCursor({ name: last.team.name, id: last.id }) : null,
    };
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
