import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
  api,
  heldAccessToken,
  linkPath,
  loginViaUi,
  plantAccessToken,
  registerViaApi,
  userByEmail,
  waitForEmail,
} from '../support/helpers';
import { RUN, adult, follow, signIn, type Verified } from '../support/q5-community';
import { URLS } from '../support/stack';

// FX15 (94-b): what a tab does when the session it shows ends or changes somewhere else. Two real tabs are two pages of
// one browser context (one cookie jar), in real Chrome against the real API, Postgres and Redis.
//   another tab signs out, or another account signs in  -> the screen is cleared / rebuilt
//   a token renewal for the same account                -> nothing is rebuilt and typed text stays
//   an emailed-link page                                -> keeps its screen, so its one-time link still works
// Spec 12 covers the header and the token after a sign-out, and the two-tab refresh lock.

const MESSAGE = `Meet at the clubhouse ${RUN}`;
const DRAFT = `Half written reply ${RUN}`;

let first: Verified;
let firstFriend: Verified;
let second: Verified;
let secondFriend: Verified;
let conversationId = '';

test.beforeAll(async () => {
  first = await adult('fx-tab-a');
  firstFriend = await adult('fx-tab-af');
  second = await adult('fx-tab-b');
  secondFriend = await adult('fx-tab-bf');
  await follow(firstFriend, first);
  await follow(secondFriend, second);
  const started = await api('POST', '/conversations', { token: firstFriend.token, body: { recipientId: first.userId } });
  expect([200, 201], JSON.stringify(started.body)).toContain(started.status);
  conversationId = started.body.id as string;
  const sent = await api('POST', `/conversations/${conversationId}/messages`, { token: firstFriend.token, body: { contentText: MESSAGE } });
  expect([200, 201], JSON.stringify(sent.body)).toContain(sent.status);
});

