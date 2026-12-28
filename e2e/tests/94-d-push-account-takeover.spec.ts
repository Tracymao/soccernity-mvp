import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { db, loginViaUi } from '../support/helpers';
import { adult, signIn, type Verified } from '../support/q5-community';

// FX15 (94-d): push alerts are turned off when another account takes over the browser without anyone logging out
// (Decision Log #999). Real Chrome, the real service worker, settings page, API and database. STUBBED IN THE BROWSER, as
// in spec 44: only the push service (PushManager), which headless Chrome cannot reach. NOT verified here: delivery of a
// real push; the send side is covered by the API's push unit tests.

const PAGE = '/settings/notifications/push';
const SWITCH = 'Turn on push notifications';
const STORE = '__fake_push_subscription';
const OWNER = 'sn_push_owner';

const FAKE_PUSH = `
  (() => {
    const KEY = '${STORE}';
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
    const build = (data) => ({
      endpoint: data.endpoint,
      toJSON: () => ({ endpoint: data.endpoint, keys: { p256dh: data.p256dh, auth: data.auth } }),
      unsubscribe: async () => { localStorage.removeItem(KEY); return true; },
    });
    if (!window.PushManager) return;
    PushManager.prototype.getSubscription = async function () {
      const data = read();
      return data ? build(data) : null;
    };
    PushManager.prototype.subscribe = async function () {
      const data = {
        endpoint: 'https://fcm.googleapis.com/fcm/send/fx15-' + Math.random().toString(36).slice(2),
        p256dh: 'BE2eP256dhKey' + Math.random().toString(36).slice(2),
        auth: 'e2eAuth' + Math.random().toString(36).slice(2),
      };
      localStorage.setItem(KEY, JSON.stringify(data));
      return build(data);
    };
  })();
`;

const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const serverRows = (who: Verified) => db().pushSubscription.count({ where: { userId: who.userId } });

async function turnPushOn(context: BrowserContext, who: Verified): Promise<Page> {
  await context.grantPermissions(['notifications']);
  await context.addInitScript(FAKE_PUSH);
  const page = await context.newPage();
  await signIn(page, who);
  await page.goto(PAGE);
  await page.getByRole('switch', { name: SWITCH }).click();
  await expect(page.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => serverRows(who)).toBe(1);
  expect(await stored(page, STORE)).not.toBeNull();
  expect(await stored(page, OWNER)).toBe(who.userId);
  return page;
}

test.describe('push alerts when the account in the browser changes without a log out', () => {
  let first: Verified;
  let second: Verified;

  test.beforeEach(async () => {
    first = await adult('fx-push-a');
    second = await adult('fx-push-b');
  });

  test('another account signs in over it: the subscription leaves the browser and the server', async ({ context }) => {
    const page = await turnPushOn(context, first);

    await loginViaUi(page, second.email);
    await expect(page).not.toHaveURL(/\/login/);

    await expect.poll(() => stored(page, STORE)).toBeNull();
    await expect.poll(() => stored(page, OWNER)).toBeNull();
    await expect.poll(() => serverRows(first)).toBe(0);
    expect(await serverRows(second)).toBe(0);
    await page.goto(PAGE);
    await expect(page.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  test('the first session is already gone when the other account signs in: the browser stops the alerts', async ({ context }) => {
    const page = await turnPushOn(context, first);

    // The first session expired with no log out: the cookie is gone and the page is opened again.
    await context.clearCookies();
    await loginViaUi(page, second.email);
    await expect(page).not.toHaveURL(/\/login/);

    await expect.poll(() => stored(page, STORE)).toBeNull();
    await expect.poll(() => stored(page, OWNER)).toBeNull();
    await page.goto(PAGE);
    await expect(page.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  test('the same account signing in again keeps its alerts', async ({ context }) => {
    const page = await turnPushOn(context, first);
    const before = await stored(page, STORE);

    await context.clearCookies();
    await loginViaUi(page, first.email);
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto(PAGE);

    await expect(page.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(await stored(page, STORE)).toBe(before);
    expect(await serverRows(first)).toBe(1);
  });
});
