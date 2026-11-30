// Illustrative dummy data for the COMPETITION board of LeaderboardPage.tsx.
//
// The Competition data model (Prediction / Commentary entities, entries,
// votes) does not exist in the schema (Decision Log #72/#73), so this board
// stays illustrative -- hardcoded to match the Figma frame's dummy rows, the
// same convention HomePage.tsx's FIXTURES uses. Nothing here is wired to any
// endpoint.
//
// The Overall board is NOT here any more: it reads the real GET /leaderboard
// (Decision Log #292) via api/leaderboard.ts, and the Contest board reads
// GET /contest/current. Only initialsFor (shared by all boards) and the
// Competition rows below remain.
//
// getCompetitionRows is the one place the page reads them from. It takes the same `clubId` as GET /leaderboard
// (Decision Log #660), so a real Competition leaderboard can send it to its API without a UI change.
function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? "?";
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export { initialsFor };

export type CompetitionType = "prediction" | "commentary";

export interface CompetitionRow {
  rank: number;
  name: string;
  handle: string;
  club: string;
  metric: string; // "94% accuracy" or "312 votes" -- competition-supplied label
  score: number;
}

// Generic RANK/PLAYER/CLUB/<metric>/SCORE shell, per Decision Log #72 --
// the middle metric column is competition-supplied (Accuracy vs Votes),
// never hardcoded to one competition type.
const COMPETITION_ROWS: Record<CompetitionType, CompetitionRow[]> = {
  prediction: [
    { rank: 1, name: "Abdul Yusuf", handle: "@ayusuf", club: "Port Harcourt Blues", metric: "94% accuracy", score: 940 },
    { rank: 2, name: "Sarah Bello", handle: "@sarahb", club: "Yaba Athletic", metric: "89% accuracy", score: 890 },
    { rank: 3, name: "Musa Ibrahim", handle: "@musai", club: "Ikoyi Rovers FC", metric: "85% accuracy", score: 850 },
  ],
  commentary: [
    { rank: 1, name: "Blessing Ade", handle: "@blessinga", club: "Yaba Athletic", metric: "312 votes", score: 312 },
    { rank: 2, name: "Tunde Bakare", handle: "@tundeb", club: "Surulere United", metric: "277 votes", score: 277 },
    { rank: 3, name: "Ifeanyi Nwosu", handle: "@ifeanyin", club: "Ajegunle Stars FC", metric: "203 votes", score: 203 },
  ],
};

// Sample rows carry a club name, not an id, so the id is resolved against the viewer's clubs. A club with no
// sample row gives an empty list. Filtered rows are ranked within the filtered list (Figma, #660).
export function getCompetitionRows(
  type: CompetitionType,
  query: { clubId?: string },
  clubs: ReadonlyArray<{ id: string; name: string }>,
): CompetitionRow[] {
  const rows = COMPETITION_ROWS[type];
  if (!query.clubId) return rows;
  const name = clubs.find((c) => c.id === query.clubId)?.name;
  return rows.filter((row) => row.club === name).map((row, index) => ({ ...row, rank: index + 1 }));
}
