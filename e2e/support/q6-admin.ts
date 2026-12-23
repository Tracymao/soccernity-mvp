import * as path from 'path';
import { createRequire } from 'module';
import { expect, type Browser, type BrowserContext, type Locator, type Page, type Route } from '@playwright/test';
import { adminToken, api, db, guardianConfirmViaApi, registerViaApi, uniqueEmail, verifiedAccount, verifyEmailViaApi, type Verified } from './helpers';
import * as fs from 'fs';
import { ADMIN_CREDENTIALS, QA_REDIS_DB, REPO, URLS } from './stack';
import { pngOfWidth } from './media-fixtures';
import { nextWeekStart, weekNumberOf, weekStartFor } from '../../services/api/src/modules/public-talents/talent-week.util';

export { nextWeekStart, weekNumberOf, weekStartFor };

/** The Talents week before the one that holds `weekStart` (London calendar dates; weeks start on 1, 8, 15 and 22). */
export function prevWeekStart(weekStart: string): string {
  return weekStartFor(new Date(Date.parse(`${weekStart}T12:00:00Z`) - 24 * 3_600_000));
}

// QA Q6 (the rest of the Admin Console). Helpers shared by specs 93-*. Nothing here changes application code or the
// harness: it only adds data makers, a few page probes and a network stand-in for "the server failed" states.
// Every name is invented; every account is synthetic.

const requireFromApi = createRequire(path.join(REPO, 'services', 'api', 'package.json'));

export const RUN = Date.now().toString(36);
let counter = 0;
export const nextId = (): number => (counter += 1);

/** A staff password that passes the 12-character rule. Used only for throwaway accounts made by these specs. */
export const STAFF_PASSWORD = 'Q6-staff-pass-2026!';

export type StaffRole = 'editor' | 'moderator' | 'superadmin' | 'admin' | 'tournament_coordinator';

export interface PwAdmin {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  password: string;
  vetted: boolean;
  /** A real access token from POST /admin/auth/login (the API's own sign-in, one per account). */
  token: string;
}

/**
 * An extra staff account WITH a real password (support/helpers.ts createQaAdmin stores an unusable hash because it is only
 * ever used through a minted token). The role sweep signs these accounts in through the real Admin Console sign-in form,
 * so they need a real argon2 hash. `vetted` writes the same three columns the vetting route writes.
 */
export async function createPasswordAdmin(role: StaffRole, fullName: string, opts: { vetted?: boolean; password?: string } = {}): Promise<PwAdmin> {
  const argon2 = requireFromApi('argon2');
  const password = opts.password ?? STAFF_PASSWORD;
  const qa = await db().adminUser.findUnique({ where: { email: ADMIN_CREDENTIALS.email } });
  const email = `q6-${role.replace('_', '-')}-${RUN}-${nextId()}@soccernity.test`;
  const row = await db().adminUser.create({
    data: {
      email,
      fullName,
      passwordHash: await argon2.hash(password),
      role,
      accountStatus: 'active',
      ...(opts.vetted ? { childSafetyVetted: true, vettedAt: new Date(), vettedByAdminId: qa.id } : {}),
    },
  });
  const token = await adminToken(email, password);
  return { id: row.id, email, fullName, role, password, vetted: !!opts.vetted, token };
}

export async function deleteAdmins(...ids: string[]): Promise<void> {
  for (const id of ids) {
    // Rows other tables point at (action log) keep the account: removing them is best effort.
    await db().adminUser.delete({ where: { id } }).catch(() => undefined);
  }
}

export const superToken = (): Promise<string> => adminToken(ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password);

// ---------------------------------------------------------------------------
// Browser contexts and the real Admin Console sign-in.
// ---------------------------------------------------------------------------

export type Size = { width: number; height: number };
export const DESKTOP: Size = { width: 1280, height: 900 };
export const MOBILE: Size = { width: 390, height: 844 };

export async function newAdminContext(browser: Browser, viewport: { width: number; height: number } = DESKTOP): Promise<BrowserContext> {
  return browser.newContext({ baseURL: URLS.admin, viewport });
}

/** The sign-in form, exactly as a person uses it. Returns when the console (not /login) is showing. */
export async function signInThroughUi(page: Page, who: { email: string; password: string }): Promise<void> {
  await page.goto(`${URLS.admin}/login`);
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password').fill(who.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/login$/);
  // The shell is drawn once the profile has loaded, which is after the boot refresh has finished.
  await expect(page.locator('.admin-shell, .admin-shell--narrow').first()).toBeVisible();
}

