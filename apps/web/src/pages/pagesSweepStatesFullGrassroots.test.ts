// @vitest-environment node
import { afterAll, describe, it } from "vitest";
import {
  ADE_ID,
  ENABLED,
  KEMI_ID,
  ME,
  ME_ID,
  SIGNED_OUT,
  closeBrowser,
  del,
  fail,
  get,
  hold,
  ok,
  page,
  patch,
  post,
  runAll,
  type Mock,
  type Page,
  type Resp,
  type StateDef,
} from "./pagesSweepStatesFullHarness";

// FA-1: grassroots team states with no picture before (browse, register, team page, roster, guardian team page,
// scheduling and fixture pages). All names are made up. Run (from apps/web, dev server on 5199):
// SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullGrassroots.test.ts

const team = (n: number, name: string, over: Record<string, unknown> = {}) => ({
  id: `team-${n}`,
  name,
  city: "Lagos",
  leagueType: "informal",
  createdById: KEMI_ID,
  verified: false,
  ...over,
});
const T1 = team(1, "Surulere United");
const T2 = team(2, "Yaba College FC", { leagueType: "school", createdById: ADE_ID, verified: true });
const T3 = team(3, "Harbour Town Academy", { leagueType: "academy" });
const T_MINE = team(1, "Surulere United", { createdById: ME_ID });

const fx = (n: number, over: Record<string, unknown> = {}) => ({
  id: `fx-${n}`,
  teamAId: "team-1",
  teamBId: "team-2",
  opponentName: null,
  scheduledAt: "2027-01-16T14:00:00.000Z",
  venue: "Teslim Balogun Stadium",
  status: "scheduled",
  teamA: { id: "team-1", name: "Surulere United", city: "Lagos", verified: false },
  teamB: { id: "team-2", name: "Yaba College FC", city: "Lagos", verified: true },
  result: null,
  teamBAcceptedAt: "2026-12-20T10:00:00.000Z",
  ...over,
});
const result = (a: number, b: number) => ({ id: "res-1", scoreA: a, scoreB: b, enteredById: ME_ID, enteredAt: "2026-12-10T16:00:00.000Z" });
const FIXTURES = [
  fx(1),
  fx(2, { status: "live", teamB: null, teamBId: null, opponentName: "Riverside FC", teamBAcceptedAt: null }),
  fx(3, { teamBAcceptedAt: null, scheduledAt: "2027-01-30T10:00:00.000Z" }),
  fx(4, { teamB: null, teamBId: null, opponentName: null, teamBAcceptedAt: null, scheduledAt: "2027-02-06T10:00:00.000Z" }),
  fx(5, { status: "cancelled", scheduledAt: "2027-02-13T10:00:00.000Z" }),
  fx(6, { status: "full_time", scheduledAt: "2026-12-06T14:00:00.000Z", result: result(3, 1) }),
  fx(7, { status: "full_time", scheduledAt: "2026-11-29T14:00:00.000Z", result: result(0, 2) }),
  fx(8, { status: "full_time", scheduledAt: "2026-11-22T14:00:00.000Z", result: result(1, 1) }),
];

const ORGANISER = get(`/users/${ME_ID}`, ok({ ...ME, isTeamOrganiser: true }));
const UNDER_AGE = get(`/users/${ME_ID}`, ok({ ...ME, isMinor: true, dateOfBirth: "2010-04-02" }));
const CONSENT_403: Resp = { status: 403, json: { code: "guardian_consent_pending", message: "Guardian consent is pending." } };
const SENSITIVE_422 = (field: string): Resp => ({
  status: 422,
  json: { code: "sensitive_content_review_required", message: "Please review.", flaggedFields: [{ field, categories: ["health"] }] },
});

const click = (name: string | RegExp, exact = true) => async (pg: Page) => {
  await pg.getByRole("button", typeof name === "string" ? { name, exact } : { name }).first().click();
};
const steps = (...fns: ((pg: Page) => Promise<void>)[]) => async (pg: Page) => {
  for (const f of fns) await f(pg);
};

