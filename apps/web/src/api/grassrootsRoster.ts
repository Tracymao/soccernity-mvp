// CH-H35 grassroots rosters -- services/api/src/modules/grassroots/roster.controller.ts. Same conventions as
// api/grassroots.ts: refusals surface the server's own message as a GrassrootsApiError.
import { GrassrootsApiError, type GrassrootsLeagueType } from "./grassroots";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export const ROSTER_POSITIONS = ["goalkeeper", "defender", "midfielder", "forward"] as const;
export type RosterPosition = (typeof ROSTER_POSITIONS)[number];

export interface RosterPerson {
  userId: string;
  publicName: string;
  username: string | null;
  avatarUrl: string | null;
}

export type RosterPlayer = RosterPerson & { position: RosterPosition | null };

export interface RosterPage {
  items: RosterPlayer[];
  count: number;
  nextCursor: string | null;
}

export type PendingPerson = RosterPerson & {
  membershipId: string;
  status: "invited" | "requested" | "awaiting_confirmation";
};

export type MembershipStatus = "invited" | "requested" | "awaiting_guardian" | "active";

export interface MyMembership {
  membership: { id: string; status: MembershipStatus; position: RosterPosition | null } | null;
  needsGuardian: boolean;
}

export interface MyTeamEntry {
  membershipId: string;
  status: MembershipStatus;
  position: RosterPosition | null;
  team: MyTeam;
}

export interface MyTeam {
  id: string;
  name: string;
  city: string;
  leagueType: GrassrootsLeagueType;
}

export interface MyTeams {
  running: MyTeam[];
  playing: MyTeamEntry[];
  invitations: MyTeamEntry[];
  requests: MyTeamEntry[];
}

export interface GuardianRosterView {
  childName: string;
  teamName: string;
  teamCity: string;
  organiserName: string;
}

async function call<T>(
  path: string,
  accessToken: string | null,
  method = "GET",
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(extraHeaders ?? {}),
      },
    });
  } catch {
    throw new GrassrootsApiError("Couldn't reach the Soccernity server.");
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = typeof error?.message === "string" ? error.message : "Something went wrong. Please try again.";
    const code = typeof error?.code === "string" ? error.code : undefined;
    throw new GrassrootsApiError(message, { status: response.status, ...(code ? { code } : {}) });
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const team = (teamId: string) => `/teams/${encodeURIComponent(teamId)}`;
const person = (teamId: string, userId: string) => `${team(teamId)}/members/${encodeURIComponent(userId)}`;
const invitation = (teamId: string, id: string) => `${team(teamId)}/invitations/${encodeURIComponent(id)}`;

export const getRoster = (token: string, teamId: string, cursor?: string) =>
  call<RosterPage>(`${team(teamId)}/members${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, token);
export const getMyMembership = (token: string, teamId: string) =>
  call<MyMembership>(`${team(teamId)}/members/me`, token);
export const getPending = (token: string, teamId: string) =>
  call<{ items: PendingPerson[] }>(`${team(teamId)}/members/pending`, token);
export const requestToJoin = (token: string, teamId: string) =>
  call<unknown>(`${team(teamId)}/join-requests`, token, "POST");
export const resendGuardianEmail = (token: string, teamId: string) =>
  call<unknown>(`${team(teamId)}/join-requests/guardian-link`, token, "POST");
export const invitePlayer = (token: string, teamId: string, username: string) =>
  call<unknown>(`${team(teamId)}/invitations`, token, "POST", { username });
export const acceptInvitation = (token: string, teamId: string, id: string) =>
  call<unknown>(`${invitation(teamId, id)}/accept`, token, "POST");
export const declineInvitation = (token: string, teamId: string, id: string) =>
  call<void>(`${invitation(teamId, id)}/decline`, token, "POST");
export const approveRequest = (token: string, teamId: string, userId: string) =>
  call<unknown>(`${person(teamId, userId)}/approve`, token, "POST");
export const declineRequest = (token: string, teamId: string, userId: string) =>
  call<void>(`${person(teamId, userId)}/decline`, token, "POST");
export const removeMember = (token: string, teamId: string, userId: string) =>
  call<void>(person(teamId, userId), token, "DELETE");
export const setMyPosition = (token: string, teamId: string, position: RosterPosition | null) =>
  call<unknown>(`${team(teamId)}/members/me`, token, "PATCH", { position });
export const getMyTeams = (token: string) => call<MyTeams>("/users/me/teams", token);

// The guardian's link: no account, no Authorization header. The token is read from the link's fragment (or ?token= for links
// already sent) and sent in the X-Consent-Token header, so it is never in a request URL.
export const getGuardianRosterRequest = (token: string) =>
  call<GuardianRosterView>("/public/grassroots/membership-approval", null, "GET", undefined, { "X-Consent-Token": token });
export const decideGuardianRosterRequest = (token: string, decision: "approve" | "cancel") =>
  call<{ status: "approved" | "declined" }>("/public/grassroots/membership-approval", null, "POST", {
    token,
    decision,
  });
