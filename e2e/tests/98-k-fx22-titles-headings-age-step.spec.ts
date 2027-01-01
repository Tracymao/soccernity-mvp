import { expect, test, type Browser, type Page } from '@playwright/test';
import { checkBothWidths, darkWebContext, settle } from '../support/dark';
import { SIGNED_IN_ROUTES, SIGNED_OUT_ROUTES, visit, type Route, type Who } from '../support/dark-routes';
import { webWorld, type WebWorld } from '../support/dark-world';
import { api, db, dobForAge, fillAgeGate, loginViaUi, type Dob, ownHeading } from '../support/helpers';
import { seedMatch } from '../support/q5-community';
import { URLS } from '../support/stack';

// Pre-launch FX22: the web changes of #1514, which merged while FX22 was running. Every route's tab title, one h1 and
// one main; the tables on the Privacy Policy; the sign-up age step; the footer year; and which matches count as live.

let world: WebWorld;

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await webWorld();
});

// ---- Titles, one h1, one main --------------------------------------------------------------------------------------

/** The name each address gives the tab (app/router.tsx). The first match wins. */
const TITLES: Array<[RegExp, string]> = [
  [/^\/login$/, 'Log in'],
  [/^\/signup$/, 'Sign up'],
  [/^\/signup\/clubs$/, 'Choose your clubs'],
  [/^\/forgot-password$/, 'Forgot password'],
  [/^\/reset-password$/, 'Reset password'],
  [/^\/account\/inactive$/, 'Inactive account'],
  [/^\/verify-email\/prompt$/, 'Verify your email'],
  [/^\/verify-email$/, 'Verify email'],
  [/^\/create-profile$/, 'Create your profile'],
  [/^\/continue$/, 'Continue'],
  [/^\/guardian-consent$/, 'Guardian consent'],
  [/^\/guardian-consent\/change-email$/, 'Change guardian email'],
  [/^\/guardian-consent\/confirm$/, 'Guardian consent'],
  [/^\/guardian-consent\/withdraw$/, 'Withdraw guardian consent'],
  [/^\/guardian-consent\/reinstate$/, 'Reinstate an account'],
  [/^\/guardian-consent\/feature$/, 'Guardian permission for a clip'],
  [/^\/guardian-consent\/team$/, 'Guardian permission for a team'],
  [/^\/guardian-consent\/tournament$/, 'Guardian permission for a tournament'],
  [/^\/guardian-consent\/tournament\/withdraw$/, 'Withdraw tournament permission'],
  [/^\/two-factor-recovery\/confirm$/, 'Confirm two-factor recovery'],
  [/^\/two-factor-recovery\/cancel$/, 'Cancel two-factor recovery'],
  [/^\/two-factor-recovery\/guardian$/, 'Approve two-factor recovery'],
  [/^\/email-change\/confirm$/, 'Confirm email change'],
  [/^\/invitations\/opt-out$/, 'Invitation preferences'],
  [/^\/terms$/, 'Terms of Service'],
  [/^\/privacy$/, 'Privacy Policy'],
  [/^\/sports-hub$/, 'Sports Hub'],
  [/^\/sports-hub\/matches\/[^/]+$/, 'Match centre'],
  [/^\/blog$/, 'Blog'],
  [/^\/blog\/[^/]+$/, 'Article'],
  [/^\/scouting$/, 'Scouting'],
  [/^\/academy$/, 'Academy'],
  [/^\/contact$/, 'Contact us'],
  [/^\/community$/, 'Community'],
  [/^\/competitions$/, 'Competitions'],
  [/^\/competitions\/[^/]+$/, 'Competition'],
  [/^\/competitions\/[^/]+\/(predict|entries\/[^/]+)$/, 'Your predictions'],
  [/^\/competitions\/[^/]+\/enter$/, 'Enter competition'],
  [/^\/competitions\/[^/]+\/vote$/, 'Competition voting'],
  [/^\/posts\/[^/]+$/, 'Post'],
  [/^\/search$/, 'Search'],
  [/^\/banter$/, 'Bants'],
  [/^\/banter\/[^/]+$/, 'Bants room'],
  [/^\/messages$/, 'Messages'],
  [/^\/messages\/new$/, 'New message'],
  [/^\/messages\/[^/]+$/, 'Conversation'],
  [/^\/clubs$/, 'Clubs'],
  [/^\/clubs\/[^/]+$/, 'Club'],
  [/^\/grassroots$/, 'Grassroots'],
  [/^\/grassroots\/register$/, 'Register a team'],
  [/^\/grassroots\/tournaments$/, 'Tournaments'],
  [/^\/grassroots\/tournaments\/[^/]+$/, 'Tournament'],
  [/^\/grassroots\/tournaments\/[^/]+\/areas\/[^/]+$/, 'Tournament area'],
  [/^\/grassroots\/tournaments\/[^/]+\/fixtures$/, 'Tournament fixtures'],
  [/^\/grassroots\/tournaments\/[^/]+\/results$/, 'Tournament results'],
  [/^\/grassroots\/tournaments\/[^/]+\/tables$/, 'Tournament tables'],
  [/^\/grassroots\/tournaments\/[^/]+\/bracket$/, 'Tournament bracket'],
  [/^\/grassroots\/tournaments\/[^/]+\/matches\/[^/]+$/, 'Tournament match'],
  [/^\/grassroots\/tournaments\/[^/]+\/enter$/, 'Enter a tournament'],
  [/^\/grassroots\/tournaments\/entries\/[^/]+\/players\/add$/, 'Add players'],
  [/^\/grassroots\/my-tournaments$/, 'My tournaments'],
  [/^\/grassroots\/my-tournaments\/[^/]+\/age-proof$/, 'Age proof'],
  [/^\/grassroots\/my-tournaments\/[^/]+\/consent$/, 'Tournament consent'],
  [/^\/grassroots\/fixtures\/[^/]+$/, 'Grassroots fixture'],
  [/^\/grassroots\/[^/]+$/, 'Grassroots team'],
  [/^\/grassroots\/[^/]+\/fixtures\/new$/, 'Schedule a fixture'],
  [/^\/groups$/, 'Groups'],
  [/^\/groups\/new$/, 'Create a group'],
  [/^\/groups\/[^/]+$/, 'Group'],
  [/^\/leaderboard$/, 'Leaderboard'],
  [/^\/contest$/, 'Contest'],
  [/^\/contest\/voting$/, 'Contest voting'],
  [/^\/contest\/past$/, 'Past contests'],
  [/^\/contest\/past\/[^/]+$/, 'Past contest'],
  [/^\/report$/, 'Report a concern'],
  [/^\/profile$/, 'Your profile'],
  [/^\/users\/[^/]+$/, 'Profile'],
  [/^\/notifications$/, 'Notifications'],
  [/^\/follow-requests$/, 'Follow requests'],
  [/^\/feature-on-home\/[^/]+$/, 'Feature on Home'],
  [/^\/settings$/, 'Settings'],
  [/^\/settings\/menu$/, 'Settings menu'],
  [/^\/settings\/account$/, 'Account settings'],
  [/^\/settings\/account\/change-password$/, 'Change password'],
  [/^\/settings\/account\/information$/, 'Account information'],
  [/^\/settings\/account\/information\/change-email$/, 'Change email'],
  [/^\/settings\/account\/deactivate$/, 'Deactivate account'],
  [/^\/settings\/account\/delete$/, 'Delete account'],
  [/^\/settings\/account\/club-representation$/, 'Club representation'],
  [/^\/settings\/privacy$/, 'Privacy settings'],
  [/^\/settings\/privacy\/blocked$/, 'Blocked users'],
  [/^\/settings\/privacy\/direct-messages$/, 'Direct message settings'],
  [/^\/settings\/privacy\/your-posts$/, 'Your posts settings'],
  [/^\/settings\/privacy\/download-data$/, 'Download my data'],
  [/^\/settings\/security$/, 'Security'],
  [/^\/settings\/security\/two-factor$/, 'Two-factor authentication'],
  [/^\/settings\/notifications$/, 'Notification preferences'],
  [/^\/settings\/notifications\/filters$/, 'Notification filters'],
  [/^\/settings\/notifications\/push$/, 'Push notifications'],
  [/^\/settings\/notifications\/email$/, 'Email notifications'],
  [/^\/settings\/notifications\/muted-accounts$/, 'Muted accounts'],
  [/^\/settings\/display$/, 'Display settings'],
  [/^\/settings\/display\/accessibility$/, 'Accessibility'],
  [/^\/settings\/display\/density$/, 'Display settings'],
  [/^\/settings\/display\/language$/, 'Language'],
  [/^\/settings\/display\/data-usage$/, 'Data usage'],
];

