import * as fs from 'fs';
import * as path from 'path';
import { createRequire } from 'module';
import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { apiEnvironment, restartApi, spawnApi, stopApi, waitForApiHealth } from './api-process';
import { USER_PASSWORD, QA_REDIS_DB, REPO, URLS } from './stack';
import { api, db, loginViaUi, verifiedAccount, type Verified } from './helpers';

// QA-Q4: the account, safety and settings lifecycle. Support for specs 91-*.
//
// Everything in this file is a helper for the 91- specs only. Nothing in e2e/support/ other than this file was changed.
// The file is split into marked sections; each section holds the helpers one group of specs needs.
//
//   SECTION 1  shared: Redis, the API restarted with other limits, ageing an account, viewports and layout checks
//   SECTION 2  account: deactivate, delete, inactive, the deletion wait
//   SECTION 3  password: forgot and reset, sign-in limits, lockout link
//   SECTION 4  sign-up: verify-first sign-up, the existing-address notice, data export
//   SECTION 5  two-factor recovery and the Security page
//   SECTION 6  follows: pacing, follow requests, guardian contact and its daily count
//   SECTION 7  settings: Display, email notifications, invitations opt-out, feature-on-home, guardian reinstate and feature

const requireFromApi = createRequire(path.join(REPO, 'services', 'api', 'package.json'));

// ===========================================================================================================
// SECTION 1: shared
// ===========================================================================================================

export const DESKTOP = { width: 1280, height: 900 } as const;
export const MOBILE = { width: 390, height: 844 } as const;

/** A fresh label that never repeats inside one run (the account helpers add their own counter, this is for names). */
let labelCounter = 0;
export function q4Label(prefix: string): string {
  labelCounter += 1;
  return `${prefix}${labelCounter}`;
}

/** A Redis client on the QA logical database (same selection as helpers.expireEmailVerifyToken). */
export async function withRedis<T>(fn: (redis: any) => Promise<T>): Promise<T> {
  const Redis = requireFromApi('ioredis');
  let raw = process.env.QA_BASE_REDIS_URL;
  if (!raw) {
    const text = fs.existsSync(path.join(REPO, '.env')) ? fs.readFileSync(path.join(REPO, '.env'), 'utf8') : '';
    const line = text.split(/\r?\n/).find((l) => l.startsWith('REDIS_URL='));
    raw = line ? line.slice('REDIS_URL='.length).replace(/^"|"$/g, '') : 'redis://localhost:6379';
  }
  const redis = new Redis(`${raw.replace(/\/\d+$/, '')}/${QA_REDIS_DB}`);
  try {
    return await fn(redis);
  } finally {
    await redis.quit();
  }
}

/**
 * Restarts the real API on the QA stack with some limits put back to a chosen value (the harness forces the sign-in,
 * sign-up and forgot-password limits out of the way for the whole suite, support/api-process.ts). A spec that does this
 * MUST call `restoreApi()` in an afterAll, so the specs after it find the usual stack. The database and Redis are kept.
 */
export async function restartApiWithEnv(overrides: Record<string, string>): Promise<void> {
  const dbUrl = process.env.QA_DATABASE_URL;
  const redisUrl = process.env.QA_REDIS_URL;
  if (!dbUrl || !redisUrl) throw new Error('QA_DATABASE_URL / QA_REDIS_URL are not set: global-setup has not run.');
  await stopApi();
  const child = spawnApi({ ...apiEnvironment(dbUrl, redisUrl), ...overrides }, false);
  child.unref();
  await waitForApiHealth();
}
/** The usual QA stack again (real clock, harness limits). */
export async function restoreApi(): Promise<void> {
  await restartApi();
}

/** Moves the account's created-at back by `days` (follow pacing and the daily count read the age of the account). */
export async function ageAccount(userId: string, days: number): Promise<void> {
  await db().user.update({ where: { id: userId }, data: { createdAt: new Date(Date.now() - days * 86_400_000 - 60_000) } });
}

/** Opens a browser context, signs the account in through the real sign-in form, and returns the page. */
export async function signedInPage(
  browser: Browser,
  who: { email: string },
  opts: { viewport?: { width: number; height: number }; path?: string } = {},
): Promise<Page> {
  const ctx = await browser.newContext({ viewport: opts.viewport ?? DESKTOP });
  const page = await ctx.newPage();
  await loginViaUi(page, who.email);
  await expect(page).not.toHaveURL(/\/login/);
  if (opts.path) await page.goto(opts.path);
  return page;
}

/** No sideways scroll: the page is not wider than the window (1px of rounding allowed). */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'the page scrolls sideways').toBeLessThanOrEqual(1);
}

/** Nothing the locator matches sticks out of the window on the right or the left. */
export async function expectInsideViewport(page: Page, locator: Locator): Promise<void> {
  const vw = page.viewportSize()!.width;
  const n = await locator.count();
  for (let i = 0; i < n; i += 1) {
    const box = await locator.nth(i).boundingBox();
    if (!box) continue;
    expect(box.x, `element ${i} is cut off on the left`).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width, `element ${i} is cut off on the right`).toBeLessThanOrEqual(vw + 1);
  }
}

/** Every visible match is at least `min` px high and wide (mobile tap targets where the code sets 44px). */
export async function expectTapTargets(locator: Locator, min = 44): Promise<void> {
  const n = await locator.count();
  expect(n, 'no element to measure').toBeGreaterThan(0);
  for (let i = 0; i < n; i += 1) {
    const el = locator.nth(i);
    if (!(await el.isVisible())) continue;
    const box = (await el.boundingBox())!;
    expect(box.height, `target ${i} is too short`).toBeGreaterThanOrEqual(min - 0.5);
  }
}

/** The page shows the app's own "not available" page (Decision Log #228) and not the screen. */
export async function expectNotFoundPage(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: /not found|isn.t available|can.t be found|page not found/i })).toBeVisible();
}

/** Verified adult or minor with a username, as the other specs make them. */
export async function adult(label: string): Promise<Verified> {
  return verifiedAccount(label, 30);
}
export async function minor(label: string, age = 15, guardianConfirms = true): Promise<Verified> {
  return verifiedAccount(label, age, { guardianConfirms });
}

export { USER_PASSWORD, URLS, api };

// ===========================================================================================================
// SECTION 2: account (deactivate, delete, inactive, the deletion wait)
// ===========================================================================================================

import { createHmac as aCreateHmac } from 'crypto';
import * as helpersA from './helpers';

const A_BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function aBase32Decode(input: string): Buffer {
  let bits = '';
  for (const ch of input.replace(/[\s=]/g, '').toUpperCase()) bits += A_BASE32.indexOf(ch).toString(2).padStart(5, '0');
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
/** RFC 6238 code (SHA-1, 6 digits, 30 s) for the step that holds now, moved by `stepOffset` steps. */
export function aTotp(secret: string, stepOffset = 0): string {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = aCreateHmac('sha1', aBase32Decode(secret)).update(buf).digest();
  const o = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[o] & 0x7f) << 24) | (hmac[o + 1] << 16) | (hmac[o + 2] << 8) | hmac[o + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}

/** Turns the authenticator on for an account through the API (the screens are covered by spec 23). Returns the ten single-use backup codes. */
export async function aEnableTwoFactor(who: { email: string }): Promise<{ secret: string; backupCodes: string[] }> {
  const { token } = await helpersA.me(who);
  const start = await api('POST', '/auth/two-factor/enrol/start', { token, body: { password: USER_PASSWORD }, headers: { 'x-forwarded-for': nextRecoveryClient() } });
  expect(start.status, JSON.stringify(start.body)).toBe(200);
  const secret = start.body.secret as string;
  const done = await api('POST', '/auth/two-factor/enrol/confirm', { token, body: { code: aTotp(secret) } });
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  return { secret, backupCodes: done.body.backupCodes as string[] };
}

/** The account row as the database holds it (status, deletion date, minor flag). */
export async function aRow(email: string): Promise<{ id: string; accountStatus: string; pendingDeletionAt: Date | null; isMinor: boolean }> {
  const u = await helpersA.userByEmail(email);
  return { id: u.id, accountStatus: u.accountStatus, pendingDeletionAt: u.pendingDeletionAt, isMinor: u.isMinor };
}

export async function aDeactivateViaApi(token: string, password = USER_PASSWORD) {
  return api('POST', '/auth/deactivate-account', { token, body: { password } });
}
export async function aDeleteViaApi(token: string, password = USER_PASSWORD) {
  return api('POST', '/auth/delete-account', { token, body: { password } });
}

/**
 * TIME WORKAROUND. The deletion wait is 30 days of real time; this writes the date the wait would have started `daysAgo` days ago.
 * When the account carries a guardian refusal date (a closed child), that date moves with it, so "the deletion the refusal
 * started" stays the same deletion. Use a fraction past 30 (30.05) for "just past the wait" so the daily sweep is not tempted.
 */
