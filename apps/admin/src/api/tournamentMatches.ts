// Tournament matches, fixtures, standings and progression (TRN-4D) -- services/api `admin/tournaments/:id/matches*`,
// `.../stages/:stageId/{generate,generate-all,standings,standings-order,progression}` and `.../matches/schedule`
// (TRN-4A, TRN-4B; README in services/api/src/modules/tournaments). Open to the tournament coordinator, the admin and the
// superadmin (MATCH_STAFF_ROLES); an editor and a moderator are refused with the role 403. Reopen names `superadmin` (the admin
// passes it). The shapes below are copied from the services, not from the TRN-4C frames: where they differ the API wins.
//
// PEOPLE. A player is a username (`publicName` is the username, or a neutral placeholder: never a real name). The emergency
// contact is a person's contact detail: it is read by `revealEmergencyContact` only, and the caller keeps it in component state
// only (never a URL, a title, storage, analytics, an error message or a log line). This file never logs or stores a response.
import { adminFetch, AdminApiError } from "./adminClient";
import type { Clearance, TournamentDetail } from "./tournaments";

export type MatchStatus = "scheduled" | "postponed" | "cancelled" | "result_entered" | "confirmed" | "disputed";
export const MATCH_STATUSES: MatchStatus[] = ["scheduled", "postponed", "cancelled", "result_entered", "confirmed", "disputed"];
export type ResultType = "played" | "walkover";

/** Typo guards the API checks (tournament-match.constants.ts), so a form can say so before the request. */
export const MAX_MATCH_SCORE = 99;
export const MAX_GOAL_MINUTE = 200;
export const MAX_SHIRT_NUMBER = 99;
export const MATCH_NOTE_MAX = 300;
export const MATCH_VENUE_MAX = 120;
export const MATCH_ROUND_LABEL_MAX = 60;
export const MATCH_GROUP_LABEL_MAX = 40;
export const MATCH_SLOT_MAX = 80;
export const MAX_MATCH_ROUND = 99;
export const MAX_MATCH_NUMBER = 99_999;
export const REVEAL_REASON_MIN = 5;
export const REVEAL_REASON_MAX = 300;
/** The API's bounds on the three tournament settings (tournament-match.constants.ts). */
export const TEAM_SHEET_MAX_BOUNDS = { min: 1, max: 99 };
export const TEAM_SHEET_CLOSES_MINUTES_BOUNDS = { min: 0, max: 7 * 24 * 60 };
export const DISPUTE_WINDOW_HOURS_BOUNDS = { min: 1, max: 30 * 24 };
/** Stage settings bounds (tournament-stage.constants.ts STAGE_SETTING_BOUNDS). */
export const STAGE_SETTING_BOUNDS = {
  groupCount: { min: 1, max: 64 },
  groupSize: { min: 2, max: 64 },
  qualifiersPerGroup: { min: 1, max: 64 },
  bestRunnersUp: { min: 0, max: 64 },
  qualifiersPerArea: { min: 1, max: 64 },
  points: { min: 0, max: 20 },
  walkoverScore: { min: 1, max: 20 },
  matchLengthMinutes: { min: 1, max: 600 },
} as const;
export const SCHEDULE_INTERVAL_BOUNDS = { min: 1, max: 24 * 60 };
export const SCHEDULE_SLOTS_PER_VENUE_BOUNDS = { min: 1, max: 64 };
export const SEED_MAX = 64;

export interface MatchSide {
  entryId: string | null;
  teamId: string | null;
  teamName: string | null;
  areaName: string | null;
  /** Text for a side that is waiting for a result ("winner of match 3", "Group A, 1st"). Null when a team is set. */
  slot: string | null;
}

export interface MatchResult {
  type: ResultType;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  winner: "home" | "away" | null;
}

