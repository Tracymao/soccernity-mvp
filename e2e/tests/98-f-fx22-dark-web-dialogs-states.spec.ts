import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { checkBothWidths, checkDark, darkWebContext, heightFor, settle } from '../support/dark';
import { webWorld, type WebWorld } from '../support/dark-world';
import { loginViaUi, verifiedAccount, type Verified } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import { CORS_HEADERS, RUN, seedMatch } from '../support/q5-community';
import { URLS } from '../support/stack';

// Pre-launch FX22: the web's main dialogs, menus, confirmations, error and empty states on a device set to dark, with
// the same checks as the route sweep (support/dark.ts), and the selected toggles and tabs: green like a main button
// (Decision Log #1054), underline tabs unchanged.

const GREEN = 'rgb(123, 185, 41)';
const NAVY = 'rgb(40, 46, 101)';

let world: WebWorld;
let empty: Verified;
let richRef = '';
const sessions = new Map<string, Page>();

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await webWorld();
  empty = await verifiedAccount('dkempty', 30);
  const stamp = new Date();
  const home = { id: `dk-home-${RUN}`, name: 'Hartley Town' };
  const away = { id: `dk-away-${RUN}`, name: 'Brook United' };
  const player = (id: string, name: string) => ({
    id,
    name,
    position: 'FW',
    isSubstitute: false,
    minutesPlayed: 90,
    matchRating: '7.4',
    statistics: { goalsScored: 1, shotsTotal: 3, expectedGoals: 0.5 },
  });
  richRef = await seedMatch('darkrich', home.name, away.name, new Date(Date.now() - 3 * 3_600_000), {
    status: 'finished',
    statusDetail: 'Finished',
    homeScore: 1,
    awayScore: 1,
    score: '1 - 1',
    homeTeamId: home.id,
    awayTeamId: away.id,
    events: [
      { team: home, time: '12', type: 'Goal', player: 'Ari Vex' },
      { team: away, time: '38', type: 'Yellow Card', player: 'Cy Dun' },
    ],
    eventsUpdatedAt: stamp,
    boxScore: [
      { team: home, players: [player('p1', 'Ari Vex')] },
      { team: away, players: [player('q1', 'Cy Dun')] },
    ],
    boxScoreUpdatedAt: stamp,
  });
});

async function pageFor(browser: Browser, who: Verified): Promise<Page> {
  const known = sessions.get(who.email);
  if (known && !known.isClosed()) return known;
  const page = await (await darkWebContext(browser, 1280)).newPage();
  await loginViaUi(page, who.email);
  await expect(page).not.toHaveURL(/\/login/);
  await settle(page);
  sessions.set(who.email, page);
  return page;
}

async function width(page: Page, w: 1280 | 390): Promise<void> {
  await page.setViewportSize({ width: w, height: heightFor(w) });
}

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await settle(page);
}

// ---- dialogs, menus and confirmations -----------------------------------------------------------------------------

interface Overlay {
  name: string;
  path: (w: WebWorld) => string;
  /** Opens it and answers the element to be checked. */
  show: (page: Page) => Promise<Locator>;
  widths?: Array<1280 | 390>;
  /** Opened by a visitor with no account. */
  signedOut?: boolean;
  /** The menu closes when the window changes size. */
  keepViewport?: boolean;
}

const menuDialog = (page: Page, trigger: Locator, result: Locator) => async () => {
  await trigger.click();
  await expect(result).toBeVisible();
  return result;
};

