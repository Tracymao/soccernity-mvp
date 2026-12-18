import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { notBlockedWith } from '../block/block.util';
import { VisibleAccountStatus, VISIBLE_ACTIVE_ONLY, visibleAuthorWhere } from './visible-author';

// "Anything the caller cannot see answers the same 404." A route that acts on someone else's record asks for it in ONE
// read whose filter already holds every reason the caller may not see it (missing, a block in either direction,
// hidden or removed, an author who is restricted), and then calls assertVisibleOrNotFound on the result. Because the
// reasons all sit inside the one query, every case costs the same database work and ends in the same exception.
// Checks that are about the caller's rights (author-only, a limit, a conflict) come AFTER this, so they cannot be used
// to tell the cases apart.

/** Throws the route's usual 404 when the one visibility read found nothing. */
export function assertVisibleOrNotFound<T>(row: T | null | undefined, message: string): asserts row is T {
  if (row === null || row === undefined) throw new NotFoundException(message);
}

export interface VisibleUserOptions {
  /** Who is asking. Omit for an anonymous caller, who has no blocks. */
  viewerId?: string;
  /** Account states the route treats as visible (default: active only). */
  allowed?: readonly VisibleAccountStatus[];
  /**
   * Block handling. 'either' (default) hides a user blocked in either direction. 'other_blocked_viewer' hides only a
   * user who has blocked the viewer, so the viewer can still act on someone THEY blocked (unblocking, blocking again).
   */
  block?: 'either' | 'other_blocked_viewer';
}

/** The where clause for "a user the caller may see". */
export function visibleUserWhere(userId: string, options: VisibleUserOptions = {}): Prisma.UserWhereUniqueInput {
  const parts: Prisma.UserWhereInput[] = [visibleAuthorWhere(options.allowed ?? VISIBLE_ACTIVE_ONLY)];
  if (options.viewerId) {
    parts.push(
      options.block === 'other_blocked_viewer'
        ? { blocksMade: { none: { blockedId: options.viewerId } } }
        : notBlockedWith(options.viewerId),
    );
  }
  // The id stays a top-level unique key, so this is still a primary-key lookup with extra conditions on the row.
  return { id: userId, AND: parts };
}

/** One read for a user the caller may see, or the route's 404. Returns the id. */
export async function assertUserVisibleOrNotFound(
  prisma: Pick<PrismaService, 'user'>,
  userId: string,
  message: string,
  options: VisibleUserOptions = {},
): Promise<string> {
  const row = await prisma.user.findUnique({ where: visibleUserWhere(userId, options), select: { id: true } });
  assertVisibleOrNotFound(row, message);
  return row.id;
}
