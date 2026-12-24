import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { api, db, loginViaUi, verifiedAccount, type Verified } from './helpers';
import { URLS } from './stack';
import { SAFE_LETTERS } from './username';

// QA Q5 (pre-launch QA, specs 92-*): shared helpers for the community, content, Sports Hub and player-side Contest and
// Competition specs. Everything here is generic; each spec keeps its own one-off seeding next to the test that uses it.
// Every name is invented. `RUN` keeps the names of one run apart from any other run's.

export const RUN = Array.from({ length: 5 }, () => SAFE_LETTERS[Math.floor(Math.random() * SAFE_LETTERS.length)]).join('');

/** Screenshots are written outside the repository. */
export const SHOTS = process.env.QA_Q5C_SHOTS ?? path.join(os.tmpdir(), 'soccernity-q5-community');
export async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

export const DESKTOP = { width: 1280, height: 900 } as const;
export const MOBILE = { width: 390, height: 844 } as const;

export type { Verified };

/** A verified adult with a username (the harness's usual account). */
export function adult(label: string): Promise<Verified> {
  return verifiedAccount(label, 30);
}
/** An under-18 whose guardian has confirmed (full access, still a minor). */
export function confirmedMinor(label: string, age = 15): Promise<Verified> {
  return verifiedAccount(label, age);
}
/**
 * An under-18 whose guardian has NOT confirmed: the restricted-pending state. A minor with unconfirmed consent cannot set
 * a username (the API refuses it), so the account is made confirmed, with its username, and the guardian row is then put
 * back to "pending", which is the state a minor is in until the emailed link is opened. Sign in AFTER this call.
 */
export async function pendingMinor(label: string, age = 15): Promise<Verified> {
  const minor = await verifiedAccount(label, age);
  await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'pending', consentTimestamp: null } });
  return minor;
}

/** Signs in through the real login form and waits until the browser has left /login. */
export async function signIn(page: Page, who: { email: string }): Promise<void> {
  await loginViaUi(page, who.email);
  await expect(page).not.toHaveURL(/\/login/);
}

/** A feed post made through the real API. Returns the new post id. */
export async function createPost(who: { token: string }, contentText: string, extra: Record<string, unknown> = {}): Promise<string> {
  const res = await api('POST', '/posts', { token: who.token, body: { contentText, ...extra } });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
  return res.body.id as string;
}

/** A comment on a post, through the real API. Returns the comment id. */
export async function createComment(who: { token: string }, postId: string, contentText: string): Promise<string> {
  const res = await api('POST', `/posts/${postId}/comments`, { token: who.token, body: { contentText } });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
  return res.body.id as string;
}

/** `follower` follows `target`. */
export async function follow(follower: { token: string }, target: { userId: string }): Promise<void> {
  const res = await api('POST', `/users/${target.userId}/follow`, { token: follower.token });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
}

/** A match row (the Sports Hub reads these). Returns its externalRef, which is the id in /sports-hub/matches/:matchId. */
export async function seedMatch(
  key: string,
  home: string,
  away: string,
  kickoffTime: Date,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const externalRef = `qa-q5c-${key}-${RUN}`;
  await db().matchData.create({
    data: {
      externalRef,
      competition: 'QA League',
      teams: [home, away],
      status: 'scheduled',
      statusDetail: 'Not started',
      kickoffTime,
      leagueId: `qa-q5c-${RUN}`,
      leagueName: 'QA League',
      season: '2026',
      homeTeamId: `h-${key}-${RUN}`,
      homeTeamName: home,
      awayTeamId: `a-${key}-${RUN}`,
      awayTeamName: away,
      ...overrides,
    },
  });
  return externalRef;
}

/** True when the page scrolls sideways (document wider than the window). */
export async function scrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
}
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await scrollsSideways(page), 'the page scrolls sideways').toBe(false);
}

/**
 * Every control of `locator` is at least `min` px high and wide where a thumb can press it: its own box, or (where the
 * code draws a 44 px hit area with a pseudo-element around a smaller box) the area that answers a press. The second
 * case is checked by pressing-position, not by reading CSS: the point just inside the 44 px area must reach the control.
 */