// ---------- browse ----------
const MY_TEAMS = {
  running: [{ id: "team-1", name: "Surulere United", city: "Lagos", leagueType: "informal" }],
  playing: [{ membershipId: "m-2", status: "active", position: "Defender", team: { id: "team-3", name: "Harbour Town Academy", city: "Lagos", leagueType: "academy" } }],
  invitations: [{ membershipId: "m-1", status: "invited", position: null, team: { id: "team-2", name: "Yaba College FC", city: "Lagos", leagueType: "school" } }],
  requests: [
    { membershipId: "m-3", status: "requested", position: null, team: { id: "team-4", name: "Ikeja Rovers", city: "Lagos", leagueType: "informal" } },
    { membershipId: "m-4", status: "awaiting_guardian", position: null, team: { id: "team-5", name: "Festac Juniors", city: "Lagos", leagueType: "school" } },
  ],
};
const EMPTY_TEAMS = { running: [], playing: [], invitations: [], requests: [] };
const entry = (n: number, status: string, over: Record<string, unknown> = {}) => ({
  id: `entry-${n}`,
  status,
  decisionNote: null,
  createdAt: "2026-12-01T09:00:00.000Z",
  teamId: "team-1",
  teamName: "Surulere United",
  city: "Lagos",
  areaId: "area-1",
  areaName: "Surulere",
  areaLabel: "Local government area",
  tournamentId: `tn-${n}`,
  tournamentName: ["Riverside Community Cup", "Lagos Schools Shield", "Mainland Fives", "Harmattan Trophy"][n - 1],
  tournamentStatus: "open",
  ...over,
});
const ENTRIES = [entry(1, "submitted"), entry(2, "rejected", { decisionNote: "The entry window for this area has closed." }), entry(3, "withdrawn")];
const teams = (items: unknown[] = [T1, T2, T3], next: string | null = null) => get("/teams", ok(page(items, next)));
const myTeams = (v: unknown = EMPTY_TEAMS) => get("/users/me/teams", ok(v));
const myEntries = (items: unknown[] = []) => get("/users/me/tournament-entries", ok({ items }));
const BROWSE = "/grassroots";

// A few states change what a later read returns. The flag is set by the write and cleared before each page load.
let answered = false;
const reset = async () => {
  answered = false;
};
const writes = (reply: Resp) => () => {
  answered = true;
  return reply;
};
const myTeamsAfter = (after: unknown) => get("/users/me/teams", () => ok(answered ? after : MY_TEAMS));
const JOINED_TEAMS = {
  ...MY_TEAMS,
  invitations: [],
  playing: [...MY_TEAMS.playing, { membershipId: "m-1", status: "active", position: null, team: MY_TEAMS.invitations[0].team }],
};

