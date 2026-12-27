import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, adminToken, api, registerViaApi } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  createPasswordAdmin,
  deleteAdmins,
  newAdminContext,
  probeTableFrames,
  settled,
  sidewaysOverflow,
  sidebarLabels,
  signInThroughUi,
  smallTargets,
  superToken,
  type PwAdmin,
} from '../support/q6-admin';

// Q6 role sweep. Each role signs in ONCE through the real sign-in form and the sidebar is recorded; then every admin route
// (Tournament pages are Q2's and are left out) is opened directly for each role. A role gets exactly what the code allows:
// founder default 2026-12-23: the sidebar shows only what the role can open, and the address of any other screen shows the
// Console's "You don't have access to this page." page. A screen the role can open shows the page, or, where the server asks
// for more than the role (child-safety vetting), the server's refusal. The API's answer for the page's own request is read
// with that role's token too.
// Code: apps/admin/src/layout/adminNav.ts, auth/routeAccess.ts, auth/RequireRoleAccess.tsx, pages/NoAccessPage.tsx.


type Key = 'editor' | 'moderator' | 'vetted' | 'coordinator' | 'admin' | 'superadmin';
const ALL: Key[] = ['editor', 'moderator', 'vetted', 'coordinator', 'admin', 'superadmin'];
const EST: Key[] = ['editor', 'moderator', 'vetted', 'admin', 'superadmin'];
const MOD: Key[] = ['moderator', 'vetted', 'admin', 'superadmin'];
/** Routes behind child-safety vetting: the server refuses an admin with no vetting record, whatever their role (only the vetted moderator of this sweep is let in). */
const VETTED: Key[] = ['vetted'];
const EDI: Key[] = ['editor', 'admin', 'superadmin'];
const SU: Key[] = ['admin', 'superadmin'];

const FULL_NAV = ['Dashboard', 'Articles', 'Users', 'Moderation', 'Username reviews', 'Categories', 'Contest', 'Talents', 'Competitions', 'Tournaments', 'Clubs', 'Media', 'Activity', 'Settings'];
const without = (...names: string[]) => FULL_NAV.filter((n) => !names.includes(n));
const MODERATOR_NAV = without('Articles', 'Categories', 'Media', 'Settings');
const NAV: Record<Key, string[]> = {
  editor: without('Users', 'Moderation', 'Username reviews', 'Settings'),
  moderator: MODERATOR_NAV,
  vetted: MODERATOR_NAV,
  coordinator: ['Tournaments', 'Clubs'],
  admin: FULL_NAV,
  superadmin: FULL_NAV,
};
const ROLE_LABEL: Record<Key, string> = {
  editor: 'Editor',
  moderator: 'Moderator',
  vetted: 'Moderator',
  coordinator: 'Tournament coordinator',
  admin: 'Admin',
  superadmin: 'Super admin',
};

const FAKE = '00000000-0000-4000-8000-0000000000a1';
interface Route {
  path: (ctx: Ctx) => string;
  label: string;
  probe: (ctx: Ctx) => string;
  /** Who the API answers for the page's own request. */
  allowed: Key[];
  /** Who may open the screen, where that is not the same list as `allowed`. */
  opens?: Key[];
  /** The heading the page draws when the role may use it (null: the page has none that is stable to read). */
  h1?: string | RegExp;
  /** A form page: it loads nothing when it opens. */
  form?: boolean;
}
interface Ctx {
  userId: string;
}