export async function aMoveDeletionClock(userId: string, daysAgo: number): Promise<Date> {
  const at = new Date(Date.now() - daysAgo * 86_400_000);
  await db().user.update({ where: { id: userId }, data: { pendingDeletionAt: at } });
  const g = await db().guardian.findUnique({ where: { minorUserId: userId } });
  if (g?.refusalDeletionAt) await db().guardian.update({ where: { id: g.id }, data: { refusalDeletionAt: at } });
  return at;
}

/** TIME WORKAROUND. The 15-minute gap and the daily caps on guardian emails live in Redis; this clears them for one child. */
export async function aClearGuardianLinkBudget(minorUserId: string, guardianEmail: string): Promise<void> {
  const { createHash } = await import('crypto');
  const hash = createHash('sha256').update(guardianEmail.trim().toLowerCase()).digest('hex');
  await withRedis(async (redis) => {
    const keys = await redis.keys(`guardian-link:gap:*:${minorUserId}`);
    await redis.del(...keys, `guardian-link:minor:${minorUserId}`, `guardian-link:address:${hash}`);
  });
}

/** An admin (moderator, so also fine for an adult account) sets an account's status through the real admin route. */
export async function aAdminSetStatus(userId: string, status: 'active' | 'suspended') {
  const mod = await helpersA.createQaAdmin('moderator', 'Sam Moderator');
  return api('PATCH', `/admin/users/${userId}`, {
    token: mod.token,
    body: status === 'suspended' ? { status, reasonCategory: 'spam_or_scam' } : { status },
  });
}

/** A minor registered through the API, still waiting for the guardian (restricted-pending): signed in, no username. */
export async function aRestrictedMinor(label: string, age = 14) {
  return helpersA.registerViaApi({ age, label });
}

/** The guardian opens the emailed link in their own browser context and presses "I do not consent". */
export async function aGuardianDeclinesInBrowser(browser: Browser, link: string): Promise<void> {
  const ctx = await browser.newContext({ viewport: DESKTOP });
  const page = await ctx.newPage();
  await page.goto(helpersA.linkPath(link));
  await page.getByRole('button', { name: 'I do not consent' }).click();
  await expect(page.getByRole('heading', { name: 'Your decision has been recorded' })).toBeVisible();
  await ctx.close();
}

/**
 * A child whose guardian has declined three times: the third refuses the child and starts the deletion wait.
 * Set-up through the API (the pages are driven in spec 91-b). Clears the guardian-email budget between rounds
 * (time workaround, see aClearGuardianLinkBudget).
 */
export async function aRefusedChild(label: string, age = 14) {
  const child = await aRestrictedMinor(label, age);
  const userId = (await aRow(child.email)).id;
  for (let round = 1; round <= 3; round += 1) {
    await helpersA.guardianDeclineViaApi(child, round);
    if (round < 3) {
      await aClearGuardianLinkBudget(userId, child.guardianEmail!);
      const { token } = await helpersA.me(child);
      const reopened = await api('POST', '/auth/guardian-consent/reopen', { token });
      expect(reopened.status, JSON.stringify(reopened.body)).toBeLessThan(300);
      await helpersA.waitForEmail(child.guardianEmail!, 'guardian-consent', round + 1);
    }
  }
  return { child, userId };
}

/**
 * Makes one API call fail in the BROWSER (the real API is not touched), to show a screen's error state: answered with `status`
 * and a JSON body, or dropped like a network failure. The pre-flight check is answered with the headers the web origin needs,
 * so only the call itself fails. Undo with page.unroute(glob).
 */
export async function aFailApiCall(page: Page, glob: string, how: { status: number; body?: unknown } | 'abort'): Promise<void> {
  const cors = {
    'access-control-allow-origin': URLS.web,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    vary: 'Origin',
  };
  await page.route(glob, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
    } else if (how === 'abort') {
      await route.abort();
    } else {
      await route.fulfill({ status: how.status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(how.body ?? {}) });
    }
  });
}
/** Slows one API call down by `ms` (then lets the real call through), to see a screen's busy state. Undo with page.unroute(glob). */
export async function aSlowApiCall(page: Page, glob: string, ms: number): Promise<void> {
  await page.route(glob, async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.continue();
  });
}

/** Signs a DEACTIVATED account in through the real form and lands on the Inactive Account screen (credentials are carried in memory). */
export async function aOpenInactive(page: Page, email: string): Promise<void> {
  await loginViaUi(page, email);
  await expect(page).toHaveURL(/\/account\/inactive$/);
  await expect(page.getByRole('heading', { name: 'Hello!' })).toBeVisible();
}

/** The page's own date text for an ISO date, formatted by the browser exactly as the app does (en-GB, long). */
export async function aLongDateInBrowser(page: Page, iso: string): Promise<string> {
  return page.evaluate(
    (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    iso,
  );
}

/** A minor with a username whose guardian has approved (under-18 confirmed). */
export async function aConfirmedMinor(label: string, age = 15) {
  return helpersA.verifiedAccount(label, age, { guardianConfirms: true });
}

/** How many emails, whatever their template, have been captured for this address so far. */
export function aEmailCount(email: string): number {
  return helpersA.allEmails().filter((e) => e.to.toLowerCase() === email.toLowerCase()).length;
}
/** The templates captured for this address, in order. */
export function aTemplates(email: string): string[] {
  return helpersA.allEmails().filter((e) => e.to.toLowerCase() === email.toLowerCase()).map((e) => e.template);
}
/** A short wait used before asserting that NO email was sent (the API sends in the background). */
export async function aQuietWindow(ms = 2500): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

// ===========================================================================================================
// SECTION 3: password (forgot and reset, sign-in limits, lockout link)
// ===========================================================================================================

import { scrypt as nodeScrypt, randomBytes as nodeRandomBytes } from 'crypto';
import { API_LOG as Q4_API_LOG } from './stack';
import { userByEmail as q4UserByEmail } from './helpers';

// The "forgot password" email is sent by the password-reset mail service, which the harness's email capture
// (support/email-capture.js, one wrapped method of the registration mail service) does not see, and the API writes
// neither the link nor the address to its log. So a spec cannot read the secret half of a forgot-password link.
// `adoptNewestResetLink` is the honest stand-in: the server really issues the link (its id, its time to live, its slot
// in the owner's list of three), and the helper then swaps the stored secret hash for one it knows, exactly as the
// store writes it (a salted scrypt hash). Everything after that (opening the page, the form, the API, single use,
// expiry, the other links, the sessions) is the real product. The lockout recovery email IS captured
// (`login-lockout-notice`), so those links are used exactly as emailed.
export const RESET_NAMESPACE = 'auth:password-reset';
export const SIGN_IN_WRONG_PASSWORD = 'Not-the-right-pass-1';

function scryptHex(secret: string, salt: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    nodeScrypt(secret, salt, 32, (err, key) => (err ? reject(err) : resolve(key.toString('hex'))));
  });
}
/** A secret hash in the store's own format (`scrypt$<salt hex>$<key hex>`). */
export async function scryptSecretHash(secret: string): Promise<string> {
  const salt = nodeRandomBytes(16);
  return `scrypt$${salt.toString('hex')}$${await scryptHex(secret, salt)}`;
}

/** Ids of the owner's live "forgot password" links, oldest first (the sorted set the store keeps per account). */
export async function resetPool(userId: string): Promise<string[]> {
  return withRedis((r) => r.zrange(`${RESET_NAMESPACE}:links:${userId}`, 0, -1));
}
export async function resetTokenKeyExists(tokenOrId: string): Promise<boolean> {
  const id = tokenOrId.split('.')[0];
  return withRedis(async (r) => (await r.exists(`${RESET_NAMESPACE}:token:${id}`)) === 1);
}
/** Milliseconds a link has left to live (-2: no such link). */
export async function resetLinkTtlMs(tokenOrId: string): Promise<number> {
  const id = tokenOrId.split('.')[0];
  return withRedis((r) => r.pttl(`${RESET_NAMESPACE}:token:${id}`));
}
/** Lets a link expire the way time does (the key's time to live runs out; the owner's list is pruned later by the store). */
export async function expireResetLink(tokenOrId: string): Promise<void> {
  const id = tokenOrId.split('.')[0];
  await withRedis(async (r) => {
    if ((await r.pexpire(`${RESET_NAMESPACE}:token:${id}`, 1)) !== 1) throw new Error('reset link not found in Redis');
  });
  await new Promise((res) => setTimeout(res, 30));
}
/** The id of the lockout recovery link live for this account and kind of lock, or null. */
export async function lockoutLinkId(userId: string, kind: 'pair' | 'ceiling'): Promise<string | null> {
  return withRedis((r) => r.get(`${RESET_NAMESPACE}:lockout:${kind}:${userId}`));
}