const browse: StateDef[] = [
  { state: "grassroots-signed-out", route: BROWSE, ready: "Log in to browse grassroots teams.", mocks: [SIGNED_OUT] },
  { state: "grassroots-loading", route: BROWSE, ready: "Teams", mocks: [get("/teams", hold), myTeams(), myEntries()], after: "Loading teams…" },
  { state: "grassroots-error", route: BROWSE, ready: /load teams/, mocks: [get("/teams", fail()), myTeams(), myEntries()] },
  { state: "grassroots-empty", route: BROWSE, ready: "No teams registered yet", mocks: [teams([]), myTeams(), myEntries()] },
  { state: "grassroots-empty-city", route: BROWSE, ready: "Surulere United", mocks: [get("/teams", (r) => ok(page(r.url.searchParams.get("city") ? [] : [T1]))), myTeams(), myEntries()], act: async (pg) => { await pg.getByPlaceholder("Search teams by city").fill("Enugu"); await pg.keyboard.press("Enter"); }, after: /No teams in Enugu yet/ },
  { state: "grassroots-list", route: BROWSE, ready: "Harbour Town Academy", mocks: [teams([T1, T2, T3], "c2"), myTeams(), myEntries()] },
  { state: "grassroots-load-more-busy", route: BROWSE, ready: "Load more", mocks: [get("/teams", (r) => (r.url.searchParams.get("cursor") ? hold : ok(page([T1, T2], "c2")))), myTeams(), myEntries()], act: click("Load more"), after: "Loading…" },
  { state: "grassroots-load-more-error", route: BROWSE, ready: "Load more", mocks: [get("/teams", (r) => (r.url.searchParams.get("cursor") ? fail() : ok(page([T1, T2], "c2")))), myTeams(), myEntries()], act: click("Load more"), after: /load more|Server error/i },
  { state: "grassroots-my-teams", route: BROWSE, ready: "My teams and invitations", mocks: [teams(), myTeams(MY_TEAMS), myEntries()] },
  { state: "grassroots-my-teams-busy", route: BROWSE, ready: "Invited you to play", mocks: [teams(), myTeams(MY_TEAMS), myEntries(), post(/\/invitations\/m-1\/accept$/, hold)], act: click("Accept invitation from Yaba College FC") },
  { state: "grassroots-my-teams-joined", route: BROWSE, ready: "Invited you to play", init: reset, mocks: [teams(), myTeamsAfter(JOINED_TEAMS), myEntries(), post(/\/invitations\/m-1\/accept$/, writes(ok({})))], act: click("Accept invitation from Yaba College FC"), after: "You have joined the team." },
  { state: "grassroots-my-teams-declined", route: BROWSE, ready: "Invited you to play", init: reset, mocks: [teams(), myTeamsAfter({ ...MY_TEAMS, invitations: [] }), myEntries(), post(/\/invitations\/m-1\/decline$/, writes(ok({})))], act: click("Decline invitation from Yaba College FC"), after: "Invitation declined." },
  { state: "grassroots-my-teams-error", route: BROWSE, ready: "Invited you to play", mocks: [teams(), myTeams(MY_TEAMS), myEntries(), post(/\/invitations\/m-1\/accept$/, fail(409, "That invitation is no longer open."))], act: click("Accept invitation from Yaba College FC"), after: "That invitation is no longer open." },
  { state: "grassroots-my-entries", route: BROWSE, ready: "Mainland Fives", mocks: [teams([T1]), myTeams(), myEntries(ENTRIES)] },
  { state: "grassroots-my-entries-loading", route: BROWSE, ready: "My entries", mocks: [teams([T1]), myTeams(), get("/users/me/tournament-entries", hold)], after: "Loading your entries…" },
  { state: "grassroots-my-entries-error", route: BROWSE, ready: /load your entries/, mocks: [teams([T1]), myTeams(), get("/users/me/tournament-entries", fail())] },
  { state: "grassroots-my-entries-empty", route: BROWSE, ready: "You have not entered a team in a tournament yet.", mocks: [teams([T1]), myTeams(), myEntries()] },
  { state: "grassroots-my-entries-withdraw-confirm", route: BROWSE, ready: "Riverside Community Cup", mocks: [teams([T1]), myTeams(), myEntries([entry(1, "submitted")])], act: click("Withdraw Surulere United from Riverside Community Cup"), after: "Keep entry" },
  { state: "grassroots-my-entries-withdrawing", route: BROWSE, ready: "Riverside Community Cup", mocks: [teams([T1]), myTeams(), myEntries([entry(1, "submitted")]), del(/\/tournament-entries\/entry-1$/, hold)], act: steps(click("Withdraw Surulere United from Riverside Community Cup"), click("Withdraw entry")), after: "Withdrawing…" },
  { state: "grassroots-my-entries-withdrawn", route: BROWSE, ready: "Riverside Community Cup", init: reset, mocks: [teams([T1]), myTeams(), get("/users/me/tournament-entries", () => ok({ items: [entry(1, answered ? "withdrawn" : "submitted")] })), del(/\/tournament-entries\/entry-1$/, writes({ status: 204 }))], act: steps(click("Withdraw Surulere United from Riverside Community Cup"), click("Withdraw entry")), after: /is withdrawn from/ },
  { state: "grassroots-my-entries-withdraw-error", route: BROWSE, ready: "Riverside Community Cup", mocks: [teams([T1]), myTeams(), myEntries([entry(1, "submitted")]), del(/\/tournament-entries\/entry-1$/, fail(409, "Entries for this tournament have closed."))], act: steps(click("Withdraw Surulere United from Riverside Community Cup"), click("Withdraw entry")), after: "Entries for this tournament have closed." },
];

// ---------- register ----------
const REG = "/grassroots/register";
const fillTeam = async (pg: Page) => {
  await pg.locator("#gr-team-name").fill("Surulere United");
  await pg.locator("#gr-team-city").fill("Lagos");
};
const submitTeam = steps(fillTeam, click("Register team"));
const made = { id: "team-9", name: "Surulere United", city: "Lagos", leagueType: "informal", createdById: ME_ID, verified: false };

