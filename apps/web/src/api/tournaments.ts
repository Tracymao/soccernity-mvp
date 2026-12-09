// Tournaments client (TRN-2C) -- services/api `public/tournaments*`, `teams/:teamId/tournament-entries` and
// `users/me/tournament-entries` (TRN-2A, services/api/src/modules/tournaments/README.md).
//
// Two kinds of call:
//   - PUBLIC reads (the list, one tournament, one area's approved teams). No token is sent; a signed-out visitor
//     may call them. They return a team's name and city and nothing about any person.
//   - ORGANISER calls (enter a team, withdraw, my entries). Bearer token; the server only lets a team's own
//     adult organiser through.
//
// Nothing here names a place, a count or a format. The word for an area ("Area", "County", "Local government")
// is `areaLabel`, one string the admin set on each tournament. The API stores no plural, so no copy built from
// it may need one.
//
// Refusals are shown as the server words them: the entry route answers every "you may not enter" case with one
// plain 403 on purpose, and this client never rewrites it.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

// `running` and `finished` are written by later phases; nothing in phase 2 sets them, but the read side handles
// them. A draft or a cancelled tournament is never public, so it only appears here through "My entries".
export type TournamentStatus = "draft" | "open" | "running" | "finished" | "cancelled";
export type TournamentStageStatus = "pending" | "running" | "finished";
export type TournamentEntryStatus = "submitted" | "approved" | "rejected" | "withdrawn";

/** GET /public/tournaments items. No counts, no stage scope or format: the public read does not carry them. */
export interface PublicTournament {
  id: string;
  name: string;
  country: string;
  regionName: string | null;
  areaLabel: string;
  maxAgeYears: number;
  status: TournamentStatus;
  /** A calendar day, YYYY-MM-DD, in the tournament's own timezone. */
  startDate: string | null;
  registrationOpen: boolean;
  /** `id` is optional on purpose: GET /public/tournaments/:id carries it (TRN-4E); the list read does not. */
  stages: { id?: string; name: string; status: TournamentStageStatus }[];
}

export interface PublicTournamentArea {
  id: string;
  name: string;
  approvedTeamCount: number;
}

/** GET /public/tournaments/:id. */
export interface PublicTournamentDetail extends PublicTournament {
  areas: PublicTournamentArea[];
  /** TRN-4L1: the day it was really started (YYYY-MM-DD, the tournament's own timezone). Null or absent when not known. */
  startedOn?: string | null;
}

/**
 * GET /public/tournaments/:id/areas/:areaId/teams. A team is its name and city: nothing about any person.
 * `nextCursor` is null on the last page (TRN-2D1, Decision Log #744).
 */
export interface PublicAreaTeams {
  areaName: string;
  /**
   * `teamId` lets the page ask for the squad and `playersShown` says whether the tournament shows player names at all
   * (TRN-3A; neither is a fact about a person). Both are optional here: a response without them draws no squad control.
   */
  teams: { teamId?: string; name: string; city: string; playersShown?: boolean }[];
  nextCursor: string | null;
}

/** GET /public/tournaments, one page. `nextCursor` is null on the last page. */
export interface PublicTournamentPage {
  items: PublicTournament[];
  nextCursor: string | null;
}

/**
 * `limit` and `cursor` for the two public lists (TRN-2D1). With neither, the server answers a page as long as its own
 * cap. A cursor is only a position the server handed out; it is passed back untouched.
 */
export interface PageRequest {
  limit?: number;
  cursor?: string | null;
}

function pageQuery({ limit, cursor }: PageRequest = {}): string {
  const search = new URLSearchParams();
  if (limit) search.set("limit", String(limit));
  if (cursor) search.set("cursor", cursor);
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** GET /users/me/tournament-entries items. The organiser's own entries; no person field. */
export interface MyTournamentEntry {
  id: string;
  status: TournamentEntryStatus;
  decisionNote: string | null;
  createdAt: string;
  teamId: string;
  teamName: string;
  city: string;
  areaId: string;
  areaName: string;
  areaLabel: string;
  tournamentId: string;
  tournamentName: string;
  tournamentStatus: TournamentStatus;
}

export interface SubmittedEntry {
  id: string;
  tournamentId: string;
  teamId: string;
  areaId: string;
  status: "submitted";
}

export class TournamentsApiError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(message: string, options?: { status?: number; code?: string }) {
    super(message);
    this.name = "TournamentsApiError";
    this.status = options?.status;
    this.code = options?.code;
  }
}

