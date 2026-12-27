// QA Q5 (92-d): the player side of Competitions, Prediction type: the list, the detail page, /enter, /predict and
// /entries/:entryId, from Open to published Results, every state the code can show, each role, desktop and 390 px.
// Specs 70 to 73 cover the admin screens, one autosave and lock, one vote cycle and one published board; this file
// covers what they do not (the Commentary and Custom types are in 92-e).
//
// REAL: the API, Postgres and the page; the admin steps (create, attach, open, publish) go through the real admin API
// with a minted editor token (createQaAdmin). Rows are SEEDED in Postgres only for states that need a clock (a match
// whose kickoff has passed, a competition that closed). The one full journey waits for the real scheduler tick
// (every minute) to close and score. STUBBED IN THE BROWSER: load errors and an empty list (a healthy server never
// answers them), and a one-row page size (to walk "Show more" with two rows).
import { expect, test, type Page } from '@playwright/test';
import { api, createQaAdmin, db, me, type QaAdmin } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  expectNoSidewaysScroll,
  expectTapTargets,
  failOnce,
  seedMatch,
  shot,
  signIn,
  type Verified,
  CORS_HEADERS,
} from '../support/q5-community';

const HOUR = 3_600_000;
const from = (ms: number) => new Date(Date.now() + ms);
const API = /^http:\/\/localhost:3100/;

let editor: QaAdmin;

test.beforeAll(async () => {
  editor = await createQaAdmin('editor', 'Quinn Editor');
});

// ---------------------------------------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------------------------------------
let seq = 0;
const label = (what: string) => `${what} ${RUN} ${(seq += 1)}`;
const freshToken = async (who: Verified) => (await me(who)).token;

/**
 * An under-18 whose guardian has NOT confirmed (restricted-pending). A pending account cannot choose a username
 * (the guard refuses it), so the account is made confirmed with its username and the guardian row is put back to
 * "pending", which is the state a minor is in until the emailed link is opened.
 */
async function pendingMinor(label: string, age = 15): Promise<Verified> {
  const minor = await confirmedMinor(label, age);
  await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'pending', consentTimestamp: null } });
  return minor;
}

interface CompetitionSeed {
  name: string;
  status?: string;
  type?: string;
  mechanism?: string;
  opensAt?: Date;
  closesAt?: Date;
  votingClosesAt?: Date | null;
  max?: number;
  brief?: string;
  customScoringText?: string | null;
  leaderboardVisible?: boolean;
  matches?: string[];
  publishedAt?: Date | null;
}
async function seedCompetition(o: CompetitionSeed): Promise<string> {
  const status = o.status ?? 'open';
  const row = await db().competition.create({
    data: {
      name: o.name,
      type: o.type ?? 'prediction',
      mechanism: o.mechanism ?? 'accuracy',
      customScoringText: o.customScoringText ?? null,
      entryBrief: o.brief ?? 'Call the scores.',
      status,
      opensAt: o.opensAt ?? from(-HOUR),
      closesAt: o.closesAt ?? from(48 * HOUR),
      votingClosesAt: o.votingClosesAt ?? null,
      maxEntriesPerUser: o.max ?? 1,
      leaderboardVisible: o.leaderboardVisible ?? true,
      openedAt: status === 'draft' ? null : from(-HOUR),
      closedAt: ['closed', 'scored', 'judged', 'published'].includes(status) ? from(-HOUR) : null,
      resultsReadyAt: ['scored', 'judged', 'published'].includes(status) ? from(-HOUR) : null,
      publishedAt: status === 'published' ? (o.publishedAt ?? from(-HOUR / 2)) : null,
      createdByAdminId: editor.id,
      fixtures: o.matches?.length ? { create: o.matches.map((m) => ({ matchExternalRef: m })) } : undefined,
    },
  });
  return row.id;
}

/** An entry row for `who` (a Prediction entry has no post). */
async function seedEntry(competitionId: string, who: Verified, sequence = 1, extra: Record<string, unknown> = {}) {
  return db().competitionEntry.create({
    data: { competitionId, userId: who.userId, sequence, submittedAt: from(-2 * HOUR + sequence * 1000), ...extra },
  });
}
async function seedPick(entryId: string, competitionId: string, matchRef: string, home: number, away: number) {
  const fixture = await db().competitionFixture.findUniqueOrThrow({
    where: { competitionId_matchExternalRef: { competitionId, matchExternalRef: matchRef } },
  });
  return db().competitionPrediction.create({
    data: { entryId, fixtureId: fixture.id, predictedHomeGoals: home, predictedAwayGoals: away },
  });
}

const teams = (k: string) => ({ home: `${k} Home ${RUN}`, away: `${k} Away ${RUN}` });
async function futureMatch(k: string, hours = 24, overrides: Record<string, unknown> = {}) {
  const t = teams(k);
  const ref = await seedMatch(`${k}-${(seq += 1)}`, t.home, t.away, from(hours * HOUR), overrides);
  return { ref, ...t };
}
const row = (page: Page, t: { home: string; away: string }) => page.getByRole('listitem', { name: `${t.home} v ${t.away}` });
const goals = (page: Page, t: { home: string; away: string }, side: 'home' | 'away') =>
  row(page, t).getByRole('spinbutton', { name: `${side === 'home' ? t.home : t.away} goals` });

const entryRows = (competitionId: string) => db().competitionEntry.findMany({ where: { competitionId }, orderBy: { sequence: 'asc' } });
const pickRows = (competitionId: string) =>
  db().competitionPrediction.findMany({ where: { entry: { competitionId } }, orderBy: { createdAt: 'asc' } });

/** The card of one competition inside one list section, walking "Show more" until it appears. */
async function cardIn(page: Page, section: 'open' | 'voting' | 'closed' | 'past', name: string) {
  const scope = page.locator(`section[aria-labelledby="competition-${section}"]`);
  const card = scope.locator('a.competition-card', { hasText: name });
  for (let i = 0; i < 20 && (await card.count()) === 0; i += 1) {
    const more = scope.getByRole('button', { name: 'Show more' });
    if ((await more.count()) === 0) break;
    await more.click({ timeout: 5000 }).catch(() => undefined);
    await expect(more).toBeEnabled().catch(() => undefined);
  }
  return card;
}

