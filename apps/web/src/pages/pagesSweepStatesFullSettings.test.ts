// @vitest-environment node
/* global process */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterAll, describe, it } from "vitest";
import {
  ENABLED,
  closeBrowser,
  runAll,
  get,
  post,
  patch,
  del,
  ok,
  fail,
  hold,
  page,
  jwt,
  ME,
  ME_ID,
  SIGNED_OUT,
  type StateDef,
  type Page,
  type Mock,
  type Resp,
} from "./pagesSweepStatesFullHarness";

// FA-1: Settings states with no picture before. Run (from apps/web, dev server on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullSettings.test.ts
// All names, addresses, keys and codes below are made up.

// ---- small helpers ----
const press = (name: string, exact = true) => async (pg: Page) => {
  await pg.getByRole("button", { name, exact }).first().click();
};
const type = (selector: string, value: string) => async (pg: Page) => {
  await pg.locator(selector).fill(value);
};
const seq =
  (...steps: Array<(pg: Page) => Promise<unknown>>) =>
  async (pg: Page) => {
    for (const s of steps) await s(pg);
  };
const see = (text: string | RegExp) => async (pg: Page) => {
  await pg.getByText(text).first().waitFor({ state: "visible", timeout: 15000 });
};
const firstSwitch = async (pg: Page) => {
  await pg.getByRole("switch").first().click();
};
const profile = (over: Record<string, unknown> = {}) => ({ ...ME, ...over });
const getMe = (over: Record<string, unknown> = {}) => get(`/users/${ME_ID}`, ok(profile(over)));
const netAbort: Resp = { abort: true };

/** One state for a signed-out visitor: the session restore fails, the page shows its log-in prompt. */
const signedOut = (state: string, route: string, ready: string | RegExp): StateDef => ({ state, route, ready, mocks: [SIGNED_OUT] });

// ---- shell, landing, hubs ----
const hubs: StateDef[] = [
  { state: "settings-landing", route: "/settings", ready: "sam@example.com" },
  { state: "settings-landing-loading", route: "/settings", ready: "Manage your Soccernity account, privacy, and preferences", mocks: [get(`/users/${ME_ID}`, hold)] },
  { state: "settings-landing-load-failed", route: "/settings", ready: /load your details right now/, mocks: [get(`/users/${ME_ID}`, fail())] },
  signedOut("settings-landing-signed-out", "/settings", "Log in to manage your settings."),
  { state: "settings-menu", route: "/settings/menu", ready: "Two-factor authentication and account security", widths: [390] },
  { state: "settings-account", route: "/settings/account", ready: "Manage your account details and status" },
  signedOut("settings-account-signed-out", "/settings/account", "Log in to manage your account."),
  { state: "security-overview", route: "/settings/security", ready: "Add a second step when you log in" },
  signedOut("security-overview-signed-out", "/settings/security", "Log in to manage your account security."),
  { state: "notification-preferences", route: "/settings/notifications", ready: "Manage the emails Soccernity sends you" },
  signedOut("notification-preferences-signed-out", "/settings/notifications", "Log in to manage your notification preferences."),
  { state: "email-notifications", route: "/settings/notifications/email", ready: "Turn on email notifications" },
  signedOut("email-notifications-signed-out", "/settings/notifications/email", "Log in to manage email notifications."),
  { state: "display-settings", route: "/settings/display", ready: "Manage how Soccernity content is displayed to you." },
  signedOut("display-settings-signed-out", "/settings/display", "Log in to manage your display, language, and region settings."),
  { state: "display-density", route: "/settings/display/density", ready: "Display density" },
  signedOut("display-density-signed-out", "/settings/display/density", "Log in to manage display settings."),
  { state: "language-settings", route: "/settings/display/language", ready: "Yoruba" },
  signedOut("language-settings-signed-out", "/settings/display/language", "Log in to manage your language settings."),
  { state: "data-usage", route: "/settings/display/data-usage", ready: "Autoplay videos" },
  signedOut("data-usage-signed-out", "/settings/display/data-usage", "Log in to manage data usage settings."),
];

// ---- accessibility ----
const A11Y = "/settings/display/accessibility";
const savePrefs = (motion: boolean, contrast: boolean) => async (pg: Page) => {
  await pg.addInitScript(
    ([k, v]: string[]) => window.localStorage.setItem(k, v),
    ["soccernity.accessibility.v1", JSON.stringify({ motion, contrast })],
  );
};
const a11y: StateDef[] = [
  { state: "settings-accessibility-both-off", route: A11Y, ready: "Increase contrast", widths: [390], deviceMotionOff: true },
  { state: "settings-accessibility-reduce-motion-on", route: A11Y, ready: "Increase contrast", widths: [390], deviceMotionOff: true, init: savePrefs(true, false) },
  { state: "settings-accessibility-increase-contrast-on", route: A11Y, ready: "Increase contrast", widths: [390], deviceMotionOff: true, init: savePrefs(false, true) },
  {
    state: "settings-accessibility-device-locked",
    route: A11Y,
    ready: "Your device already asks for more contrast, so this stays on.",
    init: async (pg) => {
      await pg.emulateMedia({ reducedMotion: "reduce", contrast: "more" });
    },
  },
  signedOut("settings-accessibility-signed-out", A11Y, "Log in to manage accessibility settings."),
];

