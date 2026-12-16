// Admin Clubs client (R134) -- services/api `/admin/clubs*` (R131, modules/admin-clubs). Editor, admin and superadmin add
// and edit; a moderator and a tournament coordinator only read (the server enforces it on every route; the screen hides
// the controls a role cannot use). Official names only, no logos, no delete. A club can be DISABLED and enabled again
// (CH-H57, PATCH /admin/clubs/:id/disable and /enable): `disabledAt` is null for an enabled club.
//
// A 409 is the duplicate rule (same name, country AND league) and carries the server's own sentence; it becomes a
// ClubNameTakenError. Every other failure becomes the one generic error, so the screen never shows a raw server message.
import { AdminApiError, adminFetch } from "./adminClient";

export interface AdminClub {
  id: string;
  name: string;
  league: string | null;
  country: string | null;
  memberCount: number;
  /** null = enabled; a time = disabled since then (CH-H57). */
  disabledAt: string | null;
}

export type ClubStatusFilter = "all" | "active" | "disabled";

export interface ClubPage {
  items: AdminClub[];
  nextCursor: string | null;
}

export interface ClubFilters {
  countries: string[];
  leagues: { name: string; country: string }[];
}

export interface ListClubsParams {
  q?: string;
  country?: string;
  league?: string;
  /** Absent means all clubs. */
  status?: ClubStatusFilter;
  cursor?: string;
  limit?: number;
}

export interface ClubInput {
  name: string;
  league: string;
  country: string;
}

export const CLUBS_PAGE_SIZE = 20;
export const GENERIC_CLUB_ERROR = "Something went wrong. Please try again.";

/** The server's 409 sentence: "A club with that name already exists in <league>, <country>." */
export class ClubNameTakenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClubNameTakenError";
  }
}

/** A failure that is not a 409. The message is always the generic one. */
export class ClubRequestError extends Error {
  constructor() {
    super(GENERIC_CLUB_ERROR);
    this.name = "ClubRequestError";
  }
}

async function mapErrors<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (err) {
    if (err instanceof AdminApiError && err.status === 409) throw new ClubNameTakenError(err.message);
    throw new ClubRequestError();
  }
}

export function listClubs(params: ListClubsParams = {}): Promise<ClubPage> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const qs = query.toString();
  return mapErrors(() => adminFetch<ClubPage>(`/admin/clubs${qs ? `?${qs}` : ""}`));
}

export const getClubFilters = (): Promise<ClubFilters> => mapErrors(() => adminFetch<ClubFilters>("/admin/clubs/filters"));

export const createClub = (body: ClubInput): Promise<AdminClub> =>
  mapErrors(() => adminFetch<AdminClub>("/admin/clubs", { method: "POST", body }));

export const updateClub = (id: string, body: Partial<ClubInput>): Promise<AdminClub> =>
  mapErrors(() => adminFetch<AdminClub>(`/admin/clubs/${encodeURIComponent(id)}`, { method: "PATCH", body }));

// CH-H57. Idempotent on the server; each returns the club as it now is. Any failure is the one generic error.
export const disableClub = (id: string): Promise<AdminClub> =>
  mapErrors(() => adminFetch<AdminClub>(`/admin/clubs/${encodeURIComponent(id)}/disable`, { method: "PATCH" }));

export const enableClub = (id: string): Promise<AdminClub> =>
  mapErrors(() => adminFetch<AdminClub>(`/admin/clubs/${encodeURIComponent(id)}/enable`, { method: "PATCH" }));
