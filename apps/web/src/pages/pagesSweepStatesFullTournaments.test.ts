// @vitest-environment node
/* global Buffer */
import { afterAll, describe, it } from "vitest";
import {
  ENABLED,
  SIGNED_OUT,
  closeBrowser,
  del,
  fail,
  get,
  hold,
  ok,
  page,
  post,
  put,
  runAll,
  type Mock,
  type Page,
  type Resp,
  type StateDef,
} from "./pagesSweepStatesFullHarness";

// FA-1: tournament states with no picture before (public pages, entry, players, age proof, consent, guardian links,
// team sheet, result report). All names are made up. Run (from apps/web, dev server on 5199):
// SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullTournaments.test.ts

// A 500 with no server message, so the page shows its own wording.
const failBare = { status: 500, json: {} };
const click = (name: string | RegExp) => async (pg: Page) => {
  await pg.getByRole("button", typeof name === "string" ? { name, exact: true } : { name }).first().click();
};
const tab = (name: string) => async (pg: Page) => {
  await pg.getByRole("tab", { name, exact: true }).first().click();
};
const steps = (...fns: ((pg: Page) => Promise<void>)[]) => async (pg: Page) => {
  for (const f of fns) await f(pg);
};
const appears = (text: string | RegExp) => async (pg: Page) => {
  await pg.getByText(text).first().waitFor({ state: "visible", timeout: 15000 });
};

// ---------- public data ----------
const STAGES = [
  { id: "st-1", name: "Group stage", status: "pending" },
  { id: "st-2", name: "Knockout", status: "pending" },
];
const tn = (n: number, name: string, over: Record<string, unknown> = {}) => ({
  id: `tn-${n}`,
  name,
  country: "NG",
  regionName: "Lagos",
  areaLabel: "Local government area",
  maxAgeYears: 16,
  status: "open",
  startDate: "2027-03-14",
  registrationOpen: true,
  stages: STAGES,
  ...over,
});
const LIST = [
  tn(1, "Riverside Community Cup"),
  tn(2, "Mainland Fives", { registrationOpen: false }),
  tn(3, "Lagos Schools Shield", { status: "running", registrationOpen: false, startDate: "2026-11-07" }),
  tn(4, "Harmattan Trophy", { status: "finished", registrationOpen: false, startDate: "2026-09-05" }),
  tn(5, "Coastal Youth Cup", { status: "cancelled", registrationOpen: false, startDate: "2027-01-09" }),
];
const AREAS = [
  { id: "area-1", name: "Surulere", approvedTeamCount: 6 },
  { id: "area-2", name: "Ikeja", approvedTeamCount: 1 },
  { id: "area-3", name: "Eti-Osa", approvedTeamCount: 0 },
];
const detail = (over: Record<string, unknown> = {}) => ({ ...tn(1, "Riverside Community Cup"), areas: AREAS, ...over });
const T = "/grassroots/tournaments/tn-1";
const tournament = (over: Record<string, unknown> = {}) => get("/public/tournaments/tn-1", ok(detail(over)));
const running = tournament({ status: "running", registrationOpen: false, startDate: "2026-11-07", startedOn: "2026-11-07", stages: [{ id: "st-1", name: "Group stage", status: "finished" }, { id: "st-2", name: "Knockout", status: "running" }] });
const MANY = Array.from({ length: 26 }, (_, i) => ({ id: `area-${i + 1}`, name: `District ${String.fromCharCode(65 + i)}`, approvedTeamCount: i % 4 }));

const list: StateDef[] = [
  { state: "tournaments-list", route: "/grassroots/tournaments", ready: "Harmattan Trophy", mocks: [get("/public/tournaments", ok(page(LIST)))] },
  { state: "tournaments-list-signed-out", route: "/grassroots/tournaments", ready: "Harmattan Trophy", mocks: [SIGNED_OUT, get("/public/tournaments", ok(page(LIST)))] },
  { state: "tournaments-loading", route: "/grassroots/tournaments", ready: "Tournaments", mocks: [get("/public/tournaments", hold)], after: "Loading tournaments…" },
  { state: "tournaments-error", route: "/grassroots/tournaments", ready: /load tournaments/, mocks: [get("/public/tournaments", fail())] },
  { state: "tournaments-empty", route: "/grassroots/tournaments", ready: "No tournaments yet", mocks: [get("/public/tournaments", ok(page([])))] },
  { state: "tournaments-show-more", route: "/grassroots/tournaments", ready: "Show more", mocks: [get("/public/tournaments", ok(page(LIST.slice(0, 2), "c2")))] },
  { state: "tournaments-show-more-busy", route: "/grassroots/tournaments", ready: "Show more", mocks: [get("/public/tournaments", (r) => (r.url.searchParams.get("cursor") ? hold : ok(page(LIST.slice(0, 2), "c2"))))], act: click("Show more"), after: "Loading…" },
  { state: "tournaments-show-more-error", route: "/grassroots/tournaments", ready: "Show more", mocks: [get("/public/tournaments", (r) => (r.url.searchParams.get("cursor") ? fail() : ok(page(LIST.slice(0, 2), "c2"))))], act: click("Show more"), after: /couldn.t load more tournaments/i },
  { state: "tournaments-show-more-end", route: "/grassroots/tournaments", ready: "Show more", mocks: [get("/public/tournaments", (r) => ok(r.url.searchParams.get("cursor") ? page(LIST.slice(2)) : page(LIST.slice(0, 2), "c2")))], act: click("Show more"), after: /all the tournaments/ },
];

const one: StateDef[] = [
  { state: "tournament-loading", route: T, ready: "Soccernity", mocks: [get("/public/tournaments/tn-1", hold)], after: "Loading tournament…" },
  { state: "tournament-not-found", route: T, ready: "Tournament not found", mocks: [get("/public/tournaments/tn-1", fail(404, "Not found"))] },
  { state: "tournament-error", route: T, ready: /load this tournament/, mocks: [get("/public/tournaments/tn-1", fail())] },
  { state: "tournament-page-open", route: T, ready: "Registration is open.", mocks: [tournament()] },
  { state: "tournament-page-registration-closed", route: T, ready: "Registration is closed.", mocks: [tournament({ registrationOpen: false })] },
  { state: "tournament-page-running", route: T, ready: "This tournament is under way.", mocks: [running] },
  { state: "tournament-page-finished", route: T, ready: "This tournament has finished.", mocks: [tournament({ status: "finished", registrationOpen: false, startDate: "2026-09-05", stages: [{ id: "st-1", name: "Group stage", status: "finished" }] })] },
  { state: "tournament-page-cancelled", route: T, ready: "This tournament has been cancelled.", mocks: [tournament({ status: "cancelled", registrationOpen: false })] },
  { state: "tournament-page-not-open", route: T, ready: "This tournament has not opened yet.", mocks: [tournament({ status: "draft", registrationOpen: false, startDate: null })] },
  { state: "tournament-page-empty", route: T, ready: "No stages have been added yet.", mocks: [tournament({ stages: [], areas: [] })] },
  { state: "tournament-page-area-search", route: T, ready: "District A", mocks: [tournament({ areas: MANY })] },
  { state: "tournament-page-area-search-no-match", route: T, ready: "District A", mocks: [tournament({ areas: MANY })], act: async (pg) => { await pg.getByPlaceholder("Search by name").fill("zzz"); }, after: /matches .zzz/ },
];

