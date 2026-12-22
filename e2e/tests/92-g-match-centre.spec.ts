import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  expectNoSidewaysScroll,
  failOnce,
  seedMatch,
  shot,
  signIn,
  CORS_HEADERS,
  type Verified,
} from '../support/q5-community';

// Q5 (92-g): the Sports Hub date picker and the Match Centre page itself (/sports-hub/matches/:matchId): the header in
// every match state, the two-level tab bar and its URL, the load states, the not-found page, and the 390 px layout.
// What each tab shows is in 92-h. The kickoff alert's behaviour is spec 43 (only its presence is checked here).
//
// Matches are rows written straight to the database (no data provider is configured in the QA stack, so the API serves
// what is stored). Every team name carries RUN so one run never meets another run's rows.
//
// Decisions the tests are written to:
//  - A load error offers "Try again" (founder decision 2026-12-20, Decision Log #960 for Competitions; the Sports Hub list
//    already does). The Match Centre's page-level load error and the Summary tab's events error show the message with NO
//    button in the code today: those two tests are written to the decision and fail until the code offers it.
//  - A load error reads "Couldn't load this right now. Please try again." (CH-H28, Decision Log #641).

const LOAD_ERROR = "Couldn't load this right now. Please try again.";
const HOUR = 3_600_000;
const DAY = 86_400_000;

const todayUtc = () => new Date().toISOString().slice(0, 10);
const shiftDay = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const hhmm = (d: Date) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);

async function expectMinHeight(locator: Locator, min = 44): Promise<void> {
  await expect(locator.first(), 'nothing found to measure').toBeVisible();
  const count = await locator.count();
  for (let i = 0; i < count; i += 1) {
    const box = await locator.nth(i).boundingBox();
    expect(box, `control ${i} has no box`).not.toBeNull();
    expect(box!.height, `control ${i} height`).toBeGreaterThanOrEqual(min - 0.5);
  }
}

// The Sports routes count a visitor with no sign-in against a per-address limit of 60 requests a minute, and the whole run
// shares one address, so every test signs in (signed-in callers are not counted) except the one that is about the signed-out
// view, which makes a handful of requests.
const SIGNED_OUT = /alert control is for a signed-in person only/;
let viewer: Verified;
test.beforeAll(async () => {
  viewer = await adult('mcviewer');
});
test.beforeEach(async ({ page }, info) => {
  if (!SIGNED_OUT.test(info.title)) await signIn(page, viewer);
});

const header = (page: Page) => page.locator('.mc-header');
const level1 = (page: Page) => page.getByRole('navigation', { name: 'Match sections' });
const level2 = (page: Page) => page.getByRole('navigation', { name: 'Match content' });