/** The two pages named after what they load. */
async function loadedName(path: string): Promise<string | null> {
  if (path === `/blog/${world.articleId}`) return (await api('GET', `/articles/${world.articleId}`)).body.title as string;
  if (path === `/sports-hub/matches/${world.matchRef}`) {
    const match = (await api('GET', `/sports/matches/${world.matchRef}`)).body;
    return `${match.homeTeam.name} v ${match.awayTeam.name}`;
  }
  return null;
}

async function checkNames(page: Page, route: Route): Promise<void> {
  await visit(page, route, world);
  const path = new URL(page.url()).pathname;
  let title = 'Soccernity';
  if (path !== '/') {
    const name = route.notFound ? 'Page not found' : ((await loadedName(path)) ?? TITLES.find(([at]) => at.test(path))?.[1]);
    expect(name, `no expected title for ${path}`).toBeTruthy();
    title = `${name} | Soccernity`;
  }
  await expect.soft(page).toHaveTitle(title);
  await expect.soft(page.getByRole('heading', { level: 1 }), `${path}: h1`).toHaveCount(1);
  await expect.soft(page.getByRole('main'), `${path}: main`).toHaveCount(1);
}

// The signed-out pages that show nothing but a request to sign in, and are not in the signed-out dark sweep.
const EXTRA_SIGNED_OUT: Route[] = [
  { name: 'my tournaments', path: () => '/grassroots/my-tournaments', lands: 'any' },
  { name: 'proof of age', path: (w) => `/grassroots/my-tournaments/${w.tournament.playerId}/age-proof`, lands: 'any' },
  { name: 'player consent', path: (w) => `/grassroots/my-tournaments/${w.tournament.playerId}/consent`, lands: 'any' },
];

