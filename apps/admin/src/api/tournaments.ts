// Tournament admin client (TRN-2C) -- services/api `/admin/tournaments*` (TRN-2A, README in
// services/api/src/modules/tournaments). Editor and superadmin write; a moderator only reads (the server enforces it
// on every route; the screens hide the controls a role cannot use).
//
// Nothing here names a place, a count or a format: the country, the word for an area, the areas, the age limit and
// the stages are the admin's data. The API stores ONE area label (no plural), so no copy built from it needs one.
//
// PEOPLE. The entries read (GET /admin/tournaments/:id/entries) returns `organiserPublicName` and
// `organiserUsername` for each entry (whoever runs the team now). TRN-2C left them out of the types; TRN-2D3 puts
// them back (Decision Log #745, which supersedes #739) for the entries list's Organiser column ONLY. They are the
// public name and the username; nothing else about the person is returned, typed or shown.
import { adminFetch } from "./adminClient";
import type { SuspectedIllegalRecord } from "./suspectedIllegal";

export type TournamentStatus = "draft" | "open" | "running" | "finished" | "cancelled";
export const TOURNAMENT_STATUSES: TournamentStatus[] = ["draft", "open", "running", "finished", "cancelled"];
export type StageScope = "per_area" | "overall";
export type StageFormat = "knockout" | "groups_knockout" | "round_robin";
export type StageStatus = "pending" | "running" | "finished";
export type EntryStatus = "submitted" | "approved" | "rejected" | "withdrawn";
export const ENTRY_STATUSES: EntryStatus[] = ["submitted", "approved", "rejected", "withdrawn"];

// Bounds the API checks (tournament.constants.ts), so a form can say so before the request.
export const NAME_MAX = 120;
export const REGION_MAX = 80;
export const AREA_LABEL_MAX = 40;
export const AREA_NAME_MAX = 80;
export const STAGE_NAME_MAX = 80;
export const DECISION_NOTE_MAX = 300;
export const MIN_AGE = 5;
export const MAX_AGE = 30;
export const MAX_AREAS = 200;
export const MAX_STAGES = 20;
/** The word the API uses when none is given, and the form's suggestion. */
export const DEFAULT_AREA_LABEL = "Area";
/** The form suggests this age limit; the admin may change it. */
export const SUGGESTED_MAX_AGE = 17;

/**
 * What the API allows, by status (services/api tournament.constants.ts). The server enforces it on every route; the
 * screens use it to show a control only where the API will accept it.
 * Areas: add, rename, reorder and delete while Draft or Open. Stages: Draft only.
 */
export const AREA_EDIT_STATUSES: TournamentStatus[] = ["draft", "open"];
export const STAGE_EDIT_STATUSES: TournamentStatus[] = ["draft"];

export type EntryCounts = Record<EntryStatus, number>;

export interface TournamentRecord {
  id: string;
  name: string;
  /** Two-letter code. */
  country: string;
  regionName: string | null;
  /** An IANA name. */
  timezone: string;
  areaLabel: string;
  maxAgeYears: number;
  status: TournamentStatus;
  /** A calendar day, YYYY-MM-DD, in the tournament's own timezone. */
  startDate: string | null;
  registrationClosedAt: string | null;
  registrationOpen: boolean;
  /** TRN-3A. Whether the public pages list cleared players' usernames. Off by default; only a superadmin changes it. */
  showPlayerNames: boolean;
  /** TRN-4A. The three optional match settings. Null = no limit (sheet size), never closes (sheet), managers cannot dispute (window). */
  teamSheetMax?: number | null;
  teamSheetClosesMinutesBefore?: number | null;
  disputeWindowHours?: number | null;
  /** TRN-4B. Whether a withdrawn team is left out of the standings tables. */
  excludeWithdrawnFromTables?: boolean;
  /** The admin who created the tournament. Null for a tournament coordinator (the API leaves it out); absent in older fixtures. */
  createdByAdminId?: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
}

