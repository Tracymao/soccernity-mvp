// Invented, API-shaped fixtures for the TRN-4D specs. Teams, places, zones, counts and points values are all made up on
// purpose and vary between specs, so no spec can pass by relying on one of them. The helpers build what the API would
// send (rounds, ties, rows); the components under test are only ever asked to DRAW them.
import type {
  BracketLeg,
  BracketRound,
  ManagerMatch,
  MatchSide,
  PublicBracket,
  PublicMatch,
  PublicStandings,
  StandingsRow,
  StandingsTable,
} from "../../../api/tournamentMatches";

export const team = (name: string, id = `team-${name}`): MatchSide => ({ teamId: id, teamName: name, areaName: null, slot: null });
export const slot = (text: string): MatchSide => ({ teamId: null, teamName: null, areaName: null, slot: text });

export function publicMatch(over: Partial<PublicMatch> = {}): PublicMatch {
  return {
    id: "m-1",
    stageName: "Group stage",
    areaName: null,
    groupLabel: "Group A",
    round: null,
    roundLabel: null,
    matchNumber: 1,
    scheduledAt: "2027-03-14T10:00:00.000Z",
    timezone: "Europe/London",
    venueName: "Millbrook Pitch 2",
    home: team("Alder Park"),
    away: team("Beacon Town"),
    status: "scheduled",
    result: null,
    ...over,
  };
}

export function managerMatch(over: Partial<ManagerMatch> = {}): ManagerMatch {
  return {
    id: "mm-1",
    stageName: "Group stage",
    areaName: null,
    groupLabel: "Group B",
    round: null,
    roundLabel: null,
    matchNumber: 4,
    side: "home",
    opponent: team("Cedar Vale"),
    scheduledAt: "2027-03-14T10:00:00.000Z",
    timezone: "Europe/London",
    venueName: "Millbrook Pitch 1",
    status: "scheduled",
    result: null,
    teamSheet: { open: true },
    dispute: null,
    canDispute: false,
    ...over,
  };
}

export const playedResult = (home: number, away: number) => ({
  type: "played" as const,
  homeScore: home,
  awayScore: away,
  homePenalties: null,
  awayPenalties: null,
  winner: home === away ? null : home > away ? ("home" as const) : ("away" as const),
});

// ---------- brackets ----------

const nextPow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

function leg(n: number, home: MatchSide, away: MatchSide): BracketLeg {
  return {
    id: `leg-${n}`,
    leg: null,
    matchNumber: n,
    scheduledAt: null,
    timezone: "Europe/London",
    venueName: null,
    home,
    away,
    status: "scheduled",
    result: null,
  };
}

/**
 * A single-elimination bracket for `teamCount` teams the way the API sends it: round one holds only the ties that are
 * played, a team with a bye sits in its round-two tie by name, and an undecided side carries "Winner of match N".
 * There is no bye match anywhere in it.
 */
export function bracketFor(teamCount: number): { bracket: Pick<PublicBracket, "rounds" | "twoLegs">; teams: string[]; byes: string[] } {
  const size = nextPow2(teamCount);
  const teams = Array.from({ length: teamCount }, (_, i) => `Team ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? i : ""}`);
  const playing = teamCount - size / 2;
  const rounds: BracketRound[] = [];
  let matchNumber = 1;
  let incoming: MatchSide[] = [];
  const byes = teams.slice(playing * 2);

  if (playing > 0) {
    const ties = [];
    for (let i = 0; i < playing; i++) {
      const n = matchNumber++;
      ties.push({ tieNumber: i + 1, legs: [leg(n, team(teams[i * 2]), team(teams[i * 2 + 1]))], winner: null });
      incoming.push(slot(`Winner of match ${n}`));
    }
    rounds.push({ round: 1, roundLabel: roundName(size, 1), ties });
    incoming = [...byes.map((b) => team(b)), ...incoming];
  } else {
    incoming = teams.map((t) => team(t));
  }

  let round = playing > 0 ? 2 : 1;
  while (incoming.length > 1) {
    const ties = [];
    const next: MatchSide[] = [];
    for (let i = 0; i < incoming.length; i += 2) {
      const n = matchNumber++;
      ties.push({ tieNumber: i / 2 + 1, legs: [leg(n, incoming[i], incoming[i + 1])], winner: null });
      next.push(slot(`Winner of match ${n}`));
    }
    rounds.push({ round, roundLabel: roundName(size, round), ties });
    incoming = next;
    round += 1;
  }
  return { bracket: { rounds, twoLegs: false }, teams, byes };
}

function roundName(size: number, round: number): string {
  const left = Math.log2(size) - round + 1;
  return left === 1 ? "Final" : left === 2 ? "Semi-finals" : left === 3 ? "Quarter-finals" : `Round of ${2 ** left}`;
}

// ---------- standings ----------

/** A table of `size` teams. The API does the arithmetic; the fixture just states it: wins and draws earn the stage's own points. */
export function tableOf(groupLabel: string | null, size: number, points: { win: number; draw: number; loss: number }, prefix = "Club"): StandingsTable {
  const rows: StandingsRow[] = Array.from({ length: size }, (_, i) => {
    const won = Math.max(0, size - 1 - i - (i % 2));
    const drawn = i % 2;
    const lost = Math.max(0, i);
    return {
      position: i + 1,
      teamName: `${prefix} ${groupLabel ?? "T"} ${i + 1}`,
      areaName: null,
      played: won + drawn + lost,
      won,
      drawn,
      lost,
      goalsFor: won * 2 + drawn,
      goalsAgainst: lost * 2 + drawn,
      goalDifference: won * 2 + drawn - (lost * 2 + drawn),
      points: won * points.win + drawn * points.draw + lost * points.loss,
      form: ["W", "D", "L"].slice(0, Math.min(3, won + drawn + lost)),
      tiedUnresolved: false,
    };
  });
  return { groupLabel, rows };
}

export function standingsOf(tables: StandingsTable[], points: { win: number; draw: number; loss: number }): PublicStandings {
  return { stageName: "League stage", pointsWin: points.win, pointsDraw: points.draw, pointsLoss: points.loss, tables, nextCursor: null };
}
