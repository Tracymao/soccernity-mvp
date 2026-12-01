// How a published result prints. Accuracy is a whole percentage from the server; a score is points
// (Prediction, hand-scored) or the vote count (Commentary).
import type { CompetitionMetric } from "../../api/competitions";
import { COMPETITION_RESULTS_COPY as copy } from "./competitionCopy";

export function metricHeading(metric: "accuracy" | "votes"): string {
  return metric === "accuracy" ? copy.accuracy : copy.votes;
}

export function formatMetric(
  metric: CompetitionMetric,
  row: { accuracy: number | null; votes: number | null },
): string {
  if (metric === "accuracy") return row.accuracy === null ? "—" : `${row.accuracy}%`;
  return row.votes === null ? "—" : row.votes.toLocaleString("en-GB");
}

export function formatScore(score: number | null): string {
  return score === null ? "—" : score.toLocaleString("en-GB");
}

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}