export async function expectTapTargets(locator: Locator, min = 44): Promise<void> {
  await expect(locator.first(), 'no controls found to measure').toBeVisible();
  const count = await locator.count();
  for (let i = 0; i < count; i += 1) {
    const control = locator.nth(i);
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    expect(box, `control ${i} has no box`).not.toBeNull();
    const reaches = await control.evaluate(
      (el, args) => {
        const reach = (dim: number) => Math.max(0, (args.min - dim) / 2);
        const reachAt = (x: number, y: number) => {
          const hit = document.elementFromPoint(x, y);
          return hit !== null && (hit === el || el.contains(hit));
        };
        const rx = reach(args.w);
        const ry = reach(args.h);
        const cx = args.x + args.w / 2;
        const cy = args.y + args.h / 2;
        return {
          up: ry === 0 || reachAt(cx, args.y - ry + 1),
          down: ry === 0 || reachAt(cx, args.y + args.h + ry - 1),
          left: rx === 0 || reachAt(args.x - rx + 1, cy),
          right: rx === 0 || reachAt(args.x + args.w + rx - 1, cy),
        };
      },
      { x: box!.x, y: box!.y, w: box!.width, h: box!.height, min },
    );
    expect(reaches, `control ${i} (${Math.round(box!.width)}x${Math.round(box!.height)} px) is under ${min} px and its hit area does not reach ${min} px`).toEqual({
      up: true,
      down: true,
      left: true,
      right: true,
    });
  }
}

/** Nothing of `locator` is cut off on the left or right of a window of the given width. */
export async function expectInsideWidth(locator: Locator, width: number): Promise<void> {
  const box = await locator.boundingBox();
  expect(box, 'element has no box').not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
}

/** The element that has keyboard focus, as a locator-friendly description (tag + accessible name). */
export async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return '';
    return `${el.tagName.toLowerCase()}|${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 60) ?? ''}`;
  });
}

/**
 * The headers the real API sends on a cross-origin call from the web app. A stubbed answer MUST carry them: without
 * them the browser blocks the response and the page never sees the status the test meant to show.
 */
export const CORS_HEADERS = {
  'access-control-allow-origin': URLS.web,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  vary: 'Origin',
};

/** Answers a routed request with `status` and a JSON body, readable by the web app (CORS headers included). */
export function answer(route: Route, status = 500, body: unknown = { message: 'QA forced failure' }): Promise<void> {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
  return route.fulfill({ status, headers: { ...CORS_HEADERS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

/**
 * Makes the page's reads that match `url` (an API address) answer `status` until the person recovers: pressing a button
 * whose text matches `recoverOn` ("Try again" by default), or loading the page again. Why not "the first read only":
 * the dev servers run React StrictMode, which runs each load effect twice, so a stub that fails one read leaves the
 * second, duplicate read to succeed and the page never shows its error. Every other request goes through to the real API.
 */
export async function failOnce(page: Page, url: RegExp, status = 500, recoverOn: RegExp = /try again/i): Promise<void> {
  let failed = 0;
  let recovered = false;
  const install = (source: string) => {
    const pattern = new RegExp(source, 'i');
    document.addEventListener(
      'click',
      (event) => {
        const button = (event.target as HTMLElement | null)?.closest?.('button, a');
        if (button && pattern.test(`${button.textContent ?? ''} ${button.getAttribute('aria-label') ?? ''}`)) (window as unknown as { __qaRecover?: boolean }).__qaRecover = true;
      },
      true,
    );
  };
  // For pages opened after this call, and (when the stub is set after the page was opened) for the page that is open now.
  await page.addInitScript(install, recoverOn.source);
  await page.evaluate(install, recoverOn.source).catch(() => undefined);
  // A reload or a new address (a document request) counts as the person trying again; the app's own in-page route changes do not.
  page.on('request', (req) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame() && failed > 0) recovered = true;
  });
  await page.route(url, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    if (req.method() !== 'GET' || !req.url().startsWith(URLS.api) || recovered) return route.fallback();
    const pressed = await page.evaluate(() => Boolean((window as unknown as { __qaRecover?: boolean }).__qaRecover)).catch(() => false);
    if (pressed) {
      recovered = true;
      return route.fallback();
    }
    failed += 1;
    return answer(route, status);
  });
}

/** Collects the console errors of a page (for "no error text on screen" checks that also want a clean console). */
export function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}
