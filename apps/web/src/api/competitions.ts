// Competition client -- the player reads of services/api/src/modules/competition-player
// (R116, docs/r116-report.md) plus the `results` field R117 added to the detail.
// Reads need a login only; the writes also sit behind the consent, verified-email and complete-profile
// guards. Dates are the ISO UTC strings they serialise to. A refusal is read by its `code`, never its
// message.
import type { Continent } from "@soccernity/shared";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export type CompetitionType = "prediction" | "commentary";
export type CompetitionMechanism = "accuracy" | "community_vote" | "custom";
export type CompetitionStatus = "open" | "closed" | "scored" | "judged" | "published";
// The API's section keys (R120): `closed` is "Waiting for results", between Voting and Past.
export type CompetitionSection = "open" | "voting" | "closed" | "past";

export interface CompetitionTopThreeRow {
  rank: number;
  publicName: string;
  medal: string;
}

export interface CompetitionSummary {
  id: string;
  name: string;
  type: CompetitionType;
  status: CompetitionStatus;
  opensAt: string;
  closesAt: string;
  votingClosesAt: string | null;
  entryCount: number;
  myEntryCount: number;
  // R120: the list carries the brief, the entry limit and (Published only) the top three, so the list page
  // reads no single competition.
  entryBrief: string;
  maxEntriesPerUser: number;
  topThree: CompetitionTopThreeRow[];
}

export interface CompetitionSectionPage {
  items: CompetitionSummary[];
  nextCursor: string | null;
}

export type CompetitionSections = Record<CompetitionSection, CompetitionSectionPage>;

export interface CompetitionFixture {
  matchId: string;
  kickoffTime: string;
  matchStatus: string;
  leagueName: string | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  voided: boolean;
  locked: boolean;
}

export interface CompetitionOwnPrediction {
  matchId: string;
  homeGoals: number;
  awayGoals: number;
}

export interface CompetitionOwnEntry {
  entryId: string;
  sequence: number;
  postId: string | null;
  submittedAt: string;
  removed: boolean;
  predictions: CompetitionOwnPrediction[];
  score: number | null;
  rank: number | null;
}

/** What the middle column shows; null for a competition scored by hand. */
export type CompetitionMetric = "accuracy" | "votes" | null;

export interface CompetitionResultRow {
  entryId: string;
  userId: string;
  publicName: string;
  club: { id: string; name: string } | null;
  rank: number | null;
  score: number | null;
  accuracy: number | null;
  votes: number | null;
}

export interface CompetitionOwnResult {
  entryId: string;
  /** Null when the caller entered but did not place. */
  rank: number | null;
  score: number | null;
  accuracy: number | null;
  votes: number | null;
}

export interface CompetitionResults {
  metric: CompetitionMetric;
  /** The first page of places; empty when the leaderboard is private. */
  items: CompetitionResultRow[];
  hasMore: boolean;
  mine: CompetitionOwnResult | null;
}

/** A published, leaderboard-visible competition, as the Leaderboard lists it. */
export interface LeaderboardCompetition {
  id: string;
  name: string;
  type: CompetitionType;
  publishedAt: string;
  metric: CompetitionMetric;
}

export interface LeaderboardCompetitionResults {
  competition: LeaderboardCompetition | null;
  items: CompetitionResultRow[];
  nextCursor: string | null;
}

export type CannotEnterReason = "not_eligible" | "not_open_yet" | "closed" | "limit_reached";

export type NotEligibleReason =
  | "account_restricted"
  | "guardian_consent_pending"
  | "email_not_verified"
  | "profile_incomplete"
  | "age";

