// TRN-2A grassroots tournaments: allow-lists, limits and organiser-facing wording (string columns, the repo
// convention; no Postgres enum).
//
// NOTHING IN THIS FILE NAMES A PLACE, A TEAM COUNT OR A MATCH FORMAT AS A RULE. Which country, which areas, how old a
// player may be and which stages there are is data an admin sets on each tournament. The only numbers here are
// bounds on what an admin may type (so a form cannot post a million areas), not facts about any tournament.
export const TOURNAMENT_STATUSES = ['draft', 'open', 'running', 'finished', 'cancelled'] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];
// 'running' is set by POST admin/tournaments/:id/start (TRN-4A follow-up). 'finished' is set by POST admin/tournaments/:id/finish
// (TRN-4F1) and by nothing else: tournament-finished-only-one-writer.spec.ts fails if any other code path writes it.

export const TOURNAMENT_STAGE_SCOPES = ['per_area', 'overall'] as const;
export type TournamentStageScope = (typeof TOURNAMENT_STAGE_SCOPES)[number];

export const TOURNAMENT_STAGE_FORMATS = ['knockout', 'groups_knockout', 'round_robin'] as const;
export type TournamentStageFormat = (typeof TOURNAMENT_STAGE_FORMATS)[number];

export const TOURNAMENT_STAGE_STATUSES = ['pending', 'running', 'finished'] as const;
export type TournamentStageStatus = (typeof TOURNAMENT_STAGE_STATUSES)[number];

export const TOURNAMENT_ENTRY_STATUSES = ['submitted', 'approved', 'rejected', 'withdrawn'] as const;
export type TournamentEntryStatus = (typeof TOURNAMENT_ENTRY_STATUSES)[number];

// What the public may see. A draft is not announced and a cancelled tournament is not listed.
export const PUBLIC_TOURNAMENT_STATUSES = ['open', 'running', 'finished'] as const;

// What an admin may still add, delete, rename or reorder while the tournament is in one of these.
export const AREA_ADD_DELETE_STATUSES: readonly TournamentStatus[] = ['draft', 'open'];
export const BEFORE_RUNNING_STATUSES: readonly TournamentStatus[] = ['draft', 'open'];
// Entries can be decided by an admin in these (never after running).
export const ENTRY_DECISION_STATUSES: readonly TournamentStatus[] = ['draft', 'open'];

// The label an admin form shows for a qualifying area when none is given. The admin replaces it with their own word.
export const DEFAULT_AREA_LABEL = 'Area';

// Bounds on what an admin types.
export const MIN_MAX_AGE_YEARS = 5;
export const MAX_MAX_AGE_YEARS = 30;
export const MAX_AREAS_PER_TOURNAMENT = 200;
export const MAX_STAGES_PER_TOURNAMENT = 20;
export const TOURNAMENT_NAME_MAX_LENGTH = 120;
export const TOURNAMENT_REGION_MAX_LENGTH = 80;
export const TOURNAMENT_AREA_LABEL_MAX_LENGTH = 40;
export const TOURNAMENT_AREA_NAME_MAX_LENGTH = 80;
export const TOURNAMENT_STAGE_NAME_MAX_LENGTH = 80;
export const DECISION_NOTE_MAX_LENGTH = 300;
export const AREAS_PER_REQUEST_MAX = MAX_AREAS_PER_TOURNAMENT;

export const ADMIN_ENTRIES_PAGE_SIZE = 50;
export const ADMIN_TOURNAMENTS_PAGE_SIZE = 20;

// Organiser limits.
export const ENTRY_SUBMISSIONS_PER_USER_PER_HOUR = 20;
export const MY_ENTRIES_MAX = 200;

// Public reads: per client IP per minute, on top of the global limit (the same shape as the other public reads).
export const PUBLIC_TOURNAMENT_RATE_LIMIT = { limit: 60, windowMs: 60_000 };
export const PUBLIC_TOURNAMENTS_MAX = 100;
export const PUBLIC_AREA_TEAMS_MAX = 1000;

// ---- Organiser-facing wording. Plain, no place names, nothing about a person's age. ----
// One answer for every case where the caller may not enter: a team that is not theirs, an unknown team, an unknown
// tournament, one that is not open, one closed for registration, and an account that may not enter (an under-18
// account, or one that is not active). The route never says which.
export const CANNOT_ENTER_MESSAGE = 'You can’t enter this tournament with this team right now.';
export const NOT_AN_AREA_OF_TOURNAMENT_MESSAGE = 'That isn’t one of this tournament’s areas.';
export const ALREADY_ENTERED_MESSAGE = 'This team has already entered this tournament.';
export const ENTRY_CLOSED_FOR_GOOD_MESSAGE = 'This team can’t enter this tournament again.';
export const ENTRY_RATE_MESSAGE = 'You have sent a lot of entries. Please try again in an hour.';
export const CANNOT_WITHDRAW_STARTED_MESSAGE = 'This tournament has started, so the entry can’t be withdrawn here.';
// TRN-4A: a team named in a match (any status but cancelled) keeps its entry; the organisers sort a change out.
export const CANNOT_WITHDRAW_IN_FIXTURE_MESSAGE = 'This team is in a fixture, so the entry can’t be withdrawn here. Please contact the organisers.';
export const ENTRY_NOT_FOUND_MESSAGE = 'Not found';
export const TEAM_IN_TOURNAMENT_MESSAGE =
  'This team has an entry in a tournament that is open or running, so it can’t be deleted yet.';

// Admin wording (read by staff).
export const TOURNAMENT_NOT_FOUND_MESSAGE = 'Tournament not found';