const register: StateDef[] = [
  { state: "grassroots-register-signed-out", route: REG, ready: "Log in to register a team.", mocks: [SIGNED_OUT] },
  { state: "grassroots-register-checking", route: REG, ready: "Soccernity", mocks: [get(`/users/${ME_ID}`, hold)], after: "Loading…" },
  { state: "grassroots-register-under-age", route: REG, ready: "Teams can only be created by someone aged 18 or over", mocks: [UNDER_AGE] },
  { state: "grassroots-register-form", route: REG, ready: "Register team" },
  { state: "grassroots-register-filled", route: REG, ready: "Register team", act: steps(fillTeam, async (pg) => { await pg.getByText("Academy", { exact: true }).click(); }) },
  { state: "grassroots-register-busy", route: REG, ready: "Register team", mocks: [post("/teams", hold)], act: submitTeam, after: "Registering…" },
  { state: "grassroots-register-error", route: REG, ready: "Register team", mocks: [post("/teams", fail(409, "A team with that name is already registered in this city."))], act: submitTeam, after: "A team with that name is already registered in this city." },
  { state: "grassroots-register-consent-error", route: REG, ready: "Register team", mocks: [post("/teams", CONSENT_403)], act: submitTeam, after: /awaiting guardian consent/ },
  { state: "grassroots-register-sensitive", route: REG, ready: "Register team", mocks: [post("/teams", SENSITIVE_422("name"))], act: submitTeam, after: "Share anyway" },
  { state: "grassroots-register-sensitive-busy", route: REG, ready: "Register team", mocks: [post("/teams", (r) => (r.body?.confirmSensitive ? hold : SENSITIVE_422("name")))], act: steps(submitTeam, click("Share anyway")), after: "Publishing…" },
  { state: "grassroots-register-success", route: REG, ready: "Register team", mocks: [post("/teams", ok(made))], act: submitTeam, after: "Team registered" },
  { state: "grassroots-register-success-reclaimed", route: REG, ready: "Register team", mocks: [post("/teams", ok({ ...made, reclaimed: true }))], act: submitTeam, after: /You.re now this team.s organiser/ },
];

// ---------- team page ----------
const TEAM = "/grassroots/team-1";
const fixtures = (items: unknown[] = FIXTURES, next: string | null = null) => get("/teams/team-1/fixtures", ok(page(items, next)));
const waiting = (items: unknown[] = []) => get("/fixtures/waiting", ok({ items, nextCursor: null }));
const player = (id: string, name: string, position: string | null = null) => ({ userId: id, publicName: name, username: name, avatarUrl: null, position });
const PLAYERS = [player(ADE_ID, "ade_b", "Forward"), player(KEMI_ID, "kemi_gk", "Goalkeeper"), player("u-tolu", "tolu_wing", "Midfielder")];
const members = (items: unknown[] = PLAYERS, next: string | null = null) =>
  get("/teams/team-1/members", ok({ items, count: items.length, nextCursor: next }));
const membership = (status: string | null, needsGuardian = false, position: string | null = null) =>
  get("/teams/team-1/members/me", ok({ membership: status ? { id: "mem-1", status, position } : null, needsGuardian }));
const PENDING = [
  { userId: "u-1", membershipId: "p-1", publicName: "dayo_9", username: "dayo_9", avatarUrl: null, position: null, status: "requested" },
  { userId: "u-2", membershipId: "p-2", publicName: "femi_cb", username: "femi_cb", avatarUrl: null, position: null, status: "invited" },
  { userId: "u-3", membershipId: "p-3", publicName: "ify_wing", username: "ify_wing", avatarUrl: null, position: null, status: "awaiting_confirmation" },
];
const pending = (items: unknown[] = []) => get("/teams/team-1/members/pending", ok({ items }));
const visitor = (status: string | null = null, needsGuardian = false, extra: Mock[] = [], position: string | null = null): Mock[] => [
  ...extra,
  get("/teams/team-1", ok(T1)),
  fixtures(),
  members(),
  membership(status, needsGuardian, position),
  waiting(),
];
const organiser = (extra: Mock[] = []): Mock[] => [
  ...extra,
  ORGANISER,
  get("/teams/team-1", ok(T_MINE)),
  fixtures(),
  members(),
  membership(null),
  pending(PENDING),
  waiting(),
];
const WAITING = [
  { id: "fx-w1", scheduledAt: "2027-01-23T11:00:00.000Z", venue: "Campos Square", teamA: { id: "team-2", name: "Yaba College FC" }, teamB: { id: "team-1", name: "Surulere United" } },
];
const waitingOrg = (extra: Mock[] = []) => organiser([...extra, waiting(WAITING)]);
const openInvite = async (pg: Page, q: string) => {
  await pg.getByLabel("Username").fill(q);
  await pg.getByRole("button", { name: "Search", exact: true }).click();
};
const searchHits = get(/^\/search/, ok(page([{ id: "u-9", publicName: "bola_keeper" }, { id: "u-10", publicName: "bola_striker" }])));