/** The sidebar links in the order drawn, trimmed (desktop width only: below 1024px the sidebar is the Menu panel). */
export async function sidebarLabels(page: Page): Promise<string[]> {
  const links = page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link');
  const names = await links.allTextContents();
  return names.map((n) => n.trim());
}

/** Waits until the shell is up after a direct visit (the boot refresh is done), so the next visit never races the cookie rotation. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('.admin-shell, .admin-shell--narrow').first()).toBeVisible();
}

// ---------------------------------------------------------------------------
// "The server failed" stand-in for the Try again checks.
// ---------------------------------------------------------------------------

const CORS = {
  'access-control-allow-origin': URLS.admin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  vary: 'Origin',
};

export interface FailHandle {
  /** How many requests were answered with the fault so far. */
  readonly failed: () => number;
  /** Stop failing: the next request goes to the real API. */
  readonly stop: () => Promise<void>;
}

/**
 * Answers requests that match `url` with a server fault (HTTP `status`, JSON `{ message }`) for the first `times` real
 * requests (preflights are always answered), then lets the real API answer. This is the only place the specs put a stand-in in
 * front of the API, and only for the load-error states, which the real API cannot be made to produce on demand.
 */
export async function failRequests(
  page: Page,
  url: string | RegExp,
  opts: { times?: number; status?: number; message?: string; method?: string } = {},
): Promise<FailHandle> {
  const times = opts.times ?? 1;
  const status = opts.status ?? 500;
  const message = opts.message ?? 'The service is not available right now.';
  let n = 0;
  const handler = async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    if (opts.method && req.method() !== opts.method) {
      await route.fallback();
      return;
    }
    if (n >= times) {
      await route.fallback();
      return;
    }
    n += 1;
    await route.fulfill({
      status,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ statusCode: status, message }),
    });
  };
  await page.route(url, handler);
  return { failed: () => n, stop: () => page.unroute(url, handler) };
}

/**
 * Fails every matching GET until `stop()` is called. The admin runs on a Vite dev server with React.StrictMode, which
 * runs a screen's load effect twice, so a fault that fires once is answered by the second load before the error shows.
 */
export async function failLoads(page: Page, url: string | RegExp, status = 500): Promise<FailHandle> {
  return failRequests(page, url, { times: 1_000_000, method: 'GET', status });
}

/** Answers matching requests with a fixed 200 JSON body (preflights too). For the empty and "no sample content" states. */
export async function fulfillJson(page: Page, url: string | RegExp, body: unknown, status = 200): Promise<() => Promise<void>> {
  const handler = async (route: Route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  };
  await page.route(url, handler);
  return () => page.unroute(url, handler);
}

/** Holds each matching GET for `ms` before it goes to the real API, and counts them. For the "busy" states. */
export async function delayRequests(page: Page, url: string | RegExp, ms: number): Promise<{ count: () => number }> {
  let n = 0;
  await page.route(url, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    n += 1;
    await new Promise((r) => setTimeout(r, ms));
    await route.fallback();
  });
  return { count: () => n };
}

// ---------------------------------------------------------------------------
// Layout probes (desktop 1280 and mobile 390).
// ---------------------------------------------------------------------------

/** The page's own sideways scroll: scrollWidth over the viewport width. 0 means none. */
export async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth, document.body.scrollWidth - window.innerWidth));
}

const TABLE_FRAMES = [
  '.ac-table',
  '.us-table',
  '.rl-table',
  '.med-table',
  '.inv-table',
  '.cb-table',
  '.admin-dashboard__posts-frame',
  '.tl-slots',
  '.mod-table',
  '.al-table',
  '.ct-table',
  '.media-table',
].join(',');

export interface FrameProbe {
  selector: string;
  clientWidth: number;
  scrollWidth: number;
  overflowX: string;
  /** Content wider than the frame and no way to scroll to it: cut off. */
  cutOff: boolean;
  /** Content wider than the frame and the frame scrolls: reachable. */
  scrolls: boolean;
}

/**
 * For every table frame on the page: does its content fit, does it scroll sideways, or is the rest cut off. A frame whose
 * `overflow-x` is `auto` or `scroll` is one the code makes scroll; `hidden` or `clip` with wider content is cut off.
 */