const ROUTES: Route[] = [
  { label: '/dashboard', path: () => '/dashboard', probe: () => '/admin/dashboard/stats', allowed: EST, h1: 'Dashboard' },
  { label: '/articles', path: () => '/articles', probe: () => '/admin/articles', allowed: EDI, h1: 'Articles' },
  { label: '/articles/new', path: () => '/articles/new', probe: () => '/admin/categories', allowed: EDI, h1: 'Create New Post', form: true },
  { label: '/users', path: () => '/users', probe: () => '/admin/users', allowed: MOD, h1: 'Users' },
  { label: '/users/invite', path: () => '/users/invite', probe: () => '/admin/user-invitations', allowed: MOD, h1: 'Invite members', form: true },
  { label: '/users/invitations', path: () => '/users/invitations', probe: () => '/admin/user-invitations', allowed: MOD, h1: 'Invitations' },
  { label: '/users/incorrect-details-reports', path: () => '/users/incorrect-details-reports', probe: () => '/admin/users/incorrect-details-reports', allowed: VETTED, opens: MOD, h1: 'Incorrect-details reports' },
  { label: '/users/:id', path: (c) => `/users/${c.userId}`, probe: (c) => `/admin/users/${c.userId}`, allowed: MOD },
  { label: '/users/:id/dob-correction', path: (c) => `/users/${c.userId}/dob-correction`, probe: (c) => `/admin/users/${c.userId}`, allowed: MOD },
  { label: '/moderation', path: () => '/moderation', probe: () => '/admin/moderation/reports', allowed: MOD, h1: 'Moderation Queue' },
  { label: '/moderation/reports/:id', path: () => `/moderation/reports/${FAKE}`, probe: () => `/admin/moderation/reports/${FAKE}`, allowed: MOD },
  { label: '/moderation/appeals/:id', path: () => `/moderation/appeals/${FAKE}`, probe: () => `/admin/moderation/reports/${FAKE}`, allowed: MOD },
  { label: '/moderation/held-investigations', path: () => '/moderation/held-investigations', probe: () => '/admin/users/held-investigations', allowed: MOD, h1: 'Held investigations' },
  { label: '/moderation/contact-enquiries', path: () => '/moderation/contact-enquiries', probe: () => '/admin/contact-enquiries', allowed: MOD },
  { label: '/moderation/contact-enquiries/:id', path: () => `/moderation/contact-enquiries/${FAKE}`, probe: () => `/admin/contact-enquiries/${FAKE}`, allowed: MOD },
  { label: '/moderation/media', path: () => '/moderation/media', probe: () => '/admin/media-review', allowed: MOD, h1: 'Media review' },
  { label: '/moderation/media/:id', path: () => `/moderation/media/${FAKE}`, probe: () => `/admin/media-review/${FAKE}`, allowed: MOD },
  { label: '/moderation/suspected-illegal', path: () => '/moderation/suspected-illegal', probe: () => '/admin/suspected-illegal-media', allowed: VETTED, opens: MOD, h1: 'Suspected illegal imagery' },
  { label: '/moderation/suspected-illegal/:id', path: () => `/moderation/suspected-illegal/${FAKE}`, probe: () => `/admin/suspected-illegal-media/${FAKE}`, allowed: VETTED, opens: MOD },
  { label: '/username-reviews', path: () => '/username-reviews', probe: () => '/admin/username-reviews', allowed: MOD, h1: 'Username reviews' },
  // There is no GET by id: the detail screen re-lists, so its own request is the list.
  { label: '/username-reviews/:id', path: () => `/username-reviews/${FAKE}`, probe: () => '/admin/username-reviews', allowed: MOD },
  { label: '/categories', path: () => '/categories', probe: () => '/admin/categories', allowed: EDI, h1: 'Categories' },
  { label: '/categories/new', path: () => '/categories/new', probe: () => '/admin/categories', allowed: EDI, h1: 'Add a new category', form: true },
  { label: '/contest', path: () => '/contest', probe: () => '/admin/contest/cycles', allowed: EST, h1: 'Contest' },
  { label: '/contest/history', path: () => '/contest/history', probe: () => '/admin/contest/cycles', allowed: EST, h1: 'Cycle History' },
  { label: '/contest/cycles/new', path: () => '/contest/cycles/new', probe: () => '/admin/contest/cycles', allowed: EST, form: true },
  { label: '/contest/impressions', path: () => '/contest/impressions', probe: () => '/admin/contest/cycles', allowed: EST },
  { label: '/contest/cycles/:id', path: () => `/contest/cycles/${FAKE}`, probe: () => `/admin/contest/cycles/${FAKE}`, allowed: EST },
  { label: '/contest/cycles/:id/edit', path: () => `/contest/cycles/${FAKE}/edit`, probe: () => `/admin/contest/cycles/${FAKE}`, allowed: EST },
  { label: '/talents', path: () => '/talents', probe: () => '/admin/talents/weeks', allowed: EST, h1: 'Talents' },
  { label: '/competitions', path: () => '/competitions', probe: () => '/admin/competitions', allowed: EST, h1: 'Competitions' },
  { label: '/competitions/new', path: () => '/competitions/new', probe: () => '/admin/competitions', allowed: EST, opens: EDI, form: true },
  { label: '/clubs', path: () => '/clubs', probe: () => '/admin/clubs', allowed: ALL, h1: 'Clubs' },
  { label: '/media', path: () => '/media', probe: () => '/admin/media', allowed: EDI, h1: 'Media' },
  { label: '/media/upload', path: () => '/media/upload', probe: () => '/admin/media', allowed: EDI, h1: 'Upload media', form: true },
  { label: '/media/preview/:id', path: () => `/media/preview/${FAKE}`, probe: () => `/admin/media/${FAKE}`, allowed: EDI },
  { label: '/settings', path: () => '/settings', probe: () => '/admin/staff', allowed: SU, h1: 'Roles' },
  { label: '/settings/roles/new', path: () => '/settings/roles/new', probe: () => '/admin/staff', allowed: SU, form: true },
  { label: '/settings/roles/edit/:id', path: () => `/settings/roles/edit/${FAKE}`, probe: () => '/admin/staff', allowed: SU },
  { label: '/settings/roles/delete/:id', path: () => `/settings/roles/delete/${FAKE}`, probe: () => '/admin/staff', allowed: SU },
  { label: '/settings/points-caps', path: () => '/settings/points-caps', probe: () => '/admin/settings/points-caps', allowed: SU, h1: 'Daily point caps' },
  { label: '/profile', path: () => '/profile', probe: () => '/admin/profile', allowed: ALL, h1: 'Admin Profile' },
  { label: '/search', path: () => '/search?q=abc', probe: () => '/admin/search?q=abc', allowed: EST },
  { label: '/activity', path: () => '/activity', probe: () => '/admin/action-log', allowed: EST },
];

