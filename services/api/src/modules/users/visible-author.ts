import { Prisma } from '@prisma/client';

// The one rule for "whose name, posts, comments, entries and rows other people may see":
//
//   the account state the surface already allows
//   AND NOT (a minor whose guardian consent is not confirmed).
//
// Two account-state sets exist and each surface picks the one it always used:
//   - VISIBLE_ACTIVE_ONLY: people lists, search, follows, club/group members, leaderboard, entries, winners.
//     Only an active account.
//   - VISIBLE_ACTIVE_OR_DELETED: content a person leaves behind (posts, comments). An anonymised account's own
//     content is kept with the attribution removed, so 'deleted' is allowed as well. Anonymising removes the
//     guardian row, so a 'deleted' account is not held to the consent test (nothing is left to confirm).
// Deactivated, pending-deletion and suspended accounts are hidden in both sets.
//
// `visibleAuthorWhere` (a Prisma where fragment) and `isVisibleAuthor` (the same rule on a plain object) agree;
// visible-author.spec.ts reads one fixture through both and through every surface.

export type VisibleAccountStatus = 'active' | 'deleted';

export const VISIBLE_ACTIVE_ONLY: readonly VisibleAccountStatus[] = ['active'];
export const VISIBLE_ACTIVE_OR_DELETED: readonly VisibleAccountStatus[] = ['active', 'deleted'];

export function visibleAuthorWhere(
  allowed: readonly VisibleAccountStatus[] = VISIBLE_ACTIVE_ONLY,
): Prisma.UserWhereInput {
  const consentOk: Prisma.UserWhereInput[] = [
    { isMinor: false },
    { guardian: { is: { consentStatus: 'confirmed' } } },
  ];
  if (allowed.includes('deleted')) consentOk.push({ accountStatus: 'deleted' });
  return { accountStatus: { in: [...allowed] }, OR: consentOk };
}

export interface VisibleAuthorFields {
  accountStatus: string;
  isMinor: boolean;
  guardian?: { consentStatus: string } | null;
}

export function isVisibleAuthor(
  user: VisibleAuthorFields,
  allowed: readonly VisibleAccountStatus[] = VISIBLE_ACTIVE_ONLY,
): boolean {
  if (!(allowed as readonly string[]).includes(user.accountStatus)) return false;
  if (!user.isMinor) return true;
  if (user.accountStatus === 'deleted') return true;
  return user.guardian?.consentStatus === 'confirmed';
}

// The same rule as a post filter, for the surfaces that list posts by author.
export function visiblePostAuthorWhere(
  allowed: readonly VisibleAccountStatus[] = VISIBLE_ACTIVE_OR_DELETED,
): Prisma.PostWhereInput {
  return { author: visibleAuthorWhere(allowed) };
}