export async function probeTableFrames(page: Page): Promise<FrameProbe[]> {
  return page.evaluate((selector) => {
    const out: FrameProbe[] = [];
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      const style = getComputedStyle(el);
      const wider = el.scrollWidth > el.clientWidth + 1;
      const scrollable = style.overflowX === 'auto' || style.overflowX === 'scroll';
      out.push({
        selector: `${el.tagName.toLowerCase()}.${Array.from(el.classList).join('.')}`,
        clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth,
        overflowX: style.overflowX,
        cutOff: wider && !scrollable,
        scrolls: wider && scrollable,
      });
    });
    return out;
  }, TABLE_FRAMES);
}

/** Buttons and links that are visible, drawn smaller than `min` px in either direction (mobile tap targets). */
export async function smallTargets(page: Page, scope: string, min = 44): Promise<string[]> {
  return page.evaluate(
    ([sel, size]) => {
      const bad: string[] = [];
      document.querySelectorAll<HTMLElement>(`${sel} button, ${sel} a`).forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (r.height < (size as number) - 0.5 || r.width < (size as number) - 0.5) {
          bad.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      });
      return bad;
    },
    [scope, min] as const,
  );
}

// ---------------------------------------------------------------------------
// Dialog keyboard checks.
// ---------------------------------------------------------------------------

/** Is the element that has focus inside `dialog`? */
export async function focusIsInside(page: Page, dialog: Locator): Promise<boolean> {
  const handle = await dialog.elementHandle();
  if (!handle) return false;
  return page.evaluate((root) => !!document.activeElement && root.contains(document.activeElement), handle);
}

/** Does `opener` hold focus right now? */
export async function hasFocus(opener: Locator): Promise<boolean> {
  return opener.evaluate((el) => el === document.activeElement);
}

// ---------------------------------------------------------------------------
// Media, articles, categories.
// ---------------------------------------------------------------------------

export interface MediaAssetRow {
  id: string;
  url: string;
  type: string;
  size: number;
  createdAt: string;
}

