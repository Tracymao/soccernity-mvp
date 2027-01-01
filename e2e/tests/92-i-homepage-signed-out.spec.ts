import { createHash } from 'node:crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import { api, createQaAdmin, db, verifiedAccount, type QaAdmin } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  collectPageErrors,
  expectInsideWidth,
  expectNoSidewaysScroll,
  seedMatch,
  shot,
  signIn,
} from '../support/q5-community';
import { URLS } from '../support/stack';

// Q5 (92-i): the signed-out homepage "/" (apps/web HomePage.tsx, HomeHeroCard.tsx, HomeTalentClips.tsx) and what feeds it:
// the hero live-scores card, "Today's Fixtures", the Talents clips, the Blog stories, the fixed copy, the document's meta
// tags and robots, and the redirect of a signed-in visitor to /community. Desktop 1280 and mobile 390.
//
// Where the data comes from:
//  - Rules of the page (how many tabs and rows, what is first, empty / error / loading states, the 60 second refresh) are
//    tested with the browser answering the page's own reads (page.route, same shapes as the API): the shared test database
//    holds every other spec's matches and articles, so only a stub makes "no live matches" or "five articles" certain.
//    Nothing but those reads is replaced; the page itself is the real one.
//  - "Real feed" tests seed rows in the database (matches, articles through the admin API, a Talents week) and compare what
//    the page shows with what the real API answers for the same read.
//  - The Talents rules about who may appear (age, guardian approval, withdrawal, length of clip) run against the real API and
//    database: a slate is written straight to the database, then the public read is checked.
//
// Decisions the tests are written to:
//  - A load error reads "Couldn't load this right now. Please try again." (CH-H28) and offers "Try again" (founder decision
//    2026-12-20). The homepage has no such error text: a section whose read fails is simply left out (the hero card, the
//    fixtures strip, the stories and the clips each hide), which is what the code does and the comments in the page state; those
//    tests assert that behaviour and that the rest of the page still works.
//  - The site is not indexable outside a production build with the launch-gate switch: the QA stack runs the web app in dev
//    mode, so every page says "noindex, nofollow" and /robots.txt disallows everything. The indexable path (canonical, og:url,
//    og:image, summary_large_image) is unit-tested in apps/web/vite-plugins/documentBasics.test.ts and cannot be reached here.

const DAY = 86_400_000;
const HOUR = 3_600_000;

const todayUtc = () => new Date().toISOString().slice(0, 10);
const hhmm = (d: Date | string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(typeof d === 'string' ? new Date(d) : d);
const dmy = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const DESCRIPTION =
  'Live football scores, stories and a home for grassroots teams. Soccernity is where the whole game lives, from Sunday leagues to the Premier League.';

// ---------------------------------------------------------------------------------------------------------------------
// The browser answers the page's own reads (shapes copied from the API's list responses).
// ---------------------------------------------------------------------------------------------------------------------
type Item = Record<string, any>;
type Feed<T> = T | 'fail' | Promise<T> | (() => T);
interface Feeds {
  live?: Feed<Item[]>;
  finished?: Feed<Item[]>;
  scheduled?: Feed<Item[]>;
  recent?: Feed<{ date: string | null; items: Item[] }>;
  articles?: Feed<Item[]>;
  talents?: Feed<any>;
}

let seq = 0;
function match(o: {
  league?: string;
  leagueId?: string | null;
  rank?: number | null;
  status?: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled';
  home?: string;
  away?: string;
  hs?: number | null;
  as?: number | null;
  detail?: string | null;
  venue?: string | null;
  kickoff?: Date;
  id?: string;
}): Item {
  seq += 1;
  const league = o.league ?? `Stub League ${RUN}`;
  const status = o.status ?? 'scheduled';
  const homeScore = o.hs === undefined ? (status === 'scheduled' ? null : 0) : o.hs;
  const awayScore = o.as === undefined ? (status === 'scheduled' ? null : 0) : o.as;
  return {
    id: o.id ?? `qa-q5i-stub-${RUN}-${seq}`,
    competition: league,
    league: { id: o.leagueId === undefined ? `lg-${league}` : o.leagueId, name: league, season: '2026', round: null, rank: o.rank ?? null, country: null },
    venue: o.venue ?? null,
    kickoffTime: (o.kickoff ?? new Date()).toISOString(),
    status,
    statusDetail: o.detail ?? null,
    homeTeam: { id: `h${seq}`, name: o.home ?? `Home ${seq} ${RUN}`, logo: null },
    awayTeam: { id: `a${seq}`, name: o.away ?? `Away ${seq} ${RUN}`, logo: null },
    homeScore,
    awayScore,
    score: homeScore === null || awayScore === null ? null : `${homeScore}-${awayScore}`,
  };
}

function article(n: number, extra: Item = {}): Item {
  return {
    id: `qa-q5i-art-${RUN}-${n}`,
    title: `Story ${n} headline ${RUN}`,
    excerpt: `Excerpt of story ${n}.`,
    publishedAt: new Date(Date.now() - n * DAY).toISOString(),
    category: { id: `c${n}`, name: `Category ${n}`, slug: `category-${n}` },
    author: `Writer ${n}`,
    coverImage: null,
    ...extra,
  };
}

function clip(n: number, extra: Item = {}): Item {
  return {
    position: n,
    mediaUrl: `https://clips.example.test/qa-q5i-${RUN}/${n}.mp4`,
    durationSeconds: 10 + n,
    headline: `Clip ${n} headline ${RUN}`,
    username: `scorer${n}`,
    slotType: 'organic',
    sponsorName: null,
    sourceLabel: null,
    ...extra,
  };
}

function gate<T>(): { promise: Promise<T>; release: (v: T) => void } {
  let release!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    release = r;
  });
  return { promise, release };
}

const CORS = { 'access-control-allow-origin': URLS.web, 'access-control-allow-credentials': 'true' };

async function answer(route: Route, feed: Feed<any>, wrap: (v: any) => unknown): Promise<void> {
  const value = typeof feed === 'function' ? (feed as () => unknown)() : await feed;
  if (value === 'fail') {
    await route.fulfill({ status: 500, contentType: 'application/json', headers: CORS, body: JSON.stringify({ message: 'QA forced failure' }) });
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(wrap(value)) });
}

/** Every feed the homepage reads, answered by the browser (a feed left out answers "nothing"). Returns the list of reads made. */
async function stubHome(page: Page, feeds: Feeds = {}): Promise<string[]> {
  const calls: string[] = [];
  const f: Required<Feeds> = {
    live: [],
    finished: [],
    scheduled: [],
    recent: { date: null, items: [] },
    articles: [],
    talents: { source: null, items: [] },
    ...feeds,
  };
  await page.route(
    (u) =>
      u.origin === URLS.api &&
      ['/sports/live-scores', '/sports/fixtures', '/sports/results/recent', '/articles', '/public/talents/weekend-clips'].includes(u.pathname),
    async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const u = new URL(route.request().url());
      calls.push(`${u.pathname}${u.search}`);
      switch (u.pathname) {
        case '/sports/live-scores':
          return answer(route, f.live, (items) => ({ items, nextCursor: null }));
        case '/sports/fixtures':
          return answer(route, u.searchParams.get('status') === 'finished' ? f.finished : f.scheduled, (items) => ({ items, nextCursor: null }));
        case '/sports/results/recent':
          return answer(route, f.recent, (v) => v);
        case '/articles':
          return answer(route, f.articles, (items) => ({ items, nextCursor: null }));
        default:
          return answer(route, f.talents, (v) => v);
      }
    },
  );
  // The clip files do not exist: answer them with a failed request quickly instead of waiting for a lookup.
  await page.route('https://clips.example.test/**', (route) => route.abort());
  return calls;
}

