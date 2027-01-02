// B-246 / Decision Log #422 (Build Plan 5.7) -- the web session lives in MEMORY.
//
// The access token is held in this module's variable and nowhere else: not in
// sessionStorage, localStorage, a URL, or a cookie readable by script. The
// refresh token is an httpOnly, host-only, SameSite=Strict cookie (`sn_rt`, path
// /auth) that JavaScript cannot read at all; the API sets and clears it, and
// silentRefresh.ts / AuthContext.tsx use it to restore the session at start-up
// and to rotate the access token. A page reload therefore starts with no token
// and restores one through POST /auth/refresh before protected routes render.
//
// The synchronous accessors below keep their old names (getStoredAccessToken,
// storeSession, clearStoredSession) so the ~110 call sites that read the token
// change little -- "stored" now means "held in memory".
//
// Cross-tab: tabs share the session through the cookie, and the refresh token
// ROTATES, so two tabs must never refresh with the same cookie at once. The
// lock lives in silentRefresh.ts (B-164); what this file adds is a
// BroadcastChannel so the tab that rotated can hand the new access token to the
// others (they would otherwise each have to rotate again) and so a log-out in
// one tab signs out the rest.

import { clearDeletionCancelledNotice } from "./deletionCancelledNotice";
import { isPushSupported, removeThisBrowserPush, unsubscribeThisBrowser } from "./pushBrowser";
import { readPushOwner } from "./pushOwner";
import { clearSignOutPending } from "./signOutPending";

let channelName = "sn-session";

let accessToken: string | null = null;
const listeners = new Set<() => void>();

// True while this tab is restoring the session at start-up: a signed-out tab
// must not adopt a token broadcast by another tab (it never signed in), but one
// that is mid-restore should (the other tab just did the rotation it was about
// to do).
let restoring = false;
// Bumped every time the token is set from outside a sign-in (refresh or
// broadcast), so a tab that waited on the cross-tab lock can tell that another
// tab already refreshed.
let tokenVersion = 0;
// Bumped every time the session ends (here or in another tab), so a renewal that was already on its way when the
// person signed out is not adopted.
let endCount = 0;
// Bumped when the session this tab was showing ends WITHOUT the person ending it here: another tab signed out,
// another account was signed in on this browser, or this tab's own renewal was rejected. layout/RootLayout.tsx
// rebuilds the routed tree when it changes, so nothing loaded for the old session stays on screen. A tab that signs
// out itself (log out, deactivate, delete, email change) does not bump it and keeps its confirmation screen; a
// token renewal for the same account never does.
let resetCount = 0;

type ChannelMessage = { type: "token"; accessToken: string } | { type: "signout" };

let channel: BroadcastChannel | null | undefined;

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof BroadcastChannel === "undefined") {
    channel = null;
    return channel;
  }
  try {
    channel = new BroadcastChannel(channelName);
    channel.onmessage = (event: MessageEvent) => {
      const message = event.data as Partial<ChannelMessage> | null;
      if (!message || typeof message !== "object") return;
      if (message.type === "signout") {
        endCount += 1;
        // A tab with no session holds nothing of it: leave it (and whatever is typed in it) alone.
        if (accessToken !== null) resetCount += 1;
        setToken(null);
      } else if (message.type === "token" && typeof message.accessToken === "string") {
        // Only a tab that has (or is restoring) a session adopts it.
        if (accessToken !== null || restoring) adoptToken(message.accessToken);
      }
    };
  } catch {
    channel = null;
  }
  return channel;
}

function post(message: ChannelMessage): void {
  try {
    getChannel()?.postMessage(message);
  } catch {
    /* a closed channel must never break sign-in or sign-out */
  }
}

function setToken(next: string | null): void {
  if (accessToken === next) return;
  accessToken = next;
  // A33-A: the "deletion cancelled" banner never outlives the session it was shown for.
  if (next === null) clearDeletionCancelledNotice();
  for (const listener of [...listeners]) listener();
}

// True when both tokens can be read and they name different people.
export function isDifferentAccount(first: string, second: string): boolean {
  const from = decodeAccessToken(first)?.sub;
  const to = decodeAccessToken(second)?.sub;
  return from !== undefined && to !== undefined && from !== to;
}

// Takes a token that came from a renewal or from another tab. The refresh cookie is shared, so it can belong to
// someone else by now (they signed in in another tab without logging out first). Everything this tab has loaded is
// then the earlier person's: their session here is over, and the screen is rebuilt for the new account.
function adoptToken(next: string): void {
  const previous = accessToken;
  tokenVersion += 1;
  if (previous !== null && isDifferentAccount(previous, next)) {
    endCount += 1;
    resetCount += 1;
    clearDeletionCancelledNotice();
  }
  setToken(next);
  handOverPush(previous, next);
}

// The same privacy rule as at sign-out (clearStoredSession), for a session that is replaced without one: this
// browser's push subscription must not go on delivering the earlier person's alerts to the person now signed in.
// `previous` is the token this tab held, or null if it had none.
function handOverPush(previous: string | null, next: string): void {
  if (!isPushSupported()) return;
  const account = decodeAccessToken(next)?.sub;
  if (account === undefined) return;
  const owner = readPushOwner();
  if (owner === account) return; // theirs: they turned it on here
  if (previous !== null) {
    // This tab held the earlier account, so its token can also remove the server's row.
    if (isDifferentAccount(previous, next)) void removeThisBrowserPush(previous);
  } else if (owner !== null) {
    // Left by an account whose token is gone: turn it off in the browser; the server drops the row on its next send.
    void unsubscribeThisBrowser().catch(() => undefined);
  }
}