export interface StaffMatch {
  id: string;
  stageId: string;
  stageName: string;
  areaId: string | null;
  areaName: string | null;
  groupLabel: string | null;
  round: number | null;
  roundLabel: string | null;
  matchNumber: number | null;
  tieNumber: number | null;
  leg: number | null;
  home: MatchSide;
  away: MatchSide;
  scheduledAt: string | null;
  venueName: string | null;
  status: MatchStatus;
  published: boolean;
  publishedAt: string | null;
  mustHaveWinner: boolean;
  result: MatchResult | null;
  resultEnteredAt: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MatchList {
  items: StaffMatch[];
  nextCursor: string | null;
  disputedCount: number;
}

export interface SheetPlayer {
  tournamentPlayerId: string;
  /** The username, or the neutral placeholder. Never a real name. */
  publicName: string;
  username: string | null;
  shirtNumber: number | null;
  clearance: Clearance;
}

export interface MatchGoalView {
  id: string;
  entryId: string;
  side: "home" | "away";
  ownGoal: boolean;
  minute: number | null;
  /** `publicName` is "Player withdrawn" for a scorer who is no longer cleared. */
  player: { tournamentPlayerId: string; publicName: string; withdrawn: boolean } | null;
}

export interface MatchHistoryRow {
  action: string;
  at: string;
  notes: string | null;
}

/** What reopening a confirmed knockout result does to the next match that holds its winner. Null when it does nothing to any. */
export interface ReopenImpact {
  matchNumber: number | null;
  roundLabel: string | null;
  winnerName: string;
  /** True when that match already has a result: the API refuses the reopen (`dependent_has_result`) until that match is reopened first. */
  hasResult: boolean;
}

export interface MatchDetail extends StaffMatch {
  timezone: string | null;
  reopenImpact: ReopenImpact | null;
  teamSheets: { home: SheetPlayer[]; away: SheetPlayer[] };
  goals: MatchGoalView[];
  dispute: { disputedAt: string; note: string | null; resolvedAt: string | null; resolutionNote: string | null } | null;
  staffNote: string | null;
  history: MatchHistoryRow[];
}

const base = (id: string) => `/admin/tournaments/${encodeURIComponent(id)}`;
const seg = (value: string) => encodeURIComponent(value);

function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** The API's machine code on a refusal (`tournament_not_found`, `superadmin_only`, `tie_level`, ...), if it sent one. */
export function errorCode(err: unknown): string | null {
  if (!(err instanceof AdminApiError)) return null;
  const body = err.body;
  if (typeof body === "object" && body !== null && "code" in body && typeof (body as { code: unknown }).code === "string") {
    return (body as { code: string }).code;
  }
  return null;
}

// ---------- matches ----------

export interface MatchFilters {
  stageId?: string;
  areaId?: string;
  status?: MatchStatus | "";
  entryId?: string;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
}

export function listMatches(tournamentId: string, f: MatchFilters = {}) {
  return adminFetch<MatchList>(`${base(tournamentId)}/matches${query({ ...f })}`);
}

export function getMatch(tournamentId: string, matchId: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}`);
}

export interface MatchFieldsInput {
  /** A UTC instant (ISO 8601). Null clears the time. */
  scheduledAt?: string | null;
  venueName?: string | null;
  round?: number | null;
  roundLabel?: string | null;
  groupLabel?: string | null;
  matchNumber?: number | null;
  homeEntryId?: string | null;
  awayEntryId?: string | null;
  homeSlot?: string | null;
  awaySlot?: string | null;
  mustHaveWinner?: boolean;
}

export function createMatch(tournamentId: string, input: MatchFieldsInput & { stageId: string; areaId?: string | null }) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches`, { method: "POST", body: input });
}

export function updateMatch(tournamentId: string, matchId: string, input: MatchFieldsInput) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}`, { method: "PATCH", body: input });
}

export function postponeMatch(tournamentId: string, matchId: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/postpone`, { method: "POST", body: {} });
}

export function cancelMatch(tournamentId: string, matchId: string, note?: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/cancel`, { method: "POST", body: note ? { note } : {} });
}

export function rescheduleMatch(tournamentId: string, matchId: string, scheduledAt: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/reschedule`, { method: "POST", body: { scheduledAt } });
}

