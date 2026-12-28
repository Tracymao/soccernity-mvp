// @vitest-environment node
/* global process, Buffer */
import { describe, it, vi } from "vitest";
import { redirectShots } from "./adminSweepStatesFullRedirect";

// FA-2: admin Users, Settings and sign-in states that no sweep-3 shot draws. Built with the Admin group of
// pagesSweepStates.test.ts (its mocks, fixtures and runner, imported as they stand); see
// adminSweepStatesFullRedirect.ts for where the pictures go. All names are made up.
//
// Run (from apps/web, admin dev server up on 5198):
//   SWEEP_STATES=1 npx vitest run src/pages/adminSweepStatesFullUsersSettings.test.ts -t "FA-2"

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
  describe.skip("FA-2 admin users states", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
} else {
  redirectShots();
  const S = await import("./pagesSweepStates.test");
  const {
    A32, ADMIN_AS, ADM_ME, ADM_TOLA, runAll, get, post, m, ok, fail, seq, f2Btn, f2Open, f2DlgBtn, f2REASON,
    f2_U, f2Guardian, f2_MINOR, f2UserGet, f2NoticesGet, f2Notices, f2_NOT_WITHHELD, f2_NPATH, f2_DOBP, f2DobGet, f2DobPost,
    f2DobFill, f2DobConfirm, f2DobApplied, f2_DRP, f2_DOBREQS, f2DrGet, f2UrList, f3Btn, f3Out, f3StaffList, f3Me, f3Tola, f3Last,
    f3VettedTola, f3Edit, f3VetPatch, f3StatusPatch, f3AddFill, f3AddSubmit, f3AddCreated, f3GivenLabel, f3CapsGet, f3CapsConfirm, F3_CAPS,
    f3InvReady, f3Counts, f3Attest, f3InvOne, f3ManyTab, f3ManyText, f3InvPost, f3InvList, F3_INVS, f3InvRowAction, F3_PROFILE_READY,
    f3TfGet, f3ProfileWithPhone, f3OpenTurnOff, f3DlgPassword, f3DisablePost, f3LoginPost, F3_CHALLENGE, f3CodePost, f3Code,
  } = S as any;

  const T = (def: any) => A32({ fixture: def.how, ...def });
  const addRole = (state: string, how: string, mocks: any[], act: any, after: string | RegExp) =>
    T({ state, how, route: "/settings/roles/new", ready: "Add a New Role", mocks, act, after });
  const edit = (state: string, how: string, rows: any[], mocks: any[], act: any, after: string | RegExp, viewportOnly = false) =>
    T({ state, how, route: f3Edit, ready: "Account status", mocks: [f3StaffList(...rows), ...mocks], act, after, viewportOnly });
  const staffName = get(`/admin/staff/${ADM_ME}`, ok({ id: ADM_ME, displayName: "Dayo Founder" }));
  const vetDialog = async (pg: any) => { await pg.getByRole("button", { name: "Mark as vetted", exact: true }).click(); await pg.getByRole("dialog").waitFor(); };
  const vetConfirm = seq(vetDialog, f2DlgBtn("Mark as vetted"));
  const created = post("/admin/staff", ok(f3AddCreated({ temporaryPassword: "made-up-temp-0001" })));
  const addCreated = seq(f3AddFill, f3AddSubmit, async (pg: any) => { await pg.getByText("Account created").waitFor(); });
  const clip = (works: boolean) => async (pg: any) => {
    await pg.evaluate((w: boolean) => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => (w ? Promise.resolve() : Promise.reject(new Error("no"))) } }), works);
    await pg.getByRole("button", { name: "Copy password", exact: true }).click();
  };

  const invite = (state: string, how: string, mocks: any[], act: any, after: string | RegExp) =>
    T({ state, how, route: "/users/invite", ready: f3InvReady, mocks, act, after });
  const inviteFile = (state: string, how: string, name: string, body: any, after: string | RegExp) =>
    invite(state, how, [], async (pg: any) => { await f3ManyTab(pg); await pg.getByLabel("Choose a .csv or .xlsx file").setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(body) }); }, after);
  const sendOne = async (pg: any) => { await f3InvOne(pg); await f3Btn("Send invitation")(pg); };

  const dob = (state: string, how: string, mocks: any[], act: any, after: string | RegExp) =>
    T({ state, how, route: f2_DOBP, ready: "Review correction", mocks, act, after });
  const outcome = (state: string, guardianRequest: string, after: string) =>
    dob(state, `applied, guardian request outcome ${guardianRequest}`, [f2DobGet(), f2DobPost(ok({ ...f2DobApplied, guardianRequest }))], f2DobConfirm, after);
  const userPage = (state: string, how: string, mocks: any[], ready: string | RegExp, act: any, after: string | RegExp, viewportOnly = true) =>
    T({ state, how, route: `/users/${f2_U}`, ready, mocks, act, after, viewportOnly });
  const dayAgo = new Date(Date.now() - 26 * 3600000).toISOString();

  const states: any[] = [
    // Signing in and the shell
    T({ state: "admin-console-loading", how: "opening the Console while the session is being restored", route: "/dashboard", ready: "Loading the Admin Console…", mocks: [post("/admin/auth/refresh", { hold: true })] }),
    T({ state: "admin-not-found", how: "an address the Console does not have", route: "/no-such-page", ready: "That Admin Console path doesn’t exist." }),
    T({ state: "admin-no-access-staff", how: "an editor opens Users: the no access page", route: "/users", ready: "You don’t have access to this page.", mocks: [...ADMIN_AS("editor")] }),
    T({ state: "admin-login-two-factor-unreachable", how: "the code is sent and the API cannot be reached", route: "/login", ready: "Sign in", mocks: [f3Out, f3LoginPost(F3_CHALLENGE), f3CodePost({ abort: true })], act: f3Code, after: "Something went wrong. Please try again." }),

    // Add role
    addRole("admin-add-role-confirm-missing", "a password typed with no confirmation", [], async (pg: any) => { await f3AddFill(pg); await pg.getByLabel("Create Password", { exact: true }).fill("made-up-password-14"); await f3AddSubmit(pg); }, "Confirm the password."),
    addRole("admin-add-role-password-copied", "Copy password pressed", [created], seq(addCreated, clip(true)), "Copied."),
    addRole("admin-add-role-password-copy-failed", "Copy password pressed, the browser refuses", [created], seq(addCreated, clip(false)), "Couldn't copy."),
    addRole("admin-add-role-refused-by-api", "Submit pressed, the API answers 403", [post("/admin/staff", fail(403, "Forbidden resource"))], seq(f3AddFill, f3AddSubmit), "Only a Super Admin can."),

    // Edit role
    edit("admin-edit-role-vetted-record", "a vetted row with who recorded it", [f3Me, f3VettedTola, f3Last], [staffName], undefined, /by Dayo Founder/),
    edit("admin-edit-role-vetting-dialog", "Mark as vetted asks first", [f3Me, f3Tola, f3Last], [], vetDialog, "Only do this once Soccernity has completed its own checks", true),
    edit("admin-edit-role-vetting-dialog-busy", "confirmed, the PATCH held", [f3Me, f3Tola, f3Last], [f3VetPatch({ hold: true })], vetConfirm, "Updating…"),
    edit("admin-edit-role-vetting-failed", "confirmed, the API cannot be reached", [f3Me, f3Tola, f3Last], [f3VetPatch({ abort: true })], vetConfirm, "Couldn't update the vetting record."),
    edit("admin-edit-role-status-network-error", "Deactivate account, the API cannot be reached", [f3Me, f3Tola, f3Last], [f3StatusPatch({ abort: true })], f3Btn("Deactivate account", true), "Couldn't update this account's status."),
    ...([["admin-remove-account-already-gone", { status: 404, json: { message: "Not found" } }, "This account was already removed or can't be found."], ["admin-remove-account-failed", { abort: true }, "Couldn't remove this account."]] as const).map(([state, reply, words]) =>
      T({ state, how: "Remove account confirmed, refused", route: `/settings/roles/delete/${ADM_TOLA}`, ready: "Remove this staff account?", mocks: [f3StaffList(f3Me, f3Tola, f3Last), m("DELETE", `/admin/staff/${ADM_TOLA}`, reply)], act: f3Btn("Remove account", true), after: words })),

    // Points caps, two-factor, username reviews
    T({ state: "admin-points-caps-save-network-error", how: "confirmed, the API cannot be reached", route: "/settings/points-caps", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS)), m("PUT", "/admin/settings/points-caps", { abort: true })], act: f3CapsConfirm, after: "Couldn’t save the caps." }),
    T({ state: "admin-profile-two-factor-turn-off-network-error", how: "Turn off two-factor, the API cannot be reached", route: "/profile", ready: F3_PROFILE_READY, mocks: [f3TfGet({ enforced: false }), f3ProfileWithPhone, f3DisablePost({ abort: true })], act: seq(f3OpenTurnOff, f3DlgPassword, f2DlgBtn("Turn off")), after: "Couldn’t turn off two-factor.", viewportOnly: true }),
    T({ state: "admin-username-reviews-all-empty", how: "Show: All, nothing there", route: "/username-reviews", ready: "No pending requests.", mocks: [f2UrList(ok({ items: [], nextCursor: null }))], act: async (pg: any) => { await pg.locator("select").first().selectOption("all"); await pg.getByRole("button", { name: "Apply filter", exact: true }).click(); }, after: "No requests." }),

    // Invitations
    invite("admin-invite-summary-all-reasons", "a send where some are left out for each reason", [f3InvPost(ok({ batchId: "b-1", results: [{ email: "ade.bello@example.test", result: "sent" }, { email: "kemi.ojo@example.test", result: "skipped_opted_out" }, { email: "tolu.wing@example.test", result: "invalid" }], counts: f3Counts({ sent: 1, skipped_opted_out: 1, invalid: 1 }), duplicatesRemoved: 1 }))], async (pg: any) => { await f3ManyText(pg, "ade.bello@example.test\nkemi.ojo@example.test\ntolu.wing@example.test"); await f3Attest(pg); await pg.getByRole("button", { name: /^Send \d* ?invitation/ }).click(); }, "Repeated addresses removed"),
    invite("admin-invite-send-network-error", "Send invitation, the API cannot be reached", [f3InvPost({ abort: true })], sendOne, "Couldn't send the invitations."),
    inviteFile("admin-invite-file-old-excel", "an .xls file chosen", "members.xls", "x", "That file type isn't accepted"),
    inviteFile("admin-invite-file-too-big", "a file over 1 MB chosen", "members.csv", "a".repeat(1024 * 1024 + 10), "That file is bigger than 1 MB."),
    inviteFile("admin-invite-file-no-addresses", "a .csv with no email addresses", "members.csv", "name\nSam Example\n", "We couldn't find any email addresses in that file."),
    inviteFile("admin-invite-file-unreadable", "a broken .xlsx file", "members.xlsx", "this is not a spreadsheet", "We couldn't read that file."),
    inviteFile("admin-invite-file-first-5000", "a .csv with 5,001 rows", "members.csv", "email\n" + Array.from({ length: 5001 }, (_, i) => `m${i}@example.test`).join("\n"), "We read the first 5,000 rows of that file."),
    T({ state: "admin-invitations-resend-network-error", how: "Resend pressed, the API cannot be reached", route: "/users/invitations", ready: "ade.bello@example.test", mocks: [f3InvList(ok({ items: F3_INVS, nextCursor: null })), post(/^\/admin\/user-invitations\//, { abort: true })], act: f3InvRowAction("Resend"), after: "That didn't work. Try again." }),

    // Date of birth
    dob("admin-dob-correction-future-date", "a date in the future", [f2DobGet()], seq(f2DobFill("2031-01-01"), f2Btn("Review correction")), "The date of birth can't be in the future."),
    dob("admin-dob-correction-same-date", "the date already on file", [f2DobGet()], seq(f2DobFill("1990-03-15"), f2Btn("Review correction")), "That is already the date of birth on file."),
    dob("admin-dob-correction-relationship-other-invalid", "relationship Other typed wrongly", [f2DobGet()], seq(f2DobFill("2012-06-01"), async (pg: any) => { await pg.locator("#guardian-name").fill("Sam Example"); await pg.locator("#guardian-email").fill("sam@example.test"); await pg.locator("#guardian-relationship").selectOption("Other"); await pg.locator("#guardian-relationship-other").fill("1"); }, f2Btn("Review correction")), "Enter the relationship in 2 to 40 letters"),
    outcome("admin-dob-correction-applied-guardian-restarted", "restarted", "The guardian request was restarted"),
    outcome("admin-dob-correction-applied-guardian-created", "created", "A guardian request was created"),
    outcome("admin-dob-correction-applied-guardian-kept", "kept_confirmed", "Existing guardian approval kept"),
    outcome("admin-dob-correction-applied-guardian-pending-deletion", "skipped_pending_deletion", "Not touched (the account is on the deletion path)"),
    T({ state: "admin-dob-requests-network-error", how: "Approve pressed, the API cannot be reached", route: f2_DRP, ready: "Femi Sule", mocks: [f2DrGet(ok({ items: f2_DOBREQS, nextCursor: null })), post(/^\/admin\/users\/dob-correction-requests\//, { abort: true })], act: async (pg: any) => { await pg.getByRole("button", { name: "Approve" }).first().click(); }, after: "That didn’t work. Nothing was changed." }),

    // Guardian notices
    userPage("admin-user-detail-withhold-dialog-no-confirmed-guardian", "Withhold guardian notices for a child with no confirmed guardian", [f2UserGet({ ...f2_MINOR, guardian: f2Guardian({ consentStatus: "pending", consentTimestamp: null }) }), f2NoticesGet(f2_NOT_WITHHELD)], "Withhold guardian notices", f2Open("Withhold guardian notices"), "has no confirmed guardian yet"),
    userPage("admin-user-detail-notices-set-yesterday", "notices switched off one day ago", f2Notices({ setAt: dayAgo }), "(1 day ago)", undefined, "(1 day ago)", false),
    userPage("admin-user-detail-notices-review-note-missing", "Record a review with no note", f2Notices(), "Record review", seq(f2Open("Record review"), async (pg: any) => { await pg.getByRole("dialog").getByRole("button", { name: /review|Record|Save/i }).last().click(); }), "A note is required."),
    userPage("admin-user-detail-notices-clearing", "Clear confirmed, the POST held", [...f2Notices(), post(`${f2_NPATH}/clear`, { hold: true })], "Record review", async (pg: any) => { await pg.getByRole("button", { name: "Clear", exact: true }).first().click(); const d = pg.getByRole("dialog"); await d.locator("textarea").fill(f2REASON); await d.getByRole("button", { name: "Clear", exact: true }).click(); }, "Clearing…"),
  ];

  describe("FA-2 admin users states", () => {
    it("captures them", () => runAll(states), 1800000);
  });
}
