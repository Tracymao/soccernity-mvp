import { Prisma } from '@prisma/client';

// R116 (B-100): where a Commentary entry's post is held back, and when it is let go. No imports from other
// modules, so the feed and Talents can use it without a cycle.

/**
 * A post that is not a competition entry, or whose competition is over: results published, or cancelled.
 * Derived from the competition's status at read time, not a stored timestamp, because publication and
 * cancellation happen when an admin does them (the Contest's Post.communityFeedFrom is a known instant).
 */
export const COMPETITION_POST_RELEASED: Prisma.PostWhereInput = {
  OR: [
    { competitionEntry: { is: null } },
    { competitionEntry: { is: { competition: { is: { status: { in: ['published', 'cancelled'] } } } } } },
  ],
};

/** An entry counts unless a moderator removed its post (a Prediction entry has no post). */
export const COMPETITION_LIVE_ENTRY: Prisma.CompetitionEntryWhereInput = {
  OR: [{ postId: null }, { post: { is: { removedByModerationAt: null } } }],
};