// ---------- area ----------
const AREA = `${T}/areas/area-1`;
const AREA_TEAMS = [
  { teamId: "team-1", name: "Surulere United", city: "Lagos", playersShown: true },
  { teamId: "team-2", name: "Yaba College FC", city: "Lagos", playersShown: true },
  { teamId: "team-3", name: "Harbour Town Academy", city: "Lagos", playersShown: false },
];
const areaTeams = (teams: unknown[] = AREA_TEAMS, next: string | null = null) => get("/public/tournaments/tn-1/areas/area-1/teams", ok({ areaName: "Surulere", teams, nextCursor: next }));
const squad = (reply: Resp) => get("/public/tournaments/tn-1/teams/team-1/players", reply);
const showSquad = click("Show squad");
const area: StateDef[] = [
  { state: "tournament-area-loading", route: AREA, ready: "Soccernity", mocks: [get("/public/tournaments/tn-1", hold)], after: "Loading…" },
  { state: "tournament-area-not-found", route: AREA, ready: /not found/i, mocks: [get("/public/tournaments/tn-1", fail(404, "Not found"))] },
  { state: "tournament-area-error", route: AREA, ready: /load this page/, mocks: [tournament(), get("/public/tournaments/tn-1/areas/area-1/teams", fail())] },
  { state: "tournament-area-page", route: AREA, ready: "Yaba College FC", mocks: [tournament(), areaTeams()] },
  { state: "tournament-area-empty", route: AREA, ready: "No approved teams yet", mocks: [tournament(), areaTeams([])] },
  { state: "tournament-area-squad-loading", route: AREA, ready: "Yaba College FC", mocks: [tournament(), areaTeams(), squad(hold)], act: showSquad, after: "Loading the squad…" },
  { state: "tournament-area-squad-error", route: AREA, ready: "Yaba College FC", mocks: [tournament(), areaTeams(), squad(fail())], act: showSquad, after: /load this squad/ },
  { state: "tournament-area-squad-empty", route: AREA, ready: "Yaba College FC", mocks: [tournament(), areaTeams(), squad(ok({ players: [] }))], act: showSquad, after: "No players to show" },
  { state: "tournament-area-squad-open", route: AREA, ready: "Yaba College FC", mocks: [tournament(), areaTeams(), squad(ok({ players: [{ publicName: "ade_b" }, { publicName: "kemi_gk" }, { publicName: "tolu_wing" }] }))], act: showSquad, after: "tolu_wing" },
  { state: "tournament-area-show-more-error", route: AREA, ready: "Show more", mocks: [tournament(), get("/public/tournaments/tn-1/areas/area-1/teams", (r) => (r.url.searchParams.get("cursor") ? fail() : ok({ areaName: "Surulere", teams: AREA_TEAMS, nextCursor: "c2" })))], act: click("Show more"), after: /load more teams/ },
  { state: "tournament-area-show-more-end", route: AREA, ready: "Show more", mocks: [tournament(), get("/public/tournaments/tn-1/areas/area-1/teams", (r) => ok({ areaName: "Surulere", teams: r.url.searchParams.get("cursor") ? [] : AREA_TEAMS, nextCursor: r.url.searchParams.get("cursor") ? null : "c2" }))], act: click("Show more"), after: /all the teams/ },
];

// ---------- fixtures, results, tables, bracket, match ----------
const side = (name: string | null, slot: string | null = null) => ({ teamId: name ? `t-${name}` : null, teamName: name, areaName: name ? "Surulere" : null, slot });
const played = (h: number, a: number, over: Record<string, unknown> = {}) => ({ type: "played", homeScore: h, awayScore: a, homePenalties: null, awayPenalties: null, winner: h === a ? null : h > a ? "home" : "away", ...over });
const match = (n: number, over: Record<string, unknown> = {}) => ({
  id: `m-${n}`,
  stageName: "Group stage",
  areaName: "Surulere",
  groupLabel: "Group A",
  round: null,
  roundLabel: null,
  matchNumber: n,
  scheduledAt: "2027-03-14T10:00:00.000Z",
  timezone: "Africa/Lagos",
  venueName: "Campos Square Pitch 1",
  home: side("Surulere United"),
  away: side("Yaba College FC"),
  status: "scheduled",
  result: null,
  ...over,
});
const FIX = [
  match(1),
  match(2, { status: "postponed", scheduledAt: null, home: side("Harbour Town"), away: side("Ikeja Rovers") }),
  match(3, { status: "cancelled", home: side("Festac Juniors"), away: side("Apapa City") }),
  match(29, { groupLabel: null, roundLabel: "Quarter-final", scheduledAt: "2027-03-21T13:00:00.000Z", home: side(null, "Winner of match 1"), away: side(null, null) }),
];
const RES = [
  match(1, { status: "finished", result: played(2, 1) }),
  match(2, { status: "finished", result: { type: "walkover", homeScore: null, awayScore: null, homePenalties: null, awayPenalties: null, winner: "away" }, home: side("Harbour Town"), away: side("Ikeja Rovers") }),
  match(3, { status: "finished", result: played(1, 1, { homePenalties: 5, awayPenalties: 4, winner: "home" }), home: side("Festac Juniors"), away: side("Apapa City") }),
  match(4, { status: "cancelled", home: side("Isolo Stars"), away: side("Agege Town") }),
];
const matches = (items: unknown[], next: string | null = null) => get("/public/tournaments/tn-1/matches", ok({ timezone: "Africa/Lagos", items, nextCursor: next }));
const FX = `${T}/fixtures`;
const RS = `${T}/results`;
const selectByLabel = (label: string, value: string) => async (pg: Page) => {
  await pg.getByLabel(label).selectOption({ label: value });
};
const matchPages: StateDef[] = [
  { state: "tournament-fixtures-loading", route: FX, ready: "Riverside Community Cup", mocks: [tournament(), get("/public/tournaments/tn-1/matches", hold)], after: "Loading the fixtures…" },
  { state: "tournament-fixtures-error", route: FX, ready: /load the matches/, mocks: [tournament(), get("/public/tournaments/tn-1/matches", failBare)] },
  { state: "tournament-fixtures-empty", route: FX, ready: "No fixtures yet", mocks: [tournament(), matches([])] },
  { state: "tournament-fixtures-list", route: FX, ready: "Surulere United", mocks: [tournament(), matches(FIX)] },
  { state: "tournament-fixtures-filtered", route: FX, ready: "Surulere United", mocks: [tournament(), matches(FIX)], act: steps(selectByLabel("Stage", "Knockout"), selectByLabel("Local government area", "Ikeja")) },
  { state: "tournament-fixtures-show-more-error", route: FX, ready: "Show more", mocks: [tournament(), get("/public/tournaments/tn-1/matches", (r) => (r.url.searchParams.get("cursor") ? fail() : ok({ timezone: "Africa/Lagos", items: FIX, nextCursor: "c2" })))], act: click("Show more"), after: /load more matches/ },
  { state: "tournament-fixtures-show-more-end", route: FX, ready: "Show more", mocks: [tournament(), get("/public/tournaments/tn-1/matches", (r) => ok({ timezone: "Africa/Lagos", items: r.url.searchParams.get("cursor") ? [] : FIX, nextCursor: r.url.searchParams.get("cursor") ? null : "c2" }))], act: click("Show more"), after: /every match/ },
  { state: "tournament-results-empty", route: RS, ready: "No results yet", mocks: [running, matches([])] },
  { state: "tournament-results-list", route: RS, ready: "Surulere United", mocks: [running, matches(RES)] },
];