test.describe('Sports Hub date picker', () => {
  test('Live is the first view; the date label says Today and the step buttons move one day', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/sports-hub');
    await expect(page.getByRole('heading', { name: 'Livescores' })).toBeVisible();
    const live = page.getByRole('button', { name: 'Live', exact: true });
    const label = page.getByRole('button', { name: 'Today', exact: true });
    await expect(live).toHaveAttribute('aria-pressed', 'true');
    await expect(label).toHaveAttribute('aria-pressed', 'false');
    // Nothing to return to on the first view: the small "Today" shortcut only shows on another day.
    await expect(page.locator('.sh-date__today')).toHaveCount(0);

    const tomorrow = shiftDay(todayUtc(), 1);
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(page).toHaveURL(new RegExp(`[?&]date=${tomorrow}`));
    await expect(live).toHaveAttribute('aria-pressed', 'false');
    // The label is now a date, and the same button stands for "this date is showing".
    const dayLabel = page.locator('.sh-date__label');
    await expect(dayLabel).not.toHaveText('Today');
    await expect(dayLabel).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sh-date__today')).toBeVisible();

    await page.getByRole('button', { name: 'Previous day' }).click();
    await page.getByRole('button', { name: 'Previous day' }).click();
    const yesterday = shiftDay(todayUtc(), -1);
    await expect(page).toHaveURL(new RegExp(`[?&]date=${yesterday}`));
    await shot(page, '92g-sports-hub-yesterday');
  });

  test('the small Today button drops the date from the address; Live returns to the live view', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`/sports-hub?date=${shiftDay(todayUtc(), 3)}`);
    await page.locator('.sh-date__today').click();
    // Today never carries a parameter, but the date view stays on (Today is pressed, Live is not).
    await expect(page).not.toHaveURL(/date=/);
    await expect(page.getByRole('button', { name: 'Today', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Live', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page).not.toHaveURL(/date=/);
  });

  test('the picker reaches 14 days either side of today and no further', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const max = shiftDay(todayUtc(), 14);
    await page.goto(`/sports-hub?date=${max}`);
    await expect(page.getByRole('button', { name: 'Next day' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Previous day' })).toBeEnabled();

    const min = shiftDay(todayUtc(), -14);
    await page.goto(`/sports-hub?date=${min}`);
    await expect(page.getByRole('button', { name: 'Previous day' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Next day' })).toBeEnabled();

    // The date input carries the same bounds.
    const input = page.getByLabel('Choose a date');
    await expect(input).toHaveAttribute('min', min);
    await expect(input).toHaveAttribute('max', max);
  });

  test('an out-of-range, impossible or garbled date is dropped from the address and the Live view shows', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    for (const bad of [shiftDay(todayUtc(), 15), shiftDay(todayUtc(), -15), '2026-02-30', 'garbage', '2026-13-01']) {
      await page.goto(`/sports-hub?date=${bad}`);
      await expect(page).not.toHaveURL(/date=/);
      await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    // ?date=<today> is tidied to no parameter, and it is the date view, not Live.
    await page.goto(`/sports-hub?date=${todayUtc()}`);
    await expect(page).not.toHaveURL(/date=/);
    await expect(page.getByRole('button', { name: 'Today', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('the calendar button is there, the date field takes a valid day and ignores one out of range', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/sports-hub');
    const open = page.getByRole('button', { name: 'Open calendar' });
    await expect(open).toBeVisible();
    await open.click();
    await expect(page.getByRole('heading', { name: 'Livescores' })).toBeVisible();

    const input = page.getByLabel('Choose a date');
    const pick = shiftDay(todayUtc(), 4);
    await input.fill(pick);
    await expect(page).toHaveURL(new RegExp(`[?&]date=${pick}`));

    await input.fill(shiftDay(todayUtc(), 20));
    // Not selectable: the address keeps the last good day.
    await expect(page).toHaveURL(new RegExp(`[?&]date=${pick}`));
    expect(errors).toEqual([]);
  });

  test('a match on a chosen day shows on that day only, and its row opens the Match Centre with a link back', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const day = shiftDay(todayUtc(), 6);
    const home = `Dayhome ${RUN}`;
    const away = `Dayaway ${RUN}`;
    const kickoff = new Date(`${day}T12:00:00Z`);
    const ref = await seedMatch('daypick', home, away, kickoff);

    await page.goto(`/sports-hub?date=${day}`);
    const row = page.getByRole('link', { name: new RegExp(`${home}.*${away}`) });
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('href', `/sports-hub/matches/${ref}`);

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(page.getByRole('link', { name: new RegExp(home) })).toHaveCount(0);

    await page.goto(`/sports-hub?date=${day}`);
    await page.getByRole('link', { name: new RegExp(home) }).click();
    await expect(page).toHaveURL(new RegExp(`/sports-hub/matches/${ref}$`));
    await expect(header(page).locator('.mc-header__name').first()).toHaveText(home);
    await page.getByRole('link', { name: '← Sports Hub' }).click();
    await expect(page).toHaveURL(/\/sports-hub$/);
  });

  test('a day with no matches says so, in the words for a past day and for a day to come', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`/sports-hub?date=${shiftDay(todayUtc(), -13)}`);
    await expect(page.getByText('No matches on this date.')).toBeVisible();
    await page.goto(`/sports-hub?date=${shiftDay(todayUtc(), 13)}`);
    await expect(page.getByText('No matches scheduled for this date.')).toBeVisible();
  });

  test('a failed read shows the load error with Try again, and Try again reads the list again', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const day = shiftDay(todayUtc(), 5);
    const home = `Retryhome ${RUN}`;
    await seedMatch('retrylist', home, `Retryaway ${RUN}`, new Date(`${day}T15:00:00Z`));
    await failOnce(page, /\/sports\/fixtures\?/);
    await page.goto(`/sports-hub?date=${day}`);
    await expect(page.getByRole('alert')).toHaveText(LOAD_ERROR);
    await expect(page.getByRole('alert')).not.toContainText('500');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: new RegExp(home) })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('390 px: nothing sideways, and the date controls are at least 44 px tall', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/sports-hub');
    await expect(page.getByRole('heading', { name: 'Livescores' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectMinHeight(page.locator('.sh-date__step'));
    await expect(page.getByRole('button', { name: 'Next day' })).toBeVisible();
    // The league list is a drop-down on a phone, closed on load.
    const toggle = page.locator('.sh-league-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expectNoSidewaysScroll(page);
    await shot(page, '92g-sports-hub-mobile');
  });
});

test.describe('Match Centre header and tab bar', () => {
  const home = `Hartley Town ${RUN}`;
  const away = `Brook United ${RUN}`;
  let finishedRef = '';

  test.beforeAll(async () => {
    finishedRef = await seedMatch('hdrfin', home, away, new Date(Date.now() - 3 * HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      homeScore: 2,
      awayScore: 1,
      score: '2 - 1',
      round: 'Round 7',
      venue: 'Mill Lane',
    });
  });

  test('a finished match: names, score, FT, competition and round, kickoff, and a link back to the Sports Hub', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`/sports-hub/matches/${finishedRef}`);
    await expect(header(page).locator('.mc-header__name').nth(0)).toHaveText(home);
    await expect(header(page).locator('.mc-header__name').nth(1)).toHaveText(away);
    await expect(header(page).locator('.mc-header__score')).toHaveText(/2\s*–\s*1/);
    await expect(header(page).locator('.mc-header__competition')).toHaveText('QA League · Round 7');
    await expect(header(page).locator('.mc-header__kickoff')).toHaveText(/\d{2}:\d{2}/);
    await expect(header(page).getByText('FT', { exact: true })).toBeVisible();
    // A drill-down page has no site footer.
    await expect(page.getByRole('navigation', { name: 'Footer' })).toHaveCount(0);
    await shot(page, '92g-match-header-finished');

    await page.getByRole('link', { name: '← Sports Hub' }).click();
    await expect(page).toHaveURL(/\/sports-hub$/);
    // Opened directly, so there is no one-step "Back".
    await page.goto(`/sports-hub/matches/${finishedRef}`);
    await expect(page.getByRole('button', { name: 'Back to the previous page' })).toHaveCount(0);
  });

  test('a live match shows the provider status text; a postponed one says Postponed; a cancelled one says Cancelled', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const live = await seedMatch('hdrlive', `Livehome ${RUN}`, `Liveaway ${RUN}`, new Date(Date.now() - 50 * 60_000), {
      status: 'live',
      statusDetail: 'Second half',
      homeScore: 1,
      awayScore: 0,
    });
    const postponed = await seedMatch('hdrpost', `Posthome ${RUN}`, `Postaway ${RUN}`, new Date(Date.now() + 5 * HOUR), {
      status: 'postponed',
      statusDetail: 'Postponed',
    });
    const cancelled = await seedMatch('hdrcanc', `Canchome ${RUN}`, `Cancaway ${RUN}`, new Date(Date.now() + 6 * HOUR), {
      status: 'cancelled',
      statusDetail: 'Cancelled',
    });

    await page.goto(`/sports-hub/matches/${live}`);
    await expect(header(page).locator('.sh-status--live')).toHaveText('Second half');
    await expect(header(page).locator('.mc-header__score')).toHaveText(/1\s*–\s*0/);

    await page.goto(`/sports-hub/matches/${postponed}`);
    await expect(header(page).locator('.sh-status--off')).toHaveText('Postponed');
    // No score yet: a dash for each side.
    await expect(header(page).locator('.mc-header__score')).toHaveText(/-\s*–\s*-/);

    await page.goto(`/sports-hub/matches/${cancelled}`);
    await expect(header(page).locator('.sh-status--off')).toHaveText('Cancelled');
  });

  test('a scheduled match shows its kickoff time; the alert control is for a signed-in person only', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    // Later today (UTC) or, near the end of the day, still in the future.
    const kickoff = new Date(Date.now() + 3 * HOUR);
    const ref = await seedMatch('hdrsched', `Schedhome ${RUN}`, `Schedaway ${RUN}`, kickoff);

    await page.goto(`/sports-hub/matches/${ref}`);
    await expect(header(page).locator('.sh-status--scheduled')).toHaveText(hhmm(kickoff));
    await expect(page.getByRole('button', { name: /alert me at kickoff|match started|alert on/i })).toHaveCount(0);

    const who = await adult('mc-hdr');
    await signIn(page, who);
    await page.goto(`/sports-hub/matches/${ref}`);
    await expect(header(page).getByRole('button', { name: 'Alert me at kickoff' })).toBeVisible();
  });

  test('both tab rows: Match is open on Summary; each click is written to the address, and a reload lands on the same tab', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`/sports-hub/matches/${finishedRef}`);
    const matchTab = level1(page).getByRole('button', { name: 'Match', exact: true });
    await expect(matchTab).toHaveAttribute('aria-selected', 'true');
    await expect(level2(page).getByRole('button', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true');
    for (const name of ['Statistics', 'Lineups', 'Momentum', 'Commentary']) {
      await expect(level2(page).getByRole('button', { name })).toHaveAttribute('aria-selected', 'false');
    }

    await level2(page).getByRole('button', { name: 'Lineups' }).click();
    await expect(page).toHaveURL(/[?&]sub=lineups/);
    await expect(level2(page).getByRole('button', { name: 'Lineups' })).toHaveAttribute('aria-selected', 'true');
    await page.reload();
    await expect(level2(page).getByRole('button', { name: 'Lineups' })).toHaveAttribute('aria-selected', 'true');

    // The other three top tabs have no second row.
    for (const [name, key] of [['H2H', 'h2h'], ['Standings', 'standings'], ['Video', 'video']] as const) {
      await level1(page).getByRole('button', { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`[?&]tab=${key}`));
      await expect(level1(page).getByRole('button', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(level2(page)).toHaveCount(0);
    }
    await level1(page).getByRole('button', { name: 'Match', exact: true }).click();
    await expect(level2(page)).toBeVisible();
  });

  test('an unknown tab or sub-tab in the address falls back to Match / Summary', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`/sports-hub/matches/${finishedRef}?tab=nonsense&sub=nonsense`);
    await expect(level1(page).getByRole('button', { name: 'Match', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(level2(page).getByRole('button', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Match summary' })).toBeVisible();

    await page.goto(`/sports-hub/matches/${finishedRef}?tab=video`);
    await expect(level1(page).getByRole('button', { name: 'Video', exact: true })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('Match Centre load states', () => {
  test('an unknown match id shows "Match not found." and the link back, and no tabs', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`/sports-hub/matches/qa-no-such-match-${RUN}`);
    await expect(page.getByRole('alert')).toHaveText('Match not found.');
    await expect(page.getByRole('link', { name: '← Sports Hub' })).toBeVisible();
    await expect(level1(page)).toHaveCount(0);
    await shot(page, '92g-match-not-found');
    await page.getByRole('link', { name: '← Sports Hub' }).click();
    await expect(page).toHaveURL(/\/sports-hub$/);
  });

  test('while the match is being read the page says "Loading match…" and nothing else', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('loading', `Loadhome ${RUN}`, `Loadaway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      homeScore: 0,
      awayScore: 0,
    });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(new RegExp(`/sports/matches/${ref}$`), async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto(`/sports-hub/matches/${ref}`);
    await expect(page.locator('.mc-page .sn-loading')).toContainText('Loading match…');
    await expect(level1(page)).toHaveCount(0);
    release();
    await expect(level1(page)).toBeVisible();
  });

  test('a failed read shows the load error in plain words, with no status code', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('loaderr', `Errhome ${RUN}`, `Erraway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
    });
    await page.route(new RegExp(`/sports/matches/${ref}$`), (route) =>
      route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) }),
    );
    await page.goto(`/sports-hub/matches/${ref}`);
    await expect(page.getByRole('alert')).toHaveText(LOAD_ERROR);
    await expect(page.getByText('boom')).toHaveCount(0);
    await expect(page.getByRole('link', { name: '← Sports Hub' })).toBeVisible();
  });

  test('DECISION: a failed read of the match offers Try again, and it reads the match again', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('loaderr2', `Errtwohome ${RUN}`, `Errtwoaway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
    });
    await failOnce(page, new RegExp(`/sports/matches/${ref}$`));
    await page.goto(`/sports-hub/matches/${ref}`);
    await expect(page.getByRole('alert')).toHaveText(LOAD_ERROR);
    // Founder decision 2026-12-20: a load error offers "Try again". MatchCentrePage.tsx renders only the message here.
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(level1(page)).toBeVisible();
  });
});

test.describe('Match Centre at 390 px', () => {
  test('header, both tab rows and every tab fit the width, and the tab controls are 44 px tall', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const ref = await seedMatch('mobile', `Hartley Town ${RUN}`, `Brook United ${RUN}`, new Date(Date.now() - 3 * HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      homeScore: 3,
      awayScore: 3,
      round: 'Round 12',
      venue: 'Mill Lane',
      eventsUpdatedAt: new Date(),
      events: [],
    });
    await page.goto(`/sports-hub/matches/${ref}`);
    await expect(level1(page)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectMinHeight(page.locator('.mc-tab'));
    await expectMinHeight(page.locator('.mc-subtab'));
    await expectMinHeight(page.locator('.mc-back'));
    await shot(page, '92g-match-mobile-summary');

    for (const name of ['Statistics', 'Lineups', 'Momentum', 'Commentary']) {
      await level2(page).getByRole('button', { name }).click();
      await expect(level2(page).getByRole('button', { name })).toHaveAttribute('aria-selected', 'true');
      await expectNoSidewaysScroll(page);
    }
    for (const name of ['H2H', 'Standings', 'Video']) {
      await level1(page).getByRole('button', { name, exact: true }).click();
      await expect(level1(page).getByRole('button', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expectNoSidewaysScroll(page);
    }
    // The header's score and both names sit inside the window.
    await level1(page).getByRole('button', { name: 'Match', exact: true }).click();
    const box = await header(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    await expect(header(page).locator('.mc-header__score')).toHaveText(/3\s*–\s*3/);
  });
});