async function send(path: string, accessToken: string | null, init?: { method?: string; body?: string }) {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: init?.method,
      body: init?.body,
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch {
    throw new TournamentsApiError("Couldn't reach the Soccernity server.");
  }
}

// The server's own words (a string, or the first of a list of validation messages), its status and its code.
async function failure(response: Response, fallback: string): Promise<TournamentsApiError> {
  const body = await response.json().catch(() => null);
  let message = fallback;
  if (body && typeof body.message === "string") message = body.message;
  else if (body && Array.isArray(body.message) && typeof body.message[0] === "string") message = body.message[0];
  const code = body && typeof body.code === "string" ? body.code : undefined;
  return new TournamentsApiError(message, { status: response.status, ...(code ? { code } : {}) });
}

const part = (value: string) => encodeURIComponent(value);

// ---------- public reads ----------

export async function listPublicTournaments(page: PageRequest = {}): Promise<PublicTournamentPage> {
  const response = await send(`/public/tournaments${pageQuery(page)}`, null);
  if (!response.ok) throw await failure(response, `Couldn't load tournaments (${response.status}).`);
  const body = (await response.json()) as { items: PublicTournament[]; nextCursor?: string | null };
  return { items: body.items, nextCursor: body.nextCursor ?? null };
}

export async function getPublicTournament(id: string): Promise<PublicTournamentDetail> {
  const response = await send(`/public/tournaments/${part(id)}`, null);
  if (!response.ok) throw await failure(response, `Couldn't load that tournament (${response.status}).`);
  return (await response.json()) as PublicTournamentDetail;
}

export async function getPublicAreaTeams(id: string, areaId: string, page: PageRequest = {}): Promise<PublicAreaTeams> {
  const response = await send(`/public/tournaments/${part(id)}/areas/${part(areaId)}/teams${pageQuery(page)}`, null);
  if (!response.ok) throw await failure(response, `Couldn't load that list (${response.status}).`);
  const body = (await response.json()) as PublicAreaTeams;
  // Copy the four named fields only: any other field on a team (a person, an id) is dropped here, never rendered.
  return {
    areaName: body.areaName,
    teams: body.teams.map((team) => ({
      name: team.name,
      city: team.city,
      ...(typeof team.teamId === "string" ? { teamId: team.teamId } : {}),
      ...(typeof team.playersShown === "boolean" ? { playersShown: team.playersShown } : {}),
    })),
    nextCursor: body.nextCursor ?? null,
  };
}

// ---------- organiser ----------

/** POST /teams/:teamId/tournament-entries. 403: one plain refusal for every "not allowed" case. 409: already entered. */
export async function submitTournamentEntry(
  accessToken: string,
  teamId: string,
  tournamentId: string,
  areaId: string,
): Promise<SubmittedEntry> {
  const response = await send(`/teams/${part(teamId)}/tournament-entries`, accessToken, {
    method: "POST",
    body: JSON.stringify({ tournamentId, areaId }),
  });
  if (!response.ok) throw await failure(response, `Couldn't send that entry (${response.status}).`);
  return (await response.json()) as SubmittedEntry;
}

/** DELETE /teams/:teamId/tournament-entries/:entryId (204). */
export async function withdrawTournamentEntry(accessToken: string, teamId: string, entryId: string): Promise<void> {
  const response = await send(`/teams/${part(teamId)}/tournament-entries/${part(entryId)}`, accessToken, {
    method: "DELETE",
  });
  if (!response.ok) throw await failure(response, `Couldn't withdraw that entry (${response.status}).`);
}

export async function getMyTournamentEntries(accessToken: string): Promise<MyTournamentEntry[]> {
  const response = await send("/users/me/tournament-entries", accessToken);
  if (!response.ok) throw await failure(response, `Couldn't load your entries (${response.status}).`);
  return ((await response.json()) as { items: MyTournamentEntry[] }).items;
}