const admins = {} as Record<Exclude<Key, 'superadmin'>, PwAdmin>;
let superAdmin: PwAdmin;
let ctx: Ctx;
const made: string[] = [];

test.beforeAll(async () => {
  admins.editor = await createPasswordAdmin('editor', 'Edie Editor');
  admins.moderator = await createPasswordAdmin('moderator', 'Morgan Moderator');
  admins.vetted = await createPasswordAdmin('moderator', 'Vera Vetted', { vetted: true });
  admins.coordinator = await createPasswordAdmin('tournament_coordinator', 'Cory Coordinator');
  admins.admin = await createPasswordAdmin('admin', 'Addie Admin');
  superAdmin = await createPasswordAdmin('superadmin', 'Sunny Superadmin');
  made.push(...Object.values(admins).map((a) => a.id), superAdmin.id);
  const u = await registerViaApi({ age: 30, label: 'sweep' });
  ctx = { userId: u.userId };
});

test.afterAll(async () => {
  await deleteAdmins(...made);
});

const who = (k: Key): PwAdmin => (k === 'superadmin' ? superAdmin : admins[k]);
/** A current access token for the account (the cached one lives 10 minutes; the API's lives 15). */
const tokenFor = (a: PwAdmin): Promise<string> => adminToken(a.email, a.password);

