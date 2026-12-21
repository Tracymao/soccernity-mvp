import { test, expect, type Locator, type Page } from '@playwright/test';
import { api, db } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  expectInsideWidth,
  expectNoSidewaysScroll,
  pendingMinor,
  shot,
  signIn,
  type Verified,
} from '../support/q5-community';

// Q5 (92-o): one conversation on its own page, /messages/:conversationId (ConversationPage), the pages that lead to it
// (/messages and /messages/new), the floating Messages window on Community, and the Community side rails at each width.
// Real Chrome against the real API.
// Not repeated here: the Community sidebar and chat pop-ups (spec 36), edit and delete of messages (spec 39) and read
// receipts, the "Seen" line (spec 48). Rooms do not take private messages; Bants is an open forum.
// Messaging rules under test: an adult cannot start a chat with an under-18 (the server answers exactly as for a person who
// does not exist); an under-18 can write to an adult, and the adult can then reply in that thread; an under-16 account has no
// messaging; a restricted-pending account cannot send; a blocked pair cannot send (the person who blocked is told so, the
// other is told the chat is not found).
// Breakpoints (CommunityPage.css, useIsMobile): 1280 and up three columns; 1080 to 1279 left rail hidden; 821 to 1079 centre
// column only; 820 and below one column, and no floating Messages window.

const UNDER_16 = "This isn't available for your account yet.";
const YOU_BLOCKED = 'You have blocked this user. Unblock them to do that.';
const noSuchId = '00000000-0000-4000-8000-0000000000cc';

// The next GET that matches `url` answers `status`, with the CORS headers a real answer carries so the page sees a real
// HTTP failure; every other request goes through to the real API.
async function failReadOnce(page: Page, url: RegExp, status = 500): Promise<void> {
  let used = false;
  const cors = {
    'access-control-allow-origin': URLS.web,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    vary: 'Origin',
  };
  await page.route(url, async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    if (!used && method === 'GET') {
      used = true;
      await route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'QA forced failure' }) });
      return;
    }
    await route.continue();
  });
}

async function startConv(from: Verified, to: Verified): Promise<string> {
  const res = await api('POST', '/conversations', { token: from.token, body: { recipientId: to.userId } });
  expect([200, 201]).toContain(res.status);
  return res.body.id as string;
}
async function say(from: Verified, conversationId: string, contentText: string): Promise<void> {
  const res = await api('POST', `/conversations/${conversationId}/messages`, { token: from.token, body: { contentText } });
  expect([200, 201]).toContain(res.status);
}
const messageCount = (conversationId: string) => db().message.count({ where: { conversationId } });
const conversationsBetween = (a: Verified, b: Verified) =>
  db().conversation.count({ where: { participantIds: { hasEvery: [a.userId, b.userId] } } });
async function heightAtLeast(locator: Locator, min = 44): Promise<void> {
  const box = await locator.boundingBox();
  expect(box, 'control has no box').not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(min - 0.5);
}
const thread = (page: Page) => page.locator('.conversation-page__thread');
const bubbleWith = (page: Page, text: string) => page.locator('.conversation-bubble', { hasText: text });

