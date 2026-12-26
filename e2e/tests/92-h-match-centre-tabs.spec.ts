import { expect, test, type Locator, type Page } from '@playwright/test';
import { db } from '../support/helpers';
import { withRedis } from '../support/q4-account';
import { MOBILE, DESKTOP, RUN, adult, expectNoSidewaysScroll, failOnce, seedMatch, shot, signIn, type Verified } from '../support/q5-community';

// Q5 (92-h): what every Match Centre tab shows (Summary, Statistics, Lineups, Momentum, Commentary, H2H, Standings, Video):
// filled, empty, loading and failed, plus the "read once, only when opened" rule and the 390 px layout.
//
// Data is written straight to the database, in the shape the provider's client stores (provider-shaped events: on a
// Substitution `player` is the player coming OFF; a scored penalty is a Goal tagged "(pen)"). No data provider is
// configured in the QA stack, so a read that finds nothing stored shows the page's own empty state, never an error.
//
// Decision the tests are written to: a load error offers "Try again" (founder decision 2026-12-20). Every tab has the
// button except the Summary's event list in MatchCentrePage.tsx (MatchSummaryTab), which shows the message only.

const LOAD_ERROR = "Couldn't load this right now. Please try again.";
const HOUR = 3_600_000;
const DAY = 86_400_000;

const rand9 = () => String(900_000_000 + Math.floor(Math.random() * 99_000_000));
const LEAGUE = rand9();
const LEAGUE_NO_TABLE = rand9();

const HOME = `Hartley Town ${RUN}`;
const AWAY = `Brook United ${RUN}`;
const ids = (key: string) => ({ home: `h-${key}-${RUN}`, away: `a-${key}-${RUN}` });
const squad = (tag: string, n: number, start = 1) =>
  Array.from({ length: n }, (_, i) => ({ id: `${tag}${start + i}-${RUN}`, name: `Pat ${tag.toUpperCase()}${start + i}`, number: start + i, position: null }));

async function expectMinHeight(locator: Locator, min = 44): Promise<void> {
  await expect(locator.first(), 'nothing found to measure').toBeVisible();
  const count = await locator.count();
  for (let i = 0; i < count; i += 1) {
    const box = await locator.nth(i).boundingBox();
    expect(box, `control ${i} has no box`).not.toBeNull();
    expect(box!.height, `control ${i} height`).toBeGreaterThanOrEqual(min - 0.5);
  }
}