const teamPage: StateDef[] = [
  { state: "grassroots-team-signed-out", route: TEAM, ready: "Log in to view this team.", mocks: [SIGNED_OUT] },
  { state: "grassroots-team-loading", route: TEAM, ready: "Soccernity", mocks: [get("/teams/team-1", hold)], after: "Loading team…" },
  { state: "grassroots-team-not-found", route: TEAM, ready: /Team not found/, mocks: [get("/teams/team-1", fail(404, "Not found"))] },
  { state: "grassroots-team-error", route: TEAM, ready: /load this team/, mocks: [get("/teams/team-1", fail())] },
  { state: "grassroots-team-page", route: TEAM, ready: "Upcoming fixtures", mocks: visitor() },
  { state: "grassroots-team-page-load-more-busy", route: TEAM, ready: "Load more fixtures", mocks: visitor(null, false, [get("/teams/team-1/fixtures", (r) => (r.url.searchParams.get("cursor") ? hold : ok(page(FIXTURES.slice(0, 2), "c2"))))]), act: click("Load more fixtures"), after: "Loading…" },
  { state: "grassroots-team-organiser", route: TEAM, ready: "Invite a player", mocks: organiser() },
  { state: "grassroots-team-fixtures-loading", route: TEAM, ready: "Surulere United", mocks: visitor(null, false, [get("/teams/team-1/fixtures", hold)]), after: "Loading fixtures…" },
  { state: "grassroots-team-fixtures-error", route: TEAM, ready: /load this team.s fixtures/, mocks: visitor(null, false, [get("/teams/team-1/fixtures", fail())]) },
  { state: "grassroots-team-empty", route: TEAM, ready: "No fixtures yet", mocks: visitor(null, false, [fixtures([])]) },
  { state: "grassroots-team-empty-organiser", route: TEAM, ready: "No fixtures yet", mocks: organiser([fixtures([])]) },
  { state: "grassroots-team-waiting", route: TEAM, ready: "Fixtures waiting for you", mocks: waitingOrg() },
  { state: "grassroots-team-waiting-decline-confirm", route: TEAM, ready: "Fixtures waiting for you", mocks: waitingOrg(), act: async (pg) => { await pg.locator("section[aria-labelledby=grassroots-waiting]").getByRole("button", { name: /^Decline/ }).click(); }, after: "Yes, decline it" },
  { state: "grassroots-team-waiting-accept-busy", route: TEAM, ready: "Fixtures waiting for you", mocks: waitingOrg([post("/fixtures/fx-w1/accept", hold)]), act: async (pg) => { await pg.locator("section[aria-labelledby=grassroots-waiting]").getByRole("button", { name: /^Accept/ }).click(); }, after: "Accepting…" },
  { state: "grassroots-team-waiting-declining", route: TEAM, ready: "Fixtures waiting for you", mocks: waitingOrg([post("/fixtures/fx-w1/decline", hold)]), act: async (pg) => { await pg.locator("section[aria-labelledby=grassroots-waiting]").getByRole("button", { name: /^Decline/ }).click(); await click("Yes, decline it")(pg); }, after: "Declining…" },
  { state: "grassroots-team-waiting-accept-error", route: TEAM, ready: "Fixtures waiting for you", mocks: waitingOrg([post("/fixtures/fx-w1/accept", { abort: true })]), act: async (pg) => { await pg.locator("section[aria-labelledby=grassroots-waiting]").getByRole("button", { name: /^Accept/ }).click(); }, after: /accept that fixture|Couldn.t reach/ },
  { state: "grassroots-roster-loading", route: TEAM, ready: "Upcoming fixtures", mocks: visitor(null, false, [get("/teams/team-1/members", hold)]) },
  { state: "grassroots-roster-error", route: TEAM, ready: /load this team.s players/, mocks: visitor(null, false, [get("/teams/team-1/members", fail())]) },
  { state: "grassroots-roster-empty", route: TEAM, ready: "No players on this team yet.", mocks: visitor(null, false, [members([])]) },
  { state: "grassroots-roster-join", route: TEAM, ready: "Join this team", mocks: visitor(null, true) },
  { state: "grassroots-roster-join-busy", route: TEAM, ready: "Join this team", mocks: visitor(null, false, [post("/teams/team-1/join-requests", hold)]), act: click("Join this team") },
  { state: "grassroots-roster-requested", route: TEAM, ready: "Your request is waiting for the organiser.", mocks: visitor("requested") },
  { state: "grassroots-roster-message", route: TEAM, ready: "Join this team", init: reset, mocks: visitor(null, false, [get("/teams/team-1/members/me", () => ok({ membership: answered ? { id: "mem-1", status: "requested", position: null } : null, needsGuardian: false })), post("/teams/team-1/join-requests", writes(ok({})))]), act: click("Join this team"), after: "Your request has been sent." },
  { state: "grassroots-roster-awaiting-guardian", route: TEAM, ready: "Send the email again", mocks: visitor("awaiting_guardian", true) },
  { state: "grassroots-roster-invited", route: TEAM, ready: "Accept invitation", mocks: visitor("invited") },
  { state: "grassroots-roster-active", route: TEAM, ready: "Leave team", mocks: visitor("active", false, [], "Defender") },
  { state: "grassroots-roster-action-error", route: TEAM, ready: "Join this team", mocks: visitor(null, false, [post("/teams/team-1/join-requests", fail(409, "You already have a request for this team."))]), act: click("Join this team"), after: "You already have a request for this team." },
  { state: "grassroots-roster-load-more-busy", route: TEAM, ready: "Load more players", mocks: visitor(null, false, [get("/teams/team-1/members", (r) => (r.url.searchParams.get("cursor") ? hold : ok({ items: PLAYERS, count: 9, nextCursor: "c2" })))]), act: click("Load more players") },
  { state: "grassroots-roster-load-more-error", route: TEAM, ready: "Load more players", mocks: visitor(null, false, [get("/teams/team-1/members", (r) => (r.url.searchParams.get("cursor") ? fail() : ok({ items: PLAYERS, count: 9, nextCursor: "c2" })))]), act: click("Load more players"), after: /load more players|Server error/i },
  { state: "grassroots-roster-remove-confirm", route: TEAM, ready: "Invite a player", mocks: organiser(), act: click("Remove ade_b"), after: "Yes, remove ade_b" },
  { state: "grassroots-roster-pending-busy", route: TEAM, ready: "Invite a player", mocks: organiser([post(/\/members\/.+/, hold), post(/\/join-requests\/.+/, hold), patch(/\/members\/.+/, hold)]), act: click("Approve dayo_9") },
  { state: "grassroots-invite-short", route: TEAM, ready: "Invite a player", mocks: organiser(), act: (pg) => openInvite(pg, "b"), after: "Type at least 2 letters of a username." },
  { state: "grassroots-invite-searching", route: TEAM, ready: "Invite a player", mocks: organiser([get(/^\/search/, hold)]), act: (pg) => openInvite(pg, "bola") },
  { state: "grassroots-invite-error", route: TEAM, ready: "Invite a player", mocks: organiser([get(/^\/search/, fail())]), act: (pg) => openInvite(pg, "bola"), after: /search just now|Server error/ },
  { state: "grassroots-invite-no-results", route: TEAM, ready: "Invite a player", mocks: organiser([get(/^\/search/, ok(page([])))]), act: (pg) => openInvite(pg, "zzz"), after: "No one found with that username." },
  { state: "grassroots-invite-results", route: TEAM, ready: "Invite a player", mocks: organiser([searchHits]), act: (pg) => openInvite(pg, "bola"), after: "bola_keeper" },
  { state: "grassroots-invite-sent", route: TEAM, ready: "Invite a player", mocks: organiser([searchHits, post("/teams/team-1/invitations", ok({}))]), act: steps((pg) => openInvite(pg, "bola"), click("Invite bola_keeper")), after: /Invitation sent to/ },
];

