// Users API client -- Build Plan Section 4.2, following the api/*.ts
// convention established by api/clubs.ts (typed *ApiError class, Bearer
// header attachment for authenticated calls) rather than the older,
// POST-only lib/apiClient.ts/authApi.ts pattern -- see this PR's
// description for why (need authenticated GET support, which the older
// client doesn't have at all).
//
// Shape mirrors services/api/src/modules/users/users.service.ts's
// OWN_PROFILE_SELECT / OwnProfile exactly.
import type { GuardianConsentState, OnboardingNextStep } from "./auth";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export interface UserProfile {
  id: string;
  email: string;
  phone: string | null;
  displayName: string;
  // Optional handle (profile/username-column-and-display-convention).
  username: string | null;
  // What OTHER users see for this account: username, else displayName.
  publicName: string;
  // The guardian's email, the line of contact for a current minor under 18; null otherwise. The API
  // always sends it; optional here so unrelated profile fixtures need not carry it.
  guardianContact?: { label: "Guardian contact"; email: string } | null;
  dateOfBirth: string;
  isMinor: boolean;
  role: "fan" | "player" | "admin" | string;
  verificationStatus: string;
  createdAt: string;
  clubAffiliationId: string | null;
  // backend/team-organiser-flag -- set the moment POST /teams succeeds
  // (services/api's GrassrootsService.createTeam), read-only here -- there
  // is no code path in this app that writes it. Deliberately separate from
  // `role` above, which stays exactly as inert as it already is. Drives
  // the Grassroots create/manage-action visibility split (see
  // pages/grassroots/organiser.ts) -- browsing stays visible to every
  // logged-in user regardless of this flag.
  isTeamOrganiser: boolean;
  // Decision Log #74 -- the one club this user represents, or null. Written
  // only via setRepresentedClub below. `name` is included so the selector and
  // Leaderboard can show it without a second request.
  representedClub: { id: string; name: string } | null;
  // W5 / W6 (B-038, B-035, B-196): the owner's own profile content. `bio`,
  // `preferredClub` and `profileCountry` are null until filled in. `avatar` and
  // `cover` carry the review `status`: only the owner ever sees a `pending`
  // picture (nobody else can until the image check exists, #411 item 1).
  bio: string | null;
  // LEGACY free text, OWNER ONLY (#411 item 3). The server returns it only while no catalogue
  // club is chosen (Decision Log #904).
  preferredClub: string | null;
  // The catalogue club chosen as Preferred Club (#904): id, name and badge. OWNER ONLY, private.
  // Optional so older fixtures that predate the picker still type-check.
  preferredClubPage?: PreferredClubChoice | null;
  // The OPTIONAL profile country, an ISO 3166-1 alpha-2 code (#403 item 17).
  // Never the safeguarding country, which no response returns.
  profileCountry: string | null;
  avatar: ProfileImage | null;
  cover: ProfileImage | null;
  // B-030 -- the server-computed onboarding state, the same three fields the
  // login/register response carries. Read fresh from Postgres on every call.
  profileComplete: boolean;
  guardianConsentStatus: GuardianConsentState;
  nextStep: OnboardingNextStep;
  // GET /users/:id only (the Bants profile card): the same people the followers / following lists show. Absent
  // on a PATCH response.
  followerCount?: number;
  followingCount?: number;
}

export type ProfileImageStatus = "pending" | "approved" | "rejected";

export interface ProfileImage {
  url: string;
  status: ProfileImageStatus;
  // Why a rejected picture was not approved, shown to its owner only (#398 D2,
  // #412 item 2). The server (W8, B-214) sends it as `rejectionReason` on the
  // owner's own GET /users/:id, present only while the status is 'rejected'; a
  // new upload clears it. Absent or null means no reason was recorded.
  rejectionReason?: string | null;
}

// Decision Log #934: another person's picture as a list payload carries it (posts, comments, club and group
// member rows, contest winners, the final-week carousel): the public media URL and nothing else, present only when
// this viewer may see that person's picture on their profile page. Absent or null draws the default avatar.
export interface ProfilePicture {
  url: string;
}

export interface PreferredClubChoice {
  id: string;
  name: string;
  logoUrl: string | null;
}

export interface RepresentedClubResult {
  representedClub: { id: string; name: string } | null;
}

