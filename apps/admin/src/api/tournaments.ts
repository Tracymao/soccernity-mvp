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
