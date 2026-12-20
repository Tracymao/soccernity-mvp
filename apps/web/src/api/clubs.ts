// Clubs API client -- Build Plan Section 4.4 (club subset).
//
// Every route is JwtAuthGuard-only
// (services/api/src/modules/clubs/clubs.controller.ts) -- every call here
// requires a real access token. There is no public/unauthenticated
// clubs route (see sprint-2/club-picker-ui's PR description for why that
// matters for where this client is used).
//
// Shape mirrors services/api/src/modules/clubs/clubs.service.ts's
// ClubSummaryWithViewerState / ClubPageResult / JoinState / ClubMemberPage
// exactly. GET /clubs/:id/feed (sprint-2/club-fan-page-backend) delegates
// server-side to FeedService.getClubFeed, so its response is the exact
// FeedPage shape api/feed.ts already models -- imported from there rather
// than redeclared.
import type { FeedPage } from "./feed";
import type { ProfilePicture } from "./users";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export interface ClubSummary {
  id: string;
  name: string;
  league: string | null;
  country: string | null;
  logoUrl: string | null;
  memberCount: number;
  // Per-calling-user viewer state (Decision Log #154, services/api PR
  // #138). `true` iff the caller is already a member of this club.
  // Returned by GET /clubs and GET /clubs/:id. POST/DELETE
  // /clubs/:id/join's JoinClubResult carries its own `joined` separately
  // (that's the action result, unrelated to this list-response field).
  joined: boolean;
  // CH-H58: GET /clubs/:id and GET /clubs/joined (CH-H59). True when staff have disabled the club (never the date).
  // GET /clubs never contains a disabled club, so its entries leave it out.
  disabled?: boolean;
}

export interface ClubPageResult {
  items: ClubSummary[];
  nextCursor: string | null;
}

export interface JoinClubResult {
  clubId: string;
  joined: boolean;
  memberCount: number;
}

// GET /clubs/:id/members roster entry. Mirrors services/api
// clubs.service.ts's ClubMember: { id, displayName, isFollowing } — the
// caller's own follow state for that member (Decision Log #224), so the
// Follow button renders correctly on first paint. There is NO @handle /
// avatar field (no such `User` column -- Decision Log #58; the Figma
// roster's "@handle" text is decorative). The roster server-side already
// excludes restricted-pending minors and deactivated accounts
// (Decision Log #217/#221), so the visible list can be shorter than the
// club's memberCount.
export interface ClubMember {
  id: string;
  publicName: string;
  isFollowing: boolean;
  // `true` when the caller (an adult) asked to follow this member (under 18) and the answer has not been a follow
  // (waiting, or declined recently; the two look the same), so the button reads "Requested" as on the profile page.
  // Optional so an older response still works.
  followRequested?: boolean;
  // Decision Log #934: the member's approved picture, only when the viewer may see it on their profile page.
  picture?: ProfilePicture | null;
}

export interface ClubMemberPage {
  items: ClubMember[];
  nextCursor: string | null;
}

export class ClubsApiError extends Error {
  readonly status?: number;
  /**
   * Machine-readable discriminator from a guard's 403 body, when present --
   * "email_verification_required" (EmailVerifiedGuard, B-118) or
   * "guardian_consent_pending" (GuardianConsentGuard). Callers branch on this
   * instead of parsing the message.
   */
  readonly code?: string;

  constructor(message: string, options?: { status?: number; code?: string }) {
    super(message);
    this.name = "ClubsApiError";
    this.status = options?.status;
    this.code = options?.code;
  }
}

// `q` searches club names (Decision Log #662): case- and accent-insensitive, from the start of any word.
export async function listClubs(
  accessToken: string,
  cursor?: string,
  options: { q?: string; signal?: AbortSignal } = {},
): Promise<ClubPageResult> {
  const url = new URL(`${API_BASE_URL}/clubs`);
  if (cursor) url.searchParams.set("cursor", cursor);
  if (options.q) url.searchParams.set("q", options.q);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: options.signal,
    });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    throw new ClubsApiError(`Couldn't load clubs (${response.status}).`, { status: response.status });
  }

  return (await response.json()) as ClubPageResult;
}

// Every club the caller is a member of, in ONE request (GET /clubs/joined, CH-H59). Nothing walks the catalogue:
// the old walk of GET /clubs missed any club past the 400th name. The list includes a club staff have disabled
// (`disabled: true`), because members keep it (CH-H57), and is ordered by name. Membership is the same
// ClubPage.members row the club-scoped Banter Room affiliation check reads (banter.service.ts).
export async function listJoinedClubs(accessToken: string, options: { signal?: AbortSignal } = {}): Promise<ClubSummary[]> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/clubs/joined`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: options.signal,
    });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    throw new ClubsApiError(`Couldn't load your clubs (${response.status}).`, { status: response.status });
  }

  return ((await response.json()) as { items: ClubSummary[] }).items;
}

