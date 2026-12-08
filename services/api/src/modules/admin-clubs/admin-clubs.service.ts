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
// about any child, so nothing is hidden from the tournament coordinator): id, name, league, country, memberCount.
const ADMIN_CLUB_SELECT = { id: true, name: true, league: true, country: true, memberCount: true } as const;
export type AdminClub = Prisma.ClubPageGetPayload<{ select: typeof ADMIN_CLUB_SELECT }>;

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

  async createClub(adminId: string, dto: CreateClubDto): Promise<AdminClub> {
    await this.assertNoDuplicate(dto.name, dto.league, dto.country);
    const club = await this.prisma.clubPage
      .create({ data: { name: dto.name, league: dto.league, country: dto.country }, select: ADMIN_CLUB_SELECT })
      .catch((e) => this.rethrowDuplicate(e, dto.league, dto.country));
    await this.auditLog.record(
      adminId,
      ADMIN_ACTION_LOG_ACTIONS.CLUB_CREATED,
      ADMIN_ACTION_LOG_TARGET_TYPES.CLUB,
      club.id,
      `name "${dto.name}"; league "${dto.league}"; country "${dto.country}"`,
    );
    return club;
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
    const club = await this.prisma.clubPage
      .update({ where: { id }, data, select: ADMIN_CLUB_SELECT })
      .catch((e) => this.rethrowDuplicate(e, next.league, next.country));
    await this.auditLog.record(
      adminId,
      ADMIN_ACTION_LOG_ACTIONS.CLUB_UPDATED,
      ADMIN_ACTION_LOG_TARGET_TYPES.CLUB,
      id,
      changes.join('; '),
    );
    return club;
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
