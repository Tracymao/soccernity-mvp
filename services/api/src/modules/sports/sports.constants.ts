// Section 5.5 pagination discipline — default 20 / max 50, same as every other cursor-paginated
// list endpoint in this codebase (feed/, clubs/, blog/, grassroots/, banter/, community-groups/).
export const SPORTS_DEFAULT_PAGE_SIZE = 20;
export const SPORTS_MAX_PAGE_SIZE = 50;

// Caching/refresh-strategy TTLs (seconds), each independently overridable via its own env var (see
// .env.example) so ops can retune once the real paid-tier request budget is known — see
// modules/sports/README.md's "Caching / refresh strategy" section for the full reasoning behind
// each number below. Every one of these is the TTL for the Redis refresh-lock key that gates a real
// Highlightly call for that resource (sports-refresh-lock.ts) — NOT a bare Redis cache-value TTL;
// Postgres (MatchData/Standing) is the actual durable store these numbers gate writes into.
export const DEFAULT_LIVE_CACHE_TTL_SECONDS = 60;
// Box score refreshes less often than live stats on purpose: Highlightly documents its own Match Box
// Score as refreshed every 5 minutes, and it is only read from the Match Centre's Statistics tab, so
// polling it every minute would spend the free-tier budget for no visible gain.
export const DEFAULT_BOX_SCORE_LIVE_CACHE_TTL_SECONDS = 5 * 60; // matches Highlightly's own documented ~once-a-minute live-data refresh cadence
export const DEFAULT_SCHEDULED_CACHE_TTL_SECONDS = 6 * 60 * 60; // 6h — a not-yet-started fixture's lineups/details rarely change this often
export const DEFAULT_FINISHED_CACHE_TTL_SECONDS = 24 * 60 * 60; // 24h — final match data is effectively immutable, but not treated as literally infinite (rare post-match corrections, e.g. a VAR review overturning a card after the fact)
export const DEFAULT_STANDINGS_CACHE_TTL_SECONDS = 30 * 60; // 30 min — matches Highlightly's own documented "standings refresh up to an hour after a match"
export const DEFAULT_H2H_CACHE_TTL_SECONDS = 6 * 60 * 60; // 6h — a head-to-head history only grows once per fixture between the two teams, never faster than that
export const DEFAULT_HIGHLIGHTS_CACHE_TTL_SECONDS = 10 * 60; // 10 min — new highlight clips can appear during/shortly after a live match; tempered well below "once a minute" against the daily request budget

// Match-list refresh (GET /sports/fixtures?date=, and the live-scores read built on top of the same
// cached rows — see sports.service.ts) is gated by ONE lock per (date[, leagueId]), not per match —
// a single /matches call from Highlightly can return every match for a whole day across every
// league in one request, so refreshing per-date (not per-match) is what actually keeps this
// rate-limit-conscious.
export type MatchPhase = 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled';

// League ordering (league-priority.constants.ts). League metadata (country, logo) is refreshed from
// Highlightly's Leagues endpoint at most once a day, only when a league on screen has no metadata yet,
// and never more than this many pages per refresh. SHAPE UNVERIFIED against the live API (no key here).
export const DEFAULT_LEAGUE_META_MAX_PAGES = 10;
export const LEAGUE_META_PAGE_SIZE = 100;
export const LEAGUE_META_LOCK_TTL_SECONDS = 24 * 60 * 60;
// GET /sports/live-scores lists a 'live' row only when the match kicked off this recently.
export const LIVE_MATCH_WINDOW_MS = 4 * 60 * 60 * 1000;

// A finished match's statistics, line-ups, events or box score count as final only if they were read this
// long after kickoff (extra time and penalties included). Older copies may be from before or during play.
export const FINAL_MATCH_DATA_AFTER_MS = 3 * 60 * 60 * 1000;
// Older rows still marked 'live' are re-read from the provider: at most one match date per
// SPORTS_SCHEDULED_CACHE_TTL_SECONDS, so four times a day at the default 6h. This is how long the turn
// taken (which date went last, which dates had a whole-day read) is remembered.
export const STALE_LIVE_MEMORY_TTL_SECONDS = 7 * 24 * 60 * 60;
// GET /sports/results/recent looks back at most this many days for the latest day with finished matches.
export const SPORTS_RESULTS_LOOKBACK_DAYS = 7;
// Matches read into memory for one ranked page (a day or all live matches; far below this in practice).
export const SPORTS_RANKED_READ_CAP = 2000;
export const SPORTS_STATUS_FILTERS = ['scheduled', 'live', 'finished'] as const;
export type SportsStatusFilter = (typeof SPORTS_STATUS_FILTERS)[number];

// CH-H27, GET /sports/teams/:teamId/recent-matches. One season costs two provider calls (home and away),
// so one team costs at most eight calls per cache window however often "See more" is pressed.
export const TEAM_RECENT_DEFAULT_LIMIT = 5;
export const TEAM_RECENT_MAX_LIMIT = 10;
export const TEAM_RECENT_MAX_MATCHES = 50;
export const TEAM_RECENT_MAX_SEASONS = 4;
export const TEAM_RECENT_CACHE_TTL_SECONDS = 10 * 60;

// A visitor with no sign-in may make this many sports requests a minute from one address. Signed-in callers are not
// counted. Founder-veto-able: it must stay above what one person's match page makes (about a dozen calls a minute
// while a match is live) and below what burns the paid provider's daily budget.
export const SPORTS_ANONYMOUS_IP_LIMIT = { scope: 'sports', max: 60, windowSeconds: 60 } as const;

// Full coverage: on when HIGHLIGHTLY_DAILY_REQUEST_BUDGET is at least this (a paid plan). Below it the Sports Hub
// reads as it did before full coverage existed. See modules/sports/README.md, "Two modes".
export const FULL_COVERAGE_MIN_DAILY_BUDGET = 5000;
// The rest apply in full coverage only.
// Today's unfiltered read runs at most this often, and reads every page up to the ceiling.
export const FULL_READ_TTL_SECONDS = 5 * 60;
export const FULL_READ_MAX_PAGES = 20;
// Ranked leagues with a match on that are refreshed on the live TTL.
export const TOP_LEAGUES_MAX = 8;
// A top-league call is skipped unless the calls left today are more than the full reads still due need, plus this.
export const TOP_LEAGUE_CALL_MARGIN = 500;
// Calls a UTC day that reads of other dates may spend on pages; once used, they read one page each.
export const OTHER_DATE_DAILY_CALL_ALLOWANCE = 1000;
// How many calls the last full read used, and how long that is remembered.
export const FULL_READ_PAGES_KEY = 'sports:full-read:pages';
export const FULL_READ_PAGES_TTL_SECONDS = 24 * 60 * 60;