// GET /clubs/:id -- a single club, same ClubSummary shape as the list
// entries (services/api clubs.service.ts's getClubById). A missing club is
// a real 404 from the server; surfaced here as a ClubsApiError with
// status 404, deliberately NOT a distinct error type -- the caller
// (ClubFanPage.tsx) decides whether to render "club not found" vs a
// generic load error by inspecting `.status`.
export async function getClubById(accessToken: string, clubId: string): Promise<ClubSummary> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/clubs/${clubId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    throw new ClubsApiError(`Couldn't load that club (${response.status}).`, { status: response.status });
  }

  return (await response.json()) as ClubSummary;
}

// GET /clubs/:id/feed -- the club fan-page feed: every Post whose
// clubPageId matches, newest-first, keyset-paginated (default 20 / max
// 50). NOT the same as GET /posts/feed (that one is the caller's own
// posts + follows and never reads clubPageId) -- but the server delegates
// to FeedService, so the response shape is identical: a FeedPage with the
// per-caller isLiked / isSaved / author.isFollowing viewer state
// (Decision Log #153). JwtAuthGuard-only; a non-existent :id is a 404.
export async function getClubFeed(
  accessToken: string,
  clubId: string,
  cursor?: string,
): Promise<FeedPage> {
  const url = new URL(`${API_BASE_URL}/clubs/${clubId}/feed`);
  if (cursor) url.searchParams.set("cursor", cursor);

  let response: Response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    throw new ClubsApiError(`Couldn't load this club's feed (${response.status}).`, { status: response.status });
  }

  return (await response.json()) as FeedPage;
}

// The roster is for members of the club. A caller who has not joined gets a 403 with this code (and the message
// "Join this club to see its members."); the screen shows one quiet line instead of the list.
export const CLUB_MEMBERS_ONLY_CODE = "club_members_only";

export function isClubMembersOnly(err: unknown): boolean {
  return err instanceof ClubsApiError && err.status === 403 && err.code === CLUB_MEMBERS_ONLY_CODE;
}

// GET /clubs/:id/members -- the club roster, paginated alphabetically by
// displayName. JwtAuthGuard-only; a non-existent :id is a 404. Members only: a caller who has not joined gets a
// 403 with code club_members_only (isClubMembersOnly).
export async function getClubMembers(
  accessToken: string,
  clubId: string,
  cursor?: string,
): Promise<ClubMemberPage> {
  const url = new URL(`${API_BASE_URL}/clubs/${clubId}/members`);
  if (cursor) url.searchParams.set("cursor", cursor);

  let response: Response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    let code: string | undefined;
    if (response.status === 403) {
      const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
      if (typeof body?.code === "string") code = body.code;
    }
    throw new ClubsApiError(`Couldn't load this club's members (${response.status}).`, { status: response.status, code });
  }

  return (await response.json()) as ClubMemberPage;
}

export async function joinClub(accessToken: string, clubId: string): Promise<JoinClubResult> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/clubs/${clubId}/join`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    // B-118: a 403 from EmailVerifiedGuard / GuardianConsentGuard carries a
    // stable `code`; surface it so the Club Picker can send the person to
    // verify their email instead of showing a generic failure.
    let code: string | undefined;
    if (response.status === 403) {
      const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
      if (typeof body?.code === "string") code = body.code;
    }
    throw new ClubsApiError(`Couldn't join that club (${response.status}).`, { status: response.status, code });
  }

  return (await response.json()) as JoinClubResult;
}

// DELETE /clubs/:id/join -- the mirror of joinClub. Same method-only
// difference the backend uses (POST/DELETE on the same path,
// clubs.controller.ts), same JoinClubResult return (its `joined: boolean`
// is deliberately not a literal-true type -- clubs.service.ts's own
// comment -- so one shape serves both directions). Idempotent server-side:
// leaving a club you're not in is a 200, not a 404.
export async function leaveClub(accessToken: string, clubId: string): Promise<JoinClubResult> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/clubs/${clubId}/join`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new ClubsApiError("Couldn't reach the Soccernity server.");
  }

  if (!response.ok) {
    throw new ClubsApiError(`Couldn't leave that club (${response.status}).`, { status: response.status });
  }

  return (await response.json()) as JoinClubResult;
}
