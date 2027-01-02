import { expect, test, type Browser, type Page } from '@playwright/test';
import { checkBothWidths, darkAdminPage, settle } from '../support/dark';
import { adminWorld, type AdminWorld } from '../support/dark-admin-world';

// Pre-launch FX22: every Admin Console route on a device set to dark, at 1280px and 390px, signed out and signed in.
// The super admin (child-safety vetted) opens every route; each other role opens its own first screen and one screen it
// may not open. support/dark.ts says what is checked on each screen.

type Role = keyof AdminWorld['staff'] | 'none';

interface Route {
  name: string;
  path: (w: AdminWorld) => string;
  as: Role;
  /** 'any': the screen shown is checked, whatever the address ends as. */
  lands?: 'any' | string;
  /** The screen is meant to show an error or a refusal. */
  errors?: boolean;
}

let world: AdminWorld;
const sessions = new Map<Role, Page>();

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await adminWorld();
});

test.afterAll(async () => {
  for (const page of sessions.values()) await page.context().close();
  sessions.clear();
});

async function pageFor(browser: Browser, role: Role): Promise<Page> {
  const known = sessions.get(role);
  if (known && !known.isClosed()) return known;
  const page = await darkAdminPage(browser, role === 'none' ? null : world.staff[role], 1280);
  sessions.set(role, page);
  return page;
}

const T = (w: AdminWorld) => `/tournaments/${w.web.tournament.id}`;
const M = (w: AdminWorld) => `${T(w)}/matches/${w.web.tournament.matchId}`;
const NONE = '00000000-0000-4000-8000-0000000000a1';

