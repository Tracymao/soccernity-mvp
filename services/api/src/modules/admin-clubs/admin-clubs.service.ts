import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { clubNameKey, findClubIdsByName } from '../clubs/club-name-search';
import { decodeClubCursor, encodeClubCursor } from '../clubs/cursor.util';
import { CreateClubDto } from './dto/create-club.dto';
import {
  ADMIN_CLUBS_DEFAULT_PAGE_SIZE,
  ADMIN_CLUBS_MAX_PAGE_SIZE,
  ListAdminClubsQueryDto,
} from './dto/list-admin-clubs-query.dto';
import { UpdateClubDto } from './dto/update-club.dto';

// R131. The staff side of the club catalogue. The response is the same for every role that may read it (a club is not
// about any child, so nothing is hidden from the tournament coordinator): id, name, league, country, memberCount, disabledAt (null = enabled, CH-H57).
const ADMIN_CLUB_SELECT = { id: true, name: true, league: true, country: true, memberCount: true, disabledAt: true } as const;
export type AdminClub = Prisma.ClubPageGetPayload<{ select: typeof ADMIN_CLUB_SELECT }>;

export type AdminClubFilters = { countries: string[]; leagues: { name: string; country: string }[] };

// Case-insensitive, then exact, so the order is stable when two spellings differ only by case.
const byText = (a: string, b: string) => a.toLowerCase().localeCompare(b.toLowerCase()) || (a < b ? -1 : a > b ? 1 : 0);