// ---- account information ----
const INFO = "/settings/account/information";
const WITH_PHONE = getMe({ phone: "+44 7700 900123" });
const typePhone = (v: string) => seq(type("#ec-phone", v), press("Save"));
const accountInfo: StateDef[] = [
  { state: "account-information", route: INFO, ready: "Account Information", mocks: [WITH_PHONE] },
  { state: "account-information-loading", route: INFO, ready: "Loading…", mocks: [get(`/users/${ME_ID}`, hold)] },
  { state: "account-information-load-failed", route: INFO, ready: /couldn’t load your account details/, mocks: [get(`/users/${ME_ID}`, fail())] },
  signedOut("account-information-signed-out", INFO, "Log in to manage your account."),
  { state: "account-information-changed", route: INFO, ready: "Account Information", mocks: [WITH_PHONE], act: type("#ec-phone", "+44 7700 900456") },
  { state: "account-information-saving", route: INFO, ready: "Account Information", mocks: [WITH_PHONE, patch(`/users/${ME_ID}`, hold)], act: typePhone("+44 7700 900456"), after: "Saving…" },
  { state: "account-information-saved", route: INFO, ready: "Account Information", mocks: [WITH_PHONE, patch(`/users/${ME_ID}`, ok(profile({ phone: "+44 7700 900456" })))], act: typePhone("+44 7700 900456"), after: "Phone number saved." },
  { state: "account-information-phone-invalid", route: INFO, ready: "Account Information", mocks: [WITH_PHONE], act: typePhone("12ab"), after: "Enter a phone number with 7 to 20 digits, spaces or dashes." },
  { state: "account-information-form-error", route: INFO, ready: "Account Information", mocks: [WITH_PHONE, patch(`/users/${ME_ID}`, fail())], act: typePhone("+44 7700 900456"), after: /couldn’t save your phone number/ },
];

// ---- change email ----
const CE = "/settings/account/information/change-email";
const EC = "/users/me/email-change";
const PASSWORD = "made-up-password-1";
const toNewEmail = seq(type("#ec-password", PASSWORD), press("Continue"), see("Enter the new address you want to use."));
const sendLink = seq(toNewEmail, type("#ec-new-email", "sam.new@example.com"), press("Send link"));
const refuse = (code: string, status = 403): Resp => ({ status, json: { message: "no", code } });
/** 1st request answers two_factor_required; every later one answers `next`. */
const twoFactorThen = (next: Resp): Mock => post(EC, (r) => (r.body?.twoFactorCode ? next : refuse("two_factor_required")));
const toCode = seq(sendLink, see("Enter the 6-digit code from your authenticator app."));
const sentOk = post(EC, { status: 202, json: { status: "verification_sent" } });
/** 1st request succeeds; the resend answers `next`. Reset per browser page. */
let sends = 0;
const resetSends = async () => {
  sends = 0;
};
const sentThen = (next: Resp): Mock => post(EC, () => (++sends === 1 ? { status: 202, json: { status: "verification_sent" } } : next));
const resend = seq(sendLink, see("Check your inbox"), press("Send the link again"));

const changeEmail: StateDef[] = [
  signedOut("change-email-signed-out", CE, "Log in to manage your account."),
  { state: "change-email-password", route: CE, ready: "Enter your password to continue." },
  { state: "change-email-password-required", route: CE, ready: "Enter your password to continue.", act: press("Continue"), after: "Enter your password." },
  { state: "change-email-password-wrong", route: CE, ready: "Enter your password to continue.", mocks: [post(EC, refuse("wrong_password"))], act: sendLink, after: "Forgot your password?" },
  { state: "change-email-new-address", route: CE, ready: "Enter your password to continue.", act: toNewEmail },
  { state: "change-email-new-address-invalid", route: CE, ready: "Enter your password to continue.", act: seq(toNewEmail, type("#ec-new-email", "sam.new"), press("Send link")), after: /couldn’t use that email address/ },
  { state: "change-email-sending", route: CE, ready: "Enter your password to continue.", mocks: [post(EC, hold)], act: sendLink, after: "Sending…" },
  { state: "change-email-form-error", route: CE, ready: "Enter your password to continue.", mocks: [post(EC, fail(429))], act: sendLink, after: "Too many attempts. Please wait a while and try again." },
  { state: "change-email-consent-pending", route: CE, ready: "Enter your password to continue.", mocks: [post(EC, refuse("guardian_consent_pending"))], act: sendLink, after: /until your guardian has approved/ },
  { state: "change-email-two-factor", route: CE, ready: "Enter your password to continue.", mocks: [twoFactorThen(hold)], act: toCode },
  { state: "change-email-two-factor-backup", route: CE, ready: "Enter your password to continue.", mocks: [twoFactorThen(hold)], act: seq(toCode, press("Use a backup code instead.")), after: "Enter one of your backup codes." },
  { state: "change-email-two-factor-code-required", route: CE, ready: "Enter your password to continue.", mocks: [twoFactorThen(hold)], act: seq(toCode, press("Continue")), after: "Enter the code." },
  { state: "change-email-two-factor-code-wrong", route: CE, ready: "Enter your password to continue.", mocks: [twoFactorThen(refuse("two_factor_invalid"))], act: seq(toCode, type("#ec-code", "123456"), press("Continue")), after: /That code didn’t work/ },
  { state: "change-email-two-factor-sending", route: CE, ready: "Enter your password to continue.", mocks: [twoFactorThen(hold)], act: seq(toCode, type("#ec-code", "123456"), press("Continue")), after: "Sending…" },
  { state: "change-email-two-factor-form-error", route: CE, ready: "Enter your password to continue.", mocks: [twoFactorThen(fail(429))], act: seq(toCode, type("#ec-code", "123456"), press("Continue")), after: "Too many attempts. Please wait a while and try again." },
  { state: "change-email-sent", route: CE, ready: "Enter your password to continue.", mocks: [sentOk], act: sendLink, after: "Check your inbox" },
  { state: "change-email-sent-under-18", route: CE, ready: "Enter your password to continue.", mocks: [sentOk, getMe({ isMinor: true, dateOfBirth: "2011-05-14" })], act: sendLink, after: "Your guardian will be told about this change." },
  { state: "change-email-sent-again", route: CE, ready: "Enter your password to continue.", mocks: [sentOk], act: resend, after: "We sent the link again." },
  { state: "change-email-sent-resending", route: CE, ready: "Enter your password to continue.", init: resetSends, mocks: [sentThen(hold)], act: resend },
  { state: "change-email-sent-resend-failed", route: CE, ready: "Enter your password to continue.", init: resetSends, mocks: [sentThen(fail())], act: resend, after: /couldn’t start the email change/ },
];