const TABLES = `${T}/tables`;
const BRACKET = `${T}/bracket`;
const row = (position: number, teamName: string, pts: number, over: Record<string, unknown> = {}) => ({
  position,
  teamName,
  areaName: "Surulere",
  played: 3,
  won: 2,
  drawn: 0,
  lost: 1,
  goalsFor: 6,
  goalsAgainst: 3,
  goalDifference: 3,
  points: pts,
  form: ["W", "L", "W"],
  tiedUnresolved: false,
  ...over,
});
const STANDINGS = {
  stageName: "Group stage",
  pointsWin: 3,
  pointsDraw: 1,
  pointsLoss: 0,
  nextCursor: null,
  tables: [
    { groupLabel: "Group A", rows: [row(1, "Surulere United", 7), row(2, "Yaba College FC", 6), row(3, "Harbour Town", 3, { tiedUnresolved: true }), row(3, "Ikeja Rovers", 3, { tiedUnresolved: true, form: ["D", "L", "D"] })] },
  ],
};
const standings = (over: Record<string, unknown> = {}) => get(/^\/public\/tournaments\/tn-1\/stages\/[^/]+\/standings/, ok({ ...STANDINGS, ...over }));
const stdReply = (reply: Resp) => get(/^\/public\/tournaments\/tn-1\/stages\/[^/]+\/standings/, reply);
const bracketReply = (reply: Resp) => get(/^\/public\/tournaments\/tn-1\/stages\/[^/]+\/bracket/, reply);
const leg = (n: number, h: unknown, a: unknown, over: Record<string, unknown> = {}) => ({ id: `leg-${n}`, leg: null, matchNumber: n, scheduledAt: "2027-03-21T13:00:00.000Z", timezone: "Africa/Lagos", venueName: "Campos Square Pitch 1", home: h, away: a, status: "scheduled", result: null, ...over });
const BR = {
  stageName: "Knockout",
  areaId: "area-1",
  twoLegs: false,
  rounds: [
    {
      round: 1,
      roundLabel: "Semi-final",
      ties: [
        { tieNumber: 1, winner: "home", legs: [leg(1, side("Surulere United"), side("Ikeja Rovers"), { status: "finished", result: played(3, 1) })] },
        { tieNumber: 2, winner: "away", legs: [leg(2, side("Harbour Town"), side("Yaba College FC"), { status: "finished", result: { type: "walkover", homeScore: null, awayScore: null, homePenalties: null, awayPenalties: null, winner: "away" } })] },
      ],
    },
    { round: 2, roundLabel: "Final", ties: [{ tieNumber: 3, winner: null, legs: [leg(3, side("Surulere United"), side(null, "Winner of match 2"))] }] },
  ],
};
const code = (c: string, message: string): Resp => ({ status: 409, json: { code: c, message } });
const tablesBracket: StateDef[] = [
  { state: "tournament-tables-unavailable", route: TABLES, ready: /not available for this tournament yet/, mocks: [tournament({ stages: [{ name: "Group stage", status: "pending" }] })] },
  { state: "tournament-bracket-unavailable", route: BRACKET, ready: /not available for this tournament yet/, mocks: [tournament({ stages: [{ name: "Knockout", status: "pending" }] })] },
  { state: "tournament-tables-loading", route: TABLES, ready: "Riverside Community Cup", mocks: [running, stdReply(hold)], after: "Loading the tables…" },
  { state: "tournament-tables-error", route: TABLES, ready: /load the table/, mocks: [running, stdReply(failBare)] },
  { state: "tournament-tables-no-table-stage", route: TABLES, ready: "Go to the Bracket tab", mocks: [running, stdReply(code("stage_has_no_table", "This stage has no table."))] },
  { state: "tournament-tables-empty", route: TABLES, ready: "No table yet", mocks: [running, standings({ tables: [] })] },
  { state: "tournament-tables-list", route: TABLES, ready: "Level on every tie-break", mocks: [running, standings()] },
  { state: "tournament-tables-show-more-error", route: TABLES, ready: "Show more", mocks: [running, get(/^\/public\/tournaments\/tn-1\/stages\/[^/]+\/standings/, (r) => (r.url.searchParams.get("cursor") ? fail() : ok({ ...STANDINGS, nextCursor: "c2" })))], act: click("Show more"), after: /load more of the table/ },
  { state: "tournament-bracket-loading", route: BRACKET, ready: "Riverside Community Cup", mocks: [running, bracketReply(hold)], after: "Loading the bracket…" },
  { state: "tournament-bracket-error", route: BRACKET, ready: /load the bracket/, mocks: [running, bracketReply(failBare)] },
  { state: "tournament-bracket-no-bracket-stage", route: BRACKET, ready: "Go to the Tables tab", mocks: [running, bracketReply(code("stage_has_no_bracket", "This stage has no bracket."))] },
  { state: "tournament-bracket-empty", route: BRACKET, ready: "No bracket yet", mocks: [running, bracketReply(ok({ ...BR, rounds: [] }))] },
  { state: "tournament-bracket-list", route: BRACKET, ready: "Semi-final", mocks: [running, bracketReply(ok(BR))] },
];

