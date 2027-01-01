import { expect, test, type Page } from '@playwright/test';
import { checkBothWidths, darkWebContext } from '../support/dark';
import { visit, type Route } from '../support/dark-routes';
import { webWorld, type WebWorld } from '../support/dark-world';
import { URLS } from '../support/stack';

// Pre-launch FX22: every web route, signed out, on a device set to dark, at 1280px and 390px. support/dark.ts says what
// is checked on each screen. A route that needs an account is opened too: what it shows a signed-out visitor is checked.

let world: WebWorld;

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await webWorld();
});

const T = (w: WebWorld) => `/grassroots/tournaments/${w.tournament.id}`;

const ROUTES: Route[] = [
  { name: 'home', path: () => '/' },
  { name: 'sports hub', path: () => '/sports-hub' },
  { name: 'match centre', path: (w) => `/sports-hub/matches/${w.matchRef}` },
  { name: 'blog', path: () => '/blog' },
  { name: 'article', path: (w) => `/blog/${w.articleId}` },
  { name: 'scouting', path: () => '/scouting' },
  { name: 'academy', path: () => '/academy' },
  { name: 'contact', path: () => '/contact' },
  { name: 'page not found', path: () => '/no-such-page', notFound: true },
  { name: 'log in', path: () => '/login' },
  { name: 'sign up', path: () => '/signup' },
  { name: 'forgot password', path: () => '/forgot-password' },
  { name: 'reset password', path: (w) => w.links.reset },
  { name: 'reset password, bad link', path: () => '/reset-password?token=not-a-link', errors: true },
  { name: 'inactive account', path: () => '/account/inactive', lands: 'any' },
  { name: 'verify email', path: (w) => w.links.verify, errors: true },
  { name: 'verify email, bad link', path: () => '/verify-email?token=not-a-link', errors: true },
  { name: 'guardian consent', path: (w) => w.links.guardianConfirm },
  { name: 'guardian withdraw', path: () => '/guardian-consent/withdraw' },
  { name: 'guardian reinstate', path: () => '/guardian-consent/reinstate' },
  { name: 'guardian feature, bad link', path: () => '/guardian-consent/feature?token=not-a-link', errors: true },
  { name: 'guardian team', path: (w) => w.links.guardianTeam },
  { name: 'guardian tournament', path: (w) => w.links.guardianTournament },
  { name: 'guardian tournament withdraw', path: () => '/guardian-consent/tournament/withdraw', errors: true },
  { name: 'two factor recovery, confirm', path: () => '/two-factor-recovery/confirm?token=not-a-link', errors: true },
  { name: 'two factor recovery, cancel', path: () => '/two-factor-recovery/cancel?token=not-a-link', errors: true },
  { name: 'two factor recovery, guardian', path: () => '/two-factor-recovery/guardian?token=not-a-link', errors: true },
  { name: 'email change, bad link', path: () => '/email-change/confirm?token=not-a-link', errors: true },
  { name: 'invitation opt out, bad link', path: () => '/invitations/opt-out?token=not-a-link', errors: true },
  { name: 'terms', path: () => '/terms' },
  { name: 'privacy', path: () => '/privacy' },
  { name: 'community', path: () => '/community', lands: 'any' },
  { name: 'post', path: (w) => `/posts/${w.postId}`, lands: 'any' },
  { name: 'search', path: () => '/search?q=weekend', lands: 'any' },
  { name: 'competitions', path: () => '/competitions', lands: 'any' },
  { name: 'competition', path: (w) => `/competitions/${w.prediction.id}`, lands: 'any' },
  { name: 'banter', path: () => '/banter', lands: 'any' },
  { name: 'banter room', path: (w) => `/banter/${w.roomId}`, lands: 'any' },
  { name: 'messages', path: () => '/messages', lands: 'any' },
  { name: 'clubs', path: () => '/clubs', lands: 'any' },
  { name: 'club', path: (w) => `/clubs/${w.clubId}`, lands: 'any' },
  { name: 'grassroots', path: () => '/grassroots', lands: 'any' },
  { name: 'team', path: (w) => `/grassroots/${w.teamId}`, lands: 'any' },
  { name: 'fixture', path: (w) => `/grassroots/fixtures/${w.fixtureId}`, lands: 'any' },
  { name: 'tournaments', path: () => '/grassroots/tournaments', lands: 'any' },
  { name: 'tournament', path: (w) => T(w), lands: 'any' },
  { name: 'tournament area', path: (w) => `${T(w)}/areas/${w.tournament.areaId}`, lands: 'any' },
  { name: 'tournament fixtures', path: (w) => `${T(w)}/fixtures`, lands: 'any' },
  { name: 'tournament results', path: (w) => `${T(w)}/results`, lands: 'any' },
  { name: 'tournament tables', path: (w) => `${T(w)}/tables`, lands: 'any' },
  { name: 'tournament bracket', path: (w) => `${T(w)}/bracket`, lands: 'any' },
  { name: 'tournament match', path: (w) => `${T(w)}/matches/${w.tournament.matchId}`, lands: 'any' },
  { name: 'groups', path: () => '/groups', lands: 'any' },
  { name: 'group', path: (w) => `/groups/${w.groupId}`, lands: 'any' },
  { name: 'leaderboard', path: () => '/leaderboard', lands: 'any' },
  { name: 'contest', path: () => '/contest', lands: 'any' },
  { name: 'contest voting', path: () => '/contest/voting', lands: 'any' },
  { name: 'past contests', path: () => '/contest/past', lands: 'any' },
  { name: 'past contest', path: (w) => `/contest/past/${w.pastCycleId}`, lands: 'any' },
  { name: 'report', path: () => '/report', lands: 'any' },
  { name: 'profile', path: () => '/profile', lands: 'any' },
  { name: "another person's profile", path: (w) => `/users/${w.friend.userId}`, lands: 'any' },
  { name: 'notifications', path: () => '/notifications', lands: 'any' },
  { name: 'settings', path: () => '/settings', lands: 'any' },
];