// ---- change password ----
const CP = "/settings/account/change-password";
const CHANGE = "/auth/change-password";
const fillPasswords = (current: string, next: string, confirm: string) =>
  seq(type("#cpw-current", current), type("#cpw-new", next), type("#cpw-confirm", confirm), press("Save"));
const goodPasswords = fillPasswords(PASSWORD, "made-up-password-2", "made-up-password-2");
const changePassword: StateDef[] = [
  signedOut("change-password-signed-out", CP, "Log in to manage your account."),
  { state: "change-password", route: CP, ready: "Update the password you use to log in to Soccernity." },
  { state: "change-password-field-errors", route: CP, ready: "Change Password", act: fillPasswords("", "abc", "abcd"), after: "The passwords don’t match." },
  { state: "change-password-wrong-current", route: CP, ready: "Change Password", mocks: [post(CHANGE, fail(401))], act: goodPasswords, after: /That password isn’t right/ },
  { state: "change-password-saving", route: CP, ready: "Change Password", mocks: [post(CHANGE, hold)], act: goodPasswords, after: "Saving…" },
  { state: "change-password-form-error", route: CP, ready: "Change Password", mocks: [post(CHANGE, fail())], act: goodPasswords, after: /couldn’t change your password/ },
  { state: "change-password-done", route: CP, ready: "Change Password", mocks: [post(CHANGE, ok({ accessToken: jwt(ME_ID) }))], act: goodPasswords, after: "Password changed" },
];