test('every route, signed out: the tab title, one h1 and one main', async ({ browser }) => {
  test.setTimeout(600_000);
  for (const route of [...SIGNED_OUT_ROUTES, ...EXTRA_SIGNED_OUT]) {
    await test.step(route.name, async () => {
      const context = await browser.newContext({ baseURL: URLS.web });
      await checkNames(await context.newPage(), route);
      await context.close();
    });
  }
});

test('every route, signed in: the tab title, one h1 and one main', async ({ browser }) => {
  test.setTimeout(900_000);
  const sessions = new Map<Who, Page>();
  const pageFor = async (who: Who): Promise<Page> => {
    const known = sessions.get(who);
    if (known) return known;
    const page = await (await browser.newContext({ baseURL: URLS.web })).newPage();
    await loginViaUi(page, world[who].email);
    await expect(page).not.toHaveURL(/\/login/);
    await settle(page);
    sessions.set(who, page);
    return page;
  };
  for (const route of SIGNED_IN_ROUTES) {
    await test.step(`${route.as}: ${route.name}`, async () => checkNames(await pageFor(route.as), route));
  }
  for (const page of sessions.values()) await page.context().close();
});

// ---- Privacy Policy tables ----------------------------------------------------------------------------------------

test('Privacy Policy: each table area is reached with Tab, has a name and a focus ring, and scrolls with the keys', async ({
  browser,
}) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    const context = await browser.newContext({ baseURL: URLS.web, colorScheme, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/privacy');
    const tables = page.locator('.legal-table-wrap');
    await expect(tables.first()).toBeVisible();
    const first = page.getByRole('region', { name: /^Table: \S/ }).first();
    await expect(first).toHaveAttribute('tabindex', '0');
    let reached = false;
    for (let i = 0; i < 60 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      reached = await first.evaluate((el) => el === document.activeElement);
    }
    expect(reached, `${colorScheme}: the first table area is reached with Tab`).toBe(true);
    await expect(first).toHaveCSS('outline-style', 'solid');
    await expect(first).toHaveCSS('outline-width', '2px');
    expect(await first.evaluate((el) => el.scrollWidth > el.clientWidth), `${colorScheme}: wider than a phone`).toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => first.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await context.close();
  }
});

