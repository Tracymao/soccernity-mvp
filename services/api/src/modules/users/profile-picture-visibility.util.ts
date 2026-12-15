import { Prisma } from '@prisma/client';
import { BlockRelation } from '../block/block.util';
import { effectiveProfilePublic, publicProfileUnavailable } from './profile-visibility.util';
import { isPublicProfileKey } from './profile-image.util';

// Decision Log #934 (founder decisions 2026-12-15). THE one rule for "may this viewer see this person's
// profile picture", so the profile page and every list that draws a picture next to a name can never disagree.
//
//   - GET /users/:id/public-profile (UsersService.getPublicProfile) calls visibleProfilePictureUrl for its
//     `avatarUrl`;
//   - every list payload that carries `picture` (posts, comments, club and group member rows, the final-week
//     carousel, contest winners and monthly standings) gets it from loadProfilePictures below: the authors of a
//     page are loaded in ONE batched query and run through the same function. Those queries' own selects stay as
//     narrow as before (a roster never selects isMinor itself).
//
// A picture is shown to a viewer only when ALL of these hold:
//   1. there is a viewer. A signed-out read gets no picture (signed-out pages show what they showed before);
//   2. the person has a profile page the viewer can open: the account is active and, for a minor, the guardian
//      has confirmed consent (publicProfileUnavailable, the same 404 rule the profile endpoint uses);
//   3. the person has not blocked the viewer (the profile endpoint answers that case with the same 404 a
//      missing user gets). The viewer's OWN block of the person does not hide it here, exactly as it does not
//      hide the profile page (the viewer must be able to reach it to unblock);
//   4. the profile is visible to the viewer: the person left Public profile on, or is under 18 (an under-18
//      account is always effectively public: one rule for everyone, the profile's own setting), or the viewer
//      is the person, or the viewer follows them. Otherwise the profile is the minimal private card and the
//      picture is NOT shown: the default silhouette is drawn instead;
//   5. the picture's status is 'approved' AND its file is in the public prefix (published). A pending,
//      rejected, held, in-review or set-aside picture never appears, whoever asks.
//
// The result is only ever the PUBLIC media URL stored on the user row (never a signed link) and carries no
// status and no rejection reason.

/** What a payload carries for a person's picture: the public URL and nothing else. */
export interface ProfilePicture {
  url: string;
}

/** The columns the rule reads, as they sit on a User row. */
export interface ProfilePictureAuthor {
  accountStatus: string;
  isMinor: boolean;
  isProfilePublic: boolean | null;
  guardian: { consentStatus: string } | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  avatarStatus: string | null;
}

export interface ProfilePictureContext {
  /** The viewer is the person. */
  isSelf: boolean;
  /** The viewer follows the person. */
  viewerFollows: boolean;
  /** What stands between the viewer and the person (block.util.ts relationFromRows). */
  blockRelation: BlockRelation;
}

/** The public URL of the person's picture if THIS viewer may see it, else null. The one rule. */
export function visibleProfilePictureUrl(author: ProfilePictureAuthor, ctx: ProfilePictureContext): string | null {
  if (publicProfileUnavailable(author)) return null;
  if (ctx.blockRelation === 'other_blocked_viewer') return null;
  const profilePrivateToViewer =
    !effectiveProfilePublic(author.isProfilePublic, author.isMinor) && !ctx.isSelf && !ctx.viewerFollows;
  if (profilePrivateToViewer) return null;
  // Approved AND published (defence in depth: a status flipped to 'approved' without the file in the public
  // prefix must not hand out a URL for an object that is not there, or is still private).
  if (author.avatarStatus === 'approved' && author.avatarKey && isPublicProfileKey(author.avatarKey)) {
    return author.avatarUrl;
  }
  return null;
}

// ---- reading the inputs for a page of people: ONE query, never one per row ----

/**
 * The User fields the rule needs, for one viewer. The three relation reads are filtered to this viewer, so they
 * cost no extra query and return at most one tiny row each.
 */
function profilePictureSelect(viewerId: string) {
  return {
    accountStatus: true,
    isMinor: true,
    isProfilePublic: true,
    guardian: { select: { consentStatus: true } },
    avatarUrl: true,
    avatarKey: true,
    avatarStatus: true,
    // the viewer follows this person
    followedBy: { where: { followerId: viewerId }, select: { id: true }, take: 1 },
    // the viewer blocked this person (Block.blockedId = this person)
    blockedBy: { where: { blockerId: viewerId }, select: { id: true }, take: 1 },
    // this person blocked the viewer (Block.blockerId = this person)
    blocksMade: { where: { blockedId: viewerId }, select: { id: true }, take: 1 },
  } satisfies Prisma.UserSelect;
}

type ProfilePictureRow = ProfilePictureAuthor & {
  followedBy: unknown[];
  blockedBy: unknown[];
  blocksMade: unknown[];
};

/** The payload object for one row loaded with profilePictureSelect(viewerId): `{ url }` or null. */
function profilePictureFromRow(
  row: ProfilePictureRow & { id: string },
  viewerId: string | undefined,
): ProfilePicture | null {
  if (!viewerId) return null;
  const url = visibleProfilePictureUrl(row, {
    isSelf: row.id === viewerId,
    viewerFollows: row.followedBy.length > 0,
    blockRelation:
      row.blockedBy.length > 0 ? 'viewer_blocked_other' : row.blocksMade.length > 0 ? 'other_blocked_viewer' : 'none',
  });
  return url ? { url } : null;
}

/** The part of PrismaService the loader needs (so a spec can hand it a fake). */
export interface ProfilePictureDb {
  user: { findMany: (args: Prisma.UserFindManyArgs) => Promise<unknown[]> };
}

/**
 * The pictures of many people for one viewer in ONE query (none for an empty list or a signed-out read),
 * never one lookup per row. A person with no picture to show is simply absent from the map.
 */
export async function loadProfilePictures(
  db: ProfilePictureDb,
  viewerId: string | undefined,
  userIds: Iterable<string>,
): Promise<Map<string, ProfilePicture>> {
  const pictures = new Map<string, ProfilePicture>();
  const ids = [...new Set(userIds)];
  if (!viewerId || ids.length === 0) return pictures;
  const rows = (await db.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, ...profilePictureSelect(viewerId) },
  })) as Array<ProfilePictureRow & { id: string }>;
  for (const row of rows) {
    const picture = profilePictureFromRow(row, viewerId);
    if (picture) pictures.set(row.id, picture);
  }
  return pictures;
}
