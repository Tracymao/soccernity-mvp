// Tournament matches client, web (TRN-4D). `fetch` is stubbed. Specs: the requests (path, query, method, body, token only
// where the route is a manager's), and that every parser copies only the fields it names, so a response that carries any
// other person field (a real name, an age, a date of birth, an email) never reaches a page.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  disputeManagerMatch,
  getManagerTeamSheet,
  getPublicBracket,
  getPublicMatch,
  getPublicStandings,
  listManagerMatches,
  listPublicMatches,
  saveManagerTeamSheet,
} from "./tournamentMatches";
import { TournamentsApiError } from "./tournaments";
import { storeSession } from "../lib/session";
import { clearSession } from "../test/session";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
afterEach(() => {
  fetchMock.mockReset();
  clearSession();
});

const reply = (body: unknown, status = 200) => fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, { method?: string; body?: unknown; headers?: unknown } | undefined];
  return { url, init: init ?? {}, headers: (init?.headers ?? {}) as Record<string, string> };
};

const LEAKS = ["Jo Bloggs", "Sam Real", "2011-01-01", "k@example.com", "dateOfBirth", "realName", "email", "phone", "07700 900123"];
const expectNoLeak = (value: unknown) => {
  const text = JSON.stringify(value);
  for (const leak of LEAKS) expect(text).not.toContain(leak);
};

describe("public reads", () => {
  it("send no token, and put the filters in the query", async () => {
    reply({ timezone: "Europe/London", items: [], nextCursor: null });
    await listPublicMatches("t 1", { areaId: "a1", status: "finished", limit: 25, cursor: "c9" });
    const { url, headers } = lastCall();
    expect(url).toContain("/public/tournaments/t%201/matches?");
    expect(url).toContain("areaId=a1");
    expect(url).toContain("status=finished");
    expect(url).toContain("limit=25");
    expect(url).toContain("cursor=c9");
    expect(headers.Authorization).toBeUndefined();
  });

  it("a single match sends the signed-in session when there is one, and nothing when signed out", async () => {
    reply({ id: "m-1", timezone: "UTC", status: "scheduled", home: { teamName: "A" }, away: { teamName: "B" } });
    await getPublicMatch("t-1", "m-1");
    expect(lastCall().headers.Authorization).toBeUndefined();
    storeSession({ accessToken: "session-token" });
    reply({ id: "m-1", timezone: "UTC", status: "scheduled", home: { teamName: "A" }, away: { teamName: "B" } });
    await getPublicMatch("t-1", "m-1");
    expect(lastCall().headers.Authorization).toBe("Bearer session-token");
  });

  it("the match parser drops every person field it does not name", async () => {
    reply({
      id: "m-1",
      timezone: "Pacific/Auckland",
      status: "finished",
      home: { teamId: "t1", teamName: "Alder Park", realName: "Jo Bloggs" },
      away: { teamId: "t2", teamName: "Beacon Town", email: "k@example.com" },
      result: { type: "played", homeScore: 2, awayScore: 1, homePenalties: null, awayPenalties: null, winner: "home", dateOfBirth: "2011-01-01" },
      scorers: [{ publicName: "striker_sol", side: "home", ownGoal: false, minute: 3, realName: "Sam Real", age: 15 }],
      teamSheets: { home: [{ publicName: "keeper_kai", email: "k@example.com", age: 14, phone: "07700 900123" }], away: [] },
    });
    const match = await getPublicMatch("t-1", "m-1");
    expectNoLeak(match);
    expect(match.scorers).toEqual([{ publicName: "striker_sol", side: "home", ownGoal: false, minute: 3 }]);
    expect(match.teamSheets).toEqual({ home: [{ publicName: "keeper_kai" }], away: [] });
    expect(match.timezone).toBe("Pacific/Auckland");
  });

  it("leaves team sheets and scorers null when the API did not send them (names off)", async () => {
    reply({ id: "m-1", timezone: "UTC", status: "scheduled", home: { teamName: "A" }, away: { teamName: "B" } });
    const match = await getPublicMatch("t-1", "m-1");
    expect(match.teamSheets).toBeNull();
    expect(match.scorers).toBeNull();
  });

  it("reads the five public statuses down to the four words, and never lets 'disputed' through as a status", async () => {
    reply({ timezone: "UTC", nextCursor: null, items: [{ id: "x", status: "disputed", home: { teamName: "A" }, away: { teamName: "B" } }] });
    const page = await listPublicMatches("t-1");
    expect(["scheduled", "postponed", "cancelled", "finished"]).toContain(page.items[0].status);
  });

  it("standings and bracket parsers keep named fields and carry the stage's own points", async () => {
    reply({
      stageName: "League",
      pointsWin: 2,
      pointsDraw: 1,
      pointsLoss: 0,
      nextCursor: "next",
      tables: [{ groupLabel: "Group A", rows: [{ position: 1, teamName: "Alder Park", played: 3, won: 2, drawn: 1, lost: 0, goalsFor: 5, goalsAgainst: 1, goalDifference: 4, points: 5, form: ["W", "D", "W"], realName: "Jo Bloggs" }] }],
    });
    const standings = await getPublicStandings("t-1", "s-1", { areaId: "a1", cursor: "c1" });
    expectNoLeak(standings);
    expect(standings.pointsWin).toBe(2);
    expect(standings.tables[0].rows[0].form).toEqual(["W", "D", "W"]);
    expect(lastCall().url).toContain("/public/tournaments/t-1/stages/s-1/standings?");
    expect(lastCall().url).toContain("areaId=a1");

    reply({ stageName: "Finals", areaId: null, twoLegs: false, rounds: [{ round: 1, roundLabel: "Final", ties: [{ tieNumber: 1, winner: null, legs: [{ id: "l1", leg: null, matchNumber: 7, home: { teamName: "A", realName: "Jo Bloggs" }, away: { slot: "Winner of match 3" }, status: "scheduled", result: null }] }] }] });
    const bracket = await getPublicBracket("t-1", "s-1");
    expectNoLeak(bracket);
    expect(bracket.rounds[0].ties[0].legs[0].away.slot).toBe("Winner of match 3");
    expect(lastCall().url).toContain("/public/tournaments/t-1/stages/s-1/bracket");
  });

  it("a failed read is a TournamentsApiError carrying the status", async () => {
    reply({ message: "Not found" }, 404);
    await expect(getPublicMatch("t-1", "nope")).rejects.toMatchObject({ name: "TournamentsApiError", status: 404 });
  });
});