// ---- Footer -------------------------------------------------------------------------------------------------------

test('the footer shows the current year', async ({ page }) => {
  await page.goto('/');
  const year = await page.evaluate(() => new Date().getFullYear());
  await expect(page.locator('.sn-footer__legal')).toContainText(`Copyright © ${year} Soccernity.`);
});

// ---- Sign-up age step ---------------------------------------------------------------------------------------------

const KEY = 'soccernity.signup.under18.v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const HELD = /We can.t change that date here/;

const enterDate = async (page: Page, dob: Dob) => fillAgeGate(page, dob, 'GB');

/** An under-18 date, then Back from the guardian step, then an adult date in its place. */
async function childThenAdult(page: Page): Promise<void> {
  await page.goto('/signup');
  await enterDate(page, dobForAge(15));
  await expect(page.getByRole('heading', { name: /Ask a parent or guardian/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await enterDate(page, dobForAge(30));
}

const held = (page: Page) => page.getByRole('heading', { level: 1, name: HELD });
const register = (page: Page) => ownHeading(page, { name: 'Register' });

async function freshWeb(browser: Browser): Promise<Page> {
  return (await browser.newContext({ baseURL: URLS.web })).newPage();
}

test('an age over 120 is not a valid date of birth; 120 still goes on', async ({ page }) => {
  await page.goto('/signup');
  await enterDate(page, dobForAge(121));
  await expect(page.getByRole('alert')).toHaveText('Enter a valid date of birth.');
  await enterDate(page, dobForAge(120));
  await expect(register(page)).toBeVisible();
});

test('after an under-18 date, an adult date is held for 24 hours, and only an expiry time is kept', async ({ browser }) => {
  const page = await freshWeb(browser);
  const before = Date.now();
  await childThenAdult(page);
  await expect(held(page)).toBeVisible();
  await expect(register(page)).toHaveCount(0);
  // The wording is cleared (#1515): no drafting tag shows.
  await expect(page.getByText(/COPY PENDING/)).toHaveCount(0);

  // Nothing but the expiry time is stored.
  const stored = await page.evaluate(() => ({ local: { ...window.localStorage }, session: { ...window.sessionStorage } }));
  const expiresAt = Number(stored.local[KEY]);
  expect(expiresAt).toBeGreaterThanOrEqual(before + DAY_MS - 5_000);
  expect(expiresAt).toBeLessThanOrEqual(Date.now() + DAY_MS + 5_000);
  const everything = JSON.stringify(stored);
  for (const dob of [dobForAge(15), dobForAge(30)]) {
    expect(everything).not.toContain(dob.iso);
    expect(everything).not.toContain(dob.year);
  }

  // "Back" is the date step, empty.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  for (const label of ['Day of birth', 'Month of birth', 'Year of birth', 'Country you live in']) {
    await expect(page.getByLabel(label)).toHaveValue('');
  }
  // It survives a reload, and a child's date still goes to the guardian step.
  await page.reload();
  await enterDate(page, dobForAge(30));
  await expect(held(page)).toBeVisible();
  await page.getByRole('link', { name: 'Contact us' }).first().click();
  await expect(page).toHaveURL(/\/contact$/);
  await page.goto('/signup');
  await enterDate(page, dobForAge(15));
  await expect(page.getByRole('heading', { name: /Ask a parent or guardian/ })).toBeVisible();

  // A day later the note is gone and an adult date goes on.
  await page.clock.setFixedTime(new Date(Date.now() + DAY_MS + 60_000));
  await page.goto('/signup');
  await enterDate(page, dobForAge(30));
  await expect(register(page)).toBeVisible();
  expect(await page.evaluate((key) => window.localStorage.getItem(key), KEY)).toBeNull();
  await page.context().close();
});

test('the note is also kept after a date under 5', async ({ page }) => {
  await page.goto('/signup');
  await enterDate(page, dobForAge(4));
  await page.getByRole('button', { name: 'Back to sign up' }).click();
  await enterDate(page, dobForAge(30));
  await expect(held(page)).toBeVisible();
});

test('with storage blocked the date is held while the page is open, and sign-up still works after a reload', async ({ browser }) => {
  const page = await freshWeb(browser);
  await page.addInitScript((key) => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      const real = Storage.prototype[method] as (...args: string[]) => unknown;
      Storage.prototype[method] = function (this: Storage, ...args: string[]) {
        if (args[0] === key) throw new DOMException('blocked', 'SecurityError');
        return real.apply(this, args) as never;
      } as never;
    }
  }, KEY);
  await childThenAdult(page);
  await expect(held(page)).toBeVisible();
  await page.reload();
  await enterDate(page, dobForAge(30));
  await expect(register(page)).toBeVisible();
  await page.context().close();
});

