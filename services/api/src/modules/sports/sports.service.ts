import { PROVIDER_MATCH_ID_PATTERN } from './dto/sports-params';
import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MatchData, Prisma, SportsLeague } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ListHighlightsParams,
  RawBoxScorePlayer,
  RawBoxScoreTeam,
  RawHighlight,
  RawLineupPlayer,
  RawLineups,
  RawMatch,
  RawMatchEvent,
  RawStandingRow,
  RawTeamRef,
  SportsDataClient,
  SportsDataNotFoundError,
} from '../../sports-data/sports-data-client';
import { SportsDataBudgetService } from '../../sports-data/sports-data-budget.service';
import { SportsDataBudgetExhaustedError } from '../../sports-data/sports-data.errors';
import { runAsSportsCaller } from '../../sports-data/sports-caller-context';
import { SportsRefreshLock } from '../../sports-data/sports-refresh-lock';
import { decodeRankedCursor, encodeRankedCursor } from './cursor.util';
import { compareLeagues, leagueRank } from './league-priority.constants';
import { selectTopLeagues, TopLeague } from './top-leagues';
import { STANDINGS_ZONE_LABELS, StandingsZone, leagueZoneRules, zoneFor } from './standings-zones.constants';
import { deriveMomentum, MomentumChart } from './momentum.util';
import { normalizeProviderEvents } from '../../sports-data/normalize-provider-events';
import {
  DEFAULT_BOX_SCORE_LIVE_CACHE_TTL_SECONDS,
  DEFAULT_FINISHED_CACHE_TTL_SECONDS,
  DEFAULT_H2H_CACHE_TTL_SECONDS,
  DEFAULT_HIGHLIGHTS_CACHE_TTL_SECONDS,
  DEFAULT_LEAGUE_META_MAX_PAGES,
  LEAGUE_META_LOCK_TTL_SECONDS,
  LEAGUE_META_PAGE_SIZE,
  LIVE_MATCH_WINDOW_MS,
  FINAL_MATCH_DATA_AFTER_MS,
  DEFAULT_LIVE_CACHE_TTL_SECONDS,
  DEFAULT_SCHEDULED_CACHE_TTL_SECONDS,
  DEFAULT_STANDINGS_CACHE_TTL_SECONDS,
  FULL_COVERAGE_MIN_DAILY_BUDGET,
  FULL_READ_MAX_PAGES,
  FULL_READ_PAGES_KEY,
  FULL_READ_PAGES_TTL_SECONDS,
  FULL_READ_TTL_SECONDS,
  MatchPhase,
  OTHER_DATE_DAILY_CALL_ALLOWANCE,
  TOP_LEAGUE_CALL_MARGIN,
  SPORTS_DEFAULT_PAGE_SIZE,
  SPORTS_MAX_PAGE_SIZE,
  SPORTS_RANKED_READ_CAP,
  SPORTS_RESULTS_LOOKBACK_DAYS,
  STALE_LIVE_MEMORY_TTL_SECONDS,
  SportsStatusFilter,
  TEAM_RECENT_CACHE_TTL_SECONDS,
  TEAM_RECENT_DEFAULT_LIMIT,
  TEAM_RECENT_MAX_MATCHES,
  TEAM_RECENT_MAX_SEASONS,
} from './sports.constants';
import {
  FieldAvailability,
  fieldAvailability,
  IMPLEMENTED_SPORTS_DATA_PROVIDER,
  providerSupports,
  resolveSportsDataProvider,
  SportsDataField,
  SportsDataProvider,
} from './sports-data-provider.constants';
import { GetStandingsQueryDto } from './dto/get-standings-query.dto';
import { ListTeamRecentMatchesQueryDto } from './dto/team-recent-matches.dto';
import { ListFixturesQueryDto } from './dto/list-fixtures-query.dto';
import { ListLiveScoresQueryDto } from './dto/list-live-scores-query.dto';
import { ListRecentResultsQueryDto } from './dto/list-recent-results-query.dto';

const LEAGUES_CACHE_MS = 5 * 60 * 1000;

const utcDate = (at: Date): string => at.toISOString().slice(0, 10);

// ---------- Public response shapes (returned to callers — never the Raw* Highlightly wire shape) ----------

export interface PublicTeamRef {
  id: string;
  name: string;
  logo: string | null;
}

export interface PublicMatchSummary {
  id: string;
  competition: string;
  // `rank` (1-based position on the league popularity list, null = not ranked) and `country` (null when
  // league metadata is not cached yet) were added by the league-ranking PR; both additive.
  league: {
    id: string | null;
    name: string | null;
    season: string | null;
    round: string | null;
    rank: number | null;
    country: string | null;
  };
  venue: string | null;
  kickoffTime: string;
  status: MatchPhase;
  statusDetail: string | null;
  homeTeam: PublicTeamRef;
  awayTeam: PublicTeamRef;
  homeScore: number | null;
  awayScore: number | null;
  score: string | null;
}

// The three Sports Hub match reads (GET /sports/fixtures, /live-scores, /matches/:id) return this shape.
// B-070 (Decision Log #472): `kickoffAlert` is true iff the SIGNED-IN caller has a kickoff-alert
// subscription row for the match. Per-caller, computed per request, never stored on MatchData. Always
// present: false for a logged-out caller. DEFAULT, founder-veto-able: "has a row" counts even after the
// alert has fired. The head-to-head `meetings` stay plain PublicMatchSummary (no alert control there).
export type PublicMatchListItem = PublicMatchSummary & { kickoffAlert: boolean };

export interface PublicMatchesPage {
  items: PublicMatchListItem[];
  nextCursor: string | null;
}

// GET /sports/results/recent: the finished matches of the most recent day that has any (look back at
// most SPORTS_RESULTS_LOOKBACK_DAYS days). `date` is null and `items` empty when there is none.
export interface PublicRecentResults {
  date: string | null;
  items: PublicMatchListItem[];
}

export interface PublicLeague {
  id: string;
  name: string;
  country: string | null;
  logo: string | null;
  rank: number | null;
}

export interface PublicLeaguesResponse {
  items: PublicLeague[];
}

export interface PublicStatisticItem {
  label: string;
  value: number | string | null;
}

export interface PublicTeamStatistics {
  team: PublicTeamRef;
  statistics: PublicStatisticItem[];
}

// This endpoint is TEAM-LEVEL ONLY. Per-player numbers come from GET /sports/matches/:id/box-score
// (Highlightly's /box-score/{matchId}, one call per match), not from here.
// Availability of the vendor-only advanced metrics that have NO source in the cache. See
// sports-data-provider.constants.ts's FieldAvailability for the three states; `hasData` is false by
// construction, so only the provider's own capability can make one 'no_data' instead of
// 'not_available_from_provider'. Player ratings and expected goals come from the per-player box score,
// so their signal lives on PublicMatchBoxScore.availability instead.
export interface PublicMatchAvailability {
  pressureIndex: FieldAvailability;
  shotMaps: FieldAvailability;
}

export interface PublicMatchStatistics {
  home: PublicTeamStatistics | null;
  away: PublicTeamStatistics | null;
  updatedAt: string | null;
  // See sports-data-provider.constants.ts. Gated on the registry, never on whatever the cache happens
  // to hold, so a flip to another provider is the only thing that changes these values.
  availability: PublicMatchAvailability;
}

export interface PublicLineupPlayer {
  id: string | null;
  name: string;
  number: number | null;
  position: string | null;
}

export interface PublicTeamLineup {
  team: PublicTeamRef;
  formation: string | null;
  // Preserves Highlightly's own tactical-row grouping (goalkeeper row, defensive row, ...) —
  // confirmed from the docs' own literal example — for a real formation diagram, alongside a
  // flattened `startingXI` for a plain list view.
  rows: PublicLineupPlayer[][];
  startingXI: PublicLineupPlayer[];
  substitutes: PublicLineupPlayer[];
  missingPlayers: PublicLineupPlayer[];
  coach: string | null;
}

export interface PublicSubstitution {
  minute: number;
  side: 'home' | 'away' | null;
  playerOff: string | null;
  playerOn: string | null;
}

export interface PublicLineups {
  home: PublicTeamLineup;
  away: PublicTeamLineup;
  // Derived from the SAME cached `events` document already backing GET .../events — NOT a fresh
  // Highlightly call. Empty if events haven't been fetched for this match yet (e.g. the caller only
  // ever requested lineups, never events/commentary).
  substitutions: PublicSubstitution[];
  expectedLineups: FieldAvailability;
  updatedAt: string | null;
}

export interface PublicTopScorer {
  rank: number;
  player: { id: string | null; name: string };
  team: PublicTeamRef;
  goals: number;
  assists: number | null;
}

// `items` is always empty today: no top-scorers source exists in the cache or the SportsDataClient
// (Highlightly has no such endpoint). The `availability` signal says WHY it is empty — the provider
// cannot supply it, versus the provider supports it but nothing is ingested — so a client never has to
// guess. Same shape again once a SportMonks adapter fills `items`.
export interface PublicTopScorers {
  leagueId: string;
  season: string | null;
  availability: FieldAvailability;
  items: PublicTopScorer[];
}

export interface PublicEvent {
  minute: number;
  addedTime: number;
  displayMinute: string;
  type: string;
  side: 'home' | 'away' | null;
  player: string | null;
  assist: string | null;
  detail: string | null;
}

export interface PublicMatchEvents {
  items: PublicEvent[]; // newest-first — see cursor.util.ts's sibling comment / README Decision Log #316
  updatedAt: string | null;
}

export interface PublicMomentum extends MomentumChart {
  updatedAt: string | null;
}

export interface PublicHeadToHeadAggregate {
  played: number;
  homeTeamWins: number;
  awayTeamWins: number;
  draws: number;
  homeTeamGoals: number;
  awayTeamGoals: number;
  // Counted over the same scored meetings. "Home" and "away" are this match's two teams.
  bothTeamsScored?: number;
  cleanSheetsHome?: number;
  cleanSheetsAway?: number;
}

export interface PublicHeadToHead {
  meetings: PublicMatchSummary[];
  aggregate: PublicHeadToHeadAggregate;
  // Each team's last five matches; null when they could not be read.
  recentForm?: { home: PublicMatchSummary[]; away: PublicMatchSummary[] } | null;
  updatedAt: string | null;
}

