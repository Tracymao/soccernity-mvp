import { test, type Page } from '@playwright/test';
import { checkBothWidths, darkWebContext } from '../support/dark';
import { visit, type Route } from '../support/dark-routes';
import { webWorld, type WebWorld } from '../support/dark-world';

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
