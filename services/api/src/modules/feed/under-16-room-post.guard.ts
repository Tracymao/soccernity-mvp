import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedRequest } from '../auth/guards/authenticated-request';
import { under16Refusal } from '../auth/guards/under-16-restriction.guard';

// Accounts under 16 cannot use Banter Rooms. The banter controller refuses them on every route; this guard gives
// the posts routes the same answer for anything that belongs to a room:
//   - POST /posts with a banterRoomId in the body;
//   - every write route addressed by a post id (like, unlike, comment, comment hide/unhide/delete, comment
//     settings, save, unsave, delete post) when that post is in a room.
// The account flag is read fresh on every request (never from the token). An account that is not under 16
// costs one indexed read and nothing more; the post is looked up only for an under-16 caller. A post that does
// not exist falls through so the route answers its usual 404.
@Injectable()
export class Under16RoomPostGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & { params?: { id?: string }; body?: unknown }>();
    const user = await this.prisma.user.findUnique({ where: { id: request.user.sub }, select: { isUnder16: true } });
    if (!user?.isUnder16) return true;

    const body = request.body as { banterRoomId?: unknown } | undefined;
    if (typeof body?.banterRoomId === 'string' && body.banterRoomId.length > 0) throw under16Refusal('banter');

    const postId = request.params?.id;
    if (postId) {
      const post = await this.prisma.post.findUnique({ where: { id: postId }, select: { banterRoomId: true } });
      if (post?.banterRoomId) throw under16Refusal('banter');
    }
    return true;
  }
}