const MATCH = `${T}/matches/m-1`;
const detailMatch = (over: Record<string, unknown> = {}) =>
  get("/public/tournaments/tn-1/matches/m-1", ok({ ...match(1, { status: "finished", result: played(2, 1) }), teamSheets: { home: [{ publicName: "ade_b" }, { publicName: "kemi_gk" }], away: [{ publicName: "tolu_wing" }, { publicName: "bola_9" }] }, scorers: [{ publicName: "ade_b", side: "home", ownGoal: false, minute: 12 }, { publicName: "bola_9", side: "away", ownGoal: false, minute: 40 }, { publicName: "tolu_wing", side: "home", ownGoal: true, minute: 55 }], ...over }));
const matchPage: StateDef[] = [
  { state: "tournament-match-loading", route: MATCH, ready: "Soccernity", mocks: [tournament(), get("/public/tournaments/tn-1/matches/m-1", hold)], after: "Loading match…" },
  { state: "tournament-match-not-found", route: MATCH, ready: "Match not found", mocks: [tournament(), get("/public/tournaments/tn-1/matches/m-1", fail(404, "Not found"))] },
  { state: "tournament-match-error", route: MATCH, ready: /load this match/, mocks: [tournament(), get("/public/tournaments/tn-1/matches/m-1", fail())] },
  { state: "tournament-match-played", route: MATCH, ready: "Scorers", mocks: [running, detailMatch()] },
  { state: "tournament-match-upcoming", route: MATCH, ready: "Surulere United", mocks: [tournament(), detailMatch({ status: "scheduled", result: null, teamSheets: null, scorers: null })] },
];

// ---------- entering a team ----------
const ENTER = `${T}/enter?area=area-1`;
const myTeamsRes = (running: unknown[]) => get("/users/me/teams", ok({ running, playing: [], invitations: [], requests: [] }));
const RUN = [
  { id: "team-1", name: "Surulere United", city: "Lagos", leagueType: "informal" },
  { id: "team-2", name: "Yaba College FC", city: "Lagos", leagueType: "school" },
];
const submit = click("Submit entry");
const enterReady = (extra: Mock[] = []): Mock[] => [...extra, tournament(), myTeamsRes(RUN)];
const enterPost = (reply: Resp) => post(/^\/teams\/team-\d\/tournament-entries$/, reply);
const chooseTeam = async (pg: Page) => {
  await pg.getByText("Surulere United").first().click();
};
const enter: StateDef[] = [
  { state: "tournament-enter-loading", route: ENTER, ready: "Soccernity", mocks: [get("/public/tournaments/tn-1", hold)], after: "Loading tournament…" },
  { state: "tournament-enter-not-found", route: ENTER, ready: "Tournament not found", mocks: [get("/public/tournaments/tn-1", fail(404, "Not found"))] },
  { state: "tournament-enter-error", route: ENTER, ready: /load this tournament/, mocks: [get("/public/tournaments/tn-1", fail())] },
  { state: "tournament-enter-signed-out", route: ENTER, ready: "Sign in to enter a team", mocks: [SIGNED_OUT, tournament()] },
  { state: "tournament-enter-closed", route: ENTER, ready: "Entries are closed", mocks: [tournament({ registrationOpen: false })] },
  { state: "tournament-enter-teams-loading", route: ENTER, ready: "Soccernity", mocks: [tournament(), get("/users/me/teams", hold)], after: "Loading your teams…" },
  { state: "tournament-enter-teams-error", route: ENTER, ready: /load your teams/, mocks: [tournament(), get("/users/me/teams", fail())] },
  { state: "tournament-enter-no-teams", route: ENTER, ready: "You have no teams yet", mocks: [tournament(), myTeamsRes([])] },
  { state: "tournament-enter-form", route: ENTER, ready: "Submit entry", mocks: enterReady(), act: chooseTeam },
  { state: "tournament-enter-sending", route: ENTER, ready: "Submit entry", mocks: enterReady([enterPost(hold)]), act: steps(chooseTeam, submit), after: "Sending…" },
  { state: "tournament-enter-error-message", route: ENTER, ready: "Submit entry", mocks: enterReady([enterPost(fail(409, "That team is already entered in this tournament."))]), act: steps(chooseTeam, submit), after: "That team is already entered in this tournament." },
  { state: "tournament-enter-consent-error", route: ENTER, ready: "Submit entry", mocks: enterReady([enterPost({ status: 403, json: { code: "guardian_consent_pending", message: "Your account is waiting for guardian consent." } })]), act: steps(chooseTeam, submit), after: "Check consent status" },
  { state: "tournament-enter-success", route: ENTER, ready: "Submit entry", mocks: enterReady([enterPost(ok({ id: "entry-9", tournamentId: "tn-1", teamId: "team-1", areaId: "area-1", status: "submitted" }))]), act: steps(chooseTeam, submit), after: "Entry submitted" },
];

