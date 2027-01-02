// @vitest-environment node
/* global process, Buffer */
import { describe, it, vi } from "vitest";
import { redirectShots } from "./adminSweepStatesFullRedirect";

// FA-2: admin content, competitions, contest and activity states that no sweep-3 shot draws. Built with the Admin group of
// pagesSweepStates.test.ts (its mocks, fixtures and runner, imported as they stand); see
// adminSweepStatesFullRedirect.ts for where the pictures go. All names are made up.
//
// Run (from apps/web, admin dev server up on 5198):
//   SWEEP_STATES=1 npx vitest run src/pages/adminSweepStatesFullContent.test.ts -t "FA-2"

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
  describe.skip("FA-2 admin content, competitions, contest and activity states", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
} else {
  redirectShots();
  const S = await import("./pagesSweepStates.test");
  const {
    A32, ADMIN_AS, runAll, get, post, m, ok, fail, seq, RT_BASE, MATCHES_ROUTE, listMocks, listPage, rtGet, rtTournament, f4Click,
    F4_ADD_ROUTE, f4AddMocks, F4_ROUTE, f2Btn, f2Open, f2DlgBtn, f2Uuid, f3Btn, cpDetail, cpGet, cpDialog, cpConfirm, cpWrite, CP, CP_PATH,
    CP_OPEN, CP_CUSTOM, CP_RESULTS, cpEntry, upload, mediaAsset, f3Photos, f3ArtMocks, f3CatName, f3CompFill, f3CompReady,
    F3_MEDIA_ID, F3_MEDIA_PATH, f3CycleGet, f3CycleDetail, f3EditRoute, f3EditReadyText, F3_CYC_PATH, f2CyGet, f2CyclePath,
    f2CRound, f2CEntry, f2Expo, f2Expo2, f2Current, f2MiGet, f2MiPost, f2Media, F1_ACT_PATH, F1_ACT_READY, F1_ACT_ITEMS,
    f1ActPage, f1ByParam, f1PickAction, f1Act, rmStaff, 
  } = S as any;

  const T = (def: any) => A32({ fixture: def.how, ...def });
  // A sparse 51 MB file for the "Exceeds the 50 MB limit." state, made where the run can write.
  const fs = await import("node:fs");
  const BIG = `${(await import("node:os")).tmpdir()}/sweep-too-large.mp4`;
  fs.writeFileSync(BIG, "");
  fs.truncateSync(BIG, 51 * 1024 * 1024);

  // Articles, categories and media
  const art = (state: string, how: string, mocks: any[], act: any, after: string | RegExp) =>
    T({ state, how, route: "/articles/new", ready: "0 of 5", mocks: [...f3ArtMocks, ...mocks], act, after });
  const uploaded = () => post("/admin/media/upload", ok(mediaAsset(1)));
  const oneImage = async (pg: any) => { await upload(pg, 1); await pg.getByText("Image 1 of 1").waitFor(); };
  const coverMore = get("/admin/media", (req: any) => (req.url.searchParams.get("cursor") ? { abort: true } : ok({ items: f3Photos(6), nextCursor: "next-1" })));

  // Competitions
  const cmp = (state: string, how: string, mocks: any[], ready: string | RegExp, act: any, after: string | RegExp, viewportOnly = false) =>
    T({ state, how, route: `/competitions/${CP}`, ready, mocks, act, after, viewportOnly });
  const predict = (over: Record<string, unknown> = {}) => cpDetail({ type: "prediction", mechanism: "accuracy", name: "Matchweek Predictor", votingClosesAt: null, ...over });
  const fixture = (n: number, over: Record<string, unknown> = {}) => ({ matchId: `m-${n}`, homeTeamName: ["Lagos Lions", "Mushin Stars"][n % 2], awayTeamName: ["Ikeja City", "Surulere FC"][n % 2], leagueName: "Grassroots League", kickoffTime: "2027-01-10T15:00:00.000Z", status: "scheduled", voidedAt: null, ...over });
  const sMatch = (n: number) => ({ id: `s-${n}`, competition: "League", league: { id: "l1", name: "Grassroots League" }, kickoffTime: "2027-01-10T15:00:00.000Z", status: "scheduled", homeTeam: { name: `Home Side ${n}` }, awayTeam: { name: `Away Side ${n}` } });
  const leagues = get("/sports/leagues", ok({ items: [{ id: "l1", name: "Grassroots League", country: "Nigeria" }] }));
  const find = async (pg: any) => { await pg.getByLabel("Match date").fill("2027-01-10"); await pg.getByRole("button", { name: "Find matches", exact: true }).click(); };
  const toast = (state: string, how: string, start: unknown, button: string, title: string, confirm: string, path: string, next: unknown, words: string, ready = "December Commentary Challenge") =>
    cmp(state, how, [cpGet(start), cpWrite(path, ok(next)), get(`${CP_PATH}/results`, CP_RESULTS)], ready, seq(cpDialog(button, title), cpConfirm(confirm)), words);
  const later = cpDetail({ status: "open", openedAt: "2026-12-14T08:00:00.000Z", opensAt: "2026-12-14T08:00:00.000Z", closesAt: "2027-02-01T17:00:00.000Z", votingClosesAt: "2027-02-10T17:00:00.000Z", entryCount: 23 });
  const extend = (state: string, how: string, closes: string | null, voting: string | null, words: string) =>
    cmp(state, how, [cpGet(later)], "Extend dates", async (pg: any) => { const f = pg.getByRole("form", { name: "Extend dates" }); if (closes) await f.getByLabel("Closes", { exact: true }).fill(closes); if (voting) await f.getByLabel("Voting closes").fill(voting); }, words);
  const placed = (n: number) => [1, 2, 3].map((i) => ({ ...cpEntry(i, ["ade_b", "kemi_gk", "tolu_wing"][i - 1], 10 - i), rank: i <= n ? i : null, placementPoints: i <= n ? [50, 30, 20][i - 1] : null }));
  const scored = (status: string, n: number) => [
    cpGet(cpDetail({ status, mechanism: "custom", customScoringText: "A panel scores each entry.", votingClosesAt: null, opensAt: "2026-12-04T08:00:00.000Z", closesAt: "2026-12-11T17:00:00.000Z", openedAt: "2026-12-04T08:00:00.000Z", closedAt: "2026-12-11T17:00:00.000Z", publishedAt: status === "published" ? "2026-12-20T10:00:00.000Z" : null, entryCount: 3 })),
    get(`${CP_PATH}/results`, ok({ competitionId: CP, status, mechanism: "custom", metric: null, items: placed(n), nextCursor: null })),
  ];
  const results = (state: string, how: string, status: string, n: number, words: string) => cmp(state, how, scored(status, n), "December Commentary Challenge", undefined, words);
  const score = (state: string, how: string, mocks: any[], act: any, words: string | RegExp) =>
    cmp(state, how, [cpGet(CP_CUSTOM), get(`${CP_PATH}/results`, CP_RESULTS), ...mocks], "tolu_wing", act, words);
  const typeScore = (v: string) => async (pg: any) => { await pg.getByLabel("Score for ade_b").fill(v); };

  // Contest
  const editBad = async (pg: any) => {
    await pg.getByLabel("Weekly placement points, 1st").fill("");
    await pg.getByLabel("Exposure tolerance (%)").fill("0");
    await pg.getByLabel("Views per viewer per day").fill("0");
    await pg.getByRole("button", { name: "Save changes", exact: true }).click();
  };
  const cycle = (state: string, how: string, over: Record<string, unknown>, act: any, after: string | RegExp) =>
    T({ state, how, route: f2CyclePath().replace("/admin", ""), ready: "Weekly winners", mocks: [f2CyGet(over)], act, after });

  // Activity
  const activity = (state: string, how: string, rows: unknown[], after: string | RegExp) =>
    T({ state, how, route: "/activity", ready: after, mocks: [get(F1_ACT_PATH, f1ActPage(rows))] });
  const at = (n: number) => `2026-12-18T1${n % 10}:00:00.000Z`;
  const row = (n: number, action: string, targetType: string, notes: string | null) => f1Act(n, at(n), "Dayo Founder", action, targetType, notes);
  const refused = ["tournament_match_player_not_found", "tournament_match_player_not_cleared", "tournament_match_not_found", "tournament_not_found", "tournament_matches_closed", "tournament_match_contact_not_held"];

  const { ACTION_KINDS } = await import("../../../admin/src/api/adminActionLog");

  const states: any[] = [
    art("admin-article-images-not-image", "a text file chosen as an image", [], async (pg: any) => { await pg.getByLabel("Choose an image file to upload").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }); }, "That file is not an image."),
    art("admin-article-images-upload-network-error", "upload, the API cannot be reached", [post("/admin/media/upload", { abort: true })], (pg: any) => upload(pg, 1), "The upload didn't work. Try again."),
    art("admin-article-images-alt-missing", "the alt text box left empty", [uploaded()], seq(oneImage, async (pg: any) => { await pg.getByLabel("Alt text (required)").focus(); await pg.getByLabel("Alt text (required)").blur(); }), "Add alt text."),
    art("admin-article-images-marker-problems", "one image placed twice and a marker with no image", [uploaded()], seq(oneImage, async (pg: any) => { await pg.getByLabel("Article body", { exact: true }).fill("First.\n[[image:1]]\n\nSecond.\n[[image:1]]\n\n[[image:3]]"); }), "has no image"),
    T({ state: "admin-article-create-cover-picker-load-more-error", how: "Load more pressed, the API cannot be reached", route: "/articles/new", ready: "Create New Post", mocks: [...f3ArtMocks, coverMore], act: seq(async (pg: any) => { await pg.getByRole("button", { name: "Choose cover image" }).click(); }, f2Btn("Load more")), after: "Couldn't load more images." }),
    T({ state: "admin-category-add-network-error", how: "Submit pressed, the API cannot be reached", route: "/categories/new", ready: "Add a new category", mocks: [post("/admin/categories", { abort: true })], act: seq(f3CatName, f3Btn("Submit")), after: "Couldn't create the category." }),
    T({ state: "admin-media-upload-too-large", how: "a file over 50 MB chosen", route: "/media/upload", ready: "Select up to 5 media files", act: async (pg: any) => { await pg.locator('input[type="file"]').setInputFiles(BIG); }, after: "Exceeds the 50 MB limit." }),
    T({ state: "admin-media-preview-load-error", how: "GET answers 500", route: `/media/preview/${F3_MEDIA_ID}`, ready: "Couldn’t load this file.", mocks: [get(F3_MEDIA_PATH, fail(500, "Server error"))] }),

    cmp("admin-competition-manage-no-fixtures", "a draft prediction competition with nothing attached", [cpGet(predict()), leagues], "No fixtures attached.", undefined, "No fixtures attached."),
    cmp("admin-competition-manage-fixtures-none-found", "Find matches, nothing on that date", [cpGet(predict()), leagues, get("/sports/fixtures", ok({ items: [], nextCursor: null }))], "No fixtures attached.", find, "No matches found."),
    cmp("admin-competition-manage-fixtures-load-more", "Find matches, more pages", [cpGet(predict()), leagues, get("/sports/fixtures", ok({ items: [sMatch(1), sMatch(2), sMatch(3)], nextCursor: "next" }))], "No fixtures attached.", find, "Load more matches"),
    cmp("admin-competition-manage-fixtures-voided", "an attached match was voided", [cpGet(predict({ status: "open", openedAt: "2026-12-14T08:00:00.000Z", fixtures: [fixture(0), fixture(1, { voidedAt: "2026-12-20T10:00:00.000Z" })] })), leagues], "Voided", undefined, "Voided"),
    toast("admin-competition-manage-opened", "Open competition confirmed", cpDetail(), "Open competition", "Open this competition?", "Open competition", "open", CP_OPEN, "Competition opened."),
    toast("admin-competition-manage-entries-closed", "Close entries confirmed", CP_OPEN, "Close entries", "Close entries?", "Close entries", "close", CP_CUSTOM, "Entries closed."),
    toast("admin-competition-manage-cancelled", "Cancel competition confirmed", CP_OPEN, "Cancel competition", "Cancel this competition?", "Cancel competition", "cancel", cpDetail({ status: "cancelled", cancelledAt: "2026-12-20T10:00:00.000Z" }), "Competition cancelled."),
    cmp("admin-competition-manage-marked-ready", "Mark results ready confirmed", [cpGet(CP_CUSTOM), get(`${CP_PATH}/results`, CP_RESULTS), cpWrite("mark-ready", ok({ ...(CP_CUSTOM as any), status: "scored" }))], "tolu_wing", seq(cpDialog("Mark results ready", "Mark results ready?"), cpConfirm("Mark results ready")), "Results marked ready."),
    cmp("admin-competition-manage-dates-saved", "a later closing date saved", [cpGet(later), m("PATCH", CP_PATH, ok({ ...(later as any), closesAt: "2027-02-03T17:00:00.000Z" }))], "Extend dates", async (pg: any) => { const f = pg.getByRole("form", { name: "Extend dates" }); await f.getByLabel("Closes", { exact: true }).fill("2027-02-03T17:00"); await f.getByRole("button").click(); }, "New dates saved."),
    extend("admin-competition-manage-extend-earlier", "closing date moved earlier", "2027-01-30T17:00", null, "The closing date can only move later"),
    extend("admin-competition-manage-extend-voting-earlier", "voting closing moved earlier", null, "2027-02-05T17:00", "Voting closes can only move later."),
    extend("admin-competition-manage-extend-voting-before-entries", "entries close after voting", "2027-02-12T17:00", null, "Voting must close after entries close."),
    extend("admin-competition-manage-extend-clock-gap", "a UK time the clocks skip", "2027-03-28T01:30", null, "Enter a real UK date and time."),
    results("admin-competition-manage-results-nobody-can-place", "scored, nobody places", "scored", 0, "Nobody can place. Publishing pays no points."),
    results("admin-competition-manage-results-two-places", "scored, two places filled", "scored", 2, "Only 2 of 3 places can be filled."),
    results("admin-competition-manage-published-nobody-placed", "published, nobody placed", "published", 0, "Nobody placed. No points were paid."),
    results("admin-competition-manage-published-two-places", "published, two places filled", "published", 2, "Only 2 of 3 places were filled."),
    cmp("admin-competition-manage-publish-no-winners-dialog", "Publish results pressed with nobody placing", scored("scored", 0), "December Commentary Challenge", seq(async (pg: any) => { await pg.getByRole("button", { name: "Publish results", exact: true }).click(); await pg.getByRole("dialog").waitFor(); }), "Nobody can place, so no points are added.", true),
    score("admin-competition-manage-score-cleared", "a saved score cleared", [], typeScore(""), "A score cannot be cleared."),
    score("admin-competition-manage-score-invalid", "a score that is not a whole number", [], typeScore("-1"), "Whole number, 0 to 1,000,000."),
    score("admin-competition-manage-score-saved", "Save scores, accepted", [m("PUT", `${CP_PATH}/scores`, ok({ competitionId: CP, changed: 1 }))], seq(typeScore("10"), f2Btn("Save scores")), "Saved"),
    score("admin-competition-manage-score-not-saved", "Save scores, the API cannot be reached", [m("PUT", `${CP_PATH}/scores`, { abort: true })], seq(typeScore("10"), f2Btn("Save scores")), "Couldn’t save. Please try again."),
    T({ state: "admin-competition-create-clock-gap", how: "Opens at a UK time the clocks skip", route: "/competitions/new", ready: f3CompReady, act: seq(f3CompFill({ opens: "2027-03-28T01:30", closes: "2027-04-02T17:00" }), f3Btn("Create Competition", true)), after: "That time does not exist in London" }),
    T({ state: "admin-competition-create-custom-and-long-name", how: "a name over the limit and no custom scoring method", route: "/competitions/new", ready: f3CompReady, act: seq(f3CompFill({ mechanism: "custom" }), async (pg: any) => { await pg.getByLabel("Competition name").fill("A".repeat(400)); await pg.getByLabel("Custom scoring method").fill(""); }, f3Btn("Create Competition", true)), after: "Describe the custom scoring method." }),

    T({ state: "admin-contest-form-edit-numbers-invalid", how: "points emptied and exposure numbers set to 0", route: f3EditRoute, ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3CycleDetail())), m("PATCH", F3_CYC_PATH, { hold: true })], act: editBad, after: "Placement points must be whole numbers, 0 or more." }),
    T({ state: "admin-contest-impressions-not-in-rotation", how: "one finalist not in the rotation", route: "/contest/impressions", ready: "Ada B.", mocks: [f2Current(), f2Expo2(ok(f2Expo({ entries: f2Expo().entries.map((e: any, i: number) => (i === 2 ? { ...e, inRotation: false } : e)) })))], after: "Not in rotation" }),
    cycle("admin-contest-cycle-detail-final-ranks", "the final week's entries opened, with final ranks", { phase: "crowned", rounds: [f2CRound("2026-12-01", 1, { status: "judged" }), f2CRound("2026-12-01", 2, { status: "judged" }), f2CRound("2026-12-01", 3, { status: "judged" }), f2CRound("2026-12-01", 4, { status: "judged", entryCount: 2, entries: [f2CEntry(1, "Ada B.", { finalRank: 1, finalTally: 320, position: 1 }), f2CEntry(2, "Ben C.", { finalRank: 2, finalTally: 210, position: 2 })] })] }, async (pg: any) => { await pg.getByRole("button", { name: /^Show 2/ }).click(); }, "Final rank 1"),
    cycle("admin-contest-cycle-detail-final-uploads", "week 4, finalists uploading", { phase: "final_upload", calendarState: { kind: "final_upload" }, rounds: [1, 2, 3].map((w) => f2CRound("2026-12-01", w, { status: "judged" })).concat([f2CRound("2026-12-01", 4, { status: "open" })]) }, undefined, "Week 4 · final uploads"),
    cycle("admin-contest-cycle-detail-final-live", "week 4, the live ranking", { phase: "final_live", calendarState: { kind: "final_live", revealedAt: "2026-12-22T08:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" }, rounds: [1, 2, 3].map((w) => f2CRound("2026-12-01", w, { status: "judged" })).concat([f2CRound("2026-12-01", 4, { status: "open" })]) }, undefined, "Week 4 · final live"),

    T({ state: "admin-media-review-item-profile-rejected", how: "a profile picture rejected just now", route: `/moderation/media/avatar:${f2Uuid("cccccccc", 61)}:file-1`, ready: "femi_s", ...(() => { const avatar = f2Media(4, { id: `avatar:${f2Uuid("cccccccc", 61)}:file-1`, type: "profile_avatar", uploader: { id: f2Uuid("cccccccc", 61), publicName: "femi_s" }, postId: null }); const done = { ...avatar, status: "rejected", awaitingDecision: false, decidedAt: "2026-12-19T10:00:00.000Z", decisionSource: "moderator" }; let decided = false; return { mocks: [f2MiGet(() => ok(decided ? done : avatar)), f2MiPost("reject", () => { decided = true; return ok(done); })] }; })(), act: seq(f2Open("Reject"), async (pg: any) => { await pg.getByRole("dialog").locator("textarea").fill("Not a picture of the account holder."); }, f2DlgBtn("Reject profile picture")), after: "You rejected this profile picture just now." }),

    T({ state: "admin-finish-one-open-match", how: "Finish tournament with one match not finished", route: MATCHES_ROUTE, ready: "Finish tournament", viewportOnly: true, mocks: [...listMocks(ok(listPage([rmStaff()], null, 0))), get(`${RT_BASE}/finish-check`, ok({ canFinish: true, status: "running", counts: { scheduled: 1, postponed: 0, resultEntered: 0, disputed: 0, confirmed: 11, cancelled: 0 }, blockers: [], openMatches: 1, needsAcknowledgement: true }))], act: f4Click("Finish tournament"), after: "is not finished yet" }),
    T({ state: "admin-match-add-no-stage", how: "Add match on a tournament with no stages", route: F4_ADD_ROUTE, ready: "Add a match", mocks: [rtGet(rtTournament({ status: "running", stages: [] })), ...f4AddMocks()], act: f4Click("Add match"), after: "Choose a stage." }),
    T({ state: "admin-tournament-detail-player-names-save-error", how: "switch turned off, the API cannot be reached", route: F4_ROUTE, ready: "Riverside Community Cup", mocks: [rtGet(rtTournament({ showPlayerNames: true })), post(`${RT_BASE}/player-names`, { abort: true })], act: async (pg: any) => { await pg.getByRole("switch", { name: "Show player names" }).click(); }, after: "We couldn’t save that." }),

    activity("admin-activity-contact-refused-rows", "refused emergency contact rows, one per reason", [...refused.map((code, i) => row(i, "tournament.match_contact_refused", "tournament_match", `player=p-${i} refused=${code} reason=Player hurt, calling home`)), row(7, "tournament.match_contact_refused", "tournament_match", "player=p-7 refused=other_code reason=Player hurt"), row(8, "tournament.match_contact_revealed", "tournament_match", "player=p-8 reason=Player hurt, calling home")], /Emergency contact not shown/),
    activity("admin-activity-decision-notes", "rows whose stored notes are read out as sentences", [
      row(1, "report.actioned", "report", "content_removed"), row(2, "report.actioned", "report", "warning_issued"), row(3, "report.actioned", "report", "user_suspended"), row(4, "report.actioned", "report", "room_deactivated"), row(5, "report.actioned", "report", "dismissed; reason=Not against the rules"),
      row(6, "report.appeal_decided", "report", "upheld"), row(7, "report.appeal_decided", "report", "overturned"), row(8, "report.appeal_recorded", "report", "pending"), row(9, "report.escalated", "report", "escalatedToAuthority=true: Sent to the authority"), row(10, "report.escalated", "report", "escalatedToAuthority=false: Held for review"),
      row(11, "user.username_review_decided", "user", "decision=reinstate; username=nonso_goat; reason=Checked again"), row(12, "user.username_review_decided", "user", "decision=decline; username=halima_10; reason=Still breaks the rules"),
    ], "Content removed."),
    activity("admin-activity-every-action-kind", "one row for every action kind, so each label is shown", ACTION_KINDS.map((k: any, i: number) => row(i, k.value, "report", null)), /Report #bbbbbbbb/),
    T({ state: "admin-activity-audit-filter-report-actioned", how: "Action kind set to 'Report actioned' and Apply filter pressed", route: "/activity", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1ByParam("action", { "report.actioned": f1ActPage([F1_ACT_ITEMS[0]]) }, f1ActPage(F1_ACT_ITEMS)))], act: async (pg: any) => { await f1PickAction(pg); await pg.getByText("Not a clear photo of the player").waitFor({ state: "detached" }); }, after: "Content removed." }),

    T({ state: "admin-no-access-coordinator", how: "a tournament coordinator opens Users", route: "/users", ready: "You don’t have access to this page.", mocks: [...ADMIN_AS("coordinator")] }),
  ];

  describe("FA-2 admin content, competitions, contest and activity states", () => {
    it("captures them", () => runAll(states), 1800000);
  });
}