/** GET /admin/tournaments items. `entryCount` is every entry, whatever its status. */
export interface TournamentListItem extends TournamentRecord {
  areaCount: number;
  stageCount: number;
  entryCount: number;
}

export interface TournamentArea {
  id: string;
  name: string;
  position: number;
  entryCounts: EntryCounts;
}

export interface TournamentStage {
  id: string;
  name: string;
  scope: StageScope;
  format: StageFormat;
  status: StageStatus;
  position: number;
  /** TRN-4B. What a superadmin set (null = not set) and what the stage actually uses (nulls filled from the defaults). */
  settings?: import("./tournamentMatches").StageSettingsValues;
  resolvedSettings?: {
    groupCount: number | null;
    groupSize: number | null;
    qualifiersPerGroup: number;
    bestRunnersUp: number;
    qualifiersPerArea: number;
    legs: number;
    pointsWin: number;
    pointsDraw: number;
    pointsLoss: number;
    tieBreakers: string[];
    walkoverScore: number;
    matchLengthMinutes: number | null;
    seedingMode: string;
  };
}

export interface TournamentDetail extends TournamentRecord {
  areas: TournamentArea[];
  stages: TournamentStage[];
  entryCounts: EntryCounts;
}

/** One entry. A team, its city, its organiser's public name and username, its area and its status. */
export interface TournamentEntry {
  id: string;
  status: EntryStatus;
  teamId: string;
  teamName: string;
  city: string;
  /** Both are null when the team has no organiser. Public name and username only. */
  organiserPublicName: string | null;
  organiserUsername: string | null;
  areaId: string;
  areaName: string;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface StageInput {
  name: string;
  scope: StageScope;
  format: StageFormat;
}

/** `position` counts from 0; the other rows move to make room. */
export interface StagePatch extends Partial<StageInput> {
  position?: number;
}

export interface CreateTournamentInput {
  name: string;
  country: string;
  regionName?: string;
  timezone: string;
  areaLabel?: string;
  maxAgeYears: number;
  startDate?: string;
  areas?: string[];
  stages?: StageInput[];
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
}

const base = (id: string) => `/admin/tournaments/${encodeURIComponent(id)}`;

export function listTournaments(q: { status?: TournamentStatus | ""; cursor?: string } = {}) {
  return adminFetch<{ items: TournamentListItem[]; nextCursor: string | null }>(
    `/admin/tournaments${query({ status: q.status, cursor: q.cursor })}`,
  );
}

export function getTournament(id: string) {
  return adminFetch<TournamentDetail>(base(id));
}

export function createTournament(input: CreateTournamentInput) {
  return adminFetch<TournamentDetail>("/admin/tournaments", { method: "POST", body: input });
}

/** Only the start date is edited after creating, as the frames draw it. */
export function updateStartDate(id: string, startDate: string) {
  return adminFetch<TournamentDetail>(base(id), { method: "PATCH", body: { startDate } });
}

export function transitionTournament(id: string, action: "open" | "close-registration" | "reopen-registration" | "cancel") {
  return adminFetch<TournamentDetail>(`${base(id)}/${action}`, { method: "POST" });
}

export function listTournamentEntries(
  id: string,
  q: { areaId?: string; status?: EntryStatus | ""; cursor?: string } = {},
) {
  return adminFetch<{ items: TournamentEntry[]; nextCursor: string | null }>(
    `${base(id)}/entries${query({ areaId: q.areaId, status: q.status, cursor: q.cursor })}`,
  );
}

export function approveEntry(id: string, entryId: string) {
  return adminFetch<{ id: string; status: "approved" }>(`${base(id)}/entries/${encodeURIComponent(entryId)}/approve`, {
    method: "POST",
  });
}

export function rejectEntry(id: string, entryId: string, decisionNote?: string) {
  return adminFetch<{ id: string; status: "rejected"; decisionNote: string | null }>(
    `${base(id)}/entries/${encodeURIComponent(entryId)}/reject`,
    { method: "POST", body: decisionNote ? { decisionNote } : {} },
  );
}

// ---------- areas and stages after Create (TRN-2D3). Each call changes ONE row and answers the whole tournament. ----------

/** POST /areas takes a list of names (one name is a list of one). 409 duplicate, 400 over the limit, 409 locked. */
export function addAreas(id: string, names: string[]) {
  return adminFetch<TournamentDetail>(`${base(id)}/areas`, { method: "POST", body: { names } });
}

export function updateArea(id: string, areaId: string, patch: { name?: string; position?: number }) {
  return adminFetch<TournamentDetail>(`${base(id)}/areas/${encodeURIComponent(areaId)}`, { method: "PATCH", body: patch });
}

/** 409 when the area has entries. */
export function deleteArea(id: string, areaId: string) {
  return adminFetch<TournamentDetail>(`${base(id)}/areas/${encodeURIComponent(areaId)}`, { method: "DELETE" });
}

export function addStage(id: string, stage: StageInput & { position?: number }) {
  return adminFetch<TournamentDetail>(`${base(id)}/stages`, { method: "POST", body: stage });
}

export function updateStage(id: string, stageId: string, patch: StagePatch) {
  return adminFetch<TournamentDetail>(`${base(id)}/stages/${encodeURIComponent(stageId)}`, { method: "PATCH", body: patch });
}

export function deleteStage(id: string, stageId: string) {
  return adminFetch<TournamentDetail>(`${base(id)}/stages/${encodeURIComponent(stageId)}`, { method: "DELETE" });
}

// ---------- players and age proofs (TRN-3C; API TRN-3A, services/api src/modules/admin-tournaments) ----------
//
// WHAT STAFF SEE OF A PERSON. A players list returns a public name, a username and a clearance, plus counts. The age-proof
// detail also returns `accountName`: the account's name AS THE ACCOUNT HOLDER TYPED IT (not the public name), returned by
// the detail route ONLY and shown to the reviewer only, to compare with the document (TRN-3D1; it is in no list and on
// no other route). TRN-3D3: `getAgeProof` now returns it, and the Review page draws it in the "Name on the account" row
// and nowhere else. It is a person's real name: do not log it, put it in a URL, a title, an error message or browser
// storage. The list parser still copies only named fields, so it can never reach the queue.
// The one place a date of birth is shown is the Review page, beside the document.

export type AgeProofStatus = "submitted" | "approved" | "rejected";

/** The five reasons a proof can be rejected for (tournament-player.constants.ts), and the staff-facing label for each. */
export const AGE_PROOF_REJECT_REASONS = ["unreadable", "name_mismatch", "dob_mismatch", "not_a_document", "other"] as const;
export type AgeProofRejectReason = (typeof AGE_PROOF_REJECT_REASONS)[number];
export const AGE_PROOF_REJECT_LABELS: Record<AgeProofRejectReason, string> = {
  unreadable: "Document is unreadable",
  name_mismatch: "Name does not match",
  dob_mismatch: "Date of birth does not match",
  not_a_document: "Not a document that shows a date of birth",
  other: "Other",
};
/** The most characters the staff note takes (AGE_PROOF_NOTE_MAX_LENGTH). */
export const AGE_PROOF_NOTE_MAX = 200;

export interface AgeProofListItem {
  playerId: string;
  publicName: string | null;
  username: string | null;
  tournamentId: string;
  tournamentName: string;
  teamName: string;
  status: AgeProofStatus;
  submittedAt: string | null;
  removed: boolean;
}

export interface AgeProofDetail {
  playerId: string;
  publicName: string | null;
  username: string | null;
  /** The account's name as its holder typed it (TRN-3D1), for the reviewer only. Null when the API sent none. */
  accountName: string | null;
  /** YYYY-MM-DD, or null when the account has none on record. */
  dateOfBirth: string | null;
  tournament: { id: string; name: string; startDate: string | null; maxAgeYears: number };
  teamName: string;
  submittedAt: string | null;
  /** The type the server recorded and will serve the file as; null when there is no file. */
  fileType: string | null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

function parseListItem(raw: unknown): AgeProofListItem | null {
  if (!isObject(raw) || typeof raw.playerId !== "string") return null;
  return {
    playerId: raw.playerId,
    publicName: strOrNull(raw.publicName),
    username: strOrNull(raw.username),
    tournamentId: str(raw.tournamentId),
    tournamentName: str(raw.tournamentName),
    teamName: str(raw.teamName),
    status: raw.status === "approved" || raw.status === "rejected" ? raw.status : "submitted",
    submittedAt: strOrNull(raw.submittedAt),
    removed: raw.removed === true,
  };
}

const proofBase = "/admin/tournaments/age-proofs";

/** The queue, oldest first. Only proofs waiting for a decision are asked for. */
export async function listAgeProofs(q: { tournamentId?: string; cursor?: string } = {}) {
  const raw = await adminFetch<unknown>(
    `${proofBase}${query({ status: "submitted", tournamentId: q.tournamentId, cursor: q.cursor })}`,
  );
  const body = isObject(raw) ? raw : {};
  const items = Array.isArray(body.items) ? body.items.map(parseListItem).filter((i): i is AgeProofListItem => i !== null) : [];
  return { items, nextCursor: typeof body.nextCursor === "string" ? body.nextCursor : null };
}

export async function getAgeProof(playerId: string): Promise<AgeProofDetail> {
  const raw = await adminFetch<unknown>(`${proofBase}/${encodeURIComponent(playerId)}`);
  const r = isObject(raw) ? raw : {};
  const t = isObject(r.tournament) ? r.tournament : {};
  // Only these fields are copied (a response with extra person fields leaks none of them to the page).
  return {
    playerId: str(r.playerId) || playerId,
    publicName: strOrNull(r.publicName),
    username: strOrNull(r.username),
    accountName: strOrNull(r.accountName),
    dateOfBirth: strOrNull(r.dateOfBirth),
    tournament: {
      id: str(t.id),
      name: str(t.name),
      startDate: strOrNull(t.startDate),
      maxAgeYears: typeof t.maxAgeYears === "number" ? t.maxAgeYears : 0,
    },
    teamName: str(r.teamName),
    submittedAt: strOrNull(r.submittedAt),
    fileType: strOrNull(r.fileType),
  };
}

/** The route the document is read from. Never a stored URL: the file is streamed through the API with the bearer header. */
export const ageProofFilePath = (playerId: string) => `${proofBase}/${encodeURIComponent(playerId)}/file`;

export function approveAgeProof(playerId: string) {
  return adminFetch<{ ageProofStatus: "approved" }>(`${proofBase}/${encodeURIComponent(playerId)}/approve`, { method: "POST" });
}

export function rejectAgeProof(playerId: string, reason: AgeProofRejectReason, note?: string) {
  return adminFetch<{ ageProofStatus: "rejected" }>(`${proofBase}/${encodeURIComponent(playerId)}/reject`, {
    method: "POST",
    body: note ? { reason, note } : { reason },
  });
}

// ---------- suspected illegal imagery on an age proof (TRN-3D1 route, TRN-3D3 screen) ----------

/** The record `kind` of a tournament age proof (services/api SuspectedIllegalMediaService TOURNAMENT_AGE_PROOF_KIND). */
export const TOURNAMENT_AGE_PROOF_KIND = "tournament_age_proof";
/** The reason is 1 to 500 characters (AGE_PROOF_SUSPECTED_REASON_MAX_LENGTH). The media-review dialog asks for 10 to 500. */
export const AGE_PROOF_SET_ASIDE_REASON_MIN = 1;
export const AGE_PROOF_SET_ASIDE_REASON_MAX = 500;
/** 409 when the proof is no longer waiting (decided, or the file was replaced) and 404 when the registration is gone. */
export const AGE_PROOF_ALREADY_DECIDED_CODE = "age_proof_already_decided";
export const AGE_PROOF_NOT_FOUND_CODE = "age_proof_not_found";

/**
 * POST /admin/tournaments/age-proofs/:playerId/suspected-illegal { reason } -> 201 the record. The file is held (never
 * deleted), the proof becomes `rejected` with the generic reason, and the player and guardian see only a normal rejection.
 * The reason is staff-only: it goes to the API and is not kept anywhere on this page after the answer.
 */
export function setAsideAgeProof(playerId: string, reason: string): Promise<SuspectedIllegalRecord> {
  return adminFetch<SuspectedIllegalRecord>(`${proofBase}/${encodeURIComponent(playerId)}/suspected-illegal`, {
    method: "POST",
    body: { reason },
  });
}

/** The clearance values the API computes (first match wins) and the words for each, as the player lists draw them. */
export const CLEARANCE_ORDER = [
  "cleared",
  "awaiting_age_proof",
  "awaiting_guardian",
  "awaiting_player_consent",
  "consent_withdrawn",
  "not_eligible",
  "removed",
] as const;
export type Clearance = (typeof CLEARANCE_ORDER)[number];
export const CLEARANCE_LABELS: Record<Clearance, string> = {
  cleared: "Cleared",
  awaiting_age_proof: "Awaiting age proof",
  awaiting_guardian: "Awaiting guardian",
  awaiting_player_consent: "Awaiting player",
  consent_withdrawn: "Consent withdrawn",
  not_eligible: "Can’t play in this tournament",
  removed: "Removed",
};

export interface EntryPlayer {
  playerId: string;
  publicName: string | null;
  username: string | null;
  clearance: Clearance;
}

export interface EntryPlayers {
  players: EntryPlayer[];
  counts: { total: number; cleared: number; byClearance: Record<Clearance, number> };
}

const isClearance = (v: unknown): v is Clearance => typeof v === "string" && (CLEARANCE_ORDER as readonly string[]).includes(v);

/** GET /admin/tournaments/:id/entries/:entryId/players. Usernames and statuses only; no date, no contact, no reason. */
export async function listEntryPlayers(tournamentId: string, entryId: string): Promise<EntryPlayers> {
  const raw = await adminFetch<unknown>(`${base(tournamentId)}/entries/${encodeURIComponent(entryId)}/players`);
  const body = isObject(raw) ? raw : {};
  const players = (Array.isArray(body.players) ? body.players : [])
    .filter(isObject)
    // A clearance this client does not know (a newer server) is left out rather than drawn as something else.
    .filter((p) => typeof p.playerId === "string" && isClearance(p.clearance))
    .map((p) => ({
      playerId: p.playerId as string,
      publicName: strOrNull(p.publicName),
      username: strOrNull(p.username),
      clearance: p.clearance as Clearance,
    }));
  const counts = isObject(body.counts) ? body.counts : {};
  const by = isObject(counts.byClearance) ? counts.byClearance : {};
  const byClearance = Object.fromEntries(CLEARANCE_ORDER.map((c) => [c, typeof by[c] === "number" ? by[c] : 0])) as Record<Clearance, number>;
  return {
    players,
    counts: {
      total: typeof counts.total === "number" ? counts.total : players.length,
      cleared: typeof counts.cleared === "number" ? counts.cleared : byClearance.cleared,
      byClearance,
    },
  };
}

/** POST /admin/tournaments/:id/player-names. Superadmin only (the API answers 403 to anyone else). */
export function setPlayerNames(id: string, enabled: boolean) {
  return adminFetch<{ showPlayerNames: boolean }>(`${base(id)}/player-names`, { method: "POST", body: { enabled } });
}