// ---------- the organiser's players (under an approved entry, and the add page) ----------
const entry = (over: Record<string, unknown> = {}) => ({
  id: "entry-1",
  status: "approved",
  decisionNote: null,
  createdAt: "2026-12-01T09:00:00.000Z",
  teamId: "team-1",
  teamName: "Surulere United",
  city: "Lagos",
  areaId: "area-1",
  areaName: "Surulere",
  areaLabel: "Local government area",
  tournamentId: "tn-1",
  tournamentName: "Riverside Community Cup",
  tournamentStatus: "open",
  ...over,
});
const entries = (over: Record<string, unknown> = {}) => get("/users/me/tournament-entries", ok({ items: [entry(over)] }));
const BROWSE = "/grassroots";
const shell = (over: Record<string, unknown> = {}): Mock[] => [get("/teams", ok(page([]))), myTeamsRes([]), entries(over)];
const player = (id: string, username: string, clearance: string) => ({ id, publicName: username, username, clearance });
const PLAYERS = [
  player("p-1", "ade_b", "cleared"),
  player("p-2", "kemi_gk", "awaiting_guardian"),
  player("p-3", "tolu_wing", "awaiting_age_proof"),
  player("p-4", "bola_9", "awaiting_player_consent"),
  player("p-5", "dayo_cb", "consent_withdrawn"),
  player("p-6", "femi_lb", "not_eligible"),
  player("p-7", "ify_st", "removed"),
];
const PL = "/teams/team-1/tournament-entries/entry-1/players";
const players = (items: unknown[] = PLAYERS) => get(PL, ok({ items }));
const panel: StateDef[] = [
  { state: "tournament-entry-players-loading", route: BROWSE, ready: "My entries", mocks: [...shell(), get(PL, hold)], after: "Loading the players…" },
  { state: "tournament-entry-players-error", route: BROWSE, ready: /load the players/, mocks: [...shell(), get(PL, fail())] },
  { state: "tournament-entry-players-empty", route: BROWSE, ready: "No players yet", mocks: [...shell(), players([])] },
  { state: "tournament-entry-players-empty-closed", route: BROWSE, ready: "No players yet", mocks: [...shell({ tournamentStatus: "running" }), players([])] },
  { state: "tournament-entry-players-list", route: BROWSE, ready: "ade_b", mocks: [...shell(), players()] },
  { state: "tournament-entry-players-remove-confirm", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(PLAYERS.slice(0, 3))], act: click("Remove ade_b"), after: "Yes, remove ade_b" },
  { state: "tournament-entry-players-removing", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(PLAYERS.slice(0, 3)), del(`${PL}/p-1`, hold)], act: steps(click("Remove ade_b"), click("Yes, remove ade_b")), after: "Removing…" },
  { state: "tournament-entry-players-link-sent", route: BROWSE, ready: "kemi_gk", mocks: [...shell(), players(PLAYERS.slice(0, 3)), post(`${PL}/p-2/resend-consent`, { status: 204 })], act: click("Send the guardian link again for kemi_gk"), after: /emailed the guardian a new link/ },
  { state: "tournament-entry-players-action-error", route: BROWSE, ready: "kemi_gk", mocks: [...shell(), players(PLAYERS.slice(0, 3)), post(`${PL}/p-2/resend-consent`, fail(409, "This player's guardian can't be asked yet."))], act: click("Send the guardian link again for kemi_gk"), after: /can.t be asked yet/ },
];

const ADD = "/grassroots/tournaments/entries/entry-1/players/add";
const roster = (items: unknown[], next: string | null = null) => get("/teams/team-1/members", ok({ items, count: items.length, nextCursor: next }));
const member = (id: string, name: string) => ({ userId: id, publicName: name, username: name, avatarUrl: null, position: null });
const ROSTER = [member("u-1", "ade_b"), member("u-8", "gbenga_5"), member("u-9", "seun_mid")];
const addShell = (extra: Mock[] = [], over: Record<string, unknown> = {}): Mock[] => [...extra, entries(over), players(PLAYERS.slice(0, 1)), roster(ROSTER)];
const addPlayer = click("Add gbenga_5");
const addPost = (reply: Resp) => post(PL, reply);
const add: StateDef[] = [
  { state: "tournament-add-players-signed-out", route: ADD, ready: "Sign in to add players", mocks: [SIGNED_OUT] },
  { state: "tournament-add-players-loading", route: ADD, ready: "Soccernity", mocks: [get("/users/me/tournament-entries", hold)], after: "Loading the roster…" },
  { state: "tournament-add-players-not-found", route: ADD, ready: "Entry not found", mocks: [get("/users/me/tournament-entries", ok({ items: [] }))] },
  { state: "tournament-add-players-error", route: ADD, ready: /load the roster/, mocks: [entries(), players([]), get("/teams/team-1/members", fail())] },
  { state: "tournament-add-players-list", route: ADD, ready: "gbenga_5", mocks: addShell() },
  { state: "tournament-add-players-closed", route: ADD, ready: "gbenga_5", mocks: addShell([], { tournamentStatus: "running" }) },
  { state: "tournament-add-players-adding", route: ADD, ready: "gbenga_5", mocks: addShell([addPost(hold)]), act: addPlayer, after: "Adding…" },
  { state: "tournament-add-players-added", route: ADD, ready: "gbenga_5", mocks: addShell([addPost(ok({ ...player("p-9", "gbenga_5", "awaiting_age_proof"), notice: null }))]), act: addPlayer, after: "gbenga_5 has been added." },
  { state: "tournament-add-players-notice", route: ADD, ready: "gbenga_5", mocks: addShell([addPost(ok({ ...player("p-9", "gbenga_5", "awaiting_guardian"), notice: "We can't ask this player's guardian yet. We'll ask as soon as we can." }))]), act: addPlayer, after: /ask this player.s guardian yet/ },
  { state: "tournament-add-players-row-error", route: ADD, ready: "gbenga_5", mocks: addShell([addPost(fail(403, "You can't add this player."))]), act: addPlayer, after: "You can't add this player." },
  { state: "tournament-add-players-none-left", route: ADD, ready: "Nobody left to add", mocks: [entries(), players(PLAYERS.slice(0, 1)), roster([ROSTER[0]])] },
  { state: "tournament-add-players-show-more-error", route: ADD, ready: "Show more", mocks: [entries(), players([]), get("/teams/team-1/members", (r) => (r.url.searchParams.get("cursor") ? fail() : ok({ items: ROSTER, count: 9, nextCursor: "c2" })))], act: click("Show more"), after: /load more of the roster/ },
];

// ---------- manager fixtures, team sheet, result report ----------
const ML = "/teams/team-1/tournament-entries/entry-1/matches";
const mm = (n: number, over: Record<string, unknown> = {}) => ({
  id: `mm-${n}`,
  stageName: "Group stage",
  areaName: "Surulere",
  groupLabel: "Group A",
  round: null,
  roundLabel: null,
  matchNumber: n,
  side: "home",
  opponent: side("Yaba College FC"),
  scheduledAt: "2027-03-14T10:00:00.000Z",
  timezone: "Africa/Lagos",
  venueName: "Campos Square Pitch 1",
  status: "scheduled",
  result: null,
  teamSheet: { open: true },
  dispute: null,
  canDispute: false,
  ...over,
});
const MANAGER = [
  mm(1),
  mm(2, { side: "away", opponent: side("Harbour Town"), status: "finished", result: played(1, 2), teamSheet: { open: false }, canDispute: true, scheduledAt: "2027-03-07T10:00:00.000Z" }),
  mm(3, { opponent: side(null, "Winner of match 7"), status: "postponed", scheduledAt: null }),
];
const managerList = (items: unknown[] = MANAGER) => get(ML, ok({ timezone: "Africa/Lagos", items }));
const fixturesTab = steps(appears("ade_b"), tab("Fixtures"));
const sheetTab = steps(appears("ade_b"), tab("Team sheet"));
const openSheet = steps(sheetTab, click("Team sheet"), appears(/Team sheet for/));
const openReport = steps(fixturesTab, click("Result"));
const SHEET = `${ML}/mm-1/team-sheet`;
const CLEARED = [player("p-1", "ade_b", "cleared"), player("p-2", "kemi_gk", "cleared"), player("p-3", "tolu_wing", "cleared")];
const sheetPlayer = (id: string, username: string | null, shirtNumber: number | null, cleared = true) => ({ tournamentPlayerId: id, username, shirtNumber, clearance: cleared ? "cleared" : "withdrawn" });
const sheet = (players_: unknown[] = [sheetPlayer("p-1", "ade_b", 9), sheetPlayer("p-2", "kemi_gk", 1), sheetPlayer("p-8", null, 4, false)], open = true) =>
  get(SHEET, ok({ matchId: "mm-1", open, players: players_ }));
