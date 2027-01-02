// @vitest-environment node
/* global process */
import { describe, it, vi } from "vitest";
import { redirectShots } from "./adminSweepStatesFullRedirect";

// FA-2: admin Moderation states that no sweep-3 shot draws. Built with the Admin group of
// pagesSweepStates.test.ts (its mocks, fixtures and runner, imported as they stand); see
// adminSweepStatesFullRedirect.ts for where the pictures go. All names are made up.
//
// Run (from apps/web, admin dev server up on 5198):
//   SWEEP_STATES=1 npx vitest run src/pages/adminSweepStatesFullModeration.test.ts -t "FA-2"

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
  describe.skip("FA-2 admin moderation states", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
} else {
  redirectShots();
  const S = await import("./pagesSweepStates.test");
  const {
    A32, runAll, get, post, patch, ok, seq, ADM_LAST, f2Uuid, f2Btn, f2Open, f2RGet, f2RPatch, 
    f2_R, f2_RPATH, f2_MSG_REPORT, f2AppealRep, f2Decide, f2MiGet, f2Media, f2_MI, f2MiPost, f2SiGet, f2_SI, f2SiList, 
    f2Held, f2HeldGet, f2SiPath, f1Search, f1SearchResult, f1Report, f1Reports, F1_REPORTS_PATH, 
  } = S as any;

  const T = (def: any) => A32({ fixture: def.how, ...def });
  const RP = `/moderation/reports/${f2_R}`;
  const rp = (state: string, how: string, mocks: any[], ready: string | RegExp, act?: any, after?: string | RegExp, viewportOnly = false) =>
    T({ state, how, route: state.endsWith("message-loading") ? "/moderation" : RP, mocks, ready, act: state.endsWith("message-loading") ? async (pg: any) => { await pg.locator(`a[href="/moderation/reports/${msgRow.id}"]`).first().click(); } : act, after, viewportOnly });
  const reviewed = { status: "actioned", actionTaken: "user_suspended", reviewedByAdminId: ADM_LAST, reviewedAt: "2026-12-11T12:00:00.000Z" };
  const msgRow = f1Report(4, { targetType: "message", reasonCategory: "threats_or_violence", severity: "critical" });

  const si = (state: string, how: string, mocks: any[], ready: string | RegExp, act?: any, after?: string | RegExp) =>
    T({ state, how, route: `/moderation/suspected-illegal/${f2_SI.id}`, mocks, ready, act, after });
  const siFill = async (pg: any) => { await pg.getByLabel("Receiving body").selectOption("iwf"); await pg.getByLabel("Reference you were given").fill("IWF-2026-004411"); await pg.getByRole("button", { name: "Record that this was filed" }).click(); };
  const siPost = (reply: any) => post(new RegExp(`^${f2SiPath}/`), reply);
  const coded = (status: number, code: string) => ({ status, json: { code, message: "x" } });

  const avatarId = `avatar:${f2Uuid("cccccccc", 61)}:file-1`;
  const avatar = f2Media(4, { id: avatarId, type: "profile_avatar", uploader: { id: f2Uuid("cccccccc", 61), publicName: "femi_s" }, postId: null });
  const decidedAvatar = { ...avatar, status: "approved", awaitingDecision: false, decidedAt: "2026-12-19T10:00:00.000Z", decisionSource: "moderator" };

  const found = {
    groups: {
      users: { ...f1SearchResult.groups.users, truncated: true },
      reports: { truncated: true, items: [
        { ...f1SearchResult.groups.reports.items[0], matchedOn: "reporter_user_id" },
        { ...f1SearchResult.groups.reports.items[0], id: f2Uuid("abcd0001", 1), matchedOn: "target_user_id" },
      ] },
    },
  };

  const states: any[] = [
    // Report detail
    rp("admin-report-detail-message-loading", "opened from the queue, the single-report read still running: the message has not arrived", [get(F1_REPORTS_PATH, f1Reports([msgRow])), get(`${F1_REPORTS_PATH}/${msgRow.id}`, { hold: true })], "Moderation", undefined, "Loading the reported message…"),
    rp("admin-report-detail-suspend-dialog-comment", "Suspend User on a comment report", [f2RGet({ targetType: "comment" })], "Take action", f2Open("Suspend User"), "the author of the reported comment", true),
    rp("admin-report-detail-suspend-dialog-message", "Suspend User on a message report", [f2RGet(f2_MSG_REPORT)], "Take action", f2Open("Suspend User"), "the sender of the reported message", true),
    rp("admin-report-detail-remove-content-not-applicable", "Remove Content refused by the API: not a post, comment or message", [f2RGet(), f2RPatch({ status: 409, json: { code: "content_removal_not_applicable", message: "x" } })], "Take action", f2Btn("Remove Content"), "Content can only be removed for a post, a comment or a message."),
    rp("admin-report-detail-unknown-target-kind", "a kind of report the page has no name for: Suspend User is not offered", [f2RGet({ targetType: "article", reasonCategory: "other" })], "Suspend User is not offered on this kind of report."),
    rp("admin-report-detail-reporter-none", "a public report with no contact given", [f2RGet({ reporterId: null, reporterContactEmail: null })], "Public report: no contact given"),
    rp("admin-report-detail-escalated-not-yet-reported", "an escalation recorded with no authority contacted", [f2RGet({ escalatedAt: "2026-12-12T15:00:00.000Z", escalatedByAdminId: ADM_LAST, escalationNotes: "Talked to the club safeguarding lead.", escalatedToAuthority: false })], "not yet reported to an external authority."),
    rp("admin-report-detail-record-appeal-error", "Record an appeal sent, the API cannot be reached", [f2RGet(reviewed), post(new RegExp(`^${f2_RPATH}/appeal`), { abort: true }), patch(new RegExp(`^${f2_RPATH}/appeal`), { abort: true })], "Record an appeal", seq(f2Open("Record an appeal"), async (pg: any) => { const d = pg.getByRole("dialog"); await d.locator("textarea").fill("The person cannot sign in and asked us to record it."); await d.getByRole("button", { name: "Record appeal", exact: true }).click(); }), "Couldn’t record the appeal.", true),

    // Appeal review and held investigations
    T({ state: "admin-appeal-review-decide-error", how: "Uphold pressed, the API cannot be reached", route: `${RP.replace("/reports/", "/appeals/")}`, mocks: [f2RGet(f2AppealRep()), f2Decide({ abort: true })], ready: "Decide the appeal", act: f2Btn("Overturn Decision"), after: "Couldn’t record that decision. Please try again." }),
    T({ state: "admin-held-investigations-lift-bad-faith-dialog", how: "Lift hold on a bad-faith hold with no report linked", route: "/moderation/held-investigations", mocks: [f2HeldGet(ok({ thresholdDays: 90, items: [f2Held(2, "Bisi Lawal", { holdType: "bad_faith", isAdminHold: true, holdId: f2Uuid("ffffffff", 6), reportId: null, daysHeld: 140 })] }))], ready: "Bisi Lawal", act: f2Open("Lift hold for Bisi Lawal"), after: "Reporter acted in bad faith.", viewportOnly: true }),

    // Queue
    T({ state: "admin-moderation-queue-network-error", how: "the queue cannot be reached", route: "/moderation", mocks: [get(F1_REPORTS_PATH, { abort: true })], ready: "Failed to fetch" }),

    // Media review
    T({ state: "admin-media-review-queue-stats-loading", how: "the statistics still loading", route: "/moderation/media", mocks: [get(/^\/admin\/media-review\/stats(\?.*)?$/, { hold: true }), get(/^\/admin\/media-review(\?.*)?$/, ok({ items: [f2Media(1)], nextCursor: null }))], ready: "Loading statistics…" }),
    T({ state: "admin-media-review-item-reported-visible", how: "a reported picture that is still visible", route: `/moderation/media/${f2_MI.id}`, mocks: [f2MiGet(f2Media(1, { sources: ["user_report"], reportCount: 1, hiddenPendingReview: false, checkLabels: [] }))], ready: "It is still visible." }),
    T({ state: "admin-media-review-item-not-in-a-post", how: "a picture that is in no post", route: `/moderation/media/${f2_MI.id}`, mocks: [f2MiGet(f2Media(1, { postId: null }))], ready: "Not attached to a post" }),
    T({ state: "admin-media-review-item-profile-approved", how: "a profile picture approved just now", route: `/moderation/media/${avatarId}`, mocks: [f2MiGet((() => { let done = false; return () => ok(done ? decidedAvatar : avatar); })()), f2MiPost("approve", ok(decidedAvatar))], ready: "femi_s", act: f2Btn("Approve"), after: "You approved this profile picture just now." }),
    T({ state: "admin-media-review-item-post-approved", how: "a post picture approved just now", route: `/moderation/media/${f2_MI.id}`, mocks: (() => { let done = false; const after = () => ({ ...f2Media(1), status: "approved", awaitingDecision: false, decidedAt: "2026-12-19T10:00:00.000Z", decisionSource: "moderator" }); return [f2MiGet(() => ok(done ? after() : f2Media(1))), f2MiPost("approve", () => { done = true; return ok(after()); })]; })(), ready: "kemi_gk", act: f2Btn("Approve"), after: "by you just now" }),

    // Suspected illegal
    T({ state: "admin-suspected-illegal-list-filed-empty", how: "Show: Filed, nothing there", route: "/moderation/suspected-illegal", mocks: [f2SiList(ok({ items: [], nextCursor: null }))], ready: "No records.", act: async (pg: any) => { await pg.getByLabel("Status").selectOption("filed"); await pg.getByRole("button", { name: "Apply filter", exact: true }).click(); }, after: "No filed records." }),
    T({ state: "admin-suspected-illegal-list-not-filed-empty", how: "Show: Decided not to file, nothing there", route: "/moderation/suspected-illegal", mocks: [f2SiList(ok({ items: [], nextCursor: null }))], ready: "No records.", act: async (pg: any) => { await pg.getByLabel("Status").selectOption("not_filed"); await pg.getByRole("button", { name: "Apply filter", exact: true }).click(); }, after: "No records decided as not to file." }),
    si("admin-suspected-illegal-detail-filed-other-body", "filed with a body named by hand", [f2SiGet({ ...f2_SI, status: "filed", decidedAt: "2026-12-15T10:00:00.000Z", decidedByAdminId: ADM_LAST, bodyKey: "other", bodyOther: "Regional child protection unit", reference: "RCP-118", filedAt: "2026-12-15T09:00:00.000Z" })], "Other: Regional child protection unit"),
    si("admin-suspected-illegal-detail-record-refused-forbidden", "the filing is refused: the role may not record it", [f2SiGet(), siPost({ status: 403, json: { message: "Forbidden" } })], "Record that this was filed", siFill, "Only moderators and super admins can."),
    si("admin-suspected-illegal-detail-body-name-required", "the API asks for the body’s name", [f2SiGet(), siPost(coded(400, "suspected_illegal_body_other_required"))], "Record that this was filed", siFill, "Name the body when you choose “Other”."),

    // Search
    T({ state: "admin-search-results-capped-both-groups", how: "both groups cut short, reports matched on reporter and target user ID", route: "/search?q=ade", mocks: [f1Search(ok(found))], ready: "Reporter user ID" }),
  ];

  describe("FA-2 admin moderation states", () => {
    it("captures them", () => runAll(states), 1800000);
  });
}