test('the held screen is readable on a dark device at 1280 and 390px', async ({ browser }, testInfo) => {
  const context = await darkWebContext(browser, 1280);
  const page = await context.newPage();
  await checkBothWidths(page, testInfo, 'sign up, date held', {
    open: async () => {
      await childThenAdult(page);
      await expect(held(page)).toBeVisible();
    },
  });
  await context.close();
});

// ---- Live matches -------------------------------------------------------------------------------------------------

test('a match is listed as live for 4 hours after kick-off, and the home page counts every page of live matches', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  const live = { status: 'live', statusDetail: "12'", homeScore: 0, awayScore: 0 };
  const run = Date.now().toString(36);
  const refs: string[] = [];
  try {
    refs.push(await seedMatch('fx22-old', `Old Home ${run}`, `Old Away ${run}`, hoursAgo(5), live));
    // More than one page of 50.
    for (let i = 0; i < 52; i += 1) {
      refs.push(await seedMatch(`fx22-live-${i}`, `Live Home ${i} ${run}`, `Live Away ${i} ${run}`, hoursAgo(1), live));
    }

    const listed: Array<{ homeTeam: { name: string } }> = [];
    let cursor: string | null = null;
    do {
      const res: { status: number; body: any } = await api('GET', `/sports/live-scores?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      expect(res.status).toBe(200);
      listed.push(...res.body.items);
      cursor = res.body.nextCursor ?? null;
    } while (cursor);
    const names = listed.map((match) => match.homeTeam.name);
    expect(names).not.toContain(`Old Home ${run}`);
    expect(names.filter((name) => name.endsWith(run))).toHaveLength(52);
    expect(listed.length).toBeGreaterThan(50);

    await page.goto('/');
    await expect(page.locator('.home-hero-livepill')).toHaveText(`${listed.length} live now`);
    await expect(page.getByText(`Old Home ${run}`)).toHaveCount(0);
  } finally {
    await db().matchData.deleteMany({ where: { externalRef: { in: refs } } });
  }
});