// ---------------------------------------------------------------------------
// 1. Sign in once per role and record the sidebar.
// ---------------------------------------------------------------------------
for (const key of ALL) {
  test(`${key}: signs in through the form; the sidebar and the role label are exactly what the code draws`, async ({ browser }) => {
    const a = who(key);
    const c = await newAdminContext(browser, DESKTOP);
    const page = await c.newPage();
    await signInThroughUi(page, a);
    await expect(page.locator('.admin-shell__identity-name').first()).toHaveText(a.fullName);
    await expect(page.locator('.admin-shell__identity-role').first()).toHaveText(ROLE_LABEL[key]);
    expect(await sidebarLabels(page)).toEqual(NAV[key]);
    if (key === 'coordinator') {
      // The home of a coordinator is the Tournaments list, not the Dashboard.
      await expect(page).toHaveURL(/\/tournaments$/);
      await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);
    } else {
      await expect(page).toHaveURL(/\/dashboard$/);
    }
    // The pinned Settings entry is last, and only roles that may use it have it.
    const labels = await sidebarLabels(page);
    expect(labels.includes('Settings')).toBe(SU.includes(key));
    if (SU.includes(key)) expect(labels[labels.length - 1]).toBe('Settings');
    await page.getByRole('button', { name: 'Log Out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await c.close();
  });
}

// ---------------------------------------------------------------------------
// 2. The API gate behind every route, per role (what the page's own request gets).
// ---------------------------------------------------------------------------
for (const key of ALL) {
  test(`${key}: the API answers each page's own request exactly as the code's gates say`, async () => {
    const a = who(key);
    const wrong: string[] = [];
    for (const r of ROUTES) {
      const res = await api('GET', r.probe(ctx), { token: await tokenFor(a) });
      const refused = res.status === 401 || res.status === 403;
      const shouldBeAllowed = r.allowed.includes(key);
      if (refused === shouldBeAllowed) wrong.push(`${r.label} -> ${res.status} for ${key} (expected ${shouldBeAllowed ? 'allowed' : 'refused'}) ${JSON.stringify(res.body).slice(0, 120)}`);
    }
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
}

// ---------------------------------------------------------------------------
// 3. Every route opened directly, per role, at desktop width.
// ---------------------------------------------------------------------------
async function visit(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await settled(page);
}

for (const key of ALL) {
  test(`${key}: every admin route opened directly shows the page, the server's refusal, or the no-access page`, async ({ browser }) => {
    test.setTimeout(600_000);
    const a = who(key);
    const page = await adminPageAs(browser, await tokenFor(a));
    await page.setViewportSize(DESKTOP);
    const problems: string[] = [];

    for (const r of ROUTES) {
      const path = r.path(ctx);
      await visit(page, path);
      const allowed = r.allowed.includes(key);
      const opens = (r.opens ?? r.allowed).includes(key);
      const noAccess = page.getByTestId('no-access');
      if (!opens) {
        // A coordinator's home goes to the Tournaments list instead.
        if (key === 'coordinator' && r.label === '/dashboard' && /\/tournaments$/.test(page.url())) continue;
        if (!(await noAccess.count())) {
          problems.push(`${r.label}: ${key} saw no "no access" page (${page.url()})`);
          continue;
        }
        await expect(noAccess.getByRole('heading', { level: 2 })).toHaveText('You don’t have access to this page.');
        await expect(page.getByRole('link', { name: key === 'coordinator' ? 'Go to Tournaments' : 'Go to the Dashboard' })).toBeVisible();
        // One plain page: nothing of the refused screen is drawn and there is nothing to try again.
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('No access');
        await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
        continue;
      }
      if (await noAccess.count()) {
        problems.push(`${r.label}: ${key} got the no-access page at a screen the role can open`);
        continue;
      }
      if (key === 'coordinator') continue;
      if (allowed && r.h1) {
        const h = page.getByRole('heading', { level: 1, name: r.h1 });
        if (!(await h.first().isVisible().catch(() => false))) problems.push(`${r.label}: heading ${r.h1} not shown to ${key}`);
      }
      if (!allowed) {
        // The role may open it but the server asks for more (child-safety vetting): the page says so and shows no data.
        const refusal = page.getByRole('alert').first();
        const sawAlert = await refusal.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false);
        const text = (await page.locator('main').innerText()).replace(/\n/g, ' | ');
        if (!sawAlert && !/couldn.t load|can.t be|not available|vetting|forbidden|don.t have access|try again|permission|only a /i.test(text)) {
          problems.push(`${r.label}: ${key} was refused by the API but the page shows no refusal (page text: ${text.slice(0, 160)})`);
        }
      }
    }
    expect(problems, problems.join('\n')).toEqual([]);
    await page.context().close();
  });
}

// ---------------------------------------------------------------------------
// 4. The unknown route, and a signed-out visit.
// ---------------------------------------------------------------------------
test('an unknown admin URL shows "Page not found" with a way back (superadmin)', async ({ browser }) => {
  const page = await adminPageAs(browser, await superToken());
  await visit(page, '/no-such-admin-page');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('link').filter({ hasText: /dashboard/i }).first()).toBeVisible();
  await page.context().close();
});

test('signed out: a protected admin URL sends the visitor to the sign-in form; /reset-password does not', async ({ browser }) => {
  const c = await newAdminContext(browser, DESKTOP);
  const page = await c.newPage();
  for (const p of ['/dashboard', '/users/invite', '/talents', '/settings/points-caps', '/media/preview/abc']) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/login$/);
  }
  await page.goto('/reset-password');
  await expect(page).toHaveURL(/\/reset-password/);
  await expect(page.getByText('This link can\'t be used.')).toBeVisible();
  await c.close();
});

