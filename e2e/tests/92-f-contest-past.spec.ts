// QA Q5 (92-f): the Contest's past months for the player: /contest/past (the ended months, newest first) and
// /contest/past/:cycleId (one month: weekly winners, monthly winners). Login required. Desktop 1280 and mobile 390.
// Covers: signed out, an empty list, a load error, the list and its paging, a month with every kind of week (winners,
// no winners, forfeited, one or two weeks that did not run), no winner this month, a month that is not found, a month
// that fails to load, minors (a confirmed under-18 is listed, a withdrawn-consent minor is left out with the slot kept
// vacant) and winner pictures (Decision Log #934 and #935: an approved picture shows, a pending, rejected, missing or
// unloadable one is the silhouette, a private profile keeps its picture, a person who blocked the viewer shows the
// silhouette, a person the viewer blocked still shows the picture).
//
// REAL: the API, Postgres and the page. SEEDED in Postgres: the ended months (a cycle, its four rounds, entries, winners
// and standings; the contest clock has no way to make a month that ended decades ago), under far-past month keys so they
// never meet a real month. Each test removes the months it made when the file ends. STUBBED IN THE BROWSER: an empty list
// and load errors (a healthy server never answers them), a one-row page size, and the picture host (a different origin
// that serves a tiny PNG, or a 404 for the "broken" one).
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { api, db } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import {
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  expectNoSidewaysScroll,
  expectTapTargets,
  failOnce,
  shot,
  signIn,
  type Verified,
  CORS_HEADERS,
} from '../support/q5-community';

const PIC_HOST = 'https://media.q5-pastcontest.test';
const BACK = '← Past contests';

// ---------------------------------------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------------------------------------
const madeCycles: string[] = [];
test.afterAll(async () => {
  // The months are this file's own; the entries, winners and standings go with them (cascade).
  if (madeCycles.length > 0) await db().contestCycle.deleteMany({ where: { id: { in: madeCycles } } });
});

let seq = 0;
const label = (what: string) => `${what} ${RUN} ${(seq += 1)}`;

/** "March 1996", as the page prints a month key. */
function monthName(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** `n` unused month keys in the far past, newest first (no real contest month is ever this old). */
async function monthKeys(n: number): Promise<string[]> {
  const keys = new Set<string>();
  while (keys.size < n) {
    const y = 1900 + Math.floor(Math.random() * 50);
    const m = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
    const key = `${y}-${m}`;
    if (!keys.has(key) && !(await db().contestCycle.findUnique({ where: { monthKey: key } }))) keys.add(key);
  }
  return [...keys].sort().reverse();
}

/** The month after `key` ("1999-12" gives "2000-01"): a cursor that starts the list at `key`. */
function nextMonth(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

interface WeekSeed {
  winners?: Verified[];
  forfeited?: boolean;
  notRun?: boolean;
}
interface MonthSeed {
  key: string;
  title: string;
  /** Weeks 1 to 3. */
  weeks?: [WeekSeed, WeekSeed, WeekSeed];
  /** The monthly winners, first place first. */
  standings?: Verified[];
}
/** An ended month, written the way the contest writes one at the crown. */
async function seedMonth(o: MonthSeed): Promise<{ id: string; key: string; title: string; label: string }> {
  const [y, m] = o.key.split('-').map(Number);
  const startsAt = new Date(Date.UTC(y, m - 1, 1));
  const endsAt = new Date(Date.UTC(y, m, 1));
  const cycle = await db().contestCycle.create({
    data: { title: o.title, status: 'completed', monthKey: o.key, startsAt, endsAt, finalOpenedAt: startsAt, crownedAt: endsAt, minimumTally: 1 },
  });
  madeCycles.push(cycle.id);
  const weeks = o.weeks ?? [{}, {}, {}];
  for (let n = 1; n <= 4; n += 1) {
    const spec: WeekSeed = n <= 3 ? weeks[n - 1] : {};
    const opensAt = new Date(startsAt.getTime() + (n - 1) * 7 * 86_400_000);
    const round = await db().contestRound.create({
      data: {
        cycleId: cycle.id,
        weekNumber: n,
        status: spec.notRun ? 'not_run' : 'judged',
        opensAt,
        closesAt: new Date(opensAt.getTime() + 4 * 86_400_000),
        judgedAt: spec.notRun ? null : new Date(opensAt.getTime() + 6 * 86_400_000),
        forfeited: spec.forfeited === true,
      },
    });
    for (const [i, winner] of (spec.winners ?? []).entries()) {
      const post = await db().post.create({ data: { authorId: winner.userId, contentText: `Past clip ${RUN} ${(seq += 1)}` } });
      const entry = await db().contestEntry.create({
        data: { cycleId: cycle.id, roundId: round.id, postId: post.id, userId: winner.userId, submittedAt: opensAt },
      });
      await db().contestRoundWinner.create({ data: { roundId: round.id, entryId: entry.id, userId: winner.userId, position: i + 1 } });
    }
  }
  for (const [i, who] of (o.standings ?? []).entries()) {
    await db().contestStanding.create({ data: { cycleId: cycle.id, userId: who.userId, position: i + 1 } });
  }
  return { id: cycle.id, key: o.key, title: o.title, label: monthName(o.key) };
}

/** Whose guardian has stepped back: the "withdrawn consent" state. */
async function withdrawnMinor(name: string): Promise<Verified> {
  const minor = await confirmedMinor(name, 15);
  await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'declined' } });
  return minor;
}