describe("manager routes", () => {
  it("send the token and use the entry's own paths", async () => {
    reply({ timezone: "Europe/London", items: [] });
    await listManagerMatches("tok", "team 1", "entry-1");
    expect(lastCall().url).toContain("/teams/team%201/tournament-entries/entry-1/matches");
    expect(lastCall().headers.Authorization).toBe("Bearer tok");
  });

  it("the manager list reads dispute, canDispute and the team sheet, and no person field", async () => {
    reply({
      timezone: "Europe/London",
      items: [
        {
          id: "mm-1",
          side: "away",
          opponent: { teamName: "Cedar Vale", realName: "Jo Bloggs" },
          status: "finished",
          result: { type: "played", homeScore: 0, awayScore: 1, homePenalties: null, awayPenalties: null, winner: "away" },
          teamSheet: { open: false },
          dispute: { state: "open", note: "Sam Real scored it", reportedBy: "Jo Bloggs" },
          canDispute: true,
        },
      ],
    });
    const list = await listManagerMatches("tok", "t", "e");
    expectNoLeak(list);
    expect(list.items[0]).toMatchObject({ side: "away", teamSheet: { open: false }, dispute: { state: "open" }, canDispute: true });
  });

  it("the team sheet is read and replaced as ids and shirt numbers, and a withdrawn player has no name", async () => {
    reply({ matchId: "mm-1", open: true, players: [{ tournamentPlayerId: "p1", username: "keeper_kai", shirtNumber: 1, cleared: true, realName: "Sam Real" }, { tournamentPlayerId: "p9", username: "should_not_show", shirtNumber: 4, cleared: false }] });
    const sheet = await getManagerTeamSheet("tok", "t", "e", "mm-1");
    expectNoLeak(sheet);
    expect(sheet.players[1].cleared).toBe(false);
    reply({ matchId: "mm-1", open: true, players: [] });
    await saveManagerTeamSheet("tok", "t", "e", "mm-1", [{ tournamentPlayerId: "p1", shirtNumber: 1 }]);
    const { init } = lastCall();
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({ players: [{ tournamentPlayerId: "p1", shirtNumber: 1 }] });
  });

  it("a dispute is a POST of the note, and a 409 is the server's own sentence", async () => {
    reply({ ok: true }, 201);
    await disputeManagerMatch("tok", "t", "e", "mm-1", "Wrong score");
    expect(lastCall().init.method).toBe("POST");
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ note: "Wrong score" });
    expect(lastCall().url).toContain("/matches/mm-1/dispute");

    reply({ message: "The time to report a problem has passed." }, 409);
    const error = await disputeManagerMatch("tok", "t", "e", "mm-1", "Late").catch((e) => e);
    expect(error).toBeInstanceOf(TournamentsApiError);
    expect(error.status).toBe(409);
    expect(error.message).toBe("The time to report a problem has passed.");
  });
});