// ---------------------------------------------------------------------------
// 5. Mobile (390px): the sidebar is the Menu panel and every control in the bar is a real tap target.
// ---------------------------------------------------------------------------
for (const key of ['editor', 'moderator', 'coordinator', 'superadmin'] as Key[]) {
  test(`${key} at 390px: the Menu panel lists the same sections, opens and closes, and the bar controls are at least 44px`, async ({ browser }) => {
    const a = who(key);
    const page = await adminPageAs(browser, await tokenFor(a));
    await page.setViewportSize(MOBILE);
    await visit(page, key === 'coordinator' ? '/tournaments' : '/dashboard');
    const menu = page.locator('.admin-narrow__menu');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(await smallTargets(page, '.admin-narrow__bar')).toEqual([]);
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(await sidebarLabels(page)).toEqual(NAV[key]);
    await page.keyboard.press('Escape');
    // Closing with the key is not promised by the code; if the panel is still open the Menu button closes it.
    if ((await menu.getAttribute('aria-expanded')) === 'true') await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: 'Log Out' })).toBeVisible();
    await page.context().close();
  });
}

// Every admin screen a super admin can open, at both widths: no table is cut off with no way to scroll to the rest, and the page itself does not
// scroll sideways. Tables are only drawn when there are rows, so the screens that list people, articles and media are checked with the data the
// other specs of this run made. One failing test names every screen and frame that is cut off.
for (const size of [DESKTOP, MOBILE]) {
  test(`superadmin at ${size.width}px: no admin screen has a table that is cut off or a page that scrolls sideways`, async ({ browser }) => {
    test.setTimeout(600_000);
    const page = await adminPageAs(browser, await tokenFor(who('superadmin')));
    await page.setViewportSize(size);
    const problems: string[] = [];
    for (const r of ROUTES) {
      if (!r.allowed.includes('superadmin') || r.form || r.path(ctx).includes(FAKE)) continue;
      await visit(page, r.path(ctx));
      await page.waitForTimeout(400);
      const wide = await sidewaysOverflow(page);
      if (wide > 0) problems.push(`${r.label}: the page scrolls sideways by ${wide}px`);
      for (const f of (await probeTableFrames(page)).filter((x) => x.cutOff)) problems.push(`${r.label}: ${f.selector} is cut off (${f.scrollWidth}px of content in ${f.clientWidth}px, overflow ${f.overflowX})`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
    await page.context().close();
  });
}

test('a role that is not allowed at all cannot use the API either: no token and a bad token are 401', async () => {
  const none = await api('GET', '/admin/users');
  expect(none.status).toBe(401);
  const bad = await api('GET', '/admin/users', { token: 'not-a-token' });
  expect(bad.status).toBe(401);
});
