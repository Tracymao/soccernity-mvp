import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db } from '../support/helpers';
import { URLS } from '../support/stack';
import { DESKTOP, MOBILE, RUN, adult, expectNoSidewaysScroll, expectTapTargets, signIn, type Verified } from '../support/q5-community';
import { confirmModeration } from '../support/admin-ui';

// "Report room" on the room page (PR #1442) and in the room list, in real Chrome against the real API.
//   web UI : apps/web/src/pages/BanterRoomPage.tsx, BanterPage.tsx, banter/BanterRoomControls.css

const NARROW = { width: 320, height: 720 } as const;

let creator: Verified;
let reader: Verified;
let phone: Verified;

test.beforeAll(async () => {
  creator = await adult('rr-creator');
  reader = await adult('rr-reader');
  phone = await adult('rr-phone');
});

async function makeRoom(label: string): Promise<{ id: string; name: string }> {
  const name = `${label} ${RUN} ${Date.now() % 100000}`;
  const res = await api('POST', '/banter-rooms', { token: creator.token, body: { name, scopeType: 'topic' } });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
  return { id: res.body.id as string, name };
}

const reportRoom = (page: Page) => page.getByRole('button', { name: 'Report room', exact: true });
const reportsFor = (roomId: string) => db().report.findMany({ where: { targetType: 'banter_room', targetId: roomId } });
const listRow = (page: Page, name: string) => page.locator('.banter-room-list li').filter({ hasText: name });

test('signed out: the room page offers no report', async ({ page }) => {
  const room = await makeRoom('Signed out');
  await page.goto(`/banter/${room.id}`);
  await expect(page.getByRole('link', { name: /log ?in/i }).first()).toBeVisible();
  await expect(reportRoom(page)).toHaveCount(0);
});

test('the creator is offered no report, on the room page or in the list', async ({ page }) => {
  const room = await makeRoom('Own room');
  await signIn(page, creator);
  await page.goto(`/banter/${room.id}`);
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(room.name) })).toBeVisible();
  await expect(reportRoom(page)).toHaveCount(0);

  await page.goto('/banter');
  await page.getByRole('searchbox', { name: 'Search rooms by name' }).fill(room.name);
  await expect(listRow(page, room.name)).toBeVisible();
  await expect(listRow(page, room.name).getByRole('button', { name: 'Report', exact: true })).toHaveCount(0);
});

test('someone else still sees Report in the list', async ({ page }) => {
  const room = await makeRoom('Listed');
  await signIn(page, reader);
  await page.goto('/banter');
  await page.getByRole('searchbox', { name: 'Search rooms by name' }).fill(room.name);
  await expect(listRow(page, room.name).getByRole('button', { name: 'Report', exact: true })).toBeVisible();
});

test('by keyboard: report a room from its page, once, and a moderator finds it in the queue', async ({ page, browser }) => {
  const room = await makeRoom('Keyboard');
  await page.setViewportSize(DESKTOP);
  await signIn(page, reader);
  await page.goto(`/banter/${room.id}`);
  const trigger = reportRoom(page);
  const dialog = page.getByRole('dialog');

  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('heading', { name: 'Report this room' })).toBeVisible();
  await expect(dialog.getByRole('radio').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await reportsFor(room.id)).toEqual([]);

  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('radio').first()).toBeFocused();
  await page.keyboard.press('Space');
  const submit = dialog.getByRole('button', { name: 'Submit report' });
  await expect(submit).toBeEnabled();
  await submit.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Reported, thanks')).toBeVisible();
  await page.keyboard.press('Enter'); // focus is on Close
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Reported', { exact: true })).toBeVisible();

  const rows = await reportsFor(room.id);
  expect(rows).toHaveLength(1);
  expect(rows[0].reporterId).toBe(reader.userId);
  expect(rows[0].status).toBe('open');

  // A second report by the same person, after a reload, keeps the one open report.
  await page.reload();
  await reportRoom(page).click();
  await dialog.getByRole('radio', { name: 'Spam or scam' }).check();
  await dialog.getByRole('button', { name: 'Submit report' }).click();
  await expect(dialog.getByText('Reported, thanks')).toBeVisible();
  expect(await reportsFor(room.id)).toHaveLength(1);

  // It reaches the queue and can be acted on there.
  const moderator = await createQaAdmin('moderator', `Room Report Mod ${RUN}`);
  const admin = await adminPageAs(browser, moderator.token);
  await admin.goto(`${URLS.admin}/moderation`);
  // The queue names the reported thing (here the room) by the start of its id; the report's page by the report's.
  const short = (rows[0].id as string).slice(0, 8);
  const queueRow = admin.locator('.mod-table__row').filter({ hasText: room.id.slice(0, 8) });
  await expect(queueRow).toContainText('Bants room');
  await queueRow.getByRole('link', { name: /Review/ }).click();
  await expect(admin.getByRole('heading', { name: `Report #${short}` })).toBeVisible();
  await confirmModeration(admin, 'Deactivate Room', 'Deactivate this room?');
  await expect(admin).toHaveURL(`${URLS.admin}/moderation`);
  expect((await db().banterRoom.findUnique({ where: { id: room.id } })).status).toBe('inactive');
  await admin.context().close();

  // The room page of a deactivated room: no post box, and the report is still offered.
  await page.goto(`/banter/${room.id}`);
  await expect(page.getByText('This room is not active. New posts are turned off.')).toBeVisible();
  await expect(page.getByPlaceholder(/say something to/i)).toHaveCount(0);
  await expect(reportRoom(page)).toBeVisible();
});

for (const size of [MOBILE, NARROW]) {
  test(`at ${size.width} px the words line up with the title and keep a 44 px target`, async ({ page }) => {
    const room = await makeRoom('A long room name that pushes the report words underneath it on a phone');
    await page.setViewportSize(size);
    await signIn(page, phone);
    await page.goto(`/banter/${room.id}`);
    const trigger = reportRoom(page);
    await expect(trigger).toBeVisible();

    const title = (await page.locator('.banter-room-page__name').boundingBox())!;
    const words = await trigger.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const { x, y } = range.getBoundingClientRect();
      return { x, y };
    });
    expect(words.y, 'the report words sit under this long title').toBeGreaterThanOrEqual(title.y + title.height - 1);
    expect(Math.abs(words.x - title.x), `words start at ${words.x}, the title at ${title.x}`).toBeLessThanOrEqual(1);
    await expectTapTargets(trigger);
    await expectNoSidewaysScroll(page);

    await trigger.click();
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Report this room' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
