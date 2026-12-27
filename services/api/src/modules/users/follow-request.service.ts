import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { notBlockedWith } from '../block/block.util';
import { decodeFeedCursor, encodeFeedCursor } from '../feed/cursor.util';
import { FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE, FeedQueryDto } from '../feed/dto/feed-query.dto';
import { shouldCreateNotification } from '../notifications/notification-policy.util';
import { loadProfilePictures, ProfilePicture } from './profile-picture-visibility.util';
import { PUBLIC_NAME_SELECT, resolvePublicName } from './public-name.util';
import { VISIBLE_ACTIVE_ONLY, visibleAuthorWhere } from './visible-author';

// A person asking to follow the signed-in account, as that account sees it.
export interface FollowRequestItem {
  id: string;
  createdAt: Date;
  requester: { id: string; publicName: string; picture: ProfilePicture | null };
}

export interface FollowRequestPage {
  items: FollowRequestItem[];
  nextCursor: string | null;
}

export interface FollowRequestDecision {
  id: string;
  status: 'approved' | 'declined';
}

// The account under 18 that follow requests are sent to: lists them, and approves or declines each one. Only the
// target of a request can act on it; anyone else (or a request that is not there) gets the same 404.
// Approving creates the Follow row, marks the request approved and tells the requester, all in one transaction.
// Declining marks it declined and tells the requester nothing. Neither counts against anybody's follow pacing.
@Injectable()
export class FollowRequestService {
  constructor(private readonly prisma: PrismaService) {}

  // GET /users/me/follow-requests: pending requests, newest first. A requester the signed-in account cannot see (a
  // block either way, a closed account, a restricted one) is left out, by the same rule follower lists use.
  async listPending(targetId: string, query: FeedQueryDto): Promise<FollowRequestPage> {
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);
    const where: Prisma.FollowRequestWhereInput = {
      targetId,
      status: 'pending',
      // The rule applies only while the account is under 18; at 18 pending requests lapse (nothing is changed or deleted).
      target: { is: { isMinor: true } },
      requester: { is: { AND: [visibleAuthorWhere(VISIBLE_ACTIVE_ONLY), notBlockedWith(targetId)] } },
    };
    if (query.cursor) {
      const cursor = decodeFeedCursor(query.cursor);
      where.OR = [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ];
    }
    const rows = await this.prisma.followRequest.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, createdAt: true, requester: { select: { id: true, ...PUBLIC_NAME_SELECT } } },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const pictures = await loadProfilePictures(
      this.prisma,
      targetId,
      page.map((r) => r.requester.id),
    );
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        requester: {
          id: r.requester.id,
          publicName: resolvePublicName(r.requester),
          picture: pictures.get(r.requester.id) ?? null,
        },
      })),
      nextCursor: hasMore && last ? encodeFeedCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  // POST /users/me/follow-requests/:id/approve
  async approve(targetId: string, requestId: string): Promise<FollowRequestDecision> {
    return this.prisma.$transaction(async (tx) => {
      const request = await this.findPendingFor(tx, targetId, requestId);
      const now = new Date();
      // updateMany with the status in the filter: two approvals at once cannot both win.
      const claimed = await tx.followRequest.updateMany({
        where: { id: request.id, status: 'pending' },
        data: { status: 'approved', decidedAt: now },
      });
      if (claimed.count !== 1) throw new NotFoundException('Follow request not found');
      await tx.follow.upsert({
        where: { followerId_followeeId: { followerId: request.requesterId, followeeId: targetId } },
        create: { followerId: request.requesterId, followeeId: targetId },
        update: {},
      });
      // One notification for the requester. Their notification options apply like any other person's.
      if (await shouldCreateNotification(tx, request.requesterId, targetId, 'follow_request_approved')) {
        await tx.notification.create({
          data: { userId: request.requesterId, type: 'follow_request_approved', payloadRefId: targetId },
        });
      }
      return { id: request.id, status: 'approved' as const };
    });
  }

  // POST /users/me/follow-requests/:id/decline: tells the requester nothing.
  async decline(targetId: string, requestId: string): Promise<FollowRequestDecision> {
    const request = await this.findPendingFor(this.prisma, targetId, requestId);
    const claimed = await this.prisma.followRequest.updateMany({
      where: { id: request.id, status: 'pending' },
      data: { status: 'declined', decidedAt: new Date() },
    });
    if (claimed.count !== 1) throw new NotFoundException('Follow request not found');
    return { id: request.id, status: 'declined' };
  }

  // One read: the request must be pending, addressed to the caller, and from someone the caller can see. Anything
  // else is the same 404, so the answer says nothing about requests that belong to other people.
  private async findPendingFor(
    db: Pick<PrismaService, 'followRequest'>,
    targetId: string,
    requestId: string,
  ): Promise<{ id: string; requesterId: string }> {
    const request = await db.followRequest.findFirst({
      where: {
        id: requestId,
        targetId,
        status: 'pending',
        target: { is: { isMinor: true } },
        requester: { is: { AND: [visibleAuthorWhere(VISIBLE_ACTIVE_ONLY), notBlockedWith(targetId)] } },
      },
      select: { id: true, requesterId: true },
    });
    if (!request) throw new NotFoundException('Follow request not found');
    return request;
  }
}
