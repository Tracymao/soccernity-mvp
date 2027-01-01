import { expect, test, type Browser, type Page } from '@playwright/test';
import { checkBothWidths, darkWebContext, settle } from '../support/dark';
import { visit, type Route } from '../support/dark-routes';
import { webWorld, type WebWorld } from '../support/dark-world';
import { loginViaUi } from '../support/helpers';

// Pre-launch FX22: every web route, signed in as fits the page, on a device set to dark, at 1280px and 390px.
// support/dark.ts says what is checked on each screen.

type Who = 'me' | 'teen' | 'player' | 'pendingMinor' | 'unverified' | 'fresh';

let world: WebWorld;
const sessions = new Map<Who, Page>();

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await webWorld();
});

/** One signed-in page per person for the whole file: the refresh cookie is renewed on each load, so it is not copied. */
async function pageFor(browser: Browser, who: Who): Promise<Page> {
  const known = sessions.get(who);
  if (known && !known.isClosed()) return known;
  const page = await (await darkWebContext(browser, 1280)).newPage();
  await loginViaUi(page, world[who].email);
  await expect(page).not.toHaveURL(/\/login/);
  await settle(page);
  sessions.set(who, page);
  return page;
}

const T = (w: WebWorld) => `/grassroots/tournaments/${w.tournament.id}`;

