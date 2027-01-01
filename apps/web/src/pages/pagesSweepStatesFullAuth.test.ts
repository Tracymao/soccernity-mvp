// @vitest-environment node
/* global Buffer */
import { crc32, deflateSync } from "node:zlib";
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
  jwt,
  ME,
  ME_ID,
  SIGNED_OUT,
  type Page,
  type Mock,
  type Resp,
  type StateDef,
} from "./pagesSweepStatesFullHarness";

// FA-1: sign in, sign up, account recovery, guardian consent and emailed-link states with no picture before.
// Run (from apps/web, dev server on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullAuth.test.ts
// Every name, address and code here is made up.

type Act = (pg: Page) => Promise<void>;

const seq =
  (...acts: Act[]): Act =>
  async (pg) => {
    for (const a of acts) await a(pg);
  };
const click =
  (name: string | RegExp): Act =>
  async (pg) => {
    await pg.getByRole("button", { name, exact: true }).first().click();
  };
const fill =
  (selector: string, value: string): Act =>
  async (pg) => {
    await pg.locator(selector).first().fill(value);
  };
const fillLabel =
  (label: string, value: string): Act =>
  async (pg) => {
    await pg.getByLabel(label, { exact: true }).fill(value);
  };
const waitText =
  (text: string | RegExp): Act =>
  async (pg) => {
    await pg.getByText(text).first().waitFor({ state: "visible", timeout: 15000 });
  };
const pause =
  (ms: number): Act =>
  async (pg) => {
    await pg.waitForTimeout(ms);
  };
/** A spinner state: its label is screen-reader only and fades in. */
const spinner = pause(600);

/** Router state on arrival (the app reads history.state.usr). */
const arriveWith = (usr: Record<string, unknown>) => async (pg: Page) => {
  await pg.addInitScript((u: Record<string, unknown>) => {
    window.history.replaceState({ usr: u, key: "sweep", idx: 0 }, "");
  }, usr);
};

// ---- fixtures ----
const session = (nextStep: string, over: Record<string, unknown> = {}): Resp =>
  ok({
    accessToken: jwt(ME_ID),
    accessTokenExpiresIn: 900,
    refreshTokenExpiresAt: "2027-01-28T10:00:00.000Z",
    user: { id: ME_ID, email: "sam@example.com", displayName: "Sam Okafor", role: "player", nextStep },
    ...over,
  });
const EMAIL = "sam@example.com";
const PASSWORD = "correct horse battery";

const typeLogin = seq(fill("#login-email", EMAIL), fill("#login-password", PASSWORD));
const submitLogin = seq(typeLogin, click("Log in"));

// ---- two-factor ----
const CHALLENGE = post("/auth/login", ok({ twoFactorRequired: true, challengeToken: "challenge-example" }));
const toCodeStep = seq(submitLogin, waitText("Enter the 6-digit code"));
const typeCode = fillLabel("Digit 1 of 6", "482913");
const toBackup = seq(toCodeStep, click("Use a backup code instead"), waitText("Enter a backup code"));
const toRecovery = seq(toCodeStep, click("Lost your device and backup codes?"), waitText("Confirm it’s you"));
const sendRecovery = seq(toRecovery, fill("#tf-recovery-password", PASSWORD), click("Continue"));
const RECOVERY_REQUEST = "/auth/two-factor/recovery/request";
const audience = (a: string) => post(RECOVERY_REQUEST, ok({ audience: a }));

const tf = (state: string, ready: string, act: Act, extra: Mock[] = [], more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/login",
  ready: "Welcome Back",
  mocks: [SIGNED_OUT, CHALLENGE, ...extra],
  act,
  after: ready,
  ...more,
});

/** Lets the 60-second resend wait be skipped. */
const fakeClock = async (pg: Page) => {
  await pg.clock.install();
};
const skipWait: Act = async (pg) => {
  await pg.clock.runFor(61000);
};
/** First POST succeeds, the second (Send again) answers `then`. */
const recoveryThen = (then: Resp): Mock => {
  const seen = new Map<string, number>();
  return post(RECOVERY_REQUEST, () => {
    const n = (seen.get("n") ?? 0) + 1;
    seen.set("n", n);
    // one request per width: odd = first send, even = "Send again"
    return n % 2 === 1 ? ok({ audience: "account" }) : then;
  });
};

// ---- recovery link pages ----
const LINK = "/auth/two-factor/recovery/link";
const adultLink = (state = "valid") => post(LINK, ok({ state, kind: "adult" }));
const guardianLink = (state = "valid") =>
  post(LINK, ok({ state, kind: "guardian", minor: { publicName: "tobi_a" }, requestedAt: "2026-12-20T09:30:00.000Z" }));
const CONFIRM_OK = post(
  "/auth/two-factor/recovery/confirm",
  ok({ state: "waiting", executeAt: "2026-12-29T09:30:00.000Z", cancelToken: "cancel-example" }),
);
const rec = (state: string, page: "confirm" | "cancel" | "guardian", ready: string | RegExp, mocks: Mock[], more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: `/two-factor-recovery/${page}#token=example-token`,
  ready,
  mocks: [SIGNED_OUT, ...mocks],
  ...more,
});

// ---- signup ----
const ageGate = (year: string, country = "GB"): Act =>
  seq(
    fillLabel("Day of birth", "14"),
    fillLabel("Month of birth", "05"),
    fillLabel("Year of birth", year),
    async (pg) => {
      await pg.locator("#age-gate-country").selectOption(country);
    },
    click("Continue"),
  );
const toGuardian = seq(ageGate("2012"), waitText("Ask a parent or guardian to approve your account"));
const toRegister = seq(ageGate("1998"), waitText("Create your Soccernity account."));
const guardianFill = seq(fill("#guardian-name", "Funmi Adeyemi"), fill("#guardian-email", "funmi@example.com"));
const relationship =
  (value: string): Act =>
  async (pg) => {
    await pg.locator("#guardian-relationship").selectOption(value);
  };