// ---------- guardian team page ----------
const GT = "/guardian-consent/team?token=sample-link";
const VIEW = { childName: "@junior_dee", teamName: "Surulere United", teamCity: "Lagos", organiserName: "@kemi_gk" };
const gtGet = get("/public/grassroots/membership-approval", ok(VIEW));
const guardian: StateDef[] = [
  { state: "grassroots-guardian-team-loading", route: GT, ready: "Loading the request…", mocks: [SIGNED_OUT, get("/public/grassroots/membership-approval", hold)] },
  { state: "grassroots-guardian-team-ask", route: GT, ready: "Approve", mocks: [SIGNED_OUT, gtGet] },
  { state: "grassroots-guardian-team-busy", route: GT, ready: "Approve", mocks: [SIGNED_OUT, gtGet, post("/public/grassroots/membership-approval", hold)], act: click("Approve") },
  { state: "grassroots-guardian-team-action-error", route: GT, ready: "Approve", mocks: [SIGNED_OUT, gtGet, post("/public/grassroots/membership-approval", fail(500, "Couldn't save your answer. Please try again."))], act: click("Approve"), after: /save your answer/ },
  { state: "grassroots-guardian-team-approved", route: GT, ready: "Approve", mocks: [SIGNED_OUT, gtGet, post("/public/grassroots/membership-approval", ok({ status: "approved" }))], act: click("Approve"), after: /Thank you/ },
  { state: "grassroots-guardian-team-declined", route: GT, ready: "Approve", mocks: [SIGNED_OUT, gtGet, post("/public/grassroots/membership-approval", ok({ status: "declined" }))], act: click(/expect this/), after: "The request has been cancelled" },
  { state: "grassroots-guardian-team-dead", route: GT, ready: "This link no longer works", mocks: [SIGNED_OUT, get("/public/grassroots/membership-approval", fail(404, "Not found"))] },
  { state: "grassroots-guardian-team-error", route: GT, ready: /load the request/, mocks: [SIGNED_OUT, get("/public/grassroots/membership-approval", fail())] },
];