const base = (extra: Mock[] = []): Mock[] => [...extra, ...shell(), players(CLEARED), managerList()];
const shirt = (value: string) => async (pg: Page) => {
  await pg.getByLabel("Shirt number for ade_b").fill(value);
};
const save = click("Save team sheet");
const report = async (pg: Page) => {
  await pg.getByLabel("What is wrong with this result?").fill("The score was 2-2, not 2-1.");
};
const manager: StateDef[] = [
  { state: "tournament-entry-fixtures-loading", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(CLEARED), get(ML, hold)], act: tab("Fixtures"), after: "Loading your fixtures…" },
  { state: "tournament-entry-fixtures-error", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(CLEARED), get(ML, failBare)], act: tab("Fixtures"), after: /load your fixtures/ },
  { state: "tournament-entry-fixtures-empty", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(CLEARED), managerList([])], act: tab("Fixtures"), after: "No fixtures yet" },
  { state: "tournament-entry-fixtures-list", route: BROWSE, ready: "ade_b", mocks: base(), act: tab("Fixtures"), after: /Times are in/ },
  { state: "tournament-entry-team-sheet-choose", route: BROWSE, ready: "ade_b", mocks: base(), act: tab("Team sheet"), after: "Choose a match to name the players for." },
  { state: "tournament-team-sheet-loading", route: BROWSE, ready: "ade_b", mocks: base([get(SHEET, hold)]), act: steps(tab("Team sheet"), click("Team sheet")), after: "Loading the team sheet…" },
  { state: "tournament-team-sheet-error", route: BROWSE, ready: "ade_b", mocks: base([get(SHEET, failBare)]), act: steps(tab("Team sheet"), click("Team sheet")), after: /load the team sheet/ },
  { state: "tournament-team-sheet-editor", route: BROWSE, ready: "ade_b", mocks: base([sheet()]), act: openSheet },
  { state: "tournament-team-sheet-closed", route: BROWSE, ready: "ade_b", mocks: base([sheet(undefined, false)]), act: openSheet, after: "The team sheet is closed." },
  { state: "tournament-team-sheet-no-players", route: BROWSE, ready: "ade_b", mocks: [...shell(), get(PL, ok({ items: [player("p-1", "ade_b", "awaiting_age_proof")] })), managerList(), sheet([])], act: openSheet, after: /No cleared players yet/ },
  { state: "tournament-team-sheet-validation", route: BROWSE, ready: "ade_b", mocks: base([sheet()]), act: steps(openSheet, shirt("1"), save), after: /Two players have shirt number/ },
  { state: "tournament-team-sheet-saving", route: BROWSE, ready: "ade_b", mocks: base([sheet(), put(SHEET, hold)]), act: steps(openSheet, save), after: "Saving…" },
  { state: "tournament-team-sheet-save-error", route: BROWSE, ready: "ade_b", mocks: base([sheet(), put(SHEET, fail(409, "The team sheet is closed for this match."))]), act: steps(openSheet, save), after: /closed for this match/ },
  { state: "tournament-team-sheet-saved", route: BROWSE, ready: "ade_b", mocks: base([sheet(), put(SHEET, ok({ matchId: "mm-1", open: true, players: [sheetPlayer("p-1", "ade_b", 9), sheetPlayer("p-2", "kemi_gk", 1)] }))]), act: steps(openSheet, save), after: "Team sheet saved." },
  { state: "tournament-result-report-form", route: BROWSE, ready: "ade_b", mocks: base(), act: openReport, after: "Report a problem with this result" },
  { state: "tournament-result-report-too-long", route: BROWSE, ready: "ade_b", mocks: base(), act: steps(openReport, async (pg) => { await pg.getByLabel("What is wrong with this result?").fill("The second goal was offside. ".repeat(12)); }), after: /characters or fewer/ },
  { state: "tournament-result-report-sending", route: BROWSE, ready: "ade_b", mocks: base([post(`${ML}/mm-2/dispute`, hold)]), act: steps(openReport, report, click("Send report")), after: "Sending…" },
  { state: "tournament-result-report-error", route: BROWSE, ready: "ade_b", mocks: base([post(`${ML}/mm-2/dispute`, fail(409, "Reporting this result has closed."))]), act: steps(openReport, report, click("Send report")), after: "Reporting this result has closed." },
  { state: "tournament-result-report-sent", route: BROWSE, ready: "ade_b", mocks: base([post(`${ML}/mm-2/dispute`, ok({}))]), act: steps(openReport, report, click("Send report")), after: /Your report has been sent/ },
  { state: "tournament-result-report-resolved", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(CLEARED), managerList([mm(2, { status: "finished", result: played(2, 1), dispute: { state: "resolved" } })])], act: openReport, after: /organisers have looked/ },
  { state: "tournament-result-report-closed", route: BROWSE, ready: "ade_b", mocks: [...shell(), players(CLEARED), managerList([mm(2, { status: "finished", result: played(2, 1) })])], act: openReport, after: /is closed/ },
];