// =========================================================================================================
test.describe('Competitions list /competitions', () => {
  test('signed out: every competition route asks for a log in and calls the API for nothing', async ({ page }) => {
    const id = await seedCompetition({ name: label('Signed out'), matches: [(await futureMatch('so')).ref] });
    const calls: string[] = [];
    page.on('request', (r) => {
      if (API.test(r.url()) && /\/competitions/.test(r.url())) calls.push(r.url());
    });
    for (const path of ['/competitions', `/competitions/${id}`, `/competitions/${id}/enter`, `/competitions/${id}/predict`, `/competitions/${id}/vote`, `/competitions/${id}/entries/abc`]) {
      await page.goto(path);
      await expect(page.getByText('Log in to see competitions.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    }
    expect(calls, 'a signed-out visit must not read competitions').toEqual([]);
    await page.getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('sections, cards and what each shows; a draft and a cancelled competition are never listed', async ({ page }) => {
    const who = await adult('lst');
    const rival = await adult('lstr');
    const m = await futureMatch('lst', 30);
    const name = {
      open: label('Open list'),
      upcoming: label('Upcoming list'),
      closed: label('Closed list'),
      scored: label('Scored list'),
      past: label('Past list'),
      private: label('Private list'),
      draft: label('Draft list'),
      cancelled: label('Cancelled list'),
    };
    const openId = await seedCompetition({ name: name.open, max: 2, brief: 'Call every score this weekend.', matches: [m.ref] });
    await seedEntry(openId, who);
    await seedEntry(openId, rival);
    await seedCompetition({ name: name.upcoming, opensAt: from(2 * HOUR), closesAt: from(50 * HOUR), matches: [(await futureMatch('up', 60)).ref] });
    await seedCompetition({ name: name.closed, status: 'closed', closesAt: from(-HOUR), matches: [(await futureMatch('cl', 5)).ref] });
    await seedCompetition({ name: name.scored, status: 'scored', closesAt: from(-HOUR), matches: [(await futureMatch('sc', 5)).ref] });
    const pastId = await seedCompetition({ name: name.past, status: 'published', closesAt: from(-3 * HOUR), matches: [(await futureMatch('pa', 5)).ref] });
    const third = await adult('lstt');
    for (const [i, p] of [who, rival, third].entries()) await seedEntry(pastId, p, 1, { rank: i + 1, score: 9 - i });
    const privateId = await seedCompetition({ name: name.private, status: 'published', leaderboardVisible: false, matches: [(await futureMatch('pr', 5)).ref] });
    await seedEntry(privateId, who, 1, { rank: 1, score: 5 });
    await seedCompetition({ name: name.draft, status: 'draft' });
    await seedCompetition({ name: name.cancelled, status: 'cancelled' });

    await signIn(page, who);
    await page.goto('/competitions');
    await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible();

    // Open now: type chip, the brief, "Closes", the count of live entries and the caller's own count.
    const open = await cardIn(page, 'open', name.open);
    await expect(open).toContainText('Prediction');
    await expect(open).toContainText('Call every score this weekend.');
    await expect(open).toContainText('Closes');
    await expect(open).toContainText('2 entries');
    await expect(open).toContainText('1 of 2 entries');
    // An open competition that has not opened yet says when it opens.
    await expect(await cardIn(page, 'open', name.upcoming)).toContainText('Opens');
    await expect(await cardIn(page, 'open', name.upcoming)).toContainText('Not entered');

    // Waiting for results: Closed and Scored both, with the note.
    for (const n of [name.closed, name.scored]) {
      const card = await cardIn(page, 'closed', n);
      await expect(card).toContainText('Entries are closed. Results will be published soon.');
      await expect(card).toContainText('Closed');
    }
    // Past: the podium names the usernames (never a real name), 1st to 3rd.
    const past = await cardIn(page, 'past', name.past);
    const podium = past.getByRole('list', { name: 'Top three' });
    await expect(podium.getByRole('listitem')).toHaveCount(3);
    await expect(podium).toContainText(`1st: ${who.username}`);
    await expect(podium).toContainText(`2nd: ${rival.username}`);
    await expect(podium).toContainText(`3rd: ${third.username}`);
    await expect(past).not.toContainText('Quinn Player');
    // A private leaderboard has no podium on the card.
    const priv = await cardIn(page, 'past', name.private);
    await expect(priv.getByRole('list', { name: 'Top three' })).toHaveCount(0);

    // Nobody is shown a draft or a cancelled competition, in any section, on any page.
    for (const section of ['open', 'voting', 'closed', 'past']) {
      let cursor: string | null = null;
      do {
        const res: { status: number; body: any } = await api('GET', `/competitions?section=${section}&limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { token: await freshToken(who) });
        expect(res.status).toBe(200);
        const names = (res.body[section].items as Array<{ name: string }>).map((i) => i.name);
        expect(names).not.toContain(name.draft);
        expect(names).not.toContain(name.cancelled);
        cursor = res.body[section].nextCursor;
      } while (cursor);
    }
    await shot(page, 'd-list-desktop');

    // A card opens its competition.
    await open.click();
    await expect(page).toHaveURL(new RegExp(`/competitions/${openId}$`));
  });

  test('empty list, load error with "Try again", and "Show more" (success and failure)', async ({ page }) => {
    const who = await adult('lstst');
    await signIn(page, who);

    // Empty: no section has an item (the shared database always holds other competitions, so this one is answered here).
    const listUrl = /localhost:3100\/competitions(\?.*)?$/;
    const emptyAnswer = (route: import('@playwright/test').Route) =>
      route.fulfill({
        status: 200,
        headers: CORS_HEADERS, contentType: 'application/json',
        body: JSON.stringify(Object.fromEntries(['open', 'voting', 'closed', 'past'].map((k) => [k, { items: [], nextCursor: null }]))),
      });
    await page.route(listUrl, emptyAnswer);
    await page.goto('/competitions');
    await expect(page.getByText('No competitions right now. Check back soon.')).toBeVisible();
    await page.unroute(listUrl, emptyAnswer);

    // Load error, then "Try again" reads it again.
    await failOnce(page, /localhost:3100\/competitions(\?.*)?$/);
    await page.goto('/competitions');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Couldn’t load competitions. Please try again.');
    await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0);
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('"Show more" loads the next page of a section, and says so when it fails', async ({ page }) => {
    const who = await adult('shm');
    // Three open competitions so that a page size of one has a second and a third page.
    for (const [k, extra] of [['a', 1000], ['b', 2000], ['c', 3000]] as const) {
      await seedCompetition({ name: label(`More ${k}`), closesAt: from(HOUR + extra), matches: [(await futureMatch(`m${k}`, 5)).ref] });
    }
    await signIn(page, who);
    // The page asks for one row at a time (the API accepts `limit`; the app itself sends none).
    const withLimit = (route: import('@playwright/test').Route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '1');
      return route.continue({ url: url.toString() });
    };
    const anyList = /localhost:3100\/competitions(\?.*)?$/;
    await page.route(anyList, withLimit);
    await page.goto('/competitions');
    const open = page.locator('section[aria-labelledby="competition-open"]');
    await expect(open.locator('a.competition-card')).toHaveCount(1);
    await open.getByRole('button', { name: 'Show more' }).click();
    await expect(open.locator('a.competition-card')).toHaveCount(2);

    // A failed "Show more" keeps the rows and names the failure.
    await page.unroute(anyList, withLimit);
    const refuse = (route: import('@playwright/test').Route) => route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    await page.route(/localhost:3100\/competitions\?.*cursor=/, refuse);
    await open.getByRole('button', { name: 'Show more' }).click();
    await expect(open.getByRole('alert')).toHaveText('Couldn’t load more. Please try again.');
    await expect(open.locator('a.competition-card')).toHaveCount(2);
  });
});

// =========================================================================================================
test.describe('Competition detail /competitions/:id (Prediction)', () => {
  test('open: pill, the match list, "How it works", own entries; the primary action follows the player', async ({ page }) => {
    const who = await adult('det');
    const a = await futureMatch('deta', 20);
    const b = await futureMatch('detb', 26);
    const id = await seedCompetition({ name: label('Detail open'), brief: 'Pick every score.', max: 2, matches: [a.ref, b.ref] });
    await signIn(page, who);
    await page.goto(`/competitions/${id}`);

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Detail open');
    await expect(page.getByText('Open', { exact: true })).toBeVisible();
    await expect(page.getByText('Prediction', { exact: true })).toBeVisible();
    await expect(page.getByText('Pick every score.')).toBeVisible();
    await expect(page.getByText('Closes')).toBeVisible();
    await expect(page.getByText('0 entries')).toBeVisible();
    await expect(page.getByText('Pick the final score of each match. You get 3 points for the exact score and 1 for the right result. Picks lock at kickoff.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Matches' })).toBeVisible();
    await expect(page.getByText(`${a.home} v ${a.away}`)).toBeVisible();
    await expect(page.getByText('You haven’t entered yet.')).toBeVisible();
    // Not entered yet: the action is "Enter".
    const enter = page.getByRole('link', { name: 'Enter', exact: true });
    await expect(enter).toHaveAttribute('href', `/competitions/${id}/enter`);

    // With one entry and open matches the action is "Make your picks"; the pick shows against its match.
    const entry = await seedEntry(id, who);
    await seedPick(entry.id, id, a.ref, 2, 1);
    await page.reload();
    await expect(page.getByRole('link', { name: 'Make your picks' })).toHaveAttribute('href', `/competitions/${id}/predict`);
    await expect(page.getByText('Your pick: 2–1')).toBeVisible();
    await expect(page.getByText('No pick')).toBeVisible();
    await expect(page.getByText('Entry 1')).toBeVisible();
    await expect(page.getByText('1 of 2 matches picked')).toBeVisible();
    await expect(page.getByText('1 entry', { exact: false }).first()).toBeVisible();

    // Two entries: the picks are listed per entry.
    const second = await seedEntry(id, who, 2);
    await seedPick(second.id, id, a.ref, 0, 0);
    await page.reload();
    await expect(page.getByText('Entry 1: 2–1')).toBeVisible();
    await expect(page.getByText('Entry 2: 0–0')).toBeVisible();
    await expect(page.getByText('Entry 2: No pick')).toBeVisible();
    await shot(page, 'd-detail-open');
  });

  test('every way the action is unavailable gives its own sentence', async ({ page }) => {
    const who = await adult('why');
    const notYet = await seedCompetition({ name: label('Not yet'), opensAt: from(3 * HOUR), closesAt: from(40 * HOUR), matches: [(await futureMatch('ny', 30)).ref] });
    const closedId = await seedCompetition({ name: label('Entries closed'), status: 'closed', closesAt: from(-HOUR), matches: [(await futureMatch('ec', 30)).ref] });
    const limitMatch = await futureMatch('lim', 3, { status: 'live', statusDetail: "12'" });
    const limitId = await seedCompetition({ name: label('All used'), matches: [limitMatch.ref] });
    await seedEntry(limitId, who);
    const scoredId = await seedCompetition({ name: label('Scored'), status: 'scored', closesAt: from(-HOUR), matches: [(await futureMatch('sd', 4)).ref] });
    await signIn(page, who);

    const expectDisabled = async (id: string, sentence: string) => {
      await page.goto(`/competitions/${id}`);
      const button = page.getByRole('button', { name: 'Enter', exact: true });
      await expect(button).toBeDisabled();
      await expect(page.getByText(sentence)).toBeVisible();
      await expect(page.getByRole('link', { name: 'Enter', exact: true })).toHaveCount(0);
    };
    await expectDisabled(notYet, 'This competition hasn’t opened yet.');
    await expect(page.getByText('Opens')).toBeVisible();
    await expectDisabled(closedId, 'Entries are closed.');
    await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
    // The only match is live, so no pick can change: all entries used.
    await expectDisabled(limitId, 'You’ve used all your entries.');
    // Scored: waiting for the results, no action at all.
    await page.goto(`/competitions/${scoredId}`);
    await expect(page.getByRole('button', { name: 'Enter', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^(Enter|Make your picks|Vote)$/ })).toHaveCount(0);
  });

  test('not found, load error with "Try again", and the way back', async ({ page }) => {
    const who = await adult('nf');
    const draft = await seedCompetition({ name: label('Draft hidden'), status: 'draft' });
    const cancelled = await seedCompetition({ name: label('Cancelled hidden'), status: 'cancelled' });
    const live = await seedCompetition({ name: label('Retry detail'), matches: [(await futureMatch('rd', 30)).ref] });
    await signIn(page, who);
    for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-competition', draft, cancelled]) {
      await page.goto(`/competitions/${id}`);
      await expect(page.getByText('This competition isn’t available.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'All competitions' })).toHaveAttribute('href', '/competitions');
      expect((await api('GET', `/competitions/${id}`, { token: await freshToken(who) })).status).toBe(404);
    }
    // The same answer from the three play screens, each with the way back to the competition.
    for (const screen of ['enter', 'predict', 'vote']) {
      await page.goto(`/competitions/${draft}/${screen}`);
      await expect(page.getByText('This competition isn’t available.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Back to the competition' }).first()).toBeVisible();
    }

    await failOnce(page, new RegExp(`localhost:3100/competitions/${live}$`));
    await page.goto(`/competitions/${live}`);
    await expect(page.getByRole('alert')).toContainText('Couldn’t load this competition. Please try again.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Retry detail');
  });

  test('the rules dialog: focus moves in, Tab stays inside, Escape and Close change nothing and focus goes back', async ({ page }) => {
    const who = await adult('rul');
    const id = await seedCompetition({ name: label('Rules'), matches: [(await futureMatch('rl', 30)).ref] });
    await signIn(page, who);
    await page.goto(`/competitions/${id}`);
    const before = await db().competition.findUniqueOrThrow({ where: { id } });
    const opener = page.getByRole('button', { name: /Competition rules/ });
    const dialog = page.getByRole('dialog', { name: 'Competition rules' });

    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    for (const heading of ['Entering', 'Prediction', 'Commentary', 'Results and points']) {
      await expect(dialog.getByRole('heading', { name: heading })).toBeVisible();
    }
    await expect(dialog.getByText('When results are published, 1st place gets 500 points, 2nd gets 300 and 3rd gets 150.')).toBeVisible();
    // Tab alternates between the two stops and never leaves the dialog.
    await page.keyboard.press('Tab');
    await expect(dialog.locator('.competition-rules-modal__body')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.locator('.competition-rules-modal__body')).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    // Close button, then a click on the dimmed background; a click inside the card does nothing.
    await opener.click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await dialog.getByRole('heading', { name: 'Entering' }).click();
    await expect(dialog).toBeVisible();
    await page.getByTestId('competition-rules-overlay').click({ position: { x: 4, y: 4 } });
    await expect(dialog).toHaveCount(0);

    await expect(page).toHaveURL(new RegExp(`/competitions/${id}$`));
    expect(await db().competition.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await entryRows(id)).toHaveLength(0);
  });
});

// =========================================================================================================
test.describe('Predict /competitions/:id/predict and /entries/:entryId', () => {
  test('start, steppers by keyboard and buttons, one score alone is not saved, both are, a reload keeps them', async ({ page }) => {
    const who = await adult('stp');
    const t = await futureMatch('stp', 24);
    const id = await seedCompetition({ name: label('Stepper'), matches: [t.ref] });
    await signIn(page, who);
    await page.goto(`/competitions/${id}/predict`);

    await expect(page.getByText('You haven’t entered yet.')).toBeVisible();
    await expect(page.getByText('You get 3 points for the exact score, 1 for the right result and 0 for a match you don’t pick.')).toBeVisible();
    await page.getByRole('button', { name: 'Start your picks' }).click();
    await expect(page.getByText('0 of 1 pick made')).toBeVisible();
    expect(await entryRows(id)).toHaveLength(1);

    const home = goals(page, t, 'home');
    const away = goals(page, t, 'away');
    await expect(home).toHaveValue('');
    await expect(row(page, t).getByText('No pick')).toBeVisible();
    // The first press of + makes 0; − is then switched off.
    await row(page, t).getByRole('button', { name: `Increase ${t.home} goals` }).click();
    await expect(home).toHaveValue('0');
    await expect(row(page, t).getByRole('button', { name: `Decrease ${t.home} goals` })).toBeDisabled();
    // Only one score: nothing is saved and the row says so.
    await expect(row(page, t).getByText('Add both scores to save.')).toBeVisible();
    await page.waitForTimeout(1000);
    expect(await pickRows(id)).toHaveLength(0);
    // Keyboard: arrows, Page Up/Down, End and Home; typing keeps the last two digits.
    await home.press('ArrowUp');
    await expect(home).toHaveValue('1');
    await home.press('PageUp');
    await expect(home).toHaveValue('11');
    await home.press('PageDown');
    await expect(home).toHaveValue('1');
    await home.press('End');
    await expect(home).toHaveValue('99');
    await expect(row(page, t).getByRole('button', { name: `Increase ${t.home} goals` })).toBeDisabled();
    await home.press('Home');
    await expect(home).toHaveValue('0');
    await home.fill('a1b2c3');
    await expect(home).toHaveValue('23');
    await home.fill('2');
    await expect(home).toHaveValue('2');
    // The second score completes the pick: it saves by itself.
    await away.fill('1');
    await expect(row(page, t).getByText('Saved')).toBeVisible();
    await expect(page.getByText('1 of 1 pick made')).toBeVisible();
    await expect(page.getByTestId('pick-announcement')).toHaveText(`Saved: ${t.home} 2, ${t.away} 1`);
    expect(await pickRows(id)).toMatchObject([{ predictedHomeGoals: 2, predictedAwayGoals: 1 }]);

    // Removing a score does not delete the saved pick on the server.
    await away.fill('');
    await expect(row(page, t).getByText('Add both scores to save.')).toBeVisible();
    expect(await pickRows(id)).toMatchObject([{ predictedHomeGoals: 2, predictedAwayGoals: 1 }]);

    await page.reload();
    await expect(goals(page, t, 'home')).toHaveValue('2');
    await expect(goals(page, t, 'away')).toHaveValue('1');
    await expect(page.getByText('1 of 1 pick made')).toBeVisible();
  });

  test('a rejected save says "Not saved." with "Try again", and the retry saves', async ({ page }) => {
    const who = await adult('svf');
    const t = await futureMatch('svf', 24);
    const id = await seedCompetition({ name: label('Save fails'), matches: [t.ref] });
    await seedEntry(id, who);
    await signIn(page, who);
    await page.goto(`/competitions/${id}/predict`);
    let failed = false;
    await page.route(/localhost:3100\/competitions\/.*\/predictions\//, (route) => {
      if (!failed && route.request().method() === 'PUT') {
        failed = true;
        return route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
      }
      return route.continue();
    });
    await goals(page, t, 'home').fill('1');
    await goals(page, t, 'away').fill('0');
    await expect(row(page, t).getByRole('alert')).toContainText('Not saved.');
    expect(await pickRows(id)).toHaveLength(0);
    await row(page, t).getByRole('button', { name: 'Try again' }).click();
    await expect(row(page, t).getByText('Saved')).toBeVisible();
    expect(await pickRows(id)).toMatchObject([{ predictedHomeGoals: 1, predictedAwayGoals: 0 }]);
  });

  test('several entries: add another, switch between them, each has its own picks, and the last is the last', async ({ page }) => {
    const who = await adult('mul');
    const t = await futureMatch('mul', 24);
    const id = await seedCompetition({ name: label('Three entries'), max: 3, matches: [t.ref] });
    await signIn(page, who);
    await page.goto(`/competitions/${id}/predict`);
    await page.getByRole('button', { name: 'Start your picks' }).click();
    await goals(page, t, 'home').fill('1');
    await goals(page, t, 'away').fill('0');
    await expect(row(page, t).getByText('Saved')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Your entries' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Add another entry' }).click();
    await expect(page).toHaveURL(new RegExp(`/competitions/${id}/entries/[0-9a-f-]{36}$`));
    await expect(page.getByText('Entry 2 of 2')).toBeVisible();
    await expect(page.getByText('0 of 1 pick made')).toBeVisible();
    await goals(page, t, 'home').fill('3');
    await goals(page, t, 'away').fill('3');
    await expect(row(page, t).getByText('Saved')).toBeVisible();

    await page.getByRole('link', { name: 'Previous entry' }).click();
    await expect(page.getByText('Entry 1 of 2')).toBeVisible();
    await expect(goals(page, t, 'home')).toHaveValue('1');
    await expect(goals(page, t, 'away')).toHaveValue('0');
    await page.getByRole('link', { name: 'Next entry' }).click();
    await expect(goals(page, t, 'home')).toHaveValue('3');

    await page.getByRole('button', { name: 'Add another entry' }).click();
    await expect(page.getByText('Entry 3 of 3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add another entry' })).toHaveCount(0);
    await expect(page.getByText('You’ve used all your entries.')).toBeVisible();

    const entries = await entryRows(id);
    expect(entries.map((e: any) => e.sequence)).toEqual([1, 2, 3]);
    expect((await pickRows(id)).map((p: any) => `${p.predictedHomeGoals}-${p.predictedAwayGoals}`)).toEqual(['1-0', '3-3']);
    // A fourth entry is refused by the API and nothing is made.
    const refused = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who) });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('competition_entry_limit_reached');
    expect(await entryRows(id)).toHaveLength(3);

    // An entry that is not yours, or does not exist, is "not available" and shows nothing of it.
    const other = await adult('mulo');
    const theirs = await seedEntry(id, other, 1);
    for (const entryId of [theirs.id, '00000000-0000-4000-8000-000000000000']) {
      await page.goto(`/competitions/${id}/entries/${entryId}`);
      await expect(page.getByText('That entry isn’t available.')).toBeVisible();
      await expect(page.getByRole('spinbutton')).toHaveCount(0);
    }
    const writeOther = await api('PUT', `/competitions/${id}/entries/${theirs.id}/predictions/${t.ref}`, { token: await freshToken(who), body: { homeGoals: 4, awayGoals: 4 } });
    expect(writeOther.status).toBe(404);
    expect(await pickRows(id)).toHaveLength(2);
  });

  test('locked at kickoff, locked while live, void: no stepper, and the server refuses a pick that is locked', async ({ page }) => {
    const who = await adult('lck');
    const open = await futureMatch('lko', 24);
    const past = await futureMatch('lkp', -1); // still "scheduled" but its kickoff has passed
    const live = await futureMatch('lkl', 1, { status: 'live', statusDetail: "30'" });
    const voided = await futureMatch('lkv', 24);
    const noPickPast = await futureMatch('lkn', -2);
    const id = await seedCompetition({ name: label('Locks'), matches: [open.ref, past.ref, live.ref, voided.ref, noPickPast.ref] });
    await db().competitionFixture.update({
      where: { competitionId_matchExternalRef: { competitionId: id, matchExternalRef: voided.ref } },
      data: { voidedAt: new Date() },
    });
    const entry = await seedEntry(id, who);
    await seedPick(entry.id, id, past.ref, 2, 1);
    await signIn(page, who);
    await page.goto(`/competitions/${id}/predict`);

    await expect(goals(page, open, 'home')).toBeVisible();
    // Past kickoff: the server's saved pick, read only.
    await expect(row(page, past).getByText('Locked at kickoff')).toBeVisible();
    await expect(row(page, past).getByRole('spinbutton')).toHaveCount(0);
    await expect(row(page, past).locator('.competition-match__score')).toHaveText(['2', '1']);
    // Provider says live: "Locked", no pick.
    await expect(row(page, live).getByText('Locked', { exact: true })).toBeVisible();
    await expect(row(page, live).getByText('No pick')).toBeVisible();
    await expect(row(page, live).getByRole('spinbutton')).toHaveCount(0);
    // Past kickoff with no pick.
    await expect(row(page, noPickPast).getByText('Locked at kickoff')).toBeVisible();
    await expect(row(page, noPickPast).getByText('No pick')).toBeVisible();
    // Void.
    await expect(row(page, voided).getByText('Void')).toBeVisible();
    await expect(row(page, voided).getByText('This match doesn’t count for anyone.')).toBeVisible();
    // Void matches are not counted in "picks made".
    await expect(page.getByText('1 of 4 picks made')).toBeVisible();
    // The detail page tells the same story.
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('Locked').first()).toBeVisible();
    await expect(page.getByText('Void', { exact: true })).toBeVisible();

    const token = await freshToken(who);
    const put = (ref: string, h = 1, a = 1) => api('PUT', `/competitions/${id}/entries/${entry.id}/predictions/${ref}`, { token, body: { homeGoals: h, awayGoals: a } });
    for (const [ref, code] of [
      [past.ref, 'competition_prediction_locked'],
      [live.ref, 'competition_prediction_locked'],
      [voided.ref, 'competition_fixture_voided'],
    ] as const) {
      const res = await put(ref);
      expect([res.status, res.body.code]).toEqual([409, code]);
    }
    expect((await put('qa-not-a-match')).status).toBe(404);
    expect((await put(open.ref, 100, 1)).status).toBe(400);
    expect((await put(open.ref, -1, 1)).status).toBe(400);
    expect(await pickRows(id)).toHaveLength(1);
    expect((await pickRows(id))[0]).toMatchObject({ predictedHomeGoals: 2, predictedAwayGoals: 1 });
    expect((await put(open.ref, 1, 0)).status).toBe(200);
    expect(await pickRows(id)).toHaveLength(2);
  });

  test('entries closed: picks still change before kickoff for an entrant; a newcomer is told picks are closed; results close it for all', async ({ page }) => {
    const who = await adult('cls');
    const newcomer = await adult('clsn');
    const t = await futureMatch('cls', 24);
    const closed = await seedCompetition({ name: label('Closed picks'), status: 'closed', closesAt: from(-HOUR), matches: [t.ref] });
    await seedEntry(closed, who);
    const scored = await seedCompetition({ name: label('Scored picks'), status: 'scored', closesAt: from(-HOUR), matches: [(await futureMatch('cls2', 24)).ref] });
    await seedEntry(scored, who);
    const notYet = await seedCompetition({ name: label('Not yet picks'), opensAt: from(2 * HOUR), closesAt: from(40 * HOUR), matches: [(await futureMatch('cls3', 60)).ref] });

    await signIn(page, who);
    await page.goto(`/competitions/${closed}`);
    await expect(page.getByRole('link', { name: 'Make your picks' })).toBeVisible();
    await page.goto(`/competitions/${closed}/predict`);
    await goals(page, t, 'home').fill('0');
    await goals(page, t, 'away').fill('2');
    await expect(row(page, t).getByText('Saved')).toBeVisible();
    // Entries are closed: no new entry can be made, by the page or the API.
    await expect(page.getByRole('button', { name: 'Add another entry' })).toHaveCount(0);
    expect((await api('POST', `/competitions/${closed}/entries`, { token: await freshToken(newcomer) })).body.code).toBe('competition_entries_closed');
    expect(await entryRows(closed)).toHaveLength(1);

    await page.goto(`/competitions/${scored}/predict`);
    await expect(page.getByText('Picks are closed for this competition.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to the competition' }).first()).toHaveAttribute('href', `/competitions/${scored}`);
    const entry = (await entryRows(scored))[0];
    const late = await api('PUT', `/competitions/${scored}/entries/${entry.id}/predictions/${(await db().competitionFixture.findFirstOrThrow({ where: { competitionId: scored } })).matchExternalRef}`, {
      token: await freshToken(who),
      body: { homeGoals: 1, awayGoals: 1 },
    });
    expect([late.status, late.body.code]).toEqual([409, 'competition_predictions_closed']);
    expect(await pickRows(scored)).toHaveLength(0);

    // A newcomer to a closed competition: "Picks are closed".
    await page.context().clearCookies();
    await signIn(page, newcomer);
    await page.goto(`/competitions/${closed}/predict`);
    await expect(page.getByText('Picks are closed for this competition.')).toBeVisible();
    await page.goto(`/competitions/${notYet}/predict`);
    await expect(page.getByText('This competition hasn’t opened yet.')).toBeVisible();
    const early = await api('POST', `/competitions/${notYet}/entries`, { token: await freshToken(newcomer) });
    expect([early.status, early.body.code]).toEqual([409, 'competition_not_open_yet']);
    expect(await entryRows(notYet)).toHaveLength(0);
  });

  test('/enter on a Prediction goes to /predict, and /vote and /predict on the wrong type go to the detail page', async ({ page }) => {
    const who = await adult('red');
    const id = await seedCompetition({ name: label('Redirect'), matches: [(await futureMatch('red', 24)).ref] });
    const commentary = await seedCompetition({ name: label('Redirect commentary'), type: 'commentary', mechanism: 'community_vote', closesAt: from(24 * HOUR), votingClosesAt: from(96 * HOUR) });
    await signIn(page, who);
    await page.goto(`/competitions/${id}/enter`);
    await expect(page).toHaveURL(new RegExp(`/competitions/${id}/predict$`));
    await page.goto(`/competitions/${id}/vote`);
    await expect(page).toHaveURL(new RegExp(`/competitions/${id}$`));
    await page.goto(`/competitions/${commentary}/predict`);
    await expect(page).toHaveURL(new RegExp(`/competitions/${commentary}$`));
    // The API agrees: a commentary competition takes no prediction, a prediction takes no post.
    const post = await api('POST', '/posts', { token: await freshToken(who), body: { contentText: 'A post that is not welcome here' } });
    const withPost = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: { postId: post.body.id } });
    expect([withPost.status, withPost.body.code]).toEqual([400, 'competition_post_not_allowed']);
    const noPost = await api('POST', `/competitions/${commentary}/entries`, { token: await freshToken(who) });
    expect([noPost.status, noPost.body.code]).toEqual([400, 'competition_post_required']);
    expect(await entryRows(id)).toHaveLength(0);
  });

  test('load error on the predict screen offers "Try again"', async ({ page }) => {
    const who = await adult('pre');
    const t = await futureMatch('pre', 24);
    const id = await seedCompetition({ name: label('Predict retry'), matches: [t.ref] });
    await seedEntry(id, who);
    await signIn(page, who);
    await failOnce(page, new RegExp(`localhost:3100/competitions/${id}$`));
    await page.goto(`/competitions/${id}/predict`);
    await expect(page.getByRole('alert')).toContainText('Couldn’t load this page. Please try again.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(goals(page, t, 'home')).toBeVisible();
  });
});

// =========================================================================================================
test.describe('Who may enter a Prediction competition', () => {
  test('a confirmed under-18 may enter and pick (the age rule allows both types)', async ({ page }) => {
    const minor = await confirmedMinor('mnr', 15);
    const t = await futureMatch('mnr', 24);
    const id = await seedCompetition({ name: label('Minor ok'), matches: [t.ref] });
    await signIn(page, minor);
    await page.goto(`/competitions/${id}/predict`);
    await page.getByRole('button', { name: 'Start your picks' }).click();
    await goals(page, t, 'home').fill('1');
    await goals(page, t, 'away').fill('1');
    await expect(row(page, t).getByText('Saved')).toBeVisible();
    expect(await entryRows(id)).toHaveLength(1);
    expect(await pickRows(id)).toHaveLength(1);
  });

  test('a restricted-pending minor sees why, cannot enter, and nothing is written', async ({ page }) => {
    const minor = await pendingMinor('pnd', 15);
    const t = await futureMatch('pnd', 24);
    const id = await seedCompetition({ name: label('Minor pending'), matches: [t.ref] });
    const sentence = 'You can enter once your parent or guardian has given consent.';
    await signIn(page, minor);
    await page.goto(`/competitions/${id}`);
    await expect(page.getByRole('button', { name: 'Enter', exact: true })).toBeDisabled();
    await expect(page.getByText(sentence)).toBeVisible();
    await page.goto(`/competitions/${id}/predict`);
    await expect(page.getByText(sentence)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start your picks' })).toHaveCount(0);
    const entry = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(minor) });
    expect([entry.status, entry.body.code]).toEqual([403, 'guardian_consent_pending']);
    expect(await entryRows(id)).toHaveLength(0);
    // Reading the list is still allowed.
    await page.goto('/competitions');
    await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible();
  });

  test('email not verified and profile incomplete: the same screens say which step is missing', async ({ page }) => {
    const unverified = await adult('unv');
    const noName = await adult('nnm');
    const t = await futureMatch('elig', 24);
    const id = await seedCompetition({ name: label('Eligibility'), matches: [t.ref] });
    await signIn(page, unverified);
    await db().user.update({ where: { id: unverified.userId }, data: { verificationStatus: 'unverified' } });
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('Verify your email address to enter.')).toBeVisible();
    await page.goto(`/competitions/${id}/predict`);
    await expect(page.getByText('Verify your email address to enter.')).toBeVisible();
    const res = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(unverified) });
    expect([res.status, res.body.code]).toEqual([403, 'email_verification_required']);

    await page.context().clearCookies();
    await signIn(page, noName);
    await db().user.update({ where: { id: noName.userId }, data: { username: null } });
    await page.goto(`/competitions/${id}/predict`);
    await expect(page.getByText('Finish setting up your profile to enter.')).toBeVisible();
    const res2 = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(noName) });
    expect([res2.status, res2.body.code]).toEqual([403, 'profile_incomplete']);
    expect(await entryRows(id)).toHaveLength(0);
  });
});

// =========================================================================================================
test.describe('From Open to Results (Prediction, scored by the real lifecycle)', () => {
  test('an editor opens it, two players pick, the matches finish, the scheduler scores, the editor publishes, the players see their places', async ({ page, browser }) => {
    test.setTimeout(420_000);
    const first = await adult('jrn1');
    const second = await adult('jrn2');
    const a = await futureMatch('jra', 5);
    const b = await futureMatch('jrb', 6);
    const token = editor.token;
    const created = await api('POST', '/admin/competitions', {
      token,
      body: {
        name: label('Journey Prediction'),
        type: 'prediction',
        entryBrief: 'Call both scores.',
        opensAt: from(-HOUR).toISOString(),
        closesAt: from(3 * HOUR).toISOString(),
        maxEntriesPerUser: 1,
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.id as string;
    // Not visible to a player while it is a draft.
    expect((await api('GET', `/competitions/${id}`, { token: await freshToken(first) })).status).toBe(404);
    expect((await api('POST', `/admin/competitions/${id}/fixtures`, { token, body: { matchIds: [a.ref, b.ref] } })).status).toBeLessThan(300);
    expect((await api('POST', `/admin/competitions/${id}/open`, { token })).status).toBe(200);

    // Player one picks through the page: A 2-1 (will be exact), B 0-0 (right result: wrong, it ends 1-0).
    await signIn(page, first);
    await page.goto(`/competitions/${id}/predict`);
    await page.getByRole('button', { name: 'Start your picks' }).click();
    await goals(page, a, 'home').fill('2');
    await goals(page, a, 'away').fill('1');
    await expect(row(page, a).getByText('Saved')).toBeVisible();
    await goals(page, b, 'home').fill('0');
    await goals(page, b, 'away').fill('0');
    await expect(row(page, b).getByText('Saved')).toBeVisible();
    // Player two picks through the API: A 1-0 (right result), B 3-0 (right result).
    const t2 = await freshToken(second);
    const entry2 = await api('POST', `/competitions/${id}/entries`, { token: t2 });
    expect(entry2.status).toBe(201);
    for (const [ref, h, aw] of [[a.ref, 1, 0], [b.ref, 3, 0]] as const) {
      expect((await api('PUT', `/competitions/${id}/entries/${entry2.body.entryId}/predictions/${ref}`, { token: t2, body: { homeGoals: h, awayGoals: aw } })).status).toBe(200);
    }
    // A player's picks are private: the other player's detail carries only their own.
    const peek = await api('GET', `/competitions/${id}`, { token: t2 });
    expect(JSON.stringify(peek.body)).not.toContain(first.userId);
    expect(peek.body.myEntries[0].predictions).toHaveLength(2);

    // The matches finish: A 2-1, B 1-0. The competition's closing time passes; the scheduler does the rest.
    await db().matchData.update({ where: { externalRef: a.ref }, data: { status: 'finished', statusDetail: 'Full time', homeScore: 2, awayScore: 1, kickoffTime: from(-3 * HOUR) } });
    await db().matchData.update({ where: { externalRef: b.ref }, data: { status: 'finished', statusDetail: 'Full time', homeScore: 1, awayScore: 0, kickoffTime: from(-3 * HOUR) } });
    await db().competition.update({ where: { id }, data: { closesAt: from(-60_000) } });
    await expect.poll(async () => (await db().competition.findUniqueOrThrow({ where: { id } })).status, { timeout: 200_000, intervals: [3000] }).toBe('scored');

    // Scored is not published: a player sees "Closed", no results, no numbers.
    const midway = await api('GET', `/competitions/${id}`, { token: await freshToken(first) });
    expect(midway.body.results).toBeNull();
    expect(midway.body.myEntries[0].score).toBeNull();
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Results' })).toHaveCount(0);

    // The stored tally: 3 + 0 (right result? 0-0 vs 1-0 is a draw against a home win: wrong) = 3; second 1 + 1 = 2.
    const scores = await entryRows(id);
    const byUser = Object.fromEntries(scores.map((e: any) => [e.userId, e]));
    expect([byUser[first.userId].score, byUser[first.userId].accuracy]).toEqual([3, 50]);
    expect([byUser[second.userId].score, byUser[second.userId].accuracy]).toEqual([2, 100]);

    expect((await api('POST', `/admin/competitions/${id}/publish`, { token })).status).toBe(200);
    await page.reload();
    await expect(page.getByText('Results', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('You placed 1st')).toBeVisible();
    const podium = page.getByRole('list', { name: 'Top three' }).getByRole('listitem');
    await expect(podium).toHaveCount(2);
    await expect(podium.first()).toContainText(first.username);
    await expect(podium.first()).toContainText('+500 points');
    await expect(podium.nth(1)).toContainText(second.username);
    await expect(podium.nth(1)).toContainText('+300 points');
    const table = page.getByRole('table', { name: 'Results' });
    await expect(table.locator('tbody tr')).toHaveCount(2);
    await expect(table.locator('tbody tr').first()).toContainText('50%');
    await expect(table.locator('tbody tr').first().locator('td').last()).toHaveText('3');
    await expect(table.locator('tbody tr').nth(1).locator('td').last()).toHaveText('2');
    await expect(page.getByRole('link', { name: /^(Enter|Make your picks|Vote)$/ })).toHaveCount(0);
    await shot(page, 'd-results-desktop');

    // The second player sees their own place.
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const p2 = await ctx.newPage();
    await signIn(p2, second);
    await p2.goto(`/competitions/${id}`);
    await expect(p2.getByText('You placed 2nd')).toBeVisible();
    await expect(p2.getByRole('table', { name: 'Results' }).locator('.lb-row--you')).toContainText('You');
    // The published competition moves to "Past" with its podium.
    await p2.goto('/competitions');
    const card = await cardIn(p2, 'past', 'Journey Prediction');
    await expect(card.getByRole('list', { name: 'Top three' })).toContainText(`1st: ${first.username}`);
    await ctx.close();

    // The places paid points and told the entrants (one "results" notice each, and the personal notice to ranks 1 to 3).
    const types = (await db().notification.findMany({ where: { userId: { in: [first.userId, second.userId] }, payloadRefId: id } })).map((n: any) => n.type);
    expect(types.filter((t: string) => t === 'competition_results')).toHaveLength(2);
    expect(types.filter((t: string) => t === 'competition_placed')).toHaveLength(2);
    expect(await db().pointsLedgerEntry.count({ where: { source: 'competition_result', refId: id } })).toBe(2);
    // The published state is final: a pick or an entry is now refused.
    const entry = byUser[first.userId];
    const refused = await api('PUT', `/competitions/${id}/entries/${entry.id}/predictions/${a.ref}`, { token: await freshToken(first), body: { homeGoals: 9, awayGoals: 9 } });
    expect(refused.status).toBe(409);
    expect((await entryRows(id)).find((e: any) => e.id === entry.id).score).toBe(3);
  });
});

// =========================================================================================================
test.describe('Published results of a Prediction competition', () => {
  async function published(opts: {
    visible: boolean;
    name: string;
    // [player, score, accuracy, hours ago the entry was last changed, has a saved pick]
    scores: Array<[Verified, number, number, number?, boolean?]>;
  }) {
    const m = await futureMatch('pub', 5);
    await db().matchData.update({ where: { externalRef: m.ref }, data: { status: 'finished', homeScore: 1, awayScore: 0, kickoffTime: from(-3 * HOUR) } });
    const id = await seedCompetition({ name: opts.name, status: 'scored', closesAt: from(-4 * HOUR), leaderboardVisible: opts.visible, matches: [m.ref] });
    for (const [who, score, accuracy, hoursAgo = 2, pick = true] of opts.scores) {
      const entry = await seedEntry(id, who, 1, { score, accuracy, submittedAt: from(-hoursAgo * HOUR) });
      if (pick) await seedPick(entry.id, id, m.ref, 1, 0);
    }
    const done = await api('POST', `/admin/competitions/${id}/publish`, { token: editor.token });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    return id;
  }

  test('a tie is broken by who changed their picks first; the places are 1 to 4; names are usernames', async ({ page }) => {
    const [early, late, third, fourth] = [await adult('tie1'), await adult('tie2'), await adult('tie3'), await adult('tie4')];
    const id = await published({
      name: label('Tie'),
      visible: true,
      // `late` is listed first but changed its picks an hour after `early`: on equal scores the earlier one places higher.
      scores: [[late, 3, 100, 1], [early, 3, 100, 3], [third, 1, 50, 2], [fourth, 0, 0, 2]],
    });
    const rank = async (who: Verified) => (await db().competitionEntry.findFirstOrThrow({ where: { competitionId: id, userId: who.userId } })).rank;
    expect([await rank(early), await rank(late), await rank(third), await rank(fourth)]).toEqual([1, 2, 3, 4]);

    await signIn(page, fourth);
    await page.goto(`/competitions/${id}`);
    const body = page.getByRole('table', { name: 'Results' }).locator('tbody tr');
    await expect(body).toHaveCount(4);
    for (const [i, who] of [early, late, third, fourth].entries()) {
      await expect(body.nth(i).locator('.lb-player__name-text')).toHaveText(who.username);
    }
    await expect(page.getByText('Quinn Player')).toHaveCount(0);
    await expect(body.nth(3)).toContainText('You');
    await expect(page.getByText('You placed 4th')).toBeVisible();
    // Only three take the podium.
    await expect(page.getByRole('list', { name: 'Top three' }).getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('list', { name: 'Top three' })).not.toContainText(fourth.username);
  });

  test('entered but not placed, never entered, and a private leaderboard each read as the code says', async ({ page }) => {
    const winner = await adult('rsw');
    const sit = await adult('rss');
    const bystander = await adult('rsb');
    // A player with no saved pick does not place, whatever the stored score.
    const open = await published({ name: label('Public results'), visible: true, scores: [[winner, 5, 100], [sit, 0, 0, 2, false]] });
    const priv = await published({ name: label('Private results'), visible: false, scores: [[winner, 5, 100], [sit, 2, 50]] });

    await signIn(page, sit);
    await page.goto(`/competitions/${open}`);
    await expect(page.getByText('You entered but didn’t place.')).toBeVisible();
    await page.goto(`/competitions/${priv}`);
    await expect(page.getByText('Placings for this competition aren’t public.')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Results' })).toHaveCount(0);
    await expect(page.getByText('You placed 2nd')).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, bystander);
    await page.goto(`/competitions/${open}`);
    // Never entered: no personal line, the table and podium are there.
    await expect(page.getByText(/You placed|You entered but/)).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Results' }).locator('tbody tr')).toHaveCount(1);
    await page.goto(`/competitions/${priv}`);
    await expect(page.getByText('Placings for this competition aren’t public.')).toBeVisible();
    await expect(page.getByText(/You placed|You entered but/)).toHaveCount(0);
    // The API never hands a bystander another player's row on a private board.
    const detail = await api('GET', `/competitions/${priv}`, { token: await freshToken(bystander) });
    expect(detail.body.results.items).toEqual([]);
  });

  test('"Show more" on the results asks the leaderboard for the next page and says so when it fails', async ({ page }) => {
    const [one, two] = [await adult('rsm1'), await adult('rsm2')];
    const id = await published({ name: label('Results more'), visible: true, scores: [[one, 4, 100], [two, 2, 50]] });
    await signIn(page, one);
    // The first answer claims there is another page; asking for it fails.
    await page.route(new RegExp(`localhost:3100/competitions/${id}$`), async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      json.results.hasMore = true;
      await route.fulfill({ response: res, json });
    });
    await page.route(/localhost:3100\/leaderboard\/competition-results/, (route) => route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' }));
    await page.goto(`/competitions/${id}`);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load more. Please try again.');
    await expect(page.getByRole('table', { name: 'Results' }).locator('tbody tr')).toHaveCount(2);
  });
});

// =========================================================================================================
test.describe('Mobile (390 px)', () => {
  test.use({ viewport: MOBILE });

  test('list, detail, predict and results fit the window, and the buttons are at least 44 px', async ({ page }) => {
    const who = await adult('mob');
    const t = await futureMatch('mob', 24);
    const id = await seedCompetition({ name: label('Mobile'), max: 2, matches: [t.ref] });
    const results = await seedCompetition({ name: label('Mobile results'), status: 'published', matches: [(await futureMatch('mobr', 5)).ref] });
    await seedEntry(results, who, 1, { rank: 1, score: 7, accuracy: 100 });
    await signIn(page, who);

    await page.goto('/competitions');
    await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible();
    await cardIn(page, 'open', 'Mobile');
    await expectNoSidewaysScroll(page);
    await shot(page, 'd-list-mobile');

    await page.goto(`/competitions/${id}`);
    await expect(page.getByRole('link', { name: 'Enter', exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('link', { name: 'Enter', exact: true }).first(), 44);
    const rules = page.getByRole('button', { name: /Competition rules/ });
    await rules.click();
    await expectNoSidewaysScroll(page);
    const box = await page.getByRole('dialog', { name: 'Competition rules' }).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    await page.keyboard.press('Escape');

    await page.goto(`/competitions/${id}/predict`);
    await expectTapTargets(page.getByRole('button', { name: 'Start your picks' }), 44);
    await page.getByRole('button', { name: 'Start your picks' }).click();
    await expect(goals(page, t, 'home')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(row(page, t).locator('.competition-stepper__button'), 44);
    await expectTapTargets(page.getByRole('button', { name: 'Add another entry' }), 44);
    await goals(page, t, 'home').fill('2');
    await goals(page, t, 'away').fill('0');
    await expect(row(page, t).getByText('Saved')).toBeVisible();
    await shot(page, 'd-predict-mobile');

    await page.goto(`/competitions/${results}`);
    await expect(page.getByText('You placed 1st')).toBeVisible();
    // The compact table: rank, player, score with the metric under it.
    await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot(page, 'd-results-mobile');
  });
});