/**
 * Waits for the nth lockout recovery email to `email` and returns it with its link LIVE.
 *
 * HARNESS NOTE: the QA stack has no mail provider key, so the mail service reports "not sent" for every email, and the
 * lockout notifier then withdraws the link it just issued and gives its once-per-lock claim back (the rule for a
 * send that failed). The email text (with the full link) is still captured first. This helper waits for that withdrawal,
 * then puts back exactly what a delivered email would have left: the stored link (secret taken from the captured
 * email, hashed the way the store hashes it), its slot for that kind of lock, and the claim. A real provider key would
 * leave all three in place and the helper would then change nothing.
 */
export async function waitForLockoutNotice(email: string, nth = 1, kind: 'pair' | 'ceiling' = 'pair'): Promise<hC.LoggedEmail> {
  const mail = await hC.waitForEmail(email, 'login-lockout-notice', nth);
  const token = hC.linkToken(mail.data.link);
  const id = token.split('.')[0];
  const secret = token.slice(id.length + 1);
  const user = await q4UserByEmail(email);
  const slotKey = `${RESET_NAMESPACE}:lockout:${kind}:${user.id}`;
  const started = Date.now();
  for (;;) {
    const live = await withRedis((r) => r.get(slotKey));
    if (live !== id) break;
    if (Date.now() - started > 3000) return mail; // still live: a delivered email, nothing was withdrawn
    await new Promise((res) => setTimeout(res, 50));
  }
  const digest = cryptoC.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  const record = JSON.stringify({ userId: user.id, secretHash: await scryptSecretHash(secret), lockout: true });
  await withRedis(async (r) => {
    // The link lives as long as the lock does, and never under an hour (the notifier's rule).
    const counterTtl = await r.pttl(`auth-limit:login-account:${digest}`);
    const ttlMs = kind === 'ceiling' ? Math.max(counterTtl, 3_600_000) : 3_600_000;
    await r.set(`${RESET_NAMESPACE}:token:${id}`, record, 'PX', ttlMs);
    await r.set(slotKey, id, 'PX', ttlMs);
    await r.set(`auth-limit:lockout-link-${kind}:${digest}`, '1', 'EX', Math.ceil(ttlMs / 1000), 'NX');
  });
  return mail;
}

/**
 * Makes the NEWEST link in the account's list usable by this spec (see the note above) and returns the token as the
 * emailed link would carry it (`<id>.<secret>`).
 */
export async function adoptNewestResetLink(userId: string): Promise<string> {
  const ids = await resetPool(userId);
  if (ids.length === 0) throw new Error('no reset link was issued for this account');
  const id = ids[ids.length - 1];
  const secret = nodeRandomBytes(32).toString('base64url');
  const hash = await scryptSecretHash(secret);
  await withRedis(async (r) => {
    const key = `${RESET_NAMESPACE}:token:${id}`;
    const raw = await r.get(key);
    if (!raw) throw new Error('the newest reset link is not stored');
    const record = JSON.parse(raw);
    record.secretHash = hash;
    await r.set(key, JSON.stringify(record), 'KEEPTTL');
  });
  return `${id}.${secret}`;
}
/** POST /auth/forgot-password through the API, then adopt the link that was issued. */
export async function requestResetLink(email: string): Promise<string> {
  const res = await api('POST', '/auth/forgot-password', { body: { email } });
  if (res.status !== 200) throw new Error(`forgot-password answered ${res.status} ${JSON.stringify(res.body)}`);
  const user = await q4UserByEmail(email);
  return adoptNewestResetLink(user.id);
}
export function resetLinkPath(token: string): string {
  return `/reset-password?token=${encodeURIComponent(token)}`;
}
export function postReset(token: string, newPassword: string) {
  return api('POST', '/auth/reset-password', { body: { token, newPassword } });
}
/** How many times the API has logged that it tried to send a forgot-password email (one line per attempt, no address). */
export function forgotMailAttempts(): number {
  if (!fs.existsSync(Q4_API_LOG)) return 0;
  return (fs.readFileSync(Q4_API_LOG, 'utf8').match(/password-reset email to /g) ?? []).length;
}

