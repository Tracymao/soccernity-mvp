// @vitest-environment node
/* global process */
import { describe, it, vi } from "vitest";
import { redirectShots } from "./adminSweepStatesFullRedirect";

// FA-2: admin Tournaments states that no sweep-3 shot draws. Built with the Admin group of
// pagesSweepStates.test.ts (its mocks, fixtures and runner, imported as they stand); see
// adminSweepStatesFullRedirect.ts for where the pictures go. All names are made up.
//
// Run (from apps/web, admin dev server up on 5198):
//   SWEEP_STATES=1 npx vitest run src/pages/adminSweepStatesFullTournaments.test.ts -t "FA-2"

const ENABLED = process.env.SWEEP_STATES === "1";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  const ours = (p: unknown) => typeof p === "string" && p.includes("web-states-sweep-3");
  const writeFileSync = ((p: unknown, ...rest: unknown[]) => {
    if (ours(p)) return;
    (fs.writeFileSync as (...a: unknown[]) => void)(p, ...rest);
  }) as typeof fs.writeFileSync;
  return { ...fs, default: { ...fs, writeFileSync }, writeFileSync };
});

/* eslint-disable @typescript-eslint/no-explicit-any */
if (!ENABLED) {
  describe.skip("FA-2 admin tournaments states", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
} else {
  redirectShots();
  const S = await import("./pagesSweepStates.test");
  const {
    A32, runAll, get, post, ok, fail, seq, rtGet, rtTournament, rtStage, 
    RT, RT_BASE, RM, rmGet, rmDetail, rmStaff, ENTERED, DISPUTED, DEPENDENT, 
    MATCH_READY, MATCHES_ROUTE, listMocks, listPage, goEnter, addScorer, submitResult,
    F4_ROUTE, f4Click, F4_FRESH, F4_GEN_ROUTE, F4_GEN_ALL_PATH, f4Preview, F4_PROG_ROUTE, f4ProgMocks, f4Progress,
    F4_ADD_ROUTE, f4AddMocks, f4FillMatch, f4Field, F4_ENTRIES_ROUTE, F4_ENTRY_ROUTE, 
    F4_SCHED_ROUTE, F4_STAND_ROUTE, f4StandMocks, F4_TIED, f4PickNorth,
    F4_PROOF, F4_REVIEW_ROUTE, f4RMocks, f4DocShown, f4AsideTyped, f3TourFill, f3TourAreas, f3TourPaste,
  } = S as any;

  const T = (def: any) => A32(def);
  const MATCH_ROUTE = `/tournaments/${RT}/matches/${RM}`;
  const fin = (state: string, how: string, mocks: any[], after: string | RegExp, act?: any) =>
    T({
      state, how, fixture: how, route: MATCHES_ROUTE, ready: "Finish tournament", viewportOnly: true,
      mocks: [...listMocks(ok(listPage([rmStaff()], null, 0))), ...mocks],
      act: seq(f4Click("Finish tournament"), act ?? (async () => {})), after,
    });
  const counts = (over: Record<string, number> = {}) => ({ scheduled: 0, postponed: 0, resultEntered: 0, disputed: 0, confirmed: 12, cancelled: 0, ...over });
  const check = (over: Record<string, unknown> = {}) => get(`${RT_BASE}/finish-check`, ok({ canFinish: true, status: "running", counts: counts(), blockers: [], openMatches: 0, needsAcknowledgement: false, ...over }));
  const openCheck = () => check({ counts: counts({ scheduled: 2, confirmed: 10 }), openMatches: 2, needsAcknowledgement: true });
  const tick = async (pg: any) => { await pg.getByRole("checkbox").check(); };
  const press = async (pg: any) => { await pg.getByRole("dialog").getByRole("button", { name: "Finish tournament", exact: true }).click(); };
  const finPost = (reply: any) => post(`${RT_BASE}/finish`, reply);

  const match = (state: string, how: string, detail: unknown, ready: string | RegExp, act: any, after: string | RegExp, extra: any[] = [], viewportOnly = true) =>
    T({ state, how, fixture: how, route: MATCH_ROUTE, ready: MATCH_READY, mocks: [...rmGet(detail), ...extra], act, after, viewportOnly });
  const hist = (action: string, at: string) => ({ action, at, notes: null });
  const dlg = (button: string) => async (pg: any) => { await pg.getByRole("button", { name: button, exact: true }).click(); await pg.getByRole("dialog").waitFor(); };

  const PEN = { type: "played", homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3, winner: "home" };
  const KO_MATCH = rmDetail({ stageId: "s-ko", stageName: "Knockout", areaId: null, areaName: null, groupLabel: null, round: 1, roundLabel: "Quarter-final", matchNumber: 3, mustHaveWinner: true });

  const genRefused = (state: string, code: string, message: string) =>
    T({ state, how: `Preview refused with code ${code}`, fixture: code, route: F4_GEN_ROUTE, ready: "Preview shows the draw without saving it.", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, { status: 409, json: { code, message } })], act: f4Preview, after: message });

  const proof = (state: string, how: string, reply: any, after: string | RegExp, act?: any) =>
    T({
      state, how, fixture: how, route: F4_REVIEW_ROUTE, ready: "Check the document against the account", viewportOnly: true,
      mocks: f4RMocks({}, { png: true }, post(`${F4_PROOF}/approve`, reply)),
      act: seq(f4DocShown, f4Click("Approve"), act ?? (async () => {})), after,
    });
  const confirmApprove = async (pg: any) => {
    const d = pg.getByRole("dialog");
    await d.getByRole("checkbox").check();
    await d.getByRole("button", { name: "Approve", exact: true }).click();
  };

  const manyNames = Array.from({ length: 205 }, (_, i) => `District ${i + 1}`).join("\n");

  const states: any[] = [
    // Finish tournament (the Matches page)
    fin("admin-finish-checking", "Finish tournament pressed, the check held", [get(`${RT_BASE}/finish-check`, { hold: true })], "Checking the matches…"),
    fin("admin-finish-check-failed", "the check cannot be reached", [get(`${RT_BASE}/finish-check`, { abort: true })], "The matches could not be checked."),
    fin("admin-finish-all-decided", "every match decided", [check()], "Every match is decided."),
    fin("admin-finish-open-matches", "two matches still open: the box to tick, button off", [openCheck()], "Some matches are still open"),
    fin("admin-finish-open-matches-ticked", "the box ticked: button on", [openCheck()], "Some matches are still open", tick),
    fin("admin-finish-one-disputed", "one disputed match blocks finishing", [check({ canFinish: false, counts: counts({ disputed: 1, confirmed: 11 }), blockers: [{ code: "tournament_disputed_matches", message: "A match is disputed." }] })], "See the disputed match"),
    fin("admin-finish-several-disputed", "three disputed matches block finishing", [check({ canFinish: false, counts: counts({ disputed: 3, confirmed: 9 }), blockers: [{ code: "tournament_disputed_matches", message: "Matches are disputed." }] })], "See the 3 disputed matches"),
    fin("admin-finish-busy", "Finish tournament pressed, the POST held", [check(), finPost({ hold: true })], "Finishing the tournament.", press),
    fin("admin-finish-refused", "the finish is refused: the reason and Try again", [check(), finPost({ abort: true })], "We couldn’t finish the tournament.", press),

    // One match: dialogs, history words, refusals
    match("admin-match-postpone-dialog", "Postpone pressed", rmDetail(), MATCH_READY, dlg("Postpone"), "The match keeps its place", [], true),
    match("admin-match-cancel-dialog", "Cancel match pressed", rmDetail(), MATCH_READY, dlg("Cancel match"), "Cancel this match?"),
    match("admin-match-reschedule-dialog", "Reschedule pressed on a postponed match", rmDetail({ status: "postponed", scheduledAt: null }), MATCH_READY, dlg("Reschedule"), "Reschedule this match"),
    match("admin-match-history-all-words", "a history with unpublish, team sheet and emergency contact lines", rmDetail({ history: [hist("tournament.match_created", "2026-12-01T10:00:00.000Z"), hist("tournament.match_published", "2026-12-05T10:00:00.000Z"), hist("tournament.match_unpublished", "2026-12-06T10:00:00.000Z"), hist("tournament.match_updated", "2026-12-06T11:00:00.000Z"), hist("tournament.match_team_sheet_set", "2026-12-07T10:00:00.000Z"), hist("tournament.match_contact_revealed", "2026-12-08T10:00:00.000Z"), hist("tournament.match_postponed", "2026-12-09T10:00:00.000Z"), hist("tournament.match_rescheduled", "2026-12-10T10:00:00.000Z"), hist("tournament.match_reopened", "2026-12-11T10:00:00.000Z"), hist("tournament.match_result_corrected", "2026-12-12T10:00:00.000Z"), hist("tournament.match_dispute_resolved", "2026-12-13T10:00:00.000Z")] }), "Emergency contact viewed", async () => {}, "Team sheet saved", [], false),
    match("admin-match-own-goal", "a result with an own goal and an unnamed scorer", ENTERED({ goals: [{ id: "g1", side: "home", minute: 12, ownGoal: true, player: { tournamentPlayerId: "p4", publicName: "Keeper_1" } }, { id: "g2", side: "home", minute: 40, ownGoal: false, player: null }] }), "(own goal)", async () => {}, "Not named", [], false),
    match("admin-match-penalties-result", "a knockout result decided on penalties", { ...KO_MATCH, status: "result_entered", result: PEN, resultEnteredAt: "2027-03-14T12:05:00.000Z" }, "on penalties", async () => {}, "on penalties", [], false),
    match("admin-match-reopen-next-match-no-number", "Reopen dialog, the later match has no number or winner name", { ...DEPENDENT(false), reopenImpact: { matchNumber: null, roundLabel: null, winnerName: null, hasResult: false } }, "Reopen", dlg("Reopen"), "The next match already has this winner"),
    match("admin-result-resolve-note-missing", "Correct the result of a dispute, saved with no decision typed", DISPUTED, "Correct the result", seq(f4Click("Correct the result"), submitResult("Save and resolve")), "Write what you decided first.", [], false),
    match("admin-result-scorer-no-team-sheet", "a scorer added when no team sheet has been sent", rmDetail({ teamSheets: { home: [], away: [] } }), MATCH_READY, seq(goEnter, addScorer), "No team sheet has been sent yet", [], false),

    // Matches: the add form
    T({ state: "admin-match-add-number-problem", how: "match number 100000, Add match pressed", fixture: "the limit is 99999", route: F4_ADD_ROUTE, ready: "Add a match", mocks: f4AddMocks(), act: seq(f4FillMatch, async (pg: any) => { await pg.getByLabel("Match number", { exact: true }).fill("100000"); await pg.getByRole("button", { name: "Add match", exact: true }).click(); }), after: "Match number must be 1 to 99999." }),

    // Schedule, standings, progression, generate
    T({ state: "admin-schedule-unknown-zone", how: "a tournament whose time zone this browser does not know", fixture: "timezone Europe/Nowhere", route: F4_SCHED_ROUTE, ready: "When and where", mocks: [rtGet({ ...F4_FRESH, timezone: "Europe/Nowhere" })], after: "this browser does not know the zone" }),
    T({ state: "admin-standings-two-tied-sets", how: "two sets of level teams", fixture: "unresolvedTies in Group A and Group B", route: F4_STAND_ROUTE, ready: "Standings", mocks: f4StandMocks(ok({ ...F4_TIED, unresolvedTies: [...F4_TIED.unresolvedTies, { groupLabel: "Group A", fromPosition: 3, entryIds: [] }] })), act: f4PickNorth, after: "2 sets of teams are level" }),
    T({ state: "admin-progression-preview-one-team", how: "one team goes through, one place filled", fixture: "one advance", route: F4_PROG_ROUTE, ready: "Apply progression", mocks: f4ProgMocks(ok({ ...f4Progress(true), advances: f4Progress(true).advances.slice(0, 1), slotsFilled: 1 })), act: f4Click("Preview"), after: "1 team goes through" }),
    genRefused("admin-generate-refused-qualifiers-too-many", "fixtures_qualifiers_too_many", "Two go through from each group, but a group has only two teams."),
    genRefused("admin-generate-refused-previous-not-applied", "stage_previous_not_applied", "Apply progression from the group stage first."),
    genRefused("admin-generate-refused-area-required", "stage_area_required", "Say which area to draw."),

    // Create and detail
    T({ state: "admin-tournament-create-area-word-missing", how: "the area word cleared, Create tournament pressed", fixture: "empty areaLabel", route: "/tournaments/new", ready: "Create tournament", act: seq(f3TourFill(), async (pg: any) => { await f4Field(pg, "Word for one area").fill(""); await pg.getByRole("button", { name: "Create tournament", exact: true }).click(); }), after: "Enter the word this tournament uses." }),
    T({ state: "admin-tournament-create-network-error", how: "Create tournament pressed, the API cannot be reached", fixture: "POST aborted", route: "/tournaments/new", ready: "Create tournament", mocks: [post("/admin/tournaments", { abort: true })], act: seq(f3TourFill(), f3TourAreas, f4Click("Use suggested stages"), f4Click("Create tournament")), after: "Couldn’t create the tournament." }),
    T({ state: "admin-tournament-paste-over-limit", how: "205 names pasted into the areas box", fixture: "205 made-up names, the limit is 200", route: "/tournaments/new", ready: "Create tournament", viewportOnly: true, act: seq(f3TourPaste, async (pg: any) => { await pg.getByRole("dialog").locator("textarea").fill(manyNames); }), after: "more can be added." }),
    T({ state: "admin-tournament-stages-at-limit", how: "a tournament with 20 stages", fixture: "20 stages", route: F4_ROUTE, ready: "Riverside Community Cup", mocks: [rtGet(rtTournament({ status: "draft", registrationOpen: false, stages: Array.from({ length: 20 }, (_, i) => rtStage({ id: `s-${i}`, name: `Stage ${i + 1}`, position: i })) }))], after: "A tournament can have at most 20 stages." }),
    T({ state: "admin-entries-network-error", how: "the entries list cannot be reached", fixture: "GET aborted", route: F4_ENTRIES_ROUTE, ready: "Couldn’t load entries.", mocks: [rtGet(rtTournament()), get(F4_ENTRY_ROUTE, { abort: true })] }),

    // Age proof approval: the confirm step added after the sweep
    proof("admin-age-proof-approve-confirm", "Approve pressed: the confirm step, box not ticked", { hold: true }, "Approve this age proof?"),
    proof("admin-age-proof-approve-confirm-ticked", "the box ticked: Approve on", { hold: true }, "Approve this age proof?", async (pg: any) => { await pg.getByRole("dialog").getByRole("checkbox").check(); }),
    proof("admin-age-proof-approve-busy", "confirmed, the POST held", { hold: true }, "Approving…", confirmApprove),
    proof("admin-age-proof-approve-error", "confirmed, the POST answers 500", fail(500, "We couldn’t save your decision. Please try again."), "We couldn’t save your decision.", confirmApprove),
    proof("admin-age-proof-approve-409", "confirmed, POST answers 409: the API’s words and the decision controls go off", { status: 409, json: { message: "This age proof has already been decided." } }, "The document is no longer available.", confirmApprove),
    T({ state: "admin-age-proof-set-aside-no-longer-waiting", how: "Set aside confirmed, the proof is gone", fixture: "404 age_proof_not_found", route: F4_REVIEW_ROUTE, ready: "Check the document against the account", viewportOnly: true, mocks: f4RMocks({}, { png: true }, post(`${F4_PROOF}/suspected-illegal`, { status: 404, json: { code: "age_proof_not_found", message: "Not found" } })), act: seq(f4AsideTyped, async (pg: any) => { await pg.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click(); }), after: "no longer waiting for review" }),
  ];

  describe("FA-2 admin tournaments states", () => {
    it("captures them", () => runAll(states), 1800000);
  });
}