const OVERLAYS: Overlay[] = [
  {
    name: 'account menu',
    path: () => '/',
    widths: [1280],
    show: (p) => menuDialog(p, p.getByRole('button', { name: 'Account menu' }), p.getByRole('navigation', { name: 'Account' }))(),
  },
  {
    name: 'navigation drawer',
    path: () => '/',
    widths: [390],
    // Signed in, a phone opens the drawer from the picture button.
    show: (p) => menuDialog(p, p.getByRole('button', { name: /^Account menu/ }), p.getByRole('dialog', { name: 'Navigation' }))(),
  },
  {
    name: 'navigation drawer, signed out',
    path: () => '/',
    widths: [390],
    signedOut: true,
    show: (p) => menuDialog(p, p.getByRole('button', { name: 'Open menu' }), p.getByRole('dialog', { name: 'Navigation' }))(),
  },
  {
    name: 'own post menu',
    path: (w) => `/posts/${w.postId}`,
    show: (p) => menuDialog(p, p.locator('main [aria-haspopup="menu"]').first(), p.getByRole('menu').first())(),
  },
  {
    name: 'delete post confirmation',
    path: (w) => `/posts/${w.postId}`,
    show: async (p) => {
      await p.locator('main [aria-haspopup="menu"]').first().click();
      await p.getByRole('menuitem', { name: 'Delete post' }).click();
      const dialog = p.getByRole('alertdialog', { name: 'Confirm delete post' });
      await expect(dialog).toBeVisible();
      return dialog;
    },
  },
  {
    name: 'report a user',
    path: (w) => `/users/${w.friend.userId}`,
    show: async (p) => {
      await p.getByRole('button', { name: /More options/i }).click();
      await p.getByRole('menuitem', { name: 'Report user' }).click();
      const dialog = p.getByRole('dialog').last();
      await expect(dialog).toBeVisible();
      return dialog;
    },
  },
  {
    name: 'block a user',
    path: (w) => `/users/${w.friend.userId}`,
    show: async (p) => {
      await p.getByRole('button', { name: /More options/i }).click();
      await p.getByRole('menuitem', { name: /^Block / }).click();
      const dialog = p.getByRole('dialog', { name: /^Block .*\?$/ });
      await expect(dialog).toBeVisible();
      return dialog;
    },
  },
  {
    name: 'edit profile',
    path: () => '/profile?edit=1',
    show: async (p) => {
      const dialog = p.locator('.edit-profile-modal');
      await expect(dialog).toBeVisible();
      return dialog;
    },
  },
  {
    name: 'crop a cover photo',
    path: () => '/profile?edit=1',
    show: async (p) => {
      await p.getByTestId('profile-image-cover-input').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: pngOfWidth(1200) });
      const dialog = p.getByRole('dialog').last();
      await expect(dialog.getByRole('button', { name: /cancel/i })).toBeVisible();
      return dialog;
    },
  },
  {
    name: 'competition rules',
    path: (w) => `/competitions/${w.prediction.id}`,
    show: (p) => menuDialog(p, p.locator('.competition-link--button'), p.getByRole('dialog'))(),
  },
  {
    name: 'contest rules',
    path: () => '/contest',
    show: (p) => menuDialog(p, p.getByRole('button', { name: /Contest rules/ }), p.getByRole('dialog'))(),
  },
  {
    name: 'message options',
    keepViewport: true,
    path: (w) => `/messages/${w.conversationId}`,
    show: (p) => menuDialog(p, p.getByRole('button', { name: 'Message options' }).first(), p.getByRole('menu').first())(),
  },
  {
    name: 'delete message confirmation',
    path: (w) => `/messages/${w.conversationId}`,
    show: async (p) => {
      // The signed-in person's own message is the first of the two.
      await p.getByRole('button', { name: 'Message options' }).first().click();
      await p.getByRole('menuitem', { name: /^Delete/ }).first().click();
      const dialog = p.getByRole('dialog');
      await expect(dialog).toBeVisible();
      return dialog;
    },
  },
  {
    name: 'conversation options',
    keepViewport: true,
    path: (w) => `/messages/${w.conversationId}`,
    show: (p) => menuDialog(p, p.getByRole('button', { name: 'Conversation options' }), p.getByRole('menu').first())(),
  },
  {
    name: 'create a room',
    path: () => '/banter',
    show: (p) => menuDialog(p, p.getByRole('button', { name: 'Create a room' }).first(), p.getByRole('dialog'))(),
  },
  {
    name: 'room menu',
    path: (w) => `/banter/${w.roomId}`,
    show: (p) => menuDialog(p, p.getByRole('button', { name: 'Room menu' }), p.getByRole('menu'))(),
  },
  {
    name: 'unblock confirmation',
    path: () => '/settings/privacy/blocked',
    show: (p) => menuDialog(p, p.getByRole('button', { name: /^Unblock / }).first(), p.getByRole('dialog'))(),
  },
  {
    name: 'club search list',
    path: () => '/leaderboard',
    widths: [1280],
    show: (p) => menuDialog(p, p.getByRole('combobox', { name: /club/i }), p.getByRole('listbox', { name: 'Clubs' }))(),
  },
];