export interface PublicTeamRecentMatches {
  items: PublicMatchSummary[];
  nextOffset: number | null;
}

export interface PublicStandingRow {
  position: number;
  team: PublicTeamRef;
  points: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  // OMITTED (key absent, never null/[]) unless the active provider supports standingsForm AND the row
  // carries form data. Oldest -> newest.
  form?: ('W' | 'D' | 'L')[];
  // OMITTED unless the league has a rule in standings-zones.constants.ts and this position is in one.
  zone?: StandingsZone;
}

export interface PublicStandingsGroup {
  name: string | null;
  rows: PublicStandingRow[];
}

export interface PublicStandings {
  leagueId: string;
  season: string;
  groups: PublicStandingsGroup[];
  updatedAt: string | null;
  // Legend for the row `zone` values; OMITTED when no row has one.
  zones?: { zone: StandingsZone; label: string }[];
}

export interface PublicHighlight {
  id: string;
  type: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  url: string;
  embedUrl: string | null;
  source: string | null;
  category: string | null;
}

export interface PublicHighlights {
  items: PublicHighlight[];
  updatedAt: string | null;
}

// GET /sports/matches/:id/box-score — per-player numbers from Highlightly's Match Box Score endpoint.
// Deliberately narrow: only the fields the Match Centre renders. The vendor's flat `statistics` object
// carries ~40 keys; none of the others is surfaced until a screen asks for it.
export interface PublicBoxScorePlayer {
  id: string | null;
  name: string;
  shirtNumber: number | null;
  position: string | null;
  isSubstitute: boolean;
  minutesPlayed: number | null;
  // Parsed from the vendor's string (e.g. "6.44"). Its meaning is unverified; see the provider registry.
  rating: number | null;
  expectedGoals: number | null;
  expectedAssists: number | null;
  // The keys below are OMITTED when the vendor row has no value for them (names from Highlightly's
  // box-score docs).
  goals?: number;
  assists?: number;
  shots?: number;
  shotsOnTarget?: number;
  passes?: number;
  passAccuracy?: number;
  tackles?: number;
  fouls?: number;
}

export interface PublicTeamBoxScore {
  team: PublicTeamRef;
  // Sum of the players' expectedGoals values, or null when no player carries one. An inference: the
  // vendor is not known to publish a team-level xG total, and null-as-no-contribution is assumed.
  expectedGoals: number | null;
  players: PublicBoxScorePlayer[];
}

export interface PublicMatchBoxScoreAvailability {
  playerRatings: FieldAvailability;
  expectedGoals: FieldAvailability;
}

export interface PublicMatchBoxScore {
  home: PublicTeamBoxScore | null;
  away: PublicTeamBoxScore | null;
  updatedAt: string | null;
  availability: PublicMatchBoxScoreAvailability;
}

// ---------- internal helpers ----------

// Vendor numeric fields arrive as numbers, numeric strings, or empty strings. Anything that isn't a
// finite number becomes null, never 0: a missing xG is not the same fact as a zero xG.
function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

// Public key -> vendor `statistics` key. `fouledOthers` is fouls committed (`fouledByOthers` is suffered).
const BOX_SCORE_COUNTS = {
  goals: 'goalsScored',
  assists: 'assists',
  shots: 'shotsTotal',
  shotsOnTarget: 'shotsOnTarget',
  passes: 'passesTotal',
  passAccuracy: 'passesAccuracy',
  tackles: 'tacklesTotal',
  fouls: 'fouledOthers',
} as const;

function boxScoreCounts(statistics: RawBoxScorePlayer['statistics']): Partial<Record<keyof typeof BOX_SCORE_COUNTS, number>> {
  const result: Partial<Record<keyof typeof BOX_SCORE_COUNTS, number>> = {};
  for (const [key, vendorKey] of Object.entries(BOX_SCORE_COUNTS) as [keyof typeof BOX_SCORE_COUNTS, string][]) {
    const raw = statistics?.[vendorKey];
    // Rates arrive as strings such as "66.67 %".
    const value = toFiniteNumber(typeof raw === 'string' ? raw.replace('%', '') : raw);
    if (value != null) result[key] = value;
  }
  return result;
}

function toPublicBoxScorePlayer(p: RawBoxScorePlayer): PublicBoxScorePlayer {
  return {
    id: p.id != null ? String(p.id) : null,
    name: p.name,
    shirtNumber: toFiniteNumber(p.shirtNumber),
    position: p.position ?? null,
    isSubstitute: p.isSubstitute === true,
    minutesPlayed: toFiniteNumber(p.minutesPlayed),
    rating: toFiniteNumber(p.matchRating),
    expectedGoals: toFiniteNumber(p.statistics?.expectedGoals),
    expectedAssists: toFiniteNumber(p.statistics?.expectedAssists),
    ...boxScoreCounts(p.statistics),
  };
}

function toPublicTeamBoxScore(raw: RawBoxScoreTeam): PublicTeamBoxScore {
  const players = raw.players.map(toPublicBoxScorePlayer);
  const xgValues = players.map((p) => p.expectedGoals).filter((v): v is number => v != null);
  return {
    team: toPublicTeamRef(String(raw.team.id), raw.team.name, raw.team.logo ?? null),
    expectedGoals: xgValues.length > 0 ? xgValues.reduce((sum, v) => sum + v, 0) : null,
    players,
  };
}

function toPublicTeamRef(id: string | null, name: string | null, logo: string | null): PublicTeamRef {
  return { id: id ?? '', name: name ?? 'Unknown', logo };
}

function formatVenue(venue: RawMatch['venue']): string | null {
  if (!venue) return null;
  const parts = [venue.name, venue.city].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(', ') : null;
}

// Highlightly's `state.score.current` is a ready display string, e.g. "3 - 1". Parsed defensively —
// a not-yet-started match may have no score at all.
function parseScore(current: string | null | undefined): { home: number | null; away: number | null } {
  if (!current) return { home: null, away: null };
  const match = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(current);
  if (!match) return { home: null, away: null };
  return { home: Number(match[1]), away: Number(match[2]) };
}

// Maps Highlightly's own free-text `state.description` onto this module's coarse MatchPhase enum —
// see schema.prisma's MatchData.status comment for why only this granularity is needed (every
// Section 4.6 endpoint branches on scheduled/live/finished[/postponed/cancelled], never on the exact
// minute-by-minute phase text, which is preserved verbatim in `statusDetail` for display).
function derivePhase(description: string): MatchPhase {
  const lower = description.toLowerCase();
  if (lower.includes('postpone')) return 'postponed';
  if (lower.includes('cancel')) return 'cancelled';
  if (lower.includes('not started') || lower.includes('scheduled') || lower === 'ns') return 'scheduled';
  if (lower.includes('finish') || lower.includes('full time') || lower === 'ft') return 'finished';
  return 'live'; // "First half", "Half time", "Second half", extra time, penalties, etc.
}

function toPublicLineupPlayer(p: RawLineupPlayer): PublicLineupPlayer {
  return { id: p.id != null ? String(p.id) : null, name: p.name, number: p.number ?? null, position: p.position ?? null };
}

function sideFor(teamRef: RawTeamRef | null | undefined, homeTeamId: string): 'home' | 'away' | null {
  if (!teamRef) return null;
  return String(teamRef.id) === homeTeamId ? 'home' : 'away';
}

function parseEventMinuteLocal(time: string): { minute: number; addedTime: number } {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(time.trim());
  if (!match) return { minute: 0, addedTime: 0 };
  return { minute: Number(match[1]), addedTime: match[2] ? Number(match[2]) : 0 };
}

// Build Plan Section 4.6 (Sports Hub / Highlightly integration). Full design writeup — the
// normalized-vs-JSON schema split, the caching/refresh strategy, the daily-budget handling, and the
// two real confirmed-Highlightly-data-gap findings (no player box scores, no standings "form" field)
// — lives in modules/sports/README.md. This service is the ONLY place that talks to both Prisma and
// SportsDataClient at once; controllers never see a Raw* Highlightly type.
@Injectable()
export class SportsService {
  private readonly logger = new Logger(SportsService.name);