const claims = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { sub: string };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
/** Same shape the app decodes, but expired and badly signed: the API answers 401. */
const expired = (sub: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'user', iat: 1, exp: 2 })}.x`;

const notificationRow = (page: Page, who: Verified) => page.locator('.notif-row', { hasText: `${who.username} started following you` });
const bubble = (page: Page) => page.getByText(MESSAGE);
const messageBox = (page: Page) => page.getByRole('textbox', { name: 'Write a message' });

async function logOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('link', { name: 'Login' })).toBeVisible();
}

/** An authenticated request through the app's own fetch with the given (rejected) token, which makes the app renew. */
async function callWith(page: Page, token: string): Promise<number> {
  return page.evaluate(
    async ([apiBase, t]) => (await window.fetch(`${apiBase}/posts/feed`, { headers: { Authorization: `Bearer ${t}` } })).status,
    [URLS.api, token],
  );
}

async function withContext(browser: Browser, run: (context: BrowserContext) => Promise<void>): Promise<void> {
  const context = await browser.newContext();
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test.describe('a second tab', () => {
  test('signing out in one tab clears the notifications and the open conversation in the others', async ({ browser }) => {
    await withContext(browser, async (context) => {
      const tabA = await context.newPage();
      await signIn(tabA, first);
      const list = await context.newPage();
      await list.goto('/notifications');
      await expect(notificationRow(list, firstFriend)).toBeVisible();
      const chat = await context.newPage();
      await chat.goto(`/messages/${conversationId}`);
      await expect(bubble(chat)).toBeVisible();
      await messageBox(chat).fill(DRAFT);

      await logOut(tabA);

      await expect(notificationRow(list, firstFriend)).toHaveCount(0);
      await expect(list.getByText('Log in to see your notifications.')).toBeVisible();
      await expect(list.getByRole('link', { name: 'Login' })).toBeVisible();
      await expect(bubble(chat)).toHaveCount(0);
      await expect(chat.getByText(firstFriend.username)).toHaveCount(0);
      await expect(chat.locator('textarea')).toHaveCount(0);
      expect(await heldAccessToken(list)).toBeNull();
      expect(await heldAccessToken(chat)).toBeNull();
    });
  });

  test('a different account signing in clears the other tab and shows only the new account', async ({ browser }) => {
    await withContext(browser, async (context) => {
      // This tab is opened before anyone signs in, so it stays on the sign-in form.
      const later = await context.newPage();
      await later.goto('/login');
      await expect(later.getByLabel('Email')).toBeVisible();

      const list = await context.newPage();
      await signIn(list, first);
      await list.goto('/notifications');
      await expect(notificationRow(list, firstFriend)).toBeVisible();
      const chat = await context.newPage();
      await chat.goto(`/messages/${conversationId}`);
      await expect(bubble(chat)).toBeVisible();
      await messageBox(chat).fill(DRAFT);

      await later.getByLabel('Email').fill(second.email);
      await later.getByLabel('Password', { exact: true }).fill('Sup3r-secret-pass');
      await later.getByRole('button', { name: 'Log in' }).click();
      await expect(later).not.toHaveURL(/\/login/);

      await expect(notificationRow(list, secondFriend)).toBeVisible();
      await expect(notificationRow(list, firstFriend)).toHaveCount(0);
      await expect(bubble(chat)).toHaveCount(0);
      await expect(chat.getByText(firstFriend.username)).toHaveCount(0);
      await expect(chat.getByText(DRAFT)).toHaveCount(0);
      for (const box of await chat.locator('textarea').all()) await expect(box).not.toHaveValue(DRAFT);
      expect(claims((await heldAccessToken(list)) as string).sub).toBe(second.userId);
      expect(claims((await heldAccessToken(chat)) as string).sub).toBe(second.userId);
    });
  });

  test('a token renewal, in another tab or in this one, rebuilds nothing and keeps what is typed', async ({ browser }) => {
    await withContext(browser, async (context) => {
      const tabA = await context.newPage();
      await signIn(tabA, first);
      const chat = await context.newPage();
      await chat.goto(`/messages/${conversationId}`);
      await expect(bubble(chat)).toBeVisible();
      await messageBox(chat).fill(DRAFT);
      // A mark on this very element: it is gone if the page is mounted again.
      await messageBox(chat).evaluate((el) => el.setAttribute('data-qa-mark', 'kept'));
      const cookie = async () => (await context.cookies()).find((c) => c.name === 'sn_rt')!.value;
      const stale = expired(first.userId);

      // The other tab renews and hands the new token over.
      const cookieBefore = await cookie();
      await plantAccessToken(tabA, stale);
      expect(await callWith(tabA, stale)).toBe(200);
      expect(await cookie()).not.toBe(cookieBefore);
      await expect.poll(() => heldAccessToken(chat)).not.toBe(stale);
      await expect(messageBox(chat)).toHaveValue(DRAFT);
      await expect(messageBox(chat)).toHaveAttribute('data-qa-mark', 'kept');

      // This tab renews itself.
      const cookieBetween = await cookie();
      await plantAccessToken(chat, stale);
      expect(await callWith(chat, stale)).toBe(200);
      expect(await cookie()).not.toBe(cookieBetween);
      expect(await heldAccessToken(chat)).not.toBe(stale);
      await expect(messageBox(chat)).toHaveValue(DRAFT);
      await expect(messageBox(chat)).toHaveAttribute('data-qa-mark', 'kept');
      await expect(bubble(chat)).toBeVisible();
    });
  });

  test('a tab whose own renewal is refused clears its screen', async ({ browser }) => {
    await withContext(browser, async (context) => {
      const page = await context.newPage();
      await signIn(page, first);
      await page.goto('/notifications');
      await expect(notificationRow(page, firstFriend)).toBeVisible();

      // The renewal cookie is gone, then a request with an expired token is refused.
      await context.clearCookies();
      const stale = expired(first.userId);
      await plantAccessToken(page, stale);
      expect(await callWith(page, stale)).toBe(401);

      await expect(notificationRow(page, firstFriend)).toHaveCount(0);
      await expect(page.getByText('Log in to see your notifications.')).toBeVisible();
    });
  });
});

test.describe('an emailed-link page in a second tab keeps its screen, and its link still works', () => {
  async function consentLink(): Promise<{ email: string; path: string }> {
    const minor = await registerViaApi({ age: 15, label: 'fx-tab-minor' });
    const mail = await waitForEmail(minor.guardianEmail!, 'guardian-consent');
    return { email: minor.email, path: linkPath(mail.data.link) };
  }
  const tick = (page: Page) => page.getByLabel(/I confirm I am this account holder/);

  async function consentAndCheck(page: Page, email: string): Promise<void> {
    await expect(tick(page)).toBeChecked();
    await page.getByRole('button', { name: 'I consent' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect((await userByEmail(email)).guardian.consentStatus).toBe('confirmed');
  }

  test('through a sign-out in the other tab', async ({ browser }) => {
    const link = await consentLink();
    await withContext(browser, async (context) => {
      const tabA = await context.newPage();
      await signIn(tabA, first);
      const guardian = await context.newPage();
      await guardian.goto(link.path);
      await expect(guardian.getByTestId('request-summary')).toBeVisible();
      await expect.poll(() => heldAccessToken(guardian)).not.toBeNull();
      await tick(guardian).check();

      await logOut(tabA);

      await expect.poll(() => heldAccessToken(guardian)).toBeNull();
      await consentAndCheck(guardian, link.email);
    });
  });

  test('through another account signing in in the other tab', async ({ browser }) => {
    const link = await consentLink();
    await withContext(browser, async (context) => {
      const tabA = await context.newPage();
      await signIn(tabA, first);
      const guardian = await context.newPage();
      await guardian.goto(link.path);
      await expect(guardian.getByTestId('request-summary')).toBeVisible();
      await expect.poll(async () => (await heldAccessToken(guardian)) && claims((await heldAccessToken(guardian)) as string).sub).toBe(first.userId);
      await tick(guardian).check();

      await loginViaUi(tabA, second.email);
      await expect(tabA).not.toHaveURL(/\/login/);

      await expect.poll(async () => claims((await heldAccessToken(guardian)) as string).sub).toBe(second.userId);
      await consentAndCheck(guardian, link.email);
    });
  });
});