/** POST /admin/media/upload with a small real PNG (the fake object store takes it). The name is part of the stored key. */
export async function uploadPng(token: string, name: string, width = 64): Promise<MediaAssetRow> {
  const form = new FormData();
  form.append('file', new Blob([pngOfWidth(width) as BlobPart], { type: 'image/png' }), name);
  const res = await fetch(`${URLS.api}/admin/media/upload`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  const text = await res.text();
  if (res.status !== 201 && res.status !== 200) throw new Error(`media upload failed ${res.status} ${text}`);
  return JSON.parse(text) as MediaAssetRow;
}

export async function makeCategory(token: string, name: string): Promise<{ id: string; name: string; slug: string; status: string }> {
  const res = await api('POST', '/admin/categories', { token, body: { name } });
  if (res.status !== 201 && res.status !== 200) throw new Error(`category failed ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

// ---------------------------------------------------------------------------
// Talents.
// ---------------------------------------------------------------------------

export interface Clip {
  userId: string;
  username: string;
  postId: string;
  token: string;
}

/**
 * One clip that passes every rule the Talents shortlist checks (support/q6-admin.ts only seeds INPUTS: an adult with a username
 * and a public profile, a post made now with one approved 20-second video, and the author's "feature on Home" opt-in). Every
 * decision (shortlist, cap, cooldown, publish) is the API's own.
 */
export async function seedTalentClip(label: string, opts: { duration?: number; age?: number } = {}): Promise<Clip> {
  const acct: Verified = await verifiedAccount(`tl${label}`, opts.age ?? 30);
  const { token, username } = acct;
  const file = `q6-${RUN}-${nextId()}.mp4`;
  const url = `http://localhost:3191/qa-media/post-media/${acct.userId}/${file}`;
  const post = await db().post.create({ data: { authorId: acct.userId, contentText: `Training clip ${label}`, mediaUrls: [url] }, select: { id: true } });
  await db().postMedia.create({
    data: {
      uploaderId: acct.userId,
      postId: post.id,
      kind: 'video',
      declaredContentType: 'video/mp4',
      declaredSize: 1000,
      uploadState: 'ready',
      status: 'approved',
      decisionSource: 'auto',
      decidedAt: new Date(),
      publishedAt: new Date(),
      publicUrl: url,
      publicKey: `post-media/${acct.userId}/${file}`,
      contentType: 'video/mp4',
      byteSize: 1000,
      durationSeconds: opts.duration ?? 20,
    },
  });
  await db().postFeatureConsent.create({ data: { postId: post.id, userId: acct.userId, grantedAt: new Date() } });
  return { userId: acct.userId, username, postId: post.id as string, token };
}

/** Removes the weeks (and their slots) a spec made, so the public Home slate is back as it was. */
export async function dropTalentWeeks(weekStarts: string[]): Promise<void> {
  for (const weekStart of weekStarts) {
    const week = await db().talentWeek.findUnique({ where: { weekStart } });
    if (!week) continue;
    await db().talentSlateItem.deleteMany({ where: { weekId: week.id } });
    await db().talentWeek.delete({ where: { id: week.id } }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// The server's calendar (Europe/London), for the Contest and Talents specs.
// ---------------------------------------------------------------------------

/** The API's own idea of "now": the Contest list answers it (it follows the API's test clock when one is set). */
export async function serverNow(token: string): Promise<Date> {
  const res = await api('GET', '/admin/contest/cycles', { token });
  if (res.status !== 200) throw new Error(`contest list failed ${res.status}`);
  return new Date(res.body.serverNowIso as string);
}

const londonParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
export function londonOf(at: Date): { year: number; month: number; day: number; hour: number; minute: number } {
  const p = Object.fromEntries(londonParts.formatToParts(at).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour) % 24, minute: Number(p.minute) };
}
export const monthKeyOf = (at: Date): string => {
  const l = londonOf(at);
  return `${l.year}-${String(l.month).padStart(2, '0')}`;
};
/** "YYYY-MM" `n` months after the London month of `at`. */
export function monthKeyPlus(at: Date, n: number): string {
  const l = londonOf(at);
  const idx = l.year * 12 + (l.month - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Date-of-birth correction across an age line.
// ---------------------------------------------------------------------------

export const DOB_REASON = 'Support ticket confirmed the earlier entry was wrong.';

export interface ChildWithGuardian {
  userId: string;
  email: string;
  guardianEmail: string;
  name: string;
}

/** A 17-year-old with a CONFIRMED guardian (the guardian opened the emailed link). Moving them to adult crosses the 18 line. */
export async function minorWithConfirmedGuardian(label: string, displayName: string): Promise<ChildWithGuardian> {
  const acct = await registerViaApi({ age: 17, label, displayName });
  await verifyEmailViaApi(acct);
  await guardianConfirmViaApi(acct);
  return { userId: acct.userId, email: acct.email, guardianEmail: acct.guardianEmail as string, name: displayName };
}

/** A date of birth that makes someone `age` years old (plus six months), as YYYY-MM-DD. */
export function isoForAge(age: number): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - 6);
  d.setUTCFullYear(d.getUTCFullYear() - age);
  d.setUTCDate(Math.min(d.getUTCDate(), 28));
  return d.toISOString().slice(0, 10);
}

export { uniqueEmail };

// ---------------------------------------------------------------------------
// Staff password reset links (Redis only, namespace "admin:password-reset").
// ---------------------------------------------------------------------------

/**
 * Lets every outstanding staff reset link expire, the way time would (Redis expires the keys). The specs run one at a time, so
 * this only ever touches links made by the spec that calls it.
 */
export async function expireStaffResetLinks(): Promise<number> {
  const Redis = requireFromApi('ioredis');
  let raw = process.env.QA_BASE_REDIS_URL;
  if (!raw) {
    const text = fs.existsSync(path.join(REPO, '.env')) ? fs.readFileSync(path.join(REPO, '.env'), 'utf8') : '';
    const line = text.split(/\r?\n/).find((l) => l.startsWith('REDIS_URL='));
    raw = line ? line.slice('REDIS_URL='.length).replace(/^"|"$/g, '') : 'redis://localhost:6379';
  }
  const redis = new Redis(`${raw.replace(/\/\d+$/, '')}/${QA_REDIS_DB}`);
  try {
    const keys: string[] = await redis.keys('admin:password-reset*');
    for (const key of keys) await redis.pexpire(key, 1);
    await new Promise((r) => setTimeout(r, 30));
    return keys.length;
  } finally {
    await redis.quit();
  }
}

/**
 * Makes a staff "set a new password" link the way the API's own store does (Redis, namespace `admin:password-reset`, one live
 * link per account, a newer one replaces the older). The harness has no mail provider, so the real "Send link" answers 503 and
 * withdraws its token (the product's own rule); a link that opens needs a token made here. Returns the raw token.
 */
export async function mintStaffResetToken(adminId: string, ttlMinutes = 60): Promise<string> {
  const { randomBytes, randomUUID, scryptSync } = await import('crypto');
  const Redis = requireFromApi('ioredis');
  let raw = process.env.QA_BASE_REDIS_URL;
  if (!raw) {
    const text = fs.existsSync(path.join(REPO, '.env')) ? fs.readFileSync(path.join(REPO, '.env'), 'utf8') : '';
    const line = text.split(/\r?\n/).find((l) => l.startsWith('REDIS_URL='));
    raw = line ? line.slice('REDIS_URL='.length).replace(/^"|"$/g, '') : 'redis://localhost:6379';
  }
  const redis = new Redis(`${raw.replace(/\/\d+$/, '')}/${QA_REDIS_DB}`);
  try {
    const id = randomUUID();
    const secret = randomBytes(32).toString('base64url');
    const salt = randomBytes(16);
    const secretHash = `scrypt$${salt.toString('hex')}$${scryptSync(secret, salt, 32).toString('hex')}`;
    const ttlMs = ttlMinutes * 60_000;
    const links = `admin:password-reset:links:${adminId}`;
    await redis.set(`admin:password-reset:token:${id}`, JSON.stringify({ userId: adminId, secretHash }), 'PX', ttlMs);
    await redis.zadd(links, Date.now(), id);
    await redis.pexpire(links, ttlMs);
    // One live link per staff account: the older ones are withdrawn.
    for (;;) {
      if ((await redis.zcard(links)) <= 1) break;
      const popped: string[] = await redis.zpopmin(links);
      if (popped.length === 0) break;
      await redis.del(`admin:password-reset:token:${popped[0]}`);
    }
    return `${id}.${secret}`;
  } finally {
    await redis.quit();
  }
}
export const staffResetLink = (token: string): string => `${URLS.admin}/reset-password?token=${token}`;

// ---------------------------------------------------------------------------
// Invitations.
// ---------------------------------------------------------------------------

/** One invitation row written straight into Postgres (the harness has no mail provider, so the real send path cannot make a "pending" one). */
export async function seedInvitation(
  adminId: string,
  email: string,
  opts: { status?: string; sentHoursAgo?: number; expiresInDays?: number; sendError?: string | null } = {},
): Promise<{ id: string; email: string }> {
  const { randomBytes, randomUUID } = await import('crypto');
  const ago = (opts.sentHoursAgo ?? 1) * 3_600_000;
  const row = await db().userInvitation.create({
    data: {
      email,
      tokenHash: randomBytes(32).toString('hex'),
      invitedByAdminId: adminId,
      batchId: randomUUID(),
      status: opts.status ?? 'pending',
      sendError: opts.sendError ?? null,
      createdAt: new Date(Date.now() - ago),
      lastSentAt: new Date(Date.now() - ago),
      expiresAt: new Date(Date.now() + (opts.expiresInDays ?? 14) * 86_400_000),
    },
  });
  return { id: row.id, email };
}

/** A minimal .xlsx (one sheet of text cells) built with the zip library the Admin app already depends on. */
export function makeXlsx(rows: string[][]): Buffer {
  const { zipSync, strToU8 } = createRequire(path.join(REPO, 'apps', 'admin', 'package.json'))('fflate') as {
    zipSync: (files: Record<string, Uint8Array>) => Uint8Array;
    strToU8: (text: string) => Uint8Array;
  };
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const col = (i: number) => String.fromCharCode(65 + i);
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
    .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join('')}</row>`)
    .join('')}</sheetData></worksheet>`;
  const files = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
  };
  return Buffer.from(zipSync(files));
}

/** Presses "Try again" on a load error. If the screen draws none the test fails at once with a plain message instead of waiting out the test timeout. */
export async function tryAgain(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Try again' }).first();
  await expect(button, 'the load error offers a "Try again" button').toBeVisible({ timeout: 5_000 });
  await button.click();
}
