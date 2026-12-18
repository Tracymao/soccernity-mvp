import { Prisma } from '@prisma/client';
import { NO_STORE_CACHE_CONTROL } from '../../http-cache/no-store.interceptor';

// What the public tournament pages (a signed-out visitor's reads) share: how long a shared cache may keep an answer, and
// the one rule for whose teams may appear.

/**
 * The cache policy the other public pages use (the public league list, the shared article page): any cache may keep the
 * answer for five minutes. It is only set once the answer has been built, so an error is never cached.
 */
export const PUBLIC_TOURNAMENT_CACHE_CONTROL = 'public, max-age=300';

interface HeaderTarget {
  setHeader(name: string, value: string): unknown;
  vary?(field: string): unknown;
}

/** A read every visitor gets the same answer to. */
export function setPublicCache(res: HeaderTarget): void {
  res.setHeader('Cache-Control', PUBLIC_TOURNAMENT_CACHE_CONTROL);
}

/**
 * A read whose answer depends on whether the caller is signed in (player names). It says so with `Vary: Authorization`.
 * The signed-out answer is the shared one; a signed-in answer carries names and is never kept by a shared cache.
 */
export function setSignInDependentCache(res: HeaderTarget, signedIn: boolean): void {
  res.vary?.('Authorization');
  res.setHeader('Cache-Control', signedIn ? NO_STORE_CACHE_CONTROL : PUBLIC_TOURNAMENT_CACHE_CONTROL);
}

/**
 * A team is shown only while the account that runs it is active (a team nobody runs, or whose organiser is suspended,
 * deactivated or deleted, is not shown: it is unclear who it speaks for). The same rule the team list and its counts
 * apply (public-tournaments.service.ts, SHOWN_ENTRY, which also asks for an approved entry).
 */
export const ORGANISER_ACTIVE: Prisma.TournamentEntryWhereInput = {
  team: { is: { createdBy: { is: { accountStatus: 'active' } } } },
};

/**
 * Only a match whose decided sides are all run by active organisers. A side that is not decided yet (a slot) has no team
 * and does not count against the match.
 */
export const MATCH_ORGANISERS_ACTIVE: Prisma.TournamentMatchWhereInput = {
  AND: [
    { OR: [{ homeEntryId: null }, { homeEntry: { is: ORGANISER_ACTIVE } }] },
    { OR: [{ awayEntryId: null }, { awayEntry: { is: ORGANISER_ACTIVE } }] },
  ],
};
