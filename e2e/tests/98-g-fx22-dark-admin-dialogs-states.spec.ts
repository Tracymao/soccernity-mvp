import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { checkBothWidths, checkDark, darkAdminPage, heightFor, settle } from '../support/dark';
import { adminWorld, type AdminWorld } from '../support/dark-admin-world';
import { adminToken, api, verifiedAccount } from '../support/helpers';
import { CORS_HEADERS } from '../support/q5-community';
import { URLS } from '../support/stack';

// Pre-launch FX22: the Admin Console's main dialogs, confirmations, error and empty states on a device set to dark, with
// the same checks as the route sweep (support/dark.ts), and the selected toggles: green like a main button (Decision Log
// #1054), the side menu unchanged. Every dialog is opened and measured, none is confirmed.

const GREEN = 'rgb(123, 185, 41)';
const NAVY = 'rgb(40, 46, 101)';

let world: AdminWorld;
let actionedReportId = '';
const sessions = new Map<string, Page>();

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await adminWorld();
  // A report with an action and no appeal yet, for "Record an appeal".
  const author = await verifiedAccount('dkactauth', 30);
  const reporter = await verifiedAccount('dkactrep', 30);
  // Staff can record an appeal only against a suspension.
  const report = await api('POST', '/reports', {
    token: reporter.token,
    body: { targetType: 'user', targetId: author.userId, reasonCategory: 'harassment_or_bullying', reason: 'Please look.' },
  });
  actionedReportId = report.body.id;
  const acted = await api('PATCH', `/admin/moderation/reports/${actionedReportId}`, {
    // A fresh sign-in: the token stored with the seed data may have run out by now.
    token: await adminToken(world.staff.moderator.email, world.staff.moderator.password),
    body: { action: 'user_suspended' },
  });
  expect(acted.status, JSON.stringify(acted.body)).toBeLessThan(300);
});

test.afterAll(async () => {
  for (const page of sessions.values()) await page.context().close().catch(() => undefined);
  sessions.clear();
});

async function pageFor(browser: Browser): Promise<Page> {
  const known = sessions.get('superadmin');
  if (known && !known.isClosed()) return known;
  const page = await darkAdminPage(browser, world.staff.superadmin, 1280);
  sessions.set('superadmin', page);
  return page;
}

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await settle(page);
}

// ---- dialogs and confirmations ------------------------------------------------------------------------------------

interface Overlay {
  name: string;
  path: () => string;
  trigger: (page: Page) => Locator;
  /** What is checked once open. Default: the dialog. */
  result?: (page: Page) => Locator;
  widths?: Array<1280 | 390>;
}

const button = (name: string | RegExp) => (page: Page) => page.getByRole('button', { name, exact: typeof name === 'string' }).first();

const OVERLAYS: Overlay[] = [
  { name: 'remove content confirmation', path: () => `/moderation/reports/${world.reportId}`, trigger: button('Remove Content') },
  { name: 'dismiss report confirmation', path: () => `/moderation/reports/${world.reportId}`, trigger: button('Dismiss Report') },
  { name: 'suspend user', path: () => `/moderation/reports/${world.reportId}`, trigger: button('Suspend User') },
  { name: 'legal hold', path: () => `/moderation/reports/${world.reportId}`, trigger: button('Legal hold') },
  { name: 'record an appeal', path: () => `/moderation/reports/${actionedReportId}`, trigger: button('Record an appeal') },
  { name: 'uphold an appeal', path: () => `/moderation/appeals/${world.appealReportId}`, trigger: button('Uphold Original Decision') },
  { name: 'escalate an enquiry', path: () => `/moderation/contact-enquiries/${world.enquiryId}`, trigger: button('Escalate to a report') },
  { name: 'approve a date of birth', path: () => '/users/dob-correction-requests', trigger: button('Approve') },
  { name: 'approve media', path: () => `/moderation/media/${world.mediaReviewId}`, trigger: button('Approve') },
  { name: 'set aside media', path: () => `/moderation/media/${world.mediaReviewId}`, trigger: button('Suspected illegal imagery') },
  { name: 'reinstate a username', path: () => `/username-reviews/${world.usernameReviewId}`, trigger: button('Reinstate username') },
  { name: 'suspend an account', path: () => `/users/${world.userId}`, trigger: button('Suspend account') },
  { name: 'resolve an incorrect details report', path: () => '/users/incorrect-details-reports', trigger: button('Resolve') },
  { name: 'add a club', path: () => '/clubs', trigger: button('Add club') },
  { name: 'disable a club', path: () => '/clubs', trigger: button(/^Disable /) },
  { name: 'deactivate a staff account', path: () => '/settings', trigger: (p) => p.getByRole('button', { name: `Deactivate account: ${world.staff.editor.fullName}` }).first() },
  { name: 'send a reset link', path: () => '/settings', trigger: (p) => p.getByRole('button', { name: `Send password reset link: ${world.staff.editor.fullName}` }).first() },
  {
    name: 'side menu on a phone',
    path: () => '/dashboard',
    trigger: button('Menu'),
    result: (p) => p.getByRole('navigation').first(),
    widths: [390],
  },
];