const registerFill = seq(
  fillLabel("First name", "Sam"),
  fillLabel("Last name", "Okafor"),
  fill("#register-email", EMAIL),
  fill("#register-password", PASSWORD),
);
const signup = (state: string, after: string | RegExp | undefined, act: Act | undefined, more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/signup",
  ready: "Date of birth and country",
  mocks: [SIGNED_OUT],
  act,
  after,
  ...more,
});

// ---- create profile ----
const CP_USER = {
  ...ME,
  nextStep: "create_profile",
  profileComplete: false,
  username: "sam_okafor",
  bio: null,
  preferredClub: null,
  preferredClubPage: null,
  representedClub: null,
};
const cpUser = (over: Record<string, unknown> = {}) => get(`/users/${ME_ID}`, ok({ ...CP_USER, ...over }));
const PIC = (status: string, over: Record<string, unknown> = {}) => ({ url: "http://localhost:3000/img/avatar.png", status, ...over });
const clubs = [
  { id: "club-1", name: "Riverside FC", league: "Sunday League", country: "England", logoUrl: null, memberCount: 24, joined: false },
  { id: "club-2", name: "Lagos Lions", league: "City League", country: "Nigeria", logoUrl: null, memberCount: 41, joined: false },
  { id: "club-3", name: "Harbour Rovers", league: null, country: null, logoUrl: null, memberCount: 1, joined: false },
];
const clubList = (reply: Resp = ok({ items: clubs, nextCursor: null })) => get("/clubs", reply);

function png(w: number, h: number): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const stripe = Math.floor((x + y) / 80) % 2 === 0;
      const i = y * (w * 3 + 1) + 1 + x * 3;
      raw[i] = stripe ? 0x7b : 0x28;
      raw[i + 1] = stripe ? 0xb9 : 0x2e;
      raw[i + 2] = stripe ? 0x29 : 0x65;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const pickFile =
  (kind: "avatar" | "cover", w: number, h: number, name = "training.png"): Act =>
  async (pg) => {
    await pg.locator(`.profile-image--${kind} input[type=file]`).setInputFiles({ name, mimeType: "image/png", buffer: png(w, h) });
  };
const AVATAR_URL = `/users/${ME_ID}/avatar`;
const cp = (state: string, after: string | RegExp | undefined, mocks: Mock[], act?: Act, more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/create-profile",
  ready: "Create your profile",
  mocks,
  act: act ? seq(pause(400), act) : undefined,
  after,
  ...more,
});
const openClubs = click("Choose a club");

// ---- guardian consent: the young person's own pages ----
const minor = get(
  `/users/${ME_ID}`,
  ok({ ...ME, displayName: "Tobi Adeyemi", username: "tobi_a", publicName: "tobi_a", isMinor: true, dateOfBirth: "2012-05-14", nextStep: "restricted_pending", guardianConsentStatus: "pending" }),
);
const consent = (over: Record<string, unknown> = {}): Mock =>
  get(
    "/auth/guardian-consent/status",
    ok({ consentStatus: "pending", guardianEmail: "funmi@example.com", canResend: true, consentTimestamp: null, guardianFirstName: "Funmi", lastDecisionAt: null, ...over }),
  );
const DECLINED = { consentStatus: "declined", lastDecisionAt: "2026-12-18T10:00:00.000Z" };
const RESEND = "/auth/guardian-consent/resend-request";
const REOPEN = "/auth/guardian-consent/reopen";
const CHANGE = "/auth/guardian-consent/change-guardian-email";
const gc = (state: string, ready: string | RegExp, mocks: Mock[], more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/guardian-consent",
  ready,
  mocks: [minor, ...mocks],
  ...more,
});
const cge = (state: string, ready: string | RegExp, mocks: Mock[], more: Partial<StateDef> = {}): StateDef => ({
  ...gc(state, ready, mocks, more),
  route: "/guardian-consent/change-email",
});
const cgeFill = seq(fill("#cge-name", "Femi Adeyemi"), fill("#cge-email", "femi@example.com"), async (pg) => {
  await pg.locator("#cge-relationship").selectOption("Parent");
});

// ---- guardian consent: the guardian's pages ----
const SUMMARY = {
  minorName: "Tobi Adeyemi",
  dateOfBirth: "2012-05-14",
  guardianName: "Funmi Adeyemi",
  guardianRelationship: "Parent",
  requestedAt: "2026-12-26T10:00:00.000Z",
  expiresAt: "2026-12-29T10:00:00.000Z",
  incorrectDetailsReported: false,
  notices: { guardianEmailShownOnMinorProfile: true, photoAndUsernameVisibleToOthers: true },
};
const summary = (over: Record<string, unknown> = {}) => get("/auth/guardian-consent/request-summary", ok({ ...SUMMARY, ...over }));
const noCard = post("/auth/guardian-consent/verification", ok({ cardRequired: false, cardVerified: false }));
const needCard = post("/auth/guardian-consent/verification", ok({ cardRequired: true, cardVerified: false }));
const GRANT = "/auth/guardian-consent";
const DECLINE = "/auth/guardian-consent/decline";
const REPORT = "/auth/guardian-consent/report-incorrect-details";
const agree: Act = async (pg) => {
  await pg.locator("#consent-confirm-checkbox").check();
};
const guardian = (state: string, ready: string | RegExp, mocks: Mock[], more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/guardian-consent/confirm#token=example-token",
  ready: "I do not consent",
  mocks: [SIGNED_OUT, ...mocks, summary(), noCard],
  after: ready,
  ...more,
});