// Starts listening on the channel as early as possible (main.tsx) so a message
// sent before the first read is not lost.
export function initSessionChannel(): void {
  getChannel();
}

export function getStoredAccessToken(): string | null {
  return accessToken;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface SessionTokens {
  accessToken: string;
}

// The one writer for a fresh sign-in (login, registration, reactivation). The
// refresh token never reaches JavaScript: the API put it in the cookie.
export function storeSession(tokens: SessionTokens): void {
  // A new sign-in replaces the cookie: an earlier, unconfirmed sign-out no longer applies.
  clearSignOutPending();
  const previous = accessToken;
  setToken(tokens.accessToken);
  handOverPush(previous, tokens.accessToken);
  // Tabs that are signed in must hear of it: the cookie they renew with is now this account's. A signed-out tab
  // ignores it.
  post({ type: "token", accessToken: tokens.accessToken });
}

// Used by silentRefresh.ts after a successful rotation: sets the token, bumps
// the version and tells the other tabs.
export function replaceAccessToken(next: string): void {
  adoptToken(next);
  post({ type: "token", accessToken: next });
}

// Ends the session in this tab and tells the others. The cookie itself is
// cleared by the API (POST /auth/logout) or is already revoked server-side
// (deactivate / delete / a rejected refresh).
export function clearStoredSession(): void {
  const endedToken = accessToken;
  endCount += 1;
  setToken(null);
  post({ type: "signout" });
  // Privacy rule (founder, 2026-11-07): remove THIS browser's push subscription as the session
  // ends, so the next person to sign in here does not get the previous person's alerts. Started
  // here (not in one page) so it covers every way a session ends: sign-out, deactivate, delete,
  // an email change, a rejected refresh. Only when there was a session and the browser can do
  // push at all. The promise is kept so sign-out can order its server logout after it.
  pendingSessionEndWork = endedToken !== null && isPushSupported() ? removeThisBrowserPush(endedToken) : null;
}

let pendingSessionEndWork: Promise<void> | null = null;

// The server rejected this tab's renewal (silentRefresh.ts): the same end of session as clearStoredSession(),
// and this tab's screen is cleared too, because nothing here asked for it.
export function endRejectedSession(): void {
  if (accessToken !== null) resetCount += 1;
  clearStoredSession();
}

// The async work clearStoredSession() just started (push cleanup), or null if there was none.
// Never rejects. Sign-out uses it to run POST /auth/logout after the cleanup.
export function takePendingSessionEndWork(): Promise<void> | null {
  const work = pendingSessionEndWork;
  pendingSessionEndWork = null;
  return work;
}

// Clears this tab without telling the others. App code does not call it (a rejected renewal goes through
// endRejectedSession above); the unit tests use it to start a case signed out.
export function dropSessionLocally(): void {
  setToken(null);
}

export function setSessionRestoring(value: boolean): void {
  restoring = value;
}

export function getSessionVersion(): number {
  return tokenVersion;
}

export function getSessionEndCount(): number {
  return endCount;
}

export function getSessionResetCount(): number {
  return resetCount;
}

// Test-only: BroadcastChannel delivers between worker threads of the same
// process, so parallel test files would hear each other. Each file gets its own
// channel name (src/test/setup.ts).
export function __setSessionChannelNameForTests(name: string): void {
  channelName = name;
}

export function getSessionChannelName(): string {
  return channelName;
}

// Test-only: a signed-in starting state, without telling the other tabs (src/test/session.ts).
export function __seedSessionForTests(token: string): void {
  clearSignOutPending();
  setToken(token);
}

// Test-only: forget everything this module holds (tokens, listeners'
// subscriptions are left to their owners, the channel is closed and re-opened
// lazily). Never called by app code.
export function __resetSessionForTests(): void {
  accessToken = null;
  pendingSessionEndWork = null;
  restoring = false;
  tokenVersion = 0;
  endCount = 0;
  resetCount = 0;
  clearSignOutPending();
  if (channel) {
    try {
      channel.close();
    } catch {
      /* ignore */
    }
  }
  channel = undefined;
  listeners.clear();
}

// Decodes the (already-verified-by-the-server) access token's payload
// client-side, without any signature verification -- this is display/
// routing convenience only (e.g. "which /users/:id am I"), never a trust
// boundary. Every real authorization decision still happens server-side
// against a fresh Postgres read (JwtAuthGuard + the relevant service),
// per Section 5.7's non-negotiable; nothing here is used to grant access
// to anything.
//
// token.types.ts (services/api) confirms the payload is exactly
// `{ sub, role }` -- `sub` (the JWT "subject" claim) *is* the user id,
// there is no separate `userId` field to decode.
export interface DecodedAccessToken {
  sub: string;
  role: string;
}

export function decodeAccessToken(token: string): DecodedAccessToken | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const payloadBase64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payloadJson = atob(payloadBase64);
    const payload = JSON.parse(payloadJson) as Partial<DecodedAccessToken>;
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") {
      return null;
    }
    return { sub: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}