// ---- club representation (states not in the sweep-3 list) ----
const REP = "/settings/account/club-representation";
const club = (n: number, name: string, members: number) => ({ id: `club-${n}`, name, league: `Sunday League Division ${n}`, country: "England", logoUrl: null, memberCount: members, joined: true });
const joinedClubs = (items: unknown[]) => get("/clubs/joined", ok({ items }));
// The eight states below with a "which-club" id from sweep 3 are retaken: the page now reads GET /clubs/joined.
const TWO_CLUBS = joinedClubs([club(1, "Riverside FC", 120), club(2, "Lagos Lions", 157)]);
const repBase = [TWO_CLUBS, getMe({ representedClub: { id: "club-1", name: "Riverside FC" } })];
const REP_PATCH = `/users/${ME_ID}/represented-club`;
const chooseLions = async (pg: Page) => {
  await pg.getByText("Lagos Lions", { exact: true }).click();
};
const saveRep = seq(chooseLions, press("Save represented club"));
const REP_READY = /Which club do you represent/;
const clubRep: StateDef[] = [
  { state: "which-club-do-i-represent", route: REP, ready: REP_READY, mocks: repBase },
  { state: "which-club-changed-selection", route: REP, ready: REP_READY, mocks: repBase, act: chooseLions },
  { state: "which-club-saving", route: REP, ready: REP_READY, mocks: [...repBase, patch(REP_PATCH, hold)], act: saveRep, after: "Saving…" },
  { state: "which-club-saved", route: REP, ready: REP_READY, mocks: [...repBase, patch(REP_PATCH, ok({ representedClub: { id: "club-2", name: "Lagos Lions" } }))], act: saveRep, after: "Saved. You now represent Lagos Lions." },
  { state: "which-club-save-failed", route: REP, ready: REP_READY, mocks: [...repBase, patch(REP_PATCH, { status: 500, json: {} })], act: saveRep, after: "Couldn't update your represented club (500)." },
  { state: "which-club-save-failed-network", route: REP, ready: REP_READY, mocks: [...repBase, patch(REP_PATCH, netAbort)], act: saveRep, after: "Couldn't reach the Soccernity server." },
  { state: "which-club-load-failed", route: REP, ready: "Couldn't load your clubs.", mocks: [get("/clubs/joined", fail())] },
  { state: "which-club-do-i-represent-none-joined", route: REP, ready: /You haven't joined any club pages yet/, mocks: [joinedClubs([]), getMe({ representedClub: null })] },
  signedOut("which-club-signed-out", REP, "Log in to choose your represented club."),
  { state: "which-club-loading", route: REP, ready: "Loading your clubs…", mocks: [get("/clubs/joined", hold)] },
  { state: "which-club-one-joined", route: REP, ready: /You’ve joined one club page/, mocks: [joinedClubs([club(1, "Lagos Lions", 157)])] },
  { state: "which-club-none-represented", route: REP, ready: /more than one club page/, mocks: [joinedClubs([club(1, "Riverside FC", 120), club(2, "Lagos Lions", 157)]), getMe({ representedClub: null })] },
];

// ---- deactivate ----
const DA = "/settings/account/deactivate";
const DEACT = "/auth/deactivate-account";
const toConfirm = seq(press("Continue"), see("Deactivate your account"));
const deactivateWith = seq(toConfirm, type("#deactivate-password", PASSWORD), press("Deactivate account"));
const deactivate: StateDef[] = [
  signedOut("deactivate-account-signed-out", DA, "Log in to manage your account."),
  { state: "deactivate-account-intro", route: DA, ready: "What to know" },
  { state: "deactivate-account-confirm", route: DA, ready: "What to know", act: toConfirm, after: "What happens" },
  { state: "deactivate-account-password-required", route: DA, ready: "What to know", act: seq(toConfirm, press("Deactivate account")), after: "Enter your password to confirm." },
  { state: "deactivate-account-error", route: DA, ready: "What to know", mocks: [post(DEACT, fail(403))], act: deactivateWith, after: "Couldn't deactivate your account." },
  { state: "deactivate-account-busy", route: DA, ready: "What to know", mocks: [post(DEACT, hold)], act: deactivateWith, after: "Deactivating…" },
  { state: "deactivate-account-done", route: DA, ready: "What to know", mocks: [post(DEACT, { status: 204 })], act: deactivateWith, after: /Your account has been deactivated/ },
];

// ---- delete ----
const DEL = "/settings/account/delete";
const DELETE = "/auth/delete-account";
const deleteWith = seq(type("#delete-password", PASSWORD), press("Delete account"));
const DELETES_ON = "2027-01-27T00:00:00.000Z";
const PENDING_CHILD = getMe({ isMinor: true, dateOfBirth: "2011-05-14", nextStep: "restricted_pending", guardianConsentStatus: "pending" });
const CAN_CANCEL = /Sign back in within 30 days to cancel/;
const deletion: StateDef[] = [
  signedOut("delete-account-signed-out", DEL, "Log in to manage your account."),
  { state: "delete-account", route: DEL, ready: CAN_CANCEL },
  { state: "delete-account-guardian-pending", route: DEL, ready: /Your guardian has not approved your account yet/, mocks: [PENDING_CHILD] },
  { state: "delete-account-profile-unread", route: DEL, ready: "Delete your account?", mocks: [get(`/users/${ME_ID}`, fail())] },
  { state: "delete-account-password-required", route: DEL, ready: CAN_CANCEL, act: press("Delete account"), after: "Enter your password to confirm." },
  { state: "delete-account-error", route: DEL, ready: CAN_CANCEL, mocks: [post(DELETE, fail(403))], act: deleteWith, after: "Couldn't process that request." },
  { state: "delete-account-busy", route: DEL, ready: CAN_CANCEL, mocks: [post(DELETE, hold)], act: deleteWith, after: "Processing…" },
  { state: "delete-account-done", route: DEL, ready: CAN_CANCEL, mocks: [post(DELETE, ok({ deletesOn: DELETES_ON, cancelBySignIn: true }))], act: deleteWith, after: /Taking you to the login page/ },
  { state: "delete-account-done-guardian-pending", route: DEL, ready: /Your guardian has not approved/, mocks: [PENDING_CHILD, post(DELETE, ok({ deletesOn: DELETES_ON, cancelBySignIn: false }))], act: deleteWith, after: /Taking you to the login page/ },
];

// ---- download my data ----
const DX = "/settings/privacy/download-data";
const DXR = "/users/me/data-export";
const latest = (status: string, extra: Record<string, unknown> = {}) => get(`${DXR}/latest`, ok({ status, ...extra }));
const READY = latest("ready", { id: "exp-1", requestedAt: "2026-12-27T09:00:00.000Z", expiresAt: "2027-01-03T12:00:00.000Z" });
const DOWNLOAD = `${DXR}/exp-1/download`;
const prepare = seq(type("#dex-password", PASSWORD), press("Prepare my file"));
const dxRefuse = (status: number, code: string, message = "no"): Resp => ({ status, json: { code, message } });
const stallClock = async (pg: Page) => {
  await pg.clock.install();
};
const stall = async (pg: Page) => {
  await pg.clock.runFor("02:05");
  await see(/Your file is still being prepared/)(pg);
};
let checks = 0;
const dataExport: StateDef[] = [
  signedOut("data-export-signed-out", DX, "Log in to manage your privacy settings."),
  { state: "data-export-checking", route: DX, ready: "Checking your data export…", mocks: [get(`${DXR}/latest`, hold)] },
  { state: "data-export-load-failed", route: DX, ready: /check your data export/, mocks: [get(`${DXR}/latest`, fail())] },
  { state: "data-export-form", route: DX, ready: "Enter your password to continue.", mocks: [latest("none")] },
  { state: "data-export-wrong-password", route: DX, ready: "Download my data", mocks: [latest("none"), post(DXR, dxRefuse(403, "wrong_password"))], act: prepare, after: /That password isn’t right/ },
  { state: "data-export-two-factor", route: DX, ready: "Download my data", mocks: [latest("none"), post(DXR, dxRefuse(403, "two_factor_required", "Enter your two-factor code."))], act: prepare, after: "Enter your two-factor code." },
  { state: "data-export-two-factor-typing", route: DX, ready: "Download my data", mocks: [latest("none"), post(DXR, dxRefuse(403, "two_factor_required", "Enter your two-factor code."))], act: seq(prepare, see("Enter your two-factor code."), type("#dex-code", "123456")), after: /or a backup code/ },
  { state: "data-export-submitting", route: DX, ready: "Download my data", mocks: [latest("none"), post(DXR, hold)], act: prepare, after: "Preparing…" },
  { state: "data-export-form-error", route: DX, ready: "Download my data", mocks: [latest("none"), post(DXR, fail())], act: prepare, after: /couldn’t start your data export/ },
  { state: "data-export-too-many", route: DX, ready: "Download my data", mocks: [latest("none"), post(DXR, dxRefuse(429, "too_many_requests"))], act: prepare, after: "You’ve asked too many times" },
  { state: "data-export-preparing", route: DX, ready: "Preparing your file", mocks: [latest("preparing")] },
  { state: "data-export-still-preparing", route: DX, ready: "Preparing your file", init: stallClock, mocks: [latest("preparing")], act: stall },
  {
    state: "data-export-still-preparing-checking",
    route: DX,
    ready: "Preparing your file",
    init: async (pg) => {
      checks = 0;
      await stallClock(pg);
    },
    mocks: [get(`${DXR}/latest`, () => (checks ? hold : ok({ status: "preparing" })))],
    act: seq(stall, async () => {
      checks = 1;
    }, press("Check again")),
  },
  { state: "data-export-failed", route: DX, ready: "We couldn’t prepare your file", mocks: [latest("failed")] },
  { state: "data-export-ready", route: DX, ready: "Your file is ready", mocks: [READY] },
  { state: "data-export-downloading", route: DX, ready: "Your file is ready", mocks: [READY, get(DOWNLOAD, hold)], act: press("Download file"), after: "Downloading…" },
  { state: "data-export-download-failed", route: DX, ready: "Your file is ready", mocks: [READY, get(DOWNLOAD, fail())], act: press("Download file"), after: /couldn’t download your file/ },
  { state: "data-export-expired", route: DX, ready: "Your file is ready", mocks: [READY, get(DOWNLOAD, dxRefuse(410, "data_export_expired"))], act: press("Download file"), after: /isn’t available any more/ },
];

// ---- privacy page ----
const PV = "/settings/privacy";
const userSettings = (over: Record<string, unknown> = {}) => ({ dmPermission: "everyone", mediaSensitive: false, readReceipts: true, isProfilePublic: true, ...over });
const SETTINGS = "/users/me/settings";
const getSettings = (over: Record<string, unknown> = {}) => get(SETTINGS, ok(userSettings(over)));
const MINOR = getMe({ isMinor: true, dateOfBirth: "2011-05-14", guardianContact: { label: "Guardian contact", email: "parent.sam@example.com" } });
const consent = (consentStatus: string) =>
  get("/auth/guardian-consent/status", ok({ consentStatus, guardianEmail: "parent.sam@example.com", canResend: false, consentTimestamp: null }));
const ROW_READY = "Manage who can message you directly.";
const privacy: StateDef[] = [
  signedOut("privacy-settings-signed-out", PV, "Log in to manage your privacy settings."),
  { state: "privacy-settings", route: PV, ready: ROW_READY },
  { state: "privacy-settings-loading", route: PV, ready: "Loading your settings…", mocks: [get(`/users/${ME_ID}`, hold)] },
  { state: "privacy-settings-load-failed", route: PV, ready: /load your settings\. Please try again shortly/, mocks: [get(`/users/${ME_ID}`, fail())] },
  { state: "privacy-settings-public-profile-loading", route: PV, ready: ROW_READY, mocks: [get(SETTINGS, hold)] },
  { state: "privacy-settings-public-profile-load-failed", route: PV, ready: /Couldn’t load this setting/, mocks: [get(SETTINGS, fail())] },
  { state: "privacy-settings-public-profile-off", route: PV, ready: ROW_READY, mocks: [getSettings({ isProfilePublic: false })] },
  { state: "privacy-settings-public-profile-saving", route: PV, ready: ROW_READY, mocks: [getSettings(), patch(SETTINGS, hold)], act: firstSwitch, after: "Saving…" },
  { state: "privacy-settings-public-profile-save-failed", route: PV, ready: ROW_READY, mocks: [getSettings(), patch(SETTINGS, fail())], act: firstSwitch, after: /Couldn’t save your change/ },
  { state: "privacy-settings-under-18-pending", route: PV, ready: /This section is only shown for accounts under 18/, mocks: [MINOR, consent("pending")] },
  { state: "privacy-settings-under-18-approved", route: PV, ready: /Your guardian has approved your account/, mocks: [MINOR, consent("confirmed")] },
  { state: "privacy-settings-under-18-status-failed", route: PV, ready: /load your guardian approval status/, mocks: [MINOR, get("/auth/guardian-consent/status", fail())] },
];

// ---- direct messages ----
const DM = "/settings/privacy/direct-messages";
const chooseNoOne = async (pg: Page) => {
  await pg.locator("label.pvl-option", { hasText: "No one" }).click();
};
const directMessages: StateDef[] = [
  signedOut("direct-messages-signed-out", DM, "Log in to manage your privacy settings."),
  { state: "direct-messages", route: DM, ready: "Who can message me" },
  { state: "direct-messages-loading", route: DM, ready: "Who can message me", mocks: [get(SETTINGS, hold)] },
  { state: "direct-messages-load-failed", route: DM, ready: /Couldn’t load your settings/, mocks: [get(SETTINGS, fail())] },
  { state: "direct-messages-read-receipts-off", route: DM, ready: "Who can message me", mocks: [getSettings({ readReceipts: false })] },
  { state: "direct-messages-receipts-saving", route: DM, ready: "Who can message me", mocks: [getSettings(), patch(SETTINGS, hold)], act: firstSwitch, after: "Saving…" },
  { state: "direct-messages-receipts-save-failed", route: DM, ready: "Who can message me", mocks: [getSettings(), patch(SETTINGS, fail())], act: firstSwitch, after: /Couldn’t save your change/ },
  { state: "direct-messages-no-one-selected", route: DM, ready: "Who can message me", mocks: [getSettings({ dmPermission: "none" })] },
  { state: "direct-messages-permission-saving", route: DM, ready: "Who can message me", mocks: [getSettings(), patch(SETTINGS, hold)], act: chooseNoOne },
  { state: "direct-messages-permission-save-failed", route: DM, ready: "Who can message me", mocks: [getSettings(), patch(SETTINGS, fail())], act: chooseNoOne, after: /Couldn’t save your change/ },
];

// ---- your posts ----
const YP = "/settings/privacy/your-posts";
const YP_READY = "Mark media you post as having material that may be sensitive";
const yourPosts: StateDef[] = [
  signedOut("your-posts-signed-out", YP, "Log in to manage your privacy settings."),
  { state: "your-posts-off", route: YP, ready: YP_READY },
  { state: "your-posts-on", route: YP, ready: YP_READY, mocks: [getSettings({ mediaSensitive: true })] },
  { state: "your-posts-loading", route: YP, ready: YP_READY, mocks: [get(SETTINGS, hold)] },
  { state: "your-posts-load-failed", route: YP, ready: /Couldn’t load your settings/, mocks: [get(SETTINGS, fail())] },
  { state: "your-posts-saving", route: YP, ready: YP_READY, mocks: [getSettings(), patch(SETTINGS, hold)], act: firstSwitch },
  { state: "your-posts-save-failed", route: YP, ready: YP_READY, mocks: [getSettings(), patch(SETTINGS, fail())], act: firstSwitch, after: /The setting is back to Off/ },
];

// ---- blocked users ----
const BL = "/settings/privacy/blocked";
const BLOCKS = `/users/${ME_ID}/blocks`;
const PEOPLE = [
  { id: "bu-1", publicName: "tobi_9", reason: "Kept posting the same advert under my match photos." },
  { id: "bu-2", publicName: "ada_1", reason: null },
  { id: "bu-3", publicName: "Soccernity member", reason: null },
];
const blocks = (nextCursor: string | null = null, second: Resp = ok(page([]))) =>
  get(BLOCKS, (r) => (r.url.searchParams.get("cursor") ? second : ok(page(PEOPLE, nextCursor))));
const UNBLOCK = "/users/bu-1/block";
const openUnblock = seq(press("Unblock tobi_9"), see("Unblock tobi_9?"));
const confirmUnblock = async (pg: Page) => {
  await pg.locator(".blocked-users__dialog-actions button").last().click();
};
const loadMore = async (pg: Page) => {
  await pg.getByRole("button", { name: "Load more" }).click();
};
const toTop = (pg: Page) => pg.evaluate(() => window.scrollTo(0, 0));
const blocked: StateDef[] = [
  signedOut("blocked-users-signed-out", BL, "Log in to manage blocked users."),
  { state: "blocked-users-loading", route: BL, ready: "Loading your blocked users…", mocks: [get(BLOCKS, hold)] },
  { state: "blocked-users-load-failed", route: BL, ready: /Couldn't load your blocked users/, mocks: [get(BLOCKS, { status: 500, json: {} })] },
  { state: "blocked-users-empty", route: BL, ready: "No blocked users", mocks: [get(BLOCKS, ok(page([])))] },
  { state: "blocked-users-list", route: BL, ready: "tobi_9", mocks: [blocks()] },
  { state: "blocked-users-load-more", route: BL, ready: "Load more", mocks: [blocks("c1")] },
  { state: "blocked-users-load-more-loading", route: BL, ready: "Load more", mocks: [blocks("c1", hold)], act: seq(loadMore, async (pg) => { await pg.getByRole("button", { name: "Load more" }).waitFor({ state: "hidden" }); await toTop(pg); }) },
  { state: "blocked-users-load-more-failed", route: BL, ready: "Load more", mocks: [blocks("c1", { status: 500, json: {} })], act: seq(loadMore, see(/Couldn't load your blocked users/), toTop) },
  { state: "blocked-users-unblock-dialog", route: BL, ready: "tobi_9", mocks: [blocks()], act: openUnblock, viewportOnly: true, keepFocus: true },
  { state: "blocked-users-unblock-busy", route: BL, ready: "tobi_9", mocks: [blocks(), del(UNBLOCK, hold)], act: seq(openUnblock, confirmUnblock), after: "Unblocking…", viewportOnly: true },
  { state: "blocked-users-unblock-error", route: BL, ready: "tobi_9", mocks: [blocks(), del(UNBLOCK, fail(500, "Something went wrong. Please try again."))], act: seq(openUnblock, confirmUnblock), after: "Something went wrong. Please try again.", viewportOnly: true },
];

// ---- two-factor ----
const TF = "/settings/security/two-factor";
const status = (enabled: boolean, backupCodesRemaining = 0) => get("/auth/two-factor/status", ok({ enabled, backupCodesRemaining }));
const START = "/auth/two-factor/enrol/start";
const CONFIRM = "/auth/two-factor/enrol/confirm";
const REGEN = "/auth/two-factor/backup-codes/regenerate";
const DISABLE = "/auth/two-factor/disable";
const SECRET = "MADEUPKEYMADEUPKEY234567";
const started = post(START, ok({ secret: SECRET, otpauthUri: `otpauth://totp/Soccernity:sam%40example.com?secret=${SECRET}&issuer=Soccernity` }));
const CODES = ["a1b2c3d4e5", "f6g7h8j9k2", "m3n4p5q6r7", "s8t9u2v3w4", "x5y6z7a8b9", "c2d3e4f5g6", "h7j8k9m2n3", "p4q5r6s7t8", "u9v2w3x4y5", "z6a7b8c9d2"];
const confirmed = post(CONFIRM, ok({ backupCodes: CODES }));
const wrongPassword = (path: string) => post(path, { status: 401, json: { message: "no", code: "two_factor_incorrect_password" } });
const withPassword = (submit: string) => seq(type("#tf-password", PASSWORD), press(submit));
const turnOn = press("Turn on");
const toScan = seq(turnOn, withPassword("Continue"), see("Scan the QR code"));
const toEnter = seq(toScan, press("Continue"), see("Enter the 6-digit code"));
const enterCode = async (pg: Page) => {
  await pg.getByLabel("Digit 1 of 6").fill("123456");
};
const toCodes = seq(toEnter, enterCode, press("Turn on two-factor authentication"), see("Save your backup codes"));
const stubClipboard = async (pg: Page) => {
  await pg.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.resolve() } });
  });
};
const OFF_READY = "Authenticator app";
const openTurnOff = seq(press("Turn off"), see("Turning this off makes your account less secure."));
const openRegen = seq(press("Get new backup codes"), see("Your old backup codes stop working when you get new ones."));
const twoFactor: StateDef[] = [
  signedOut("two-factor-settings-signed-out", TF, "Log in to manage two-factor authentication."),
  { state: "two-factor-settings-loading", route: TF, ready: "Loading your two-factor settings…", mocks: [get("/auth/two-factor/status", hold)] },
  { state: "two-factor-settings-load-failed", route: TF, ready: /load your two-factor settings\./, mocks: [get("/auth/two-factor/status", fail())] },
  { state: "two-factor-settings-off", route: TF, ready: OFF_READY, mocks: [status(false)] },
  { state: "two-factor-settings-on", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8)] },
  { state: "two-factor-settings-start-password", route: TF, ready: OFF_READY, mocks: [status(false)], act: seq(turnOn, see("Enter your password to confirm.")) },
  { state: "two-factor-settings-start-busy", route: TF, ready: OFF_READY, mocks: [status(false), post(START, hold)], act: seq(turnOn, withPassword("Continue")), after: "Starting…" },
  { state: "two-factor-settings-start-wrong-password", route: TF, ready: OFF_READY, mocks: [status(false), wrongPassword(START)], act: seq(turnOn, withPassword("Continue")), after: "That password is incorrect." },
  { state: "two-factor-settings-scan", route: TF, ready: OFF_READY, mocks: [status(false), started], act: toScan },
  { state: "two-factor-settings-setup-key", route: TF, ready: OFF_READY, mocks: [status(false), started], act: seq(toScan, press("Can’t scan? ›", false)), after: "Enter the setup key" },
  { state: "two-factor-settings-setup-key-copied", route: TF, ready: OFF_READY, init: stubClipboard, mocks: [status(false), started], act: seq(toScan, press("Can’t scan? ›", false), press("Copy key")), after: "Key copied." },
  { state: "two-factor-settings-enter-code", route: TF, ready: OFF_READY, mocks: [status(false), started], act: toEnter },
  { state: "two-factor-settings-enter-code-checking", route: TF, ready: OFF_READY, mocks: [status(false), started, post(CONFIRM, hold)], act: seq(toEnter, enterCode, press("Turn on two-factor authentication")), after: "Turning on…" },
  { state: "two-factor-settings-enter-code-wrong", route: TF, ready: OFF_READY, mocks: [status(false), started, post(CONFIRM, { status: 401, json: { code: "two_factor_invalid_code" } })], act: seq(toEnter, enterCode, press("Turn on two-factor authentication")), after: /That code didn’t work/ },
  { state: "two-factor-settings-setup-expired", route: TF, ready: OFF_READY, mocks: [status(false), started, post(CONFIRM, { status: 400, json: { code: "two_factor_no_pending_enrolment" } })], act: seq(toEnter, enterCode, press("Turn on two-factor authentication")), after: "This setup has expired. Start again." },
  { state: "two-factor-settings-backup-codes", route: TF, ready: OFF_READY, mocks: [status(false), started, confirmed], act: toCodes },
  { state: "two-factor-settings-backup-codes-copied", route: TF, ready: OFF_READY, init: stubClipboard, mocks: [status(false), started, confirmed], act: seq(toCodes, press("Copy codes"), see("Codes copied."), toTop) },
  { state: "two-factor-settings-success", route: TF, ready: OFF_READY, mocks: [status(false), started, confirmed], act: seq(toCodes, press("I’ve saved my codes")), after: "Two-factor authentication is on" },
  { state: "two-factor-settings-turn-off-password", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8)], act: openTurnOff },
  { state: "two-factor-settings-turn-off-busy", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8), post(DISABLE, hold)], act: seq(openTurnOff, withPassword("Turn off two-factor authentication")), after: "Checking…" },
  { state: "two-factor-settings-turn-off-wrong-password", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8), wrongPassword(DISABLE)], act: seq(openTurnOff, withPassword("Turn off two-factor authentication")), after: "That password is incorrect." },
  { state: "two-factor-settings-turned-off", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8), post(DISABLE, { status: 204 })], act: seq(openTurnOff, withPassword("Turn off two-factor authentication")), after: "Two-factor authentication is off." },
  { state: "two-factor-settings-new-codes-password", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8)], act: openRegen },
  { state: "two-factor-settings-new-codes-busy", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8), post(REGEN, hold)], act: seq(openRegen, withPassword("Get new backup codes")), after: "Checking…" },
  { state: "two-factor-settings-new-codes-wrong-password", route: TF, ready: "8 backup codes left.", mocks: [status(true, 8), wrongPassword(REGEN)], act: seq(openRegen, withPassword("Get new backup codes")), after: "That password is incorrect." },
];