const monthItems = (page: Page) => page.locator('ul.past-contests > li');
/** The list entry of one month, pressing "Show earlier months" until it is on the page. */
async function monthItem(page: Page, id: string): Promise<Locator> {
  const item = monthItems(page).filter({ has: page.locator(`a[href="/contest/past/${id}"]`) });
  for (let i = 0; i < 60 && (await item.count()) === 0; i += 1) {
    const more = page.getByRole('button', { name: 'Show earlier months' });
    if ((await more.count()) === 0) break;
    const before = await monthItems(page).count();
    await more.click();
    await expect.poll(() => monthItems(page).count(), { timeout: 15_000 }).toBeGreaterThan(before);
  }
  await expect(item).toHaveCount(1);
  return item;
}
async function openList(page: Page) {
  await page.goto('/contest/past');
  await expect(page.getByRole('heading', { name: 'Past contests', level: 1 })).toBeVisible();
}

const winnerRows = (scope: Locator) => scope.locator('li.contest-winner');
const rowOf = (scope: Locator, who: { username: string }) =>
  winnerRows(scope).filter({ has: scope.page().getByRole('link', { name: who.username, exact: true }) });
const monthlySection = (page: Page) => page.locator('section.contest-section').filter({ has: page.getByRole('heading', { name: 'Monthly winners', level: 2 }) });
const weeklySection = (page: Page) => page.locator('section.contest-section').filter({ has: page.getByRole('heading', { name: 'Weekly winners', level: 2 }) });
const weekBlock = (page: Page, n: number) => weeklySection(page).locator('.past-contest__week').filter({ has: page.getByRole('heading', { name: `Week ${n}`, level: 3 }) });

/** The text of a winner row: "<name><label>" in the order the row prints them. */
async function rowTexts(rows: Locator): Promise<string[]> {
  return rows.evaluateAll((els) =>
    els.map((e) => `${e.querySelector('.contest-winner__name')?.textContent?.trim()} | ${e.querySelector('.contest-winner__round')?.textContent?.trim()}`),
  );
}

// Pictures: the row exactly as the picture review writes it; the bytes come from a browser-side stand-in host.
type Kind = 'approved' | 'pending' | 'rejected';
async function setPicture(who: { userId: string }, kind: Kind, name: string): Promise<string> {
  const url = `${PIC_HOST}/${name}.png`;
  await db().user.update({
    where: { id: who.userId },
    data: {
      avatarUrl: url,
      avatarKey: `${kind === 'approved' ? 'profile-media' : 'private-profile'}/${who.userId}/${name}.png`,
      avatarStatus: kind,
      ...(kind === 'rejected' ? { avatarRejectionReason: 'QA reason' } : {}),
    },
  });
  return url;
}
async function serveMedia(page: Page): Promise<void> {
  await page.route(`${PIC_HOST}/**`, (route) =>
    route.request().url().includes('broken')
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ status: 200, contentType: 'image/png', body: pngOfWidth(24) }),
  );
}
async function expectPicture(row: Locator, url: string) {
  await expect(row.locator('.contest-winner__avatar img.sn-avatar-picture')).toHaveAttribute('src', url);
  await expect(row.locator('.contest-winner__avatar .sn-default-avatar')).toHaveCount(0);
}
async function expectSilhouette(row: Locator) {
  await expect(row.locator('.contest-winner__avatar .sn-default-avatar')).toBeVisible();
  await expect(row.locator('.contest-winner__avatar img')).toHaveCount(0);
}

/** The element answers a press 10 px above and below its own box (the 44 px target is drawn outside the box). */
async function expectHitArea(link: Locator, min = 44) {
  const box = (await link.boundingBox())!;
  const reach = Math.max(0, (min - box.height) / 2);
  const hits = await link.evaluate(
    (el, args) => {
      const cx = args.x + args.w / 2;
      const at = (y: number) => {
        const hit = document.elementFromPoint(cx, y);
        return hit === el || (hit !== null && el.contains(hit));
      };
      return [at(args.y - args.reach + 1), at(args.y + args.h + args.reach - 1)];
    },
    { x: box.x, y: box.y, w: box.width, h: box.height, reach },
  );
  expect(hits, 'a press just inside the 44 px area reaches the link').toEqual([true, true]);
}