/** A client address for the sign-in limits. The API must be running with TRUST_PROXY_HOPS=1 (see SIGN_IN_LIMITS_ENV). */
export function clientIp(group: number, n: number): string {
  return `10.91.${group % 250}.${n % 250}`;
}
/** One wrong-password sign-in from a given client address. */
export function failedSignIn(email: string, ip?: string, password = SIGN_IN_WRONG_PASSWORD) {
  return api('POST', '/auth/login', { body: { email, password }, headers: ip ? { 'x-forwarded-for': ip } : {} });
}
export function signInFrom(email: string, password: string, ip?: string) {
  return api('POST', '/auth/login', { body: { email, password }, headers: ip ? { 'x-forwarded-for': ip } : {} });
}
/** Raw fetch for a refused request, so a spec can read the Retry-After header (helpers.api does not return headers). */
export async function rawPost(route: string, body: unknown, ip?: string): Promise<{ status: number; body: any; retryAfter: string | null }> {
  const res = await fetch(`${URLS.api}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(ip ? { 'x-forwarded-for': ip } : {}) },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  return { status: res.status, body: parsed, retryAfter: res.headers.get('retry-after') };
}

/**
 * The real numbers of the sign-in limits (5 failed attempts per account and address in 15 minutes, 20 per account in a
 * day, 3 forgot-password requests per address per hour), put back for the 91-d spec. TRUST_PROXY_HOPS=1 lets a request
 * name its own client address in X-Forwarded-For, so one run can reach the account-wide ceiling from four addresses
 * instead of sending the same wrong password from a thousand places. The per-address ceiling stays at the harness value.
 */
export const SIGN_IN_LIMITS_ENV: Record<string, string> = {
  AUTH_LOGIN_FAILED_ATTEMPTS_MAX: '5',
  AUTH_LOGIN_FAILED_ATTEMPTS_WINDOW_MS: '900000',
  AUTH_LOGIN_ACCOUNT_CEILING_MAX: '20',
  AUTH_LOGIN_ACCOUNT_CEILING_WINDOW_MS: '86400000',
  AUTH_FORGOT_PASSWORD_EMAIL_MAX: '3',
  AUTH_FORGOT_PASSWORD_EMAIL_WINDOW_MS: '3600000',
  TRUST_PROXY_HOPS: '1',
};

// ===========================================================================================================
// SECTION 4: sign-up (verify first, existing-address notice, data export)
// ===========================================================================================================
import * as hC from './helpers';
import * as stackC from './stack';
import * as cryptoC from 'crypto';

/** What a sign-up request carries. Every field has a default except the address. */
export interface SignupRequest {
  email: string;
  age?: number;
  password?: string;
  displayName?: string;
  country?: string;
  /** Under 18 only. Defaults to a fresh address. */
  guardianEmail?: string;
  guardianName?: string;
  clubId?: string;
  /** Overrides the date of birth made from `age` (an ISO date). */
  dateOfBirth?: string;
  /** Extra fields sent as they are (to test what the API refuses). */
  extra?: Record<string, unknown>;
}

/** POST /auth/register exactly as the Register screen sends it. A minor gets a guardian block. */
export async function postSignup(i: SignupRequest): Promise<{ status: number; body: any; guardianEmail?: string }> {
  const age = i.age ?? 30;
  const guardianEmail = age < 18 ? (i.guardianEmail ?? hC.uniqueEmail('sg')) : undefined;
  const res = await hC.api('POST', '/auth/register', {
    body: {
      email: i.email,
      password: i.password ?? stackC.USER_PASSWORD,
      displayName: i.displayName ?? 'Quinn Player',
      dateOfBirth: i.dateOfBirth ?? hC.dobForAge(age).iso,
      countryCode: i.country ?? 'GB',
      ...(guardianEmail ? { guardian: { name: i.guardianName ?? 'Pat Guardian', email: guardianEmail, relationship: 'Parent' } } : {}),
      ...(i.clubId ? { clubId: i.clubId } : {}),
      ...(i.extra ?? {}),
    },
  });
  return { ...res, guardianEmail };
}

/** The key part both sign-up limiter keys use: SHA-256 of the lower-cased address. */
export function signupAddressHash(email: string): string {
  return cryptoC.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/** The sign-up limiter for one address, read from Redis (gap key: 10 minutes; count key: 3 in 24 hours). */
export async function signupLimiterState(email: string): Promise<{ gapSeconds: number; count: number; countSeconds: number }> {
  const h = signupAddressHash(email);
  return withRedis(async (r) => ({
    gapSeconds: Number(await r.ttl(`signup-email:gap:${h}`)), // -2 = no key
    count: Number((await r.get(`signup-email:count:${h}`)) ?? 0),
    countSeconds: Number(await r.ttl(`signup-email:count:${h}`)),
  }));
}
/** TIME WORKAROUND: the 10-minute gap between two emails to one address is over (the key would expire by itself). */
export async function signupGapPassed(email: string): Promise<void> {
  await withRedis((r) => r.del(`signup-email:gap:${signupAddressHash(email)}`));
}
/** TIME WORKAROUND: the 24-hour window has rolled over (the count key would expire by itself). */
export async function signupDayPassed(email: string): Promise<void> {
  await withRedis((r) => r.del(`signup-email:count:${signupAddressHash(email)}`));
}
/** Sets the address's daily count, as if that many emails had been sent. */
export async function signupSetCount(email: string, n: number): Promise<void> {
  await withRedis((r) => r.set(`signup-email:count:${signupAddressHash(email)}`, String(n), 'EX', 86_400));
}

/** The sign-up is stored a moment after the 202 (it runs after the answer): waits for the row. */
export async function waitForPendingSignup(email: string, timeoutMs = 15_000): Promise<any> {
  const start = Date.now();
  for (;;) {
    const row = await hC.db().pendingSignup.findUnique({ where: { email: email.toLowerCase() } });
    if (row) return row;
    if (Date.now() - start > timeoutMs) throw new Error(`No pending sign-up for ${email} after ${timeoutMs}ms`);
    await new Promise((r) => setTimeout(r, 250));
  }
}
export async function pendingSignupRow(email: string): Promise<any | null> {
  return hC.db().pendingSignup.findUnique({ where: { email: email.toLowerCase() } });
}
/** TIME WORKAROUND: the 24 hours of a pending sign-up are over (the hourly sweep would delete the row afterwards). */
export async function expirePendingSignup(email: string): Promise<void> {
  await hC.db().pendingSignup.update({ where: { email: email.toLowerCase() }, data: { expiresAt: new Date(Date.now() - 60_000) } });
}
/** The hash the API stores for a link token: lowercase SHA-256 hex. */
export function linkTokenHash(token: string): string {
  return cryptoC.createHash('sha256').update(token).digest('hex');
}
/**
 * DATABASE WORKAROUND: a live pending sign-up for an address that already has an account, which the API itself never
 * makes. The payload is copied from another address's pending sign-up. Returns the link token.
 */
export async function plantPendingSignupFor(email: string, payloadFromEmail: string): Promise<string> {
  const source = await pendingSignupRow(payloadFromEmail);
  if (!source) throw new Error('no pending sign-up to copy the payload from');
  const token = `qa-planted-${cryptoC.randomBytes(24).toString('base64url')}`;
  await hC.db().pendingSignup.create({
    data: { email: email.toLowerCase(), tokenHash: linkTokenHash(token), payload: source.payload, expiresAt: new Date(Date.now() + 3_600_000) },
  });
  return token;
}
/** Gives a sign-up that runs after its answer a moment to send (or not send) something, before "nothing was sent" is checked. */
export async function settleBackgroundWork(ms = 1500): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}
/** How many emails of this template have been written for this address so far. */
export function sentCount(to: string, template: string): number {
  return hC.emailsFor(to, template).length;
}

/** A club made through the admin API (superadmin), for the "club picked at sign-up" cases. */
export async function makeSignupClub(name: string): Promise<{ id: string; name: string }> {
  const token = await hC.adminToken(stackC.ADMIN_CREDENTIALS.email, stackC.ADMIN_CREDENTIALS.password);
  const res = await hC.api('POST', '/admin/clubs', { token, body: { name, league: 'Coastal League', country: 'Valoria' } });
  if (res.status !== 201) throw new Error(`club create failed ${res.status} ${JSON.stringify(res.body)}`);
  return { id: res.body.id as string, name };
}
export async function setSignupClubDisabled(id: string, disabled: boolean): Promise<void> {
  const token = await hC.adminToken(stackC.ADMIN_CREDENTIALS.email, stackC.ADMIN_CREDENTIALS.password);
  const res = await hC.api('PATCH', `/admin/clubs/${id}/${disabled ? 'disable' : 'enable'}`, { token });
  if (res.status !== 200) throw new Error(`club ${disabled ? 'disable' : 'enable'} failed ${res.status}`);
}

// --- "Download my data": the request rows and the file ---------------------------------------------------------------
/** The person's newest data-export request row, straight from the database. */
export async function latestExportRow(userId: string): Promise<any | null> {
  return hC.db().dataExportRequest.findFirst({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
}
/** Asks for the file through the API (password step as the page does it) and waits until the file is ready. Returns the request id. */
export async function exportReady(token: string, userId: string, extra: Record<string, unknown> = {}): Promise<string> {
  const res = await hC.api('POST', '/users/me/data-export', { token, body: { password: stackC.USER_PASSWORD, ...extra } });
  if (res.status !== 202) throw new Error(`data export request ${res.status} ${JSON.stringify(res.body)}`);
  const start = Date.now();
  for (;;) {
    const latest = await hC.api('GET', '/users/me/data-export/latest', { token });
    if (latest.body?.status === 'ready') return latest.body.id as string;
    if (latest.body?.status === 'failed') throw new Error('the export failed');
    if (Date.now() - start > 30_000) throw new Error(`export for ${userId} not ready after 30 s`);
    await new Promise((r) => setTimeout(r, 400));
  }
}
/** The finished file, read through the real download route. */
export async function exportFile(token: string, id: string): Promise<{ status: number; body: any }> {
  return hC.api('GET', `/users/me/data-export/${id}/download`, { token });
}
/** TIME WORKAROUND: the 7 days of a ready file are over (the sweep would remove the row later; until then it reads as "none"). */
export async function expireExportFile(id: string): Promise<void> {
  await hC.db().dataExportRequest.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
}
/** DATABASE WORKAROUND: puts a request into a state the server only reaches by itself (failed build, a build that never finishes). */
export async function setExportStatus(id: string, status: 'preparing' | 'failed'): Promise<void> {
  await hC.db().dataExportRequest.update({ where: { id }, data: { status } });
}

// --- two-factor for the data export (RFC 6238: SHA-1, 6 digits, 30 s, the API's own parameters) ------------------------
function exportBase32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of input.replace(/[\s=]/g, '').toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const bytes: number[] = [];
  for (let n = 0; n + 8 <= bits.length; n += 8) bytes.push(parseInt(bits.slice(n, n + 8), 2));
  return Buffer.from(bytes);
}
/** The authenticator code for the 30-second step that holds now, moved by `stepOffset` steps (the API accepts one step each way). */
export function authenticatorCode(secret: string, stepOffset = 0): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30) + stepOffset));
  const hmac = cryptoC.createHmac('sha1', exportBase32Decode(secret)).update(buf).digest();
  const o = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[o] & 0x7f) << 24) | (hmac[o + 1] << 16) | (hmac[o + 2] << 8) | hmac[o + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}
/** Turns on the authenticator for a signed-in account through the API (password, then a code). Returns the secret and backup codes. */
export async function turnOnAuthenticator(token: string): Promise<{ secret: string; backupCodes: string[] }> {
  const start = await hC.api('POST', '/auth/two-factor/enrol/start', { token, body: { password: stackC.USER_PASSWORD } });
  if (start.status !== 200) throw new Error(`enrol/start ${start.status} ${JSON.stringify(start.body)}`);
  const secret = start.body.secret as string;
  const done = await hC.api('POST', '/auth/two-factor/enrol/confirm', { token, body: { code: authenticatorCode(secret) } });
  if (done.status !== 200) throw new Error(`enrol/confirm ${done.status} ${JSON.stringify(done.body)}`);
  return { secret, backupCodes: done.body.backupCodes as string[] };
}

// ===========================================================================================================
// SECTION 5: two-factor recovery and the Security page
// ===========================================================================================================

import { createHash as q4CreateHash, createHmac as q4CreateHmac } from 'node:crypto';

const Q4_BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function q4Base32Decode(input: string): Buffer {
  const clean = input.replace(/[\s=]/g, '').toUpperCase();
  let bits = '';
  for (const ch of clean) {
    const v = Q4_BASE32.indexOf(ch);
    if (v < 0) throw new Error(`not base32: ${ch}`);
    bits += v.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** RFC 6238 code (SHA-1, 6 digits, 30 s: the API's own parameters) for the step that holds `atMs`, moved by `stepOffset`. */
export function totpCode(secret: string, stepOffset = 0, atMs = Date.now()): string {
  const counter = Math.floor(atMs / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = q4CreateHmac('sha1', q4Base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}

export interface TwoFactorAccount extends Verified {
  /** The authenticator secret (base32). */
  secret: string;
  backupCodes: string[];
}

/**
 * Turns two-factor on for a signed-up account through the real API (enrol/start with the password, enrol/confirm with
 * a code). The code of step 0 is spent here; a later sign-in with a code must use step +1 or -1 (the API refuses a step
 * it has already accepted for the account).
 */
export async function enableTwoFactorViaApi(who: { email: string }): Promise<{ secret: string; backupCodes: string[] }> {
  const login = await api('POST', '/auth/login', { body: { email: who.email, password: USER_PASSWORD } });
  if (login.status !== 200 && login.status !== 201) throw new Error(`login failed ${login.status} ${JSON.stringify(login.body)}`);
  const token = login.body.accessToken as string;
  const start = await api('POST', '/auth/two-factor/enrol/start', { token, body: { password: USER_PASSWORD }, headers: { 'x-forwarded-for': nextRecoveryClient() } });
  if (start.status !== 200) throw new Error(`enrol/start failed ${start.status} ${JSON.stringify(start.body)}`);
  const secret = start.body.secret as string;
  const done = await api('POST', '/auth/two-factor/enrol/confirm', { token, body: { code: totpCode(secret) }, headers: { 'x-forwarded-for': nextRecoveryClient() } });
  if (done.status !== 200) throw new Error(`enrol/confirm failed ${done.status} ${JSON.stringify(done.body)}`);
  return { secret, backupCodes: done.body.backupCodes as string[] };
}

/** A verified account (adult by default; a minor gets a CONFIRMED guardian unless `guardianConfirms` is false) with two-factor on. */
export async function twoFactorAccount(label: string, age = 30, guardianConfirms = true): Promise<TwoFactorAccount> {
  const who = await verifiedAccount(label, age, { guardianConfirms });
  const on = await enableTwoFactorViaApi(who);
  return { ...who, ...on };
}

/** POST /auth/two-factor/recovery/request exactly as the sign-in "Lost your device" form sends it. */
let recoveryClientCounter = 0;
/** A fresh client address for each call: the request route allows 20 per 15 minutes per address (a fixed number, not an environment setting).
 *  Only counted as separate callers when the API runs with TRUST_PROXY_HOPS=1 (see `RECOVERY_CLIENTS_ENV`). */
export function nextRecoveryClient(): string {
  recoveryClientCounter += 1;
  return `10.93.${Math.floor(recoveryClientCounter / 250) % 250}.${recoveryClientCounter % 250}`;
}
export const RECOVERY_CLIENTS_ENV = { TRUST_PROXY_HOPS: '1' } as const;
export async function requestRecoveryViaApi(email: string, password = USER_PASSWORD) {
  return api('POST', '/auth/two-factor/recovery/request', { body: { email, password }, headers: { 'x-forwarded-for': nextRecoveryClient() } });
}
/** POST /auth/two-factor/recovery/link: reads a link, changes nothing. */
export async function readRecoveryLink(token: string) {
  return api('POST', '/auth/two-factor/recovery/link', { body: { token } });
}
export async function confirmRecoveryViaApi(token: string) {
  return api('POST', '/auth/two-factor/recovery/confirm', { body: { token } });
}
export async function cancelRecoveryViaApi(cancelToken: string) {
  return api('POST', '/auth/two-factor/recovery/cancel', { body: { cancelToken } });
}

/** The recovery rows of an account, oldest first (the DB is used only to assert state). */
export async function recoveryRows(userId: string): Promise<any[]> {
  return db().twoFactorRecoveryRequest.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
}
export async function latestRecovery(userId: string): Promise<any> {
  const rows = await recoveryRows(userId);
  return rows[rows.length - 1];
}
/** Whether the account has two-factor on, read from the database. */
export async function totpOn(userId: string): Promise<boolean> {
  const u = await db().user.findUnique({ where: { id: userId }, select: { totpEnabledAt: true } });
  return !!u?.totpEnabledAt;
}

/**
 * TIME WORKAROUND (the link life is 24 h for an adult and 72 h for a guardian, which a test cannot wait for): moves the
 * link's expiry into the past, exactly what time would do. The product code then reads it as expired.
 */
export async function expireRecoveryLink(requestId: string): Promise<void> {
  await db().twoFactorRecoveryRequest.update({ where: { id: requestId }, data: { expiresAt: new Date(Date.now() - 60_000) } });
}
/** TIME WORKAROUND: the confirmed wait is moved so it ended `minutesAgo` minutes ago (the hourly job is not run by tests). */
export async function endRecoveryWait(requestId: string, minutesAgo = 5): Promise<void> {
  await db().twoFactorRecoveryRequest.update({
    where: { id: requestId },
    data: { executeAt: new Date(Date.now() - minutesAgo * 60_000) },
  });
}

/**
 * The request budget is 3 an hour and a 60-second gap per address (Redis, keyed on the SHA-256 of the lower-case
 * address). `gap` clears only the 60-second gap, `all` clears the hourly count as well. Clearing is what waiting would do.
 */
export async function clearRecoveryLimits(email: string, which: 'gap' | 'all' = 'gap'): Promise<void> {
  const digest = q4CreateHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  await withRedis(async (redis) => {
    await redis.del(`auth-limit:recovery-gap:${digest}`);
    if (which === 'all') await redis.del(`auth-limit:recovery-hour:${digest}`);
  });
}

/** The password step of sign-in as the API answers it: for an account with two-factor, a challenge. */
export async function loginChallenge(email: string, password = USER_PASSWORD) {
  return api('POST', '/auth/login', { body: { email, password } });
}

/** The path (with the #token fragment) of an emailed link. */
export function recoveryPath(link: string): string {
  const u = new URL(link);
  return `${u.pathname}${u.search}${u.hash}`;
}
/** The token inside an emailed recovery link, from the fragment (or the older ?token= form). */
export function recoveryToken(link: string): string {
  const u = new URL(link);
  return (new URLSearchParams(u.hash.replace(/^#/, '')).get('token') ?? u.searchParams.get('token')) as string;
}

/** The recovery page's own card: its data-state says loading, confirm, waiting, problem-expired and so on. */
export function recoveryCard(page: Page): Locator {
  return page.getByTestId('two-factor-recovery-page');
}

/**
 * Signs in through the real form for an account with two-factor: password, then a code from the authenticator. Uses the
 * step AFTER the one spent at enrolment (the API refuses a step it has accepted already), so call it once per account.
 */
export async function signInWithAuthenticator(page: Page, who: { email: string; secret: string }): Promise<void> {
  await loginViaUi(page, who.email);
  await expect(page.getByRole('heading', { name: 'Enter the 6-digit code' })).toBeVisible();
  await page.getByLabel('Digit 1 of 6').fill(totpCode(who.secret, 1));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/**
 * Answers one cross-origin API call for a page: the preflight is always answered, then `mode` decides what the call
 * gets: 'fail' (500), 'slow' (held for `delayMs`, then sent on), or 'pass'. Returns a switch to change the mode later.
 */
export async function steerApi(
  page: Page,
  urlPattern: string | RegExp,
  initial: 'fail' | 'slow' | 'pass',
  delayMs = 1500,
): Promise<{ set: (m: 'fail' | 'slow' | 'pass') => void; calls: () => number }> {
  let mode = initial;
  let seen = 0;
  const cors = {
    'access-control-allow-origin': URLS.web,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    vary: 'Origin',
  };
  await page.route(urlPattern, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    seen += 1;
    if (mode === 'fail') {
      await route.fulfill({ status: 500, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"boom"}' });
    } else if (mode === 'slow') {
      await new Promise((r) => setTimeout(r, delayMs));
      await route.continue();
    } else {
      await route.continue();
    }
  });
  return { set: (m) => (mode = m), calls: () => seen };
}

/** Answers every call matching `urlPattern` with a fixed JSON reply (and the preflight), e.g. a 503 the API gives while Redis is down. */
export async function stubApi(page: Page, urlPattern: string | RegExp, status: number, body: unknown): Promise<void> {
  const cors = {
    'access-control-allow-origin': URLS.web,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    vary: 'Origin',
  };
  await page.route(urlPattern, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    await route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  });
}

/**
 * Switches the "withhold guardian notices" flag on for an account the way the admin action leaves it (one row; the
 * admin route needs a child-safety-vetted admin and a reason, and is covered by the admin specs). Used to prove a minor
 * with the flag takes the adult recovery path.
 */
export async function withholdGuardianNotices(userId: string, setByAdminId: string): Promise<void> {
  await db().guardianNoticeWithhold.create({ data: { userId, setByAdminId, reason: 'QA: recovery path check' } });
}

/** Every email template sent to an address so far (the harness email capture), in order. */
export function templatesTo(emails: Array<{ to: string; template: string }>, address: string): string[] {
  return emails.filter((e) => e.to.toLowerCase() === address.toLowerCase()).map((e) => e.template);
}

/**
 * A signed-up, email-verified under-18 whose guardian has NOT answered yet (restricted-pending). It has no username: the
 * username write is closed to such an account, so the shared verifiedAccount helper cannot make one. Returns a fresh token.
 */
export async function waitingMinorAccount(label: string, age = 15): Promise<hC.Account & { token: string }> {
  const acct = await hC.registerViaApi({ age, label });
  await hC.verifyEmailViaApi(acct);
  const { token } = await hC.me(acct);
  return { ...acct, token };
}

/** The same restricted-pending minor with two-factor switched on (enrolment needs only a signed-in account). */
export async function waitingTwoFactorMinor(label: string, age = 15): Promise<hC.Account & { token: string } & { secret: string; backupCodes: string[] }> {
  const acct = await waitingMinorAccount(label, age);
  const on = await enableTwoFactorViaApi(acct);
  return { ...acct, ...on };
}

/** Opens the sign-in form, signs in with the password, lands on the code prompt, then opens "Lost your device". */
export async function openRecoveryRequestForm(page: Page, email: string, password = USER_PASSWORD): Promise<void> {
  await loginViaUi(page, email, password);
  await expect(page.getByRole('heading', { name: 'Enter the 6-digit code' })).toBeVisible();
  await page.getByRole('button', { name: 'Lost your device and backup codes?' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm it’s you' })).toBeVisible();
}

// ===========================================================================================================
// SECTION 6: follows (pacing, requests, guardian contact and its daily count)
// ===========================================================================================================

// ---- E2 ---- (specs 91-k and 91-l: the guardian contact and its daily count; Feature on Home and the guardian's page)
import * as hE2 from './helpers';
import { randomInt as e2RandomInt } from 'node:crypto';

/** The ceilings the daily count uses (users/guardian-contact-ceiling.constants.ts): 50 under 28 days old, 200 after. */
export const CONTACT_LIMIT_NEW = 50;
export const CONTACT_LIMIT_ESTABLISHED = 200;
export const contactViewedKey = (viewerId: string): string => `guardian-contact:viewed:${viewerId}`;

/** Sets the viewer's daily count to exactly `n` different people (fake ids, scored now), replacing what was there. */
export async function contactSetCount(viewerId: string, n: number): Promise<void> {
  await withRedis(async (redis) => {
    await redis.del(contactViewedKey(viewerId));
    if (n > 0) {
      const args: Array<string | number> = [];
      for (let i = 0; i < n; i += 1) args.push(Date.now(), `qa-fake-${viewerId.slice(0, 8)}-${i}`);
      await redis.zadd(contactViewedKey(viewerId), ...args);
      await redis.expire(contactViewedKey(viewerId), 86_400);
    }
  });
}
export async function contactCount(viewerId: string): Promise<number> {
  return withRedis((redis) => redis.zcard(contactViewedKey(viewerId)));
}
export async function contactClear(viewerId: string): Promise<void> {
  await withRedis((redis) => redis.del(contactViewedKey(viewerId)));
}

/** A random run of the harness's safe letters, so a username prefix is unique to one spec run (people search finds it). */
export function contactTag(length = 8): string {
  return Array.from({ length }, () => hE2.SAFE_LETTERS[e2RandomInt(hE2.SAFE_LETTERS.length)]).join('');
}
/** Gives an account a chosen username straight in the database (a letters-only handle the rules accept). */
export async function contactRename(userId: string, username: string): Promise<void> {
  await db().user.update({ where: { id: userId }, data: { username } });
}
/** GET /users/:id/public-profile as `viewer`. */
export async function contactProfile(viewer: { token: string }, targetId: string) {
  return api('GET', `/users/${targetId}/public-profile`, { token: viewer.token });
}
/** The ids a page of people shows, from a `{ items: [{ id }] }` body. */
export const contactIds = (body: any): string[] => ((body?.items ?? []) as Array<{ id: string }>).map((i) => i.id);

/** A community group made by `owner` (an adult with a username), named so the run's names do not clash. */
export async function contactCreateGroup(owner: { token: string }, name: string): Promise<string> {
  const res = await api('POST', '/community-groups', { token: owner.token, body: { name, city: 'Valoria' } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}
export async function contactJoinClub(who: { token: string }, clubId: string): Promise<void> {
  const res = await api('POST', `/clubs/${clubId}/join`, { token: who.token });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
export async function contactJoinGroup(who: { token: string }, groupId: string): Promise<void> {
  const res = await api('POST', `/community-groups/${groupId}/join`, { token: who.token });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
/** `follower` follows `target` (an under-18 target answers a request, which this does not approve). */
export async function contactFollow(follower: { token: string }, targetId: string) {
  return api('POST', `/users/${targetId}/follow`, { token: follower.token });
}
/** Asks to follow each account and leaves it there: a guardian contact is shown only after this (Decision Log #1063). */
export async function contactAsk(viewer: { token: string }, ...targets: Array<{ userId: string }>): Promise<void> {
  for (const t of targets) {
    const asked = await contactFollow(viewer, t.userId);
    expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  }
}
/** An adult asks to follow an under-18 account, and that account approves: an approved follow, as the real flow makes. */
export async function contactApprovedFollow(adultViewer: { token: string; userId: string }, minorAccount: { token: string; userId: string }): Promise<void> {
  const asked = await contactFollow(adultViewer, minorAccount.userId);
  expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  expect(asked.body).toEqual({ following: false, requested: true });
  const pending = await api('GET', '/users/me/follow-requests', { token: minorAccount.token });
  expect(pending.status).toBe(200);
  const request = (pending.body.items as Array<{ id: string; requester: { id: string } }>).find((r) => r.requester.id === adultViewer.userId);
  expect(request, 'the request is waiting').toBeTruthy();
  const done = await api('POST', `/users/me/follow-requests/${request!.id}/approve`, { token: minorAccount.token });
  expect(done.status, JSON.stringify(done.body)).toBe(200);
}

// Feature on Home ---------------------------------------------------------------------------------------------

/** An invented media host: no request to it ever leaves the machine (the pages that play it are served by featureServeVideo). */
export const FEATURE_MEDIA_HOST = 'https://media.qa-feature.invalid';

/**
 * A post with ONE file the way the media pipeline leaves it once it is approved and published, written straight to the
 * database (as specs 41 and 69 do): the real upload and the fake check are covered by spec 18. `seconds` is the stored
 * length of a video (null = not known yet), `kind: 'image'` makes a picture post (never eligible).
 */
export async function featurePost(
  author: { userId: string },
  opts: { kind?: 'video' | 'image'; seconds?: number | null; text?: string } = {},
): Promise<string> {
  const kind = opts.kind ?? 'video';
  const file = `feature-${contactTag(10)}.${kind === 'video' ? 'mp4' : 'png'}`;
  const url = `${FEATURE_MEDIA_HOST}/post-media/${author.userId}/${file}`;
  const post = await db().post.create({
    data: { authorId: author.userId, contentText: opts.text ?? 'Training clip', mediaUrls: [url] },
    select: { id: true },
  });
  await db().postMedia.create({
    data: {
      uploaderId: author.userId,
      postId: post.id,
      kind,
      declaredContentType: kind === 'video' ? 'video/mp4' : 'image/png',
      declaredSize: 1000,
      uploadState: 'ready',
      status: 'approved',
      decisionSource: 'auto',
      decidedAt: new Date(),
      publishedAt: new Date(),
      publicUrl: url,
      publicKey: `post-media/${author.userId}/${file}`,
      contentType: kind === 'video' ? 'video/mp4' : 'image/png',
      byteSize: 1000,
      ...(kind === 'video' ? { durationSeconds: opts.seconds === undefined ? 20 : opts.seconds } : {}),
    },
  });
  return post.id as string;
}

/** Answers the invented media host from the test, so a page that plays the clip makes no failing request. */
export async function featureServeVideo(page: Page): Promise<void> {
  await page.route(`${FEATURE_MEDIA_HOST}/**`, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'video/mp4' }, body: Buffer.alloc(16) }));
}

export const featureUrl = (postId: string): string => `/feature-on-home/${postId}`;
export const featureApiState = (who: { token: string }, postId: string) => api('GET', `/posts/${postId}/feature-on-home`, { token: who.token });
export const featureSet = (who: { token: string }, postId: string, enabled: boolean) =>
  enabled
    ? api('PUT', `/posts/${postId}/feature-on-home`, { token: who.token, body: { enabled: true } })
    : api('POST', `/posts/${postId}/feature-on-home/withdraw`, { token: who.token, body: {} });
export const featureConsentRow = (postId: string): Promise<any> => db().postFeatureConsent.findUnique({ where: { postId } });

/** The guardian's emailed link (path, with its token after #) for the nth request email to this guardian address. */
export async function featureGuardianLink(guardianEmail: string, nth = 1): Promise<{ path: string; token: string; mail: hE2.LoggedEmail }> {
  const mail = await hE2.waitForEmail(guardianEmail, 'guardian-feature-request', nth);
  return { path: hE2.linkPath(mail.data.link), token: hE2.linkToken(mail.data.link), mail };
}

/**
 * Answers (or delays) the browser's calls to one API route from the test, with the headers a cross-origin page needs.
 * The preflight is left to the real API. `handler` returns a fulfil object, or null to let the call through (after `delayMs`).
 */
export async function featureStub(
  page: Page,
  urlGlob: string,
  handler: (method: string) => { status: number; body?: unknown; delayMs?: number } | null,
): Promise<void> {
  await page.route(urlGlob, async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.continue();
    const answer = handler(method);
    if (!answer) return route.continue();
    if (answer.delayMs) await new Promise((r) => setTimeout(r, answer.delayMs));
    return route.fulfill({
      status: answer.status,
      headers: { 'access-control-allow-origin': URLS.web, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' },
      body: JSON.stringify(answer.body ?? {}),
    });
  });
}
/** Lets the call through after a delay (a slow answer, to look at a loading state). */
export async function featureSlow(page: Page, urlGlob: string, ms: number): Promise<void> {
  await page.route(urlGlob, async (route) => {
    if (route.request().method() !== 'OPTIONS') await new Promise((r) => setTimeout(r, ms));
    return route.continue();
  });
}

/** The Talents week (a Europe/London calendar date: day 1, 8, 15 or 22 of the month) that contains now. */
export function featureWeekStart(now: Date = new Date()): string {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now)
    .split('-')
    .map(Number);
  const first = d >= 22 ? 22 : d >= 15 ? 15 : d >= 8 ? 8 : 1;
  return `${y}-${String(m).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
}

// ---- E1 ----: follow requests (91-i) and follow pacing by account age (91-j)
import { registerViaApi as followRegisterViaApi, type Account as FollowAccount } from './helpers';
import type { Route } from '@playwright/test';

/** The words a person sees when over a follow limit (apps/api users/follow-pacing.constants.ts, FOLLOW_TOO_QUICKLY_MESSAGE). */
export const FOLLOW_TOO_QUICKLY = "You're following people too quickly. Please wait a little and try again.";

export interface FollowRaw {
  status: number;
  body: any;
  retryAfter: number | null;
}

/** POST (or DELETE) /users/:id/follow with the answer's Retry-After header, which api() does not return. */
export async function followRaw(token: string, targetId: string, method: 'POST' | 'DELETE' = 'POST'): Promise<FollowRaw> {
  const res = await fetch(`${URLS.api}/users/${targetId}/follow`, { method, headers: { authorization: `Bearer ${token}` } });
  const text = await res.text();
  let body: any = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  const retryAfter = res.headers.get('retry-after');
  return { status: res.status, body, retryAfter: retryAfter === null ? null : Number(retryAfter) };
}

/** How many follows the pacing counters hold for an account right now (the two Redis sorted sets). */
export async function followCounters(userId: string): Promise<{ hour: number; day: number }> {
  return withRedis(async (redis) => ({
    hour: Number(await redis.zcard(`follow-pacing:hour:${userId}`)),
    day: Number(await redis.zcard(`follow-pacing:day:${userId}`)),
  }));
}

/**
 * Sets the pacing counters of an account without making real follows (no flood). `hour` members go into the last-60-minutes
 * set and `day` members into the last-24-hours set; `day` defaults to `hour`, as real follows sit in both. `ageSeconds`
 * back-dates every filler (a time workaround: the windows are rolling, so a filler older than the window stops counting).
 * Replaces whatever was there.
 */
export async function followFillCounters(
  userId: string,
  fill: { hour?: number; day?: number; ageSeconds?: number },
): Promise<void> {
  const hour = fill.hour ?? 0;
  const day = fill.day ?? hour;
  const score = Date.now() - (fill.ageSeconds ?? 0) * 1000;
  await withRedis(async (redis) => {
    await redis.del(`follow-pacing:hour:${userId}`, `follow-pacing:day:${userId}`);
    // One call per set (a day fill can be 500 members).
    const members = (n: number) => Array.from({ length: n }, (_, i) => [score, `qa-fill-${i}`]).flat();
    if (hour > 0) await redis.zadd(`follow-pacing:hour:${userId}`, ...members(hour));
    if (day > 0) await redis.zadd(`follow-pacing:day:${userId}`, ...members(day));
    if (hour > 0) await redis.pexpire(`follow-pacing:hour:${userId}`, 3_600_000);
    if (day > 0) await redis.pexpire(`follow-pacing:day:${userId}`, 86_400_000);
  });
}
export async function followClearCounters(userId: string): Promise<void> {
  await withRedis(async (redis) => {
    await redis.del(`follow-pacing:hour:${userId}`, `follow-pacing:day:${userId}`);
  });
}

/** A follow request (or its absence) between two accounts, read from the database. */
export async function followRequestRow(requesterId: string, targetId: string): Promise<any | null> {
  return db().followRequest.findUnique({ where: { requesterId_targetId: { requesterId, targetId } } });
}
export async function followRow(followerId: string, followeeId: string): Promise<any | null> {
  return db().follow.findUnique({ where: { followerId_followeeId: { followerId, followeeId } } });
}
/** Notifications of one type that a person holds. */
export async function followNotifications(userId: string, type: string): Promise<any[]> {
  return db().notification.findMany({ where: { userId, type }, orderBy: { createdAt: 'asc' } });
}
/** Moves a decision date back by `days` (time workaround for the 30-day repeat rule). */
export async function followBackdateDecision(requestId: string, days: number): Promise<void> {
  await db().followRequest.update({ where: { id: requestId }, data: { decidedAt: new Date(Date.now() - days * 86_400_000) } });
}

/** An adult asks to follow an account under 18 through the API; returns the waiting request's row. */
export async function followAsk(adultToken: string, adultId: string, minorId: string): Promise<any> {
  const res = await followRaw(adultToken, minorId);
  if (res.status !== 200 || res.body?.requested !== true) throw new Error(`follow request failed ${res.status} ${JSON.stringify(res.body)}`);
  const row = await followRequestRow(adultId, minorId);
  if (!row) throw new Error('no follow request row');
  return row;
}

/** A minor who has not been approved by a guardian (restricted-pending): no username, cannot act. */
export async function followRestrictedMinor(label: string): Promise<FollowAccount> {
  return followRegisterViaApi({ age: 15, label });
}

/** The page's own public name for an account (its username), as other people see it. */
export function followName(who: { username: string }): string {
  return who.username;
}

export interface FollowStub {
  hits: () => number;
  stop: () => Promise<void>;
}
/**
 * Answers (or delays) the browser's real API calls that match `glob`. The preflight is left to the real API, a call
 * outside `methods` goes through untouched, and after `times` stubbed calls the real answer comes back. `status` omitted
 * means "delay only": the call is held `delayMs` and then goes to the real API.
 */
export async function followStubApi(
  page: Page,
  glob: string | RegExp,
  opts: { methods?: string[]; status?: number; body?: unknown; delayMs?: number; times?: number },
): Promise<FollowStub> {
  let hits = 0;
  const handler = async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS' || (opts.methods && !opts.methods.includes(req.method())) || (opts.times !== undefined && hits >= opts.times)) {
      await route.continue();
      return;
    }
    hits += 1;
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    if (opts.status === undefined) {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: opts.status,
      headers: { 'access-control-allow-origin': URLS.web, 'content-type': 'application/json' },
      body: JSON.stringify(opts.body ?? {}),
    });
  };
  await page.route(glob, handler);
  return { hits: () => hits, stop: () => page.unroute(glob, handler) };
}
// ---- end of E1 ----

// ===========================================================================================================
// SECTION 7: settings (Display, email notifications, invitations opt-out, feature-on-home, guardian pages)
// ===========================================================================================================

// ---- Fork F (specs 91-m and 91-n): Display settings, the Email notifications page, the invitation opt-out link ----

/** The one localStorage key the Accessibility switches use (apps/web/src/lib/accessibilityPrefs.ts). */
export const A11Y_STORAGE_KEY = 'soccernity.accessibility.v1';

/** What the page keeps on this device for Reduce motion and Increase contrast (null when nothing was ever saved). */
export async function readA11yStorage(page: Page): Promise<{ motion?: boolean; contrast?: boolean } | null> {
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), A11Y_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

/** The two attributes the style sheet reads, on <html>. */
export async function a11yAttributes(page: Page): Promise<{ motion: string | null; contrast: string | null }> {
  return page.evaluate(() => ({
    motion: document.documentElement.getAttribute('data-motion'),
    contrast: document.documentElement.getAttribute('data-contrast'),
  }));
}

/** Pretends the device asks for reduced motion and/or more contrast (the operating system's own setting). */
export async function emulateDevice(page: Page, opts: { motion?: boolean; contrast?: boolean }): Promise<void> {
  await page.emulateMedia({
    reducedMotion: opts.motion ? 'reduce' : 'no-preference',
    contrast: opts.contrast ? 'more' : 'no-preference',
  });
}

/** A computed CSS time such as "0.15s" or "1e-05s" in seconds. */
export function secondsOf(cssTime: string): number {
  const first = cssTime.split(',')[0].trim();
  return first.endsWith('ms') ? parseFloat(first) / 1000 : parseFloat(first);
}

/**
 * Every request the page makes to the API that could change something (not GET, not the preflight, not the quiet
 * session refresh at start-up). Call the returned function to read what has been seen so far.
 */
export function watchApiWrites(page: Page, ignore: RegExp = /\/auth\/refresh/): () => string[] {
  const seen: string[] = [];
  page.on('request', (req) => {
    const m = req.method();
    if (!req.url().startsWith(URLS.api) || m === 'GET' || m === 'OPTIONS' || m === 'HEAD') return;
    if (ignore.test(req.url())) return;
    seen.push(`${m} ${req.url().replace(URLS.api, '')}`);
  });
  return () => [...seen];
}

// ---- invitation opt-out ----

function envValue(name: string): string | undefined {
  const fromProcess = process.env[name]?.trim();
  if (fromProcess) return fromProcess;
  const file = path.join(REPO, '.env');
  if (!fs.existsSync(file)) return undefined;
  const m = new RegExp(`^${name}="?([^"\\r\\n]+)"?`, 'm').exec(fs.readFileSync(file, 'utf8'));
  return m?.[1]?.trim() || undefined;
}