// ---- notification filters ----
const NF = "/settings/notifications/filters";
const notif = (over: Record<string, boolean> = {}) => ({ qualityFilter: false, muteNonFollowing: false, muteNonFollowers: false, muteNewAccounts: false, ...over });
const getNotif = (over: Record<string, boolean> = {}) => get("/notification-settings", ok(notif(over)));
const patchNotif = (reply: Resp) => patch("/notification-settings", reply);
const filters: StateDef[] = [
  signedOut("notification-filters-signed-out", NF, "Log in to manage your notification filters."),
  { state: "notification-filters-loading", route: NF, ready: "Loading your settings…", mocks: [get("/notification-settings", hold)] },
  { state: "notification-filters-load-failed", route: NF, ready: /Couldn’t load your settings/, mocks: [get("/notification-settings", fail())] },
  { state: "notification-filters-off", route: NF, ready: "Quality filter", mocks: [getNotif()] },
  { state: "notification-filters-on", route: NF, ready: "Quality filter", mocks: [getNotif({ qualityFilter: true })] },
  { state: "notification-filters-saving", route: NF, ready: "Quality filter", mocks: [getNotif(), patchNotif(hold)], act: firstSwitch, after: "Saving…" },
  { state: "notification-filters-save-failed", route: NF, ready: "Quality filter", mocks: [getNotif(), patchNotif(fail())], act: firstSwitch, after: /Couldn’t save that change/ },
];