// A request that waits until released, to see a loading state.
async function holdRoute(page: Page, url: RegExp): Promise<() => void> {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

const now = () => new Date();
const url = (ref: string, query = '') => `/sports-hub/matches/${ref}${query}`;
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Match sections' }).getByRole('button', { name, exact: true });
const sub = (page: Page, name: string) => page.getByRole('navigation', { name: 'Match content' }).getByRole('button', { name, exact: true });
const content = (page: Page) => page.locator('.mc-content');

// ---------------------------------------------------------------------------
// The rich match: finished 2 - 1, every sub-resource stored.
// ---------------------------------------------------------------------------
const RICH_KEY = 'tabsrich';
let richRef = '';
let richMeetingRef = '';

function richEvents() {
  const { home, away } = ids(RICH_KEY);
  const H = { id: home, name: HOME };
  const A = { id: away, name: AWAY };
  return [
    { team: H, time: '12', type: 'Goal', player: 'Ari Vex', assist: 'Bo Wen' },
    { team: A, time: '30', type: 'Goal', player: 'Cy Dun' },
    { team: H, time: '38', type: 'Yellow Card', player: 'Dev Oak' },
    // Provider-shaped: `player` is coming OFF, `substituted` is coming ON.
    { team: H, time: '60', type: 'Substitution', player: 'Gil Ash', substituted: 'Hal Birch' },
    { team: H, time: '75', type: 'Goal', player: 'Ed Fox (pen)' },
    { team: A, time: '80', type: 'VAR Goal Cancelled', player: 'Ivo Elm' },
    { team: A, time: '88', type: 'Red Card', player: 'Jax Pine' },
  ];
}

function richStatistics() {
  const { home, away } = ids(RICH_KEY);
  return [
    {
      team: { id: home, name: HOME },
      statistics: [
        { displayName: 'Fouls', value: null },
        { displayName: 'Corners', value: 6 },
        { displayName: 'Ball possession', value: '58%' },
        { displayName: 'Total shots', value: 14 },
      ],
    },
    {
      team: { id: away, name: AWAY },
      statistics: [
        { displayName: 'Fouls', value: 11 },
        { displayName: 'Corners', value: 3 },
        { displayName: 'Ball possession', value: '42%' },
        { displayName: 'Total shots', value: 9 },
      ],
    },
  ];
}

function richBoxScore() {
  const { home, away } = ids(RICH_KEY);
  return [
    {
      team: { id: home, name: HOME },
      players: [
        {
          id: 'p1',
          name: 'Ari Vex',
          position: 'FW',
          isSubstitute: false,
          minutesPlayed: 90,
          matchRating: '8.1',
          statistics: { goalsScored: 1, assists: 0, shotsTotal: 4, shotsOnTarget: 2, passesTotal: 20, passesAccuracy: '80 %', tacklesTotal: 1, fouledOthers: 2, expectedGoals: 0.85 },
        },
        { id: 'p2', name: 'Dev Oak', position: 'DF', isSubstitute: false, minutesPlayed: 90, matchRating: '6.9', statistics: { goalsScored: 0, expectedGoals: 0.05 } },
        { id: 'p3', name: 'Hal Birch', position: 'MF', isSubstitute: true, minutesPlayed: 30, matchRating: '7.2', statistics: { goalsScored: 0, expectedGoals: 0.1 } },
      ],
    },
    {
      team: { id: away, name: AWAY },
      players: [
        { id: 'q1', name: 'Cy Dun', position: 'FW', isSubstitute: false, minutesPlayed: 90, matchRating: '7.4', statistics: { goalsScored: 1, expectedGoals: 0.6 } },
        { id: 'q2', name: 'Jax Pine', position: 'DF', isSubstitute: false, minutesPlayed: 88, matchRating: '4.9', statistics: { goalsScored: 0, expectedGoals: 0 } },
      ],
    },
  ];
}

function lineupSide(tag: string, teamId: string, name: string, formation: string | null, shape: number[]) {
  let n = 0;
  const rows = shape.map((count) => {
    const row = squad(tag, count, n + 1);
    n += count;
    return row;
  });
  return {
    id: teamId,
    name,
    logo: null,
    formation,
    initialLineup: rows,
    substitutes: squad(`${tag}s`, 2, 12),
    missingPlayers: squad(`${tag}m`, 1, 20),
    coach: `Coach ${tag.toUpperCase()}`,
  };
}

function richLineups(homeFormation: string | null = '4-3-3') {
  const { home, away } = ids(RICH_KEY);
  return {
    homeTeam: lineupSide('h', home, HOME, homeFormation, [1, 4, 3, 3]),
    awayTeam: lineupSide('a', away, AWAY, '4-4-2', [1, 4, 4, 2]),
  };
}

// Meetings, newest first, as the home team of THIS match sees them (H = this match's home side was at home).
const MEETINGS: Array<{ k: number; hostIsHome: boolean; score: string }> = [
  { k: 1, hostIsHome: true, score: '2 - 1' },
  { k: 2, hostIsHome: false, score: '0 - 0' },
  { k: 3, hostIsHome: false, score: '3 - 1' },
  { k: 4, hostIsHome: true, score: '1 - 0' },
  { k: 5, hostIsHome: true, score: '2 - 2' },
  { k: 6, hostIsHome: false, score: '1 - 2' },
];
const meetingRef = (k: number) => `qa-q5c-h2hm${k}-${RUN}`;

function richH2h() {
  const { home, away } = ids(RICH_KEY);
  return MEETINGS.map((m) => ({
    id: meetingRef(m.k),
    date: new Date(Date.now() - m.k * 30 * DAY).toISOString(),
    homeTeam: m.hostIsHome ? { id: home, name: HOME } : { id: away, name: AWAY },
    awayTeam: m.hostIsHome ? { id: away, name: AWAY } : { id: home, name: HOME },
    league: { id: LEAGUE, name: 'QA League', season: 2026 },
    state: { description: 'Finished', score: { current: m.score } },
  }));
}

function richHighlights() {
  const clip = (id: string, type: string, title: string, category: string) => ({
    id,
    type,
    title: `${title} ${RUN}`,
    description: null,
    imgUrl: null,
    url: `https://clips.example.test/${id}`,
    embedUrl: `https://clips.example.test/embed/${id}`,
    channel: null,
    source: 'QA Wire',
    category,
  });
  return [
    clip('v1', 'VERIFIED', 'Full highlights', 'match-highlights'),
    clip('v2', 'UNVERIFIED', 'Opening goal', 'goal-clip'),
    clip('v3', 'VERIFIED', 'Post-match chat', 'post-match-content'),
  ];
}

const standing = (position: number, id: string, name: string, w: number, d: number, l: number, gf: number, ga: number) => ({
  position,
  points: w * 3 + d,
  team: { id, name },
  total: { wins: w, draws: d, games: w + d + l, loses: l, scoredGoals: gf, receivedGoals: ga },
});

// The Sports routes count every request with no token against a per-address limit of 60 a minute, and the whole run shares
// one address. Signing in does not avoid it: the web app sends the token only on the match, fixtures, live-score and
// recent-result reads, so every tab read here is counted. Each test therefore starts with an empty count (no test here is
// about the limit; one test on its own stays well under it).
async function resetSportsIpLimit(): Promise<void> {
  await withRedis(async (redis) => {
    const keys: string[] = await redis.keys('anon-ip-limit:sports:*');
    if (keys.length > 0) await redis.del(...keys);
  });
}

let viewer: Verified;
test.beforeEach(async ({ page }) => {
  await signIn(page, viewer);
  await resetSportsIpLimit();
});

test.beforeAll(async () => {
  viewer = await adult('mctabs');
  const { home, away } = ids(RICH_KEY);
  const stamp = now();
  richRef = await seedMatch(RICH_KEY, HOME, AWAY, new Date(Date.now() - 3 * HOUR), {
    status: 'finished',
    statusDetail: 'Finished',
    homeScore: 2,
    awayScore: 1,
    score: '2 - 1',
    round: 'Round 7',
    venue: 'Mill Lane',
    leagueId: LEAGUE,
    events: richEvents(),
    eventsUpdatedAt: stamp,
    statistics: richStatistics(),
    statisticsUpdatedAt: stamp,
    boxScore: richBoxScore(),
    boxScoreUpdatedAt: stamp,
    lineups: richLineups(),
    lineupsUpdatedAt: stamp,
    h2h: richH2h(),
    h2hUpdatedAt: stamp,
    highlights: richHighlights(),
    highlightsUpdatedAt: stamp,
  });
  // The newest previous meeting is a match of its own, so its row can be opened.
  richMeetingRef = await seedMatch('h2hm1', HOME, AWAY, new Date(Date.now() - 30 * DAY), {
    status: 'finished',
    statusDetail: 'Finished',
    homeScore: 2,
    awayScore: 1,
    leagueId: LEAGUE,
    homeTeamId: home,
    awayTeamId: away,
  });
  expect(richMeetingRef).toBe(meetingRef(1));
  await db().standing.upsert({
    where: { leagueId_season: { leagueId: LEAGUE, season: '2026' } },
    update: {},
    create: {
      leagueId: LEAGUE,
      season: '2026',
      table: [
        {
          name: null,
          standings: [
            standing(1, `t-alpha-${RUN}`, `Alpha Rovers ${RUN}`, 15, 3, 2, 45, 12),
            standing(2, home, HOME, 12, 4, 4, 40, 25),
            standing(3, away, AWAY, 10, 5, 5, 33, 25),
            standing(4, `t-delta-${RUN}`, `Delta Athletic ${RUN}`, 4, 4, 12, 20, 40),
          ],
        },
      ],
    },
  });
});

// ---------------------------------------------------------------------------
test.describe('Summary', () => {
  test('two half bands with the running score, the events in minute order, and the match information', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef));
    await expect(page.getByRole('heading', { name: 'Match summary' })).toBeVisible();

    const first = page.locator('.mc-half').filter({ has: page.getByRole('heading', { name: /First half/ }) });
    const second = page.locator('.mc-half').filter({ has: page.getByRole('heading', { name: /Second half/ }) });
    await expect(first.getByRole('heading', { name: /First half/ })).toContainText('1 - 1');
    await expect(second.getByRole('heading', { name: /Second half/ })).toContainText('1 - 0');

    await expect(first.locator('.mc-event__minute')).toHaveText(["12'", "30'", "38'"]);
    await expect(first.locator('.mc-event__score')).toHaveText(['1 - 0', '1 - 1']);
    await expect(first.getByText('Ari Vex')).toBeVisible();
    await expect(first.getByText('(Bo Wen)')).toBeVisible();
    await expect(first.getByText('Cy Dun')).toBeVisible();
    await expect(first.getByRole('img', { name: 'Goal' })).toHaveCount(2);
    await expect(first.getByRole('img', { name: 'Yellow card' })).toHaveCount(1);

    await expect(second.locator('.mc-event__minute')).toHaveText(["60'", "75'", "80'", "88'"]);
    // A scored penalty is a goal tagged "(pen)"; the tag text of the provider is gone.
    await expect(second.getByText('Ed Fox (pen)')).toBeVisible();
    await expect(second.locator('.mc-event__score')).toHaveText(['2 - 1']);
    await expect(second.getByText('Substitution: Hal Birch replaces Gil Ash')).toBeAttached();
    await expect(second.getByText('VAR Goal Cancelled')).toBeVisible();
    await expect(second.getByRole('img', { name: 'Red card' })).toHaveCount(1);
    // The period markers the API adds are not drawn as events.
    await expect(page.getByText('Kick Off', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Full Time', { exact: true })).toHaveCount(0);

    await expect(page.getByRole('heading', { name: 'Match information' })).toBeVisible();
    const info = page.locator('.mc-info');
    await expect(info).toContainText('Venue');
    await expect(info).toContainText('Mill Lane');
    await expect(info).toContainText('QA League · Round 7');
    await expect(info).toContainText('Kickoff');
    await shot(page, '92h-summary');
  });

  test('a match with no stored events says "No events yet." and still shows the match information', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('tabsempty', `Emptyhome ${RUN}`, `Emptyaway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      homeScore: 0,
      awayScore: 0,
      leagueId: LEAGUE_NO_TABLE,
    });
    await page.goto(url(ref));
    await expect(page.getByText('No events yet.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Match information' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a first-half-only live match has no second-half band', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const key = 'tabslive1h';
    const { home, away } = ids(key);
    const ref = await seedMatch(key, `Onehome ${RUN}`, `Oneaway ${RUN}`, new Date(Date.now() - 30 * 60_000), {
      status: 'live',
      statusDetail: 'First half',
      homeScore: 1,
      awayScore: 0,
      leagueId: LEAGUE_NO_TABLE,
      events: [{ team: { id: home, name: 'x' }, time: '9', type: 'Goal', player: 'Kit Moss' }, { team: { id: away, name: 'y' }, time: '20', type: 'Yellow Card', player: 'Lee Fern' }],
      eventsUpdatedAt: now(),
    });
    await page.goto(url(ref));
    await expect(page.getByRole('heading', { name: /First half/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Second half/ })).toHaveCount(0);
    await expect(page.getByText('Kit Moss')).toBeVisible();
  });

  test('DECISION: a failed read of the events offers Try again on the Summary', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/events`));
    await page.goto(url(richRef));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    // MatchSummaryTab renders the message only; every other tab renders the message and a button.
    const retry = content(page).getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(page.locator('.mc-half').first()).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('Statistics', () => {
  test('team bars in the order of the design, and a dash for a value the provider left out', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=stats'));
    const names = page.locator('.mc-stats-header__team');
    await expect(names.nth(0)).toHaveText(HOME);
    await expect(names.nth(1)).toHaveText(AWAY);
    const rows = page.locator('.mc-compare > li');
    await expect(rows).toHaveCount(4);
    await expect(rows).toHaveText([
      /58%\s*Ball possession\s*42%/,
      /14\s*Total shots\s*9/,
      /6\s*Corners\s*3/,
      /—\s*Fouls\s*11/,
    ]);
    // The advanced gates the provider cannot supply are hidden, not shown as placeholders.
    await expect(page.getByText('Pressure index')).toHaveCount(0);
    await expect(page.getByText('Shot map')).toHaveCount(0);
    await shot(page, '92h-statistics');
  });

  test('player table: columns with data, home/away switch, starters then the substitutes who came on', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=stats'));
    await expect(page.getByRole('heading', { name: 'Player statistics' })).toBeVisible();
    const toggle = page.getByRole('group', { name: 'Team' });
    await expect(toggle.getByRole('button', { name: HOME })).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle.getByRole('button', { name: AWAY })).toHaveAttribute('aria-pressed', 'false');

    const table = page.getByRole('region', { name: 'Player statistics table' });
    await expect(table).toHaveAttribute('tabindex', '0');
    await expect(table.getByRole('columnheader')).toHaveText(['Player', 'Min', 'G', 'A', 'Shots', 'On target', 'Passes', 'Pass %', 'Tackles', 'Fouls', 'Substitutes']); // the last one is the separator row's cell
    const ari = table.getByRole('row', { name: /Ari Vex/ });
    await expect(ari.getByRole('cell')).toHaveText(['90', '1', '0', '4', '2', '20', '80%', '1', '2']);
    // Dev Oak has only goals and minutes stored: the rest read as a dash.
    await expect(table.getByRole('row', { name: /Dev Oak/ }).getByRole('cell').nth(2)).toHaveText('—');
    await expect(table.getByText('Substitutes', { exact: true })).toBeVisible();
    await expect(table.getByRole('row', { name: /Hal Birch/ })).toBeVisible();

    await toggle.getByRole('button', { name: AWAY }).click();
    await expect(toggle.getByRole('button', { name: AWAY })).toHaveAttribute('aria-pressed', 'true');
    await expect(table.getByRole('row', { name: /Cy Dun/ })).toBeVisible();
    await expect(table.getByRole('row', { name: /Ari Vex/ })).toHaveCount(0);
  });

  test('ratings are listed best first with the provider note, and team xG is the sum of the players', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=stats'));
    const lists = page.locator('.mc-lineup-list--ratings');
    await expect(lists).toHaveCount(2);
    await expect(lists.nth(0).getByRole('heading', { name: HOME })).toBeVisible();
    await expect(lists.nth(0).locator('li').nth(0)).toContainText('Ari Vex');
    await expect(lists.nth(0).locator('li').nth(0)).toContainText('8.1');
    await expect(lists.nth(0).locator('li').nth(1)).toContainText('Hal Birch');
    await expect(lists.nth(0).locator('li').nth(2)).toContainText('Dev Oak');
    await expect(lists.nth(1).locator('li').nth(0)).toContainText('Cy Dun');
    await expect(page.getByText(/Ratings are the data provider.s match rating; how it is calculated is not published\./)).toBeVisible();

    const xg = page.locator('.mc-stat-row').filter({ hasText: 'Expected goals (xG)' });
    await expect(xg.locator('.mc-stat-row__value').nth(0)).toHaveText('1.00');
    await expect(xg.locator('.mc-stat-row__value').nth(1)).toHaveText('0.60');
    await expect(page.getByText(/Team xG is the sum of each player.s xG in the match box score\./)).toBeVisible();
  });

  test('nothing stored: "aren\'t available yet" for the team figures, "No data for this match yet" for ratings and xG', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('tabsnostats', `Nostathome ${RUN}`, `Nostataway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      homeScore: 1,
      awayScore: 1,
      leagueId: LEAGUE_NO_TABLE,
    });
    await page.goto(url(ref, '?sub=stats'));
    await expect(page.getByText(/Team statistics aren.t available for this match yet\./)).toBeVisible();
    const gates = page.locator('.mc-disabled');
    await expect(gates).toHaveCount(2);
    await expect(gates.nth(0)).toContainText('Player box score · RATING');
    await expect(gates.nth(1)).toContainText('Expected goals (xG)');
    await expect(gates.nth(0)).toContainText('No data for this match yet');
    await expect(gates.nth(0)).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('Pressure index')).toHaveCount(0);
  });

  test('a failed read of the team figures, and of the box score, each offer Try again and recover', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/stats$`));
    await page.goto(url(richRef, '?sub=stats'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.mc-compare > li').first()).toBeVisible();

    const second = await page.context().newPage();
    await second.setViewportSize(DESKTOP);
    await failOnce(second, new RegExp(`/sports/matches/${richRef}/box-score$`));
    await second.goto(url(richRef, '?sub=stats'));
    await expect(second.locator('.mc-compare > li').first()).toBeVisible();
    await expect(second.locator('.mc-content').getByRole('alert')).toHaveText(LOAD_ERROR);
    await second.locator('.mc-content').getByRole('button', { name: 'Try again' }).click();
    await expect(second.getByRole('heading', { name: 'Player statistics' })).toBeVisible();
    await second.close();
  });
});