// PATCH /users/:id's real, confirmed field allowlist (update-user.dto.ts)
// -- displayName, phone and username ONLY. Do not widen this without a matching
// services/api change; the backend's own ValidationPipe
// (whitelist: true, forbidNonWhitelisted: true) will 400 on anything else
// anyway, but this type keeps that constraint visible at the call site
// too.
export interface UpdateUserRequest {
  displayName?: string;
  phone?: string;
  // 3-30 chars, letters/digits/underscore, stored lowercase. The server
  // refuses `null` (a username can't be removed), so this never sends it.
  username?: string | null;
  // W5 (B-038): `null` or a blank string clears the field. bio <= 160 characters; it goes
  // through the sensitive-content screen (a flagged value is a coded 422, see
  // UsersApiError.flaggedFields).
  bio?: string | null;
  // A catalogue club id, or null to remove it (Decision Log #904). Picking or removing also
  // clears the legacy free text. Edit Profile and Create Profile send this. There is no
  // `preferredClub` text field any more: the API refuses it as an unknown field (Decision Log #910).
  preferredClubId?: string | null;
  // An ISO 3166-1 alpha-2 code from the full list, or null to clear.
  profileCountry?: string | null;
}

export interface FlaggedField {
  field: string;
  categories: string[];
}

// The code the server answers a flagged bio / preferred club with (422).
export const SENSITIVE_REPHRASE_CODE = "sensitive_content_rephrase_required";
// The only distinct answer a Block ever gives, and only to the blocker.
export const YOU_BLOCKED_THIS_USER_CODE = "you_blocked_this_user";

export interface FollowUserSummary {
  id: string;
  publicName: string;
}

export interface FollowPage {
  items: FollowUserSummary[];
  nextCursor: string | null;
}

export class UsersApiError extends Error {
  readonly status?: number;
  // The server's machine-readable error code when it sends one, e.g.
  // `username_not_allowed`, `username_change_cooldown`, `username_required`
  // (B-133). The user-readable `message` is already the server's own text.
  readonly code?: string;
  // Present on the sensitive-content 422: which request field(s) were flagged.
  // Field NAMES and categories only; the server never echoes the text.
  readonly flaggedFields?: FlaggedField[];

  constructor(message: string, options?: { status?: number; code?: string; flaggedFields?: FlaggedField[] }) {
    super(message);
    this.name = "UsersApiError";
    this.status = options?.status;
    this.code = options?.code;
    this.flaggedFields = options?.flaggedFields;
  }
}

interface AuthedFetchInit {
  method?: string;
  signal?: AbortSignal;
  // A JSON string, or a FormData for a file upload (the browser then sets the
  // multipart Content-Type with its boundary, so it must not be set here).
  body?: string | FormData;
}

/** Builds a UsersApiError from a non-OK response, keeping the server's own message and code. */
async function apiErrorFrom(response: Response, fallback: string): Promise<UsersApiError> {
  const body = await response.json().catch(() => null);
  let message = fallback;
  if (body && typeof body.message === "string") message = body.message;
  else if (body && Array.isArray(body.message) && typeof body.message[0] === "string") message = body.message[0];
  return new UsersApiError(message, {
    status: response.status,
    code: body && typeof body.code === "string" ? body.code : undefined,
    flaggedFields: body && Array.isArray(body.flaggedFields) ? (body.flaggedFields as FlaggedField[]) : undefined,
  });
}

async function authedFetch(path: string, accessToken: string, init?: AuthedFetchInit): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: init?.method,
      body: init?.body,
      signal: init?.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(typeof init?.body === "string" ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch (error) {
    // A caller-initiated abort (the Cancel button on an upload) is not a network failure.
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new UsersApiError("Couldn't reach the Soccernity server.");
  }
}

export async function getUser(accessToken: string, userId: string): Promise<UserProfile> {
  const response = await authedFetch(`/users/${userId}`, accessToken);
  if (!response.ok) {
    throw new UsersApiError(`Couldn't load that profile (${response.status}).`, { status: response.status });
  }
  return (await response.json()) as UserProfile;
}

export async function updateUser(
  accessToken: string,
  userId: string,
  payload: UpdateUserRequest,
): Promise<UserProfile> {
  const response = await authedFetch(`/users/${userId}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't save those changes (${response.status}).`);
  }
  return (await response.json()) as UserProfile;
}

export async function getFollowers(
  accessToken: string,
  userId: string,
  cursor?: string,
): Promise<FollowPage> {
  const url = new URL(`${API_BASE_URL}/users/${userId}/followers`);
  if (cursor) url.searchParams.set("cursor", cursor);
  const response = await authedFetch(url.pathname + url.search, accessToken);
  if (!response.ok) {
    throw new UsersApiError(`Couldn't load followers (${response.status}).`, { status: response.status });
  }
  return (await response.json()) as FollowPage;
}

