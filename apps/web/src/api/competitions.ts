// Competition client -- the player reads of services/api/src/modules/competition-player
// (R116, docs/r116-report.md) plus the `results` field R117 added to the detail.
// Login only (JwtAuthGuard). Dates are the ISO UTC strings they serialise to.
//
// R119a uses the two reads only; entering, predicting and voting arrive with R119b.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export type CompetitionType = "prediction" | "commentary";
export type CompetitionMechanism = "accuracy" | "community_vote" | "custom";
export type CompetitionStatus = "open" | "closed" | "scored" | "judged" | "published";
export type CompetitionSection = "open" | "voting" | "past";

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

export interface CompetitionResultRow {
  entryId: string;
  userId: string;
  publicName: string;
  rank: number | null;
}

export type CannotEnterReason = "not_eligible" | "not_open_yet" | "closed" | "limit_reached";

export type NotEligibleReason =
  | "account_restricted"
  | "guardian_consent_pending"
  | "email_not_verified"
  | "profile_incomplete"
  | "age";

export interface CompetitionDetail extends CompetitionSummary {
  entryBrief: string;
  mechanism: CompetitionMechanism;
  customScoringText: string | null;
  maxEntriesPerUser: number;
  leaderboardVisible: boolean;
  publishedAt: string | null;
  fixtures: CompetitionFixture[];
  myEntries: CompetitionOwnEntry[];
  /** Null until published. `items` is empty when the leaderboard is private. */
  results: { items: CompetitionResultRow[] } | null;
  canEnter: boolean;
  cannotEnterReason: CannotEnterReason | null;
  notEligibleBecause: NotEligibleReason | null;
  votingOpen: boolean;
  callerVote: string | null;
}

export class CompetitionApiError extends Error {
  readonly status?: number;

  constructor(message: string, options?: { status?: number }) {
    super(message);
    this.name = "CompetitionApiError";
    this.status = options?.status;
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

// GET /competitions -- all three sections, first page of each.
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
