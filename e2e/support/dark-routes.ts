import { expect, type Page } from '@playwright/test';
import { settle } from './dark';
import type { WebWorld } from './dark-world';

// Pre-launch FX22 (specs 98-c, 98-d and 98-k): the web routes the sweeps open, how one is opened, and what has to be
// true of it before it is checked.

export interface Route {
  name: string;
  path: (world: WebWorld) => string;
  /** The path the browser ends on, when it is not the one asked for. 'any': not asserted (the screen shown is checked). */
  lands?: string | 'any';
  /** The screen is meant to show an error (a dead link, say). */
  errors?: boolean;
  notFound?: boolean;
}

export async function visit(page: Page, route: Route, world: WebWorld): Promise<void> {
  const path = route.path(world);
  await page.goto(path);
  await settle(page);
  if (route.lands !== 'any') {
    const wanted = route.lands ?? new URL(path, 'http://localhost').pathname;
    await expect(page).toHaveURL((url) => url.pathname === wanted);
    await settle(page);
  }
  // A screen stuck on a failed load would pass the colour checks while showing nothing.
  if (!route.errors) {
    await expect.soft(page.getByText(/something went wrong|couldn.t load|could not load/i)).toHaveCount(0);
  }
  if (!route.notFound) await expect.soft(page.getByRole('heading', { name: /can.t find that page/i })).toHaveCount(0);
}

export type Who = 'me' | 'teen' | 'player' | 'pendingMinor' | 'unverified' | 'fresh';

const T = (w: WebWorld) => `/grassroots/tournaments/${w.tournament.id}`;

/** Signed out. A route that needs an account is opened too: what it shows a visitor is checked. */
export const SIGNED_OUT_ROUTES: Route[] = [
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

/** Signed in, as the person the page is for (support/dark-world.ts). */
export const SIGNED_IN_ROUTES: Array<Route & { as: Who }> = [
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