export async function getFollowing(
  accessToken: string,
  userId: string,
  cursor?: string,
): Promise<FollowPage> {
  const url = new URL(`${API_BASE_URL}/users/${userId}/following`);
  if (cursor) url.searchParams.set("cursor", cursor);
  const response = await authedFetch(url.pathname + url.search, accessToken);
  if (!response.ok) {
    throw new UsersApiError(`Couldn't load following (${response.status}).`, { status: response.status });
  }
  return (await response.json()) as FollowPage;
}

// GET /users/suggested?limit= -- JwtAuthGuard only (users.controller.ts).
// Returns { items: [{ id, displayName }] } -- the caller's own account,
// anyone they already follow, non-active accounts and restricted-pending
// minors are excluded server-side. No cursor (a small fixed top-N panel,
// `limit` max 50), no @handle/avatar (no such `User` column, Decision Log
// #58).
export interface SuggestedUsersResult {
  items: FollowUserSummary[];
}

export async function getSuggestedUsers(accessToken: string, limit?: number): Promise<SuggestedUsersResult> {
  const qs = limit !== undefined ? `?limit=${encodeURIComponent(String(limit))}` : "";
  const response = await authedFetch(`/users/suggested${qs}`, accessToken);
  if (!response.ok) {
    throw new UsersApiError(`Couldn't load suggestions (${response.status}).`, { status: response.status });
  }
  return (await response.json()) as SuggestedUsersResult;
}

// POST /users/:id/follow -- JwtAuthGuard only. Idempotent (following
// someone you already follow still returns { following: true }). 400 if
// :id is the caller's own id; 404 if :id isn't a real, visible user.
// Lives here rather than in api/feed.ts because it's a User Service
// endpoint (Section 4.2) -- api/feed.ts is Section 4.3 only.
//
// Following an account under 18 as an adult is a request that account approves: the answer is
// { following: false, requested: true }. Too many follows too quickly is a 429 whose message is plain words.
export interface FollowResult {
  following: boolean;
  requested?: boolean;
}

export async function followUser(accessToken: string, userId: string): Promise<FollowResult> {
  const response = await authedFetch(`/users/${userId}/follow`, accessToken, { method: "POST" });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't follow that user (${response.status}).`);
  }
  return (await response.json()) as FollowResult;
}

// DELETE /users/:id/follow -- JwtAuthGuard only. Idempotent (unfollowing
// someone you don't follow still succeeds with { following: false }).
// Also cancels a follow request that is still waiting.
export async function unfollowUser(accessToken: string, userId: string): Promise<FollowResult> {
  const response = await authedFetch(`/users/${userId}/follow`, accessToken, { method: "DELETE" });
  if (!response.ok) {
    throw new UsersApiError(`Couldn't unfollow that user (${response.status}).`, { status: response.status });
  }
  return (await response.json()) as FollowResult;
}

// --- Follow requests (an account under 18 answers the adults who asked to follow it) ---
export interface FollowRequestItem {
  id: string;
  createdAt: string;
  requester: { id: string; publicName: string; picture: { url: string } | null };
}

export interface FollowRequestPage {
  items: FollowRequestItem[];
  nextCursor: string | null;
}

// GET /users/me/follow-requests: the waiting requests, newest first.
export async function getFollowRequests(accessToken: string, cursor?: string): Promise<FollowRequestPage> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  const response = await authedFetch(`/users/me/follow-requests${qs}`, accessToken);
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't load follow requests (${response.status}).`);
  }
  return (await response.json()) as FollowRequestPage;
}

// POST /users/me/follow-requests/:id/approve | decline. A request that is not there (or not yours) is a plain 404.
export async function answerFollowRequest(
  accessToken: string,
  requestId: string,
  answer: "approve" | "decline",
): Promise<{ id: string; status: "approved" | "declined" }> {
  const response = await authedFetch(`/users/me/follow-requests/${encodeURIComponent(requestId)}/${answer}`, accessToken, {
    method: "POST",
  });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't ${answer} that request (${response.status}).`);
  }
  return (await response.json()) as { id: string; status: "approved" | "declined" };
}

// PATCH /users/:id/represented-club (Decision Log #74) — the one club this
// user represents for Leaderboard points/By-club scope. `clubId: null`
// unrepresents. The server rejects any club the caller hasn't joined
// (400), so the client only ever offers joined clubs.
export async function setRepresentedClub(
  accessToken: string,
  userId: string,
  clubId: string | null,
): Promise<RepresentedClubResult> {
  const response = await authedFetch(`/users/${userId}/represented-club`, accessToken, {
    method: "PATCH",
    body: JSON.stringify({ clubId }),
  });
  if (!response.ok) {
    let message = `Couldn't update your represented club (${response.status}).`;
    const body = await response.json().catch(() => null);
    if (body && typeof body.message === "string") message = body.message;
    throw new UsersApiError(message, { status: response.status });
  }
  return (await response.json()) as RepresentedClubResult;
}