export interface ResultGoalInput {
  /** The side credited with the goal. For an own goal, the side that benefits. */
  entryId: string;
  tournamentPlayerId?: string | null;
  ownGoal?: boolean;
  minute?: number | null;
}

export interface ResultInput {
  resultType: ResultType;
  homeScore?: number | null;
  awayScore?: number | null;
  homePenalties?: number | null;
  awayPenalties?: number | null;
  walkoverWinnerEntryId?: string | null;
  goals?: ResultGoalInput[] | null;
}

export function enterResult(tournamentId: string, matchId: string, input: ResultInput) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/result`, { method: "POST", body: input });
}

export function confirmMatch(tournamentId: string, matchId: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/confirm`, { method: "POST", body: {} });
}

/** With `result`: the corrected (or the same) result is entered. Without: the original result stands and is confirmed. */
export function resolveDispute(tournamentId: string, matchId: string, input: { resolutionNote: string; result?: ResultInput }) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/resolve-dispute`, { method: "POST", body: input });
}

export function publishMatch(tournamentId: string, matchId: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/publish`, { method: "POST", body: {} });
}

export function unpublishMatch(tournamentId: string, matchId: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/unpublish`, { method: "POST", body: {} });
}

export function publishStage(tournamentId: string, stageId: string, areaId?: string | null) {
  return adminFetch<unknown>(`${base(tournamentId)}/matches/publish`, { method: "POST", body: { stageId, ...(areaId ? { areaId } : {}) } });
}

/** Superadmin and admin. A coordinator is refused with the role 403. */
export function reopenMatch(tournamentId: string, matchId: string) {
  return adminFetch<MatchDetail>(`${base(tournamentId)}/matches/${seg(matchId)}/reopen`, { method: "POST", body: {} });
}

export function setTeamSheet(tournamentId: string, matchId: string, entryId: string, players: Array<{ tournamentPlayerId: string; shirtNumber?: number | null }>) {
  return adminFetch<unknown>(`${base(tournamentId)}/matches/${seg(matchId)}/team-sheet/${seg(entryId)}`, { method: "PUT", body: { players } });
}

// ---------- the emergency-contact reveal (match-day injury) ----------

export interface RevealedContact {
  /** The player's username (or the neutral placeholder). */
  player: string;
  emergencyContact: { name: string | null; relationship: string | null; phone: string | null };
}

/**
 * POST .../matches/:matchId/players/:playerId/emergency-contact { reason }. Coordinator, admin and superadmin. The reason (5 to 300
 * characters) is written to the action log BEFORE anything is returned. The answer is `Cache-Control: no-store`.
 *
 * The caller holds the answer in component state ONLY and drops it on Hide, on timeout, on a route change and on unmount. It must
 * never reach a URL, router state, a title, storage, analytics, an error message or a log line, so this function returns the raw
 * answer and nothing here keeps a copy.
 */
export function revealEmergencyContact(tournamentId: string, matchId: string, playerId: string, reason: string) {
  return adminFetch<RevealedContact>(`${base(tournamentId)}/matches/${seg(matchId)}/players/${seg(playerId)}/emergency-contact`, {
    method: "POST",
    body: { reason },
    cache: "no-store",
  });
}

// ---------- fixtures (TRN-4B) ----------

export interface GeneratedSide {
  entryId: string | null;
  teamName: string | null;
  slot: string | null;
}

export interface GeneratedMatch {
  matchNumber: number | null;
  groupLabel: string | null;
  round: number | null;
  roundLabel: string | null;
  tieNumber: number | null;
  leg: number | null;
  mustHaveWinner: boolean;
  home: GeneratedSide;
  away: GeneratedSide;
}

export interface FixtureSummary {
  entries: number;
  matches: number;
  rounds: number;
  byes: number;
  groups: number[];
  qualifiers: number | null;
  knockoutSize: number | null;
}

export interface GenerateResult {
  preview: boolean;
  stageId: string;
  areaId: string | null;
  format: string;
  seed: string | null;
  replaced: number;
  summary: FixtureSummary;
  matches: GeneratedMatch[];
}

export interface GenerateInput {
  areaId?: string;
  preview?: boolean;
  seed?: string;
  replace?: boolean;
  pairings?: Array<{ homeEntryId: string; awayEntryId: string }>;
}

export function generateFixtures(tournamentId: string, stageId: string, input: GenerateInput) {
  return adminFetch<GenerateResult>(`${base(tournamentId)}/stages/${seg(stageId)}/generate`, { method: "POST", body: input });
}

export type GenerateAllArea = (GenerateResult & { areaName: string; ok: true }) | { areaId: string; areaName: string; ok: false; code: string; message: string };

export function generateAllFixtures(tournamentId: string, stageId: string, input: { preview?: boolean; seed?: string; replace?: boolean }) {
  return adminFetch<{ preview: boolean; stageId: string; areas: GenerateAllArea[]; matches: number }>(
    `${base(tournamentId)}/stages/${seg(stageId)}/generate-all`,
    { method: "POST", body: input },
  );
}

export interface ScheduleInput {
  stageId: string;
  areaId?: string;
  /** A wall time at the ground with NO offset ("2027-03-14T10:00"), read in the tournament's own zone by the API. */
  startsAt: string;
  intervalMinutes: number;
  venues?: string[];
  venueName?: string;
  slotsPerVenue?: number;
  preview?: boolean;
}

export interface ScheduleResult {
  preview: boolean;
  stageId: string;
  areaId: string | null;
  timezone: string;
  placed: Array<{ id: string; matchNumber: number | null; scheduledAt: string; venueName: string | null }>;
  unplaced: Array<{ id: string; matchNumber: number | null; reason: string }>;
}

export function scheduleMatches(tournamentId: string, input: ScheduleInput) {
  return adminFetch<ScheduleResult>(`${base(tournamentId)}/matches/schedule`, { method: "POST", body: input });
}

// ---------- standings and progression (TRN-4B) ----------

export interface StandingRow {
  entryId: string;
  teamId: string;
  withdrawn: boolean;
  manualOrder: boolean;
  position: number;
  teamName: string;
  areaName: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: Array<"W" | "D" | "L">;
  tiedUnresolved: boolean;
}

export interface StandingTable {
  groupLabel: string | null;
  rows: StandingRow[];
}

/** A tie nobody has broken: the teams (entry ids) that are level in this table. */
export interface UnresolvedTie {
  groupLabel: string | null;
  /** The position the level teams share. */
  fromPosition: number;
  entryIds: string[];
}

export interface Standings {
  stageId: string;
  areaId: string | null;
  settings: {
    pointsWin: number;
    pointsDraw: number;
    pointsLoss: number;
    tieBreakers: string[];
    walkoverScore: number;
  };
  excludeWithdrawn: boolean;
  tables: StandingTable[];
  unresolvedTies: UnresolvedTie[];
  nextCursor: string | null;
}

export function getStandings(tournamentId: string, stageId: string, q: { areaId?: string; group?: string; cursor?: string } = {}) {
  return adminFetch<Standings>(`${base(tournamentId)}/stages/${seg(stageId)}/standings${query({ ...q })}`);
}

export function setStandingsOrder(tournamentId: string, stageId: string, input: { areaId?: string; group?: string | null; entryIds: string[] }) {
  return adminFetch<Standings>(`${base(tournamentId)}/stages/${seg(stageId)}/standings-order`, {
    method: "PUT",
    body: { ...(input.areaId ? { areaId: input.areaId } : {}), ...(input.group ? { group: input.group } : {}), entryIds: input.entryIds },
  });
}

export interface ProgressionResult {
  preview: boolean;
  stageId: string;
  areaId: string | null;
  advances: Array<{ entryId: string; teamName: string | null; groupLabel: string | null; fromPosition: number; kind: "place" | "best" }>;
  slotsFilled: number;
}

export function runProgression(tournamentId: string, stageId: string, input: { areaId?: string; preview: boolean }) {
  return adminFetch<ProgressionResult>(`${base(tournamentId)}/stages/${seg(stageId)}/progression`, {
    method: "POST",
    body: { ...(input.areaId ? { areaId: input.areaId } : {}), preview: input.preview },
  });
}

// ---------- tournament settings, stage settings, start ----------

export interface TournamentSettingsInput {
  teamSheetMax?: number | null;
  teamSheetClosesMinutesBefore?: number | null;
  disputeWindowHours?: number | null;
}

/** PATCH admin/tournaments/:id with the three match settings: a gate that names `superadmin` (the admin passes it). */
export function updateTournamentSettings(tournamentId: string, input: TournamentSettingsInput) {
  return adminFetch<unknown>(base(tournamentId), { method: "PATCH", body: input });
}

export const SEEDING_MODES = ["random", "by_entry_order", "manual"] as const;
export type SeedingMode = (typeof SEEDING_MODES)[number];
export const TIE_BREAK_CODES = ["goal_difference", "goals_for", "head_to_head_points", "head_to_head_goal_difference", "wins", "fewest_goals_against"] as const;
export type TieBreakCode = (typeof TIE_BREAK_CODES)[number];

export interface StageSettingsValues {
  groupCount: number | null;
  groupSize: number | null;
  qualifiersPerGroup: number | null;
  bestRunnersUp: number | null;
  qualifiersPerArea: number | null;
  legs: number | null;
  pointsWin: number | null;
  pointsDraw: number | null;
  pointsLoss: number | null;
  tieBreakers: string[] | null;
  walkoverScore: number | null;
  matchLengthMinutes: number | null;
  seedingMode: string | null;
}

/** PATCH admin/tournaments/:id/stages/:stageId with settings only. Null clears a setting back to its default. */
export function updateStageSettings(tournamentId: string, stageId: string, patch: Partial<StageSettingsValues>) {
  return adminFetch<unknown>(`${base(tournamentId)}/stages/${seg(stageId)}`, { method: "PATCH", body: patch });
}

/** POST admin/tournaments/:id/start: open to running. Editor, admin and superadmin (not a coordinator). 409 for any other status. */
export function startTournament(tournamentId: string) {
  return adminFetch<unknown>(`${base(tournamentId)}/start`, { method: "POST", body: {} });
}

// ---------- finish (TRN-4F1; Decision Log #809, TRN-4F3) ----------

/** The six counts GET admin/tournaments/:id/finish-check returns, in the API's camel-case keys. */
export interface FinishCounts {
  scheduled: number;
  postponed: number;
  resultEntered: number;
  disputed: number;
  confirmed: number;
  cancelled: number;
}

/** One reason the finish is refused whatever is acknowledged: the API's code and its own sentence (and the disputed count). */
export interface FinishBlocker {
  code: string;
  message: string;
  count?: number;
}

export interface FinishCheck {
  /** True when the finish would succeed if sent `acknowledgeOpenMatches: true`. */
  canFinish: boolean;
  status: string;
  counts: FinishCounts;
  blockers: FinishBlocker[];
  /** Scheduled, postponed and result-entered matches: left exactly as they are by a finish. */
  openMatches: number;
  /** True when `openMatches` is above zero: the finish then needs `acknowledgeOpenMatches: true`. */
  needsAcknowledgement: boolean;
}

/** GET admin/tournaments/:id/finish-check. Admin and superadmin only. Changes nothing. */
export function getFinishCheck(tournamentId: string) {
  return adminFetch<FinishCheck>(`${base(tournamentId)}/finish-check`);
}

/**
 * POST admin/tournaments/:id/finish. Admin and superadmin only; never called by anything but the person pressing the button.
 * Answers the tournament (status `finished`). 409 for a tournament that is not running, with a disputed match, or with open
 * matches that were not acknowledged; the API's own sentence is the message.
 */
export function finishTournament(tournamentId: string, acknowledgeOpenMatches: boolean) {
  return adminFetch<TournamentDetail>(`${base(tournamentId)}/finish`, { method: "POST", body: acknowledgeOpenMatches ? { acknowledgeOpenMatches: true } : {} });
}
