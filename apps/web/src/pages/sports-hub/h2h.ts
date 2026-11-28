// Head-to-head calculations (HeadToHeadSections.tsx).
import type { HeadToHeadAggregate, MatchSummary } from "../../api/sports";

export type FormResult = "W" | "D" | "L";

// The result from one team's point of view; null when the match has no final score
// or the team did not play in it.
export function resultFor(
  match: Pick<MatchSummary, "status" | "homeTeam" | "awayTeam" | "homeScore" | "awayScore">,
  teamId: string,
): FormResult | null {
  const { homeScore, awayScore } = match;
  if (match.status !== "finished" || homeScore === null || awayScore === null) return null;
  const isHome = match.homeTeam.id === teamId;
  if (!isHome && match.awayTeam.id !== teamId) return null;
  if (homeScore === awayScore) return "D";
  return homeScore > awayScore === isHome ? "W" : "L";
}

export function newestFirst<T extends Pick<MatchSummary, "kickoffTime">>(matches: T[]): T[] {
  return [...matches].sort((a, b) => Date.parse(b.kickoffTime) - Date.parse(a.kickoffTime));
}

export function averageGoals(aggregate: HeadToHeadAggregate): string {
  if (aggregate.played === 0) return "0.0";
  return ((aggregate.homeTeamGoals + aggregate.awayTeamGoals) / aggregate.played).toFixed(1);
}