// --- Profile pictures (W5 B-035 avatar, W6 B-196 cover) ---------------------
// POST /users/:id/avatar and /cover take a multipart `file` (JPEG, PNG or WebP,
// at most 5 MB, magic bytes checked); DELETE removes it. Both answer
// `{ avatar }` / `{ cover }` with the new state, `null` after a delete. A new
// upload is `pending`: invisible to everyone but its owner until the image
// check and review queue exist (#411 item 1, B-036, B-037). With no object
// store configured the server answers 503 and writes nothing.
export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const PROFILE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type ProfileImageKind = "avatar" | "cover";

// Decision Log #919: the longest an avatar or cover upload may take, from the click to the response. One
// constant for both pictures. The request is aborted when it passes, and the person sees UPLOAD_TIMEOUT_MESSAGE.
// It covers everything the call waits for, including the silent refresh's cross-tab lock and its replay
// (lib/silentRefresh.ts), which a plain fetch timeout would not.
export const PROFILE_IMAGE_UPLOAD_TIMEOUT_MS = 60_000;
export const UPLOAD_TIMEOUT_MESSAGE = "That took too long. Check your connection and try again.";
export const UPLOAD_TIMEOUT_CODE = "upload_timeout";

// Decision Log #924: while the owner's own avatar or cover is `pending`, ProfileImageControl asks the existing
// GET /users/:id (getUser) for the decision. Every 4 s for the first 60 s of watching, then every 30 s, and it
// gives up after 15 minutes of watching (a picture a moderator is still deciding stays pending; a reload shows it
// later). Time with the tab hidden is not counted. One set of numbers for both pictures.
export const PROFILE_IMAGE_POLL_FAST_MS = 4_000;
export const PROFILE_IMAGE_POLL_FAST_WINDOW_MS = 60_000;
export const PROFILE_IMAGE_POLL_SLOW_MS = 30_000;
export const PROFILE_IMAGE_POLL_MAX_MS = 15 * 60_000;

/** The avatar or the cover of an owner's own record, by kind. */
export function profileImageOf(profile: Pick<UserProfile, "avatar" | "cover">, kind: ProfileImageKind): ProfileImage | null {
  return (kind === "avatar" ? profile.avatar : profile.cover) ?? null;
}

export async function uploadProfileImage(
  accessToken: string,
  userId: string,
  kind: ProfileImageKind,
  file: Blob,
  filename = "upload",
  signal?: AbortSignal,
): Promise<ProfileImage | null> {
  // One internal controller: the caller's Cancel and the timeout both abort it.
  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", onCallerAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, PROFILE_IMAGE_UPLOAD_TIMEOUT_MS);

  const timeoutError = () => new UsersApiError(UPLOAD_TIMEOUT_MESSAGE, { code: UPLOAD_TIMEOUT_CODE });
  // Settles the moment the controller aborts, whatever the request (or the refresh wrapped around it) is
  // doing, so the caller is never left waiting on a promise that does not honour the signal.
  const aborted = new Promise<never>((_, reject) => {
    const fail = () => reject(timedOut ? timeoutError() : new DOMException("The upload was cancelled.", "AbortError"));
    if (controller.signal.aborted) fail();
    else controller.signal.addEventListener("abort", fail, { once: true });
  });
  aborted.catch(() => undefined);

  const run = async (): Promise<ProfileImage | null> => {
    const form = new FormData();
    form.append("file", file, filename);
    const response = await authedFetch(`/users/${userId}/${kind}`, accessToken, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw await apiErrorFrom(response, `Couldn't upload that picture (${response.status}).`);
    }
    const body = (await response.json()) as { avatar?: ProfileImage | null; cover?: ProfileImage | null };
    return (kind === "avatar" ? body.avatar : body.cover) ?? null;
  };
  const running = run();
  running.catch(() => undefined); // a request that loses the race must not raise an unhandled rejection

  try {
    return await Promise.race([running, aborted]);
  } catch (err) {
    if (timedOut && err instanceof DOMException && err.name === "AbortError") throw timeoutError();
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function deleteProfileImage(
  accessToken: string,
  userId: string,
  kind: ProfileImageKind,
): Promise<void> {
  const response = await authedFetch(`/users/${userId}/${kind}`, accessToken, { method: "DELETE" });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't remove that picture (${response.status}).`);
  }
}

// --- Another user's profile (W5 B-082) --------------------------------------
// GET /users/:id/public-profile. Any signed-in viewer. The same plain 404 comes
// back for a missing profile, a restricted-pending minor, a non-active account
// and a viewer who has been BLOCKED by the owner, so the page can never tell
// them apart (#404 item 11, #406 item 12). `avatarUrl` / `coverUrl` are
// approved pictures only, so they are null today.
export interface PublicProfile {
  id: string;
  publicName: string;
  guardianContact: { label: "Guardian contact"; email: string } | null;
  bio: string | null;
  // The optional profile country (ISO alpha-2), present only if the person
  // filled it in. Never the safeguarding country.
  country: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  isFollowing: boolean;
  // The viewer (an adult) asked to follow this person (under 18) and it is waiting, or was declined less than 30 days
  // ago (a decline looks like a wait). The button then reads "Requested".
  followRequested: boolean;
  // True when the VIEWER has blocked this user (the only block state a viewer can see).
  viewerHasBlocked: boolean;
  // True when the VIEWER has muted this user (notifications only; not a block).
  viewerHasMuted: boolean;
  // B-060 (backend PR #689): the owner turned "Public profile" off and the viewer neither is the owner
  // nor follows them. The response is then the minimal card only: bio, country, cover and guardian
  // contact are null. `viewerFollows` is the same value as `isFollowing`.
  isPrivate: boolean;
  viewerFollows: boolean;
}

export async function getPublicProfile(accessToken: string, userId: string): Promise<PublicProfile> {
  const response = await authedFetch(`/users/${userId}/public-profile`, accessToken);
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't load that profile (${response.status}).`);
  }
  return (await response.json()) as PublicProfile;
}

