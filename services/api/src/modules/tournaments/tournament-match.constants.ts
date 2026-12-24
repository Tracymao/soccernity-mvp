// TRN-4A tournament matches: allow-lists, bounds and wording. String columns, no Postgres enum (the repo convention).
//
// NOTHING HERE NAMES A COUNTRY, A PLACE, AN AGE BAND, A NUMBER OF TEAMS OR GROUPS, A MATCH LENGTH OR A POINTS SYSTEM.
// Those are the tournament's or the stage's own data. The numbers below are bounds on what a person may type (typo
// guards, so a slipped finger cannot store a score of 3000), not facts about any tournament.
export const TOURNAMENT_MATCH_STATUSES = ['scheduled', 'postponed', 'cancelled', 'result_entered', 'confirmed', 'disputed'] as const;
export type TournamentMatchStatus = (typeof TOURNAMENT_MATCH_STATUSES)[number];

export const TOURNAMENT_MATCH_RESULT_TYPES = ['played', 'walkover'] as const;
export type TournamentMatchResultType = (typeof TOURNAMENT_MATCH_RESULT_TYPES)[number];

/** A status in which a result exists (the sheet is closed, the sides are fixed). */
export const RESULT_STATUSES: readonly TournamentMatchStatus[] = ['result_entered', 'confirmed', 'disputed'];
/** A status in which the match has no result yet and may still change its time, venue and sides. */
export const OPEN_STATUSES: readonly TournamentMatchStatus[] = ['scheduled', 'postponed'];

/** What the public sees. `disputed` is never a public word: a disputed match reads as the finished match it was. */
export const PUBLIC_MATCH_STATUSES = ['scheduled', 'postponed', 'cancelled', 'finished'] as const;
export type PublicMatchStatus = (typeof PUBLIC_MATCH_STATUSES)[number];

// The tournament states in which matches may be created and changed. A draft has no approved entries yet; a finished or
// cancelled tournament is over. (There is no route yet that sets `running`: TRN-4B adds it with fixture generation.)
export const MATCH_WRITE_TOURNAMENT_STATUSES = ['open', 'running'] as const;

// Typo guards (DEFAULT, founder-veto-able).
export const MAX_MATCH_SCORE = 99; // a goal count or a penalty count
export const MAX_GOAL_MINUTE = 200;
export const MIN_SHIRT_NUMBER = 1;
export const MAX_SHIRT_NUMBER = 99;
export const MAX_MATCH_ROUND = 99;
export const MAX_MATCH_NUMBER = 99_999;
export const MATCH_SLOT_MAX_LENGTH = 80;
export const MATCH_VENUE_MAX_LENGTH = 120;
export const MATCH_ROUND_LABEL_MAX_LENGTH = 60;
export const MATCH_GROUP_LABEL_MAX_LENGTH = 40;
export const MATCH_NOTE_MAX_LENGTH = 300; // dispute note and resolution note
export const MAX_GOALS_PER_MATCH = 2 * MAX_MATCH_SCORE;

// Bounds on the three optional tournament settings (what a superadmin may type).
export const TEAM_SHEET_MAX_BOUNDS = { min: 1, max: 99 };
export const TEAM_SHEET_CLOSES_MINUTES_BOUNDS = { min: 0, max: 7 * 24 * 60 };
export const DISPUTE_WINDOW_HOURS_BOUNDS = { min: 1, max: 30 * 24 };

export const ADMIN_MATCHES_PAGE_SIZE = 50;
export const PUBLIC_MATCHES_MAX = 100;
export const MANAGER_MATCHES_MAX = 300;

// ---- Wording. Plain; nothing about anyone's age or consent. ----
export const MATCH_NOT_FOUND_MESSAGE = 'Match not found';
export const MATCH_TOURNAMENT_CLOSED_MESSAGE = 'This tournament isn’t taking match changes right now.';
export const TEAM_SHEET_HAS_RESULT_MESSAGE = 'This match already has a result, so its team sheet can’t be changed.';
export const TEAM_SHEET_CLOSED_MESSAGE = 'The team sheet for this match has closed.';
export const TEAM_SHEET_PLAYER_MESSAGE = 'One of those players can’t be named for this match.';
export const TEAM_SHEET_TOO_MANY_MESSAGE = (max: number) => `A team sheet can name at most ${max} players.`;
export const TEAM_SHEET_NOT_AVAILABLE_MESSAGE = 'A team sheet can’t be set for this match.';
export const DISPUTE_NOT_AVAILABLE_MESSAGE = 'This result can’t be disputed.';
export const DISPUTE_WINDOW_PASSED_MESSAGE = 'The time to dispute this result has passed.';
export const DISPUTE_ALREADY_MESSAGE = 'This result has already been disputed once.';
export const PLAYER_WITHDRAWN_LABEL = 'Player withdrawn';