// ---------- the player's own pages ----------
const me = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  tournamentId: "tn-1",
  tournamentName: "Riverside Community Cup",
  teamName: "Surulere United",
  areaLabel: "Local government area",
  areaName: "Surulere",
  bornOnOrAfter: "2010-03-14",
  clearance: "awaiting_age_proof",
  ageProofStatus: "none",
  ageProofRejectReason: null,
  ageProofRejectSentence: null,
  consentNeeded: false,
  consentFrom: "guardian",
  consentStatements: [],
  ...over,
});
const STATEMENTS = ["Your username is shown in the team’s squad and on team sheets.", "Soccernity staff may check your age proof.", "An organiser may call your emergency contact."];
const MINE = [
  me("pl-1", {}),
  me("pl-2", { tournamentName: "Mainland Fives", clearance: "awaiting_player_consent", consentNeeded: true, consentFrom: "self", consentStatements: STATEMENTS, bornOnOrAfter: null }),
  me("pl-3", { tournamentName: "Lagos Schools Shield", clearance: "awaiting_guardian", consentNeeded: true }),
  me("pl-4", { tournamentName: "Harmattan Trophy", clearance: "cleared", ageProofStatus: "approved" }),
  me("pl-5", { tournamentName: "Coastal Youth Cup", clearance: "consent_withdrawn", consentFrom: "self" }),
  me("pl-6", { tournamentName: "Island Youth Cup", clearance: "not_eligible" }),
];
const mineMock = (items: unknown[] = MINE) => get("/users/me/tournament-players", ok({ items }));
const MYT = "/grassroots/my-tournaments";
const myt: StateDef[] = [
  { state: "tournament-mine-signed-out", route: MYT, ready: "Sign in to see your tournaments", mocks: [SIGNED_OUT] },
  { state: "tournament-mine-loading", route: MYT, ready: "Soccernity", mocks: [get("/users/me/tournament-players", hold)], after: "Loading your tournaments…" },
  { state: "tournament-mine-error", route: MYT, ready: /load your tournaments/, mocks: [get("/users/me/tournament-players", fail())] },
  { state: "tournament-mine-empty", route: MYT, ready: "No tournaments yet", mocks: [mineMock([])] },
  { state: "tournament-mine-list", route: MYT, ready: "Island Youth Cup", mocks: [mineMock()] },
];