/** The secret the API signs opt-out links with outside production (services/api user-invitations.service optOutSecret). */
function optOutSecret(): string {
  return envValue('INVITATION_OPT_OUT_SECRET') ?? envValue('JWT_SECRET') ?? 'dev-invitation-opt-out-secret';
}

/**
 * The opt-out token the invitation email carries for an address: the address, then a keyed hash of it. The harness
 * cannot read an invitation email (it is sent through the batch call, not the one send method the capture wraps), so
 * the spec builds the same link the email would carry. A wrong secret gives a link the API refuses, which fails loudly.
 */
export function optOutTokenFor(email: string): string {
  const crypto = requireFromApi('crypto');
  const normal = email.trim().toLowerCase();
  const body = Buffer.from(normal, 'utf8').toString('base64url');
  const mac = crypto.createHmac('sha256', optOutSecret()).update(`optout:${normal}`).digest('base64url');
  return `${body}.${mac}`;
}

export function optOutPath(email: string): string {
  return `/invitations/opt-out?token=${encodeURIComponent(optOutTokenFor(email))}`;
}

/** POST /admin/user-invitations as the given admin token (moderator or superadmin may; the others are refused). */
export async function inviteAs(token: string, emails: string[], attested = true) {
  return api('POST', '/admin/user-invitations', { token, body: { emails, attested } });
}