// Page locators.
const card = (page: Page) => page.getByRole('region', { name: 'Today’s matches' });
const strip = (page: Page) => page.locator('section[aria-labelledby="home-fixtures-title"]');
const stories = (page: Page) => page.locator('section[aria-labelledby="home-latest-title"]');
const talents = (page: Page) => page.locator('section[aria-labelledby="home-talents-title"]');

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Signed-in visitor', () => {
  test('"/" goes to /community, the marketing page is never shown and its clips are never read', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const who = await adult('home-in');
    await signIn(page, who);
    const clipReads: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/public/talents/weekend-clips')) clipReads.push(r.url());
    });
    await page.goto('/');
    await expect(page).toHaveURL(/\/community$/);
    await expect(page.getByText('WHERE THE WHOLE GAME LIVES')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Every match you play/ })).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(clipReads, 'the marketing page must not have loaded for a signed-in visitor').toEqual([]);
  });

  test('the redirect replaces the history entry: Back from /community does not land on the marketing page', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const who = await adult('home-in2');
    await signIn(page, who);
    await page.goto('/sports-hub');
    await page.goto('/');
    await expect(page).toHaveURL(/\/community$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/sports-hub/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Fixed copy, calls to action and footer (signed out)', () => {
  test('desktop: the hero, the three pillars, the closing block and the footer', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const errors = collectPageErrors(page);
    await stubHome(page);
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Every match you play\s*deserves a record\./);
    await expect(page.getByText('WHERE THE WHOLE GAME LIVES')).toBeVisible();
    await expect(page.locator('.home-hero__lede')).toContainText('Live scores and stories from the football you watch');
    const hero = page.locator('.home-hero__copy');
    await expect(hero.getByRole('link', { name: 'Create your profile' })).toHaveAttribute('href', '/signup');
    await expect(hero.getByRole('link', { name: 'Explore fixtures' })).toHaveAttribute('href', '/sports-hub');

    await expect(page.getByText('WHY SOCCERNITY')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'So much of football happens where no one keeps the record.' })).toBeVisible();
    const pillars = page.locator('.home-pillar');
    await expect(pillars).toHaveCount(3);
    await expect(pillars.nth(0)).toContainText('01');
    await expect(pillars.nth(0).getByRole('heading')).toHaveText('Grassroots first');
    await expect(pillars.nth(1)).toContainText('02');
    await expect(pillars.nth(1).getByRole('heading')).toHaveText('A community around your game');
    await expect(pillars.nth(2)).toContainText('03');
    await expect(pillars.nth(2).getByRole('heading')).toHaveText('The professional game, live.');

    const closing = page.locator('.home-closing');
    await expect(closing.getByText('GET STARTED')).toBeVisible();
    await expect(closing.getByRole('heading', { name: 'Start the record you should have had all along.' })).toBeVisible();
    await expect(closing.getByRole('link', { name: 'Create your profile' })).toHaveAttribute('href', '/signup');
    await expect(closing.getByRole('link', { name: 'Register your team' })).toHaveAttribute('href', '/signup');

    const footer = page.getByRole('navigation', { name: 'Footer' });
    await expect(footer).toBeVisible();
    expect(await footer.getByRole('link').count()).toBeGreaterThan(0);
    await shot(page, '92-i-home-desktop-static', true);
    expect(errors, 'page errors').toEqual([]);
  });

  test('the hero buttons lead to sign-up and to Sports Hub, and so do the closing buttons', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page);
    await page.goto('/');
    await page.locator('.home-hero__copy').getByRole('link', { name: 'Create your profile' }).click();
    await expect(page).toHaveURL(/\/signup/);
    await page.goto('/');
    await page.locator('.home-hero__copy').getByRole('link', { name: 'Explore fixtures' }).click();
    await expect(page).toHaveURL(/\/sports-hub/);
    await page.goto('/');
    await page.locator('.home-closing').getByRole('link', { name: 'Register your team' }).click();
    await expect(page).toHaveURL(/\/signup/);
    await page.goto('/');
    await page.locator('.home-closing').getByRole('link', { name: 'Create your profile' }).click();
    await expect(page).toHaveURL(/\/signup/);
  });

  test('mobile: the same copy, in view, with no sideways scroll', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await stubHome(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectInsideWidth(page.getByRole('heading', { level: 1 }), MOBILE.width);
    await expectInsideWidth(page.locator('.home-hero__copy').getByRole('link', { name: 'Create your profile' }), MOBILE.width);
    await expectInsideWidth(page.locator('.home-hero__copy').getByRole('link', { name: 'Explore fixtures' }), MOBILE.width);
    await expect(page.locator('.home-pillar')).toHaveCount(3);
    await page.locator('.home-closing').scrollIntoViewIfNeeded();
    await expectInsideWidth(page.locator('.home-closing').getByRole('link', { name: 'Register your team' }), MOBILE.width);
    await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot(page, '92-i-home-mobile-static', true);
  });

  test('the page is fine on the real API with no stubs (desktop and mobile)', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.setViewportSize(DESKTOP);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Every match you play/);
    await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
    await expect(page.locator('[data-testid="fixture-skeleton"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="hero-skeleton"]')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await page.setViewportSize(MOBILE);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[data-testid="hero-skeleton"]')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    expect(errors, 'page errors').toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Hero live-scores card', () => {
  const B = { league: `Bravo Cup QA ${RUN}`, leagueId: 'lg-b', rank: 2 };
  const A = { league: `Alpha League QA ${RUN}`, leagueId: 'lg-a', rank: 5 };
  const D = { league: `Delta Trophy QA Extended Division ${RUN}`, leagueId: 'lg-d', rank: 9 };
  const C = { league: `Charlie Division QA ${RUN}`, leagueId: 'lg-c', rank: null };

  function fourLeagues() {
    const b = [5, 4, 3, 2].map((h, i) =>
      match({ ...B, status: 'finished', home: `Bravo Home ${i + 1} ${RUN}`, away: `Bravo Away ${i + 1} ${RUN}`, hs: i, as: 1, kickoff: ago(h), id: `qa-q5i-b${i + 1}-${RUN}` }),
    );
    const a = match({ ...A, status: 'finished', home: `Alpha Home ${RUN}`, away: `Alpha Away ${RUN}`, hs: 2, as: 2, kickoff: ago(3) });
    const dFin = match({ ...D, status: 'finished', home: `Delta Old Home ${RUN}`, away: `Delta Old Away ${RUN}`, hs: 3, as: 0, kickoff: ago(6) });
    const dLive = match({ ...D, status: 'live', home: `Delta Live Home ${RUN}`, away: `Delta Live Away ${RUN}`, hs: 1, as: 0, detail: "34'", kickoff: ago(1), id: `qa-q5i-dlive-${RUN}` });
    const cLive = match({ ...C, status: 'live', home: `Charlie Home ${RUN}`, away: `Charlie Away ${RUN}`, hs: 0, as: 0, detail: "12'", kickoff: ago(0.3) });
    const sched = match({ ...A, status: 'scheduled', home: `Not today Home ${RUN}`, away: `Not today Away ${RUN}` });
    const liveInFinishedFeed = match({ ...A, status: 'live', home: `Wrong feed Home ${RUN}`, away: `Wrong feed Away ${RUN}` });
    return { b, a, dFin, dLive, cLive, live: [dLive, cLive, sched], finished: [...b, a, dFin, liveInFinishedFeed] };
  }

  test('leagues in rank order, three tabs and a "More" link, the first league with a live match opens, the pill counts every live match', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const set = fourLeagues();
    const calls = await stubHome(page, { live: set.live, finished: set.finished });
    await page.goto('/');

    await expect(card(page)).toBeVisible();
    await expect(card(page).getByRole('heading', { name: 'Today’s matches' })).toBeVisible();
    const tabs = card(page).getByRole('tab');
    await expect(tabs).toHaveCount(3);
    await expect(card(page).getByRole('tablist', { name: 'Leagues' })).toBeVisible();
    await expect(tabs.nth(0)).toHaveAccessibleName(B.league);
    await expect(tabs.nth(1)).toHaveAccessibleName(A.league);
    await expect(tabs.nth(2)).toHaveAccessibleName(D.league);
    const more = card(page).getByRole('link', { name: 'More' });
    await expect(more).toHaveAttribute('href', '/sports-hub');
    // The fourth league (Charlie, unranked) has no tab, but its live match is in the count.
    await expect(card(page).getByRole('tab', { name: C.league })).toHaveCount(0);
    await expect(card(page).locator('.home-hero-livepill')).toHaveText('2 live now');

    // Default tab: the first one holding a live match (Delta), not the first tab.
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'false');
    const panel = card(page).getByRole('tabpanel');
    await expect(panel).toHaveAccessibleName(D.league);
    const rows = panel.locator('.home-hero-row');
    await expect(rows).toHaveCount(2);
    // Live first, then finished.
    await expect(rows.nth(0)).toContainText(`Delta Live Home ${RUN}`);
    await expect(rows.nth(0)).toContainText('1 – 0');
    await expect(rows.nth(0).locator('.home-hero-pill--live')).toHaveText("34'");
    await expect(rows.nth(0)).toHaveAttribute('href', `/sports-hub/matches/qa-q5i-dlive-${RUN}`);
    await expect(rows.nth(1)).toContainText(`Delta Old Home ${RUN}`);
    await expect(rows.nth(1)).toContainText('3 – 0');
    await expect(rows.nth(1).locator('.home-hero-pill--ft')).toHaveText('FT');

    // The matches that are not today's live or finished ones are not shown anywhere on the card.
    await expect(card(page)).not.toContainText(`Not today Home ${RUN}`);
    await expect(card(page)).not.toContainText(`Wrong feed Home ${RUN}`);

    await expect(card(page).locator('.home-hero-card__caption')).toHaveText('Plus Bants, Blog stories and the community around every match.');
    await expect(card(page).getByRole('link', { name: 'View all scores →' })).toHaveAttribute('href', '/sports-hub');

    // The page asks for what the founder spec says: live scores, and today's finished matches (50 at most).
    // Since #1514 every page of live matches is read, 50 at a time.
    expect(calls).toContain('/sports/live-scores?limit=50');
    const finishedRead = calls.find((c) => c.startsWith('/sports/fixtures') && c.includes('status=finished'));
    expect(finishedRead, 'finished read').toBeDefined();
    expect(finishedRead).toContain(`date=${todayUtc()}`);
    expect(finishedRead).toContain('limit=50');
    await shot(page, '92-i-home-hero-card');
  });

  test('a tab shows at most three rows, newest finished match first; the League tabs switch by click', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const set = fourLeagues();
    await stubHome(page, { live: set.live, finished: set.finished });
    await page.goto('/');
    await card(page).getByRole('tab', { name: B.league }).click();
    await expect(card(page).getByRole('tab', { name: B.league })).toHaveAttribute('aria-selected', 'true');
    await expect(card(page).getByRole('tab', { name: D.league })).toHaveAttribute('aria-selected', 'false');
    const rows = card(page).getByRole('tabpanel').locator('.home-hero-row');
    // Four finished Bravo matches (1 to 4) kicked off 5h, 4h, 3h and 2h ago. The three newest show, newest first: 4, 3, 2.
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText(`Bravo Home 4 ${RUN}`);
    await expect(rows.nth(1)).toContainText(`Bravo Home 3 ${RUN}`);
    await expect(rows.nth(2)).toContainText(`Bravo Home 2 ${RUN}`);
    await expect(card(page)).not.toContainText(`Bravo Home 1 ${RUN}`);
    await expect(rows.nth(0).locator('.home-hero-pill--ft')).toHaveText('FT');
    await expect(card(page).getByRole('tabpanel')).toHaveAccessibleName(B.league);

    await card(page).getByRole('tab', { name: A.league }).click();
    await expect(card(page).getByRole('tabpanel').locator('.home-hero-row')).toHaveCount(1);
    await expect(card(page).getByRole('tabpanel')).toContainText(`Alpha Home ${RUN}`);
    await expect(card(page).getByRole('tabpanel')).toContainText('2 – 2');

    // A row opens the match in Match Centre.
    await card(page).getByRole('tabpanel').locator('.home-hero-row').first().click();
    await expect(page).toHaveURL(/\/sports-hub\/matches\/qa-q5i-stub-/);
  });

  test('a long league name is cut on the tab with an ellipsis but keeps its full name for assistive technology', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const set = fourLeagues();
    await stubHome(page, { live: set.live, finished: set.finished });
    await page.goto('/');
    const tab = card(page).getByRole('tab', { name: D.league });
    const cut = `${D.league.slice(0, 21).trimEnd()}…`;
    await expect(tab).toHaveText(cut);
    await expect(tab).toHaveAttribute('title', D.league);
    // A short name is not touched.
    await expect(card(page).getByRole('tab', { name: B.league })).toHaveText(B.league);
  });

  test('keyboard: arrow keys, Home and End move between the tabs; only the open tab is in the tab order', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const set = fourLeagues();
    await stubHome(page, { live: set.live, finished: set.finished });
    await page.goto('/');
    const tabs = card(page).getByRole('tab');
    await expect(tabs.nth(2)).toHaveAttribute('tabindex', '0');
    await expect(tabs.nth(0)).toHaveAttribute('tabindex', '-1');
    await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1');

    await tabs.nth(2).focus();
    await page.keyboard.press('ArrowRight'); // wraps to the first tab
    await expect(tabs.nth(0)).toBeFocused();
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(card(page).getByRole('tabpanel')).toContainText(`Bravo Home 4 ${RUN}`);
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(tabs.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowLeft'); // wraps to the last tab
    await expect(tabs.nth(2)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(tabs.nth(0)).toBeFocused();
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(tabs.nth(2)).toBeFocused();
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    // Another key does nothing.
    await page.keyboard.press('x');
    await expect(tabs.nth(2)).toBeFocused();
  });

  test('one league: its name under the title, no tabs, no tab panel, no "More"', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const live = match({ ...B, status: 'live', home: `Solo Home ${RUN}`, away: `Solo Away ${RUN}`, hs: 2, as: 1, detail: 'Half time' });
    const fin = match({ ...B, status: 'finished', home: `Solo Done Home ${RUN}`, away: `Solo Done Away ${RUN}`, hs: 0, as: 0, kickoff: ago(4) });
    await stubHome(page, { live: [live], finished: [fin] });
    await page.goto('/');
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('.home-hero-card__league')).toHaveText(B.league);
    await expect(card(page).getByRole('tab')).toHaveCount(0);
    await expect(card(page).getByRole('tablist')).toHaveCount(0);
    await expect(card(page).getByRole('tabpanel')).toHaveCount(0);
    await expect(card(page).getByRole('link', { name: 'More' })).toHaveCount(0);
    await expect(card(page).locator('.home-hero-row')).toHaveCount(2);
    await expect(card(page).locator('.home-hero-livepill')).toHaveText('1 live now');
    await expect(card(page).locator('.home-hero-pill--live')).toHaveText('Half time');
  });

  test('only finished matches today: no "live now" pill; a live match with no detail says "Live"', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { finished: [match({ ...B, status: 'finished', home: `Done Home ${RUN}`, away: `Done Away ${RUN}`, hs: 1, as: 0 })] });
    await page.goto('/');
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('.home-hero-livepill')).toHaveCount(0);
    await expect(card(page)).not.toContainText('live now');
    await expect(card(page).locator('.home-hero-pill--ft')).toHaveText('FT');

    const page2 = await page.context().newPage();
    await page2.setViewportSize(DESKTOP);
    await stubHome(page2, { live: [match({ ...B, status: 'live', home: `NoDetail Home ${RUN}`, away: `NoDetail Away ${RUN}`, hs: null, as: null, detail: null })] });
    await page2.goto('/');
    await expect(card(page2).locator('.home-hero-pill--live')).toHaveText('Live');
    // No score yet: a dash for each side.
    await expect(card(page2).locator('.home-hero-row__score')).toHaveText('– – –');
    await page2.close();
  });

  test('the same match in both reads appears once, as live', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const same = match({ ...B, status: 'live', home: `Twice Home ${RUN}`, away: `Twice Away ${RUN}`, hs: 1, as: 1, detail: "70'", id: `qa-q5i-twice-${RUN}` });
    await stubHome(page, { live: [same], finished: [{ ...same, status: 'finished' }] });
    await page.goto('/');
    await expect(card(page).locator('.home-hero-row')).toHaveCount(1);
    await expect(card(page).locator('.home-hero-pill--live')).toHaveText("70'");
    await expect(card(page).locator('.home-hero-pill--ft')).toHaveCount(0);
  });

  test('nothing live and nothing finished today: no card, the hero copy takes the full width', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { live: [], finished: [] });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.home-hero')).toHaveClass(/home-hero--solo/);
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator('[data-testid="hero-skeleton"]')).toHaveCount(0);
    await expect(page.getByText('Today’s matches')).toHaveCount(0);
  });

  test('either read failing leaves the card out (no error text), and the rest of the page still shows', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    for (const feeds of [
      { live: 'fail' as const, finished: [match({ ...B, status: 'finished' })] },
      { live: [match({ ...B, status: 'live' })], finished: 'fail' as const },
    ]) {
      const p = await page.context().newPage();
      await p.setViewportSize(DESKTOP);
      await stubHome(p, feeds);
      await p.goto('/');
      await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(p.locator('.home-hero')).toHaveClass(/home-hero--solo/);
      await expect(card(p)).toHaveCount(0);
      await expect(p.locator('[data-testid="hero-skeleton"]')).toHaveCount(0);
      await expect(p.getByText("Couldn't load this right now")).toHaveCount(0);
      await expect(p.locator('.home-pillar')).toHaveCount(3);
      await p.close();
    }
  });

  test('while the reads are out a placeholder card (aria-busy) stands in the card slot, then the card replaces it', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const held = gate<Item[]>();
    await stubHome(page, { live: held.promise, finished: [match({ ...B, status: 'finished', home: `Late Home ${RUN}`, away: `Late Away ${RUN}` })] });
    await page.goto('/');
    const skeleton = page.locator('[data-testid="hero-skeleton"]');
    await expect(skeleton).toBeVisible();
    await expect(skeleton).toHaveAttribute('aria-busy', 'true');
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator('.home-hero')).not.toHaveClass(/home-hero--solo/);
    held.release([]);
    await expect(card(page)).toBeVisible();
    await expect(skeleton).toHaveCount(0);
    await expect(card(page)).toContainText(`Late Home ${RUN}`);
  });

  test('while a match is live the card refreshes every 60 seconds; with none live it does not', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    let homeGoals = 0;
    await page.clock.install();
    const calls = await stubHome(page, {
      live: () => [match({ ...B, status: 'live', home: `Tick Home ${RUN}`, away: `Tick Away ${RUN}`, hs: homeGoals, as: 0, detail: "10'" })],
    });
    await page.goto('/');
    await expect(card(page).locator('.home-hero-row__score')).toHaveText('0 – 0');
    homeGoals = 1;
    await page.clock.fastForward(61_000);
    await expect(card(page).locator('.home-hero-row__score')).toHaveText('1 – 0');
    expect(calls.filter((c) => c.startsWith('/sports/live-scores')).length).toBeGreaterThanOrEqual(2);

    const p = await page.context().newPage();
    await p.setViewportSize(DESKTOP);
    await p.clock.install();
    const calls2 = await stubHome(p, { finished: [match({ ...B, status: 'finished', home: `Quiet Home ${RUN}`, away: `Quiet Away ${RUN}` })] });
    await p.goto('/');
    await expect(card(p)).toBeVisible();
    const before = calls2.filter((c) => c.startsWith('/sports/live-scores')).length;
    await p.clock.fastForward(125_000);
    await p.waitForTimeout(300);
    expect(calls2.filter((c) => c.startsWith('/sports/live-scores')).length, 'no refresh without a live match').toBe(before);
    await p.close();
  });

  test('mobile: the card fits the width, names wrap and the tab row stays inside the screen', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const long = `Extraordinarily Long Football Club Name United ${RUN}`;
    const live = match({ ...B, status: 'live', home: long, away: `${long} Reserves`, hs: 3, as: 12, detail: 'Second half' });
    const others = [
      match({ ...A, status: 'finished', home: long, away: long }),
      match({ ...D, status: 'finished', home: long, away: long }),
      match({ ...C, status: 'finished', home: long, away: long }),
    ];
    await stubHome(page, { live: [live], finished: others });
    await page.goto('/');
    await expect(card(page)).toBeVisible();
    await expectInsideWidth(card(page), MOBILE.width);
    // The tab row may scroll sideways inside its own strip (the tabs are cut at the strip's edge by design); the strip
    // itself, the nearest ancestor that scrolls, must fit the screen.
    const strip = await card(page).getByRole('tablist').evaluate((el) => {
      let node: HTMLElement | null = el as HTMLElement;
      while (node && node !== document.body) {
        const overflowX = getComputedStyle(node).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll' || overflowX === 'hidden') {
          const box = node.getBoundingClientRect();
          return { left: box.left, right: box.right };
        }
        node = node.parentElement;
      }
      const own = (el as HTMLElement).getBoundingClientRect();
      return { left: own.left, right: own.right };
    });
    expect(strip.left).toBeGreaterThanOrEqual(-1);
    expect(strip.right).toBeLessThanOrEqual(MOBILE.width + 1);
    // Four leagues: three tabs and the "More" link, all inside the screen.
    await expect(card(page).getByRole('tab')).toHaveCount(3);
    await expectInsideWidth(card(page).getByRole('link', { name: 'More' }), MOBILE.width);
    await expectNoSidewaysScroll(page);
    await shot(page, '92-i-home-hero-card-mobile');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("Today's Fixtures strip", () => {
  test('scheduled matches today: the first four cards with kickoff, pill, venue line and a link to Match Centre', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const k1 = new Date(Date.now() + 2 * HOUR);
    const k2 = new Date(Date.now() + 3 * HOUR);
    const k3 = new Date(Date.now() + 4 * HOUR);
    const k4 = new Date(Date.now() + 5 * HOUR);
    const items = [
      match({ league: `Strip League ${RUN}`, status: 'scheduled', home: `Fix One ${RUN}`, away: `Fix Uno ${RUN}`, venue: `Mill Lane ${RUN}`, kickoff: k1, id: `qa-q5i-fix1-${RUN}` }),
      match({ league: `Strip League ${RUN}`, status: 'scheduled', home: `Fix Two ${RUN}`, away: `Fix Dos ${RUN}`, kickoff: k2 }),
      match({ league: `Strip League ${RUN}`, status: 'postponed', home: `Fix Three ${RUN}`, away: `Fix Tres ${RUN}`, venue: `Brook Park ${RUN}`, kickoff: k3 }),
      match({ league: `Strip League ${RUN}`, status: 'live', home: `Fix Four ${RUN}`, away: `Fix Cuatro ${RUN}`, hs: 1, as: 0, detail: 'Half time', kickoff: k4 }),
      match({ home: `Fix Five ${RUN}`, away: `Fix Cinco ${RUN}` }),
      match({ home: `Fix Six ${RUN}`, away: `Fix Seis ${RUN}` }),
    ];
    const calls = await stubHome(page, { scheduled: items });
    await page.goto('/');

    await expect(strip(page)).toBeVisible();
    await expect(strip(page).locator('.home-eyebrow')).toHaveText("TODAY'S FIXTURES");
    await expect(strip(page).getByRole('heading', { name: 'Matches today' })).toBeVisible();
    await expect(strip(page).getByRole('link', { name: 'View all fixtures →' })).toHaveAttribute('href', '/sports-hub');
    const cards = strip(page).locator('a.home-fixture');
    await expect(cards).toHaveCount(4);
    await expect(strip(page)).not.toContainText(`Fix Five ${RUN}`);

    // 1: a scheduled match with a venue: the pill carries the kickoff time and the line is the venue.
    await expect(cards.nth(0)).toHaveAttribute('href', `/sports-hub/matches/qa-q5i-fix1-${RUN}`);
    await expect(cards.nth(0).locator('.home-fixture__league')).toHaveText(`Strip League ${RUN}`);
    await expect(cards.nth(0).locator('.home-pill')).toHaveText(hhmm(k1));
    await expect(cards.nth(0).locator('.home-fixture__venue')).toHaveText(`Mill Lane ${RUN}`);
    await expect(cards.nth(0)).toContainText(`Fix One ${RUN}`);
    await expect(cards.nth(0)).toContainText(`Fix Uno ${RUN}`);
    await expect(cards.nth(0).locator('.home-team-row__score').first()).toHaveText('–');
    // 2: no venue: the line carries the kickoff time and the pill would only repeat it, so there is none.
    await expect(cards.nth(1).locator('.home-pill')).toHaveCount(0);
    await expect(cards.nth(1).locator('.home-fixture__venue')).toHaveText(`Kickoff ${hhmm(k2)}`);
    // 3: postponed.
    await expect(cards.nth(2).locator('.home-pill')).toHaveText('Postponed');
    await expect(cards.nth(2).locator('.home-fixture__venue')).toHaveText(`Brook Park ${RUN}`);
    // 4: a live one in the list shows its detail and the live colour.
    await expect(cards.nth(3).locator('.home-pill--live')).toHaveText('Half time');
    await expect(cards.nth(3).locator('.home-team-row__score').first()).toHaveText('1');

    const read = calls.find((c) => c.startsWith('/sports/fixtures') && c.includes('status=scheduled'));
    expect(read, 'scheduled read').toBeDefined();
    expect(read).toContain(`date=${todayUtc()}`);
    expect(read).toContain('limit=4');

    await cards.nth(0).click();
    await expect(page).toHaveURL(new RegExp(`/sports-hub/matches/qa-q5i-fix1-${RUN}`));
    await shot(page, '92-i-home-fixtures-opened');
  });

  test('nothing scheduled today: the latest results of the most recent day, with FT pills and "Full time" lines', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const yesterday = new Date(Date.now() - DAY);
    const items = [
      match({ league: `Result League ${RUN}`, status: 'finished', home: `Res One ${RUN}`, away: `Res Uno ${RUN}`, hs: 2, as: 1, venue: `Hartley Road ${RUN}`, kickoff: yesterday }),
      match({ league: `Result League ${RUN}`, status: 'finished', home: `Res Two ${RUN}`, away: `Res Dos ${RUN}`, hs: 0, as: 0, kickoff: yesterday }),
      match({ status: 'finished', home: `Res Three ${RUN}`, away: `Res Tres ${RUN}`, kickoff: yesterday }),
      match({ status: 'finished', home: `Res Four ${RUN}`, away: `Res Cuatro ${RUN}`, kickoff: yesterday }),
      match({ status: 'finished', home: `Res Five ${RUN}`, away: `Res Cinco ${RUN}`, kickoff: yesterday }),
    ];
    const calls = await stubHome(page, { scheduled: [], recent: { date: yesterday.toISOString().slice(0, 10), items } });
    await page.goto('/');
    await expect(strip(page).locator('.home-eyebrow')).toHaveText('LATEST RESULTS');
    await expect(strip(page).getByRole('heading', { name: 'Latest results' })).toBeVisible();
    const cards = strip(page).locator('a.home-fixture');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0).locator('.home-pill--ft')).toHaveText('FT');
    await expect(cards.nth(0).locator('.home-fixture__venue')).toHaveText(`Hartley Road ${RUN} · Full time`);
    await expect(cards.nth(1).locator('.home-fixture__venue')).toHaveText('Full time');
    await expect(cards.nth(0).locator('.home-team-row__score').nth(0)).toHaveText('2');
    await expect(cards.nth(0).locator('.home-team-row__score').nth(1)).toHaveText('1');
    expect(calls.some((c) => c.startsWith('/sports/results/recent') && c.includes('limit=4'))).toBe(true);
    await expect(strip(page).getByRole('link', { name: 'View all fixtures →' })).toHaveAttribute('href', '/sports-hub');
  });

  test('no scheduled matches and no recent results: one sentence with a link to Sports Hub', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { scheduled: [], recent: { date: null, items: [] } });
    await page.goto('/');
    await expect(strip(page)).toBeVisible();
    await expect(strip(page).locator('.home-eyebrow')).toHaveText("TODAY'S FIXTURES");
    await expect(strip(page).getByRole('heading', { name: 'Matches today' })).toBeVisible();
    await expect(strip(page).locator('.home-empty')).toHaveText('No matches today. See all fixtures on Sports Hub.');
    await expect(strip(page).locator('.home-empty').getByRole('link', { name: 'all fixtures on Sports Hub' })).toHaveAttribute('href', '/sports-hub');
    await expect(strip(page).locator('a.home-fixture')).toHaveCount(0);
    await expect(page.locator('[data-testid="fixture-skeleton"]')).toHaveCount(0);
  });

  test('a failed read leaves the strip out (either read), nothing else is affected', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    for (const feeds of [{ scheduled: 'fail' as const }, { scheduled: [], recent: 'fail' as const }]) {
      const p = await page.context().newPage();
      await p.setViewportSize(DESKTOP);
      await stubHome(p, feeds);
      await p.goto('/');
      await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(p.locator('#home-fixtures-title')).toHaveCount(0);
      await expect(strip(p)).toHaveCount(0);
      await expect(p.locator('[data-testid="fixture-skeleton"]')).toHaveCount(0);
      await expect(p.getByText("Couldn't load this right now")).toHaveCount(0);
      await expect(p.locator('.home-pillar')).toHaveCount(3);
      await p.close();
    }
  });

  test('while the read is out four placeholder cards stand in the strip (aria-busy), then the matches replace them', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const held = gate<Item[]>();
    await stubHome(page, { scheduled: held.promise });
    await page.goto('/');
    await expect(page.locator('[data-testid="fixture-skeleton"]')).toHaveCount(4);
    await expect(strip(page).locator('.home-fixture-grid')).toHaveAttribute('aria-busy', 'true');
    held.release([match({ home: `Late Fix ${RUN}`, away: `Late Fixture ${RUN}`, venue: `Venue ${RUN}` })]);
    await expect(strip(page).locator('a.home-fixture')).toHaveCount(1);
    await expect(page.locator('[data-testid="fixture-skeleton"]')).toHaveCount(0);
    await expect(strip(page)).toContainText(`Late Fix ${RUN}`);
  });

  test('mobile: cards stack inside the screen with no sideways scroll', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const long = `Extraordinarily Long Football Club Name United ${RUN}`;
    const items = [1, 2, 3, 4].map((n) => match({ league: `${long} League`, home: `${long} ${n}`, away: `${long} Away ${n}`, venue: `${long} Ground`, kickoff: new Date(Date.now() + n * HOUR) }));
    await stubHome(page, { scheduled: items });
    await page.goto('/');
    await expect(strip(page).locator('a.home-fixture')).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) await expectInsideWidth(strip(page).locator('a.home-fixture').nth(i), MOBILE.width);
    await expectInsideWidth(strip(page).getByRole('link', { name: 'View all fixtures →' }), MOBILE.width);
    await expectNoSidewaysScroll(page);
    await shot(page, '92-i-home-fixtures-mobile');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('From the Blog (stories)', () => {
  test('the newest story is featured, the next three are listed, the fifth is not shown', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const items = [1, 2, 3, 4, 5].map((n) => article(n));
    await stubHome(page, { articles: items });
    await page.goto('/');
    await expect(stories(page)).toBeVisible();
    await expect(stories(page).locator('.home-eyebrow')).toHaveText('LATEST');
    await expect(stories(page).getByRole('heading', { name: 'From the Blog' })).toBeVisible();
    await expect(stories(page).getByRole('link', { name: 'See more stories →' })).toHaveAttribute('href', '/blog');

    const featured = stories(page).locator('.home-featured');
    await expect(featured.getByRole('link', { name: `Story 1 headline ${RUN}` })).toHaveAttribute('href', `/blog/qa-q5i-art-${RUN}-1`);
    await expect(featured.locator('.home-featured__excerpt')).toHaveText('Excerpt of story 1.');
    await expect(featured.locator('.home-featured__meta')).toHaveText(`Writer 1 · ${dmy(items[0].publishedAt)}`);
    await expect(featured.locator('.home-featured__tag')).toHaveText('Category 1');
    await expect(featured.locator('.home-featured__mediawrap')).toHaveClass(/home-featured__mediawrap--no-cover/);

    const side = stories(page).locator('a.home-story');
    await expect(side).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      const n = i + 2;
      await expect(side.nth(i)).toHaveAttribute('href', `/blog/qa-q5i-art-${RUN}-${n}`);
      await expect(side.nth(i).locator('.home-story__title')).toHaveText(`Story ${n} headline ${RUN}`);
      await expect(side.nth(i).locator('.home-story__meta')).toHaveText(`Category ${n} · ${dmy(items[n - 1].publishedAt)}`);
    }
    await expect(stories(page)).not.toContainText(`Story 5 headline ${RUN}`);
    await expect(page.locator('[data-testid="article-skeleton"]')).toHaveCount(0);
    await shot(page, '92-i-home-stories');

    await featured.getByRole('link', { name: `Story 1 headline ${RUN}` }).click();
    await expect(page).toHaveURL(new RegExp(`/blog/qa-q5i-art-${RUN}-1$`));
  });

  test('a story with a cover picture shows it; one story alone leaves the side list empty', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { articles: [article(1, { coverImage: { url: PIXEL, type: 'image' } })] });
    await page.goto('/');
    await expect(stories(page).locator('.home-featured__mediawrap')).not.toHaveClass(/--no-cover/);
    await expect(stories(page).locator('.home-featured img.cover-media__img')).toBeAttached();
    await expect(stories(page).locator('a.home-story')).toHaveCount(0);
    await expect(stories(page).locator('[data-testid="article-skeleton"]')).toHaveCount(0);
  });

  test('no articles: the whole section is left out', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { articles: [] });
    await page.goto('/');
    await expect(page.locator('.home-pillar')).toHaveCount(3);
    await expect(stories(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'From the Blog' })).toHaveCount(0);
    await expect(page.locator('[data-testid="article-skeleton"]')).toHaveCount(0);
  });

  test('a failed read: the section is left out without error text', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { articles: 'fail' });
    await page.goto('/');
    await expect(page.locator('.home-pillar')).toHaveCount(3);
    await expect(stories(page)).toHaveCount(0);
    await expect(page.getByText("Couldn't load this right now")).toHaveCount(0);
    await expect(page.locator('[data-testid="article-skeleton"]')).toHaveCount(0);
  });

  test('while the read is out one big and three small placeholders show (aria-busy), then the stories replace them', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const held = gate<Item[]>();
    await stubHome(page, { articles: held.promise });
    await page.goto('/');
    await expect(page.locator('[data-testid="article-skeleton"]')).toHaveCount(4);
    await expect(stories(page).locator('.home-editorial')).toHaveAttribute('aria-busy', 'true');
    await expect(stories(page).getByRole('link', { name: 'See more stories →' })).toBeVisible();
    held.release([article(1), article(2)]);
    await expect(stories(page).locator('a.home-story')).toHaveCount(1);
    await expect(page.locator('[data-testid="article-skeleton"]')).toHaveCount(0);
  });

  test('mobile: the story block fits the screen', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const long = 'Averyveryveryverylongwordwithoutanybreakstotestthewrappingofaheadlineonanarrowscreen';
    await stubHome(page, { articles: [1, 2, 3, 4].map((n) => article(n, { title: `${long} ${n}` })) });
    await page.goto('/');
    await expect(stories(page).locator('a.home-story')).toHaveCount(3);
    await expectInsideWidth(stories(page).locator('.home-featured'), MOBILE.width);
    await expectNoSidewaysScroll(page);
    await shot(page, '92-i-home-stories-mobile');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Talents clips (what the page does with the read)', () => {
  test('a community week: "Clips from this weekend", each tile with headline, @username and length; sponsored tile labelled', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const items = [
      clip(1),
      clip(2, { slotType: 'editor_pick' }),
      clip(3, { durationSeconds: 59 }),
      clip(4, { slotType: 'sponsored', sponsorName: `Acme Boots ${RUN}`, durationSeconds: 30 }),
      clip(5, { slotType: 'sponsored', sponsorName: null }),
    ];
    await stubHome(page, { talents: { source: 'community', items } });
    await page.goto('/');
    await expect(talents(page)).toBeVisible();
    await expect(talents(page).locator('.home-eyebrow')).toHaveText('TALENTS');
    await expect(talents(page).getByRole('heading', { name: 'Clips from this weekend' })).toBeVisible();
    const tiles = talents(page).locator('article.home-clip');
    await expect(tiles).toHaveCount(5);
    await expect(tiles.nth(0).getByRole('heading', { name: `Clip 1 headline ${RUN}` })).toBeVisible();
    await expect(tiles.nth(0).locator('.home-clip__caption')).toHaveText('@scorer1');
    await expect(tiles.nth(0).locator('.home-clip__duration')).toHaveText('0:11');
    await expect(tiles.nth(2).locator('.home-clip__duration')).toHaveText('0:59');
    await expect(tiles.nth(0).locator('.home-clip__sponsored')).toHaveCount(0);
    await expect(tiles.nth(1).locator('.home-clip__sponsored')).toHaveCount(0);
    await expect(tiles.nth(3).locator('.home-clip__sponsored')).toHaveText(`Sponsored · Acme Boots ${RUN}`);
    await expect(tiles.nth(4).locator('.home-clip__sponsored')).toHaveText('Sponsored');
    // A community week has no "From the ..." line.
    await expect(talents(page).locator('.home-clip__source')).toHaveCount(0);
    // Only the handle is shown: nothing that reads as a real name, an age or a club.
    await expect(talents(page)).not.toContainText(/\b\d{1,2}\s*(years|yrs|y\/o)/i);
    await shot(page, '92-i-home-talents-desktop');
  });

  test('a contest week: "Clips from past contests" and "From the {contest}" under each clip', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, {
      talents: { source: 'contest', items: [clip(1, { sourceLabel: `Skill Week ${RUN}` }), clip(2, { sourceLabel: `Skill Week ${RUN}` })] },
    });
    await page.goto('/');
    await expect(talents(page).getByRole('heading', { name: 'Clips from past contests' })).toBeVisible();
    await expect(talents(page).locator('.home-clip__source').first()).toHaveText(`From the Skill Week ${RUN}`);
    await expect(talents(page).locator('.home-clip__source')).toHaveCount(2);
  });

  test('ten clips at most, even when the read sends more', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { talents: { source: 'community', items: Array.from({ length: 12 }, (_, i) => clip(i + 1)) } });
    await page.goto('/');
    await expect(talents(page).locator('article.home-clip')).toHaveCount(10);
    await expect(talents(page)).not.toContainText(`Clip 11 headline ${RUN}`);
  });

  test('no clips, a failed read or an unreadable answer: the section is left out and the page works', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    for (const talentsFeed of [
      { source: null, items: [] },
      'fail' as const,
      { source: 'community', items: 'not a list' },
    ]) {
      const p = await page.context().newPage();
      await p.setViewportSize(DESKTOP);
      const errors = collectPageErrors(p);
      await stubHome(p, { talents: talentsFeed });
      await p.goto('/');
      await expect(p.locator('.home-pillar')).toHaveCount(3);
      await expect(talents(p)).toHaveCount(0);
      await expect(p.getByText('TALENTS', { exact: true })).toHaveCount(0);
      await expect(p.getByText("Couldn't load this right now")).toHaveCount(0);
      expect(errors, 'page errors').toEqual([]);
      await p.close();
    }
  });

  test('the section sits between the fixtures strip and "Why Soccernity"', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await stubHome(page, { scheduled: [match({ home: `Order Home ${RUN}`, away: `Order Away ${RUN}` })], talents: { source: 'community', items: [clip(1)] } });
    await page.goto('/');
    await expect(talents(page)).toBeVisible();
    const y = async (loc: ReturnType<Page['locator']>) => (await loc.boundingBox())!.y;
    const fixtures = await y(strip(page));
    const clips = await y(talents(page));
    const why = await y(page.locator('.home-pillar').first());
    expect(fixtures).toBeLessThan(clips);
    expect(clips).toBeLessThan(why);
  });

  test('mobile: ten clips swipe along one row; a clip far to the right is not requested until it is near the screen', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const requested: string[] = [];
    await stubHome(page, { talents: { source: 'community', items: Array.from({ length: 10 }, (_, i) => clip(i + 1)) } });
    await page.unroute('https://clips.example.test/**');
    await page.route('https://clips.example.test/**', (route) => {
      requested.push(route.request().url());
      return route.abort();
    });
    await page.goto('/');
    await expect(talents(page).locator('article.home-clip')).toHaveCount(10);
    await expectNoSidewaysScroll(page);
    const tiles = talents(page).locator('article.home-clip');
    await tiles.first().scrollIntoViewIfNeeded();
    // The first tile is on screen so its file is asked for; the last tile (about 2,800 px to the right) is not.
    await expect.poll(() => requested.some((u) => u.includes('/1.mp4'))).toBe(true);
    expect(requested.some((u) => u.includes('/10.mp4')), 'the tenth clip must not be requested before it is near').toBe(false);
    await tiles.nth(9).scrollIntoViewIfNeeded();
    await expect.poll(() => requested.some((u) => u.includes('/10.mp4'))).toBe(true);
    // The player gets the video with a first-frame hint and is labelled with the headline.
    const video = tiles.nth(9).locator('video');
    await expect(video).toHaveAttribute('src', /\/10\.mp4#t=0\.1$/);
    await expect(video).toHaveAttribute('aria-label', `Clip 10 headline ${RUN}`);
    await shot(page, '92-i-home-talents-mobile');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The real API and the real database.
// ---------------------------------------------------------------------------------------------------------------------
test.describe('Real feed: matches', () => {
  let liveRef = '';
  let finishedRef = '';
  let scheduledRef = '';

  test.beforeAll(async () => {
    const startOfDay = new Date(`${todayUtc()}T00:00:01.000Z`);
    liveRef = await seedMatch('hlive', `Hero Live ${RUN}`, `Hero Rival ${RUN}`, ago(0.3), { status: 'live', statusDetail: "21'", homeScore: 1, awayScore: 0 });
    // "Today" in UTC: never earlier than the first minute of the day, even when the suite runs just after midnight.
    const earlierToday = new Date(Math.max(startOfDay.getTime() + 60_000, Date.now() - 2 * HOUR));
    finishedRef = await seedMatch('hdone', `Hero Done ${RUN}`, `Hero Beaten ${RUN}`, earlierToday, { status: 'finished', statusDetail: 'Full time', homeScore: 2, awayScore: 2 });
    scheduledRef = await seedMatch('hnext', `Hero Next ${RUN}`, `Hero After ${RUN}`, startOfDay);
  });

  test('the hero card shows what the live-scores and finished-today reads return: league tabs, rows and the live count', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const live = await api('GET', '/sports/live-scores');
    const finished = await api('GET', `/sports/fixtures?date=${todayUtc()}&status=finished&limit=50`);
    expect(live.status).toBe(200);
    expect(finished.status).toBe(200);
    const liveItems = (live.body.items as Item[]).filter((m) => m.status === 'live');
    const doneItems = (finished.body.items as Item[]).filter((m) => m.status === 'finished');
    expect(liveItems.map((m) => m.id)).toContain(liveRef);
    expect(doneItems.map((m) => m.id)).toContain(finishedRef);
    const leagueKeys = new Set([...liveItems, ...doneItems].map((m) => m.league.id ?? m.league.name ?? m.competition));

    await page.goto('/');
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('.home-hero-livepill')).toHaveText(`${liveItems.length} live now`);
    if (leagueKeys.size === 1) {
      await expect(card(page).getByRole('tab')).toHaveCount(0);
    } else {
      await expect(card(page).getByRole('tab')).toHaveCount(Math.min(3, leagueKeys.size));
      if (leagueKeys.size > 3) await expect(card(page).getByRole('link', { name: 'More' })).toBeVisible();
    }
    // Every row links to a match the API sent; at most three rows.
    const known = new Set([...liveItems, ...doneItems].map((m) => m.id));
    const rows = card(page).locator('.home-hero-row');
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(3);
    for (let i = 0; i < count; i += 1) {
      const href = (await rows.nth(i).getAttribute('href')) ?? '';
      expect(known.has(href.replace('/sports-hub/matches/', '')), `row ${i} (${href}) is not one of the API's matches`).toBe(true);
    }
    await shot(page, '92-i-home-hero-real');
  });

  test("the fixtures strip shows the first four scheduled matches of today in the API's order", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const read = await api('GET', `/sports/fixtures?date=${todayUtc()}&status=scheduled&limit=4`);
    expect(read.status).toBe(200);
    const ids = (read.body.items as Item[]).map((m) => m.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length, 'seeded: ' + scheduledRef).toBeLessThanOrEqual(4);
    await page.goto('/');
    await expect(strip(page).getByRole('heading', { name: 'Matches today' })).toBeVisible();
    const cards = strip(page).locator('a.home-fixture');
    await expect(cards).toHaveCount(ids.length);
    for (let i = 0; i < ids.length; i += 1) await expect(cards.nth(i)).toHaveAttribute('href', `/sports-hub/matches/${ids[i]}`);
  });

  test('the "latest results" fallback reads recent results from the database only', async () => {
    // The strip uses these results only when nothing is scheduled today; the API read itself is checked here.
    const res = await api('GET', '/sports/results/recent?limit=4');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(4);
    expect(res.body.items.every((m: Item) => m.status === 'finished')).toBe(true);
    expect(res.body.date === null || /^\d{4}-\d{2}-\d{2}$/.test(res.body.date)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe.serial('Real feed: blog stories', () => {
  let editor: QaAdmin;
  let categoryId = '';
  const made: { id: string; title: string; publishedAt: string; excerpt: string }[] = [];

  test.beforeAll(async () => {
    editor = await createQaAdmin('editor', `Ida Editor ${RUN}`);
    const cat = await api('POST', '/admin/categories', { token: editor.token, body: { name: `Home Cat ${RUN}` } });
    expect(cat.status, JSON.stringify(cat.body)).toBe(201);
    categoryId = cat.body.id as string;
    for (let n = 1; n <= 5; n += 1) {
      const title = `Homepage story ${n} ${RUN}`;
      const excerpt = `Short summary number ${n}.`;
      const res = await api('POST', '/admin/articles', { token: editor.token, body: { title, body: `Body of story ${n}.`, categoryId: cat.body.id, status: 'published', excerpt } });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      made.push({ id: res.body.id, title, publishedAt: res.body.publishedAt, excerpt });
      await new Promise((r) => setTimeout(r, 15));
    }
  });

  test('the newest published article is featured, the three before it are listed; a draft is never shown', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const draft = await api('POST', '/admin/articles', {
      token: editor.token,
      body: { title: `Homepage draft ${RUN}`, body: 'Not public.', categoryId, status: 'draft' },
    });
    expect(draft.status, JSON.stringify(draft.body)).toBe(201);
    await page.goto('/');
    await expect(stories(page)).toBeVisible();
    const featured = stories(page).locator('.home-featured');
    await expect(featured.getByRole('link', { name: made[4].title })).toHaveAttribute('href', `/blog/${made[4].id}`);
    await expect(featured.locator('.home-featured__excerpt')).toHaveText(made[4].excerpt);
    await expect(featured.locator('.home-featured__meta')).toHaveText(`Ida Editor ${RUN} · ${dmy(made[4].publishedAt)}`);
    await expect(featured.locator('.home-featured__tag')).toHaveText(`Home Cat ${RUN}`);
    const side = stories(page).locator('a.home-story');
    await expect(side).toHaveCount(3);
    await expect(side.nth(0)).toHaveAttribute('href', `/blog/${made[3].id}`);
    await expect(side.nth(1)).toHaveAttribute('href', `/blog/${made[2].id}`);
    await expect(side.nth(2)).toHaveAttribute('href', `/blog/${made[1].id}`);
    await expect(side.nth(2).locator('.home-story__meta')).toHaveText(`Home Cat ${RUN} · ${dmy(made[1].publishedAt)}`);
    await expect(stories(page)).not.toContainText(made[0].title);
    await expect(stories(page)).not.toContainText(`Homepage draft ${RUN}`);

    await side.nth(0).click();
    await expect(page).toHaveURL(new RegExp(`/blog/${made[3].id}$`));
    await expect(page.getByRole('heading', { name: made[3].title })).toBeVisible();
  });

  test('"See more stories" opens the blog list', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/');
    await stories(page).getByRole('link', { name: 'See more stories →' }).click();
    await expect(page).toHaveURL(/\/blog$/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Talents: who may appear. A slate is written to the database; the public read and the page are checked against it.
// The read is kept for 60 seconds on the server, so each wait below is a poll, not a fixed pause.
// ---------------------------------------------------------------------------------------------------------------------
function londonWeekStart(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [y, m, d] = parts.split('-').map(Number);
  const first = d >= 22 ? 22 : d >= 15 ? 15 : d >= 8 ? 8 : 1;
  return `${y}-${String(m).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
}
const emailKey = (email: string) => createHash('sha256').update(email.trim().toLowerCase()).digest('hex');

async function clipPost(authorId: string, tag: string, opts: { seconds?: number; consent?: Record<string, unknown> | null; media?: Record<string, unknown> } = {}): Promise<string> {
  const now = new Date();
  const post = await db().post.create({
    data: {
      authorId,
      contentText: `QA clip ${tag} ${RUN}`,
      media: {
        create: {
          uploaderId: authorId,
          kind: 'video',
          declaredContentType: 'video/mp4',
          declaredSize: 1_000_000,
          uploadState: 'ready',
          status: 'approved',
          decisionSource: 'auto',
          decidedAt: now,
          publishedAt: now,
          publicUrl: `https://clips.example.test/qa-q5i-${RUN}/${tag}.mp4`,
          publicKey: `post-media/${authorId}/qa-q5i-${RUN}-${tag}.mp4`,
          byteSize: 1_000_000,
          contentType: 'video/mp4',
          durationSeconds: opts.seconds ?? 20,
          ...(opts.media ?? {}),
        },
      },
      ...(opts.consent === null ? {} : { featureConsent: { create: { userId: authorId, grantedAt: now, ...(opts.consent ?? {}) } } }),
    },
  });
  return post.id as string;
}

test.describe.serial('Real feed: Talents clips and who may appear', () => {
  test.setTimeout(240_000);
  let weekId = '';
  const weekStart = londonWeekStart(new Date());
  const shown: Record<string, { postId: string; username: string; userId: string; token: string }> = {};
  const hidden: Record<string, { postId: string; username: string }> = {};

  test.beforeAll(async () => {
    // A week row for this week may be left over from an earlier run; its slate is of no interest to this spec.
    await db().talentWeek.deleteMany({ where: { weekStart } });

    const a30 = await verifiedAccount('tal-adult', 30);
    const a17 = await verifiedAccount('tal-seventeen', 17);
    const a14 = await verifiedAccount('tal-fourteen', 14);
    const aSpons = await verifiedAccount('tal-sponsor', 28);
    const a14pending = await verifiedAccount('tal-pending', 14);
    const a14other = await verifiedAccount('tal-otherguard', 14);
    // Extra rows whose account set-up is the least certain: if one cannot be made, its row is left out (nothing else changes).
    let a15unconfirmed: Awaited<ReturnType<typeof verifiedAccount>> | null = null;
    try {
      a15unconfirmed = await verifiedAccount('tal-unconfirmed', 15, { guardianConfirms: false });
    } catch {
      a15unconfirmed = null;
    }
    const aWithdrawn = await verifiedAccount('tal-withdrawn', 29);
    const aPulled = await verifiedAccount('tal-pulled', 31);
    const aShort = await verifiedAccount('tal-short', 33);
    const aLong = await verifiedAccount('tal-long', 34);
    const aPrivate = await verifiedAccount('tal-private', 35);
    const aSensitive = await verifiedAccount('tal-sensitive', 36);
    const aNoConsent = await verifiedAccount('tal-noconsent', 37);
    let k12: Awaited<ReturnType<typeof verifiedAccount>> | null = null;
    try {
      k12 = await verifiedAccount('tal-twelve', 12);
    } catch {
      k12 = null; // a 12-year-old account could not be made with a username here: that row is left out below
    }

    await db().user.update({ where: { id: aPrivate.userId }, data: { isProfilePublic: false } });
    await db().user.update({ where: { id: aSensitive.userId }, data: { mediaSensitive: true } });

    const approved = (guardianEmail: string) => ({ guardianStatus: 'approved', guardianEmailHash: emailKey(guardianEmail), guardianDecidedAt: new Date() });

    const p30 = await clipPost(a30.userId, 'adult');
    const p17 = await clipPost(a17.userId, 'seventeen');
    const p14 = await clipPost(a14.userId, 'fourteen', { consent: approved(a14.guardianEmail!) });
    const pSpons = await clipPost(aSpons.userId, 'sponsor');
    const p14pending = await clipPost(a14pending.userId, 'pending', { consent: { guardianStatus: 'pending', guardianEmailHash: emailKey(a14pending.guardianEmail!) } });
    const p14other = await clipPost(a14other.userId, 'otherguard', { consent: approved(`someone.else.${RUN}@example.test`) });
    const p15un = a15unconfirmed ? await clipPost(a15unconfirmed.userId, 'unconfirmed', { consent: approved(a15unconfirmed.guardianEmail!) }) : null;
    const pWithdrawn = await clipPost(aWithdrawn.userId, 'withdrawn', { consent: { withdrawnAt: new Date() } });
    const pPulled = await clipPost(aPulled.userId, 'pulled');
    const pShort = await clipPost(aShort.userId, 'short', { seconds: 5 });
    const pLong = await clipPost(aLong.userId, 'long', { seconds: 75 });
    const pPrivate = await clipPost(aPrivate.userId, 'private');
    const pSensitive = await clipPost(aSensitive.userId, 'sensitive');
    const pNoConsent = await clipPost(aNoConsent.userId, 'noconsent', { consent: null });
    const p12 = k12 ? await clipPost(k12.userId, 'twelve', { consent: approved(k12.guardianEmail!) }) : null;

    const week = await db().talentWeek.create({ data: { weekStart, source: 'community', publishedAt: new Date() } });
    weekId = week.id as string;
    const slot = (postId: string, position: number, headline: string, extra: Record<string, unknown> = {}) =>
      db().talentSlateItem.create({ data: { weekId, postId, position, headline, addedById: a30.userId, ...extra } });

    await slot(p30, 1, `Adult clip ${RUN}`);
    await slot(p17, 2, `Seventeen clip ${RUN}`);
    await slot(p14, 3, `Fourteen clip ${RUN}`);
    await slot(pSpons, 4, `Sponsored clip ${RUN}`, { slotType: 'sponsored', sponsorName: `Acme Boots ${RUN}` });
    await slot(p14pending, 5, `Pending clip ${RUN}`);
    await slot(p14other, 6, `Other guardian clip ${RUN}`);
    if (p15un) await slot(p15un, 7, `Unconfirmed clip ${RUN}`);
    await slot(pWithdrawn, 8, `Withdrawn clip ${RUN}`);
    await slot(pPulled, 9, `Pulled clip ${RUN}`, { pulledAt: new Date(), pulledById: a30.userId });
    await slot(pShort, 10, `Short clip ${RUN}`);
    await slot(pLong, 11, `Long clip ${RUN}`);
    await slot(pPrivate, 12, `Private clip ${RUN}`);
    await slot(pSensitive, 13, `Sensitive clip ${RUN}`);
    await slot(pNoConsent, 14, `No consent clip ${RUN}`);
    if (p12 && k12) await slot(p12, 15, `Twelve clip ${RUN}`);

    shown.adult = { postId: p30, username: a30.username, userId: a30.userId, token: a30.token };
    shown.seventeen = { postId: p17, username: a17.username, userId: a17.userId, token: a17.token };
    shown.fourteen = { postId: p14, username: a14.username, userId: a14.userId, token: a14.token };
    shown.sponsor = { postId: pSpons, username: aSpons.username, userId: aSpons.userId, token: aSpons.token };
    hidden.pending = { postId: p14pending, username: a14pending.username };
    hidden.otherGuardian = { postId: p14other, username: a14other.username };
    if (p15un && a15unconfirmed) hidden.unconfirmed = { postId: p15un, username: a15unconfirmed.username };
    hidden.withdrawn = { postId: pWithdrawn, username: aWithdrawn.username };
    hidden.pulled = { postId: pPulled, username: aPulled.username };
    hidden.short = { postId: pShort, username: aShort.username };
    hidden.long = { postId: pLong, username: aLong.username };
    hidden.private = { postId: pPrivate, username: aPrivate.username };
    hidden.sensitive = { postId: pSensitive, username: aSensitive.username };
    hidden.noConsent = { postId: pNoConsent, username: aNoConsent.username };
    if (p12 && k12) hidden.twelve = { postId: p12, username: k12.username };
  });

  test.afterAll(async () => {
    if (weekId) await db().talentWeek.deleteMany({ where: { id: weekId } });
  });

  async function readClips(until: (items: Item[]) => boolean): Promise<{ source: string | null; items: Item[] }> {
    let last: { source: string | null; items: Item[] } = { source: null, items: [] };
    await expect
      .poll(
        async () => {
          const res = await api('GET', '/public/talents/weekend-clips');
          if (res.status !== 200) return false;
          last = res.body;
          return until(res.body.items);
        },
        { timeout: 100_000, intervals: [1000, 2000, 5000] },
      )
      .toBe(true);
    return last;
  }
  const names = (items: Item[]) => items.map((i) => i.username as string);

  test('the public read (no sign-in) lists exactly the clips that pass every rule, in slate order, with a sponsored one after three others', async () => {
    const got = await readClips((items) => items.length >= 4);
    expect(got.source).toBe('community');
    expect(names(got.items)).toEqual([shown.adult.username, shown.seventeen.username, shown.fourteen.username, shown.sponsor.username]);
    expect(got.items.map((i) => i.position)).toEqual([1, 2, 3, 4]);
    expect(got.items[3].slotType).toBe('sponsored');
    expect(got.items[3].sponsorName).toBe(`Acme Boots ${RUN}`);
    expect(got.items[0].slotType).toBe('organic');
    expect(got.items[0].headline).toBe(`Adult clip ${RUN}`);
    expect(got.items[0].durationSeconds).toBe(20);
    expect(got.items[0].mediaUrl).toBe(`https://clips.example.test/qa-q5i-${RUN}/adult.mp4`);
    expect(got.items[0].sourceLabel).toBeNull();
    // Nobody who fails a rule is in the list, whatever the reason.
    const listed = new Set(names(got.items));
    for (const [why, h] of Object.entries(hidden)) expect(listed.has(h.username), `${why} must not be listed`).toBe(false);
  });

  test('each clip carries only the allow-listed fields: no name, age, club, e-mail, identifier or date of birth', async () => {
    const got = await readClips((items) => items.length >= 4);
    for (const item of got.items) {
      expect(Object.keys(item).sort()).toEqual(['durationSeconds', 'headline', 'mediaUrl', 'position', 'slotType', 'sponsorName', 'sourceLabel', 'username'].sort());
    }
    const text = JSON.stringify(got);
    for (const who of Object.values(shown)) expect(text).not.toContain(who.userId);
    expect(text).not.toMatch(/@example\.test|dateOfBirth|guardian|email/i);
  });

  test('the page shows those clips (desktop): handle, headline, "Sponsored · name"; none of the hidden ones', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await readClips((items) => items.length >= 4);
    await page.goto('/');
    await expect(talents(page)).toBeVisible();
    await expect(talents(page).getByRole('heading', { name: 'Clips from this weekend' })).toBeVisible();
    const tiles = talents(page).locator('article.home-clip');
    await expect(tiles).toHaveCount(4);
    await expect(tiles.nth(0).locator('.home-clip__caption')).toHaveText(`@${shown.adult.username}`);
    await expect(tiles.nth(0).locator('.home-clip__name')).toHaveText(`Adult clip ${RUN}`);
    await expect(tiles.nth(1).locator('.home-clip__caption')).toHaveText(`@${shown.seventeen.username}`);
    await expect(tiles.nth(2).locator('.home-clip__caption')).toHaveText(`@${shown.fourteen.username}`);
    await expect(tiles.nth(3).locator('.home-clip__sponsored')).toHaveText(`Sponsored · Acme Boots ${RUN}`);
    for (const [why, h] of Object.entries(hidden)) await expect(talents(page), `${why} must not show`).not.toContainText(h.username);
    await shot(page, '92-i-home-talents-real');
  });

  test('a clip whose author withdraws their consent is gone from the public read at once', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const res = await api('POST', `/posts/${shown.seventeen.postId}/feature-on-home/withdraw`, { token: shown.seventeen.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    // No waiting for the 60 second copy: withdrawing clears it.
    const after = await api('GET', '/public/talents/weekend-clips');
    expect(after.status).toBe(200);
    // Only two clips that are not sponsored are left, so the sponsored clip no longer has three before it and is not shown.
    expect(names(after.body.items)).toEqual([shown.adult.username, shown.fourteen.username]);
    await page.goto('/');
    await expect(talents(page).locator('article.home-clip')).toHaveCount(2);
    await expect(talents(page)).not.toContainText(shown.seventeen.username);
    await expect(talents(page)).not.toContainText('Sponsored');
  });

  test('a guardian who is replaced voids the earlier approval: the clip leaves the public read within the minute', async () => {
    // The author's guardian address changes: the stored approval no longer matches the guardian on the account.
    await db().guardian.updateMany({ where: { minorUserId: shown.fourteen.userId }, data: { email: `new.guardian.${RUN}@example.test` } });
    const got = await readClips((items) => !names(items).includes(shown.fourteen.username));
    expect(names(got.items)).toEqual([shown.adult.username]);
  });

  test('no published week at all: an empty read, and no section on the page', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await db().talentWeek.update({ where: { id: weekId }, data: { publishedAt: null } });
    const got = await readClips((items) => items.length === 0);
    expect(got.source).toBeNull();
    await page.goto('/');
    await expect(page.locator('.home-pillar')).toHaveCount(3);
    await expect(talents(page)).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Document title, meta tags and robots (as the staging build sets them)', () => {
  test('"/": title, description, social tags, theme colour; not indexable; no canonical link and no share picture', async ({ page }) => {
    await stubHome(page);
    await page.goto('/');
    await expect(page).toHaveTitle('Soccernity');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', DESCRIPTION);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'Soccernity');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Soccernity');
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', DESCRIPTION);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#282E65');
    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary');
    // Only an indexable production build adds these.
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('lang', /^en/);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
  });

  test('/robots.txt disallows everything outside an indexable production build', async ({ page }) => {
    const res = await page.request.get('/robots.txt');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/^text\/plain/);
    expect(await res.text()).toBe('User-agent: *\nDisallow: /\n');
  });

  test('the same robots tag is on other routes, and each route names itself in the title as a visitor moves around', async ({ page }) => {
    await stubHome(page);
    await page.goto('/');
    await page.locator('.home-hero__copy').getByRole('link', { name: 'Explore fixtures' }).click();
    await expect(page).toHaveURL(/\/sports-hub/);
    // Since #1514 every route but the homepage has its own title.
    await expect(page).toHaveTitle('Sports Hub | Soccernity');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    await page.goto('/login');
    await expect(page).toHaveTitle('Log in | Soccernity');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  });
});