// --- Block (W5 B-039, W6 B-197) ---------------------------------------------
// Authentication only: a restricted-pending or unverified account can still
// block someone. Block hides content both ways and stops follows and messages
// in both directions; the blocked person is never told. Unblocking does NOT
// restore the follows the block removed (#402 item 4).
export interface BlockedUserEntry {
  id: string;
  publicName: string;
  // The blocker's own note, never shown to anyone else. No date is returned.
  reason: string | null;
}

export interface BlockedUserPage {
  items: BlockedUserEntry[];
  nextCursor: string | null;
}

export async function blockUser(accessToken: string, userId: string, reason?: string): Promise<void> {
  const trimmed = reason?.trim();
  const response = await authedFetch(`/users/${userId}/block`, accessToken, {
    method: "POST",
    body: JSON.stringify(trimmed ? { reason: trimmed } : {}),
  });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't block that user (${response.status}).`);
  }
}

export async function unblockUser(accessToken: string, userId: string): Promise<void> {
  const response = await authedFetch(`/users/${userId}/block`, accessToken, { method: "DELETE" });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't unblock that user (${response.status}).`);
  }
}

export async function getBlockedUsers(
  accessToken: string,
  myUserId: string,
  cursor?: string,
): Promise<BlockedUserPage> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  const response = await authedFetch(`/users/${myUserId}/blocks${qs}`, accessToken);
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't load your blocked users (${response.status}).`);
  }
  return (await response.json()) as BlockedUserPage;
}

// --- Mute (sprint-6/muted-accounts-list) --------------------------------------
// Muting one person stops NEW like, comment and follow notifications from them being stored for you. It
// hides nothing already received, they can still follow you, and they are never told. It is not a block.
// Authentication only, like block. The list is the caller's own, newest first; no dates.
export interface MutedUserEntry {
  id: string;
  publicName: string;
}

export interface MutedUserPage {
  items: MutedUserEntry[];
  nextCursor: string | null;
}

export async function muteUser(accessToken: string, userId: string): Promise<void> {
  const response = await authedFetch(`/users/${userId}/mute`, accessToken, { method: "POST" });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't mute that person (${response.status}).`);
  }
}

export async function unmuteUser(accessToken: string, userId: string): Promise<void> {
  const response = await authedFetch(`/users/${userId}/mute`, accessToken, { method: "DELETE" });
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't unmute that person (${response.status}).`);
  }
}

export async function getMutedUsers(accessToken: string, myUserId: string, cursor?: string): Promise<MutedUserPage> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  const response = await authedFetch(`/users/${myUserId}/mutes${qs}`, accessToken);
  if (!response.ok) {
    throw await apiErrorFrom(response, `Couldn't load your muted accounts (${response.status}).`);
  }
  return (await response.json()) as MutedUserPage;
}