for (const overlay of OVERLAYS) {
  test(`dark dialog or menu: ${overlay.name}`, async ({ browser }, testInfo) => {
    const visitor = overlay.signedOut ? await darkWebContext(browser, 390) : null;
    const page = visitor ? await visitor.newPage() : await pageFor(browser, world.me);
    for (const w of overlay.widths ?? [1280, 390]) {
      await width(page, w);
      await open(page, overlay.path(world));
      const scope = await overlay.show(page);
      await checkDark(page, testInfo, `web dialog ${overlay.name}`, { scope, keepViewport: overlay.keepViewport });
    }
    await visitor?.close();
  });
}

// ---- empty states -----------------------------------------------------------------------------------------------

const EMPTY: Array<[string, string]> = [
  ['notifications', '/notifications'],
  ['messages', '/messages'],
  ['my tournaments', '/grassroots/my-tournaments'],
  ['blocked accounts', '/settings/privacy/blocked'],
  ['muted accounts', '/settings/notifications/muted-accounts'],
  ['follow requests', '/follow-requests'],
  ['search with no results', '/search?q=zzzqqqxxx'],
  ['own profile with no posts', '/profile'],
];

for (const [name, path] of EMPTY) {
  test(`dark empty state: ${name}`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser, empty);
    await checkBothWidths(page, testInfo, `web empty ${name}`, { open: () => open(page, path) });
  });
}

// ---- error states -----------------------------------------------------------------------------------------------

const FAILING: Array<[string, (w: WebWorld) => string]> = [
  ['home', () => '/'],
  ['community', () => '/community'],
  ['notifications', () => '/notifications'],
  ['competitions', () => '/competitions'],
  ['leaderboard', () => '/leaderboard'],
  ['contest', () => '/contest'],
  ['banter', () => '/banter'],
  ['messages', () => '/messages'],
  ['grassroots', () => '/grassroots'],
  ['tournament', (w) => `/grassroots/tournaments/${w.tournament.id}`],
  ['blog', () => '/blog'],
  ['sports hub', () => '/sports-hub'],
];

for (const [name, path] of FAILING) {
  test(`dark error state: ${name} when the server fails`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser, world.me);
    // Sign-in, the session and the account itself still answer, so the screen's own failure is what is shown.
    const failing = (url: URL) => url.href.startsWith(URLS.api) && !/^\/(auth|users\/me)/.test(url.pathname);
    await page.route(failing, (route) =>
      route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 500, headers: CORS_HEADERS, body: '{}' }),
    );
    try {
      await checkBothWidths(page, testInfo, `web error ${name}`, { open: () => open(page, path(world)) });
    } finally {
      await page.unroute(failing);
    }
  });
}

test('dark error state: a wrong password, an empty contact form and an empty sign-up', async ({ browser }, testInfo) => {
  const context = await darkWebContext(browser, 1280);
  const page = await context.newPage();
  await checkBothWidths(page, testInfo, 'web error wrong password', {
    open: async () => {
      await loginViaUi(page, world.me.email, 'Not-the-right-pass-1');
      await expect(page.locator('.sn-login__error')).toBeVisible();
    },
  });
  await checkBothWidths(page, testInfo, 'web error contact form', {
    open: async () => {
      await open(page, '/contact');
      await page.getByRole('button', { name: 'Submit' }).click();
    },
  });
  await checkBothWidths(page, testInfo, 'web error sign up', {
    open: async () => {
      await open(page, '/signup');
      await page.getByRole('button', { name: /continue|create account/i }).first().click();
    },
  });
  await context.close();
});

// ---- selected toggles and tabs -----------------------------------------------------------------------------------

async function green(control: Locator, what: string): Promise<void> {
  await expect(control, what).toBeVisible();
  await expect.soft(control, `${what}: filled green like a main button`).toHaveCSS('background-color', GREEN);
  await expect.soft(control, `${what}: navy text`).toHaveCSS('color', NAVY);
}

interface Toggle {
  name: string;
  path: (w: WebWorld) => string;
  select?: (page: Page) => Promise<void>;
  control: (page: Page) => Locator;
  widths?: Array<1280 | 390>;
  signedOut?: boolean;
}

