// Invented data for the match specs (TRN-4D). Teams, places, counts and points values vary between specs on purpose (3, 8 and 20
// teams; 2 and 6 groups; knockout fields of 4, 5, 8 and 13; points 3/1/0 and 2/1/0) so nothing passes by relying on one of them.
import type { MatchDetail, MatchSide, StaffMatch, StandingRow, StandingTable, Standings } from "../../../api/tournamentMatches";
import type { TournamentDetail, TournamentStage } from "../../../api/tournaments";
import { SMALL } from "../testData";

export const stage = (over: Partial<TournamentStage> = {}): TournamentStage => ({
  id: "s1",
  name: "Group stage",
  scope: "per_area",
  format: "groups_knockout",
  status: "running",
  position: 0,
  settings: {
    groupCount: null, groupSize: null, qualifiersPerGroup: null, bestRunnersUp: null, qualifiersPerArea: null, legs: null,
    pointsWin: null, pointsDraw: null, pointsLoss: null, tieBreakers: null, walkoverScore: null, matchLengthMinutes: null, seedingMode: null,
  },
  resolvedSettings: {
    groupCount: null, groupSize: 4, qualifiersPerGroup: 2, bestRunnersUp: 0, qualifiersPerArea: 1, legs: 1,
    pointsWin: 3, pointsDraw: 1, pointsLoss: 0,
    tieBreakers: ["goal_difference", "goals_for"], walkoverScore: 3, matchLengthMinutes: null, seedingMode: "random",
  },
  ...over,
});

export const running = (over: Partial<TournamentDetail> = {}): TournamentDetail => ({
  ...SMALL,
  status: "running",
  registrationOpen: false,
  teamSheetMax: null,
  teamSheetClosesMinutesBefore: null,
  disputeWindowHours: null,
  stages: [stage()],
  ...over,
});

export const side = (n: number, areaName: string | null = "North"): MatchSide => ({ entryId: `e${n}`, teamId: `team${n}`, teamName: `Team ${n}`, areaName, slot: null });
export const slot = (text: string): MatchSide => ({ entryId: null, teamId: null, teamName: null, areaName: null, slot: text });

export const match = (over: Partial<StaffMatch> = {}): StaffMatch => ({
  id: "m1",
  stageId: "s1",
  stageName: "Group stage",
  areaId: "a-n",
  areaName: "North",
  groupLabel: "Group A",
  round: 1,
  roundLabel: null,
  matchNumber: 1,
  tieNumber: null,
  leg: null,
  home: side(1),
  away: side(2),
  scheduledAt: "2027-03-14T10:00:00.000Z",
  venueName: "Riverside Park",
  status: "scheduled",
  published: false,
  publishedAt: null,
  mustHaveWinner: false,
  result: null,
  resultEnteredAt: null,
  confirmedAt: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  ...over,
});

export const detail = (over: Partial<MatchDetail> = {}): MatchDetail => ({
  ...match(),
  timezone: "Europe/London",
  reopenImpact: null,
  teamSheets: {
    home: [
      { tournamentPlayerId: "p1", publicName: "Skipper_9", username: "Skipper_9", shirtNumber: 9, clearance: "cleared" },
      { tournamentPlayerId: "p2", publicName: "Wing_Back", username: "Wing_Back", shirtNumber: 3, clearance: "cleared" },
      { tournamentPlayerId: "p3", publicName: "Late_Joiner", username: "Late_Joiner", shirtNumber: null, clearance: "consent_withdrawn" },
    ],
    away: [{ tournamentPlayerId: "p4", publicName: "Keeper_1", username: "Keeper_1", shirtNumber: 1, clearance: "cleared" }],
  },
  goals: [],
  dispute: null,
  staffNote: null,
  history: [],
  ...over,
});

export const matches = (n: number, over: Partial<StaffMatch> = {}): StaffMatch[] =>
  Array.from({ length: n }, (_, i) => match({ id: `m${i + 1}`, matchNumber: i + 1, home: side(i * 2 + 1), away: side(i * 2 + 2), ...over }));

export const row = (position: number, over: Partial<StandingRow> = {}): StandingRow => ({
  entryId: `e${position}`,
  teamId: `team${position}`,
  withdrawn: false,
  manualOrder: false,
  position,
  teamName: `Team ${position}`,
  areaName: "North",
  played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 4, goalsAgainst: 4, goalDifference: 0, points: 4,
  form: ["W", "D", "L"],
  tiedUnresolved: false,
  ...over,
});

/** `groups` tables of `size` teams each, "Group A", "Group B", ... Team numbers run on across the groups. */
export function tables(groups: number, size: number): StandingTable[] {
  return Array.from({ length: groups }, (_, g) => ({
    groupLabel: `Group ${String.fromCharCode(65 + g)}`,
    rows: Array.from({ length: size }, (_, i) => {
      const n = g * size + i + 1;
      return row(i + 1, { entryId: `e${n}`, teamId: `team${n}`, teamName: `Team ${n}`, points: 9 - i * 2 }) ;
    }),
  }));
}

export const standings = (t: StandingTable[], over: Partial<Standings> = {}): Standings => ({
  stageId: "s1",
  areaId: "a-n",
  settings: { pointsWin: 3, pointsDraw: 1, pointsLoss: 0, tieBreakers: ["goal_difference"], walkoverScore: 3 },
  excludeWithdrawn: false,
  tables: t,
  unresolvedTies: [],
  nextCursor: null,
  ...over,
});
