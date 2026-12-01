// Shared fixtures for the Competition tests. Not imported by any screen.
import type { CompetitionDetail, CompetitionSections, CompetitionSummary } from "../../api/competitions";

export const summary = (over: Partial<CompetitionSummary> = {}): CompetitionSummary => ({
  id: "c1",
  name: "Weekend predictor",
  type: "prediction",
  status: "open",
  opensAt: "2020-01-01T09:00:00.000Z",
  closesAt: "2026-12-05T18:00:00.000Z",
  votingClosesAt: null,
  entryCount: 12,
  myEntryCount: 0,
  entryBrief: "Call the scores for the weekend.",
  maxEntriesPerUser: 3,
  topThree: [],
  ...over,
});

// The detail has no `topThree` (it carries the full `results` instead).
const summaryFields = Object.fromEntries(
  Object.entries(summary()).filter(([key]) => key !== "topThree"),
) as Omit<CompetitionSummary, "topThree">;

export const detail = (over: Partial<CompetitionDetail> = {}): CompetitionDetail => ({
  ...summaryFields,
  entryBrief: "Call the scores for the weekend.",
  mechanism: "accuracy",
  customScoringText: null,
  maxEntriesPerUser: 3,
  leaderboardVisible: true,
  publishedAt: null,
  fixtures: [
    {
      matchId: "m1",
      kickoffTime: "2026-12-06T15:00:00.000Z",
      matchStatus: "scheduled",
      leagueName: "Premier League",
      homeTeamName: "Northside",
      awayTeamName: "Southside",
      voided: false,
      locked: false,
    },
  ],
  myEntries: [],
  results: null,
  canEnter: true,
  cannotEnterReason: null,
  notEligibleBecause: null,
  votingOpen: false,
  callerVote: null,
  ...over,
});

export const ownEntry = (
  over: Partial<CompetitionDetail["myEntries"][number]> = {},
): CompetitionDetail["myEntries"][number] => ({
  entryId: "e1",
  sequence: 1,
  postId: null,
  submittedAt: "2026-12-01T12:00:00.000Z",
  removed: false,
  predictions: [{ matchId: "m1", homeGoals: 2, awayGoals: 1 }],
  score: null,
  rank: null,
  ...over,
});

export const sections = (
  over: Partial<Record<keyof CompetitionSections, CompetitionSummary[]>> = {},
): CompetitionSections => ({
  open: { items: over.open ?? [], nextCursor: null },
  voting: { items: over.voting ?? [], nextCursor: null },
  closed: { items: over.closed ?? [], nextCursor: null },
  past: { items: over.past ?? [], nextCursor: null },
});
