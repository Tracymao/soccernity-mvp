import { Prisma } from '@prisma/client';
import { notBlockedWith } from '../block/block.util';
import { visibleToPublic, visibleToViewer } from '../feed/feed.service';
import { VISIBLE_ACTIVE_OR_DELETED, visibleAuthorWhere } from '../users/visible-author';

// What a person may report is what they may see. A report names its target by id, so the check that the target exists
// is also the check that the caller can see it: ONE read whose filter holds every reason it may not be seen (missing,
// a block, hidden or removed, an author who is restricted), so every case is the same 404 with the same database work.
// `viewerId` is the reporter; omit it for the public report form, whose caller is anonymous and has no blocks.

function authorFilter(viewerId: string | undefined): Prisma.UserWhereInput {
  const rule = visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED);
  return viewerId ? { AND: [notBlockedWith(viewerId), rule] } : rule;
}

function visiblePost(viewerId: string | undefined, now: Date): { author: Prisma.UserRelationFilter; AND: Prisma.PostWhereInput[] } {
  return {
    author: { is: authorFilter(viewerId) },
    AND: [viewerId ? visibleToViewer(viewerId, now) : visibleToPublic(now)],
  };
}

export function reportablePostWhere(postId: string, viewerId: string | undefined, now: Date): Prisma.PostWhereUniqueInput {
  return { id: postId, ...visiblePost(viewerId, now) };
}

export function reportableCommentWhere(commentId: string, viewerId: string | undefined, now: Date): Prisma.CommentWhereUniqueInput {
  return {
    id: commentId,
    removedByModerationAt: null,
    author: { is: authorFilter(viewerId) },
    // A comment the post's author hid is visible to its own author and to the post's author only.
    OR: viewerId
      ? [{ hidden: false }, { authorId: viewerId }, { post: { is: { authorId: viewerId } } }]
      : [{ hidden: false }],
    post: { is: visiblePost(viewerId, now) },
  };
}