const ROUTES: Route[] = [
  { as: 'none', name: 'log in', path: () => '/login' },
  { as: 'none', name: 'reset password, bad link', path: () => '/reset-password?token=not-a-link', errors: true },
  { as: 'none', name: 'reset password, no link', path: () => '/reset-password', errors: true, lands: 'any' },

  { as: 'superadmin', name: 'index', path: () => '/', lands: '/dashboard' },
  { as: 'superadmin', name: 'dashboard', path: () => '/dashboard' },
  { as: 'superadmin', name: 'talents', path: () => '/talents' },
  { as: 'superadmin', name: 'talents week', path: (w) => `/talents/${w.talentWeek}` },
  { as: 'superadmin', name: 'articles', path: () => '/articles' },
  { as: 'superadmin', name: 'new article', path: () => '/articles/new' },
  { as: 'superadmin', name: 'users', path: () => '/users' },
  { as: 'superadmin', name: 'invite', path: () => '/users/invite' },
  { as: 'superadmin', name: 'invitations', path: () => '/users/invitations' },
  { as: 'superadmin', name: 'incorrect details reports', path: () => '/users/incorrect-details-reports' },
  { as: 'superadmin', name: 'dob correction requests', path: () => '/users/dob-correction-requests' },
  { as: 'superadmin', name: 'user', path: (w) => `/users/${w.userId}` },
  { as: 'superadmin', name: 'correct date of birth', path: (w) => `/users/${w.dobUserId}/dob-correction` },
  { as: 'superadmin', name: 'moderation', path: () => '/moderation' },
  { as: 'superadmin', name: 'report', path: (w) => `/moderation/reports/${w.reportId}` },
  { as: 'superadmin', name: 'appeal', path: (w) => `/moderation/appeals/${w.appealReportId}` },
  { as: 'superadmin', name: 'held investigations', path: () => '/moderation/held-investigations' },
  { as: 'superadmin', name: 'contact enquiries', path: () => '/moderation/contact-enquiries' },
  { as: 'superadmin', name: 'contact enquiry', path: (w) => `/moderation/contact-enquiries/${w.enquiryId}` },
  { as: 'superadmin', name: 'media review', path: () => '/moderation/media' },
  { as: 'superadmin', name: 'media review item', path: (w) => `/moderation/media/${w.mediaReviewId}` },
  { as: 'superadmin', name: 'suspected illegal imagery', path: () => '/moderation/suspected-illegal' },
  { as: 'superadmin', name: 'suspected illegal record', path: (w) => `/moderation/suspected-illegal/${w.suspectedId}` },
  { as: 'superadmin', name: 'username reviews', path: () => '/username-reviews' },
  { as: 'superadmin', name: 'username review', path: (w) => `/username-reviews/${w.usernameReviewId}` },
  { as: 'superadmin', name: 'categories', path: () => '/categories' },
  { as: 'superadmin', name: 'new category', path: () => '/categories/new' },
  { as: 'superadmin', name: 'contest', path: () => '/contest' },
  { as: 'superadmin', name: 'contest history', path: () => '/contest/history' },
  { as: 'superadmin', name: 'new contest cycle', path: () => '/contest/cycles/new' },
  { as: 'superadmin', name: 'contest impressions', path: () => '/contest/impressions' },
  { as: 'superadmin', name: 'contest cycle', path: (w) => `/contest/cycles/${w.cycleId}` },
  { as: 'superadmin', name: 'edit contest cycle', path: (w) => `/contest/cycles/${w.draftCycleId}/edit` },
  { as: 'superadmin', name: 'competitions', path: () => '/competitions' },
  { as: 'superadmin', name: 'new competition', path: () => '/competitions/new' },
  { as: 'superadmin', name: 'competition created', path: () => '/competitions/created', lands: 'any' },
  { as: 'superadmin', name: 'competition', path: (w) => `/competitions/${w.competitionId}` },
  { as: 'superadmin', name: 'tournaments', path: () => '/tournaments' },
  { as: 'superadmin', name: 'new tournament', path: () => '/tournaments/new' },
  { as: 'superadmin', name: 'age proofs', path: () => '/tournaments/age-proofs' },
  { as: 'superadmin', name: 'age proof', path: (w) => `/tournaments/age-proofs/${w.ageProofPlayerId}` },
  { as: 'superadmin', name: 'tournament', path: (w) => T(w) },
  { as: 'superadmin', name: 'tournament entries', path: (w) => `${T(w)}/entries` },
  { as: 'superadmin', name: 'entry players', path: (w) => `${T(w)}/entries/${w.web.tournament.entryId}/players` },
  { as: 'superadmin', name: 'tournament matches', path: (w) => `${T(w)}/matches` },
  { as: 'superadmin', name: 'new match', path: (w) => `${T(w)}/matches/new` },
  { as: 'superadmin', name: 'match', path: (w) => M(w) },
  { as: 'superadmin', name: 'edit match', path: (w) => `${M(w)}/edit` },
  { as: 'superadmin', name: 'generate fixtures', path: (w) => `${T(w)}/generate` },
  { as: 'superadmin', name: 'schedule', path: (w) => `${T(w)}/schedule` },
  { as: 'superadmin', name: 'standings', path: (w) => `${T(w)}/standings` },
  { as: 'superadmin', name: 'progression', path: (w) => `${T(w)}/progression` },
  { as: 'superadmin', name: 'clubs', path: () => '/clubs' },
  { as: 'superadmin', name: 'media', path: () => '/media' },
  { as: 'superadmin', name: 'media preview', path: (w) => `/media/preview/${w.mediaId}` },
  { as: 'superadmin', name: 'upload media', path: () => '/media/upload' },
  { as: 'superadmin', name: 'roles', path: () => '/settings' },
  { as: 'superadmin', name: 'add role', path: () => '/settings/roles/new' },
  { as: 'superadmin', name: 'edit role', path: (w) => `/settings/roles/edit/${w.staff.editor.id}` },
  { as: 'superadmin', name: 'delete role', path: (w) => `/settings/roles/delete/${w.staff.editor.id}` },
  { as: 'superadmin', name: 'delete role without an account', path: () => '/settings/roles/delete', lands: 'any' },
  { as: 'superadmin', name: 'points caps', path: () => '/settings/points-caps' },
  { as: 'superadmin', name: 'profile', path: () => '/profile' },
  { as: 'superadmin', name: 'search', path: () => '/search?q=reported' },
  { as: 'superadmin', name: 'activity', path: () => '/activity' },
  { as: 'superadmin', name: 'page not found', path: () => '/no-such-page', errors: true },
  { as: 'superadmin', name: 'record not found', path: () => `/users/${NONE}`, errors: true },

  { as: 'admin', name: 'admin dashboard', path: () => '/dashboard' },
  { as: 'editor', name: 'editor dashboard', path: () => '/dashboard' },
  { as: 'editor', name: 'editor refused users', path: () => '/users', errors: true },
  { as: 'moderator', name: 'moderator dashboard', path: () => '/dashboard' },
  { as: 'moderator', name: 'moderator refused articles', path: () => '/articles', errors: true },
  { as: 'coordinator', name: 'coordinator tournaments', path: () => '/tournaments' },
  { as: 'coordinator', name: 'coordinator clubs', path: () => '/clubs' },
  { as: 'coordinator', name: 'coordinator refused dashboard', path: () => '/dashboard', errors: true, lands: 'any' },
];

async function visit(page: Page, route: Route): Promise<void> {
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
    await expect.soft(page.getByText(/You don.t have access to this page/)).toHaveCount(0);
  }
}

for (const route of ROUTES) {
  test(`admin, dark (${route.as}): ${route.name}`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser, route.as);
    await checkBothWidths(page, testInfo, `admin ${route.as} ${route.name}`, { open: () => visit(page, route) });
  });
}