const NAMES_ONLY = new Set(['weekNumber', 'position', 'userId', 'publicName', 'entryId', 'postId', 'picture']);

// =========================================================================================================
test.describe('Past contests: /contest/past', () => {
  test('signed out: both pages ask for a log in and call the API for nothing; the API refuses too', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (r) => {
      if (/localhost:3100\/contest\/cycles/.test(r.url())) calls.push(r.url());
    });
    for (const path of ['/contest/past', '/contest/past/00000000-0000-4000-8000-000000000000']) {
      await page.goto(path);
      await expect(page.getByText('Log in to see past contests.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    }
    expect(calls, 'a signed-out visit must not read the months').toEqual([]);
    await page.getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await api('GET', '/contest/cycles')).status).toBe(401);
    expect((await api('GET', '/contest/cycles/00000000-0000-4000-8000-000000000000')).status).toBe(401);
  });

  test('an empty list says there are no past contests yet, and the way back to the Contest is there', async ({ page }) => {
    const who = await adult('pce');
    await signIn(page, who);
    const empty = (route: Route) => route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
    await page.route(/localhost:3100\/contest\/cycles(\?.*)?$/, empty);
    await openList(page);
    await expect(page.getByText('No past contests yet.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Past contests' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show earlier months' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '← Contest' })).toHaveAttribute('href', '/contest');
    await shot(page, 'f-past-empty-desktop');
  });

  test('a list that fails to load says so in one sentence, and loads on the next visit', async ({ page }) => {
    const who = await adult('pcf');
    await signIn(page, who);
    await failOnce(page, /localhost:3100\/contest\/cycles(\?.*)?$/);
    await page.goto('/contest/past');
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load past contests. Please try again shortly.');
    await expect(page.getByRole('heading', { name: 'Past contests', level: 1 })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Past contests', level: 1 })).toBeVisible();
  });

  test('the ended months newest first: monthly winners with their places, "No winner this month.", names only', async ({ page }) => {
    const [first, third] = [await adult('pc1'), await adult('pc3')];
    const minor = await confirmedMinor('pc2', 15);
    const viewer = await adult('pcv');
    const [newKey, oldKey] = await monthKeys(2);
    const newer = await seedMonth({ key: newKey, title: label('Past newer'), weeks: [{ winners: [first] }, { winners: [third] }, {}], standings: [first, minor, third] });
    const older = await seedMonth({ key: oldKey, title: label('Past older'), standings: [] });

    await signIn(page, viewer);
    await openList(page);
    const olderItem = await monthItem(page, older.id);
    const newerItem = await monthItem(page, newer.id);

    // The newest month first.
    const order = await page.locator('ul.past-contests > li a[href^="/contest/past/"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(order.indexOf(`/contest/past/${newer.id}`)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(`/contest/past/${newer.id}`)).toBeLessThan(order.indexOf(`/contest/past/${older.id}`));
    // Every month before it in the list is a newer one: the keys never go up down the page.
    const keys = await Promise.all(order.map(async (href) => (await db().contestCycle.findUnique({ where: { id: href!.split('/').pop()! } }))?.monthKey as string));
    expect([...keys].sort().reverse()).toEqual(keys);

    await expect(newerItem.getByRole('heading', { name: newer.label, level: 2 })).toBeVisible();
    expect(await rowTexts(winnerRows(newerItem))).toEqual([
      `${first.username} | 1st · Monthly winner`,
      `${minor.username} | 2nd · Monthly winner`,
      `${third.username} | 3rd · Monthly winner`,
    ]);
    await expect(rowOf(newerItem, first).getByRole('link', { name: first.username })).toHaveAttribute('href', `/users/${first.userId}`);
    await expect(rowOf(newerItem, minor).getByRole('link', { name: minor.username })).toHaveAttribute('href', `/users/${minor.userId}`);
    // Names only: a username, never the real name, and no number of any kind.
    await expect(newerItem).not.toContainText('Quinn Player');
    await expect(newerItem).not.toContainText(/\b(point|vote|like|view|comment)s?\b/i);
    await expect(newerItem.getByRole('link', { name: `See ${newer.label}` })).toHaveText('See the month ›');

    await expect(olderItem.getByRole('heading', { name: older.label, level: 2 })).toBeVisible();
    await expect(olderItem.getByText('No winner this month.')).toBeVisible();
    await expect(winnerRows(olderItem)).toHaveCount(0);
    await shot(page, 'f-past-list-desktop');

    // The link opens that month.
    await newerItem.getByRole('link', { name: `See ${newer.label}` }).click();
    await expect(page).toHaveURL(new RegExp(`/contest/past/${newer.id}$`));
    await expect(page.getByRole('heading', { name: newer.title, level: 1 })).toBeVisible();
  });

  test('the list is paged: "Show earlier months" adds the next page, and says so when it cannot', async ({ page }) => {
    const [a, b, c] = [await adult('pg1'), await adult('pg2'), await adult('pg3')];
    const [keyA, keyB, keyC] = await monthKeys(3);
    await seedMonth({ key: keyA, title: label('Page A'), standings: [a] });
    await seedMonth({ key: keyB, title: label('Page B'), standings: [b] });
    await seedMonth({ key: keyC, title: label('Page C'), standings: [c] });
    const viewer = await adult('pgv');
    await signIn(page, viewer);

    // One month per page: the second page is the next older month.
    const oneAtATime = (route: Route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '1');
      return route.continue({ url: url.toString() });
    };
    const list = /localhost:3100\/contest\/cycles(\?.*)?$/;
    await page.route(list, oneAtATime);
    await openList(page);
    await expect(monthItems(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Show earlier months' }).click();
    await expect(monthItems(page)).toHaveCount(2);
    const shown = await page.locator('ul.past-contests > li h2').allTextContents();
    expect(shown).toHaveLength(2);
    await page.unroute(list, oneAtATime);

    // A page that cannot be read: the line says so, the months already shown stay, the button stays.
    const refuse = (route: Route) => route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    const next = /localhost:3100\/contest\/cycles\?.*cursor=/;
    await page.route(next, refuse);
    await page.getByRole('button', { name: 'Show earlier months' }).click();
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load more. Please try again.');
    await expect(monthItems(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Show earlier months' })).toBeEnabled();
    // And when the server answers again, the next click works.
    await page.unroute(next, refuse);
    const before = await monthItems(page).count();
    await page.getByRole('button', { name: 'Show earlier months' }).click();
    await expect.poll(() => monthItems(page).count()).toBeGreaterThan(before);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('the API: newest month first, a month-key cursor, limits, and names only in every winner row', async () => {
    const [p1, p2] = [await adult('api1'), await adult('api2')];
    const viewer = await adult('apiv');
    const [k1, k2, k3] = await monthKeys(3);
    const months = [
      await seedMonth({ key: k1, title: label('Api one'), weeks: [{ winners: [p1, p2] }, {}, {}], standings: [p1, p2] }),
      await seedMonth({ key: k2, title: label('Api two'), standings: [] }),
      await seedMonth({ key: k3, title: label('Api three'), standings: [p2] }),
    ];
    const token = viewer.token;
    const page1 = await api('GET', `/contest/cycles?limit=24&cursor=${nextMonth(k1)}`, { token });
    expect(page1.status, JSON.stringify(page1.body)).toBe(200);
    const ids = (page1.body.items as Array<{ id: string }>).map((i) => i.id);
    for (const m of months) expect(ids, 'every ended month this test made is listed').toContain(m.id);
    const keys = (page1.body.items as Array<{ monthKey: string }>).map((i) => i.monthKey);
    expect([...keys].sort().reverse()).toEqual(keys);
    // A month with winners names them; one without says no winner. Only names and places: no points, votes or likes.
    const one = page1.body.items.find((i: any) => i.id === months[0].id);
    expect([one.outcome, one.topThree.map((t: any) => [t.position, t.publicName])]).toEqual(['winners', [[1, p1.username], [2, p2.username]]]);
    const two = page1.body.items.find((i: any) => i.id === months[1].id);
    expect(two.outcome).not.toBe('winners');
    expect(two.topThree).toEqual([]);
    for (const row of page1.body.items.flatMap((i: any) => i.topThree)) {
      expect(Object.keys(row).filter((k) => !['position', 'userId', 'publicName', 'picture'].includes(k)), JSON.stringify(row)).toEqual([]);
    }

    // The cursor is the month of the last row; the next page holds only older months.
    const small = await api('GET', '/contest/cycles?limit=1', { token });
    expect(small.body.items).toHaveLength(1);
    expect(small.body.nextCursor).toBe(small.body.items[0].monthKey);
    const olderPage = await api('GET', `/contest/cycles?limit=24&cursor=${k1}`, { token });
    const olderKeys = (olderPage.body.items as Array<{ monthKey: string }>).map((i) => i.monthKey);
    expect(olderKeys.every((k) => k < k1)).toBe(true);
    // Other tests' months can sit between these three, so this checks the order of ours, not their position in the list.
    expect(olderKeys).toContain(k2);
    expect(olderKeys).toContain(k3);
    expect(olderKeys.indexOf(k2)).toBeLessThan(olderKeys.indexOf(k3));
    expect(olderKeys).not.toContain(k1);

    // The limits and the cursor shape are checked.
    expect((await api('GET', '/contest/cycles?limit=25', { token })).status).toBe(400);
    expect((await api('GET', '/contest/cycles?limit=0', { token })).status).toBe(400);
    expect((await api('GET', '/contest/cycles?cursor=not-a-month', { token })).status).toBe(400);
  });
});

// =========================================================================================================
test.describe('One past month: /contest/past/:cycleId', () => {
  test('weekly winners week by week, monthly winners with their places, the month named, names only', async ({ page }) => {
    const [p1, p2, p3] = [await adult('mo1'), await adult('mo2'), await adult('mo3')];
    const viewer = await adult('mov');
    const [key] = await monthKeys(1);
    const month = await seedMonth({
      key,
      title: label('Month full'),
      weeks: [{ winners: [p1, p2, p3] }, { winners: [p2, p3] }, { winners: [p3] }],
      standings: [p2, p3, p1],
    });

    await signIn(page, viewer);
    await page.goto(`/contest/past/${month.id}`);
    await expect(page.getByRole('heading', { name: month.title, level: 1 })).toBeVisible();
    await expect(page.locator('.contest-hero__eyebrow')).toHaveText(month.label);
    await expect(page.getByRole('link', { name: BACK })).toHaveAttribute('href', '/contest/past');

    // Weeks 1, 2 and 3 in order; each week's winners by place.
    await expect(weeklySection(page).getByRole('heading', { level: 3 })).toHaveText(['Week 1', 'Week 2', 'Week 3']);
    expect(await rowTexts(winnerRows(weekBlock(page, 1)))).toEqual([`${p1.username} | 1st`, `${p2.username} | 2nd`, `${p3.username} | 3rd`]);
    expect(await rowTexts(winnerRows(weekBlock(page, 2)))).toEqual([`${p2.username} | 1st`, `${p3.username} | 2nd`]);
    expect(await rowTexts(winnerRows(weekBlock(page, 3)))).toEqual([`${p3.username} | 1st`]);
    // The month's top three.
    expect(await rowTexts(winnerRows(monthlySection(page)))).toEqual([
      `${p2.username} | 1st · Monthly winner`,
      `${p3.username} | 2nd · Monthly winner`,
      `${p1.username} | 3rd · Monthly winner`,
    ]);
    // Nothing that says it did not run, nothing about points, votes or real names.
    await expect(page.getByTestId('past-not-run')).toHaveCount(0);
    await expect(page.getByText('No winner this month.')).toHaveCount(0);
    await expect(page.getByText('Quinn Player')).toHaveCount(0);
    await expect(page.locator('.contest-page')).not.toContainText(/\b(point|vote|like|view|comment)s?\b/i);
    await shot(page, 'f-past-month-desktop', true);

    // A winner's name opens their profile.
    await monthlySection(page).getByRole('link', { name: p2.username, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/users/${p2.userId}$`));

    // The same month through the API: names and places only; the week-4 ranking and its points are not sent.
    const detail = await api('GET', `/contest/cycles/${month.id}`, { token: viewer.token });
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    expect(detail.body.finalRanking).toBeNull();
    for (const row of [...detail.body.weeklyWinners, ...detail.body.monthlyStandings]) {
      expect(Object.keys(row).filter((k) => !NAMES_ONLY.has(k)), JSON.stringify(row)).toEqual([]);
    }
    expect(detail.body.weeklyWinners).toHaveLength(6);
    expect(detail.body.monthlyStandings.map((s: any) => [s.position, s.userId])).toEqual([[1, p2.userId], [2, p3.userId], [3, p1.userId]]);
  });

  test('a week with no winners, a forfeited week, and a month with no winner each say so in one plain line', async ({ page }) => {
    const [p1, p2] = [await adult('wk1'), await adult('wk2')];
    const viewer = await adult('wkv');
    const [key] = await monthKeys(1);
    const month = await seedMonth({
      key,
      title: label('Month weeks'),
      weeks: [{ forfeited: true }, {}, { winners: [p1, p2] }],
      standings: [],
    });
    await signIn(page, viewer);
    await page.goto(`/contest/past/${month.id}`);
    await expect(weeklySection(page).getByRole('heading', { level: 3 })).toHaveText(['Week 1', 'Week 2', 'Week 3']);
    await expect(weekBlock(page, 1).getByText('This week was forfeited. No winners.')).toBeVisible();
    await expect(winnerRows(weekBlock(page, 1))).toHaveCount(0);
    await expect(weekBlock(page, 2).getByText('No winners this week.')).toBeVisible();
    await expect(winnerRows(weekBlock(page, 3))).toHaveCount(2);
    await expect(monthlySection(page).getByText('No winner this month.')).toBeVisible();
    await expect(winnerRows(monthlySection(page))).toHaveCount(0);
    // A week that was forfeited is not described as "did not run".
    await expect(page.getByTestId('past-not-run')).toHaveCount(0);
  });

  test('a month created late names the weeks that did not run once, and leaves them out of the weekly list', async ({ page }) => {
    const [p1, p2] = [await adult('nr1'), await adult('nr2')];
    const viewer = await adult('nrv');
    const [keyOne, keyTwo] = await monthKeys(2);
    const oneWeek = await seedMonth({ key: keyOne, title: label('Month week 1 not run'), weeks: [{ notRun: true }, { winners: [p1] }, { winners: [p2] }], standings: [p1] });
    const twoWeeks = await seedMonth({ key: keyTwo, title: label('Month weeks 1 and 2 not run'), weeks: [{ notRun: true }, { notRun: true }, { winners: [p2] }], standings: [] });
    await signIn(page, viewer);

    await page.goto(`/contest/past/${oneWeek.id}`);
    await expect(page.getByTestId('past-not-run')).toHaveText('Week 1 did not run.');
    await expect(weeklySection(page).getByRole('heading', { level: 3 })).toHaveText(['Week 2', 'Week 3']);
    await expect(page.getByText('forfeited', { exact: false })).toHaveCount(0);
    await expect(monthlySection(page).getByText(`${p1.username}`)).toBeVisible();

    await page.goto(`/contest/past/${twoWeeks.id}`);
    await expect(page.getByTestId('past-not-run')).toHaveText('Weeks 1 and 2 did not run.');
    await expect(weeklySection(page).getByRole('heading', { level: 3 })).toHaveText(['Week 3']);
    await expect(page.getByText('forfeited', { exact: false })).toHaveCount(0);
    await expect(page.getByText('No winner this month.')).toBeVisible();
    // The API says the same: the weeks that did not run are numbers, not forfeits.
    const detail = await api('GET', `/contest/cycles/${twoWeeks.id}`, { token: viewer.token });
    expect([detail.body.notRunWeeks, detail.body.forfeitedWeeks]).toEqual([[1, 2], []]);
  });

  test('a month that does not exist, one that fails to load, and the way back', async ({ page }) => {
    const viewer = await adult('nfv');
    const [key] = await monthKeys(1);
    const month = await seedMonth({ key, title: label('Month retry'), standings: [] });
    await signIn(page, viewer);

    for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-month']) {
      await page.goto(`/contest/past/${id}`);
      await expect(page.getByRole('alert')).toHaveText('We couldn’t find that contest.');
      await expect(page.getByRole('link', { name: BACK })).toHaveAttribute('href', '/contest/past');
    }
    expect((await api('GET', '/contest/cycles/00000000-0000-4000-8000-000000000000', { token: viewer.token })).status).toBe(404);

    // A server fault is not "not found": its own sentence, and a visit later loads the month.
    await failOnce(page, new RegExp(`localhost:3100/contest/cycles/${month.id}$`));
    await page.goto(`/contest/past/${month.id}`);
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load this contest. Please try again shortly.');
    await expect(page.getByRole('link', { name: BACK })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: month.title, level: 1 })).toBeVisible();
    await page.getByRole('link', { name: BACK }).click();
    await expect(page).toHaveURL(/\/contest\/past$/);
  });

  test('a minor whose guardian withdrew consent is left out everywhere and the slot stays vacant; a confirmed minor stays', async ({ page }) => {
    const gone = await withdrawnMinor('wd1');
    const [second, third] = [await adult('wd2'), await adult('wd3')];
    const kept = await confirmedMinor('wd4', 15);
    const viewer = await adult('wdv');
    const [keyA, keyB] = await monthKeys(2);
    const withdrawn = await seedMonth({
      key: keyA,
      title: label('Month withdrawn'),
      weeks: [{ winners: [gone, second, third] }, {}, {}],
      standings: [gone, second, third],
    });
    const confirmed = await seedMonth({ key: keyB, title: label('Month confirmed minor'), weeks: [{ winners: [kept] }, {}, {}], standings: [kept] });

    await signIn(page, viewer);
    await page.goto(`/contest/past/${withdrawn.id}`);
    await expect(page.getByRole('heading', { name: withdrawn.title, level: 1 })).toBeVisible();
    // Places 2 and 3 keep their places: nobody is promoted into the empty first place.
    expect(await rowTexts(winnerRows(weekBlock(page, 1)))).toEqual([`${second.username} | 2nd`, `${third.username} | 3rd`]);
    expect(await rowTexts(winnerRows(monthlySection(page)))).toEqual([`${second.username} | 2nd · Monthly winner`, `${third.username} | 3rd · Monthly winner`]);
    await expect(page.getByText(gone.username)).toHaveCount(0);
    await expect(page.locator(`a[href="/users/${gone.userId}"]`)).toHaveCount(0);

    await openList(page);
    const item = await monthItem(page, withdrawn.id);
    expect(await rowTexts(winnerRows(item))).toEqual([`${second.username} | 2nd · Monthly winner`, `${third.username} | 3rd · Monthly winner`]);
    await expect(item).not.toContainText(gone.username);

    // The API leaves the person out of every part of both answers.
    const detail = await api('GET', `/contest/cycles/${withdrawn.id}`, { token: viewer.token });
    const list = await api('GET', `/contest/cycles?limit=24&cursor=${nextMonth(keyA)}`, { token: viewer.token });
    for (const body of [detail.body, list.body.items.find((i: any) => i.id === withdrawn.id)]) {
      const text = JSON.stringify(body);
      expect(text).not.toContain(gone.userId);
      expect(text).not.toContain(gone.username);
    }

    // A minor whose guardian confirmed is listed like anyone else.
    await openList(page);
    const keptItem = await monthItem(page, confirmed.id);
    expect(await rowTexts(winnerRows(keptItem))).toEqual([`${kept.username} | 1st · Monthly winner`]);
    await page.goto(`/contest/past/${confirmed.id}`);
    await expect(page.getByRole('heading', { name: confirmed.title, level: 1 })).toBeVisible();
    expect(await rowTexts(winnerRows(weekBlock(page, 1)))).toEqual([`${kept.username} | 1st`]);
  });
});

// =========================================================================================================
test.describe('Winner pictures on the past-contest pages (Decision Log #934, #935)', () => {
  test('an approved picture shows; every other state, and a person who blocked the viewer, shows the silhouette', async ({ page }) => {
    const people = {
      approved: await adult('pi-ok'),
      privateOk: await adult('pi-pr'),
      blocker: await adult('pi-bl'),
      blocked: await adult('pi-bd'),
      pending: await adult('pi-pe'),
      rejected: await adult('pi-re'),
      none: await adult('pi-no'),
      broken: await adult('pi-br'),
    };
    const minor = await confirmedMinor('pi-mi', 15);
    const viewer = await adult('pi-v');
    const other = await adult('pi-o');
    const url = {
      approved: await setPicture(people.approved, 'approved', 'pic-approved'),
      privateOk: await setPicture(people.privateOk, 'approved', 'pic-private'),
      blocker: await setPicture(people.blocker, 'approved', 'pic-blocker'),
      blocked: await setPicture(people.blocked, 'approved', 'pic-blocked'),
      minor: await setPicture(minor, 'approved', 'pic-minor'),
      broken: await setPicture(people.broken, 'approved', 'pic-broken'),
    };
    await setPicture(people.pending, 'pending', 'pic-pending');
    await setPicture(people.rejected, 'rejected', 'pic-rejected');
    // #935: a private profile keeps its approved picture.
    await db().user.update({ where: { id: people.privateOk.userId }, data: { isProfilePublic: false } });
    // The blocker has blocked the viewer; the viewer has blocked "blocked".
    expect([200, 201, 204]).toContain((await api('POST', `/users/${viewer.userId}/block`, { token: people.blocker.token })).status);
    expect([200, 201, 204]).toContain((await api('POST', `/users/${people.blocked.userId}/block`, { token: viewer.token })).status);

    const [keyA, keyB] = await monthKeys(2);
    const pictured = await seedMonth({
      key: keyA,
      title: label('Month pictures'),
      weeks: [{ winners: [minor, people.broken, people.pending] }, { winners: [people.rejected, people.none, people.blocked] }, {}],
      standings: [people.approved, people.privateOk, people.blocker],
    });
    const plain = await seedMonth({ key: keyB, title: label('Month silhouettes'), standings: [people.pending, people.rejected, people.none] });

    await serveMedia(page);
    await signIn(page, viewer);

    // The list.
    await openList(page);
    const item = await monthItem(page, pictured.id);
    await expectPicture(rowOf(item, people.approved), url.approved);
    await expectPicture(rowOf(item, people.privateOk), url.privateOk);
    await expectSilhouette(rowOf(item, people.blocker));
    await expect(rowOf(item, people.blocker).getByRole('link', { name: people.blocker.username })).toBeVisible();
    const plainItem = await monthItem(page, plain.id);
    for (const who of [people.pending, people.rejected, people.none]) await expectSilhouette(rowOf(plainItem, who));
    await shot(page, 'f-past-pictures-list-desktop');

    // The month page: monthly winners and each week.
    await page.goto(`/contest/past/${pictured.id}`);
    await expect(page.getByRole('heading', { name: pictured.title, level: 1 })).toBeVisible();
    const monthly = monthlySection(page);
    await expectPicture(rowOf(monthly, people.approved), url.approved);
    await expectPicture(rowOf(monthly, people.privateOk), url.privateOk);
    await expectSilhouette(rowOf(monthly, people.blocker));
    const week1 = weekBlock(page, 1);
    await expectPicture(rowOf(week1, minor), url.minor);
    await expectSilhouette(rowOf(week1, people.broken)); // the file does not load: the silhouette
    await expectSilhouette(rowOf(week1, people.pending));
    const week2 = weekBlock(page, 2);
    await expectSilhouette(rowOf(week2, people.rejected));
    await expectSilhouette(rowOf(week2, people.none));
    // The viewer's own block of a person does not hide that person's picture (the viewer must be able to reach them).
    await expectPicture(rowOf(week2, people.blocked), url.blocked);
    await shot(page, 'f-past-pictures-month-desktop', true);

    // The API: the picture is the public address only. A different viewer, not blocked, gets the blocker's picture.
    const mine = await api('GET', `/contest/cycles/${pictured.id}`, { token: viewer.token });
    const pic = (body: any, who: Verified) => [...body.weeklyWinners, ...body.monthlyStandings].find((r: any) => r.userId === who.userId)?.picture ?? null;
    expect(pic(mine.body, people.approved)).toEqual({ url: url.approved });
    expect(pic(mine.body, people.blocker)).toBeNull();
    expect(pic(mine.body, people.pending)).toBeNull();
    expect(pic(mine.body, people.rejected)).toBeNull();
    expect(pic(mine.body, people.none)).toBeNull();
    const theirs = await api('GET', `/contest/cycles/${pictured.id}`, { token: other.token });
    expect(pic(theirs.body, people.blocker)).toEqual({ url: url.blocker });
    expect(pic(theirs.body, people.privateOk)).toEqual({ url: url.privateOk });
    // Neither answer carries a status or a reason for a picture.
    expect(JSON.stringify(mine.body)).not.toMatch(/avatarStatus|rejectionReason|QA reason/);
  });

  test('a withdrawn-consent minor’s approved picture is not reachable through the winners', async ({ page }) => {
    // The guardian steps back after the picture was approved: the person is left out of the pages completely, so the
    // picture cannot be reached through them; the other winner's picture is there.
    const gone = await withdrawnMinor('pw1');
    const other = await adult('pw2');
    const viewer = await adult('pwv');
    await setPicture(gone, 'approved', 'pic-withdrawn');
    await setPicture(other, 'approved', 'pic-other');
    const [key] = await monthKeys(1);
    const month = await seedMonth({ key, title: label('Month withdrawn picture'), standings: [gone, other] });
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/contest/past/${month.id}`);
    await expect(page.getByRole('heading', { name: month.title, level: 1 })).toBeVisible();
    await expect(page.locator(`img[src="${PIC_HOST}/pic-withdrawn.png"]`)).toHaveCount(0);
    await expect(page.locator(`img[src="${PIC_HOST}/pic-other.png"]`)).toHaveCount(1);
  });
});

// =========================================================================================================
test.describe('Mobile (390 px)', () => {
  test.use({ viewport: MOBILE });

  test('the list and a month fit the window, and the back link and the paging button are at least 44 px', async ({ page }) => {
    const [p1, p2, p3] = [await adult('mb1'), await adult('mb2'), await adult('mb3')];
    const viewer = await adult('mbv');
    const [keyA, keyB] = await monthKeys(2);
    const full = await seedMonth({ key: keyA, title: label('Month mobile with a long title for narrow screens'), weeks: [{ winners: [p1, p2, p3] }, { winners: [p2] }, { notRun: true }], standings: [p1, p2, p3] });
    const empty = await seedMonth({ key: keyB, title: label('Month mobile empty'), standings: [] });
    await signIn(page, viewer);

    await openList(page);
    const item = await monthItem(page, full.id);
    await monthItem(page, empty.id);
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.locator('a.contest-back'), 44);
    const more = page.getByRole('button', { name: 'Show earlier months' });
    if ((await more.count()) > 0) await expectTapTargets(more, 44);
    await expect(item.getByRole('link', { name: `See ${full.label}` })).toBeVisible();
    await shot(page, 'f-past-list-mobile');

    await page.goto(`/contest/past/${full.id}`);
    await expect(page.getByRole('heading', { name: full.title, level: 1 })).toBeVisible();
    await expect(page.getByTestId('past-not-run')).toHaveText('Week 3 did not run.');
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.locator('a.contest-back'), 44);
    await expect(monthlySection(page).getByRole('link', { name: p1.username, exact: true })).toBeVisible();
    await shot(page, 'f-past-month-mobile', true);

    await page.goto(`/contest/past/00000000-0000-4000-8000-000000000000`);
    await expect(page.getByRole('alert')).toHaveText('We couldn’t find that contest.');
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.locator('a.contest-back'), 44);
  });

  // Its own test: the 44 px area of "See the month ›" is drawn by a pseudo-element around an inline link
  // (ContestPage.css .contest-footnote a::after), so this checks what a thumb reaches, not the link's own box.
  test('"See the month ›" can be pressed within 44 px of its text', async ({ page }) => {
    const viewer = await adult('mbt');
    const [key] = await monthKeys(1);
    const month = await seedMonth({ key, title: label('Month mobile tap'), standings: [] });
    await signIn(page, viewer);
    await openList(page);
    const item = await monthItem(page, month.id);
    const link = item.getByRole('link', { name: `See ${month.label}` });
    // The hit test only sees what is on screen, and the month can be far down the list.
    await link.scrollIntoViewIfNeeded();
    await expectHitArea(link);
  });
});