for (const route of ROUTES) {
  test(`signed out, dark: ${route.name}`, async ({ browser }, testInfo) => {
    const context = await darkWebContext(browser, 1280);
    const page: Page = await context.newPage();
    await checkBothWidths(page, testInfo, `signed out ${route.name}`, { open: () => visit(page, route, world) });
    await context.close();
  });
}

// ---- Terms and Privacy (Decision Log #1054, #1057) ----------------------------------------------------------------

/** Text meant for the team, none of which the public pages show. */
const INTERNAL = [/\[v0\./, /\*\*/, /<!--/, /Decision Log/, /Build Plan/, /Log Book/, /DPIA/, /Part C/, /founder/i, /#\d{2,4}\b/, /\bB-\d{2,4}\b/, /not yet built/i];

for (const path of ['/terms', '/privacy']) {
  test(`${path}: no internal change note or stray ** is shown; [PROPOSAL] and [OPEN] stay`, async ({ browser }) => {
    const context = await darkWebContext(browser, 1280);
    const page = await context.newPage();
    await page.goto(path);
    const legal = page.locator('main.legal-page');
    await expect(legal.getByRole('note')).toContainText('Draft, not approved.');
    const text = await legal.innerText();
    for (const pattern of INTERNAL) expect.soft(text, `${path} shows ${pattern}`).not.toMatch(pattern);
    // "counsel" appears only in the draft warning.
    const warning = await legal.getByRole('note').innerText();
    expect.soft(text.replace(warning, ''), `${path}: "counsel" outside the warning`).not.toMatch(/counsel/i);
    expect.soft(text, `${path}: [PROPOSAL] markers`).toContain('[PROPOSAL]');
    expect.soft(text, `${path}: [OPEN] markers`).toContain('[OPEN');
    await context.close();
  });

  test(`${path}: the draft warning scrolls away on a phone and stays at the top on larger screens, solid in both themes`, async ({
    browser,
  }) => {
    for (const scheme of ['dark', 'light'] as const) {
      const context = await browser.newContext({ baseURL: URLS.web, colorScheme: scheme });
      const page = await context.newPage();
      for (const [width, height, stays] of [[390, 844, false], [844, 390, false], [768, 1024, true], [1440, 900, true]] as const) {
        await page.setViewportSize({ width, height });
        await page.goto(path);
        const banner = page.locator('.legal-banner');
        await expect(banner).toBeVisible();
        await page.mouse.wheel(0, 3000);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1500);
        const box = (await banner.boundingBox())!;
        if (stays) expect.soft(box.y + box.height, `${scheme} ${width}x${height}: still on screen`).toBeGreaterThan(0);
        else expect.soft(box.y + box.height, `${scheme} ${width}x${height}: scrolled away`).toBeLessThanOrEqual(0);
        // Laid on the page colour, so the text behind a stuck warning does not show through.
        await expect.soft(banner).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      }
      await context.close();
    }
  });
}
