import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { api, db } from '../support/helpers';
import { DESKTOP, MOBILE, RUN, adult, expectNoSidewaysScroll, signIn, type Verified } from '../support/q5-community';

// FX18 (founder decision 2026-12-30), Bants in real Chrome against the real API, at desktop and 390px:
//   a room that is not active offers nobody "Join" (the list) or "Add to My Bants" (its page);
//   someone who joined can still leave or remove it, by mouse or keyboard, and focus is not lost;
//   a page opened before the room was switched off shows the server's refusal inside the card, which stays when the card
//   then updates and Join goes (FX19);
//   the create dialog is headed "Create a room" and its button reads "Create".
// Screenshots go to the test's output folder, which the workflow uploads with its results.

const INACTIVE_SENTENCE = 'This Banter Room is not active right now. You can still read it, but posting, joining and changing topics are closed.';

let creator: Verified;
let made = 0;

test.beforeAll(async () => {
  creator = await adult('fx18-creator');
});

type Room = { id: string; name: string };

async function makeRoom(label: string): Promise<Room> {
  made += 1;
  // Padded, so that searching for one name never also finds a longer one.
  const name = `Fx18 ${label} ${RUN} ${String(made).padStart(3, '0')}`;
  const res = await api('POST', '/banter-rooms', { token: creator.token, body: { name, scopeType: 'topic' } });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
  return { id: res.body.id as string, name };
}

async function join(who: Verified, room: Room): Promise<void> {
  expect((await api('POST', `/banter-rooms/${room.id}/join`, { token: who.token })).status).toBe(200);
}

async function switchOff(room: Room): Promise<void> {
  const res = await api('PATCH', `/banter-rooms/${room.id}/status`, { token: creator.token, body: { status: 'inactive' } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

const memberRows = (room: Room, who: Verified) => db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: who.userId } });

/** The room's card in the list, found through the search box (the list holds rooms from other tests too). */
async function findInList(page: Page, room: Room): Promise<Locator> {
  await page.goto('/banter');
  // The search runs after a pause in typing and reloads the list: wait for it before pressing anything.
  const searched = page.waitForResponse((r) => new URL(r.url()).searchParams.get('q') === room.name);
  await page.getByRole('searchbox', { name: 'Search rooms by name' }).fill(room.name);
  await searched;
  await expect(page.locator('.banter-room-list > li')).toHaveCount(1);
  const card = page.locator('.banter-room-list > li').filter({ hasText: room.name });
  await expect(card).toBeVisible();
  return card;
}

/** What is wrong with the card's layout, or nothing: a part outside the card, or two parts on top of each other. */
async function cardProblems(card: Locator): Promise<string[]> {
  return card.evaluate((li) => {
    const problems: string[] = [];
    const outer = li.getBoundingClientRect();
    const parts = Array.from(li.querySelectorAll('.banter-room__link, .banter-join, .report-action__trigger')).map((el) => ({
      name: el.getAttribute('class') ?? el.tagName,
      box: el.getBoundingClientRect(),
    }));
    for (const { name, box } of parts) {
      if (box.left < outer.left - 1 || box.right > outer.right + 1 || box.top < outer.top - 1 || box.bottom > outer.bottom + 1) {
        problems.push(`${name} is outside the card`);
      }
    }
    for (let i = 0; i < parts.length; i += 1) {
      for (let j = i + 1; j < parts.length; j += 1) {
        const a = parts[i].box;
        const b = parts[j].box;
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
          problems.push(`${parts[i].name} overlaps ${parts[j].name}`);
        }
      }
    }
    const roomName = li.querySelector('.banter-room__name')?.getBoundingClientRect();
    if (!roomName || roomName.width < 80) problems.push(`the room name is only ${roomName?.width ?? 0}px wide`);
    return problems;
  });
}

const picture = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