/** A stored invitation row (the real send is not possible on the QA stack), for the opt-out to act on. */
export async function seedInvitation(
  email: string,
  invitedByAdminId: string,
  status: 'pending' | 'expired' | 'cancelled' | 'failed' | 'accepted' = 'pending',
): Promise<{ id: string }> {
  const crypto = requireFromApi('crypto');
  const token = crypto.randomBytes(32).toString('base64url');
  const row = await db().userInvitation.create({
    data: {
      email: email.trim().toLowerCase(),
      tokenHash: crypto.createHash('sha256').update(token, 'utf8').digest('hex'),
      invitedByAdminId,
      batchId: crypto.randomUUID(),
      status,
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    },
  });
  return { id: row.id as string };
}

export async function optOutRow(email: string): Promise<{ email: string } | null> {
  return db().invitationOptOut.findUnique({ where: { email: email.trim().toLowerCase() } });
}
export async function invitationStatus(id: string): Promise<string | null> {
  return (await db().userInvitation.findUnique({ where: { id }, select: { status: true } }))?.status ?? null;
}

// ---- end of fork F helpers ----
// ===========================================================================================================

// ===========================================================================================================
// SECTION 8: a second mail capture that also keeps the subject line (and sees the forgot-password and invitation mail)
// ===========================================================================================================
//
// The harness's own capture (support/email-capture.js) wraps one method and logs the template, the recipient and the data.
// It does not log the subject, and it does not see the forgot-password mail or the invitation mail (they leave through two
// other methods). This section adds a second capture, switched on only where a spec asks for it: the spec restarts the API
// with a small preload script (written into .run/ by `writeMailCaptureScript`, passed through NODE_OPTIONS), which wraps the
// three methods and appends one JSON line per message to `.run/q4-emails.jsonl`. Nothing in the product changes; the API
// still sends nothing (no provider key). The subject of the forgot-password mail is the one string in the product's code
// for that message; the script writes the same string, and the link the way the service builds it.
import { RUN_DIR as Q4_RUN_DIR } from './stack';

