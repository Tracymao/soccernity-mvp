import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const BANTER_ROOM_INACTIVE_MESSAGE =
  'This Banter Room is not active right now. You can still read it, but posting, joining and changing topics are closed.';

// A Banter Room whose status is not 'active' (staff turned it off, or its creator did) is read-only for members:
// no new posts, no joining, no topic changes. Reading is unchanged, and staff manage the room through the admin
// routes, which do not call this. `missing` says what to do when the room does not exist: 'not_found' answers the
// route's usual 404, 'ignore' lets the caller's own existing handling answer (POST /posts reports an unknown room
// as a 400 foreign-key failure).
export async function assertBanterRoomActive(
  prisma: Pick<PrismaService, 'banterRoom'>,
  roomId: string,
  missing: 'not_found' | 'ignore' = 'not_found',
): Promise<void> {
  const room = await prisma.banterRoom.findUnique({ where: { id: roomId }, select: { status: true } });
  if (!room) {
    if (missing === 'not_found') throw new NotFoundException('Banter Room not found');
    return;
  }
  if (room.status !== 'active') throw new ForbiddenException(BANTER_ROOM_INACTIVE_MESSAGE);
}
