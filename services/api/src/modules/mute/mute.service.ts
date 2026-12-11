import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE, FeedQueryDto } from '../feed/dto/feed-query.dto';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { decodeMuteCursor, encodeMuteCursor } from './mute.cursor';

export interface MuteResult {
  userId: string;
  muted: boolean;
}

// One entry of the muter's own list. Deliberately NO date. The only name is the public name (username, else the
// neutral placeholder): the real name is never exposed (#369).
export interface MutedUserEntry {
  id: string;
  publicName: string;
}

export interface MutedUserPage {
  items: MutedUserEntry[];
  nextCursor: string | null;
}

// sprint-6/muted-accounts-list. The write side of Mute: create, remove, and the muter's own list. The READ side is
// one rule in notifications/notification-policy.util.ts. A mute only stops NEW like, comment and follow
// notifications being stored for the muter; it hides nothing already received, touches no post or message, and
// the muted person is never told. It is not a block.
@Injectable()
export class MuteService {
  constructor(private readonly prisma: PrismaService) {}

  // POST /users/:id/mute. Idempotent: muting someone you already muted is a 200 that changes nothing. The target
  // must be a profile the muter could see at all (same 404 rule as block / public-profile), so this endpoint
  // cannot be used to learn that a hidden account exists.
  async muteUser(muterId: string, targetId: string): Promise<MuteResult> {
    if (muterId === targetId) {
      throw new BadRequestException('You cannot mute yourself');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, isMinor: true, accountStatus: true, guardian: { select: { consentStatus: true } } },
    });
    if (
      !target ||
      target.accountStatus !== 'active' ||
      (target.isMinor && target.guardian?.consentStatus !== 'confirmed')
    ) {
      throw new NotFoundException('User not found');
    }
    try {
      await this.prisma.mute.create({ data: { muterId, mutedId: targetId } });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      // Already muted: idempotent success.
    }
    return { userId: targetId, muted: true };
  }

  // DELETE /users/:id/mute. Not muted is a 200 no-op, never a 404.
  async unmuteUser(muterId: string, targetId: string): Promise<MuteResult> {
    if (muterId === targetId) {
      throw new BadRequestException('You cannot unmute yourself');
    }
    await this.prisma.mute.deleteMany({ where: { muterId, mutedId: targetId } });
    return { userId: targetId, muted: false };
  }

  // GET /users/:id/mutes -- the muter's own list, most recently muted first (by the monotonic sequence; no date is
  // exposed and none is in the cursor). Self-scoped by the controller. An anonymized account loses its Mute row
  // (anonymizeUser), so it stops appearing; a merely deactivated one stays so it can still be unmuted.
  async listMuted(muterId: string, query: FeedQueryDto): Promise<MutedUserPage> {
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);
    const where: Prisma.MuteWhereInput = query.cursor
      ? { muterId, sequence: { lt: decodeMuteCursor(query.cursor) } }
      : { muterId };

    const rows = await this.prisma.mute.findMany({
      where,
      orderBy: { sequence: 'desc' },
      take: limit + 1,
      select: { sequence: true, muted: { select: { id: true, ...PUBLIC_NAME_SELECT } } },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      items: page.map((row) => ({ id: row.muted.id, publicName: resolvePublicName(row.muted) })),
      nextCursor: hasMore && last ? encodeMuteCursor(last.sequence) : null,
    };
  }
}
