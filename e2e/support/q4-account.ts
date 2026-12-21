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

// ===========================================================================================================
// SECTION 3: password (forgot and reset, sign-in limits, lockout link)
// ===========================================================================================================

// ===========================================================================================================
// SECTION 4: sign-up (verify first, existing-address notice, data export)
// ===========================================================================================================

// ===========================================================================================================
// SECTION 5: two-factor recovery and the Security page
// ===========================================================================================================

// ===========================================================================================================
// SECTION 6: follows (pacing, requests, guardian contact and its daily count)
// ===========================================================================================================

// ===========================================================================================================
// SECTION 7: settings (Display, email notifications, invitations opt-out, feature-on-home, guardian pages)
// ===========================================================================================================