for (const overlay of OVERLAYS) {
  test(`dark admin dialog: ${overlay.name}`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser);
    for (const w of overlay.widths ?? [1280, 390]) {
      await page.setViewportSize({ width: w, height: heightFor(w) });
      await open(page, overlay.path());
      await overlay.trigger(page).click();
      const scope = (overlay.result ?? ((p: Page) => p.getByRole('dialog').last()))(page);
      await expect(scope).toBeVisible();
      await checkDark(page, testInfo, `admin dialog ${overlay.name}`, { scope });
    }
  });
}

// ---- empty states and form errors ---------------------------------------------------------------------------------

const EMPTY: Array<[string, string]> = [
  ['users search', '/users?q=zzzqqqxxx'],
  ['search', '/search?q=zzzqqqxxx'],
  ['contest impressions', '/contest/impressions'],
];

for (const [name, path] of EMPTY) {
  test(`dark admin empty state: ${name}`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser);
    await checkBothWidths(page, testInfo, `admin empty ${name}`, { open: () => open(page, path) });
  });
}

const FORMS: Array<[string, string, string | RegExp]> = [
  ['new article', '/articles/new', /^Publish/],
  // The category button stays off until a name is typed, so this one shows the form as it is.
  ['new category', '/categories/new', /^Submit/],
  ['new tournament', '/tournaments/new', /^(Create|Save)/],
  ['invite', '/users/invite', /^Send/],
];

for (const [name, path, submit] of FORMS) {
  test(`dark admin error state: an empty ${name} form`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser);
    await checkBothWidths(page, testInfo, `admin form error ${name}`, {
      open: async () => {
        await open(page, path);
        const send = page.getByRole('button', { name: submit }).first();
        if (await send.isEnabled()) await send.click();
      },
    });
  });
}

test('dark admin error state: a wrong password', async ({ browser }, testInfo) => {
  const page = await darkAdminPage(browser, null, 1280);
  await checkBothWidths(page, testInfo, 'admin error wrong password', {
    open: async () => {
      await open(page, '/login');
      await page.getByLabel('Email').fill('nobody@soccernity.test');
      await page.getByLabel('Password', { exact: true }).fill('Not-the-right-pass-1');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
    },
  });
  await page.context().close();
});

// ---- error states -------------------------------------------------------------------------------------------------

const FAILING = [
  '/dashboard',
  '/users',
  '/moderation',
  '/moderation/media',
  '/articles',
  '/categories',
  '/contest',
  '/competitions',
  '/tournaments',
  '/clubs',
  '/media',
  '/talents',
  '/settings',
  '/activity',
  '/profile',
];

for (const path of FAILING) {
  test(`dark admin error state: ${path} when the server fails`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser);
    const failing = (url: URL) => url.href.startsWith(URLS.api) && !url.pathname.startsWith('/admin/auth');
    await page.route(failing, (route) =>
      route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 500, headers: { ...CORS_HEADERS, 'access-control-allow-origin': URLS.admin, 'access-control-allow-credentials': 'true' }, body: '{}' }),
    );
    try {
      await checkBothWidths(page, testInfo, `admin error ${path}`, { open: () => open(page, path) });
    } finally {
      await page.unroute(failing);
    }
  });
}

// ---- selected states ----------------------------------------------------------------------------------------------

async function green(control: Locator, what: string): Promise<void> {
  await expect(control, what).toBeVisible();
  await expect.soft(control, `${what}: filled green like a main button`).toHaveCSS('background-color', GREEN);
  await expect.soft(control, `${what}: navy text`).toHaveCSS('color', NAVY);
}

test('dark admin selected states: Light, Dark, System and the tournament controls are green; the side menu is not', async ({
  browser,
}, testInfo) => {
  const page = await pageFor(browser);
  for (const w of [1280, 390] as const) {
    await page.setViewportSize({ width: w, height: heightFor(w) });
    await open(page, '/profile');
    await green(page.locator('.theme-choice__option input:checked + span'), `theme control at ${w}px`);
    await checkDark(page, testInfo, 'admin selected theme control');

    await open(page, '/tournaments/new');
    await page.getByRole('button', { name: 'Add stage' }).click();
    await green(page.locator('.tn-segmented button[aria-pressed="true"]').first(), `stage scope control at ${w}px`);
    await checkDark(page, testInfo, 'admin selected tournament control');
  }
  await page.setViewportSize({ width: 1280, height: heightFor(1280) });
  await open(page, '/dashboard');
  const current = page.getByRole('navigation').first().locator('[aria-current="page"]').first();
  await expect(current).toBeVisible();
  await expect.soft(current, 'the side menu keeps its own selected fill').not.toHaveCSS('background-color', GREEN);
});