test.describe('a conversation: reading, sending, receiving', () => {
  test('signed out: the page asks to log in and shows no thread', async ({ page }) => {
    const a = await adult('mo-so-a');
    const b = await adult('mo-so-b');
    const id = await startConv(a, b);
    await page.setViewportSize(DESKTOP);
    await page.goto(`/messages/${id}`);
    await expect(page.getByText('Log in to view this conversation.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    await expect(page.getByLabel('Write a message')).toHaveCount(0);
  });

  test('loading: "Loading conversation…" while the thread is slow, then the thread', async ({ page }) => {
    const a = await adult('mo-ld-a');
    const b = await adult('mo-ld-b');
    const id = await startConv(a, b);
    await say(b, id, `Slow hello ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.route(new RegExp(`/conversations/${id}/messages`), async (route) => {
      if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await page.goto(`/messages/${id}`);
    await expect(page.getByText('Loading conversation…')).toBeVisible();
    await expect(page.getByText(`Slow hello ${RUN}`)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Loading conversation…')).toHaveCount(0);
  });

  test('an empty thread, opened from the inbox: the other person’s name, the hello line, Send off until there is text', async ({ page }) => {
    const a = await adult('mo-em-a');
    const b = await adult('mo-em-b');
    const id = await startConv(a, b);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto('/messages');
    await expect(page.getByRole('heading', { level: 1, name: 'Messages' })).toBeVisible();
    const row = page.locator('a.messages-row', { hasText: b.username });
    await expect(row.locator('.messages-row__preview')).toHaveText('No messages yet. Say hello.');
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/messages/${id}$`));
    await expect(page.getByRole('heading', { level: 1, name: b.username })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Messages' })).toHaveAttribute('href', '/messages');
    await expect(page.getByText('No messages yet. Say hello below.')).toBeVisible();
    const input = page.getByLabel('Write a message');
    await expect(input).toHaveAttribute('placeholder', 'Write a message…');
    await expect(input).toHaveAttribute('maxlength', '3000');
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await expect(send).toBeDisabled();
    await input.fill('   ');
    await expect(send).toBeDisabled();
    await shot(page, 'o-conversation-empty');
  });

  test('opened by address, the header says "Conversation" and the thread still works', async ({ page }) => {
    const a = await adult('mo-ad-a');
    const b = await adult('mo-ad-b');
    const id = await startConv(a, b);
    await say(b, id, `By address ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto(`/messages/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Conversation');
    await expect(bubbleWith(page, `By address ${RUN}`)).toBeVisible();
  });

  test('sending: the message appears as mine, the box empties, the other person reads it, and the row shows it in the inbox', async ({ page }) => {
    const a = await adult('mo-sd-a');
    const b = await adult('mo-sd-b');
    const id = await startConv(a, b);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto('/messages');
    await page.locator('a.messages-row', { hasText: b.username }).click();

    const text = `Hello from A ${RUN} ${Date.now()}`;
    const input = page.getByLabel('Write a message');
    await input.fill(text);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(bubbleWith(page, text)).toHaveClass(/conversation-bubble--mine/);
    await expect(input).toHaveValue('');
    await expect(page.getByText('No messages yet. Say hello below.')).toHaveCount(0);

    const rows = await db().message.findMany({ where: { conversationId: id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].senderId).toBe(a.userId);
    expect(rows[0].contentText).toBe(text);
    expect(rows[0].readAt).toBeNull();
    const theirs = await api('GET', `/conversations/${id}/messages`, { token: b.token });
    expect(theirs.status).toBe(200);
    expect((theirs.body.items as Array<{ contentText: string }>).map((m) => m.contentText)).toEqual([text]);

    // A second message goes below the first; the Enter key sends too.
    const second = `Second from A ${RUN} ${Date.now()}`;
    await input.fill(second);
    await input.press('Enter');
    await expect(bubbleWith(page, second)).toBeVisible();
    const order = await thread(page).locator('.conversation-bubble__text').allTextContents();
    expect(order).toEqual([text, second]);

    await page.getByRole('link', { name: '← Messages' }).click();
    await expect(page.locator('a.messages-row', { hasText: b.username }).locator('.messages-row__preview')).toHaveText(second);
  });

  test('receiving: the inbox shows an unread count, opening the thread reads it, and the count is gone afterwards', async ({ page }) => {
    const a = await adult('mo-rc-a');
    const b = await adult('mo-rc-b');
    const id = await startConv(b, a);
    await say(b, id, `One ${RUN}`);
    await say(b, id, `Two ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto('/messages');
    const row = page.locator('a.messages-row', { hasText: b.username });
    await expect(row).toHaveClass(/messages-row--unread/);
    await expect(row.getByLabel('2 unread')).toBeVisible();
    await expect(row.locator('.messages-row__preview')).toHaveText(`Two ${RUN}`);

    await row.click();
    await expect(bubbleWith(page, `One ${RUN}`)).toBeVisible();
    await expect(bubbleWith(page, `Two ${RUN}`)).toBeVisible();
    // Theirs are not marked as mine, and they come in the order they were sent.
    await expect(bubbleWith(page, `One ${RUN}`)).not.toHaveClass(/conversation-bubble--mine/);
    expect(await thread(page).locator('.conversation-bubble__text').allTextContents()).toEqual([`One ${RUN}`, `Two ${RUN}`]);

    await expect.poll(() => db().message.count({ where: { conversationId: id, senderId: b.userId, readAt: null } })).toBe(0);
    await page.getByRole('link', { name: '← Messages' }).click();
    const after = page.locator('a.messages-row', { hasText: b.username });
    await expect(after).not.toHaveClass(/messages-row--unread/);
    await expect(after.getByLabel(/unread/)).toHaveCount(0);
    const list = await api('GET', '/conversations', { token: a.token });
    expect((list.body.items as Array<{ id: string; unreadCount: number }>).find((c) => c.id === id)?.unreadCount).toBe(0);
  });

  test('a reply from the other person shows after a reload, under the first message', async ({ page }) => {
    const a = await adult('mo-rp-a');
    const b = await adult('mo-rp-b');
    const id = await startConv(a, b);
    await say(a, id, `Question ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto(`/messages/${id}`);
    await expect(bubbleWith(page, `Question ${RUN}`)).toBeVisible();
    await say(b, id, `Answer ${RUN}`);
    await page.reload();
    expect(await thread(page).locator('.conversation-bubble__text').allTextContents()).toEqual([`Question ${RUN}`, `Answer ${RUN}`]);
  });

  test('a long thread shows the newest messages and "Load earlier messages" brings the older ones, in order', async ({ page }) => {
    const a = await adult('mo-lg-a');
    const b = await adult('mo-lg-b');
    const id = await startConv(a, b);
    for (let i = 1; i <= 32; i++) await say(i % 2 ? a : b, id, `Line ${String(i).padStart(2, '0')} ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto(`/messages/${id}`);
    await expect(bubbleWith(page, `Line 32 ${RUN}`)).toBeVisible();
    await expect(page.getByText(`Line 01 ${RUN}`)).toHaveCount(0);
    await page.getByRole('button', { name: 'Load earlier messages' }).click();
    await expect(page.getByText(`Line 01 ${RUN}`)).toBeVisible();
    const all = await thread(page).locator('.conversation-bubble__text').allTextContents();
    expect(all).toEqual(Array.from({ length: 32 }, (_, i) => `Line ${String(i + 1).padStart(2, '0')} ${RUN}`));
    await expect(page.getByRole('button', { name: 'Load earlier messages' })).toHaveCount(0);
  });

  test('a message that is only text with angle brackets is shown as text, never as markup', async ({ page }) => {
    const a = await adult('mo-xs-a');
    const b = await adult('mo-xs-b');
    const id = await startConv(a, b);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto(`/messages/${id}`);
    const text = `<b>bold</b> <img src=x onerror=alert(1)> ${RUN}`;
    await page.getByLabel('Write a message').fill(text);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(bubbleWith(page, RUN).locator('.conversation-bubble__text')).toHaveText(text);
    await expect(thread(page).locator('b, img')).toHaveCount(0);
  });
});

test.describe('a conversation: errors and refusals', () => {
  test('a conversation that does not exist: "Conversation not found." with a way back; so does an id that is no id at all', async ({ page }) => {
    const a = await adult('mo-nf-a');
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto(`/messages/${noSuchId}`);
    await expect(page.getByText('Conversation not found.')).toBeVisible();
    const back = page.getByRole('link', { name: 'Back to messages' });
    await expect(back).toHaveAttribute('href', '/messages');
    await expect(page.getByLabel('Write a message')).toHaveCount(0);
    await back.click();
    await expect(page).toHaveURL(/\/messages$/);
    await page.goto(`/messages/not-a-conversation-${RUN}`);
    await expect(page.getByText('Conversation not found.')).toBeVisible();
  });

  test('someone who is not in the conversation gets the same "not found", and can neither read nor write', async ({ page }) => {
    const a = await adult('mo-np-a');
    const b = await adult('mo-np-b');
    const outsider = await adult('mo-np-c');
    const id = await startConv(a, b);
    await say(a, id, `Private ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, outsider);
    await page.goto(`/messages/${id}`);
    await expect(page.getByText('Conversation not found.')).toBeVisible();
    await expect(page.getByText(`Private ${RUN}`)).toHaveCount(0);
    const read = await api('GET', `/conversations/${id}/messages`, { token: outsider.token });
    expect(read.status).toBe(404);
    const write = await api('POST', `/conversations/${id}/messages`, { token: outsider.token, body: { contentText: 'let me in' } });
    expect(write.status).toBe(404);
    // The message was not written, and the answer is the same as for an id that does not exist.
    expect(await messageCount(id)).toBe(1);
    const none = await api('GET', `/conversations/${noSuchId}/messages`, { token: outsider.token });
    expect(none.status).toBe(read.status);
    expect(none.body.message).toBe(read.body.message);
    // The outsider's inbox does not list it.
    const list = await api('GET', '/conversations', { token: outsider.token });
    expect((list.body.items as Array<{ id: string }>).some((c) => c.id === id)).toBe(false);
  });

  test('the thread cannot be read: the error line and "Try again", which then shows the thread', async ({ page }) => {
    const a = await adult('mo-er-a');
    const b = await adult('mo-er-b');
    const id = await startConv(a, b);
    await say(b, id, `Behind the error ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await failReadOnce(page, new RegExp(`/conversations/${id}/messages`), 500);
    await page.goto(`/messages/${id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this conversation. Please try again shortly.' })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Messages' })).toBeVisible();
    await shot(page, 'o-conversation-load-error');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(bubbleWith(page, `Behind the error ${RUN}`)).toBeVisible();
    await expect(page.getByText('Couldn’t load this conversation')).toHaveCount(0);
  });

  test('a send that fails keeps the words in the box, writes nothing, and the next try goes through', async ({ page }) => {
    const a = await adult('mo-sf-a');
    const b = await adult('mo-sf-b');
    const id = await startConv(a, b);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto(`/messages/${id}`);
    let refuse = true;
    await page.route(new RegExp(`/conversations/${id}/messages$`), (route) => {
      if (route.request().method() !== 'POST' || !refuse) return route.continue();
      refuse = false;
      return route.fulfill({
        status: 500,
        headers: { 'access-control-allow-origin': URLS.web, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'QA forced failure' }),
      });
    });
    const text = `Kept ${RUN} ${Date.now()}`;
    const input = page.getByLabel('Write a message');
    await input.fill(text);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.messages-status--error')).toBeVisible();
    await expect(input).toHaveValue(text);
    expect(await messageCount(id)).toBe(0);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(bubbleWith(page, text)).toBeVisible();
    await expect(page.locator('.messages-status--error')).toHaveCount(0);
    expect(await messageCount(id)).toBe(1);
  });

  test('a blocked pair: the person who blocked is told to unblock, the person blocked is told the chat is not found, the history stays readable', async ({ page, browser }) => {
    const blocker = await adult('mo-bl-a');
    const blocked = await adult('mo-bl-b');
    const id = await startConv(blocker, blocked);
    await say(blocker, id, `Before the block ${RUN}`);
    expect((await api('POST', `/users/${blocked.userId}/block`, { token: blocker.token, body: {} })).status).toBe(200);

    // The blocker.
    await page.setViewportSize(DESKTOP);
    await signIn(page, blocker);
    await page.goto(`/messages/${id}`);
    await expect(bubbleWith(page, `Before the block ${RUN}`)).toBeVisible();
    await page.getByLabel('Write a message').fill(`After the block ${RUN}`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: YOU_BLOCKED })).toBeVisible();

    // The person who was blocked.
    const other = await browser.newContext({ viewport: DESKTOP });
    const page2 = await other.newPage();
    await signIn(page2, blocked);
    await page2.goto(`/messages/${id}`);
    await expect(bubbleWith(page2, `Before the block ${RUN}`)).toBeVisible();
    await page2.getByLabel('Write a message').fill(`Reply after the block ${RUN}`);
    await page2.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page2.getByRole('alert').filter({ hasText: 'Conversation not found' })).toBeVisible();
    await other.close();

    // Nothing was written, and the two refusals differ exactly as decided.
    expect(await messageCount(id)).toBe(1);
    const fromBlocker = await api('POST', `/conversations/${id}/messages`, { token: blocker.token, body: { contentText: 'x' } });
    expect(fromBlocker.status).toBe(403);
    expect(fromBlocker.body.message).toBe(YOU_BLOCKED);
    const fromBlocked = await api('POST', `/conversations/${id}/messages`, { token: blocked.token, body: { contentText: 'x' } });
    expect(fromBlocked.status).toBe(404);

    // Unblocking lets the thread carry on.
    expect((await api('DELETE', `/users/${blocked.userId}/block`, { token: blocker.token })).status).toBeLessThan(300);
    await page.reload();
    await page.getByLabel('Write a message').fill(`Friends again ${RUN}`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(bubbleWith(page, `Friends again ${RUN}`)).toBeVisible();
    expect(await messageCount(id)).toBe(2);
  });
});

test.describe('who can start a conversation with whom', () => {
  test('an adult cannot start a chat with a confirmed 17-year-old: the answer is the one for a person who does not exist', async () => {
    const grownUp = await adult('mo-am-a');
    const teen = await confirmedMinor('mo-am-t', 17);
    const res = await api('POST', '/conversations', { token: grownUp.token, body: { recipientId: teen.userId } });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('User not found');
    const ghost = await api('POST', '/conversations', { token: grownUp.token, body: { recipientId: noSuchId } });
    expect(ghost.status).toBe(res.status);
    expect(ghost.body.message).toBe(res.body.message);
    expect(await conversationsBetween(grownUp, teen)).toBe(0);
  });

  test('/messages/new: an adult who looks for a 17-year-old cannot start a chat, whatever the page shows', async ({ page }) => {
    const grownUp = await adult('mo-an-a');
    const teen = await confirmedMinor('mo-an-t', 17);
    await page.setViewportSize(DESKTOP);
    await signIn(page, grownUp);
    await page.goto('/messages/new');
    await page.getByRole('searchbox', { name: 'Search people' }).fill(teen.username);
    const row = page.locator('li.messages-recipient', { hasText: teen.username });
    // The page either does not offer the person at all, or it offers them and the server refuses with "User not found";
    // in both cases no conversation exists afterwards and the page stays on /messages/new.
    await expect(row.or(page.getByText(`No one matches “${teen.username}”.`))).toBeVisible();
    if (await row.count()) {
      await row.getByRole('button', { name: 'Message' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'User not found' })).toBeVisible();
    }
    await expect(page).toHaveURL(/\/messages\/new$/);
    expect(await conversationsBetween(grownUp, teen)).toBe(0);
    await shot(page, 'o-adult-looks-for-minor');
  });

  test('a 17-year-old can write to an adult, and the adult can then reply in that thread and see it in the inbox', async ({ page }) => {
    const grownUp = await adult('mo-ma-a');
    const teen = await confirmedMinor('mo-ma-t', 17);
    const id = await startConv(teen, grownUp);
    await say(teen, id, `Hello from the 17-year-old ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, grownUp);
    await page.goto('/messages');
    const row = page.locator('a.messages-row', { hasText: teen.username });
    await expect(row.getByLabel('1 unread')).toBeVisible();
    await row.click();
    await expect(bubbleWith(page, `Hello from the 17-year-old ${RUN}`)).toBeVisible();
    await page.getByLabel('Write a message').fill(`Reply from the adult ${RUN}`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(bubbleWith(page, `Reply from the adult ${RUN}`)).toHaveClass(/conversation-bubble--mine/);
    expect(await messageCount(id)).toBe(2);
    expect(await conversationsBetween(grownUp, teen)).toBe(1);
  });

  test('a person under 16 has no messaging: the inbox, the new-message page and a thread all say so, with no "Try again"', async ({ page }) => {
    const young = await confirmedMinor('mo-u16', 14);
    const a = await adult('mo-u16-a');
    const b = await adult('mo-u16-b');
    const id = await startConv(a, b);
    await page.setViewportSize(DESKTOP);
    await signIn(page, young);

    await page.goto('/messages');
    await expect(page.getByRole('alert').filter({ hasText: UNDER_16 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);

    await page.goto(`/messages/${id}`);
    await expect(page.getByRole('alert').filter({ hasText: UNDER_16 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByLabel('Write a message')).toHaveCount(0);

    await page.goto('/messages/new');
    await page.getByRole('searchbox', { name: 'Search people' }).fill(a.username);
    const row = page.locator('li.messages-recipient', { hasText: a.username });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Message' }).click();
    await expect(page.getByRole('alert').filter({ hasText: UNDER_16 })).toBeVisible();
    expect(await conversationsBetween(young, a)).toBe(0);

    const start = await api('POST', '/conversations', { token: young.token, body: { recipientId: a.userId } });
    expect(start.status).toBe(403);
    expect(start.body.code).toBe('under_16_restricted');
  });

  test('nobody can start a chat with an under-16 account; the answer matches "no such person"', async () => {
    const grownUp = await adult('mo-tu-a');
    const sixteen = await confirmedMinor('mo-tu-s', 16);
    const young = await confirmedMinor('mo-tu-y', 14);
    for (const sender of [grownUp, sixteen]) {
      const res = await api('POST', '/conversations', { token: sender.token, body: { recipientId: young.userId } });
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('User not found');
    }
    expect(await conversationsBetween(grownUp, young)).toBe(0);
    expect(await conversationsBetween(sixteen, young)).toBe(0);
  });

  test('a restricted-pending 16-year-old cannot send: the new-message page says so and links to the consent status', async ({ page }) => {
    const waiting = await pendingMinor('mo-rp', 16);
    const target = await adult('mo-rp-t');
    await page.setViewportSize(DESKTOP);
    await signIn(page, waiting);
    await page.goto('/messages/new');
    await page.getByRole('searchbox', { name: 'Search people' }).fill(target.username);
    const row = page.locator('li.messages-recipient', { hasText: target.username });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Message' }).click();
    const notice = page.getByRole('alert').filter({ hasText: 'Your account is restricted pending guardian consent, so you can’t send messages yet.' });
    await expect(notice).toBeVisible();
    await expect(notice.getByRole('link', { name: 'Check your consent status' })).toHaveAttribute('href', '/guardian-consent');
    expect(await conversationsBetween(waiting, target)).toBe(0);
    const res = await api('POST', '/conversations', { token: waiting.token, body: { recipientId: target.userId } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('guardian_consent_pending');
  });

  test('a person who has blocked someone cannot start a chat with them (told to unblock); the blocked person gets "User not found"', async () => {
    const blocker = await adult('mo-bs-a');
    const blocked = await adult('mo-bs-b');
    expect((await api('POST', `/users/${blocked.userId}/block`, { token: blocker.token, body: {} })).status).toBe(200);
    const fromBlocker = await api('POST', '/conversations', { token: blocker.token, body: { recipientId: blocked.userId } });
    expect(fromBlocker.status).toBe(403);
    expect(fromBlocker.body.message).toBe(YOU_BLOCKED);
    const fromBlocked = await api('POST', '/conversations', { token: blocked.token, body: { recipientId: blocker.userId } });
    expect(fromBlocked.status).toBe(404);
    expect(await conversationsBetween(blocker, blocked)).toBe(0);
  });

  test('/messages/new: pick a person, land in an empty thread named after them; starting again returns the same thread', async ({ page }) => {
    const a = await adult('mo-nw-a');
    const b = await adult('mo-nw-b');
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto('/messages/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New message' })).toBeVisible();
    await expect(page.getByText('Search for someone to message.')).toBeVisible();
    const box = page.getByRole('searchbox', { name: 'Search people' });
    await box.fill(`zz${RUN}nobody`);
    await expect(page.getByText(`No one matches “zz${RUN}nobody”.`)).toBeVisible();
    await box.fill(b.username);
    const row = page.locator('li.messages-recipient', { hasText: b.username });
    await expect(row).toBeVisible();
    // The list uses the default silhouette and no picture (Decision Log #934).
    await expect(row.locator('.sn-default-avatar')).toBeVisible();
    await row.getByRole('button', { name: 'Message' }).click();
    await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: b.username })).toBeVisible();
    await expect(page.getByText('No messages yet. Say hello below.')).toBeVisible();
    const firstUrl = page.url();
    expect(await conversationsBetween(a, b)).toBe(1);

    await page.goto('/messages/new');
    await page.getByRole('searchbox', { name: 'Search people' }).fill(b.username);
    await page.locator('li.messages-recipient', { hasText: b.username }).getByRole('button', { name: 'Message' }).click();
    await expect(page).toHaveURL(firstUrl);
    expect(await conversationsBetween(a, b)).toBe(1);
  });

  test('/messages/new: a search that fails says so with "Try again"', async ({ page }) => {
    const a = await adult('mo-ne-a');
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await page.goto('/messages/new');
    await failReadOnce(page, /\/search\?/, 500);
    await page.getByRole('searchbox', { name: 'Search people' }).fill(`zz${RUN}`);
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(`No one matches “zz${RUN}”.`)).toBeVisible();
  });
});

test.describe('the inbox: states', () => {
  test('signed out, and a person with no conversations (empty state with a way to start one)', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/messages');
    await expect(page.getByText('Log in to see your messages.')).toBeVisible();

    const lonely = await adult('mo-in-a');
    await signIn(page, lonely);
    await page.goto('/messages');
    await expect(page.getByText('You don’t have any messages yet')).toBeVisible();
    const cta = page.getByRole('link', { name: 'Start a conversation' });
    await expect(cta).toHaveAttribute('href', '/messages/new');
    await cta.click();
    await expect(page).toHaveURL(/\/messages\/new$/);
  });

  test('the inbox cannot be read: the error line and "Try again", which then lists the conversation', async ({ page }) => {
    const a = await adult('mo-ie-a');
    const b = await adult('mo-ie-b');
    const id = await startConv(b, a);
    await say(b, id, `Inbox after error ${RUN}`);
    await page.setViewportSize(DESKTOP);
    await signIn(page, a);
    await failReadOnce(page, /\/conversations(\?.*)?$/, 500);
    await page.goto('/messages');
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load your messages. Please try again shortly.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('a.messages-row', { hasText: b.username })).toBeVisible();
  });
});

test.describe('the same pages on a phone', () => {
  test('390 px: inbox, new message and a thread with a very long message fit the screen; the composer and its button are easy to hit', async ({ page }) => {
    const a = await adult('mo-ph-a');
    const b = await adult('mo-ph-b');
    const id = await startConv(b, a);
    await say(b, id, `Unbroken ${'x'.repeat(200)} ${RUN}`);
    await say(b, id, `Long ${'words '.repeat(60)} ${RUN}`);
    await page.setViewportSize(MOBILE);
    await signIn(page, a);

    await page.goto('/messages');
    await expect(page.locator('a.messages-row', { hasText: b.username })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot(page, 'o-inbox-mobile');

    await page.goto('/messages/new');
    await page.getByRole('searchbox', { name: 'Search people' }).fill(b.username);
    await expect(page.locator('li.messages-recipient', { hasText: b.username })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.goto('/messages');
    await page.locator('a.messages-row', { hasText: b.username }).click();
    await expect(page.getByRole('heading', { level: 1, name: b.username })).toBeVisible();
    await expect(page.locator('.conversation-bubble').first()).toBeVisible();
    await expectNoSidewaysScroll(page);
    const input = page.getByLabel('Write a message');
    await expectInsideWidth(input, MOBILE.width);
    await input.fill(`From the phone ${RUN}`);
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await heightAtLeast(send);
    await expectInsideWidth(send, MOBILE.width);
    await send.click();
    await expect(bubbleWith(page, `From the phone ${RUN}`)).toBeVisible();
    await expectNoSidewaysScroll(page);
    for (const bubble of await page.locator('.conversation-bubble').all()) await expectInsideWidth(bubble, MOBILE.width);
    await shot(page, 'o-conversation-mobile');

    // Not found and load error on the phone.
    await page.goto(`/messages/${noSuchId}`);
    await expect(page.getByText('Conversation not found.')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await failReadOnce(page, new RegExp(`/conversations/${id}/messages`), 500);
    await page.goto(`/messages/${id}`);
    await expect(page.getByText('Couldn’t load this conversation. Please try again shortly.')).toBeVisible();
    await heightAtLeast(page.getByRole('button', { name: 'Try again' }));
    await expectNoSidewaysScroll(page);
  });
});

test.describe('the floating Messages window on Community', () => {
  test('collapsed by default as a bar; the bar opens a window, which Collapse and Escape close, and focus goes back to the bar', async ({ page }) => {
    const a = await adult('mo-fw-a');
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, a);
    await page.goto('/community');
    const bar = page.getByRole('button', { name: 'Messages', exact: true });
    await expect(bar).toBeVisible();
    await expect(bar).toHaveAttribute('aria-expanded', 'false');
    await expect(bar).toHaveAttribute('aria-controls', 'community-messages-window');
    await expect(page.getByRole('complementary', { name: 'Messages' })).toHaveCount(0);

    await bar.click();
    const panel = page.getByRole('complementary', { name: 'Messages' });
    await expect(panel).toBeVisible();
    await expect(bar).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.getByRole('heading', { name: 'Messages' })).toBeVisible();
    await expect(panel.getByRole('searchbox', { name: 'Search messages' })).toBeFocused();
    await expect(panel.getByRole('link', { name: 'New message' })).toHaveAttribute('href', '/messages/new');
    // Nothing yet: the empty state and a way to start.
    await expect(panel.getByText('You don’t have any messages yet')).toBeVisible();
    await expect(panel.getByText('Send and receive messages with people you follow on Soccernity.')).toBeVisible();
    await expect(panel.getByRole('link', { name: 'Start a conversation' })).toHaveAttribute('href', '/messages/new');
    await shot(page, 'o-window-open-desktop');

    await panel.getByRole('button', { name: 'Collapse messages' }).click();
    await expect(panel).toHaveCount(0);
    await expect(bar).toHaveAttribute('aria-expanded', 'false');
    await expect(bar).toBeFocused();

    await bar.click();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(bar).toBeFocused();
    // The window stays closed after a reload.
    await page.reload();
    await expect(page.getByRole('complementary', { name: 'Messages' })).toHaveCount(0);
  });

  test('with conversations: the bar tells there is something unread, opening the window lists it, and opening the thread clears the sign', async ({ page }) => {
    const a = await adult('mo-fu-a');
    const b = await adult('mo-fu-b');
    const id = await startConv(b, a);
    await say(b, id, `Window unread ${RUN}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, a);
    await page.goto('/community');
    const bar = page.getByRole('button', { name: 'Messages, unread messages' });
    await expect(bar).toBeVisible();
    await bar.click();
    const panel = page.getByRole('complementary', { name: 'Messages' });
    const row = panel.getByText(b.username);
    await expect(row).toBeVisible();
    await expect(panel.getByText(`Window unread ${RUN}`)).toBeVisible();
    // The search box narrows the list; a name nobody has says so.
    const search = panel.getByRole('searchbox', { name: 'Search messages' });
    await search.fill(`zz${RUN}`);
    await expect(panel.getByText('No conversations match that name.')).toBeVisible();
    await search.fill(b.username);
    await expect(row).toBeVisible();
    // Reading the thread by address marks it read; the bar then no longer says unread.
    expect((await api('PATCH', `/conversations/${id}/read`, { token: a.token })).status).toBe(200);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Messages', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Messages, unread messages' })).toHaveCount(0);
  });

  test('the window cannot read the inbox: the error line and "Try again", which then lists the conversation', async ({ page }) => {
    const a = await adult('mo-fe-a');
    const b = await adult('mo-fe-b');
    const id = await startConv(b, a);
    await say(b, id, `Window after error ${RUN}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, a);
    await failReadOnce(page, /\/conversations(\?.*)?$/, 500);
    await page.goto('/community');
    await page.getByRole('button', { name: /^Messages/ }).click();
    const panel = page.getByRole('complementary', { name: 'Messages' });
    await expect(panel.getByRole('alert').filter({ hasText: 'Couldn’t load your messages. Please try again shortly.' })).toBeVisible();
    await panel.getByRole('button', { name: 'Try again' }).click();
    await expect(panel.getByText(b.username)).toBeVisible();
  });

  test('an under-16 account is told this is not available, with no "Try again"', async ({ page }) => {
    const young = await confirmedMinor('mo-fy', 14);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, young);
    await page.goto('/community');
    await page.getByRole('button', { name: /^Messages/ }).click();
    const panel = page.getByRole('complementary', { name: 'Messages' });
    await expect(panel.getByRole('alert').filter({ hasText: UNDER_16 })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });

  test('the bar and window keep inside the screen at 1440, 1280, 1000 and 830 px', async ({ page }) => {
    const a = await adult('mo-fi-a');
    await signIn(page, a);
    for (const width of [1440, 1280, 1000, 830]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/community');
      const bar = page.getByRole('button', { name: 'Messages', exact: true });
      await expect(bar).toBeVisible();
      await expectInsideWidth(bar, width);
      await bar.click();
      await expectInsideWidth(page.getByRole('complementary', { name: 'Messages' }), width);
      await expectNoSidewaysScroll(page);
      await page.keyboard.press('Escape');
    }
  });
});

test.describe('Community side rails and the Messages bar at each width', () => {
  const rails = (page: Page) => ({
    trends: page.getByRole('heading', { name: 'Trends for you', exact: true }),
    fixtures: page.getByRole('heading', { name: 'Fixtures', exact: true }),
    suggested: page.getByRole('heading', { name: 'Suggested', exact: true }),
    bar: page.getByRole('button', { name: /^Messages/ }),
    feed: page.locator('.community__center'),
  });

  const WIDTHS: Array<{ width: number; left: boolean; right: boolean; bar: boolean }> = [
    { width: 1440, left: true, right: true, bar: true },
    { width: 1280, left: true, right: true, bar: true },
    { width: 1279, left: false, right: true, bar: true },
    { width: 1080, left: false, right: true, bar: true },
    { width: 1079, left: false, right: false, bar: true },
    { width: 821, left: false, right: false, bar: true },
    { width: 820, left: false, right: false, bar: false },
    { width: 390, left: false, right: false, bar: false },
  ];

  for (const w of WIDTHS) {
    test(`${w.width} px: left rail ${w.left ? 'shown' : 'hidden'}, right rail ${w.right ? 'shown' : 'hidden'}, Messages bar ${w.bar ? 'shown' : 'not shown'}, no sideways scroll`, async ({ page }) => {
      const a = await adult(`mo-rl-${w.width}`);
      await page.setViewportSize({ width: w.width, height: 900 });
      await signIn(page, a);
      await page.goto('/community');
      const r = rails(page);
      await expect(r.feed).toBeVisible();
      // The centre column always has room for the feed.
      await expectInsideWidth(r.feed, w.width);
      for (const [name, shown, locator] of [
        ['left rail', w.left, r.trends],
        ['Fixtures', w.right, r.fixtures],
        ['Suggested', w.right, r.suggested],
      ] as const) {
        if (shown) await expect(locator, name).toBeVisible();
        else await expect(locator, name).toBeHidden();
      }
      if (w.bar) await expect(r.bar).toBeVisible();
      else await expect(r.bar).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      if (w.width === 1440 || w.width === 1000 || w.width === 390) await shot(page, `o-rails-${w.width}`);
    });
  }

  test('resizing the window changes the layout without a reload: the bar and the right rail leave on a narrow screen and come back', async ({ page }) => {
    const a = await adult('mo-rs-a');
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, a);
    await page.goto('/community');
    const r = rails(page);
    await expect(r.bar).toBeVisible();
    await expect(r.suggested).toBeVisible();
    await page.setViewportSize({ width: 800, height: 900 });
    await expect(r.bar).toHaveCount(0);
    await expect(r.suggested).toBeHidden();
    await expect(r.trends).toBeHidden();
    await expectNoSidewaysScroll(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(r.bar).toBeVisible();
    await expect(r.suggested).toBeVisible();
    await expect(r.trends).toBeVisible();
  });

  test('at 390 px nothing floats over the feed and the Messages page is the way to messages', async ({ page }) => {
    const a = await adult('mo-rn-a');
    const b = await adult('mo-rn-b');
    const id = await startConv(b, a);
    await say(b, id, `Phone inbox ${RUN}`);
    await page.setViewportSize(MOBILE);
    await signIn(page, a);
    await page.goto('/community');
    await expect(page.locator('.community__center')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Messages' })).toHaveCount(0);
    await expect(page.locator('.msg-bar, .chat-tray')).toHaveCount(0);
    await page.goto('/messages');
    await expect(page.locator('a.messages-row', { hasText: b.username })).toBeVisible();
  });
});