// ---- muted accounts (states not in the sweep-3 list, plus the empty one) ----
const MU = "/settings/notifications/muted-accounts";
const MUTES = `/users/${ME_ID}/mutes`;
const MUTED = ["tobi_9", "ada_1", "kemi_gk"].map((n, i) => ({ id: `mu-${i + 1}`, publicName: n }));
const mutes = get(MUTES, ok(page(MUTED)));
const unmuteFirst = press("Unmute tobi_9");
const muted: StateDef[] = [
  signedOut("muted-accounts-signed-out", MU, "Log in to manage muted accounts."),
  { state: "muted-accounts-empty", route: MU, ready: "You haven’t muted anyone.", mocks: [getNotif(), get(MUTES, ok(page([])))] },
  { state: "muted-accounts-list", route: MU, ready: "tobi_9", mocks: [getNotif(), mutes] },
  { state: "muted-accounts-list-loading", route: MU, ready: "Loading the people you’ve muted…", mocks: [getNotif(), get(MUTES, hold)] },
  { state: "muted-accounts-list-load-failed", route: MU, ready: /Couldn’t load the people you’ve muted/, mocks: [getNotif(), get(MUTES, fail())] },
  { state: "muted-accounts-saving", route: MU, ready: "tobi_9", mocks: [getNotif(), mutes, patchNotif(hold)], act: firstSwitch, after: "Saving…" },
  { state: "muted-accounts-save-failed", route: MU, ready: "tobi_9", mocks: [getNotif(), mutes, patchNotif(fail())], act: firstSwitch, after: /Couldn’t save that change/ },
  { state: "muted-accounts-unmuting", route: MU, ready: "tobi_9", mocks: [getNotif(), mutes, del("/users/mu-1/mute", hold)], act: unmuteFirst },
  { state: "muted-accounts-unmute-failed", route: MU, ready: "tobi_9", mocks: [getNotif(), mutes, del("/users/mu-1/mute", fail())], act: unmuteFirst, after: /Couldn’t unmute tobi_9/ },
];