const ROUTES: Array<Route & { as: Who }> = [
  { as: 'me', name: 'home', path: () => '/', lands: '/community' },
  { as: 'me', name: 'sports hub', path: () => '/sports-hub' },
  { as: 'me', name: 'match centre', path: (w) => `/sports-hub/matches/${w.matchRef}` },
  { as: 'me', name: 'blog', path: () => '/blog' },
  { as: 'me', name: 'article', path: (w) => `/blog/${w.articleId}` },
  { as: 'me', name: 'scouting', path: () => '/scouting' },
  { as: 'me', name: 'academy', path: () => '/academy' },
  { as: 'me', name: 'contact', path: () => '/contact' },
  { as: 'me', name: 'page not found', path: () => '/no-such-page', notFound: true },
  { as: 'me', name: 'community', path: () => '/community' },
  { as: 'me', name: 'post', path: (w) => `/posts/${w.postId}` },
  { as: 'me', name: 'search', path: () => '/search?q=weekend' },
  { as: 'me', name: 'competitions', path: () => '/competitions' },
  { as: 'me', name: 'competition', path: (w) => `/competitions/${w.prediction.id}` },
  { as: 'me', name: 'predict', path: (w) => `/competitions/${w.prediction.id}/predict` },
  { as: 'me', name: 'prediction entry', path: (w) => `/competitions/${w.prediction.id}/entries/${w.prediction.entryId}` },
  { as: 'me', name: 'enter competition', path: (w) => `/competitions/${w.creativeOpenId}/enter` },
  { as: 'me', name: 'competition vote', path: (w) => `/competitions/${w.votingId}/vote` },
  { as: 'me', name: 'banter', path: () => '/banter' },
  { as: 'me', name: 'banter room', path: (w) => `/banter/${w.roomId}` },
  { as: 'me', name: 'messages', path: () => '/messages', lands: 'any' },
  { as: 'me', name: 'new message', path: () => '/messages/new' },
  { as: 'me', name: 'conversation', path: (w) => `/messages/${w.conversationId}` },
  { as: 'me', name: 'clubs', path: () => '/clubs' },
  { as: 'me', name: 'club', path: (w) => `/clubs/${w.clubId}` },
  { as: 'me', name: 'grassroots', path: () => '/grassroots' },
  { as: 'me', name: 'register a team', path: () => '/grassroots/register' },
  { as: 'me', name: 'team', path: (w) => `/grassroots/${w.teamId}` },
  { as: 'me', name: 'new fixture', path: (w) => `/grassroots/${w.teamId}/fixtures/new` },
  { as: 'me', name: 'fixture', path: (w) => `/grassroots/fixtures/${w.fixtureId}` },
  { as: 'me', name: 'tournaments', path: () => '/grassroots/tournaments' },
  { as: 'me', name: 'tournament', path: (w) => T(w) },
  { as: 'me', name: 'tournament area', path: (w) => `${T(w)}/areas/${w.tournament.areaId}` },
  { as: 'me', name: 'tournament fixtures', path: (w) => `${T(w)}/fixtures` },
  { as: 'me', name: 'tournament results', path: (w) => `${T(w)}/results` },
  { as: 'me', name: 'tournament tables', path: (w) => `${T(w)}/tables` },
  { as: 'me', name: 'tournament bracket', path: (w) => `${T(w)}/bracket` },
  { as: 'me', name: 'tournament match', path: (w) => `${T(w)}/matches/${w.tournament.matchId}` },
  { as: 'me', name: 'enter a team', path: (w) => `/grassroots/tournaments/${w.tournament.openId}/enter` },
  { as: 'me', name: 'add players', path: (w) => `/grassroots/tournaments/entries/${w.tournament.entryId}/players/add` },
  { as: 'player', name: 'my tournaments', path: () => '/grassroots/my-tournaments' },
  { as: 'player', name: 'proof of age', path: (w) => `/grassroots/my-tournaments/${w.tournament.playerId}/age-proof` },
  { as: 'player', name: 'player consent', path: (w) => `/grassroots/my-tournaments/${w.tournament.playerId}/consent` },
  { as: 'me', name: 'groups', path: () => '/groups' },
  { as: 'me', name: 'new group', path: () => '/groups/new' },
  { as: 'me', name: 'group', path: (w) => `/groups/${w.groupId}` },
  { as: 'me', name: 'leaderboard', path: () => '/leaderboard' },
  { as: 'me', name: 'contest', path: () => '/contest' },
  { as: 'me', name: 'contest voting', path: () => '/contest/voting', lands: 'any' },
  { as: 'me', name: 'past contests', path: () => '/contest/past' },
  { as: 'me', name: 'past contest', path: (w) => `/contest/past/${w.pastCycleId}` },
  { as: 'me', name: 'report', path: () => '/report', lands: 'any' },
  { as: 'me', name: 'profile', path: () => '/profile' },
  { as: 'me', name: "another person's profile", path: (w) => `/users/${w.friend.userId}` },
  { as: 'me', name: 'notifications', path: () => '/notifications' },
  { as: 'teen', name: 'follow requests', path: () => '/follow-requests' },
  { as: 'me', name: 'feature on home', path: (w) => `/feature-on-home/${w.postId}`, lands: 'any' },
  { as: 'me', name: 'settings', path: () => '/settings', lands: 'any' },
  { as: 'me', name: 'settings menu', path: () => '/settings/menu', lands: 'any' },
  { as: 'me', name: 'account', path: () => '/settings/account' },
  { as: 'me', name: 'change password', path: () => '/settings/account/change-password' },
  { as: 'me', name: 'account information', path: () => '/settings/account/information' },
  { as: 'me', name: 'change email', path: () => '/settings/account/information/change-email' },
  { as: 'me', name: 'deactivate account', path: () => '/settings/account/deactivate' },
  { as: 'me', name: 'delete account', path: () => '/settings/account/delete' },
  { as: 'me', name: 'old deactivate address', path: () => '/settings/deactivate', lands: '/settings/account/deactivate' },
  { as: 'me', name: 'old delete address', path: () => '/settings/delete-account', lands: '/settings/account/delete' },
  { as: 'me', name: 'club representation', path: () => '/settings/account/club-representation', lands: 'any' },
  { as: 'me', name: 'privacy settings', path: () => '/settings/privacy' },
  { as: 'me', name: 'blocked accounts', path: () => '/settings/privacy/blocked' },
  { as: 'me', name: 'direct message settings', path: () => '/settings/privacy/direct-messages' },
  { as: 'me', name: 'your posts settings', path: () => '/settings/privacy/your-posts' },
  { as: 'me', name: 'download data', path: () => '/settings/privacy/download-data' },
  { as: 'me', name: 'security', path: () => '/settings/security' },
  { as: 'me', name: 'two factor', path: () => '/settings/security/two-factor' },
  { as: 'me', name: 'notification settings', path: () => '/settings/notifications' },
  { as: 'me', name: 'notification filters', path: () => '/settings/notifications/filters' },
  { as: 'me', name: 'push settings', path: () => '/settings/notifications/push' },
  { as: 'me', name: 'email settings', path: () => '/settings/notifications/email' },
  { as: 'me', name: 'muted accounts', path: () => '/settings/notifications/muted-accounts' },
  { as: 'me', name: 'display', path: () => '/settings/display' },
  { as: 'me', name: 'accessibility', path: () => '/settings/display/accessibility' },
  { as: 'me', name: 'density', path: () => '/settings/display/density' },
  { as: 'me', name: 'language', path: () => '/settings/display/language' },
  { as: 'me', name: 'data usage', path: () => '/settings/display/data-usage' },
  { as: 'me', name: 'verify email, bad link', path: () => '/verify-email?token=not-a-link', errors: true },
  { as: 'me', name: 'terms', path: () => '/terms' },
  { as: 'me', name: 'privacy policy', path: () => '/privacy' },
  { as: 'pendingMinor', name: 'waiting for a guardian', path: () => '/guardian-consent' },
  { as: 'pendingMinor', name: 'change guardian email', path: () => '/guardian-consent/change-email' },
  { as: 'unverified', name: 'verify your email', path: () => '/verify-email/prompt' },
  { as: 'fresh', name: 'create profile', path: () => '/create-profile' },
  { as: 'fresh', name: 'choose clubs', path: () => '/signup/clubs', lands: 'any' },
  { as: 'fresh', name: 'continue', path: () => '/continue', lands: 'any' },
];

for (const route of ROUTES) {
  test(`signed in (${route.as}), dark: ${route.name}`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser, route.as);
    await checkBothWidths(page, testInfo, `${route.as} ${route.name}`, { open: () => visit(page, route, world) });
  });
}