// ---------- schedule a fixture ----------
const SCHED = "/grassroots/team-1/fixtures/new";
const mine = (extra: Mock[] = []): Mock[] => [...extra, ORGANISER, get("/teams/team-1", ok(T_MINE))];
const radio = (name: string) => async (pg: Page) => { await pg.getByText(name, { exact: true }).first().click(); };
const fillDate = async (pg: Page) => {
  await pg.locator("#gr-fx-date").fill("2027-01-16");
  await pg.locator("#gr-fx-time").fill("14:00");
  await pg.locator("#gr-fx-venue").fill("Teslim Balogun Stadium");
};
const later = steps(radio("Decide later"), fillDate, click("Schedule fixture"));
const searchCity = async (pg: Page) => { await pg.getByPlaceholder("Search registered teams by city").fill("Lagos"); };
const cityTeams = get("/teams", ok(page([T_MINE, T2, T3])));
const schedule: StateDef[] = [
  { state: "grassroots-schedule-signed-out", route: SCHED, ready: "Log in to schedule a fixture.", mocks: [SIGNED_OUT] },
  { state: "grassroots-schedule-loading", route: SCHED, ready: "Soccernity", mocks: [get("/teams/team-1", hold)], after: "Loading…" },
  { state: "grassroots-schedule-not-found", route: SCHED, ready: /not found/i, mocks: [get("/teams/team-1", fail(404, "Not found"))] },
  { state: "grassroots-schedule-error", route: SCHED, ready: /load that team/, mocks: [get("/teams/team-1", fail())] },
  { state: "grassroots-schedule-not-organiser", route: SCHED, ready: /only schedule fixtures/, mocks: [get("/teams/team-1", ok(T1))] },
  { state: "grassroots-schedule-form", route: SCHED, ready: "Schedule fixture", mocks: mine() },
  { state: "grassroots-schedule-searching", route: SCHED, ready: "Schedule fixture", mocks: mine([get("/teams", hold)]), act: searchCity, after: "Searching…" },
  { state: "grassroots-schedule-no-teams", route: SCHED, ready: "Schedule fixture", mocks: mine([get("/teams", ok(page([])))]), act: searchCity, after: "No registered teams found in that city." },
  { state: "grassroots-schedule-results", route: SCHED, ready: "Schedule fixture", mocks: mine([cityTeams]), act: searchCity, after: "Yaba College FC" },
  { state: "grassroots-schedule-selected", route: SCHED, ready: "Schedule fixture", mocks: mine([cityTeams]), act: steps(searchCity, async (pg) => { await pg.getByRole("button", { name: /Yaba College FC/ }).click(); }, fillDate), after: "Change" },
  { state: "grassroots-schedule-other-team", route: SCHED, ready: "Schedule fixture", mocks: mine(), act: steps(radio("Other team"), async (pg) => { await pg.getByPlaceholder("e.g. Riverside FC").fill("Riverside FC"); }) },
  { state: "grassroots-schedule-decide-later", route: SCHED, ready: "Schedule fixture", mocks: mine(), act: radio("Decide later") },
  { state: "grassroots-schedule-busy", route: SCHED, ready: "Schedule fixture", mocks: mine([post("/fixtures", hold)]), act: later, after: "Scheduling…" },
  { state: "grassroots-schedule-error-message", route: SCHED, ready: "Schedule fixture", mocks: mine([post("/fixtures", fail(400, "That date and time don't look right."))]), act: later, after: /date and time/ },
  { state: "grassroots-schedule-consent-error", route: SCHED, ready: "Schedule fixture", mocks: mine([post("/fixtures", CONSENT_403)]), act: later, after: /guardian consent/ },
  { state: "grassroots-schedule-sensitive", route: SCHED, ready: "Schedule fixture", mocks: mine([post("/fixtures", SENSITIVE_422("venue"))]), act: later, after: "Share anyway" },
  { state: "grassroots-schedule-success", route: SCHED, ready: "Schedule fixture", mocks: mine([post("/fixtures", ok(fx(9, { teamB: null, teamBId: null, teamBAcceptedAt: null })))]), act: later, after: "Fixture scheduled" },
];