// ---- push notifications ----
const PN = "/settings/notifications/push";
const PUSH = "/notification-settings/push";
const SUB = `${PUSH}/subscription`;
interface Browser {
  permission?: "default" | "granted" | "denied";
  answer?: "default" | "granted" | "denied";
  subscribed?: boolean;
  unsubscribeFails?: boolean;
}
/** Headless Chromium has no push service: the three browser objects the page reads are stood in. */
const pushBrowser = (o: Browser) => async (pg: Page) => {
  await pg.addInitScript((c: Browser) => {
    const Notif = function () {};
    Object.assign(Notif, { permission: c.permission ?? "default", requestPermission: () => Promise.resolve(c.answer ?? "granted") });
    const sub = {
      endpoint: "https://push.example.com/made-up",
      toJSON: () => ({ endpoint: "https://push.example.com/made-up", keys: { p256dh: "made-up-key", auth: "made-up-auth" } }),
      unsubscribe: () => (c.unsubscribeFails ? Promise.reject(new Error("no")) : Promise.resolve(true)),
    };
    const reg = { pushManager: { getSubscription: () => Promise.resolve(c.subscribed ? sub : null), subscribe: () => Promise.resolve(sub) } };
    Object.defineProperty(window, "Notification", { configurable: true, value: Notif });
    Object.defineProperty(window, "PushManager", { configurable: true, value: function () {} });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistration: () => Promise.resolve(reg), register: () => Promise.resolve(reg), ready: Promise.resolve(reg), addEventListener() {} },
    });
  }, o);
};
const available = get(PUSH, ok({ available: true, publicKey: "BMadeUpPublicKey" }));
const PUSH_READY = "Turn on push notifications";
const push: StateDef[] = [
  signedOut("push-notifications-signed-out", PN, "Log in to manage push notifications."),
  { state: "push-notifications-loading", route: PN, ready: "Loading your settings…", init: pushBrowser({}), mocks: [get(PUSH, hold)] },
  { state: "push-notifications-load-failed", route: PN, ready: /Couldn’t load your settings/, init: pushBrowser({}), mocks: [get(PUSH, fail())] },
  { state: "push-notifications-not-supported", route: PN, ready: /can’t receive push notifications/, init: pushBrowser({}), mocks: [get(PUSH, ok({ available: false }))] },
  { state: "push-notifications-blocked", route: PN, ready: /Notifications are blocked in this browser/, init: pushBrowser({ permission: "denied" }), mocks: [available] },
  { state: "push-notifications-off", route: PN, ready: PUSH_READY, init: pushBrowser({}), mocks: [available] },
  { state: "push-notifications-on", route: PN, ready: PUSH_READY, init: pushBrowser({ permission: "granted", subscribed: true }), mocks: [available] },
  { state: "push-notifications-turning-on", route: PN, ready: PUSH_READY, init: pushBrowser({}), mocks: [available, post(SUB, hold)], act: firstSwitch, after: "Turning on…" },
  { state: "push-notifications-turning-off", route: PN, ready: PUSH_READY, init: pushBrowser({ permission: "granted", subscribed: true }), mocks: [available, del(SUB, hold)], act: firstSwitch, after: "Turning off…" },
  { state: "push-notifications-not-allowed", route: PN, ready: PUSH_READY, init: pushBrowser({ answer: "default" }), mocks: [available], act: firstSwitch, after: /so push is still off/ },
  { state: "push-notifications-turn-on-failed", route: PN, ready: PUSH_READY, init: pushBrowser({}), mocks: [available, post(SUB, netAbort)], act: firstSwitch, after: /Couldn’t turn on push notifications/ },
  { state: "push-notifications-turn-off-failed", route: PN, ready: PUSH_READY, init: pushBrowser({ permission: "granted", subscribed: true, unsubscribeFails: true }), mocks: [available], act: firstSwitch, after: /Couldn’t turn off push notifications/ },
];

const groups: Array<[string, StateDef[]]> = [
  ["hubs", hubs],
  ["accessibility", a11y],
  ["account-information", accountInfo],
  ["change-email", changeEmail],
  ["change-password", changePassword],
  ["club-representation", clubRep],
  ["deactivate", deactivate],
  ["delete", deletion],
  ["data-export", dataExport],
  ["privacy", privacy],
  ["direct-messages", directMessages],
  ["your-posts", yourPosts],
  ["blocked-users", blocked],
  ["two-factor", twoFactor],
  ["notification-filters", filters],
  ["muted-accounts", muted],
  ["push", push],
];

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

// SWEEP_GROUP=<name> narrows a run to one page group (the whole list is longer than one command may run).
const only = process.env.SWEEP_GROUP?.split(",");
(ENABLED ? describe : describe.skip)("FA-1 settings", () => {
  for (const [name, defs] of groups.filter(([n]) => !only || only.includes(n))) {
    it(`takes the ${name} states`, () => runAll(defs), 3600000);
  }
});
