// Tournament players client (TRN-3C) -- services/api: `teams/:teamId/tournament-entries/:entryId/players` (the
// organiser), `users/me/tournament-players` (the player), `public/tournament-consent` (the guardian's emailed link) and
// `public/tournaments/:id/teams/:teamId/players` (the squad). The contract is
// services/api/src/modules/tournaments/README.md (TRN-3A, Decision Log #746 to #757).
//
// WHAT THIS FILE KEEPS OUT OF THE BROWSER.
//   - No age and no eligibility date is worked out here. The player's "born on or after" date is the API's
//     `bornOnOrAfter`; clearance is the API's `clearance`. Nothing is derived from a date of birth, because no route
//     returns one.
//   - Every parser below copies only the fields it names. A response that carries any other person field (a real
//     name, an age, an email, a phone, a date of birth) is dropped here, so no page can render it by accident.
//   - Refusals are the server's own words (`TournamentsApiError.message`). This file never invents a reason.
//   - The age-proof file is sent once, as multipart `file`, and is never read back: nothing here stores it, caches it
//     or keeps an object URL.
import { TournamentsApiError } from "./tournaments";
import { getStoredAccessToken } from "../lib/session";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

/**
 * What the API says about one player. First match wins on the server (tournament-player-clearance.service.ts):
 * removed, not_eligible, consent_withdrawn, awaiting_age_proof, awaiting_guardian, awaiting_player_consent, cleared.
 */
export type Clearance =
  | "removed"
  | "not_eligible"
  | "consent_withdrawn"
  | "awaiting_age_proof"
  | "awaiting_guardian"
  | "awaiting_player_consent"
  | "cleared";

export type AgeProofStatus = "none" | "submitted" | "approved" | "rejected";

/** The limits the age-proof route checks (tournament-player.constants.ts). The server checks again by the file's own bytes. */
export const AGE_PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const AGE_PROOF_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** For the file picker's `accept`. A hint only: the server decides by the file's first bytes. */
export const AGE_PROOF_ACCEPT = AGE_PROOF_TYPES.join(",");

/** GET /teams/:teamId/tournament-entries/:entryId/players items: the public name and a clearance, nothing else. */
export interface TournamentPlayerRow {
  id: string;
  publicName: string;
  username: string | null;
  clearance: Clearance;
}

/** POST .../players. `notice` is the API's sentence when the guardian cannot be asked yet. */
export interface AddedPlayer extends TournamentPlayerRow {
  notice: string | null;
}

/** GET /users/me/tournament-players items. The one place a date derived from an age appears, and only to the player. */
export interface MyTournamentPlayer {
  id: string;
  tournamentId: string;
  tournamentName: string;
  teamName: string;
  areaLabel: string;
  areaName: string;
  /** A calendar day (YYYY-MM-DD) from the API, or null. Never computed in the browser. */
  bornOnOrAfter: string | null;
  clearance: Clearance;
  ageProofStatus: AgeProofStatus;
  ageProofRejectReason: string | null;
  /** The fixed sentence the API words for the reason (never the reviewer's note). */
  ageProofRejectSentence: string | null;
  consentNeeded: boolean;
  consentFrom: "guardian" | "self";
  /** The adult's own list of what saying yes means, from the API. Present only when `consentNeeded` and `consentFrom` is "self". */
  consentStatements: string[];
}

export interface EmergencyContact {
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
}

/** GET /public/tournament-consent?token=. Changes nothing on the server. */
export interface GuardianConsentView {
  tournamentName: string;
  teamName: string;
  /** The child's username as the API writes it (with its "@"). Never a real name. */
  playerName: string;
  statements: string[];
}

/**
 * GET /public/tournament-consent/withdraw?token= (TRN-3D1). Changes nothing. It names what the guardian is withdrawing; it
 * carries no date of birth, no contact detail and no real name. The route cannot tell a withdrawn link from a made-up one:
 * both are the one 404.
 */
export interface GuardianWithdrawView {
  tournamentName: string;
  teamName: string;
  /** The child's username as the API writes it. Never a real name. */
  playerName: string;
}

export interface SquadMember {
  publicName: string;
}

async function call(
  path: string,
  accessToken: string | null,
  init?: { method?: string; body?: unknown; cache?: "no-store"; headers?: Record<string, string> },
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: init?.method,
      ...(init?.cache ? { cache: init.cache } : {}),
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(init?.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new TournamentsApiError("Couldn't reach the Soccernity server.");
  }
  return response;
}

// The server's own words (a string, or the first of a list of validation messages), its status and its code.
export async function failure(response: Response, fallback: string): Promise<TournamentsApiError> {
  const body = await response.json().catch(() => null);
  let message = fallback;
  if (body && typeof body.message === "string") message = body.message;
  else if (body && Array.isArray(body.message) && typeof body.message[0] === "string") message = body.message[0];
  const code = body && typeof body.code === "string" ? body.code : undefined;
  return new TournamentsApiError(message, { status: response.status, ...(code ? { code } : {}) });
}