const TOGGLES: Toggle[] = [
  // Signed in, "/" goes to the feed (Decision Log #152), so the marketing home is the visitor's.
  { name: 'home league tab', path: () => '/', signedOut: true, control: (p) => p.locator('.home-hero-tab--active') },
  {
    name: 'Bants filter chip',
    path: () => '/banter',
    select: async (p) => {
      await p.getByRole('button', { name: /^Filter/ }).first().click();
    },
    control: (p) => p.locator('.banter-filter__chip--active').first(),
  },
  { name: 'blog category tab', path: () => '/blog', control: (p) => p.locator('.blog-tab--active') },
  { name: 'group type control', path: () => '/groups/new', control: (p) => p.locator('.groups-segmented__option--selected').first() },
  {
    name: 'grassroots segmented control',
    path: (w) => `/grassroots/${w.teamId}/fixtures/new`,
    control: (p) => p.locator('.grassroots-segmented__option--selected').first(),
  },
  { name: 'leaderboard segment', path: () => '/leaderboard', control: (p) => p.locator('.lb-segment--active').first() },
  { name: 'Light, Dark, System', path: () => '/settings/display/accessibility', control: (p) => p.locator('.theme-choice__option input:checked + span') },
  {
    name: 'suggested Following button',
    path: () => '/community',
    // The suggestions sit in the side column, which a phone does not have.
    widths: [1280],
    select: async (p) => {
      await p.locator('.suggested-card__follow:not(.suggested-card__follow--following)').first().click();
    },
    control: (p) => p.locator('.suggested-card__follow--following').first(),
  },
  {
    name: 'kickoff Alert on bell',
    path: (w) => `/sports-hub/matches/${w.matchRef}`,
    select: async (p) => {
      const off = p.locator('.ka:not(.ka--on)').first();
      if (await p.locator('.ka--on').count()) return;
      await off.click();
    },
    control: (p) => p.locator('.ka--on').first(),
  },
  {
    name: 'contest Voted button',
    path: (w) => `/competitions/${w.votingId}/vote`,
    select: async (p) => {
      if (await p.locator('.vote-toggle__button--on').count()) return;
      await p.locator('.vote-toggle__button').first().click();
    },
    control: (p) => p.locator('.vote-toggle__button--on').first(),
  },
  { name: 'Match Centre commentary chip', path: () => `/sports-hub/matches/${richRef}?sub=commentary`, control: (p) => p.locator('.mc-chip[aria-pressed="true"]') },
  {
    name: 'Match Centre player toggle',
    path: () => `/sports-hub/matches/${richRef}?sub=stats`,
    control: (p) => p.getByRole('group', { name: 'Team' }).locator('[aria-pressed="true"]'),
  },
];

for (const toggle of TOGGLES) {
  test(`dark selected state: ${toggle.name}`, async ({ browser }, testInfo) => {
    const visitor = toggle.signedOut ? await darkWebContext(browser, 1280) : null;
    const page = visitor ? await visitor.newPage() : await pageFor(browser, world.me);
    for (const w of toggle.widths ?? ([1280, 390] as const)) {
      await width(page, w);
      await open(page, toggle.path(world));
      await toggle.select?.(page);
      await green(toggle.control(page), `${toggle.name} at ${w}px`);
      await checkDark(page, testInfo, `web selected ${toggle.name}`);
    }
    await visitor?.close();
  });
}

test('dark selected state: the search chip on a phone, and the Bants topic chips', async ({ browser }, testInfo) => {
  const page = await pageFor(browser, world.me);
  await width(page, 390);
  await open(page, '/search?q=weekend');
  await green(page.locator('[class*="chip"][class*="active"], [class*="chip"][aria-selected="true"], [class*="chip"][aria-pressed="true"]').first(), 'search chip');
  await checkDark(page, testInfo, 'web selected search chip');

  await open(page, `/banter/${world.roomId}`);
  await page.locator('.banter-room-topic-add').click();
  const chip = page.locator('.banter-topics-pick__chip').first();
  await chip.click();
  await green(page.locator('.banter-topics-pick__chip--on').first(), 'Bants topic chip');
  await checkDark(page, testInfo, 'web selected topic chip', { scope: page.getByRole('dialog').last() });
});

test('dark: underline tabs are unchanged (not filled green)', async ({ browser }, testInfo) => {
  const page = await pageFor(browser, world.me);
  await width(page, 1280);
  await open(page, '/profile');
  const tab = page.locator('.profile-tab--active');
  await expect(tab).toBeVisible();
  await expect(tab).not.toHaveCSS('background-color', GREEN);
  await checkDark(page, testInfo, 'web underline tabs');
});


test.afterAll(async () => {
  for (const page of sessions.values()) await page.context().close().catch(() => undefined);
  sessions.clear();
});