// The detail has its own results; `topThree` belongs to the list.
export interface CompetitionDetail extends Omit<CompetitionSummary, "topThree"> {
  entryBrief: string;
  mechanism: CompetitionMechanism;
  customScoringText: string | null;
  maxEntriesPerUser: number;
  leaderboardVisible: boolean;
  publishedAt: string | null;
  fixtures: CompetitionFixture[];
  myEntries: CompetitionOwnEntry[];
  /** Null until published. */
  results: CompetitionResults | null;
  canEnter: boolean;
  cannotEnterReason: CannotEnterReason | null;
  notEligibleBecause: NotEligibleReason | null;
  votingOpen: boolean;
  callerVote: string | null;
}

/** One file of an entry's post. `viewUrl` is present only on the caller's own file that is not public yet. */
export interface CompetitionEntryMedia {
  id: string;
  kind: "image" | "video";
  viewUrl?: string;
}

export interface CompetitionEntryListItem {
  entryId: string;
  entrant: { userId: string; publicName: string };
  post: { id: string; contentText: string | null; mediaUrls: string[] } | null;
  // R120: the files, in `mediaUrls` order, and the author's sensitive-media setting (the feed's rule).
  media?: CompetitionEntryMedia[];
  mediaKinds?: Array<"image" | "video">;
  mediaSensitive?: boolean;
  submittedAt: string;
  votedByCaller: boolean;
}

export interface CompetitionEntryPage {
  competitionId: string;
  votingOpen: boolean;
  callerVote: string | null;
  items: CompetitionEntryListItem[];
  nextCursor: string | null;
}

export interface CompetitionVoteState {
  competitionId: string;
  entryId: string;
  voted: boolean;
  callerVote: string | null;
}

interface CompetitionErrorOptions {
  status?: number;
  code?: string;
  notEligibleBecause?: NotEligibleReason;
  votedEntryId?: string | null;
}

export class CompetitionApiError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly notEligibleBecause?: NotEligibleReason;
  /** Set on 409 competition_already_voted: the entry that holds the caller's vote. */
  readonly votedEntryId?: string | null;

  constructor(message: string, options?: CompetitionErrorOptions) {
    super(message);
    this.name = "CompetitionApiError";
    this.status = options?.status;
    this.code = options?.code;
    this.notEligibleBecause = options?.notEligibleBecause;
    this.votedEntryId = options?.votedEntryId;
  }
}

async function authedGet<T>(path: string, accessToken: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  } catch {
    throw new CompetitionApiError("Couldn't reach the Soccernity server.");
  }
  if (!response.ok) {
    throw new CompetitionApiError(`Couldn't load competitions (${response.status}).`, { status: response.status });
  }
  return (await response.json()) as T;
}

async function authedWrite<T>(method: string, path: string, accessToken: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      // keepalive: a pick sent as the page is left still reaches the server.
      keepalive: true,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CompetitionApiError("Couldn't reach the Soccernity server.");
  }
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    throw new CompetitionApiError(`The request was refused (${response.status}).`, {
      status: response.status,
      code: typeof failure?.code === "string" ? failure.code : undefined,
      notEligibleBecause: failure?.notEligibleBecause as NotEligibleReason | undefined,
      votedEntryId: typeof failure?.votedEntryId === "string" ? failure.votedEntryId : null,
    });
  }
  return (await response.json()) as T;
}

const competitionPath = (id: string) => `/competitions/${encodeURIComponent(id)}`;

// POST /competitions/:id/entries -- Prediction: no postId. Commentary: the post to enter.
export function createCompetitionEntry(accessToken: string, id: string, postId?: string): Promise<{ entryId: string }> {
  return authedWrite("POST", `${competitionPath(id)}/entries`, accessToken, postId ? { postId } : {});
}

// PUT /competitions/:id/entries/:entryId/predictions/:matchId
export function setPrediction(
  accessToken: string,
  id: string,
  entryId: string,
  matchId: string,
  goals: { homeGoals: number; awayGoals: number },
): Promise<{ submittedAt: string }> {
  const path = `${competitionPath(id)}/entries/${encodeURIComponent(entryId)}/predictions/${encodeURIComponent(matchId)}`;
  return authedWrite("PUT", path, accessToken, { homeGoals: goals.homeGoals, awayGoals: goals.awayGoals });
}