for (const size of [DESKTOP, MOBILE]) {
  const at = `${size.width}px`;

  test.describe(`Bants rooms that are not active, ${at}`, () => {
    test.use({ viewport: size });

    test('someone who has not joined is offered no Join and no Add to My Bants, and the server refuses a join and a post', async ({ page }, info) => {
      const stranger = await adult('fx18-stranger');
      const room = await makeRoom('shut');
      await switchOff(room);
      await signIn(page, stranger);

      const card = await findInList(page, room);
      await expect(card.getByRole('button', { name: /Join|Leave/ })).toHaveCount(0);
      await expect(card.locator('.banter-join')).toHaveCount(0);
      await expect(card.getByRole('img', { name: 'Inactive room' })).toBeVisible();
      const report = card.getByRole('button', { name: 'Report', exact: true });
      await expect(report).toBeVisible();
      expect(await cardProblems(card)).toEqual([]);
      await expectNoSidewaysScroll(page);
      await picture(page, info, `list-not-joined-${size.width}`);

      // Keyboard: Report is the next stop after the room's link, with no button between them.
      const link = card.getByRole('link');
      await link.focus();
      await page.keyboard.press('Tab');
      await expect(report).toBeFocused();

      await link.click();
      await expect(page.locator('.banter-room-page__inactive-pill')).toHaveText('Inactive');
      await expect(page.getByText('This room is not active. New posts are turned off.')).toBeVisible();
      await expect(page.getByRole('button', { name: /My Bants/ })).toHaveCount(0);
      await expect(page.locator('.banter-join')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Report room' })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, info, `room-not-added-${size.width}`);

      const refusedJoin = await api('POST', `/banter-rooms/${room.id}/join`, { token: stranger.token });
      expect([refusedJoin.status, refusedJoin.body.message]).toEqual([403, INACTIVE_SENTENCE]);
      const refusedPost = await api('POST', `/banter-rooms/${room.id}/posts`, { token: stranger.token, body: { contentText: `Late ${RUN}` } });
      expect([refusedPost.status, refusedPost.body.message]).toEqual([403, INACTIVE_SENTENCE]);
      expect(await memberRows(room, stranger)).toBe(0);
    });

    for (const way of ['mouse', 'keyboard'] as const) {
      test(`someone who joined leaves it in the list by ${way}: the button goes and focus stays in the card`, async ({ page }) => {
        const member = await adult('fx18-leaver');
        const room = await makeRoom('leave');
        await join(member, room);
        await switchOff(room);
        await signIn(page, member);

        const card = await findInList(page, room);
        const link = card.getByRole('link');
        const leave = card.getByRole('button', { name: 'Leave', exact: true });
        await expect(leave).toBeVisible();
        if (way === 'mouse') {
          await leave.click();
        } else {
          await link.focus();
          await page.keyboard.press('Tab');
          await expect(leave).toBeFocused();
          await page.keyboard.press('Enter');
        }

        await expect(card.getByRole('button', { name: /Join|Leave|Leaving/ })).toHaveCount(0);
        await expect(card.locator('.banter-join')).toHaveCount(0);
        await expect(link).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(card.getByRole('button', { name: 'Report', exact: true })).toBeFocused();
        expect(await cardProblems(card)).toEqual([]);
        expect(await memberRows(room, member)).toBe(0);
        expect((await api('POST', `/banter-rooms/${room.id}/join`, { token: member.token })).status).toBe(403);
      });

      test(`someone who added it removes it on the room page by ${way}: the button goes and focus moves to the feed`, async ({ page }, info) => {
        const member = await adult('fx18-remover');
        const room = await makeRoom('remove');
        const said = `Said while it was open ${RUN}`;
        expect([200, 201]).toContain((await api('POST', `/banter-rooms/${room.id}/posts`, { token: creator.token, body: { contentText: said } })).status);
        await join(member, room);
        await switchOff(room);
        await signIn(page, member);
        await page.goto(`/banter/${room.id}`);
        await expect(page.getByText(said)).toBeVisible();

        const saved = page.getByRole('button', { name: 'In My Bants' });
        await expect(saved).toBeVisible();
        if (way === 'mouse') {
          await picture(page, info, `room-added-${size.width}`);
          await saved.click();
        } else {
          await page.getByRole('button', { name: 'Report room' }).focus();
          await page.keyboard.press('Tab');
          await expect(saved).toBeFocused();
          await page.keyboard.press('Enter');
        }

        await expect(page.getByRole('button', { name: /My Bants|Removing/ })).toHaveCount(0);
        await expect(page.locator('.banter-join')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Room feed' })).toBeFocused();
        // The next Tab goes on into the feed, not back to the top of the page.
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => document.activeElement?.closest('.banter-room-page__section') !== null)).toBe(true);
        await expectNoSidewaysScroll(page);
        if (way === 'keyboard') await picture(page, info, `room-removed-${size.width}`);
        expect(await memberRows(room, member)).toBe(0);

        await page.reload();
        await expect(page.getByText(said)).toBeVisible();
        await expect(page.getByRole('button', { name: /My Bants/ })).toHaveCount(0);
      });
    }

    test('a room switched off while the list is open: Join shows the server’s refusal inside the card, at every width', async ({ page }, info) => {
      const late = await adult('fx18-late');
      const room = await makeRoom('late');
      await signIn(page, late);
      const card = await findInList(page, room);
      const button = card.getByRole('button', { name: 'Join', exact: true });
      await expect(button).toBeVisible();
      await switchOff(room);

      await button.click();
      await expect(card.getByRole('alert')).toHaveText(INACTIVE_SENTENCE);
      await expect(button).toHaveCount(0);
      await expect(card.getByRole('img', { name: 'Inactive room' })).toBeVisible();
      await picture(page, info, `list-refused-${size.width}`);
      // Side by side and stacked rows alike.
      const widths = size.width === DESKTOP.width ? [1328, 1280, 1101, 900, 701] : [700, 390, 360, 320];
      for (const width of widths) {
        await page.setViewportSize({ width, height: size.height });
        await picture(page, info, `list-refused-at-${width}`);
        // Soft, so that one run reports every width that is wrong.
        expect.soft(await cardProblems(card), `${width}px`).toEqual([]);
        await expectNoSidewaysScroll(page);
      }
      expect(await memberRows(room, late)).toBe(0);
    });

    for (const way of ['mouse', 'keyboard'] as const) {
      test(`the create dialog is headed "Create a room" and "Create" makes the room by ${way}`, async ({ page }, info) => {
        const author = await adult('fx18-author');
        await signIn(page, author);
        await page.goto('/banter');
        const opener = page.getByRole('button', { name: 'Create a room' });
        if (way === 'mouse') {
          await opener.click();
        } else {
          await opener.focus();
          await page.keyboard.press('Enter');
        }
        const dialog = page.getByRole('dialog', { name: 'Create a room' });
        await expect(dialog.getByRole('heading', { name: 'Create a room' })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Post' })).toHaveCount(0);
        const create = dialog.getByRole('button', { name: 'Create', exact: true });
        await expect(create).toBeDisabled();
        const name = `Fx18 made by ${way} ${RUN} ${size.width}`;
        await expect(dialog.getByLabel('Title')).toBeFocused();
        await page.keyboard.type(name);
        await expect(create).toBeEnabled();
        await picture(page, info, `create-dialog-${size.width}-${way}`);
        if (way === 'mouse') {
          await create.click();
        } else {
          await create.focus();
          await page.keyboard.press('Enter');
        }
        await page.waitForURL(/\/banter\/[0-9a-f-]{36}$/);
        await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
        expect(await db().banterRoom.count({ where: { name } })).toBe(1);
      });
    }
  });
}