async function ok<T>(response: Response, fallback: string, parse: (body: unknown) => T): Promise<T> {
  if (!response.ok) throw await failure(response, fallback);
  return parse(response.status === 204 ? null : await response.json().catch(() => null));
}

const part = (value: string) => encodeURIComponent(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const text = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);
const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

const CLEARANCE_VALUES: readonly string[] = [
  "removed",
  "not_eligible",
  "consent_withdrawn",
  "awaiting_age_proof",
  "awaiting_guardian",
  "awaiting_player_consent",
  "cleared",
];
const AGE_PROOF_STATUS_VALUES: readonly string[] = ["none", "submitted", "approved", "rejected"];

// Copies only the named fields. An unknown clearance value is kept as received so the page can leave it undrawn rather
// than guess a label for it.
function playerRow(raw: unknown): TournamentPlayerRow {
  const r = isObject(raw) ? raw : {};
  return {
    id: text(r.id),
    publicName: text(r.publicName),
    username: textOrNull(r.username),
    clearance: text(r.clearance) as Clearance,
  };
}

export const isKnownClearance = (value: string): value is Clearance => CLEARANCE_VALUES.includes(value);

function myPlayer(raw: unknown): MyTournamentPlayer {
  const r = isObject(raw) ? raw : {};
  const status = text(r.ageProofStatus, "none");
  return {
    id: text(r.id),
    tournamentId: text(r.tournamentId),
    tournamentName: text(r.tournamentName),
    teamName: text(r.teamName),
    areaLabel: text(r.areaLabel),
    areaName: text(r.areaName),
    bornOnOrAfter: textOrNull(r.bornOnOrAfter),
    clearance: text(r.clearance) as Clearance,
    ageProofStatus: (AGE_PROOF_STATUS_VALUES.includes(status) ? status : "none") as AgeProofStatus,
    ageProofRejectReason: textOrNull(r.ageProofRejectReason),
    ageProofRejectSentence: textOrNull(r.ageProofRejectSentence),
    consentNeeded: r.consentNeeded === true,
    consentFrom: r.consentFrom === "guardian" ? "guardian" : "self",
    consentStatements: strings(r.consentStatements),
  };
}

// ---------- the organiser ----------

const playersPath = (teamId: string, entryId: string) => `/teams/${part(teamId)}/tournament-entries/${part(entryId)}/players`;

/** GET. The organiser's own entry only; anything else is a 404. */
export async function listTournamentPlayers(token: string, teamId: string, entryId: string): Promise<TournamentPlayerRow[]> {
  const response = await call(playersPath(teamId, entryId), token);
  return ok(response, `Couldn't load the players (${response.status}).`, (body) =>
    isObject(body) && Array.isArray(body.items) ? body.items.map(playerRow) : [],
  );
}

/**
 * POST. One plain 403 covers every reason the person cannot be added, and it is shown as the server words it. The
 * guardian's phone is sent only when the organiser typed one; the API ignores it for an adult and never returns it.
 */
export async function addTournamentPlayer(
  token: string,
  teamId: string,
  entryId: string,
  userId: string,
  guardianPhone?: string,
): Promise<AddedPlayer> {
  const phone = guardianPhone?.trim();
  const response = await call(playersPath(teamId, entryId), token, {
    method: "POST",
    body: { userId, ...(phone ? { guardianPhone: phone } : {}) },
  });
  return ok(response, `Couldn't add that player (${response.status}).`, (body) => ({
    ...playerRow(body),
    notice: isObject(body) ? textOrNull(body.notice) : null,
  }));
}

/** DELETE (204). */
export async function removeTournamentPlayer(token: string, teamId: string, entryId: string, playerId: string): Promise<void> {
  const response = await call(`${playersPath(teamId, entryId)}/${part(playerId)}`, token, { method: "DELETE" });
  await ok(response, `Couldn't remove that player (${response.status}).`, () => undefined);
}

/** POST .../resend-consent. 429 when the 5-per-15-minutes limit is reached; the message is the server's. */
export async function resendGuardianLink(token: string, teamId: string, entryId: string, playerId: string): Promise<void> {
  const response = await call(`${playersPath(teamId, entryId)}/${part(playerId)}/resend-consent`, token, { method: "POST" });
  await ok(response, `Couldn't send the link (${response.status}).`, () => undefined);
}

// ---------- the player ----------

export async function getMyTournamentPlayers(token: string): Promise<MyTournamentPlayer[]> {
  const response = await call("/users/me/tournament-players", token);
  return ok(response, `Couldn't load your tournaments (${response.status}).`, (body) =>
    isObject(body) && Array.isArray(body.items) ? body.items.map(myPlayer) : [],
  );
}

/** POST .../consent: an adult's own yes, with their own emergency contact. */
export async function giveAdultConsent(token: string, playerId: string, contact: EmergencyContact): Promise<void> {
  const response = await call(`/users/me/tournament-players/${part(playerId)}/consent`, token, { method: "POST", body: contact });
  await ok(response, `Couldn't save your answer (${response.status}).`, () => undefined);
}