// GET /competitions/:id/entries (Commentary) -- oldest first, so the order says nothing about votes.
export function listCompetitionEntries(accessToken: string, id: string, cursor?: string): Promise<CompetitionEntryPage> {
  const query = cursor ? `?${new URLSearchParams({ cursor }).toString()}` : "";
  return authedGet<CompetitionEntryPage>(`${competitionPath(id)}/entries${query}`, accessToken);
}

// POST /competitions/:id/votes
export function castCompetitionVote(accessToken: string, id: string, entryId: string): Promise<CompetitionVoteState> {
  return authedWrite("POST", `${competitionPath(id)}/votes`, accessToken, { entryId });
}

// DELETE /competitions/:id/votes/:entryId
export function retractCompetitionVote(accessToken: string, id: string, entryId: string): Promise<CompetitionVoteState> {
  return authedWrite("DELETE", `${competitionPath(id)}/votes/${encodeURIComponent(entryId)}`, accessToken);
}

// GET /competitions/my-posts (R120) -- the caller's own posts for the entry picker, newest first. `mediaState`
// is the API's check state; `inCompetition` is true for a post already entered anywhere.
export type CompetitionPostState = "ready" | "checking" | "rejected";

export interface CompetitionOwnPost {
  postId: string;
  contentText: string | null;
  createdAt: string;
  mediaUrls: string[];
  media: CompetitionEntryMedia[];
  mediaKinds: Array<"image" | "video">;
  mediaSensitive: boolean;
  mediaState: CompetitionPostState;
  inCompetition: boolean;
}

export function listCompetitionOwnPosts(
  accessToken: string,
  cursor?: string,
): Promise<{ items: CompetitionOwnPost[]; nextCursor: string | null }> {
  const query = cursor ? `?${new URLSearchParams({ cursor }).toString()}` : "";
  return authedGet(`/competitions/my-posts${query}`, accessToken);
}

// GET /competitions -- every section, first page of each.
export function listCompetitions(accessToken: string): Promise<CompetitionSections> {
  return authedGet<CompetitionSections>("/competitions", accessToken);
}

// GET /competitions?section=&cursor= -- one section's next page. A cursor needs its section.
export async function listCompetitionSection(
  accessToken: string,
  section: CompetitionSection,
  cursor: string,
): Promise<CompetitionSectionPage> {
  const query = new URLSearchParams({ section, cursor });
  const body = await authedGet<Partial<CompetitionSections>>(`/competitions?${query.toString()}`, accessToken);
  return body[section] ?? { items: [], nextCursor: null };
}

// GET /competitions/:id
export function getCompetition(accessToken: string, id: string): Promise<CompetitionDetail> {
  return authedGet<CompetitionDetail>(`/competitions/${encodeURIComponent(id)}`, accessToken);
}

// GET /leaderboard/competitions -- published and leaderboard-visible only, newest first.
export function listLeaderboardCompetitions(
  accessToken: string,
  cursor?: string,
): Promise<{ items: LeaderboardCompetition[]; nextCursor: string | null }> {
  const query = new URLSearchParams({ limit: "50", ...(cursor ? { cursor } : {}) });
  return authedGet(`/leaderboard/competitions?${query.toString()}`, accessToken);
}

// GET /leaderboard/competition-results. `cursor` is the previous page's nextCursor. `clubId` and `region` filter
// the places and keep the overall ranks.
export function getLeaderboardCompetitionResults(
  accessToken: string,
  options: { competitionId: string; clubId?: string; region?: Continent; cursor?: string },
): Promise<LeaderboardCompetitionResults> {
  const query = new URLSearchParams({ competitionId: options.competitionId });
  if (options.clubId) query.set("clubId", options.clubId);
  if (options.region) query.set("region", options.region);
  if (options.cursor) query.set("cursor", options.cursor);
  return authedGet(`/leaderboard/competition-results?${query.toString()}`, accessToken);
}