@Injectable()
export class AdminClubsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AdminActionLogService,
  ) {}

  async listClubs(query: ListAdminClubsQueryDto): Promise<{ items: AdminClub[]; nextCursor: string | null }> {
    const limit = Math.min(query.limit ?? ADMIN_CLUBS_DEFAULT_PAGE_SIZE, ADMIN_CLUBS_MAX_PAGE_SIZE);
    const filters: Prisma.ClubPageWhereInput[] = [];
    if (query.country) filters.push({ country: { equals: query.country, mode: 'insensitive' } });
    if (query.league) filters.push({ league: { equals: query.league, mode: 'insensitive' } });
    if (query.status === 'active') filters.push({ disabledAt: null });
    if (query.status === 'disabled') filters.push({ disabledAt: { not: null } });
    if (query.q) filters.push({ id: { in: await findClubIdsByName(this.prisma, query.q, 'substring') } });
    if (query.cursor) {
      const cursor = decodeClubCursor(query.cursor);
      filters.push({ OR: [{ name: { gt: cursor.name } }, { name: cursor.name, id: { gt: cursor.id } }] });
    }
    const rows = await this.prisma.clubPage.findMany({
      where: filters.length > 0 ? { AND: filters } : {},
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      select: ADMIN_CLUB_SELECT,
    });
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? encodeClubCursor({ name: last.name, id: last.id }) : null };
  }

  // The values the admin Clubs screen offers in its two selects: the distinct countries and the distinct (league,
  // country) pairs in the catalogue. Clubs with no league or no country add nothing to the matching list.
  async getFilters(): Promise<AdminClubFilters> {
    const [countryRows, leagueRows] = await Promise.all([
      this.prisma.clubPage.findMany({ where: { country: { not: null } }, distinct: ['country'], select: { country: true } }),
      this.prisma.clubPage.findMany({
        where: { league: { not: null }, country: { not: null } },
        distinct: ['league', 'country'],
        select: { league: true, country: true },
      }),
    ]);
    const countries = countryRows.map((r) => r.country).filter((c): c is string => !!c).sort(byText);
    const leagues = leagueRows
      .filter((r): r is { league: string; country: string } => !!r.league && !!r.country)
      .map((r) => ({ name: r.league, country: r.country }))
      .sort((a, b) => byText(a.name, b.name) || byText(a.country, b.country));
    return { countries, leagues };
  }

  async createClub(adminId: string, dto: CreateClubDto): Promise<AdminClub> {
    await this.assertNoDuplicate(dto.name, dto.league, dto.country);
    // The audit row is written in the same transaction as the change.
    return this.prisma
      .$transaction(async (tx) => {
        const club = await tx.clubPage.create({
          data: { name: dto.name, league: dto.league, country: dto.country },
          select: ADMIN_CLUB_SELECT,
        });
        await this.auditLog.record(
          adminId,
          ADMIN_ACTION_LOG_ACTIONS.CLUB_CREATED,
          ADMIN_ACTION_LOG_TARGET_TYPES.CLUB,
          club.id,
          `name "${dto.name}"; league "${dto.league}"; country "${dto.country}"`,
          tx,
        );
        return club;
      })
      .catch((e) => this.rethrowDuplicate(e, dto.league, dto.country));
  }

  async updateClub(adminId: string, id: string, dto: UpdateClubDto): Promise<AdminClub> {
    if (dto.name === undefined && dto.league === undefined && dto.country === undefined) {
      throw new BadRequestException('Send at least one of name, league or country.');
    }
    const current = await this.prisma.clubPage.findUnique({ where: { id }, select: ADMIN_CLUB_SELECT });
    if (!current) throw new NotFoundException('Club not found');

    const next = {
      name: dto.name ?? current.name,
      league: dto.league ?? current.league ?? '',
      country: dto.country ?? current.country ?? '',
    };
    const changes: string[] = [];
    const data: Prisma.ClubPageUpdateInput = {};
    if (dto.name !== undefined && dto.name !== current.name) {
      data.name = dto.name;
      changes.push(`name "${current.name}" -> "${dto.name}"`);
    }
    if (dto.league !== undefined && dto.league !== current.league) {
      data.league = dto.league;
      changes.push(`league "${current.league ?? ''}" -> "${dto.league}"`);
    }
    if (dto.country !== undefined && dto.country !== current.country) {
      data.country = dto.country;
      changes.push(`country "${current.country ?? ''}" -> "${dto.country}"`);
    }
    // Nothing really changed (the same values sent back): no write, no Activity entry.
    if (changes.length === 0) return current;

    await this.assertNoDuplicate(next.name, next.league, next.country, id);
    // The audit row is written in the same transaction as the change.
    return this.prisma
      .$transaction(async (tx) => {
        const club = await tx.clubPage.update({ where: { id }, data, select: ADMIN_CLUB_SELECT });
        await this.auditLog.record(
          adminId,
          ADMIN_ACTION_LOG_ACTIONS.CLUB_UPDATED,
          ADMIN_ACTION_LOG_TARGET_TYPES.CLUB,
          id,
          changes.join('; '),
          tx,
        );
        return club;
      })
      .catch((e) => this.rethrowDuplicate(e, next.league, next.country));
  }

  // CH-H57 (founder decision 2026-12-16). Disable or enable a club: the row is never deleted. Idempotent: a club already
  // in the asked state is returned unchanged, with no write and no Activity entry. The write only matches a club still
  // in the opposite state, so two requests at once log one entry. Editing a disabled club stays allowed, and the duplicate
  // rule still counts disabled clubs (assertNoDuplicate reads every row).
  async setClubDisabled(adminId: string, id: string, disabled: boolean): Promise<AdminClub> {
    const current = await this.prisma.clubPage.findUnique({ where: { id }, select: ADMIN_CLUB_SELECT });
    if (!current) throw new NotFoundException('Club not found');
    if ((current.disabledAt !== null) === disabled) return current;

    // The audit row is written in the same transaction as the change.
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.clubPage.updateMany({
        where: { id, disabledAt: disabled ? null : { not: null } },
        data: { disabledAt: disabled ? new Date() : null },
      });
      const club = await tx.clubPage.findUnique({ where: { id }, select: ADMIN_CLUB_SELECT });
      if (!club) throw new NotFoundException('Club not found');
      if (count > 0) {
        await this.auditLog.record(
          adminId,
          disabled ? ADMIN_ACTION_LOG_ACTIONS.CLUB_DISABLED : ADMIN_ACTION_LOG_ACTIONS.CLUB_ENABLED,
          ADMIN_ACTION_LOG_TARGET_TYPES.CLUB,
          id,
          `name "${club.name}"`,
          tx,
        );
      }
      return club;
    });
  }

  // The duplicate rule (founder-decided 2026-12-08): the same normalised name (lower case, no accents, letters and
  // digits only), in the same country AND the same league. The same name and country in ANOTHER league is allowed.
  // The check below gives the friendly answer; the unique index "ClubPage_name_country_league_key" (migration
  // 20261212090000) is the guarantee when two requests arrive at the very same moment, and rethrowDuplicate turns
  // its violation into the same 409.
  private async assertNoDuplicate(name: string, league: string, country: string, exceptId?: string): Promise<void> {
    const key = clubNameKey(name);
    if (!key) throw new BadRequestException('The club name needs letters or numbers.');
    const sameLeague = await this.prisma.clubPage.findMany({
      where: {
        country: { equals: country, mode: 'insensitive' },
        league: { equals: league, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { name: true },
    });
    if (sameLeague.some((c) => clubNameKey(c.name) === key)) {
      throw new ConflictException(`A club with that name already exists in ${league}, ${country}.`);
    }
  }

  private rethrowDuplicate(e: unknown, league: string, country: string): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException(`A club with that name already exists in ${league}, ${country}.`);
    }
    throw e;
  }
}