export async function withdrawAdultConsent(token: string, playerId: string): Promise<void> {
  const response = await call(`/users/me/tournament-players/${part(playerId)}/withdraw-consent`, token, { method: "POST" });
  await ok(response, `Couldn't withdraw your consent (${response.status}).`, () => undefined);
}

/**
 * POST .../age-proof, one multipart `file`. XMLHttpRequest is used only because `fetch` cannot report upload progress.
 * The file is not read, kept or cached here; `onProgress` receives a whole percentage. Resolves when the server
 * accepts it. A refusal carries the server's own words and its status (400 the server would not accept the file,
 * 413 too large, 403 not allowed now, 409 already accepted).
 */
export function uploadAgeProof(token: string, playerId: string, file: File, onProgress?: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_BASE_URL}/users/me/tournament-players/${part(playerId)}/age-proof`);
    request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    request.onerror = () => reject(new TournamentsApiError("Couldn't reach the Soccernity server."));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
        return;
      }
      let body: unknown = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // Not JSON: fall through to the fallback.
      }
      let message = `Couldn't upload your document (${request.status}).`;
      if (isObject(body) && typeof body.message === "string") message = body.message;
      else if (isObject(body) && Array.isArray(body.message) && typeof body.message[0] === "string") message = body.message[0];
      reject(new TournamentsApiError(message, { status: request.status }));
    };
    const form = new FormData();
    form.append("file", file);
    request.send(form);
  });
}

// ---------- the guardian (no account, no Authorization header) ----------

/**
 * The link carries the token after "#" (or as `?token=` for links already sent); the page reads it and this call sends it in
 * the X-Consent-Token header, so it is never in a request URL. Opening it changes nothing.
 */
export async function getGuardianConsent(token: string): Promise<GuardianConsentView> {
  const response = await call("/public/tournament-consent", null, { headers: { "X-Consent-Token": token } });
  return ok(response, `Couldn't load this request (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    return {
      tournamentName: text(r.tournamentName),
      teamName: text(r.teamName),
      playerName: text(r.playerName),
      statements: strings(r.statements),
    };
  });
}

export async function approveGuardianConsent(token: string, contact: EmergencyContact): Promise<void> {
  const response = await call("/public/tournament-consent/approve", null, { method: "POST", body: { token, ...contact } });
  await ok(response, `Couldn't save your answer (${response.status}).`, () => undefined);
}

export async function declineGuardianConsent(token: string): Promise<void> {
  const response = await call("/public/tournament-consent/decline", null, { method: "POST", body: { token } });
  await ok(response, `Couldn't save your answer (${response.status}).`, () => undefined);
}

/**
 * Opening the withdraw link (TRN-3D3). A read only: the API answers `Cache-Control: no-store` and the request is made with
 * `cache: "no-store"` too. The token is passed back untouched in the X-Consent-Token header, never in the URL.
 */
export async function getGuardianWithdraw(token: string): Promise<GuardianWithdrawView> {
  const response = await call("/public/tournament-consent/withdraw", null, { cache: "no-store", headers: { "X-Consent-Token": token } });
  return ok(response, `Couldn't load this request (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    return { tournamentName: text(r.tournamentName), teamName: text(r.teamName), playerName: text(r.playerName) };
  });
}

export async function withdrawGuardianConsent(token: string): Promise<void> {
  const response = await call("/public/tournament-consent/withdraw", null, { method: "POST", body: { token } });
  await ok(response, `Couldn't save your answer (${response.status}).`, () => undefined);
}

/**
 * POST /public/tournament-consent/withdraw-link (W3-A2). No account and no token: the registration id (the part of a guardian
 * link before the dot) is the whole request. The API answers the same words whatever it does, so nothing is read from the reply.
 */
export async function requestWithdrawLink(registrationId: string): Promise<void> {
  const response = await call("/public/tournament-consent/withdraw-link", null, { method: "POST", body: { registrationId }, cache: "no-store" });
  await ok(response, `Couldn't send the request (${response.status}).`, () => undefined);
}

// ---------- public ----------

/**
 * GET /public/tournaments/:id/teams/:teamId/players: usernames of cleared players, only when the tournament shows them and the
 * visitor is signed in, so a signed-in visitor's token is sent. A signed-out visitor sends none.
 */
export async function getPublicSquad(tournamentId: string, teamId: string): Promise<SquadMember[]> {
  const response = await call(`/public/tournaments/${part(tournamentId)}/teams/${part(teamId)}/players`, getStoredAccessToken());
  return ok(response, `Couldn't load the squad (${response.status}).`, (body) =>
    isObject(body) && Array.isArray(body.players)
      ? body.players.filter(isObject).map((p) => ({ publicName: text(p.publicName) })).filter((p) => p.publicName !== "")
      : [],
  );
}