const AGE = "/grassroots/my-tournaments/pl-1/age-proof";
const agePlayer = (over: Record<string, unknown> = {}) => mineMock([me("pl-1", over)]);
const png = { name: "school-id.png", mimeType: "image/png", buffer: Buffer.alloc(240 * 1024, 1) };
const choose = (file: { name: string; mimeType: string; buffer: Buffer }) => async (pg: Page) => {
  await pg.locator("input[type=file]").setInputFiles(file);
};
const UP = "/users/me/tournament-players/pl-1/age-proof";
const age: StateDef[] = [
  { state: "tournament-age-proof-signed-out", route: AGE, ready: "Sign in to upload your age proof", mocks: [SIGNED_OUT] },
  { state: "tournament-age-proof-loading", route: AGE, ready: "Soccernity", mocks: [get("/users/me/tournament-players", hold)], after: "Loading…" },
  { state: "tournament-age-proof-error", route: AGE, ready: /load|Try again/, mocks: [get("/users/me/tournament-players", fail())] },
  { state: "tournament-age-proof-upload", route: AGE, ready: "Choose a file", mocks: [agePlayer()] },
  { state: "tournament-age-proof-drag-over", route: AGE, ready: "Choose a file", mocks: [agePlayer()], act: async (pg) => { await pg.locator(".tp-drop").dispatchEvent("dragover", { dataTransfer: await pg.evaluateHandle(() => new DataTransfer()) }); } },
  { state: "tournament-age-proof-file-chosen", route: AGE, ready: "Choose a file", mocks: [agePlayer()], act: choose(png), after: "school-id.png" },
  { state: "tournament-age-proof-bad-type", route: AGE, ready: "Choose a file", mocks: [agePlayer()], act: choose({ name: "school-id.pdf", mimeType: "application/pdf", buffer: Buffer.from("sample") }), after: /type can.t be used/ },
  { state: "tournament-age-proof-too-large", route: AGE, ready: "Choose a file", mocks: [agePlayer()], act: choose({ name: "school-id.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(6 * 1024 * 1024, 1) }), after: /too large/ },
  { state: "tournament-age-proof-uploading", route: AGE, ready: "Choose a file", mocks: [agePlayer(), post(UP, hold)], act: steps(choose(png), click("Upload")), after: /Uploading…/ },
  { state: "tournament-age-proof-upload-error", route: AGE, ready: "Choose a file", mocks: [agePlayer(), post(UP, fail(500, "We couldn’t upload your document. Please try again."))], act: steps(choose(png), click("Upload")), after: /couldn.t upload your document/ },
  { state: "tournament-age-proof-submitted", route: AGE, ready: /We.ve got your document/, mocks: [agePlayer({ ageProofStatus: "submitted" })] },
  { state: "tournament-age-proof-approved", route: AGE, ready: "Your age proof is approved", mocks: [agePlayer({ ageProofStatus: "approved", clearance: "awaiting_guardian" })] },
  { state: "tournament-age-proof-rejected", route: AGE, ready: /couldn.t accept your document/, mocks: [agePlayer({ ageProofStatus: "rejected", ageProofRejectReason: "unreadable", ageProofRejectSentence: "The photo was too blurry to read. Please take a clearer one." })] },
];

const CONSENT = "/grassroots/my-tournaments/pl-2/consent";
const adult = (over: Record<string, unknown> = {}) =>
  mineMock([me("pl-2", { clearance: "awaiting_player_consent", consentNeeded: true, consentFrom: "self", consentStatements: STATEMENTS, ...over })]);
const contact = (relationshipLabel: string) => async (pg: Page) => {
  await pg.getByLabel("Emergency contact name").fill("Grace Okafor");
  await pg.getByLabel(relationshipLabel).fill("Sister");
  await pg.getByLabel("Phone number").fill("+234 800 000 0000");
};
const approve = click("Approve");
const AC = "/users/me/tournament-players/pl-2/consent";
const WD = "/users/me/tournament-players/pl-2/withdraw-consent";
const agreed = { clearance: "cleared", consentNeeded: false };
const consent: StateDef[] = [
  { state: "tournament-adult-consent-signed-out", route: CONSENT, ready: "Sign in to say yes", mocks: [SIGNED_OUT] },
  { state: "tournament-adult-consent-loading", route: CONSENT, ready: "Soccernity", mocks: [get("/users/me/tournament-players", hold)], after: "Loading…" },
  { state: "tournament-adult-consent-error", route: CONSENT, ready: /load this page/, mocks: [get("/users/me/tournament-players", fail())] },
  { state: "tournament-adult-consent-ask", route: CONSENT, ready: "Emergency contact name", mocks: [adult()] },
  { state: "tournament-adult-consent-validation", route: CONSENT, ready: "Emergency contact name", mocks: [adult()], act: approve, after: "Enter a name." },
  { state: "tournament-adult-consent-saving", route: CONSENT, ready: "Emergency contact name", mocks: [adult(), post(AC, hold)], act: steps(contact("Relationship to you"), approve), after: "Saving…" },
  { state: "tournament-adult-consent-save-error", route: CONSENT, ready: "Emergency contact name", mocks: [adult(), post(AC, fail(500, "Couldn’t save your answer. Please try again."))], act: steps(contact("Relationship to you"), approve), after: /save your answer/ },
  { state: "tournament-adult-consent-agreed", route: CONSENT, ready: "Withdraw my consent", mocks: [adult(agreed)] },
  { state: "tournament-adult-consent-withdraw-confirm", route: CONSENT, ready: "Withdraw my consent", mocks: [adult(agreed)], act: click("Withdraw my consent"), after: "Yes, withdraw my consent" },
  { state: "tournament-adult-consent-withdrawing", route: CONSENT, ready: "Withdraw my consent", mocks: [adult(agreed), post(WD, hold)], act: steps(click("Withdraw my consent"), click("Yes, withdraw my consent")), after: "Withdrawing…" },
  { state: "tournament-adult-consent-withdrawn", route: CONSENT, ready: /withdrawn your consent/, mocks: [adult({ clearance: "consent_withdrawn", consentNeeded: false })] },
];

// ---------- the guardian's links ----------
const TOKEN = "44444444-4444-4444-8444-444444444444.sample";
const GC = `/guardian-consent/tournament?token=${TOKEN}`;
const GW = `/guardian-consent/tournament/withdraw?token=${TOKEN}`;
const VIEW = { tournamentName: "Riverside Community Cup", teamName: "Surulere United", playerName: "@junior_dee", statements: ["Their username is shown in the team’s squad and on team sheets.", "Soccernity staff check their age proof.", "An organiser may call the emergency contact you give."] };
const gcGet = get("/public/tournament-consent", ok(VIEW));
const AP = "/public/tournament-consent/approve";
const guardianConsent: StateDef[] = [
  { state: "tournament-guardian-consent-loading", route: GC, ready: "Loading the request…", mocks: [SIGNED_OUT, get("/public/tournament-consent", hold)] },
  { state: "tournament-guardian-consent-ask", route: GC, ready: "Approve", mocks: [SIGNED_OUT, gcGet] },
  { state: "tournament-guardian-consent-validation", route: GC, ready: "Approve", mocks: [SIGNED_OUT, gcGet], act: approve, after: "Enter a name." },
  { state: "tournament-guardian-consent-busy", route: GC, ready: "Approve", mocks: [SIGNED_OUT, gcGet, post(AP, hold)], act: steps(contact("Relationship to your child"), approve), after: "Saving…" },
  { state: "tournament-guardian-consent-action-error", route: GC, ready: "Approve", mocks: [SIGNED_OUT, gcGet, post(AP, fail(500, "Couldn’t save your answer. Please try again."))], act: steps(contact("Relationship to your child"), approve), after: /save your answer/ },
  { state: "tournament-guardian-consent-approved", route: GC, ready: "Approve", mocks: [SIGNED_OUT, gcGet, post(AP, { status: 204 })], act: steps(contact("Relationship to your child"), approve), after: /You approved this/ },
  { state: "tournament-guardian-consent-declined", route: GC, ready: "Approve", mocks: [SIGNED_OUT, gcGet, post("/public/tournament-consent/decline", { status: 204 })], act: click("Decline"), after: "You did not approve this" },
  { state: "tournament-guardian-consent-dead", route: GC, ready: /link can.t be used/, mocks: [SIGNED_OUT, get("/public/tournament-consent", fail(404, "Not found"))] },
  { state: "tournament-guardian-consent-dead-link-sent", route: GC, ready: /link can.t be used/, mocks: [SIGNED_OUT, get("/public/tournament-consent", fail(404, "Not found")), post("/public/tournament-consent/withdraw-link", { status: 204 })], act: click("Send me a new withdraw link"), after: /new link is on its way/ },
  { state: "tournament-guardian-consent-load-error", route: GC, ready: /load the request/, mocks: [SIGNED_OUT, get("/public/tournament-consent", fail())] },
];
const WV = { tournamentName: "Riverside Community Cup", teamName: "Surulere United", playerName: "@junior_dee" };
const gwGet = get("/public/tournament-consent/withdraw", ok(WV));
const WP = "/public/tournament-consent/withdraw";
const guardianWithdraw: StateDef[] = [
  { state: "tournament-guardian-withdraw-loading", route: GW, ready: "Soccernity", mocks: [SIGNED_OUT, get(WP, hold)], after: /Loading/ },
  { state: "tournament-guardian-withdraw-ready", route: GW, ready: "Withdraw your approval?", mocks: [SIGNED_OUT, gwGet] },
  { state: "tournament-guardian-withdraw-busy", route: GW, ready: "Withdraw your approval?", mocks: [SIGNED_OUT, gwGet, post(WP, hold)], act: click("Withdraw approval"), after: "Withdrawing…" },
  { state: "tournament-guardian-withdraw-action-error", route: GW, ready: "Withdraw your approval?", mocks: [SIGNED_OUT, gwGet, post(WP, fail(500, "Couldn’t save your answer. Please try again."))], act: click("Withdraw approval"), after: /save your answer/ },
  { state: "tournament-guardian-withdraw-done", route: GW, ready: "Withdraw your approval?", mocks: [SIGNED_OUT, gwGet, post(WP, { status: 204 })], act: click("Withdraw approval"), after: /has been withdrawn/ },
  { state: "tournament-guardian-withdraw-already", route: GW, ready: "Withdraw your approval?", mocks: [SIGNED_OUT, gwGet, post(WP, fail(404, "Not found"))], act: click("Withdraw approval"), after: "Consent was already withdrawn." },
  { state: "tournament-guardian-withdraw-dead", route: GW, ready: /link can.t be used/, mocks: [SIGNED_OUT, get(WP, fail(404, "Not found"))] },
  { state: "tournament-guardian-withdraw-load-error", route: GW, ready: /load the request/, mocks: [SIGNED_OUT, get(WP, fail())] },
];

const defs: StateDef[] = [
  ...list,
  ...one,
  ...area,
  ...matchPages,
  ...tablesBracket,
  ...matchPage,
  ...enter,
  ...panel,
  ...add,
  ...manager,
  ...myt,
  ...age,
  ...consent,
  ...guardianConsent,
  ...guardianWithdraw,
];

// A click can leave the page scrolled, which draws the fixed header and skip link over the middle of a full-page
// picture, so go back to the top once the state is on screen.
const settle = (d: StateDef): StateDef => {
  const act = d.act;
  if (!act || d.viewportOnly) return d;
  return {
    ...d,
    act: async (pg) => {
      await act(pg);
      if (d.after) await pg.getByText(d.after).first().waitFor({ state: "visible", timeout: 15000 });
      else await pg.waitForTimeout(200);
      await pg.evaluate("window.scrollTo(0, 0)");
    },
  };
};

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

(ENABLED ? describe : describe.skip)("FA-1 tournaments", () => {
  it("takes the states", () => runAll(defs.map(settle)), 7200000);
});
