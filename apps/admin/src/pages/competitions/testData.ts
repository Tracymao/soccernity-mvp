// Fixtures for the Competition screen tests.
import type { CompetitionDetail } from "../../api/competitions";

export function competition(over: Partial<CompetitionDetail> = {}): CompetitionDetail {
  return {
    id: "c1",
    name: "Matchday Predictions",
    type: "prediction",
    mechanism: "accuracy",
    customScoringText: null,
    entryBrief: "Predict every score.",
    status: "draft",
    opensAt: "2027-06-01T08:00:00.000Z",
    closesAt: "2027-06-20T17:00:00.000Z",
    votingClosesAt: null,
    maxEntriesPerUser: 1,
    leaderboardVisible: true,
    createdAt: "2027-05-01T09:00:00.000Z",
    openedAt: null,
    closedAt: null,
    resultsReadyAt: null,
    publishedAt: null,
    cancelledAt: null,
    entryCount: 0,
    fixtures: [],
    ...over,
  };
}

export const FIXTURE = {
  matchId: "m1",
  voidedAt: null,
  kickoffTime: "2027-06-05T14:00:00.000Z",
  status: "scheduled",
  leagueName: "Premier League",
  homeTeamName: "Arsenal",
  awayTeamName: "Chelsea",
  homeScore: null,
  awayScore: null,
};