/** A stand-in for Stripe's script: the card fields are a labelled placeholder box. */
const fakeStripe = (outcome: "hold" | "error" | "ok") => async (pg: Page) => {
  // Passed as an argument so that the stub script below stays a fixed string.
  await pg.addInitScript((o: string) => {
    (window as unknown as { __sweepStripeOutcome: string }).__sweepStripeOutcome = o;
  }, outcome);
  await pg.route("https://js.stripe.com/**", (route: any) => // eslint-disable-line @typescript-eslint/no-explicit-any
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `window.Stripe=function(){var el={mount:function(n){var t=typeof n==="string"?document.querySelector(n):n;t.innerHTML='<div style="border:1px dashed #888;border-radius:8px;padding:34px 16px;text-align:center;color:#666;margin:8px 0 16px">Stripe card fields (placeholder)</div>';},on:function(){},off:function(){},destroy:function(){},update:function(){}};return{elements:function(){return{create:function(){return el},getElement:function(){return el},update:function(){},on:function(){},off:function(){}}},createToken:function(){},createPaymentMethod:function(){},confirmCardPayment:function(){},confirmPayment:function(){var m=window.__sweepStripeOutcome;if(m==="hold")return new Promise(function(){});if(m==="error")return Promise.resolve({error:{message:"Your card was declined."}});return Promise.resolve({});},_registerWrapper:function(){},registerAppInfo:function(){}};};window.Stripe.version="basil";`,
    }),
  );
};
const INTENT = post("/auth/guardian-consent/card/intent", ok({ publishableKey: "pk_test_example", clientSecret: "pi_example_secret_example" }));
const toCardForm = seq(click("Verify with a card"), waitText("Verify with this card"), waitText("Stripe card fields (placeholder)"));
const card = (state: string, ready: string | RegExp, mocks: Mock[], act: Act, stripe: "hold" | "error" | "ok" = "hold"): StateDef => ({
  state,
  route: "/guardian-consent/confirm#token=example-token",
  ready: "One more step",
  mocks: [SIGNED_OUT, summary(), needCard, ...mocks],
  act,
  after: ready,
  init: fakeStripe(stripe),
});

// ---- reinstate and withdraw ----
const R_CHECK = "/auth/guardian-consent/reinstate/check";
const R_REQUEST = "/auth/guardian-consent/reinstate/request";
const reinstate = (state: string, ready: string | RegExp, mocks: Mock[], more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/guardian-consent/reinstate#token=example-token",
  ready,
  mocks: [SIGNED_OUT, ...mocks],
  ...more,
});
const reinstateForm = (state: string, ready: string | RegExp, mocks: Mock[], act?: Act): StateDef => ({
  state,
  route: "/guardian-consent/reinstate",
  ready: "Send reinstatement link",
  mocks: [SIGNED_OUT, ...mocks],
  act,
  after: act ? ready : undefined,
});
const R_READY = post(R_CHECK, ok({ state: "ready" }));
const reinstateConsent = (state: string, ready: string | RegExp, mocks: Mock[], act?: Act): StateDef =>
  reinstate(state, "I do not consent", [R_READY, ...mocks, summary(), noCard], { act, after: act ? ready : undefined });
const R_SEND = seq(fill("#gr-email", "tobi@example.com"), click("Send reinstatement link"));

const W_REQUEST = "/auth/guardian-consent/withdraw/request";
const W_DO = "/auth/guardian-consent/withdraw";
const withdraw = (state: string, ready: string | RegExp, mocks: Mock[], act: Act): StateDef => ({
  state,
  route: "/guardian-consent/withdraw",
  ready: "Send withdrawal link",
  mocks: [SIGNED_OUT, ...mocks],
  act,
  after: ready,
});
const withdrawCode = (state: string, ready: string | RegExp | undefined, mocks: Mock[], act?: Act): StateDef => ({
  state,
  route: "/guardian-consent/withdraw#token=example-code",
  ready: "Confirm withdrawing consent",
  mocks: [SIGNED_OUT, ...mocks],
  act,
  after: ready,
});
const W_SEND = seq(fill("#gw-email", "tobi@example.com"), click("Send withdrawal link"));

const VERIFY = "/auth/verify-email";
const verify = (state: string, ready: string | RegExp, reply: Resp, more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/verify-email#token=example-token",
  ready,
  mocks: [SIGNED_OUT, post(VERIFY, reply)],
  ...more,
});
const UNVERIFIED = get(`/users/${ME_ID}`, ok({ ...ME, nextStep: "verify_email", verificationStatus: "unverified" }));
const RESEND_V = "/auth/resend-verification-email";
const prompt = (state: string, ready: string | RegExp, mocks: Mock[], act?: Act): StateDef => ({
  state,
  route: "/verify-email/prompt",
  ready: "Verify your email to continue",
  mocks: [UNVERIFIED, ...mocks],
  act,
  after: act ? ready : undefined,
});
const resendVerify = click("Resend verification email");

const forgot = (state: string, ready: string | RegExp, reply: Resp): StateDef => ({
  state,
  route: "/forgot-password",
  ready: "Forgot your password?",
  mocks: [SIGNED_OUT, post("/auth/forgot-password", reply)],
  act: seq(fill("input[name=email]", EMAIL), click("Send reset link")),
  after: ready,
});
const resetFill = (a = PASSWORD, b = PASSWORD): Act => seq(fill("input[name=password]", a), fill("input[name=confirmPassword]", b), click("Reset password"));
const reset = (state: string, ready: string | RegExp, reply: Resp, act: Act): StateDef => ({
  state,
  route: "/reset-password?token=example-token",
  ready: "Choose a new secure password.",
  mocks: [SIGNED_OUT, post("/auth/reset-password", reply)],
  act,
  after: ready,
});

// ---- inactive account ----
const DEACTIVATED = post("/auth/login", { status: 401, json: { message: "deactivated", code: "account_deactivated" } });
const toInactive = seq(submitLogin, waitText("Your Soccernity account is currently inactive."));
const toDelete = seq(toInactive, click("Delete account"), waitText("Delete your account?"));
const doDelete = seq(toDelete, fill("#inactive-delete-password", PASSWORD), click("Delete account"));
const REACTIVATE = "/auth/reactivate-account";
const DELETE_INACTIVE = "/auth/delete-inactive-account";
const inactive = (state: string, ready: string | RegExp, mocks: Mock[], act: Act): StateDef => ({
  state,
  route: "/login",
  ready: "Welcome Back",
  mocks: [SIGNED_OUT, DEACTIVATED, ...mocks],
  act,
  after: ready,
});