// ---------- one fixture ----------
const FX = "/grassroots/fixtures/fx-1";
const one = (over: Record<string, unknown> = {}, extra: Mock[] = [], asOrganiser = true, teamA = T_MINE): Mock[] => [
  ...extra,
  ...(asOrganiser ? [ORGANISER] : []),
  get("/fixtures/fx-1", ok(fx(1, over))),
  get("/teams/team-1", ok(teamA)),
];
const WAIT_B = { teamBAcceptedAt: null };
const plus = async (pg: Page) => { await pg.getByRole("button", { name: /Increase|Add a goal|\+/ }).first().click(); };
const fixturePage: StateDef[] = [
  { state: "grassroots-fixture-signed-out", route: FX, ready: "Log in to manage this fixture.", mocks: [SIGNED_OUT] },
  { state: "grassroots-fixture-loading", route: FX, ready: "Soccernity", mocks: [get("/fixtures/fx-1", hold)], after: "Loading fixture…" },
  { state: "grassroots-fixture-not-found", route: FX, ready: /Fixture not found/, mocks: [get("/fixtures/fx-1", fail(404, "Not found"))] },
  { state: "grassroots-fixture-error", route: FX, ready: /load that fixture/, mocks: [get("/fixtures/fx-1", fail())] },
  { state: "grassroots-fixture-scheduled", route: FX, ready: "Start match", mocks: one() },
  { state: "grassroots-fixture-waiting-opponent", route: FX, ready: /waiting for the organiser/, mocks: one(WAIT_B) },
  { state: "grassroots-fixture-not-organiser", route: FX, ready: /Only a team organiser/, mocks: one({}, [], false, T1) },
  { state: "grassroots-fixture-starting", route: FX, ready: "Start match", mocks: one({}, [patch("/fixtures/fx-1/status", hold)]), act: click("Start match"), after: "Starting…" },
  { state: "grassroots-fixture-live", route: FX, ready: "Match in play", mocks: one({ status: "live" }) },
  { state: "grassroots-fixture-score-entry", route: FX, ready: "Match in play", mocks: one({ status: "live" }), act: click("Log the result"), after: "A fixture can only be scored once" },
  { state: "grassroots-fixture-saving", route: FX, ready: "Match in play", mocks: one({ status: "live" }, [post("/fixtures/fx-1/result", hold)]), act: steps(click("Log the result"), click("End match & save result")), after: "Saving…" },
  { state: "grassroots-fixture-action-error", route: FX, ready: "Start match", mocks: one({}, [patch("/fixtures/fx-1/status", fail(500, "Couldn't start the match."))]), act: click("Start match"), after: /start the match/ },
  { state: "grassroots-fixture-withdraw-confirm", route: FX, ready: "Withdraw this fixture", mocks: one(WAIT_B), act: click("Withdraw this fixture"), after: "Yes, withdraw it" },
  { state: "grassroots-fixture-withdrawing", route: FX, ready: "Withdraw this fixture", mocks: one(WAIT_B, [post("/fixtures/fx-1/withdraw", hold)]), act: steps(click("Withdraw this fixture"), click("Yes, withdraw it")), after: "Withdrawing…" },
  { state: "grassroots-fixture-cancel-confirm", route: FX, ready: "Cancel this fixture", mocks: one(), act: click("Cancel this fixture"), after: "Yes, cancel the fixture" },
  { state: "grassroots-fixture-cancelling", route: FX, ready: "Cancel this fixture", mocks: one({}, [post("/fixtures/fx-1/cancel", hold)]), act: steps(click("Cancel this fixture"), click("Yes, cancel the fixture")), after: "Cancelling…" },
  { state: "grassroots-fixture-cancelled", route: FX, ready: "Fixture cancelled", mocks: one({ status: "cancelled" }) },
  { state: "grassroots-fixture-full-time", route: FX, ready: "Full time", mocks: one({ status: "full_time", result: result(3, 1) }) },
  { state: "grassroots-fixture-ended-no-result", route: FX, ready: "Full time", mocks: one({ status: "full_time", result: null }) },
  { state: "grassroots-fixture-result-saved", route: FX, ready: "Match in play", mocks: one({ status: "live" }, [post("/fixtures/fx-1/result", ok(fx(1, { status: "full_time", result: result(1, 0) })))]), act: steps(click("Log the result"), plus, click("End match & save result")), after: "Result saved" },
  { state: "grassroots-fixture-consent-error", route: FX, ready: "Start match", mocks: one({}, [patch("/fixtures/fx-1/status", CONSENT_403)]), act: click("Start match"), after: /guardian consent/ },
];

const defs: StateDef[] = [...browse, ...register, ...teamPage, ...guardian, ...schedule, ...fixturePage];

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

(ENABLED ? describe : describe.skip)("FA-1 grassroots", () => {
  it("takes the states", () => runAll(defs.map(settle)), 3600000);
});
