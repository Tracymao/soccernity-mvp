// CH-H35 grassroots rosters: allow-lists and limits (string columns, the repo convention; no Postgres enum).
export const ROSTER_STATUSES = ['invited', 'requested', 'awaiting_guardian', 'active'] as const;
export type RosterStatus = (typeof ROSTER_STATUSES)[number];

export const ROSTER_POSITIONS = ['goalkeeper', 'defender', 'midfielder', 'forward'] as const;
export type RosterPosition = (typeof ROSTER_POSITIONS)[number];

export const MAX_ACTIVE_MEMBERS_PER_TEAM = 50;
export const MAX_TEAMS_PER_USER = 10;
export const MAX_PENDING_INVITATIONS_PER_TEAM = 20;
export const MAX_PENDING_REQUESTS_PER_USER = 20;
export const INVITES_PER_ORGANISER_PER_HOUR = 20;

export const GUARDIAN_ROSTER_TOKEN_MS = 72 * 60 * 60 * 1000;
export const GUARDIAN_ROSTER_RATE_LIMIT = { limit: 20, windowMs: 60_000 };

export const ROSTER_PAGE_SIZE = 50;

// One answer for every account an organiser may not invite (unknown, inactive, under 18, blocked, themselves), so
// the route never says which, and so never discloses an age.
export const CANNOT_INVITE_MESSAGE = 'You can’t invite this account.';
export const CANNOT_JOIN_MESSAGE = 'You can’t join this team right now.';
// [COPY PENDING LEGAL REVIEW]
export const NO_GUARDIAN_ROSTER_MESSAGE =
  'We cannot ask your guardian about this at the moment, so you can’t join a team yet.';
export const CANNOT_APPROVE_MESSAGE = 'This request can’t be approved right now.';
export const DEAD_GUARDIAN_LINK_MESSAGE = 'This link has expired or has already been used.';
export const TEAM_FULL_MESSAGE = 'This team already has 50 players, which is the most a team can have.';
export const USER_TEAMS_FULL_MESSAGE = 'This account is already on 10 teams, which is the most anyone can join.';
export const INVITATIONS_FULL_MESSAGE = 'This team has 20 invitations waiting. Wait for some to be answered first.';
export const REQUESTS_FULL_MESSAGE = 'You have 20 requests waiting. Wait for some to be answered or withdraw one.';
export const INVITE_RATE_MESSAGE = 'You have sent a lot of invitations. Please try again in an hour.';
export const ALREADY_ON_ROSTER_MESSAGE =
  'There is already a place, invitation or request for this account on this team.';
export const NOT_FOUND_ROW_MESSAGE = 'Not found';