// ---------------------------------------------------------------------------
test.describe('Lineups', () => {
  test('both formations on the pitch, the paired rows, coaches, and the substitutions taken from the events', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=lineups'));
    const band = page.locator('.mc-band--formation');
    await expect(band).toContainText('4-3-3');
    await expect(band).toContainText('4-4-2');
    await expect(band).toContainText('Formation');

    const homePitch = page.getByRole('list', { name: `${HOME} starting formation` });
    const awayPitch = page.getByRole('list', { name: `${AWAY} starting formation` });
    await expect(homePitch.locator('.mc-pitch__line')).toHaveCount(4);
    await expect(homePitch.locator('.mc-pitch__player')).toHaveCount(11);
    await expect(awayPitch.locator('.mc-pitch__player')).toHaveCount(11);
    // The pitch shows surnames; the rows below show full names.
    await expect(homePitch.locator('.mc-pitch__name').first()).toHaveText('H1');

    for (const title of ['Starting lineups', 'Substitutes', 'Missing players', 'Coaches']) {
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    }
    await expect(page.locator('.mc-pairs__cell--home', { hasText: 'Pat H1' }).first()).toBeVisible();
    await expect(page.locator('.mc-pairs__cell--away', { hasText: 'Pat A11' }).first()).toBeVisible();
    await expect(page.getByText('Coach H')).toBeVisible();
    await expect(page.getByText('Coach A')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Substitutions' })).toBeVisible();
    const subs = page.locator('.mc-subs-list li');
    await expect(subs).toHaveCount(1);
    await expect(subs.first()).toContainText('60’');
    await expect(subs.first()).toContainText(HOME);
    await expect(subs.first().getByText('Substitution: Hal Birch replaces Gil Ash')).toBeAttached();
    // The provider gives no predicted line-up, so that block is hidden.
    await expect(page.getByText('Expected lineups')).toHaveCount(0);
    await shot(page, '92h-lineups-pitch');
  });

  test('a side with no drawable formation falls back to the two team cards', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const key = 'tabslist';
    const { home, away } = ids(key);
    const lineups = {
      homeTeam: lineupSide('h', home, `Listhome ${RUN}`, null, [1, 4, 3, 3]),
      awayTeam: lineupSide('a', away, `Listaway ${RUN}`, '4-4-2', [1, 4, 4, 2]),
    };
    const ref = await seedMatch(key, `Listhome ${RUN}`, `Listaway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      leagueId: LEAGUE_NO_TABLE,
      lineups,
      lineupsUpdatedAt: now(),
      events: [],
      eventsUpdatedAt: now(),
    });
    await page.goto(url(ref, '?sub=lineups'));
    await expect(page.locator('.mc-pitch')).toHaveCount(0);
    const cards = page.locator('.mc-lineup-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText('Coach: Coach H');
    await expect(cards.nth(0).getByRole('heading', { name: 'Starting XI' })).toBeVisible();
    await expect(cards.nth(0).getByRole('heading', { name: 'Substitutes' })).toBeVisible();
    await expect(cards.nth(0).getByRole('heading', { name: 'Missing players' })).toBeVisible();
    await expect(cards.nth(1)).toContainText('4-4-2');
    // No substitution in the events, so no list of them.
    await expect(page.getByRole('heading', { name: 'Substitutions' })).toHaveCount(0);
  });

  test('no line-up stored: "Lineups aren\'t available for this match yet."', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('tabsnolineup', `Nolhome ${RUN}`, `Nolaway ${RUN}`, new Date(Date.now() + 5 * HOUR), { leagueId: LEAGUE_NO_TABLE });
    await page.goto(url(ref, '?sub=lineups'));
    await expect(page.getByText(/Lineups aren.t available for this match yet\./)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a failed read offers Try again and recovers', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/lineups$`));
    await page.goto(url(richRef, '?sub=lineups'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.mc-pitch')).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('Momentum', () => {
  test('legend, chart named with the goal count, a pill for every goal and card, three summary cards and the source note', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=momentum'));
    await expect(page.getByRole('heading', { name: 'Match momentum' })).toBeVisible();
    await expect(page.locator('.mc-mo-legend__name').nth(0)).toHaveText(HOME);
    await expect(page.locator('.mc-mo-legend__name').nth(1)).toHaveText(AWAY);
    await expect(page.locator('.mc-mo-legend')).toContainText('above the line');
    await expect(page.locator('.mc-mo-legend')).toContainText('below the line');
    await expect(page.locator('.mc-mo-legend')).toContainText('Attacking danger, minute by minute');
    await expect(page.getByRole('img', { name: `Match momentum chart: ${HOME} 2 goals, ${AWAY} 1 goals` })).toBeVisible();

    await expect(page.getByText('12 minutes: Goal: Ari Vex')).toBeAttached();
    await expect(page.getByText('75 minutes: Penalty: Ed Fox')).toBeAttached();
    await expect(page.getByText('38 minutes: Yellow Card: Dev Oak')).toBeAttached();
    await expect(page.getByText('88 minutes: Red Card: Jax Pine')).toBeAttached();

    await expect(page.getByRole('heading', { name: `${HOME}’s best spell` })).toBeVisible();
    await expect(page.getByRole('heading', { name: `${AWAY}’s best spell` })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Most dangerous minute' })).toBeVisible();
    await expect(page.getByText('Momentum is a derived estimate based on goals and cards, not a measure of shots or possession.')).toBeVisible();
    await shot(page, '92h-momentum');
  });

  test('a match with no events still draws the chart and says "No spell recorded" three times', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('tabsmomempty', `Momhome ${RUN}`, `Momaway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      homeScore: 0,
      awayScore: 0,
      leagueId: LEAGUE_NO_TABLE,
      events: [],
      eventsUpdatedAt: now(),
    });
    await page.goto(url(ref, '?sub=momentum'));
    await expect(page.getByRole('img', { name: `Match momentum chart: Momhome ${RUN} 0 goals, Momaway ${RUN} 0 goals` })).toBeVisible();
    await expect(page.getByText('No spell recorded')).toHaveCount(3);
  });

  test('a failed read offers Try again and recovers', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/momentum$`));
    await page.goto(url(richRef, '?sub=momentum'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Match momentum' })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('Commentary', () => {
  test('an automated feed: the note, the period bands with the score, and a row for every event, newest first', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=commentary'));
    await expect(page.getByRole('heading', { name: 'Live commentary' })).toBeVisible();
    await expect(page.getByText('This is an automated match-event feed, not written commentary.')).toBeVisible();

    const bands = page.locator('.mc-feed__band');
    await expect(bands).toHaveText([`Full time · ${HOME} 2 – 1 ${AWAY}`, `Half time · ${HOME} 1 – 1 ${AWAY}`, 'Kick off']);
    const rows = page.locator('.mc-feed__row');
    await expect(rows).toHaveCount(7);
    await expect(rows.first()).toContainText("88'");
    await expect(rows.first()).toContainText('Jax Pine sent off');
    await expect(rows.last()).toContainText("12'");
    await expect(rows.last()).toContainText('Ari Vex scores – 1 – 0');
    await expect(page.locator('.mc-feed__row', { hasText: 'Ed Fox scores – 2 – 1' })).toContainText(`${HOME} · penalty`);
    await expect(page.locator('.mc-feed__row', { hasText: 'Dev Oak booked' })).toBeVisible();
    await shot(page, '92h-commentary');
  });

  test('every filter chip shows only its own events; All events brings them all back', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?sub=commentary'));
    const chips = page.getByRole('group', { name: 'Filter events' });
    await expect(chips.getByRole('button')).toHaveText(['All events', 'Goals', 'Cards', 'Substitutions', 'VAR', 'Penalties']);
    await expect(chips.getByRole('button', { name: 'All events' })).toHaveAttribute('aria-pressed', 'true');

    const expectRows = async (chip: string, count: number) => {
      await chips.getByRole('button', { name: chip, exact: true }).click();
      await expect(chips.getByRole('button', { name: chip, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.mc-feed__row')).toHaveCount(count);
      await expect(page.getByText('No events of this type yet.')).toHaveCount(0);
    };
    await expectRows('Goals', 3);
    await expectRows('Cards', 2);
    await expectRows('Substitutions', 1);
    await expect(page.locator('.mc-feed__row')).toContainText('Hal Birch');
    await expectRows('VAR', 1);
    await expect(page.locator('.mc-feed__row')).toContainText('VAR Goal Cancelled');
    await expectRows('Penalties', 1);
    await expectRows('All events', 7);
  });

  test('a filter shows only the chips that have events; no events at all says "No match events yet."', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const key = 'tabssparse';
    const { home } = ids(key);
    const sparse = await seedMatch(key, `Sparsehome ${RUN}`, `Sparseaway ${RUN}`, new Date(Date.now() - 40 * 60_000), {
      status: 'live',
      statusDetail: 'First half',
      homeScore: 1,
      awayScore: 0,
      leagueId: LEAGUE_NO_TABLE,
      events: [{ team: { id: home, name: 'x' }, time: '9', type: 'Goal', player: 'Kit Moss' }],
      eventsUpdatedAt: now(),
    });
    await page.goto(url(sparse, '?sub=commentary'));
    const chips = page.getByRole('group', { name: 'Filter events' });
    await expect(chips.getByRole('button')).toHaveText(['All events', 'Goals']);

    const none = await seedMatch('tabsnoevents', `Quiethome ${RUN}`, `Quietaway ${RUN}`, new Date(Date.now() + 4 * HOUR), {
      leagueId: LEAGUE_NO_TABLE,
      events: [],
      eventsUpdatedAt: now(),
    });
    await page.goto(url(none, '?sub=commentary'));
    await expect(page.getByText('No match events yet.')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Filter events' })).toHaveCount(0);
  });

  test('a failed read offers Try again and recovers', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/events$`));
    await page.goto(url(richRef, '?sub=commentary'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Live commentary' })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('H2H', () => {
  test('five meetings, "See more", the record, and the figures worked out from the stored meetings', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?tab=h2h'));
    const meetings = page.locator('section', { has: page.getByRole('heading', { name: 'Head to head', exact: true }) }).locator('.mc-h2h-row');
    await expect(meetings).toHaveCount(5);
    await expect(meetings.first()).toContainText(HOME);
    await expect(meetings.first()).toContainText('2 – 1');
    const more = page.getByRole('button', { name: 'See more head to head meetings' });
    await more.click();
    await expect(meetings).toHaveCount(6);
    await expect(more).toHaveCount(0);

    const tally = page.locator('.mc-h2h-tally li');
    await expect(tally).toHaveText([new RegExp(`3\\s*${HOME} wins`), /2\s*Draws/, new RegExp(`1\\s*${AWAY} wins`)]);
    await expect(page.getByRole('img', { name: `${HOME} wins: 3, Draws: 2, ${AWAY} wins: 1` })).toBeVisible();
    const figure = (label: string) => page.locator('.mc-h2h-figures > div', { has: page.getByText(label, { exact: true }) }).locator('dd');
    await expect(figure('Goals')).toHaveText('8 – 7');
    await expect(figure('Both teams scored')).toHaveText('4');
    await expect(figure('Average goals per meeting')).toHaveText('2.5');
    await expect(figure('Clean sheets')).toHaveText('2 – 1');
    await shot(page, '92h-h2h');
  });

  test('a meeting row opens that match, with a one-step Back to this one', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?tab=h2h'));
    await page.locator('.mc-h2h-row').first().click();
    await expect(page).toHaveURL(new RegExp(`/sports-hub/matches/${richMeetingRef}$`));
    const back = page.getByRole('button', { name: 'Back to the previous page' });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/sports-hub/matches/${richRef}\\?tab=h2h`));
    await expect(page.locator('.mc-h2h-row').first()).toBeVisible();
  });

  test('no stored meetings: "No previous meetings between these two teams yet."', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('tabsnoh2h', `Newhome ${RUN}`, `Newaway ${RUN}`, new Date(Date.now() + 6 * HOUR), {
      leagueId: LEAGUE_NO_TABLE,
      h2h: [],
      h2hUpdatedAt: now(),
    });
    await page.goto(url(ref, '?tab=h2h'));
    await expect(page.getByText('No previous meetings between these two teams yet.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a failed read offers Try again and recovers', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/h2h$`));
    await page.goto(url(richRef, '?tab=h2h'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.mc-h2h-row').first()).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('Standings', () => {
  test('the league table with this match\'s two teams highlighted, no Form column, and no Top scorers block', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?tab=standings'));
    await expect(page.getByRole('heading', { name: 'Standings', exact: true })).toBeVisible();
    const table = page.getByRole('table');
    await expect(table.getByRole('columnheader')).toHaveText(['#', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts']);
    await expect(table.getByRole('row')).toHaveCount(5);

    const homeRow = table.getByRole('row', { name: new RegExp(HOME) });
    await expect(homeRow).toHaveClass(/mc-standings-table__row--highlight/);
    await expect(homeRow.getByRole('cell')).toHaveText(['2', new RegExp(HOME), '20', '12', '4', '4', '40', '25', '15', '40']);
    await expect(table.getByRole('row', { name: new RegExp(AWAY) })).toHaveClass(/mc-standings-table__row--highlight/);
    await expect(table.getByRole('row', { name: /Alpha Rovers/ })).not.toHaveClass(/highlight/);
    // This provider has no recent-form field and no scorers list: neither is shown, not even as a placeholder.
    await expect(page.getByText('Form', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Top scorers')).toHaveCount(0);
    await shot(page, '92h-standings');
  });

  test('a league with no stored table says so; a match with no league says so too', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const noTable = await seedMatch('tabsnotable', `Notablehome ${RUN}`, `Notableaway ${RUN}`, new Date(Date.now() + 3 * HOUR), { leagueId: LEAGUE_NO_TABLE });
    await page.goto(url(noTable, '?tab=standings'));
    await expect(page.getByText(/Standings aren.t available for this league yet\./)).toBeVisible();

    const noLeague = await seedMatch('tabsnoleague', `Noleaguehome ${RUN}`, `Noleagueaway ${RUN}`, new Date(Date.now() + 3 * HOUR), { leagueId: null, leagueName: null });
    await page.goto(url(noLeague, '?tab=standings'));
    await expect(page.getByRole('alert').filter({ hasText: /Standings aren.t available for this match/ })).toContainText(/no league information\./);
    await expect(page.getByRole('alert').filter({ hasText: /Top scorers aren.t available for this match/ })).toBeVisible();
  });

  test('a failed read offers Try again and recovers', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, /\/sports\/standings\?/);
    await page.goto(url(richRef, '?tab=standings'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('table')).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('Video', () => {
  test('a hero clip, category chips that filter, the Verified tag, and links that open in a new tab', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(url(richRef, '?tab=video'));
    await expect(page.getByRole('heading', { name: 'Match highlights' })).toBeVisible();
    const hero = page.getByRole('link', { name: `Play Full highlights ${RUN} (opens in a new tab)` });
    await expect(hero).toHaveAttribute('href', 'https://clips.example.test/embed/v1');
    await expect(hero).toHaveAttribute('target', '_blank');
    await expect(hero).toHaveAttribute('rel', /noreferrer/);

    const chips = page.getByRole('group', { name: 'Filter clips' });
    await expect(chips.getByRole('button')).toHaveText(['All', 'Highlights', 'Goals', 'Post-match']);
    const cards = page.locator('.mc-video-card');
    await expect(cards).toHaveCount(3);
    await expect(cards.filter({ hasText: 'Verified' })).toHaveCount(2);
    await expect(cards.filter({ hasText: `Opening goal ${RUN}` })).not.toContainText('Verified');

    await chips.getByRole('button', { name: 'Goals' }).click();
    await expect(chips.getByRole('button', { name: 'Goals' })).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(`Opening goal ${RUN}`);
    await expect(page.getByRole('link', { name: `Play Opening goal ${RUN} (opens in a new tab)` })).toBeVisible();
    await chips.getByRole('button', { name: 'All' }).click();
    await expect(cards).toHaveCount(3);
    await shot(page, '92h-video');
  });

  test('no clips: "No video clips for this match yet."', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const ref = await seedMatch('tabsnovideo', `Novidhome ${RUN}`, `Novidaway ${RUN}`, new Date(Date.now() - HOUR), {
      status: 'finished',
      statusDetail: 'Finished',
      leagueId: LEAGUE_NO_TABLE,
      highlights: [],
      highlightsUpdatedAt: now(),
    });
    await page.goto(url(ref, '?tab=video'));
    await expect(page.getByText('No video clips for this match yet.')).toBeVisible();
  });

  test('a failed read offers Try again and recovers', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await failOnce(page, new RegExp(`/sports/highlights/${richRef}$`));
    await page.goto(url(richRef, '?tab=video'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await content(page).getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Match highlights' })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe('Loading and reading rules', () => {
  const cases: Array<{ query: string; endpoint: string; label: string }> = [
    { query: '', endpoint: 'events', label: 'Loading match events…' },
    { query: '?sub=stats', endpoint: 'stats', label: 'Loading team statistics…' },
    { query: '?sub=lineups', endpoint: 'lineups', label: 'Loading lineups…' },
    { query: '?sub=momentum', endpoint: 'momentum', label: 'Loading match momentum…' },
    { query: '?sub=commentary', endpoint: 'events', label: 'Loading match events…' },
    { query: '?tab=h2h', endpoint: 'h2h', label: 'Loading head-to-head record…' },
  ];
  for (const c of cases) {
    test(`while ${c.endpoint} is being read (${c.query || 'Summary'}) the tab says "${c.label}"`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      const release = await holdRoute(page, new RegExp(`/sports/matches/${richRef}/${c.endpoint}$`));
      await page.goto(url(richRef, c.query));
      await expect(content(page).locator('.sn-loading').first()).toContainText(c.label);
      release();
      await expect(content(page).locator('.sn-loading')).toHaveCount(0);
    });
  }

  test('while the video list and the table are being read the tabs say so', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const releaseVideo = await holdRoute(page, new RegExp(`/sports/highlights/${richRef}$`));
    await page.goto(url(richRef, '?tab=video'));
    await expect(content(page).locator('.sn-loading')).toContainText('Loading video clips…');
    releaseVideo();
    await expect(page.getByRole('heading', { name: 'Match highlights' })).toBeVisible();

    const releaseTable = await holdRoute(page, /\/sports\/standings\?/);
    await page.goto(url(richRef, '?tab=standings'));
    await expect(content(page).locator('.sn-loading').first()).toContainText('Loading standings…');
    releaseTable();
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('a tab is read only when it is opened, and once for the life of the page', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const seen: string[] = [];
    page.on('request', (r) => {
      const m = new RegExp(`/sports/(?:matches/${richRef}/([a-z0-9-]+)|(highlights|standings))`).exec(r.url());
      if (m) seen.push(m[1] ?? m[2]);
    });
    await page.goto(url(richRef));
    await expect(page.locator('.mc-half').first()).toBeVisible();
    expect(seen.filter((s) => s !== 'events')).toEqual([]);
    // The dev server runs every load effect twice (React StrictMode), so the page's own first read can show twice.
    const eventsAtLoad = seen.filter((s) => s === 'events').length;
    expect(eventsAtLoad).toBeLessThanOrEqual(2);

    await sub(page, 'Statistics').click();
    await expect(page.locator('.mc-compare > li').first()).toBeVisible();
    await sub(page, 'Lineups').click();
    await expect(page.locator('.mc-pitch')).toBeVisible();
    await sub(page, 'Statistics').click();
    await expect(page.locator('.mc-compare > li').first()).toBeVisible();
    expect(seen.filter((s) => s === 'stats')).toHaveLength(1);
    expect(seen.filter((s) => s === 'box-score')).toHaveLength(1);
    expect(seen.filter((s) => s === 'lineups')).toHaveLength(1);
    expect(seen.filter((s) => s === 'events')).toHaveLength(eventsAtLoad);
    await tab(page, 'Video').click();
    await expect(page.getByRole('heading', { name: 'Match highlights' })).toBeVisible();
    expect(seen.filter((s) => s === 'highlights')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
test.describe('390 px', () => {
  test('every tab fits the window; chips, team switch and retry buttons are at least 44 px tall', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const views: Array<{ query: string; ready: () => Locator }> = [
      { query: '', ready: () => page.locator('.mc-half').first() },
      { query: '?sub=stats', ready: () => page.getByRole('heading', { name: 'Player statistics' }) },
      { query: '?sub=lineups', ready: () => page.locator('.mc-pitch') },
      { query: '?sub=momentum', ready: () => page.getByRole('heading', { name: 'Match momentum' }) },
      { query: '?sub=commentary', ready: () => page.getByRole('heading', { name: 'Live commentary' }) },
      { query: '?tab=h2h', ready: () => page.locator('.mc-h2h-row').first() },
      { query: '?tab=standings', ready: () => page.getByRole('table') },
      { query: '?tab=video', ready: () => page.getByRole('heading', { name: 'Match highlights' }) },
    ];
    for (const v of views) {
      await page.goto(url(richRef, v.query));
      await expect(v.ready()).toBeVisible();
      await expectNoSidewaysScroll(page);
      await shot(page, `92h-mobile-${v.query.replace(/[^a-z0-9]/gi, '') || 'summary'}`);
    }

    await page.goto(url(richRef, '?sub=commentary'));
    await expectMinHeight(page.locator('.mc-chip'));
    await page.goto(url(richRef, '?sub=stats'));
    await expectMinHeight(page.locator('.mc-player-toggle button'));
    await page.goto(url(richRef, '?tab=video'));
    await expectMinHeight(page.locator('.mc-chip'));
    await page.goto(url(richRef, '?tab=h2h'));
    await expectMinHeight(page.locator('.mc-h2h-more'));
  });

  test('a failed read shows the message and a Try again button of at least 44 px', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await failOnce(page, new RegExp(`/sports/matches/${richRef}/lineups$`));
    await page.goto(url(richRef, '?sub=lineups'));
    await expect(content(page).getByRole('alert')).toHaveText(LOAD_ERROR);
    await expectMinHeight(content(page).getByRole('button', { name: 'Try again' }));
    await expectNoSidewaysScroll(page);
  });
});