const defs: StateDef[] = [
  // ---- shell ----
  {
    state: "auth-chrome-skip-link",
    route: "/login",
    ready: "Welcome Back",
    mocks: [SIGNED_OUT],
    act: async (pg) => {
      await pg.keyboard.press("Tab");
    },
    keepFocus: true,
    viewportOnly: true,
  },
  {
    state: "auth-chrome-deletion-cancelled-banner",
    route: "/login",
    ready: "Welcome Back",
    mocks: [SIGNED_OUT, post("/auth/login", session("create_profile", { deletionCancelled: true })), cpUser()],
    act: submitLogin,
    after: "Welcome back. Your account deletion is cancelled",
  },

  // ---- log in ----
  { state: "login-default", route: "/login", ready: "Welcome Back", mocks: [SIGNED_OUT] },
  {
    state: "login-stay-signed-in-checked",
    route: "/login",
    ready: "Welcome Back",
    mocks: [SIGNED_OUT],
    act: seq(typeLogin, async (pg) => {
      await pg.getByRole("checkbox").check();
    }),
  },
  { state: "login-error-missing-fields", route: "/login", ready: "Welcome Back", mocks: [SIGNED_OUT], act: click("Log in"), after: "Enter both your email and password." },
  { state: "login-error-wrong-password", route: "/login", ready: "Welcome Back", mocks: [SIGNED_OUT, post("/auth/login", fail(401))], act: submitLogin, after: "That email and password don't match." },
  { state: "login-submitting", route: "/login", ready: "Welcome Back", mocks: [SIGNED_OUT, post("/auth/login", hold)], act: submitLogin, after: "Logging in…" },
  { state: "login-deletion-requested-note", route: "/login", ready: "Sign in before then to cancel it.", mocks: [SIGNED_OUT], init: arriveWith({ deletionRequested: true, cancelBySignIn: true }) },
  { state: "login-sign-in-to-reactivate-note", route: "/account/inactive", ready: "Sign in again to reactivate your account.", mocks: [SIGNED_OUT] },

  // ---- two-factor step ----
  tf("two-factor-code-empty", "Use a backup code instead", toCodeStep),
  tf("two-factor-code-filled", "Continue", seq(toCodeStep, typeCode)),
  tf("two-factor-code-checking", "Checking…", seq(toCodeStep, typeCode, click("Continue")), [post("/auth/login/two-factor", hold)]),
  tf("two-factor-code-error", "That code didn’t work. Check your authenticator app", seq(toCodeStep, typeCode, click("Continue")), [post("/auth/login/two-factor", fail(401))]),
  tf("two-factor-code-recovery-pending", "A recovery request is waiting", toCodeStep, [], {
    mocks: [SIGNED_OUT, post("/auth/login", ok({ twoFactorRequired: true, challengeToken: "challenge-example", recoveryPending: true }))],
  }),
  tf("two-factor-backup-code", "Each backup code works once.", toBackup),
  tf("two-factor-backup-code-filled", "Each backup code works once.", seq(toBackup, fill("#tf-backup-code", "EXAMPLE-CODE"))),
  tf("two-factor-backup-code-error", "Check your backup code and try again.", seq(toBackup, fill("#tf-backup-code", "EXAMPLE-CODE"), click("Continue")), [post("/auth/login/two-factor", fail(401))]),
  tf("two-factor-recovery-request-form", "We’ll email you a link to continue.", toRecovery),
  tf("two-factor-recovery-request-error", "Enter your email and password.", seq(toRecovery, click("Continue"))),
  tf("two-factor-recovery-request-too-many", "Please wait a while before trying again.", sendRecovery, [post(RECOVERY_REQUEST, fail(429))]),
  tf("two-factor-recovery-request-sending", "Sending…", sendRecovery, [post(RECOVERY_REQUEST, hold)]),
  tf("two-factor-recovery-request-sent", "Send again in", sendRecovery, [audience("account")]),
  tf("two-factor-recovery-request-sent-can-resend", "Send again", seq(sendRecovery, waitText("Send again in"), skipWait), [audience("account")], { init: fakeClock }),
  tf("two-factor-recovery-request-resending", "Send again", seq(sendRecovery, waitText("Send again in"), skipWait, click("Send again")), [recoveryThen(hold)], { init: fakeClock }),
  tf("two-factor-recovery-request-limit-reached", "You’ve asked for too many emails", seq(sendRecovery, waitText("Send again in"), skipWait, click("Send again")), [recoveryThen(fail(429))], { init: fakeClock }),
  tf("two-factor-recovery-request-resend-error", "That didn’t work.", seq(sendRecovery, waitText("Send again in"), skipWait, click("Send again")), [recoveryThen(fail(500))], { init: fakeClock }),
  tf("two-factor-recovery-request-guardian", "We’ve asked your guardian", sendRecovery, [audience("guardian")]),
  tf("two-factor-recovery-request-no-guardian", "We can’t send this request yet", sendRecovery, [audience("no_guardian")]),

  // ---- recovery links ----
  rec("two-factor-recovery-confirm-loading", "confirm", "Loading…", [post(LINK, hold)], { act: spinner }),
  rec("two-factor-recovery-confirm", "confirm", "Remove two-factor from your account?", [adultLink()]),
  rec("two-factor-recovery-confirm-busy", "confirm", "Remove two-factor from your account?", [adultLink(), post("/auth/two-factor/recovery/confirm", hold)], { act: click("Confirm"), after: "Confirming…" }),
  rec("two-factor-recovery-confirm-error", "confirm", "Remove two-factor from your account?", [adultLink(), post("/auth/two-factor/recovery/confirm", fail())], { act: click("Confirm"), after: "Something went wrong. Please try again." }),
  rec("two-factor-recovery-confirm-load-error", "confirm", "Couldn’t load this page.", [post(LINK, fail())]),
  rec("two-factor-recovery-waiting", "confirm", "Remove two-factor from your account?", [adultLink(), CONFIRM_OK], { act: click("Confirm"), after: "Your request has started" }),
  rec("two-factor-recovery-cancel-ask", "confirm", "Remove two-factor from your account?", [adultLink(), CONFIRM_OK], { act: seq(click("Confirm"), click("Cancel this request")), after: "Cancel this recovery request?" }),
  rec("two-factor-recovery-cancel-ask-busy", "confirm", "Remove two-factor from your account?", [adultLink(), CONFIRM_OK, post("/auth/two-factor/recovery/cancel", hold)], { act: seq(click("Confirm"), click("Cancel this request"), click("Cancel the request")), after: "Cancelling…" }),
  rec("two-factor-recovery-cancel-ask-error", "confirm", "Remove two-factor from your account?", [adultLink(), CONFIRM_OK, post("/auth/two-factor/recovery/cancel", fail())], { act: seq(click("Confirm"), click("Cancel this request"), click("Cancel the request")), after: "Something went wrong. Please try again." }),
  rec("two-factor-recovery-cancelled", "confirm", "Remove two-factor from your account?", [adultLink()], { act: click("This wasn’t me"), after: "Request cancelled" }),
  rec("two-factor-recovery-cancel-page", "cancel", "Cancel this recovery request?", []),
  rec("two-factor-recovery-link-expired", "confirm", "This link has expired", [adultLink("expired")]),
  rec("two-factor-recovery-link-used", "confirm", "This link has already been used", [adultLink("used")]),
  rec("two-factor-recovery-link-invalid", "confirm", "This link isn’t valid", [adultLink("invalid")]),
  rec("two-factor-recovery-guardian", "guardian", "Approve removing two-factor?", [guardianLink()]),
  rec("two-factor-recovery-guardian-busy", "guardian", "Approve removing two-factor?", [guardianLink(), post("/auth/two-factor/recovery/guardian/approve", hold)], { act: click("Approve"), after: "Working…" }),
  rec("two-factor-recovery-guardian-error", "guardian", "Approve removing two-factor?", [guardianLink(), post("/auth/two-factor/recovery/guardian/approve", fail())], { act: click("Approve"), after: "Something went wrong. Please try again." }),
  rec("two-factor-recovery-guardian-approved", "guardian", "Approve removing two-factor?", [guardianLink(), post("/auth/two-factor/recovery/guardian/approve", ok({ state: "done" }))], { act: click("Approve"), after: "Request approved" }),
  rec("two-factor-recovery-guardian-declined", "guardian", "Approve removing two-factor?", [guardianLink(), post("/auth/two-factor/recovery/guardian/decline", ok({ state: "declined" }))], { act: click("I didn’t expect this"), after: "Request declined" }),
  rec("two-factor-recovery-guardian-link-expired", "guardian", "This link has expired", [guardianLink("expired")]),
  rec("two-factor-recovery-guardian-link-used", "guardian", "This link has already been used", [guardianLink("used")]),

  // ---- sign up ----
  signup("signup-age-gate", undefined, undefined),
  signup("signup-age-gate-error", "Enter a valid date of birth.", click("Continue")),
  signup("signup-age-gate-under-minimum", "Soccernity isn’t for you just yet", ageGate("2023")),
  signup("signup-guardian-details", "Ask a parent or guardian to approve your account", toGuardian),
  signup("signup-guardian-details-error", "Enter your guardian's full name.", seq(toGuardian, click("Continue"))),
  signup("signup-guardian-details-other", "For example: aunt, older sister, family friend.", seq(toGuardian, guardianFill, relationship("Other"))),
  signup("signup-guardian-details-other-error", "Use letters, spaces, hyphens and apostrophes only.", seq(toGuardian, guardianFill, relationship("Other"), fill("#guardian-relationship-other", "Aunt 2"), click("Continue"))),
  signup("signup-register", "Create your Soccernity account.", toRegister),
  signup("signup-register-invite", "You've been invited to join Soccernity.", toRegister, {
    route: "/signup?invite=example-invite",
    mocks: [SIGNED_OUT, get("/auth/invitations/preview", ok({ email: "new.player@example.com" }))],
  }),
  signup("signup-register-invite-expired", "This invitation link has expired.", toRegister, {
    route: "/signup?invite=example-old",
    mocks: [SIGNED_OUT, get("/auth/invitations/preview", fail(404))],
  }),
  signup("signup-register-error", "Enter your full name.", seq(toRegister, click("Create account"))),
  signup("signup-register-submitting", "Creating account…", seq(toRegister, registerFill, click("Create account")), { mocks: [SIGNED_OUT, post("/auth/register", hold)] }),

  // ---- verify email prompt ----
  { state: "verify-email-prompt-signup", route: "/verify-email/prompt", ready: "Check your email", mocks: [SIGNED_OUT], init: arriveWith({ email: EMAIL }) },
  prompt("verify-email-prompt-signed-in", "", []),
  {
    state: "verify-email-prompt-no-address",
    route: "/verify-email/prompt",
    ready: "We sent you a verification link.",
    mocks: [get(`/users/${ME_ID}`, fail())],
  },
  prompt("verify-email-prompt-resend-sending", "Resend verification email", [post(RESEND_V, hold)], resendVerify),
  prompt("verify-email-prompt-resend-sent", "a new verification link has been sent.", [post(RESEND_V, ok({ message: "ok" }))], resendVerify),
  prompt("verify-email-prompt-resend-error", "Too many requests. Please try again in a little while.", [post(RESEND_V, fail(429))], resendVerify),

  // ---- verify email link ----
  verify("verify-email-verifying", "Verifying your email…", hold),
  verify("verify-email-signup-confirmed", "Your email is confirmed", ok({ nextStep: "sign_in" })),
  verify("verify-email-signup-confirmed-club-unavailable", "The club you picked", ok({ nextStep: "sign_in", clubUnavailable: true })),
  verify("verify-email-verified", "Email verified", ok({ guardianConsentStatus: "not_required" })),
  verify("verify-email-pending-consent", "Email verified, approval still pending", ok({ guardianConsentStatus: "pending" })),
  verify("verify-email-invalid", "This verification link is no longer valid", fail(400)),
  { state: "verify-email-missing-token", route: "/verify-email", ready: "This link is missing its verification token", mocks: [SIGNED_OUT] },

  // ---- forgot and reset password ----
  { state: "forgot-password-default", route: "/forgot-password", ready: "Forgot your password?", mocks: [SIGNED_OUT] },
  forgot("forgot-password-submitting", "Sending…", hold),
  forgot("forgot-password-submitted", "Check your email", ok({ message: "ok" })),
  forgot("forgot-password-error", "Something went wrong sending that.", fail()),
  { state: "reset-password-default", route: "/reset-password?token=example-token", ready: "Choose a new secure password.", mocks: [SIGNED_OUT] },
  { state: "reset-password-missing-token", route: "/reset-password", ready: "This reset link is missing or invalid.", mocks: [SIGNED_OUT] },
  reset("reset-password-validation-error", "Passwords do not match.", ok({ message: "ok" }), resetFill(PASSWORD, "something else")),
  reset("reset-password-submitting", "Reset password", hold, seq(resetFill(), pause(300))),
  reset("reset-password-success", "Your password has been reset.", ok({ message: "ok" }), resetFill()),
  reset("reset-password-error", "We couldn't reset your password with that link.", fail(400), resetFill()),

  // ---- continue ----
  { state: "continue-loading", route: "/continue", ready: "Loading…", mocks: [get(`/users/${ME_ID}`, hold)], act: spinner },
  { state: "continue-error", route: "/continue", ready: "Couldn’t work out where to send you next.", mocks: [get(`/users/${ME_ID}`, fail())] },

  // ---- inactive account ----
  inactive("inactive-account-choices", "Activate account", [], toInactive),
  inactive("inactive-account-activating", "Activating…", [post(REACTIVATE, hold)], seq(toInactive, click("Activate account"))),
  inactive("inactive-account-choices-error", "We couldn't reactivate this account.", [post(REACTIVATE, fail(401))], seq(toInactive, click("Activate account"))),
  inactive("inactive-account-delete-confirm", "Enter your password to confirm", [], toDelete),
  inactive("inactive-account-delete-error", "That password is incorrect.", [post(DELETE_INACTIVE, fail(401))], doDelete),
  inactive("inactive-account-delete-processing", "Processing…", [post(DELETE_INACTIVE, hold)], doDelete),
  inactive("inactive-account-deleted", "Your request has been received.", [post(DELETE_INACTIVE, ok({ cancelBySignIn: true }))], doDelete),

  // ---- invitation opt-out ----
  { state: "opt-out-checking", route: "/invitations/opt-out?token=example-token", ready: "Stop invitations from Soccernity?", mocks: [SIGNED_OUT, get("/auth/invitations/opt-out", hold)] },
  {
    state: "opt-out-busy",
    route: "/invitations/opt-out?token=example-token",
    ready: "Stop invitations",
    mocks: [SIGNED_OUT, get("/auth/invitations/opt-out", ok({})), post("/auth/invitations/opt-out", hold)],
    act: click("Stop invitations"),
    after: "Saving...",
  },

  // ---- guardian consent status (the young person) ----
  { state: "guardian-consent-status-signed-out", route: "/guardian-consent", ready: "Log in to see your guardian consent status.", mocks: [SIGNED_OUT] },
  gc("guardian-consent-status-loading", "Loading your account status…", [get("/auth/guardian-consent/status", hold)], { act: spinner }),
  gc("guardian-consent-status-not-a-minor", "This page only applies to accounts registered as under 18.", [get("/auth/guardian-consent/status", fail(404))]),
  gc("guardian-consent-status-load-error", "Couldn’t load your guardian consent status.", [get("/auth/guardian-consent/status", fail())]),
  gc("guardian-consent-pending", "Your account is waiting for approval", [consent()]),
  gc("guardian-consent-pending-resending", "Your account is waiting for approval", [consent(), post(RESEND, hold)], { act: click("Resend approval request"), after: "Sending…" }),
  gc("guardian-consent-pending-resend-error", "Your account is waiting for approval", [consent(), post(RESEND, fail())], { act: click("Resend approval request"), after: "Couldn’t send that just now." }),
  gc("guardian-consent-resent", "Your account is waiting for approval", [consent(), post(RESEND, ok({ message: "ok" }))], { act: click("Resend approval request"), after: "New request sent" }),
  gc("guardian-consent-approved", "Your account is approved", [consent({ consentStatus: "confirmed", canResend: false, consentTimestamp: "2026-12-20T10:00:00.000Z", lastDecisionAt: "2026-12-20T10:00:00.000Z" })]),
  gc("guardian-consent-declined", "hasn’t approved your account", [consent(DECLINED)]),
  gc("guardian-consent-declined-resending", "hasn’t approved your account", [consent(DECLINED), post(REOPEN, hold)], { act: click("Resend approval request"), after: "Sending…" }),
  gc("guardian-consent-declined-resend-error", "hasn’t approved your account", [consent(DECLINED), post(REOPEN, fail())], { act: click("Resend approval request"), after: "Couldn’t send that just now." }),
  gc("guardian-consent-declined-cannot-resend", "hasn’t approved your account", [consent({ ...DECLINED, canResend: false })]),

  // ---- change guardian email ----
  { state: "change-guardian-email-signed-out", route: "/guardian-consent/change-email", ready: "Log in to change your guardian’s email.", mocks: [SIGNED_OUT] },
  cge("change-guardian-email-loading", "Loading your account status…", [get("/auth/guardian-consent/status", hold)], { act: spinner }),
  cge("change-guardian-email-not-a-minor", "This only applies to accounts registered as under 18.", [get("/auth/guardian-consent/status", fail(404))]),
  cge("change-guardian-email-load-error", "Couldn’t load your guardian consent status.", [get("/auth/guardian-consent/status", fail())]),
  cge("change-guardian-email-unavailable", "so their email can no longer be changed here.", [consent({ consentStatus: "confirmed" })]),
  cge("change-guardian-email-form", "Current guardian email", [consent()]),
  cge("change-guardian-email-other", "Current guardian email", [consent()], {
    act: seq(cgeFill, async (pg) => {
      await pg.locator("#cge-relationship").selectOption("Other");
    }),
    after: "For example: aunt, older sister, family friend.",
  }),
  cge("change-guardian-email-error", "Current guardian email", [consent()], { act: click("Send new request"), after: "Enter your guardian's full name." }),
  cge("change-guardian-email-other-error", "Current guardian email", [consent()], {
    act: seq(cgeFill, async (pg) => {
      await pg.locator("#cge-relationship").selectOption("Other");
    }, fill("#cge-relationship-other", "Aunt 2"), click("Send new request")),
    after: "Use letters, spaces, hyphens and apostrophes only.",
  }),
  cge("change-guardian-email-sending", "Current guardian email", [consent(), post(CHANGE, hold)], { act: seq(cgeFill, click("Send new request")), after: "Sending…" }),

  // ---- guardian confirm page ----
  { state: "guardian-confirm-missing-token", route: "/guardian-consent/confirm", ready: "This link is missing its approval token.", mocks: [SIGNED_OUT] },
  guardian("guardian-confirm-form", "About this request", []),
  guardian("guardian-confirm-form-no-summary", "You were named as the parent or guardian", [get("/auth/guardian-consent/request-summary", fail())]),
  guardian("guardian-confirm-form-checked", "About this request", [], { act: agree }),
  guardian("guardian-confirm-submitting", "Submitting…", [post(GRANT, hold)], { act: seq(agree, click("I consent")) }),
  guardian("guardian-confirm-error", "Couldn't reach the Soccernity server.", [post(GRANT, { abort: true })], { act: seq(agree, click("I consent")) }),
  guardian("guardian-confirm-report-sending", "Report incorrect details", [post(REPORT, hold)], { act: seq(click("Report incorrect details"), pause(300)) }),
  guardian("guardian-confirm-on-hold", "Approval is on hold", [post(REPORT, ok({ message: "ok" }))], { act: click("Report incorrect details") }),
  guardian("guardian-confirm-report-error", "Couldn't reach the Soccernity server.", [post(REPORT, { abort: true })], { act: click("Report incorrect details") }),
  {
    state: "guardian-confirm-link-unusable",
    route: "/guardian-consent/confirm#token=example-old",
    ready: "This approval link can’t be used",
    mocks: [SIGNED_OUT, get("/auth/guardian-consent/request-summary", fail(400, "Invalid or expired consent token")), noCard],
  },
  guardian("guardian-confirm-approved", "Thank you, Tobi can continue", [post(GRANT, ok({ message: "ok" }))], { act: seq(agree, click("I consent")) }),
  guardian("guardian-confirm-declined", "Your decision has been recorded", [post(DECLINE, ok({ message: "ok" }))], { act: click("I do not consent") }),

  // ---- card check ----
  card("guardian-confirm-card-needed", "Verify with a card", [], pause(100)),
  card("guardian-confirm-card-starting", "Starting…", [post("/auth/guardian-consent/card/intent", hold)], click("Verify with a card")),
  card("guardian-confirm-card-start-error", "Card verification isn't available right now.", [post("/auth/guardian-consent/card/intent", fail(503))], click("Verify with a card")),
  card("guardian-confirm-card-form", "Verify with this card", [INTENT], toCardForm),
  card("guardian-confirm-card-verifying", "Verifying…", [INTENT], seq(toCardForm, click("Verify with this card"))),
  card("guardian-confirm-card-error", "Your card was declined.", [INTENT], seq(toCardForm, click("Verify with this card")), "error"),
  card("guardian-confirm-card-done", "Card verification complete.", [INTENT, post("/auth/guardian-consent/card/complete", ok({ cardRequired: true, cardVerified: true }))], seq(toCardForm, click("Verify with this card")), "ok"),

  // ---- reinstate ----
  reinstateForm("guardian-reinstate-request-form", "", []),
  reinstateForm("guardian-reinstate-request-error", "Enter the email address of the Soccernity account.", [], click("Send reinstatement link")),
  reinstateForm("guardian-reinstate-request-sending", "Sending…", [post(R_REQUEST, hold)], R_SEND),
  reinstateForm("guardian-reinstate-request-sent", "Check the guardian’s inbox", [post(R_REQUEST, ok({ message: "ok" }))], R_SEND),
  reinstate("guardian-reinstate-checking", "Checking your link…", [post(R_CHECK, hold)], { act: spinner }),
  reinstate("guardian-reinstate-check-error", "We couldn’t check this link", [post(R_CHECK, fail())]),
  reinstate("guardian-reinstate-window-closed", "This account can’t be reinstated", [post(R_CHECK, ok({ state: "window_closed" }))]),
  reinstate("guardian-reinstate-link-unusable", "This link can’t be used", [post(R_CHECK, ok({ state: "expired" }))]),
  reinstateConsent("guardian-reinstate-consent-screen", "", []),
  reinstateConsent("guardian-reinstate-done", "Account reinstated", [post(GRANT, ok({ message: "ok" }))], seq(agree, click("I consent"))),
  reinstateConsent("guardian-reinstate-not-given", "You have not given consent", [post(DECLINE, ok({ message: "ok" }))], click("I do not consent")),

  // ---- withdraw ----
  { state: "guardian-withdraw-request", route: "/guardian-consent/withdraw", ready: "Send withdrawal link", mocks: [SIGNED_OUT] },
  withdraw("guardian-withdraw-request-error", "Enter the email address of the Soccernity account.", [], click("Send withdrawal link")),
  withdraw("guardian-withdraw-request-sending", "Sending…", [post(W_REQUEST, hold)], W_SEND),
  withdraw("guardian-withdraw-sent", "Check the guardian’s inbox", [post(W_REQUEST, ok({ message: "ok" }))], W_SEND),
  withdraw("guardian-withdraw-throttled", "Too many attempts", [post(W_REQUEST, fail(429))], W_SEND),
  withdrawCode("guardian-withdraw-confirm", undefined, []),
  withdrawCode("guardian-withdraw-confirm-error", "Paste the withdrawal code from the email.", [], seq(fill("#gw-code", ""), click("Withdraw consent"))),
  withdrawCode("guardian-withdraw-confirm-busy", "Withdrawing…", [post(W_DO, hold)], click("Withdraw consent")),
  withdrawCode("guardian-withdraw-success", "Consent withdrawn", [post(W_DO, ok({ message: "ok" }))], click("Withdraw consent")),
  withdrawCode("guardian-withdraw-invalid", "This withdrawal link can’t be used", [post(W_DO, fail(400))], click("Withdraw consent")),

  // ---- email change link ----
  { state: "email-change-confirm-working", route: "/email-change/confirm?token=example-token", ready: "Confirming your new email address…", mocks: [SIGNED_OUT, post("/auth/email-change/confirm", hold)] },
  { state: "email-change-confirm-verified", route: "/email-change/confirm?token=example-token", ready: "Your email is changed", mocks: [SIGNED_OUT, post("/auth/email-change/confirm", ok({}))] },
  { state: "email-change-confirm-error", route: "/email-change/confirm?token=example-token", ready: "We couldn’t confirm your email", mocks: [SIGNED_OUT, post("/auth/email-change/confirm", fail())] },
  {
    state: "email-change-confirm-expired",
    route: "/email-change/confirm?token=example-old",
    ready: "This link has expired",
    mocks: [SIGNED_OUT, post("/auth/email-change/confirm", { status: 400, json: { message: "no", code: "email_change_link_invalid" } })],
  },

  // ---- club picker (not in sweep 3) ----
  {
    state: "club-picker-load-more-error",
    route: "/signup/clubs",
    ready: "Riverside FC",
    mocks: [get("/clubs", (r) => (r.url.searchParams.get("cursor") ? fail(500, "Couldn't load more clubs.") : ok({ items: clubs, nextCursor: "c1" })))],
    act: click("Load more"),
    after: "Try again",
  },

  // ---- create profile ----
  cp("create-profile-default", undefined, [cpUser()]),
  cp("create-profile-error", "Username must be 3-30 characters", [cpUser()], seq(fill("#create-profile-username", "ab"), click("Continue"))),
  cp("create-profile-saving", "Saving…", [cpUser(), patch(`/users/${ME_ID}`, hold)], click("Continue")),
  cp("create-profile-image-uploading", "training.png", [cpUser(), post(AVATAR_URL, hold)], pickFile("avatar", 300, 300)),
  cp("create-profile-image-pending", "Remove picture", [cpUser({ avatar: PIC("pending") })]),
  cp("create-profile-image-rejected", "This picture wasn’t approved.", [cpUser({ avatar: PIC("rejected", { rejectionReason: "The picture shows other people." }) })]),
  cp("create-profile-image-error", "Try again", [cpUser(), post(AVATAR_URL, { status: 415, json: {} })], pickFile("avatar", 300, 300)),
  cp("create-profile-image-session-ended", "Your session ended", [cpUser(), post(AVATAR_URL, fail(401))], pickFile("avatar", 300, 300)),
  cp("create-profile-image-uploads-off", "Uploads aren’t available right now.", [cpUser(), post(AVATAR_URL, { status: 403, json: { message: "off", code: "media_uploads_disabled" } })], pickFile("avatar", 300, 300)),
  cp("create-profile-image-remove-confirm", "Remove this picture?", [cpUser({ avatar: PIC("approved") })], click("Remove picture")),
  cp("create-profile-image-removing", "Removing…", [cpUser({ avatar: PIC("approved") }), del(AVATAR_URL, hold)], seq(click("Remove picture"), click("Remove picture"))),
  cp("create-profile-cover-crop", "Crop your cover photo", [cpUser()], seq(pickFile("cover", 1600, 600), waitText("Cropped preview"), pause(600)), { viewportOnly: true }),
  cp("create-profile-club-picker-open", "Harbour Rovers", [cpUser(), clubList()], openClubs),
  cp("create-profile-club-picker-loading", "Cancel", [cpUser(), clubList(hold)], seq(openClubs, spinner)),
  cp("create-profile-club-picker-error", "Try again", [cpUser(), clubList(fail(500, "Couldn't load clubs."))], openClubs),
  cp("create-profile-club-picker-empty", "No clubs available yet.", [cpUser(), clubList(ok({ items: [], nextCursor: null }))], openClubs),
  cp(
    "create-profile-club-picker-no-match",
    "No clubs match that search.",
    [cpUser(), get("/clubs", (r) => ok({ items: r.url.searchParams.get("q") ? [] : clubs, nextCursor: null }))],
    seq(openClubs, waitText("Harbour Rovers"), fill("input.preferred-club__search", "zzzz")),
  ),
  cp(
    "create-profile-club-picker-load-more-loading",
    "Loading…",
    [cpUser(), get("/clubs", (r) => (r.url.searchParams.get("cursor") ? hold : ok({ items: clubs, nextCursor: "c1" })))],
    seq(openClubs, click("Load more")),
  ),
  cp("create-profile-club-chosen", "Change", [cpUser({ preferredClubPage: { id: "club-2", name: "Lagos Lions", logoUrl: null } })]),
  cp("create-profile-club-legacy", "Choose your club from the list instead.", [cpUser({ preferredClub: "Old Town Athletic" })]),
];

/**
 * A full-page picture of a scrolled page draws fixed things at the scroll offset, which brings the off-screen
 * skip link into view. So the link is hidden unless it has keyboard focus, and the page goes back to the top.
 */
const tidy = (d: StateDef): StateDef => ({
  ...d,
  init: async (pg) => {
    await d.init?.(pg);
    await pg.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = ".sn-skip-link:not(:focus-visible){visibility:hidden}";
        document.head.appendChild(style);
      });
    });
  },
  act:
    d.act &&
    seq(d.act, async (pg) => {
      await pg.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    }),
});

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});
(ENABLED ? describe : describe.skip)("FA-1 auth", () => {
  it("takes the states", () => runAll(defs.map(tidy)), 3600000);
});