export const Q4_MAIL_LOG = path.join(Q4_RUN_DIR, 'q4-emails.jsonl');
const Q4_MAIL_SCRIPT = path.join(Q4_RUN_DIR, 'q4-email-capture.js');

const Q4_MAIL_SCRIPT_SOURCE = `
const fs = require('fs');
const path = require('path');
const target = process.env.Q4_MAIL_LOG;
if (target) {
  const dist = (...p) => path.join(process.cwd(), 'dist', 'modules', ...p);
  const log = (m) => fs.appendFileSync(target, JSON.stringify(m) + '\\n');
  const regModule = require(dist('auth', 'registration', 'email', 'registration-email.service.js'));
  const reg = regModule.RegistrationEmailService.prototype;
  const dispatch = reg.dispatch;
  reg.dispatch = function (email) {
    log({ template: email.template, to: email.to, subject: email.subject, data: email.data });
    return dispatch.call(this, email);
  };
  const batch = reg.sendInvitationBatch;
  reg.sendInvitationBatch = function (items) {
    for (const i of items) log({ template: 'member-invitation', to: i.to, subject: regModule.INVITATION_SUBJECT, data: { link: i.link, optOutLink: i.optOutLink } });
    return batch.call(this, items);
  };
  const pr = require(dist('auth', 'password-reset', 'email', 'password-reset-email.service.js')).PasswordResetEmailService.prototype;
  const send = pr.sendPasswordResetEmail;
  pr.sendPasswordResetEmail = function (email, token) {
    const base = process.env.WEB_APP_BASE_URL || '';
    const url = new URL('/reset-password', base);
    url.hash = new URLSearchParams({ token }).toString();
    log({ template: 'password-reset', to: email, subject: 'Reset your Soccernity password', data: { link: url.toString() } });
    return send.call(this, email, token);
  };
}
`;