  private readonly liveTtl: number;
  private readonly scheduledTtl: number;
  private readonly finishedTtl: number;
  private readonly standingsTtl: number;
  private readonly h2hTtl: number;
  private readonly highlightsTtl: number;
  private readonly boxScoreLiveTtl: number;
  private readonly maxRefreshPages: number;
  private readonly maxLeagueMetaPages: number;
  private leaguesCache: { at: number; value: PublicLeaguesResponse } | null = null;
  // Concurrent reads of one uncached team season share the same two provider calls.
  private readonly teamSeasonLoads = new Map<string, Promise<PublicMatchSummary[]>>();
  private readonly provider: SportsDataProvider;
  // On for a paid-size daily budget only (README, "Two modes"). The three fields below are unused when off.
  private readonly fullCoverage: boolean;
  // Reads that may still be running after the request that started them, by key; the promise settles once the
  // first page is stored.
  private readonly runningReads = new Map<string, Promise<void>>();
  private topLeaguesPaused = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: SportsDataClient,
    private readonly refreshLock: SportsRefreshLock,
    config: ConfigService,
    // Nest always provides it. Optional so that tests of unrelated reads can leave it out (full coverage is then off).
    private readonly budget?: SportsDataBudgetService,
  ) {
    this.fullCoverage = Number(budget?.dailyLimit ?? 0) >= FULL_COVERAGE_MIN_DAILY_BUDGET;
    this.liveTtl = config.get<number>('SPORTS_LIVE_CACHE_TTL_SECONDS') ?? DEFAULT_LIVE_CACHE_TTL_SECONDS;
    this.scheduledTtl = config.get<number>('SPORTS_SCHEDULED_CACHE_TTL_SECONDS') ?? DEFAULT_SCHEDULED_CACHE_TTL_SECONDS;
    this.finishedTtl = config.get<number>('SPORTS_FINISHED_CACHE_TTL_SECONDS') ?? DEFAULT_FINISHED_CACHE_TTL_SECONDS;
    this.standingsTtl = config.get<number>('SPORTS_STANDINGS_CACHE_TTL_SECONDS') ?? DEFAULT_STANDINGS_CACHE_TTL_SECONDS;
    this.h2hTtl = config.get<number>('SPORTS_H2H_CACHE_TTL_SECONDS') ?? DEFAULT_H2H_CACHE_TTL_SECONDS;
    this.highlightsTtl = config.get<number>('SPORTS_HIGHLIGHTS_CACHE_TTL_SECONDS') ?? DEFAULT_HIGHLIGHTS_CACHE_TTL_SECONDS;
    this.boxScoreLiveTtl = config.get<number>('SPORTS_BOX_SCORE_LIVE_CACHE_TTL_SECONDS') ?? DEFAULT_BOX_SCORE_LIVE_CACHE_TTL_SECONDS;
    // Bounds how many /matches pages (each page = one real Highlightly request) a single date
    // refresh will fetch, even if Highlightly reports more pages exist (`pagination.totalCount`
    // exceeding one page's own `limit`). A deliberate, disclosed cap against the daily budget — a
    // single day's fixtures across 950+ leagues could in principle exceed one page (up to 100 rows,
    // the endpoint's own documented max `limit`), but spending unboundedly many requests refreshing
    // ONE date would defeat the entire point of the per-date refresh-lock design. See README.
    this.maxRefreshPages = config.get<number>('SPORTS_DATA_MAX_REFRESH_PAGES') ?? 1;

    this.maxLeagueMetaPages = config.get<number>('SPORTS_DATA_MAX_LEAGUE_META_PAGES') ?? DEFAULT_LEAGUE_META_MAX_PAGES;

    if (this.fullCoverage) this.logger.log('Sports Hub full coverage is on (every page read, top leagues every live TTL)');

    this.provider = resolveSportsDataProvider(config.get<string>('SPORTS_DATA_PROVIDER'));
    if (this.provider !== IMPLEMENTED_SPORTS_DATA_PROVIDER) {
      // Capability gating follows the selected provider, but the wired SportsDataClient is still
      // Highlightly-only — say so loudly instead of letting the config look like a working pivot.
      this.logger.warn(
        `SPORTS_DATA_PROVIDER=${this.provider}, but the only implemented SportsDataClient is ${IMPLEMENTED_SPORTS_DATA_PROVIDER}. ` +
          'Capability gating follows the selected provider; data is still fetched from the implemented one.',
      );
    }
  }

  private supports(field: SportsDataField): boolean {
    return providerSupports(this.provider, field);
  }

  // The three-state signal for one field — see sports-data-provider.constants.ts's fieldAvailability.
  // Callers pass hasData from what is actually cached, so 'available' can never be claimed for data that
  // isn't there.
  private availabilityFor(field: SportsDataField, hasData: boolean): FieldAvailability {
    return fieldAvailability(this.provider, field, hasData);
  }

  private ttlForPhase(phase: MatchPhase | null): number {
    switch (phase) {
      case 'live':
        return this.liveTtl;
      case 'finished':
      case 'postponed':
      case 'cancelled':
        return this.finishedTtl;
      case 'scheduled':
      default:
        return this.scheduledTtl;
    }
  }

  // The phase that sets a match's refresh cadence. A row still marked scheduled after kickoff counts as live,
  // because only a refresh can move it on.
  private refreshPhase(row: MatchData): MatchPhase {
    const sinceKickoff = Date.now() - row.kickoffTime.getTime();
    const started = row.status === 'scheduled' && sinceKickoff >= 0 && sinceKickoff < LIVE_MATCH_WINDOW_MS;
    return started ? 'live' : (row.status as MatchPhase);
  }

  // The phase is part of each match lock, so a lock taken before kickoff (6h) cannot hold up the reads
  // during or after the match.
  private matchLockKey(row: MatchData, resource: 'summary' | 'stats' | 'boxscore' | 'lineups' | 'events'): string {
    return `sports:refresh:match:${row.externalRef}:${resource}:${this.refreshPhase(row)}`;
  }

  // Is a stored match resource recent enough to serve without asking again?
  private isMatchDataFresh(row: MatchData, readAt: Date | null, ttlSeconds: number): boolean {
    if (readAt == null || Date.now() - readAt.getTime() >= ttlSeconds * 1000) return false;
    return row.status !== 'finished' || readAt.getTime() >= row.kickoffTime.getTime() + FINAL_MATCH_DATA_AFTER_MS;
  }

  // The shared cache-freshness + stampede-guard gate — see sports-refresh-lock.ts's own header
  // comment for the full mechanism. `isFresh` decides whether `refresh()` is even attempted; if the
  // lock isn't acquired (another request already refreshed, or is refreshing, within the TTL
  // window), this is a no-op and the caller reads whatever's already in Postgres. Any failure inside
  // `refresh()` (network error, budget exhausted, upstream 5xx) is caught and logged here — never
  // rethrown — so a transient Highlightly problem degrades to "serve the existing cached row",
  // never a hard failure, as long as SOME cached row already exists. The one place that decision
  // differs is bootstrapping a never-before-seen match id (see getMatchById below), which has no
  // existing row to fall back on and therefore does let a genuine failure propagate.
  private async refreshIfStale(
    lockKey: string,
    ttlSeconds: number,
    isFresh: boolean,
    refresh: () => Promise<void>,
    // Set when the same key is also taken on a slower cadence, which must then not hold this read up.
    slowTtlSeconds?: number,
  ): Promise<void> {
    if (isFresh) return;
    const acquired =
      slowTtlSeconds === undefined
        ? await this.refreshLock.tryAcquire(lockKey, ttlSeconds)
        : await this.refreshLock.tryAcquireOverSlower(lockKey, ttlSeconds, slowTtlSeconds);
    if (!acquired) return;
    try {
      await refresh();
    } catch (err) {
      this.logger.warn(`Sports-data refresh failed for ${lockKey}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async upsertMatch(raw: RawMatch): Promise<MatchData> {
    const externalRef = String(raw.id);
    const phase = derivePhase(raw.state.description);
    const { home, away } = parseScore(raw.state.score?.current);
    const scoreDisplay = raw.state.score?.current ?? null;

    const data: Prisma.MatchDataUpsertArgs['create'] = {
      externalRef,
      competition: raw.league?.name ?? 'Unknown competition',
      teams: [raw.homeTeam.name, raw.awayTeam.name],
      score: scoreDisplay,
      status: phase,
      statusDetail: raw.state.description,
      kickoffTime: new Date(raw.date),
      leagueId: raw.league ? String(raw.league.id) : null,
      leagueName: raw.league?.name ?? null,
      season: raw.league?.season != null ? String(raw.league.season) : null,
      round: raw.round ?? null,
      venue: formatVenue(raw.venue),
      homeTeamId: String(raw.homeTeam.id),
      homeTeamName: raw.homeTeam.name,
      homeTeamLogo: raw.homeTeam.logo ?? null,
      awayTeamId: String(raw.awayTeam.id),
      awayTeamName: raw.awayTeam.name,
      awayTeamLogo: raw.awayTeam.logo ?? null,
      homeScore: home,
      awayScore: away,
    };

    return this.prisma.matchData.upsert({ where: { externalRef }, update: data, create: data });
  }

  // Attaches the per-caller `kickoffAlert` flag to a page of summaries with ONE batched lookup (no
  // N+1, none at all for a logged-out caller or an empty page). The Decision Log #153/#154 pattern.
  private async withKickoffAlerts(
    items: PublicMatchSummary[],
    viewerId: string | undefined,
  ): Promise<PublicMatchListItem[]> {
    if (!viewerId || items.length === 0) return items.map((item) => ({ ...item, kickoffAlert: false }));
    const subscribed = await this.prisma.matchSubscription.findMany({
      where: { userId: viewerId, externalRef: { in: items.map((i) => i.id) } },
      select: { externalRef: true },
    });
    const refs = new Set(subscribed.map((s) => s.externalRef));
    return items.map((item) => ({ ...item, kickoffAlert: refs.has(item.id) }));
  }

  private toPublicMatchSummary(row: MatchData, meta?: Map<string, SportsLeague>): PublicMatchSummary {
    const country = (row.leagueId ? meta?.get(row.leagueId)?.countryName : null) ?? null;
    return {
      id: row.externalRef,
      competition: row.competition,
      league: {
        id: row.leagueId,
        name: row.leagueName,
        season: row.season,
        round: row.round,
        rank: leagueRank({ id: row.leagueId, name: row.leagueName, country }),
        country,
      },
      venue: row.venue,
      kickoffTime: row.kickoffTime.toISOString(),
      status: row.status as MatchPhase,
      statusDetail: row.statusDetail,
      homeTeam: toPublicTeamRef(row.homeTeamId, row.homeTeamName, row.homeTeamLogo),
      awayTeam: toPublicTeamRef(row.awayTeamId, row.awayTeamName, row.awayTeamLogo),
      homeScore: row.homeScore,
      awayScore: row.awayScore,
      score: row.score,
    };
  }

  // Refreshes every match kicking off on `date` (UTC calendar day) from ONE Highlightly /matches
  // call (bounded to `maxRefreshPages` pages — see constructor comment), gated by a single
  // per-(date[, leagueId]) lock — NOT one lock per match. This is the central rate-limit-conscious
  // design decision this module makes: one refresh covers every match that date across every
  // league Highlightly returns, and GET /sports/live-scores reads the SAME cached rows (filtered to
  // status='live') rather than triggering any refresh of its own — see listLiveScores below.
  private async refreshMatchesForDate(date: string, leagueId: string | undefined, isToday: boolean): Promise<void> {
    const lockKey = `sports:refresh:matches:${date}${leagueId ? `:${leagueId}` : ''}`;
    const ttl = isToday ? this.liveTtl : this.scheduledTtl;
    // A date read while it was still ahead holds this key for the scheduled TTL, into the day itself.
    const slowTtl = isToday ? this.scheduledTtl : undefined;

    await this.refreshIfStale(lockKey, ttl, false, () => this.fetchMatchesForDate(date, leagueId), slowTtl);
  }

  // Full coverage, unfiltered (no league) reads of one date. Today's: the request waits only when nothing is stored for
  // the date, and only for the first page; today's read and the top-league refresh are the app's own work, so the
  // signed-out ceiling does not apply to them. Another date's: the first page is awaited as before, the rest follows.
  private async refreshDateInFull(date: string): Promise<void> {
    if (date !== utcDate(new Date())) {
      const key = `sports:refresh:matches:${date}`;
      await this.startRead(
        key,
        () => this.refreshLock.tryAcquire(key, this.scheduledTtl),
        (firstPageStored) => this.fetchMatchesForDate(date, undefined, firstPageStored),
      );
      return;
    }

    const stored = await this.hasStoredMatches(date);
    // Its own key: a lock left by a six-hour read of this date (when it was still "tomorrow") must not hold it up.
    const key = `sports:refresh:full:${date}`;
    const firstPage = this.startRead(
      key,
      () => this.refreshLock.tryAcquire(key, FULL_READ_TTL_SECONDS),
      (firstPageStored) => runAsSportsCaller(false, () => this.fetchMatchesForDate(date, undefined, firstPageStored)),
    );
    if (!stored) await firstPage;
    void this.refreshTopLeagues().catch((err) => {
      this.logger.warn(`Top-league refresh failed: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  private async hasStoredMatches(date: string): Promise<boolean> {
    const dayStart = new Date(`${date}T00:00:00.000Z`);
    const row = await this.prisma.matchData.findFirst({
      where: { kickoffTime: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60 * 1000) } },
      select: { id: true },
    });
    return row !== null;
  }

  // Starts a read that may carry on after its first page. The promise returned settles when that page is stored, or
  // when there turns out to be nothing to read or the read fails (logged, never thrown). One read per key at a time.
  private startRead(
    key: string,
    acquire: () => Promise<boolean>,
    read: (firstPageStored: () => void) => Promise<void>,
  ): Promise<void> {
    const running = this.runningReads.get(key);
    if (running) return running;

    let firstPageStored!: () => void;
    const firstPage = new Promise<void>((resolve) => {
      firstPageStored = resolve;
    });
    this.runningReads.set(key, firstPage);
    void (async () => {
      try {
        if (await acquire()) await read(firstPageStored);
      } catch (err) {
        this.logger.warn(`Sports-data refresh failed for ${key}: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        firstPageStored();
        this.runningReads.delete(key);
      }
    })();
    return firstPage;
  }

  // Refreshes, on the live TTL, the top ranked leagues that have a match on: a stored match that is live, or still
  // 'scheduled' although its kickoff has passed, in either case within LIVE_MATCH_WINDOW_MS. Each shares the lock of
  // the league filter, so a person filtering by that league and this never both spend a call.
  private async refreshTopLeagues(): Promise<void> {
    const now = new Date();
    const rows = await this.prisma.matchData.findMany({
      where: {
        status: { in: ['live', 'scheduled'] },
        leagueId: { not: null },
        kickoffTime: { gte: new Date(now.getTime() - LIVE_MATCH_WINDOW_MS), lte: now },
      },
      select: { leagueId: true, leagueName: true, kickoffTime: true },
      orderBy: [{ kickoffTime: 'desc' }, { id: 'desc' }],
      take: SPORTS_RANKED_READ_CAP,
    });
    if (rows.length === 0) return;

    const meta = await this.loadLeagueMeta(rows.map((r) => r.leagueId), true);
    const leagues: TopLeague[] = selectTopLeagues(
      rows.map((r) => {
        const league = r.leagueId ? meta.get(r.leagueId) : undefined;
        return {
          id: r.leagueId as string,
          name: r.leagueName ?? league?.name ?? null,
          country: league?.countryName ?? null,
          date: utcDate(r.kickoffTime),
        };
      }),
    );
    if (leagues.length === 0 || (await this.isLowOnCalls(now))) return;

    for (const { id, dates } of leagues) {
      for (const date of dates) {
        const key = `sports:refresh:matches:${date}:${id}`;
        void this.startRead(
          key,
          () => this.refreshLock.tryAcquireOverSlower(key, this.liveTtl, this.scheduledTtl),
          () => runAsSportsCaller(false, () => this.fetchMatchesForDate(date, id)),
        );
      }
    }
  }

  // True when the calls left today are only enough for the full reads still due before UTC midnight, plus a margin.
  // The top-league refresh then stops; the full read still covers those matches.
  private async isLowOnCalls(now: Date): Promise<boolean> {
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const readsDue = Math.ceil((midnight - now.getTime()) / (FULL_READ_TTL_SECONDS * 1000));
    const pages = Number((await this.refreshLock.readCached(FULL_READ_PAGES_KEY)) ?? 1);
    const remaining = await this.budget!.getRemainingRequests(now);
    const low = remaining <= readsDue * pages + TOP_LEAGUE_CALL_MARGIN;
    if (low !== this.topLeaguesPaused) {
      this.topLeaguesPaused = low;
      this.logger.warn(
        low
          ? `Sports-data calls are running low (${remaining} left, ${readsDue} full reads of ${pages} pages due): top-league refresh paused`
          : 'Sports-data top-league refresh resumed',
      );
    }
    return low;
  }

  // sprint-4/match-kickoff-alerts. Deliberately a SEPARATE lock key from refreshMatchesForDate, on
  // the scheduled TTL regardless of whether `date` is today. The kickoff watch runs every minute, so
  // sharing listFixtures' live-scores key (60s TTL for today) would spend up to ~1,440 upstream calls
  // a day against the 100/day free tier and starve the real live-scores refresh. Here the cost is
  // at most one /matches call per watched date per scheduled TTL (6h by default), enough to catch a
  // postponement announced before kickoff. See modules/sports/README.md's kickoff-alerts section.
  async refreshDateForKickoffWatch(date: string): Promise<void> {
    await this.refreshIfStale(`sports:refresh:kickoff-watch:${date}`, this.scheduledTtl, false, () =>
      this.fetchMatchesForDate(date, undefined),
    );
  }

  // R120: one match, one provider call. Throws on failure. FixtureRefreshService decides when to spend it.
  async refreshMatch(externalRef: string): Promise<void> {
    await this.upsertMatch(await this.client.getMatchById(externalRef));
  }

  // With full coverage off, and for a league-filtered read, at most `maxRefreshPages` pages. With it on, an unfiltered
  // read takes every page up to FULL_READ_MAX_PAGES; other dates' reads draw those pages from a shared daily allowance
  // and fall back to one page once it is used.
  private async fetchMatchesForDate(date: string, leagueId: string | undefined, firstPageStored?: () => void): Promise<void> {
    if (!this.fullCoverage || leagueId) {
      await this.readMatchPages(date, leagueId, { maxPages: this.maxRefreshPages, firstPageStored });
      return;
    }
    if (date === utcDate(new Date())) {
      const pages = await this.readMatchPages(date, undefined, { maxPages: FULL_READ_MAX_PAGES, firstPageStored });
      await this.refreshLock.writeCached(FULL_READ_PAGES_KEY, String(pages), FULL_READ_PAGES_TTL_SECONDS);
      return;
    }
    const budget = this.budget!;
    await this.readMatchPages(date, undefined, {
      maxPages: FULL_READ_MAX_PAGES,
      firstPageStored,
      mayReadAnotherPage: async () => (await budget.getOtherDateCallsLeft(OTHER_DATE_DAILY_CALL_ALLOWANCE)) > 0,
      countCall: () => budget.countOtherDateCall(),
    });
  }

  // Pages one after another until totalCount or `maxPages`. Returns the number of provider calls made.
  private async readMatchPages(
    date: string,
    leagueId: string | undefined,
    options: {
      maxPages: number;
      firstPageStored?: () => void;
      mayReadAnotherPage?: () => Promise<boolean>;
      countCall?: () => Promise<void>;
    },
  ): Promise<number> {
    let offset = 0;
    let calls = 0;
    for (let page = 0; page < options.maxPages; page += 1) {
      if (page > 0 && options.mayReadAnotherPage && !(await options.mayReadAnotherPage())) break;
      const result = await this.client.getMatches({ date, leagueId, limit: 100, offset });
      calls += 1;
      await options.countCall?.();
      await this.storeMatches(result.items);
      options.firstPageStored?.();
      const fetchedSoFar = offset + result.items.length;
      if (!result.totalCount || fetchedSoFar >= result.totalCount || result.items.length === 0) break;
      offset = fetchedSoFar;
      if (this.fullCoverage && page + 1 === FULL_READ_MAX_PAGES) {
        this.logger.warn(`Sports-data read of ${date} stopped at ${FULL_READ_MAX_PAGES} pages; ${result.totalCount} matches reported`);
      }
    }
    return calls;
  }

  // In full coverage one unreadable row is skipped (and counted in the log) rather than ending the read, which would
  // leave every later page unstored.
  private async storeMatches(rows: RawMatch[]): Promise<void> {
    if (!this.fullCoverage) {
      await Promise.all(rows.map((raw) => this.upsertMatch(raw)));
      return;
    }
    // `async` so that a row that throws before its write is a rejection too.
    const results = await Promise.allSettled(rows.map(async (raw) => this.upsertMatch(raw)));
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed.length > 0) {
      this.logger.warn(`${failed.length} of ${rows.length} matches could not be stored: ${String(failed[0].reason)}`);
    }
  }

  // GET /sports/fixtures?date=&league=&status=&cursor=&limit=
  async listFixtures(query: ListFixturesQueryDto, viewerId?: string): Promise<PublicMatchesPage> {
    const today = new Date().toISOString().slice(0, 10);
    if (this.fullCoverage && !query.league) await this.refreshDateInFull(query.date);
    else await this.refreshMatchesForDate(query.date, query.league, query.date === today);
    const dayStart = new Date(`${query.date}T00:00:00.000Z`);
    return this.readMatchesPage({
      kickoffTimeGte: dayStart,
      kickoffTimeLt: new Date(dayStart.getTime() + 24 * 60 * 60 * 1000),
      status: query.status,
      leagueId: query.league,
      cursor: query.cursor,
      limit: query.limit,
      viewerId,
    });
  }

  // GET /sports/live-scores?league=&cursor=&limit= — deliberately triggers the SAME today-refresh as
  // listFixtures (same lock key, so if a caller already refreshed today's fixtures moments ago this
  // is a no-op), then reads status='live' rows that kicked off within LIVE_MATCH_WINDOW_MS. There is
  // no separate "live-scores" upstream call — see this file's own header comment.
  async listLiveScores(query: ListLiveScoresQueryDto, viewerId?: string): Promise<PublicMatchesPage> {
    const today = new Date().toISOString().slice(0, 10);
    if (this.fullCoverage && !query.league) await this.refreshDateInFull(today);
    else await this.refreshMatchesForDate(today, query.league, true);
    const now = Date.now();
    const windowStart = new Date(now - LIVE_MATCH_WINDOW_MS);
    // It never throws and the list does not depend on it, so in full coverage (where it may read many pages) it
    // runs behind the response.
    const correction = this.correctStaleLiveRows(windowStart);
    if (!this.fullCoverage) await correction;
    return this.readMatchesPage({
      kickoffTimeGte: windowStart,
      kickoffTimeLt: new Date(now + 1),
      status: 'live',
      leagueId: query.league,
      cursor: query.cursor,
      limit: query.limit,
      viewerId,
    });
  }

  // Rows that kicked off before the live window and are still marked 'live' are re-read from the
  // provider, so their stored status and score come from it (never guessed here). At most one match
  // date per scheduled TTL. Never throws: the live list does not depend on it.
  private async correctStaleLiveRows(windowStart: Date): Promise<void> {
    try {
      const rows = await this.prisma.matchData.findMany({
        where: { status: 'live', kickoffTime: { lt: windowStart } },
        select: { externalRef: true, kickoffTime: true },
        orderBy: [{ kickoffTime: 'desc' }, { id: 'desc' }],
        take: SPORTS_RANKED_READ_CAP,
      });
      await this.refreshIfStale('sports:refresh:stale-live', this.scheduledTtl, rows.length === 0, () =>
        this.refreshOneStaleDate(rows),
      );
    } catch (err) {
      this.logger.warn(`Stale live-match correction failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Dates take turns (newest first, then the next older one, then round again), so one the provider
  // cannot settle does not hold up the others. A past date with several such rows is read once as a
  // whole day (up to `maxRefreshPages` calls, one by default). Otherwise one match is read by id (one
  // call): a single row, today's rows (the today refresh already reads the day), and rows that the
  // whole-day read did not reach.
  private async refreshOneStaleDate(rows: Array<{ externalRef: string; kickoffTime: Date }>): Promise<void> {
    const byDate = new Map<string, string[]>();
    for (const row of rows) {
      const date = row.kickoffTime.toISOString().slice(0, 10);
      byDate.set(date, [...(byDate.get(date) ?? []), row.externalRef]);
    }
    const dates = [...byDate.keys()].sort().reverse();
    const lastKey = 'sports:stale-live:last-date';
    const last = await this.refreshLock.readCached(lastKey);
    const date = dates.find((d) => last !== null && d < last) ?? dates[0];
    await this.refreshLock.writeCached(lastKey, date, STALE_LIVE_MEMORY_TTL_SECONDS);

    const refs = byDate.get(date) ?? [];
    const dayReadKey = `sports:stale-live:day-read:${date}`;
    const isToday = date === new Date().toISOString().slice(0, 10);
    if (refs.length > 1 && !isToday && (await this.refreshLock.readCached(dayReadKey)) === null) {
      await this.fetchMatchesForDate(date, undefined);
      await this.refreshLock.writeCached(dayReadKey, '1', STALE_LIVE_MEMORY_TTL_SECONDS);
      return;
    }
    await this.refreshMatch(refs[Math.floor(Math.random() * refs.length)]);
  }

  // GET /sports/results/recent?limit= — DB only, never calls Highlightly (the finished rows are
  // whatever earlier fixtures reads already cached). Finds the most recent UTC day, at most
  // SPORTS_RESULTS_LOOKBACK_DAYS back, that has any finished match, and returns that day's finished
  // matches ordered by league priority, then kickoff newest first.
  async listRecentResults(query: ListRecentResultsQueryDto, viewerId?: string): Promise<PublicRecentResults> {
    const limit = Math.min(query.limit ?? SPORTS_DEFAULT_PAGE_SIZE, SPORTS_MAX_PAGE_SIZE);
    const todayStart = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    const earliest = new Date(todayStart.getTime() - SPORTS_RESULTS_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const tomorrow = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    const latest = await this.prisma.matchData.findFirst({
      where: { status: 'finished', kickoffTime: { gte: earliest, lt: tomorrow } },
      orderBy: [{ kickoffTime: 'desc' }, { id: 'desc' }],
      select: { kickoffTime: true },
    });
    if (!latest) return { date: null, items: [] };

    const date = latest.kickoffTime.toISOString().slice(0, 10);
    const dayStart = new Date(`${date}T00:00:00.000Z`);
    const rows = await this.prisma.matchData.findMany({
      where: {
        status: 'finished',
        kickoffTime: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60 * 1000) },
      },
      orderBy: [{ kickoffTime: 'asc' }, { id: 'asc' }],
      take: SPORTS_RANKED_READ_CAP,
    });
    const meta = await this.loadLeagueMeta(rows.map((r) => r.leagueId), false);
    const sorted = this.sortRanked(rows, meta).slice(0, limit);
    const items = await this.withKickoffAlerts(
      sorted.map((row) => this.toPublicMatchSummary(row, meta)),
      viewerId,
    );
    return { date, items };
  }

  // GET /sports/leagues — the distinct leagues present in cached match data joined with league
  // metadata, ordered like every other ranked list. In-process cache for LEAGUES_CACHE_MS.
  async listLeagues(): Promise<PublicLeaguesResponse> {
    if (this.leaguesCache && Date.now() - this.leaguesCache.at < LEAGUES_CACHE_MS) {
      return this.leaguesCache.value;
    }
    const rows = await this.prisma.matchData.findMany({
      where: { leagueId: { not: null } },
      distinct: ['leagueId'],
      select: { leagueId: true, leagueName: true },
      orderBy: { leagueId: 'asc' },
      take: SPORTS_RANKED_READ_CAP,
    });
    const meta = await this.loadLeagueMeta(rows.map((r) => r.leagueId), true);
    const entries: Array<{ ref: { id: string; name: string; country: string | null }; league: PublicLeague }> = [];
    for (const r of rows) {
      if (r.leagueId === null) continue;
      const m = meta.get(r.leagueId);
      const name = r.leagueName ?? m?.name ?? r.leagueId;
      const country = m?.countryName ?? null;
      entries.push({
        ref: { id: r.leagueId, name, country },
        league: {
          id: r.leagueId,
          name,
          country,
          logo: m?.logo ?? null,
          rank: leagueRank({ id: r.leagueId, name, country }),
        },
      });
    }
    entries.sort((a, b) => compareLeagues(a.ref, b.ref));
    const value: PublicLeaguesResponse = { items: entries.map((e) => e.league) };
    this.leaguesCache = { at: Date.now(), value };
    return value;
  }

  // League metadata (country, logo) lives in SportsLeague. Missing metadata is filled from
  // Highlightly at most once a day (one lock key per UTC day) and at most `maxLeagueMetaPages` calls
  // per refresh, only when `allowRefresh` and at least one league on screen has none. Every failure
  // (Redis, budget, network, a changed response shape) is swallowed: the caller just gets fewer
  // entries and a league without a country is ranked and sorted as "country unknown". Match
  // endpoints NEVER fail because of league metadata.
  private async loadLeagueMeta(
    leagueIds: Array<string | null>,
    allowRefresh: boolean,
  ): Promise<Map<string, SportsLeague>> {
    const ids = [...new Set(leagueIds.filter((id): id is string => id !== null))];
    const result = new Map<string, SportsLeague>();
    if (ids.length === 0) return result;
    try {
      const read = () => this.prisma.sportsLeague.findMany({ where: { leagueId: { in: ids } } });
      let rows = await read();
      if (allowRefresh && rows.length < ids.length && (await this.refreshLeagueMetadata())) {
        rows = await read();
      }
      for (const row of rows) result.set(row.leagueId, row);
    } catch (err) {
      this.logger.warn(`League metadata unavailable: ${err instanceof Error ? err.message : String(err)}`);
    }
    return result;
  }

  // Returns true when this call fetched at least one league and wrote it.
  private async refreshLeagueMetadata(): Promise<boolean> {
    try {
      const day = new Date().toISOString().slice(0, 10);
      const acquired = await this.refreshLock.tryAcquire(`sports:refresh:leagues:${day}`, LEAGUE_META_LOCK_TTL_SECONDS);
      if (!acquired) return false;
      let wrote = false;
      let offset = 0;
      for (let page = 0; page < this.maxLeagueMetaPages; page += 1) {
        const result = await this.client.getLeagues({ limit: LEAGUE_META_PAGE_SIZE, offset });
        const valid = result.items.filter((l) => l && l.id != null && l.name);
        await Promise.all(
          valid.map((l) => {
            const data = {
              name: String(l.name),
              countryName: l.country?.name ?? null,
              countryCode: l.country?.code ?? null,
              logo: l.logo ?? null,
              fetchedAt: new Date(),
            };
            return this.prisma.sportsLeague.upsert({
              where: { leagueId: String(l.id) },
              update: data,
              create: { leagueId: String(l.id), ...data },
            });
          }),
        );
        if (valid.length > 0) wrote = true;
        const fetchedSoFar = offset + result.items.length;
        if (!result.totalCount || fetchedSoFar >= result.totalCount || result.items.length === 0) break;
        offset = fetchedSoFar;
      }
      return wrote;
    } catch (err) {
      this.logger.warn(`League metadata refresh failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  // League priority, then within a league: live (kickoff asc), scheduled and the rest (kickoff asc),
  // finished (kickoff desc); id breaks ties so the order is total and stable.
  private sortRanked(rows: MatchData[], meta: Map<string, SportsLeague>): MatchData[] {
    const ref = (row: MatchData) => ({
      id: row.leagueId,
      name: row.leagueName,
      country: (row.leagueId ? meta.get(row.leagueId)?.countryName : null) ?? null,
    });
    const group = (row: MatchData) => (row.status === 'live' ? 0 : row.status === 'finished' ? 2 : 1);
    return [...rows].sort((a, b) => {
      const byLeague = compareLeagues(ref(a), ref(b));
      if (byLeague !== 0) return byLeague;
      const ga = group(a);
      const gb = group(b);
      if (ga !== gb) return ga - gb;
      const dt = a.kickoffTime.getTime() - b.kickoffTime.getTime();
      if (dt !== 0) return ga === 2 ? -dt : dt;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }

  private async readMatchesPage(params: {
    kickoffTimeGte?: Date;
    kickoffTimeLt?: Date;
    status?: SportsStatusFilter;
    leagueId?: string;
    cursor?: string;
    limit?: number;
    viewerId?: string;
  }): Promise<PublicMatchesPage> {
    const limit = Math.min(params.limit ?? SPORTS_DEFAULT_PAGE_SIZE, SPORTS_MAX_PAGE_SIZE);

    const conditions: Prisma.MatchDataWhereInput[] = [];
    if (params.kickoffTimeGte) conditions.push({ kickoffTime: { gte: params.kickoffTimeGte } });
    if (params.kickoffTimeLt) conditions.push({ kickoffTime: { lt: params.kickoffTimeLt } });
    if (params.status) conditions.push({ status: params.status });
    if (params.leagueId) conditions.push({ leagueId: params.leagueId });
    const cursor = params.cursor ? decodeRankedCursor(params.cursor) : null;

    // The league order is computed in memory (rank is not a column), so the page is cut from the
    // fully sorted list; the cursor is the last returned id plus its position. Bounded by
    // SPORTS_RANKED_READ_CAP (one day, or every live match: far below it in practice).
    const rows = await this.prisma.matchData.findMany({
      where: conditions.length > 0 ? { AND: conditions } : undefined,
      orderBy: [{ kickoffTime: 'asc' }, { id: 'asc' }],
      take: SPORTS_RANKED_READ_CAP,
    });
    const meta = await this.loadLeagueMeta(rows.map((r) => r.leagueId), true);
    const sorted = this.sortRanked(rows, meta);

    let start = 0;
    if (cursor) {
      const at = sorted.findIndex((r) => r.id === cursor.id);
      start = at >= 0 ? at + 1 : Math.min(cursor.offset ?? 0, sorted.length);
    }
    const pageRows = sorted.slice(start, start + limit);
    const items = await this.withKickoffAlerts(
      pageRows.map((row) => this.toPublicMatchSummary(row, meta)),
      params.viewerId,
    );
    const last = pageRows[pageRows.length - 1];
    const hasMore = start + limit < sorted.length;
    const nextCursor = hasMore && last ? encodeRankedCursor({ id: last.id, offset: start + pageRows.length }) : null;

    return { items, nextCursor };
  }

  // GET /sports/matches/:id — the one endpoint that can bootstrap a match Postgres has never seen
  // before (e.g. an id from a date this service never refreshed). Unlike every other method in this
  // service, a genuine upstream failure here IS allowed to propagate as a 503 (via the caller —
  // see sports-matches.controller.ts) when there's no existing row to fall back on, since there is
  // nothing to degrade to.
  async getMatchById(externalRef: string, viewerId?: string): Promise<PublicMatchListItem> {
    let row = await this.prisma.matchData.findUnique({ where: { externalRef } });
    const summaryTtl = row ? this.ttlForPhase(this.refreshPhase(row)) : this.liveTtl;
    const isFresh = row != null && Date.now() - row.updatedAt.getTime() < summaryTtl * 1000;

    // Only the provider's own (numeric) match ids are ever looked up upstream. Anything else that is not already stored is
    // simply not a match, so no call is spent on it.
    if (!row && !PROVIDER_MATCH_ID_PATTERN.test(externalRef)) throw new NotFoundException('Match not found');

    if (!isFresh) {
      const lockKey = row ? this.matchLockKey(row, 'summary') : `sports:refresh:match:${externalRef}:summary`;
      const acquired = await this.refreshLock.tryAcquire(lockKey, summaryTtl);
      if (acquired) {
        try {
          const raw = await this.client.getMatchById(externalRef);
          row = await this.upsertMatch(raw);
        } catch (err) {
          if (err instanceof SportsDataNotFoundError) {
            if (!row) throw new NotFoundException('Match not found');
          } else if (!row) {
            // No cached fallback and the upstream call itself failed (network/5xx/budget) — genuinely
            // nothing to serve. A spent daily budget (or the anonymous ceiling) is a plain "try again later";
            // anything else propagates and the global filter turns it into a 5xx.
            if (err instanceof SportsDataBudgetExhaustedError) {
              throw new ServiceUnavailableException('Match details are unavailable right now. Please try again later.');
            }
            throw err;
          } else {
            this.logger.warn(
              `Sports-data refresh failed for match ${externalRef}, serving stale cache: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }
    }

    if (!row) throw new NotFoundException('Match not found');
    const meta = await this.loadLeagueMeta([row.leagueId], false);
    const [summary] = await this.withKickoffAlerts([this.toPublicMatchSummary(row, meta)], viewerId);
    return summary;
  }

  private async getMatchRowOrThrow(externalRef: string): Promise<MatchData> {
    const row = await this.prisma.matchData.findUnique({ where: { externalRef } });
    if (!row) throw new NotFoundException('Match not found');
    return row;
  }

  // GET /sports/matches/:id/stats
  async getMatchStatistics(externalRef: string): Promise<PublicMatchStatistics> {
    let row = await this.getMatchRowOrThrow(externalRef);
    const ttl = this.ttlForPhase(this.refreshPhase(row));
    const isFresh = this.isMatchDataFresh(row, row.statisticsUpdatedAt, ttl);

    await this.refreshIfStale(this.matchLockKey(row, 'stats'), ttl, isFresh, async () => {
      const raw = await this.client.getMatchStatistics(externalRef);
      row = await this.prisma.matchData.update({
        where: { externalRef },
        data: { statistics: raw as unknown as Prisma.InputJsonValue, statisticsUpdatedAt: new Date() },
      });
    });

    const cached = (row.statistics as unknown as Array<{ team: RawTeamRef; statistics: { displayName: string; value: number | string | null }[] }>) ?? [];
    const toTeamStats = (t: (typeof cached)[number] | undefined): PublicTeamStatistics | null =>
      t ? { team: toPublicTeamRef(String(t.team.id), t.team.name, t.team.logo ?? null), statistics: t.statistics.map((s) => ({ label: s.displayName, value: s.value })) } : null;

    const home = cached.find((t) => String(t.team.id) === row.homeTeamId) ?? cached[0];
    const away = cached.find((t) => String(t.team.id) === row.awayTeamId) ?? cached[1];

    // Team-level statistics never include these two vendor-only metrics, so each is hasData=false and the
    // signal is the provider capability alone. Flipping SPORTS_DATA_PROVIDER in
    // sports-data-provider.constants.ts is what changes these values — no edit here.
    const availability: PublicMatchAvailability = {
      pressureIndex: this.availabilityFor('pressureIndex', false),
      shotMaps: this.availabilityFor('shotMaps', false),
    };

    return { home: toTeamStats(home), away: toTeamStats(away), updatedAt: row.statisticsUpdatedAt?.toISOString() ?? null, availability };
  }

  // GET /sports/matches/:id/box-score. Called only from the Match Centre's Statistics tab, never from a
  // list endpoint, so one vendor call is spent per match a user actually opens. Same cache-through shape
  // as the other sub-resources: a failed refresh serves the last stored box score.
  async getMatchBoxScore(externalRef: string): Promise<PublicMatchBoxScore> {
    let row = await this.getMatchRowOrThrow(externalRef);
    const phase = this.refreshPhase(row);
    const ttl = phase === 'live' ? this.boxScoreLiveTtl : this.ttlForPhase(phase);
    const isFresh = this.isMatchDataFresh(row, row.boxScoreUpdatedAt, ttl);

    await this.refreshIfStale(this.matchLockKey(row, 'boxscore'), ttl, isFresh, async () => {
      const raw = await this.client.getMatchBoxScore(externalRef);
      row = await this.prisma.matchData.update({
        where: { externalRef },
        data: { boxScore: raw as unknown as Prisma.InputJsonValue, boxScoreUpdatedAt: new Date() },
      });
    });

    const cached = (row.boxScore as unknown as RawBoxScoreTeam[] | null) ?? [];
    const homeRaw = cached.find((t) => String(t.team.id) === row.homeTeamId) ?? cached[0];
    const awayRaw = cached.find((t) => String(t.team.id) === row.awayTeamId) ?? cached[1];
    const home = homeRaw ? toPublicTeamBoxScore(homeRaw) : null;
    const away = awayRaw && awayRaw !== homeRaw ? toPublicTeamBoxScore(awayRaw) : null;

    // hasData is taken from what is actually cached, so 'available' is never claimed for an empty row.
    const players = [...(home?.players ?? []), ...(away?.players ?? [])];
    const availability: PublicMatchBoxScoreAvailability = {
      playerRatings: this.availabilityFor('playerRatings', players.some((p) => p.rating != null)),
      expectedGoals: this.availabilityFor('expectedGoals', players.some((p) => p.expectedGoals != null)),
    };

    return { home, away, updatedAt: row.boxScoreUpdatedAt?.toISOString() ?? null, availability };
  }

  // GET /sports/matches/:id/lineups — also derives `substitutions` from the already-cached `events`
  // column (see PublicLineups's own comment); does NOT itself fetch events.
  async getMatchLineups(externalRef: string): Promise<PublicLineups> {
    let row = await this.getMatchRowOrThrow(externalRef);
    const ttl = this.ttlForPhase(this.refreshPhase(row));
    const isFresh = this.isMatchDataFresh(row, row.lineupsUpdatedAt, ttl);

    await this.refreshIfStale(this.matchLockKey(row, 'lineups'), ttl, isFresh, async () => {
      const raw = await this.client.getMatchLineups(externalRef);
      row = await this.prisma.matchData.update({
        where: { externalRef },
        data: { lineups: raw as unknown as Prisma.InputJsonValue, lineupsUpdatedAt: new Date() },
      });
    });

    const lineups = row.lineups as unknown as RawLineups | null;
    const toTeamLineup = (side: 'home' | 'away'): PublicTeamLineup => {
      const raw = lineups ? lineups[`${side}Team`] : null;
      const teamRef = toPublicTeamRef(
        side === 'home' ? row.homeTeamId : row.awayTeamId,
        side === 'home' ? row.homeTeamName : row.awayTeamName,
        side === 'home' ? row.homeTeamLogo : row.awayTeamLogo,
      );
      const rows = raw?.initialLineup ?? [];
      return {
        team: teamRef,
        formation: raw?.formation ?? null,
        rows: rows.map((r) => r.map(toPublicLineupPlayer)),
        startingXI: rows.flat().map(toPublicLineupPlayer),
        substitutes: (raw?.substitutes ?? []).map(toPublicLineupPlayer),
        missingPlayers: (raw?.missingPlayers ?? []).map(toPublicLineupPlayer),
        coach: raw?.coach ?? null,
      };
    };

    const cachedEvents = normalizeProviderEvents((row.events as unknown as RawMatchEvent[] | null) ?? []);
    const substitutions: PublicSubstitution[] = cachedEvents
      .filter((e) => e.type === 'Substitution')
      .map((e) => ({
        minute: parseEventMinuteLocal(e.time).minute,
        side: sideFor(e.team, row.homeTeamId ?? ''),
        playerOff: e.substituted ?? null,
        playerOn: e.player ?? null,
      }))
      .sort((a, b) => a.minute - b.minute);

    // No pre-match predicted XI is cached, so hasData=false. Capability comes from sports-data-provider.constants.ts.
    return {
      home: toTeamLineup('home'),
      away: toTeamLineup('away'),
      substitutions,
      expectedLineups: this.availabilityFor('expectedLineups', false),
      updatedAt: row.lineupsUpdatedAt?.toISOString() ?? null,
    };
  }

  // GET /sports/top-scorers?league=&season= — no vendor call, no DB read. Availability comes from
  // sports-data-provider.constants.ts (see PublicTopScorers).
  // `season` is passed through as given rather than resolved from the standings cache: unlike standings,
  // there is no cached row to default to, and inventing a season here would be a fabricated value.
  getTopScorers(params: { league: string; season?: string }): PublicTopScorers {
    return {
      leagueId: params.league,
      season: params.season ?? null,
      availability: this.availabilityFor('topScorers', false),
      items: [],
    };
  }

  // GET /sports/matches/:id/events — Decision Log candidate (see README), the "Live Commentary"
  // data source. Returned NEWEST-FIRST per the Figma design's own Decision Log #316.
  async getMatchEvents(externalRef: string): Promise<PublicMatchEvents> {
    let row = await this.getMatchRowOrThrow(externalRef);
    const phase = row.status as MatchPhase;
    const ttl = this.ttlForPhase(this.refreshPhase(row));
    const isFresh = this.isMatchDataFresh(row, row.eventsUpdatedAt, ttl);

    await this.refreshIfStale(this.matchLockKey(row, 'events'), ttl, isFresh, async () => {
      const raw = await this.client.getMatchEvents(externalRef);
      row = await this.prisma.matchData.update({
        where: { externalRef },
        data: { events: raw as unknown as Prisma.InputJsonValue, eventsUpdatedAt: new Date() },
      });
    });

    const raw = normalizeProviderEvents((row.events as unknown as RawMatchEvent[] | null) ?? []);
    const items: PublicEvent[] = raw.map((e) => {
      const { minute, addedTime } = parseEventMinuteLocal(e.time);
      return {
        minute,
        addedTime,
        displayMinute: addedTime > 0 ? `${minute}+${addedTime}'` : `${minute}'`,
        type: e.type,
        side: sideFor(e.team, row.homeTeamId ?? ''),
        player: e.player ?? null,
        assist: e.assist ?? null,
        detail: e.substituted ? `Replaced ${e.substituted}` : null,
      };
    });

    // Synthetic KICK OFF / HALF TIME / FULL TIME period markers, per the Figma design's own §2.1
    // ("KICK OFF / HALF TIME / FULL TIME period markers") — derived from the match's own
    // status/phase, never a separate upstream call.
    const markers: PublicEvent[] = [{ minute: 0, addedTime: 0, displayMinute: "0'", type: 'Kick Off', side: null, player: null, assist: null, detail: null }];
    if (items.some((e) => e.minute >= 45) || phase === 'finished') {
      markers.push({ minute: 45, addedTime: 0, displayMinute: "45'", type: 'Half Time', side: null, player: null, assist: null, detail: null });
    }
    if (phase === 'finished') {
      markers.push({ minute: 90, addedTime: 0, displayMinute: "90'", type: 'Full Time', side: null, player: null, assist: null, detail: null });
    }

    const combined = [...items, ...markers].sort((a, b) => b.minute - a.minute || b.addedTime - a.addedTime);

    return { items: combined, updatedAt: row.eventsUpdatedAt?.toISOString() ?? null };
  }

  // GET /sports/matches/:id/momentum — Decision Log candidate (see README). Pure computation over
  // the SAME cached `events` document as getMatchEvents (ensures events are fresh via the identical
  // lock/TTL, never a separate momentum-specific Highlightly call — none exists to call).
  async getMatchMomentum(externalRef: string): Promise<PublicMomentum> {
    let row = await this.getMatchRowOrThrow(externalRef);
    const phase = row.status as MatchPhase;
    const ttl = this.ttlForPhase(this.refreshPhase(row));
    const isFresh = this.isMatchDataFresh(row, row.eventsUpdatedAt, ttl);

    await this.refreshIfStale(this.matchLockKey(row, 'events'), ttl, isFresh, async () => {
      const raw = await this.client.getMatchEvents(externalRef);
      row = await this.prisma.matchData.update({
        where: { externalRef },
        data: { events: raw as unknown as Prisma.InputJsonValue, eventsUpdatedAt: new Date() },
      });
    });

    const raw = normalizeProviderEvents((row.events as unknown as RawMatchEvent[] | null) ?? []);
    const chart = deriveMomentum(raw, row.homeTeamId ?? '', phase === 'live', undefined, {
      home: row.homeScore,
      away: row.awayScore,
    });
    return { ...chart, updatedAt: row.eventsUpdatedAt?.toISOString() ?? null };
  }

  // GET /sports/matches/:id/h2h
  async getHeadToHead(externalRef: string): Promise<PublicHeadToHead> {
    let row = await this.getMatchRowOrThrow(externalRef);
    const isFresh = row.h2hUpdatedAt != null && Date.now() - row.h2hUpdatedAt.getTime() < this.h2hTtl * 1000;
    const homeTeamId = row.homeTeamId;
    const awayTeamId = row.awayTeamId;

    if (homeTeamId && awayTeamId) {
      await this.refreshIfStale(`sports:refresh:match:${externalRef}:h2h`, this.h2hTtl, isFresh, async () => {
        const raw = await this.client.getHeadToHead(homeTeamId, awayTeamId);
        row = await this.prisma.matchData.update({
          where: { externalRef },
          data: { h2h: raw as unknown as Prisma.InputJsonValue, h2hUpdatedAt: new Date() },
        });
      });
    }

    const meetings = (row.h2h as unknown as RawMatch[] | null) ?? [];
    const aggregate = {
      played: 0,
      homeTeamWins: 0,
      awayTeamWins: 0,
      draws: 0,
      homeTeamGoals: 0,
      awayTeamGoals: 0,
      bothTeamsScored: 0,
      cleanSheetsHome: 0,
      cleanSheetsAway: 0,
    };

    for (const m of meetings) {
      const { home, away } = parseScore(m.state.score?.current);
      if (home == null || away == null) continue;
      const meetingHomeIsCurrentHome = String(m.homeTeam.id) === homeTeamId;
      const thisHomeTeamGoals = meetingHomeIsCurrentHome ? home : away;
      const thisAwayTeamGoals = meetingHomeIsCurrentHome ? away : home;
      aggregate.played += 1;
      aggregate.homeTeamGoals += thisHomeTeamGoals;
      aggregate.awayTeamGoals += thisAwayTeamGoals;
      if (thisHomeTeamGoals > 0 && thisAwayTeamGoals > 0) aggregate.bothTeamsScored += 1;
      if (thisAwayTeamGoals === 0) aggregate.cleanSheetsHome += 1;
      if (thisHomeTeamGoals === 0) aggregate.cleanSheetsAway += 1;
      if (thisHomeTeamGoals > thisAwayTeamGoals) aggregate.homeTeamWins += 1;
      else if (thisAwayTeamGoals > thisHomeTeamGoals) aggregate.awayTeamWins += 1;
      else aggregate.draws += 1;
    }

    return {
      meetings: meetings.map((m) => this.rawMatchToSummary(m)),
      aggregate,
      recentForm: await this.loadRecentForm(homeTeamId, awayTeamId),
      updatedAt: row.h2hUpdatedAt?.toISOString() ?? null,
    };
  }

  // Two provider calls at most, cached per team for the head-to-head TTL. Any failure (provider,
  // budget, Redis) gives null: the head-to-head read never fails because of recent form.
  private async loadRecentForm(
    homeTeamId: string | null,
    awayTeamId: string | null,
  ): Promise<PublicHeadToHead['recentForm']> {
    if (!homeTeamId || !awayTeamId) return null;
    try {
      const [home, away] = await Promise.all([this.lastFive(homeTeamId), this.lastFive(awayTeamId)]);
      if (!home || !away) return null;
      return {
        home: home.map((m) => this.rawMatchToSummary(m)),
        away: away.map((m) => this.rawMatchToSummary(m)),
      };
    } catch (err) {
      this.logger.warn(`Recent form unavailable: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  // null while another request holds the refresh lock and nothing is cached yet.
  private async lastFive(teamId: string): Promise<RawMatch[] | null> {
    const key = `sports:lastfive:team:${teamId}`;
    const cached = await this.refreshLock.readCached(key);
    if (cached) return JSON.parse(cached) as RawMatch[];
    if (!(await this.refreshLock.tryAcquire(`${key}:refresh`, this.h2hTtl))) return null;
    const rows = await this.client.getLastFiveGames(teamId);
    await this.refreshLock.writeCached(key, JSON.stringify(rows), this.h2hTtl);
    return rows;
  }

  // GET /sports/teams/:teamId/recent-matches (CH-H27). The team's finished matches, newest first, one
  // season after another starting with the current calendar year. A season is only fetched when the
  // requested page reaches into it. `offset` counts within the list after `exclude` is removed.
  async getTeamRecentMatches(teamId: string, query: ListTeamRecentMatchesQueryDto): Promise<PublicTeamRecentMatches> {
    const offset = query.offset ?? 0;
    const end = Math.min(offset + (query.limit ?? TEAM_RECENT_DEFAULT_LIMIT), TEAM_RECENT_MAX_MATCHES);
    const seen = new Set(query.exclude?.split(',') ?? []);
    const found: PublicMatchSummary[] = [];
    const year = new Date().getUTCFullYear();

    // One past the page, so nextOffset is only given when there really is another match.
    for (let back = 0; back < TEAM_RECENT_MAX_SEASONS && found.length <= end; back += 1) {
      let season: PublicMatchSummary[];
      try {
        season = await this.teamSeason(teamId, year - back);
      } catch (err) {
        this.logger.warn(`Team matches unavailable: ${err instanceof Error ? err.message : String(err)}`);
        throw new ServiceUnavailableException('Older matches are unavailable right now. Please try again.');
      }
      for (const match of season) {
        if (seen.has(match.id)) continue;
        seen.add(match.id);
        found.push(match);
      }
    }

    return {
      items: found.slice(offset, end),
      nextOffset: found.length > end && end < TEAM_RECENT_MAX_MATCHES ? end : null,
    };
  }

  // The provider has no teamId filter on /matches, so a season is the home list and the away list.
  private async teamSeason(teamId: string, season: number): Promise<PublicMatchSummary[]> {
    const key = `sports:teammatches:${teamId}:${season}`;
    const cached = await this.refreshLock.readCached(key);
    if (cached) return JSON.parse(cached) as PublicMatchSummary[];

    let load = this.teamSeasonLoads.get(key);
    if (!load) {
      load = this.fetchTeamSeason(teamId, season)
        .then(async (rows) => {
          await this.refreshLock.writeCached(key, JSON.stringify(rows), TEAM_RECENT_CACHE_TTL_SECONDS);
          return rows;
        })
        .finally(() => this.teamSeasonLoads.delete(key));
      this.teamSeasonLoads.set(key, load);
    }
    return load;
  }

  private async fetchTeamSeason(teamId: string, season: number): Promise<PublicMatchSummary[]> {
    const pages = await Promise.all([
      this.client.getMatches({ homeTeamId: teamId, season, limit: 100 }),
      this.client.getMatches({ awayTeamId: teamId, season, limit: 100 }),
    ]);
    const byId = new Map<string, PublicMatchSummary>();
    for (const raw of pages.flatMap((page) => page.items)) {
      if (!raw.homeTeam || !raw.awayTeam || !raw.state?.description || !(Date.parse(raw.date) < Date.now())) continue;
      if (derivePhase(raw.state.description) !== 'finished') continue;
      byId.set(String(raw.id), this.rawMatchToSummary(raw));
    }
    return [...byId.values()].sort((a, b) => b.kickoffTime.localeCompare(a.kickoffTime));
  }

  private rawMatchToSummary(raw: RawMatch): PublicMatchSummary {
    const phase = derivePhase(raw.state.description);
    const { home, away } = parseScore(raw.state.score?.current);
    return {
      id: String(raw.id),
      competition: raw.league?.name ?? 'Unknown competition',
      league: {
        id: raw.league ? String(raw.league.id) : null,
        name: raw.league?.name ?? null,
        season: raw.league?.season != null ? String(raw.league.season) : null,
        round: raw.round ?? null,
        // Head-to-head meetings carry no cached league metadata: rank by id/name only, country unknown.
        rank: leagueRank({ id: raw.league ? String(raw.league.id) : null, name: raw.league?.name ?? null, country: null }),
        country: null,
      },
      venue: formatVenue(raw.venue),
      kickoffTime: new Date(raw.date).toISOString(),
      status: phase,
      statusDetail: raw.state.description,
      homeTeam: toPublicTeamRef(String(raw.homeTeam.id), raw.homeTeam.name, raw.homeTeam.logo ?? null),
      awayTeam: toPublicTeamRef(String(raw.awayTeam.id), raw.awayTeam.name, raw.awayTeam.logo ?? null),
      homeScore: home,
      awayScore: away,
      score: raw.state.score?.current ?? null,
    };
  }

  // GET /sports/standings?league=&season= — `season` defaults to whatever's already cached for this
  // league (a real, existing Standing row), falling back only to a computed current-year guess if
  // NOTHING has ever been cached for this league at all. This is a disclosed judgment call, not an
  // invented default masquerading as a real one — see GetStandingsQueryDto's own comment and README.
  private async resolveSeason(leagueId: string, requested: string | undefined): Promise<string> {
    if (requested) return requested;
    const latest = await this.prisma.standing.findFirst({ where: { leagueId }, orderBy: { updatedAt: 'desc' } });
    if (latest) return latest.season;
    return String(new Date().getUTCFullYear());
  }

  // Capability-gated shaping: `form` is only ever added when the active provider is documented to
  // supply it, and only when this row actually has data. Otherwise the key is ABSENT — never null, [] or
  // any other placeholder that a client could mistake for "this team has no recent results".
  private toPublicStandingRow(r: RawStandingRow): PublicStandingRow {
    const row: PublicStandingRow = {
      position: r.position,
      team: toPublicTeamRef(String(r.team.id), r.team.name, r.team.logo ?? null),
      points: r.points,
      played: r.total.games,
      won: r.total.wins,
      drawn: r.total.draws,
      lost: r.total.loses,
      goalsFor: r.total.scoredGoals,
      goalsAgainst: r.total.receivedGoals,
      goalDifference: r.total.scoredGoals - r.total.receivedGoals,
    };
    if (this.supports('standingsForm') && Array.isArray(r.form)) {
      const form = r.form.map((c) => String(c).toUpperCase()).filter((c): c is 'W' | 'D' | 'L' => c === 'W' || c === 'D' || c === 'L');
      if (form.length > 0) row.form = form;
    }
    return row;
  }

  async getStandings(query: GetStandingsQueryDto): Promise<PublicStandings> {
    const season = await this.resolveSeason(query.league, query.season);
    let row = await this.prisma.standing.findUnique({ where: { leagueId_season: { leagueId: query.league, season } } });
    const isFresh = row != null && Date.now() - row.updatedAt.getTime() < this.standingsTtl * 1000;

    await this.refreshIfStale(`sports:refresh:standings:${query.league}:${season}`, this.standingsTtl, isFresh, async () => {
      const groups = await this.client.getStandings(query.league, season);
      row = await this.prisma.standing.upsert({
        where: { leagueId_season: { leagueId: query.league, season } },
        update: { table: groups as unknown as Prisma.InputJsonValue },
        create: { leagueId: query.league, season, table: groups as unknown as Prisma.InputJsonValue },
      });
    });

    const groups = (row?.table as unknown as { name?: string | null; standings: RawStandingRow[] }[] | undefined) ?? [];
    // Name and country come from the stored league metadata only (`false`: never a vendor call).
    const league = (await this.loadLeagueMeta([query.league], false)).get(query.league);
    const rules = leagueZoneRules({ id: query.league, name: league?.name ?? null, country: league?.countryName ?? null });
    const present = new Set<StandingsZone>();
    const publicGroups: PublicStandingsGroup[] = groups.map((g) => ({
      name: g.name ?? null,
      rows: g.standings.map((r) => {
        const publicRow = this.toPublicStandingRow(r);
        const zone = rules ? zoneFor(rules, publicRow.position, g.standings.length) : undefined;
        if (zone) {
          publicRow.zone = zone;
          present.add(zone);
        }
        return publicRow;
      }),
    }));
    const result: PublicStandings = {
      leagueId: query.league,
      season,
      groups: publicGroups,
      updatedAt: row?.updatedAt?.toISOString() ?? null,
    };
    if (present.size > 0) {
      result.zones = (Object.keys(STANDINGS_ZONE_LABELS) as StandingsZone[])
        .filter((zone) => present.has(zone))
        .map((zone) => ({ zone, label: STANDINGS_ZONE_LABELS[zone] }));
    }
    return result;
  }

  // GET /sports/highlights/:matchId — no pagination (see cursor.util.ts's own comment: a single
  // match's highlight-clip count is naturally small, unlike a day's worth of fixtures).
  async getHighlights(matchId: string): Promise<PublicHighlights> {
    let row = await this.getMatchRowOrThrow(matchId);
    const isFresh = row.highlightsUpdatedAt != null && Date.now() - row.highlightsUpdatedAt.getTime() < this.highlightsTtl * 1000;

    await this.refreshIfStale(`sports:refresh:match:${matchId}:highlights`, this.highlightsTtl, isFresh, async () => {
      const params: ListHighlightsParams = { matchId, limit: 40 };
      const page = await this.client.getHighlights(params);
      row = await this.prisma.matchData.update({
        where: { externalRef: matchId },
        data: { highlights: page.items as unknown as Prisma.InputJsonValue, highlightsUpdatedAt: new Date() },
      });
    });

    const items = (row.highlights as unknown as RawHighlight[] | null) ?? [];
    return {
      items: items.map((h) => ({
        id: String(h.id),
        type: h.type,
        title: h.title,
        description: h.description ?? null,
        thumbnailUrl: h.imgUrl ?? null,
        url: h.url,
        embedUrl: h.embedUrl ?? null,
        source: h.source ?? null,
        category: h.category ?? null,
      })),
      updatedAt: row.highlightsUpdatedAt?.toISOString() ?? null,
    };
  }
}

// Re-export so callers catching budget exhaustion don't need to import from sports-data/ directly.
export { SportsDataBudgetExhaustedError };
