// Small pieces the tournament match pages share (TRN-4D): the status chip, the side and score text, and the day grouping.
// Frames: section "TOURNAMENT (phase 4)" (7843:177126) in Soccernity-MVP (weZWWqggy9j13eX8bhFgs6), TRN-4C items 13 to 18.
//
// Words come from the API's public vocabulary: scheduled, postponed, cancelled, finished. The frames draw two more
// chips ("Result in" and "Final"); the API gives a finished match one word whether its result is confirmed or not, so
// the page uses one honest chip, "Result in", and never says "Final" (Decision Log #798: the word "disputed" and the
// confirmed state never leave staff).
import type { MatchResult, MatchSide, PublicMatch, PublicMatchStatus } from "../../../api/tournamentMatches";
import { dayHeading, dayKey } from "./matchTime";
import "./tournaments.css";

export const MATCH_STATUS_TEXT: Record<PublicMatchStatus, string> = {
  scheduled: "Scheduled",
  postponed: "Postponed",
  cancelled: "Cancelled",
  finished: "Result in",
};

/** A match still "scheduled" in a finished tournament was never played: it reads "Not played", in the scheduled chip's style. */
export const NOT_PLAYED_TEXT = "Not played";
export const isNotPlayed = (status: PublicMatchStatus, tournamentFinished: boolean) => tournamentFinished && status === "scheduled";

export function MatchStatusChip({ status, tournamentFinished = false }: { status: PublicMatchStatus; tournamentFinished?: boolean }) {
  return <span className={`tm-chip tm-chip--${status}`}>{isNotPlayed(status, tournamentFinished) ? NOT_PLAYED_TEXT : MATCH_STATUS_TEXT[status]}</span>;
}

/** A team's name, or the text for an undecided place ("Winner of match 29"), or a plain "To be decided". */
export function sideLabel(side: MatchSide): string {
  return side.teamName ?? side.slot ?? "To be decided";
}

/** What goes in a score cell: the score, or an en dash when there is none (no result, or a walkover). */
export function scoreText(result: MatchResult | null, which: "home" | "away"): string {
  if (!result) return "";
  const value = which === "home" ? result.homeScore : result.awayScore;
  return value === null ? "–" : String(value);
}

/** "Penalties 4–3" under a level knockout score. Empty when there were none. */
export function penaltiesLine(result: MatchResult | null): string {
  if (!result || result.homePenalties === null || result.awayPenalties === null) return "";
  return `Penalties ${result.homePenalties}–${result.awayPenalties}`;
}

/** "Walkover: Park End FC awarded the win". Empty for a played match. */
export function walkoverLine(result: MatchResult | null, home: MatchSide, away: MatchSide): string {
  if (!result || result.type !== "walkover") return "";
  const winner = result.winner === "home" ? home : result.winner === "away" ? away : null;
  return winner ? `Walkover: ${sideLabel(winner)} awarded the win` : "Walkover";
}

/** "Group A · Match 1", or "Quarter-final · Match 3": whichever labels the API gave, joined. */
export function matchMeta(m: Pick<PublicMatch, "groupLabel" | "roundLabel" | "matchNumber" | "areaName">, withArea = false): string {
  const bits = [m.groupLabel ?? m.roundLabel, m.matchNumber !== null ? `Match ${m.matchNumber}` : null];
  if (withArea && m.areaName) bits.unshift(m.areaName);
  return bits.filter(Boolean).join(" · ");
}

export interface DayGroup<T> {
  key: string;
  heading: string;
  items: T[];
}

/** Matches grouped by their calendar day in the tournament's zone, in the order given. A match with no time goes last. */
export function groupByDay<T extends { scheduledAt: string | null }>(items: T[], timeZone: string): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  const undated: T[] = [];
  for (const item of items) {
    if (!item.scheduledAt) {
      undated.push(item);
      continue;
    }
    const key = dayKey(item.scheduledAt, timeZone) || "unknown";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, heading: dayHeading(item.scheduledAt, timeZone) || "Time to be confirmed", items: [item] });
  }
  if (undated.length > 0) groups.push({ key: "tbc", heading: "Time to be confirmed", items: undated });
  return groups;
}