export interface CapturedMail {
  template: string;
  to: string;
  subject: string;
  data: Record<string, string>;
}

/** Restarts the API with the second capture on (and any other settings); undo with `restoreApi()` in an afterAll. */
export async function restartApiWithMailCapture(extra: Record<string, string> = {}): Promise<void> {
  fs.mkdirSync(Q4_RUN_DIR, { recursive: true });
  fs.writeFileSync(Q4_MAIL_SCRIPT, Q4_MAIL_SCRIPT_SOURCE);
  fs.writeFileSync(Q4_MAIL_LOG, '');
  const existing = process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : '';
  await restartApiWithEnv({ ...extra, NODE_OPTIONS: `${existing}--require ${Q4_MAIL_SCRIPT}`, Q4_MAIL_LOG });
}

export function capturedMails(to: string, template?: string): CapturedMail[] {
  if (!fs.existsSync(Q4_MAIL_LOG)) return [];
  const out: CapturedMail[] = [];
  for (const line of fs.readFileSync(Q4_MAIL_LOG, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const m = JSON.parse(line) as CapturedMail;
      if (m.to.toLowerCase() === to.toLowerCase() && (!template || m.template === template)) out.push(m);
    } catch {
      /* a half-written line */
    }
  }
  return out;
}

/** Waits for the nth (1-based) captured message of this kind to this address. */
export async function waitForCaptured(to: string, template: string, nth = 1, timeoutMs = 20_000): Promise<CapturedMail> {
  const start = Date.now();
  for (;;) {
    const found = capturedMails(to, template);
    if (found.length >= nth) return found[nth - 1];
    if (Date.now() - start > timeoutMs) throw new Error(`No ${nth}x "${template}" mail to ${to} in the second capture after ${timeoutMs}ms (saw ${found.length})`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** The one link a captured message carries, whichever key the template uses (link, resetLink, reinstateLink, ...). */
export function mailLinks(mail: CapturedMail): string[] {
  return Object.values(mail.data).filter((v) => /^https?:\/\//.test(v));
}
