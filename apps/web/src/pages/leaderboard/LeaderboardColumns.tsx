// One column definition per leaderboard table, shared by the loading skeleton and the loaded table so both have
// IDENTICAL column widths whatever the data (Decision Log #869). With table-layout: fixed (LeaderboardPage.css) the
// widths below are the only thing that sizes the columns, so cell content (grey bars or real text) can no longer
// move them. Percentages of the table width (max 1100px), chosen close to what real rows gave before:
//   Overall, desktop: Rank 10 / Player 33 / Club 30 / 7-day change 17 / Points 10  (about 110/363/330/187/110 px)
//   Overall, compact: Rank 10 / Player 66 / Points 24
//   Results, desktop, with a metric: Rank 10 / Player 33 / Club 27 / metric 17 / Score 13
//   Results, desktop, no metric:     Rank 10 / Player 40 / Club 35 / Score 15
//   Results, compact: same as Overall compact.
// Below 720px the table becomes flex rows and the colgroup is hidden by CSS; the compact rules there fix the rank
// and points widths instead.
const OVERALL_DESKTOP = ["10%", "33%", "30%", "17%", "10%"];
const COMPACT = ["10%", "66%", "24%"];
const RESULTS_METRIC = ["10%", "33%", "27%", "17%", "13%"];
const RESULTS_NO_METRIC = ["10%", "40%", "35%", "15%"];

export function columnWidths(kind: "overall" | "results", isMobile: boolean, hasMetric = true): string[] {
  if (isMobile) return COMPACT;
  if (kind === "overall") return OVERALL_DESKTOP;
  return hasMetric ? RESULTS_METRIC : RESULTS_NO_METRIC;
}

export default function LeaderboardColumns({
  kind,
  isMobile,
  hasMetric = true,
}: {
  kind: "overall" | "results";
  isMobile: boolean;
  hasMetric?: boolean;
}) {
  return (
    <colgroup data-testid="lb-colgroup">
      {columnWidths(kind, isMobile, hasMetric).map((width, index) => (
        <col key={index} style={{ width }} />
      ))}
    </colgroup>
  );
}
