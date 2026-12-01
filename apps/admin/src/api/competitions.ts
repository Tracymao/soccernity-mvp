// Competition admin client -- services/api `/admin/competitions*` (R115, B-100 / B-052, Decision Log #661).
// Response shapes mirror AdminCompetitionsService.list / .detail; dates are ISO strings over HTTP.
//
// There is no money, prize or points field anywhere: placement points are fixed and the API rejects any
// such property.
//
// The two fixture-search reads are the public Sports Hub routes. They are sent without the admin token.
import { adminFetch } from "./adminClient";

export type CompetitionType = "prediction" | "commentary";
export type CompetitionMechanism = "accuracy" | "community_vote" | "custom";
export type CompetitionStatus = "draft" | "open" | "closed" | "scored" | "judged" | "published" | "cancelled";

export const COMPETITION_STATUSES: CompetitionStatus[] = [
  "draft",
  "open",
  "closed",
  "scored",
  "judged",
  "published",
  "cancelled",
];

export const NAME_MAX = 80;
export const TEXT_MAX = 2000;
export const ENTRIES_MIN = 1;
export const ENTRIES_MAX = 5;

export interface CompetitionRecord {
  id: string;
  name: string;
  type: CompetitionType;
  mechanism: CompetitionMechanism;
  customScoringText: string | null;
  entryBrief: string;
  status: CompetitionStatus;
  opensAt: string;
  closesAt: string;
  votingClosesAt: string | null;
  maxEntriesPerUser: number;
  leaderboardVisible: boolean;
  createdAt: string;
  openedAt: string | null;
  closedAt: string | null;
  resultsReadyAt: string | null;
  publishedAt: string | null;
  cancelledAt: string | null;
  entryCount: number;
}

export interface CompetitionListItem extends CompetitionRecord {
  fixtureCount: number;
}

export interface CompetitionFixture {
  /** The Sports Hub's public match id. */
  matchId: string;
  voidedAt: string | null;
  kickoffTime: string;
  status: string;
  leagueName: string | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  homeScore: number | null;
  awayScore: number | null;
}

export interface CompetitionDetail extends CompetitionRecord {
  fixtures: CompetitionFixture[];
}

export interface CompetitionInput {
  name: string;
  type: CompetitionType;
  mechanism: CompetitionMechanism;
  customScoringText?: string | null;
  entryBrief: string;
  opensAt: string;
  closesAt: string;
  votingClosesAt?: string;
  maxEntriesPerUser: number;
  leaderboardVisible: boolean;
}

export type CompetitionPatch = Partial<CompetitionInput>;

export interface CompetitionListQuery {
  status?: CompetitionStatus | "";
  type?: CompetitionType | "";
  cursor?: string;
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
}

const base = (id: string) => `/admin/competitions/${encodeURIComponent(id)}`;

export function listCompetitions(q: CompetitionListQuery = {}) {
  return adminFetch<{ items: CompetitionListItem[]; nextCursor: string | null }>(
    `/admin/competitions${query({ status: q.status, type: q.type, cursor: q.cursor })}`,
  );
}

export function getCompetition(id: string) {
  return adminFetch<CompetitionDetail>(base(id));
}

export function createCompetition(input: CompetitionInput) {
  return adminFetch<CompetitionDetail>("/admin/competitions", { method: "POST", body: input });
}

export function updateCompetition(id: string, patch: CompetitionPatch) {
  return adminFetch<CompetitionDetail>(base(id), { method: "PATCH", body: patch });
}

export function attachFixtures(id: string, matchIds: string[]) {
  return adminFetch<CompetitionDetail>(`${base(id)}/fixtures`, { method: "POST", body: { matchIds } });
}

export function detachFixture(id: string, matchId: string) {
  return adminFetch<CompetitionDetail>(`${base(id)}/fixtures/${encodeURIComponent(matchId)}`, { method: "DELETE" });
}

export function transitionCompetition(id: string, action: "open" | "close" | "cancel") {
  return adminFetch<CompetitionDetail>(`${base(id)}/${action}`, { method: "POST" });
}

// ---- Sports Hub reads for the fixture search --------------------------------

export interface SportsLeague {
  id: string;
  name: string;
  country: string | null;
}

export interface SportsMatch {
  id: string;
  competition: string;
  league: { id: string | null; name: string | null };
  kickoffTime: string;
  status: string;
  homeTeam: { name: string };
  awayTeam: { name: string };
}

export function listSportsLeagues() {
  return adminFetch<{ items: SportsLeague[] }>("/sports/leagues", { auth: false });
}

/** `date` is "YYYY-MM-DD" and the API reads it as a UTC day. */
export function listSportsFixtures(q: { date: string; league?: string; cursor?: string }) {
  return adminFetch<{ items: SportsMatch[]; nextCursor: string | null }>(
    `/sports/fixtures${query({ date: q.date, league: q.league, cursor: q.cursor, limit: "50" })}`,
    { auth: false },
  );
}

// ---- Results (R117, docs/r117-report.md section 2) --------------------------

export const SCORE_MAX = 1_000_000;
export const SCORES_PER_REQUEST = 200;
export const RESULTS_PAGE_MAX = 50;

export type CompetitionMetric = "accuracy" | "votes" | null;

/** One live entry. Removed entries are not returned. `rank: null` means the entry does not place. */
export interface CompetitionResultItem {
  entryId: string;
  userId: string;
  publicName: string;
  club: { id: string; name: string } | null;
  rank: number | null;
  overallRank: number | null;
  score: number | null;
  accuracy: number | null;
  votes: number | null;
  medal: "gold" | "silver" | "bronze" | null;
  submittedAt: string;
  placementPoints: number | null;
}

export interface CompetitionResults {
  competitionId: string;
  status: CompetitionStatus;
  mechanism: CompetitionMechanism;
  metric: CompetitionMetric;
  items: CompetitionResultItem[];
  nextCursor: string | null;
}

export function getCompetitionResults(id: string, q: { cursor?: string } = {}) {
  return adminFetch<CompetitionResults>(
    `${base(id)}/results${query({ cursor: q.cursor, limit: String(RESULTS_PAGE_MAX) })}`,
  );
}

export function setCompetitionScores(id: string, scores: { entryId: string; score: number }[]) {
  return adminFetch<{ competitionId: string; changed: number }>(`${base(id)}/scores`, {
    method: "PUT",
    body: { scores },
  });
}

export function markCompetitionReady(id: string) {
  return adminFetch<CompetitionDetail>(`${base(id)}/mark-ready`, { method: "POST" });
}

export function publishCompetition(id: string) {
  return adminFetch<CompetitionDetail>(`${base(id)}/publish`, { method: "POST" });
}
