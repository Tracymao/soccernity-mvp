import { test, expect, type Page, type Browser } from '@playwright/test';
import { adminPageAs, api, createQaAdmin } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  dropTalentWeeks,
  failLoads,
  tryAgain,
  failRequests,
  focusIsInside,
  hasFocus,
  nextWeekStart,
  prevWeekStart,
  probeTableFrames,
  seedTalentClip,
  serverNow,
  settled,
  sidewaysOverflow,
  superToken,
  weekNumberOf,
  weekStartFor,
  type Clip,
} from '../support/q6-admin';

// Q6 part d: /talents and /talents/:weekStart. The weekly top-10 rotation on the logged-out Home page, who controls it, and the
// "← Talents" back link. Code: apps/admin/src/pages/talents, services/api/src/modules/public-talents/talents-admin.service.ts,
// public-talents.service.ts (Decision Log #649). Clips are real posts (inputs seeded in Postgres: an adult with a username, an approved
// 20-second video, the author's "Feature on Home" opt-in); every decision (shortlist, caps, publish, public read) is the API's own.

test.use({ viewport: DESKTOP });

let token: string;
let cur: string; // the current week
let next1: string; // the week after
let next2: string;
let past: string;
const touched: string[] = [];
const clips: Clip[] = [];

const community = (w: string) => weekNumberOf(w) % 2 === 1;

test.beforeAll(async () => {
  test.setTimeout(300_000);
  token = await superToken();
  const now = await serverNow(token);
  cur = weekStartFor(now);
  next1 = nextWeekStart(cur);
  next2 = nextWeekStart(next1);
  past = prevWeekStart(cur);
  touched.push(cur, next1, next2, past);
  await dropTalentWeeks(touched);
  for (let i = 0; i < 5; i += 1) clips.push(await seedTalentClip(`tal${'abcde'[i]}`));
});

test.afterAll(async () => {
  await dropTalentWeeks(touched);
});

const put = (week: string, source: 'community' | 'contest', t = token) => api('PUT', `/admin/talents/weeks/${week}/source`, { token: t, body: { source } });
const add = (week: string, clip: Clip, headline: string, extra: Record<string, unknown> = {}, t = token) =>
  api('POST', `/admin/talents/weeks/${week}/items`, { token: t, body: { postId: clip.postId, headline, ...extra } });
const getWeek = async (week: string) => (await api('GET', `/admin/talents/weeks/${week}`, { token })).body;
const publicClips = async () => (await api('GET', '/public/talents/weekend-clips')).body as { source: string | null; items: Array<{ headline: string; username: string; position: number }> };

/**
 * Every test builds the week it needs from scratch (the shared state is only the five seeded clips), so the tests do not depend on
 * each other or on their order. `live` publishes it through the API; the headlines are the ones the tests look for.
 */
async function buildWeek(week: string, count: number, opts: { live?: boolean; source?: 'community' | 'contest'; headlines?: string[] } = {}): Promise<void> {
  await dropTalentWeeks([week]);
  const source = opts.source ?? 'community';
  expect((await put(week, source)).status).toBe(200);
  for (let i = 0; i < count; i += 1) {
    const res = await add(week, clips[i], opts.headlines?.[i] ?? `Headline ${i + 1}`);
    expect(res.status, `adding clip ${i + 1} to ${week}`).toBe(201);
  }
  if (opts.live) expect((await api('POST', `/admin/talents/weeks/${week}/publish`, { token, body: { checked: true } })).status).toBe(200);
}
const LIVE = ['Live headline one', 'Live headline two', 'Live headline three'];

async function openWeek(browser: Browser, week: string, t = token, size = DESKTOP): Promise<Page> {
  const page = await adminPageAs(browser, t);
  await page.setViewportSize(size);
  await page.goto(`/talents/${week}`);
  await settled(page);
  await expect(page.getByRole('link', { name: '← Talents' })).toBeVisible();
  return page;
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------
test('the list shows this week and the next three with their source rotation, status and slots; Open goes to the week; "← Talents" comes back', async ({ browser }) => {
  const page = await adminPageAs(browser, token);
  await page.goto('/talents');
  await settled(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Talents' })).toBeVisible();
  for (const head of ['Week', 'Source', 'Status', 'Slots filled']) await expect(page.locator('.ac-table__row--head').getByText(head, { exact: true })).toBeVisible();
  const rows = page.locator('.tl-weeks-row:not(.ac-table__row--head)');
  expect(await rows.count()).toBeGreaterThanOrEqual(4);
  // Weeks 1 and 3 come from the community, weeks 2 and 4 from past contests.
  for (const w of [cur, next1, next2]) {
    const wk = await getWeek(w);
    const label = community(w) ? 'Community' : 'Contest';
    const row = page.locator('.tl-weeks-row').filter({ hasText: new RegExp(`^Week ${wk.weekNumber} ·`) }).filter({ hasText: label });
    await expect(row.first()).toBeVisible();
  }
  // The list is newest week first, so the current week is not the first row: pick its row by its Open link.
  const first = rows.filter({ has: page.locator(`a[href$="/talents/${cur}"]`) });
  await expect(first.locator('.ac-pill')).toHaveText(/Draft|Scheduled|Live|Ended/);
  await expect(first).toContainText(/\d+ of 10/);
  await first.getByRole('link', { name: 'Open' }).click();
  await expect(page).toHaveURL(new RegExp(`/talents/${cur}$`));
  await page.getByRole('link', { name: '← Talents' }).click();
  await expect(page).toHaveURL(/\/talents$/);
  await page.context().close();
});

test('the list: a server fault shows the message with Try again; Try again loads the weeks', async ({ browser }) => {
  const page = await adminPageAs(browser, token);
  const fault = await failLoads(page, /\/admin\/talents\/weeks$/);
  await page.goto('/talents');
  await settled(page);
  await expect(page.getByRole('alert')).toContainText('Couldn’t load this right now. Please try again.');
  expect(fault.failed()).toBeGreaterThan(0);
  await fault.stop();
  await tryAgain(page);
  await expect(page.locator('.tl-weeks-row').nth(1)).toBeVisible();
  await page.context().close();
});

test('the week page: a week that fails to load keeps the back link and offers Try again; an unknown week start is a plain error', async ({ browser }) => {
  const page = await adminPageAs(browser, token);
  const fault = await failLoads(page, new RegExp(`/admin/talents/weeks/${next1}$`));
  await page.goto(`/talents/${next1}`);
  await settled(page);
  await expect(page.getByRole('link', { name: '← Talents' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText("Couldn't load this right now. Please try again.");
  expect(fault.failed()).toBeGreaterThan(0);
  await fault.stop();
  await tryAgain(page);
  await expect(page.getByLabel('Source')).toBeVisible();
  await page.goto('/talents/2026-01-09');
  await settled(page);
  await expect(page.getByRole('link', { name: '← Talents' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.context().close();
});

test('at 390px the list is not cut off and the page does not scroll sideways', async ({ browser }) => {
  const page = await adminPageAs(browser, token);
  await page.setViewportSize(MOBILE);
  await page.goto('/talents');
  await settled(page);
  await expect(page.locator('.tl-weeks-row').nth(1)).toBeVisible();
  expect(await sidewaysOverflow(page)).toBe(0);
  expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
  await page.context().close();
});

// ---------------------------------------------------------------------------
// Building a week (a week ahead, so nothing is public yet)
// ---------------------------------------------------------------------------
test('an empty week ahead: Draft, 0 of 10 slots, Publish week is off; the shortlist offers the qualifying clips and Add needs a headline', async ({ browser }) => {
  await dropTalentWeeks([next1]);
  expect((await put(next1, 'community')).status).toBe(200);
  const page = await openWeek(browser, next1);
  await expect(page.getByLabel('Source')).toHaveValue('community');
  await expect(page.getByLabel('Source')).toBeEnabled();
  await expect(page.locator('.tl-meta .ac-pill')).toHaveText('Draft');
  await expect(page.getByText('0 of 10 slots filled')).toBeVisible();
  await expect(page.getByText('Only 0 of 10 slots are filled.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish week' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Discard draft' })).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Shortlist' })).toBeVisible();
  await expect(page.getByText('Clips from the last 7 days. Suggestions only.')).toBeVisible();
  const mine = page.locator('.tl-suggestion').filter({ hasText: `@${clips[0].username}` });
  await expect(mine).toBeVisible();
  const addBtn = mine.getByRole('button', { name: 'Add' });
  await expect(addBtn).toBeDisabled();
  await mine.getByLabel(`Headline for @${clips[0].username}`).fill('   ');
  await expect(addBtn).toBeDisabled();
  await mine.getByLabel(`Headline for @${clips[0].username}`).fill('Top bins from distance');
  await addBtn.click();
  const slot = page.locator('.tl-slot').filter({ hasText: `@${clips[0].username}` });
  await expect(slot).toBeVisible();
  await expect(slot.locator('.tl-slot__position')).toHaveText('1');
  await expect(slot.getByLabel('Headline')).toHaveValue('Top bins from distance');
  await expect(page.getByText('1 of 10 slots filled')).toBeVisible();
  await expect(page.locator('.tl-suggestion').filter({ hasText: `@${clips[0].username}` })).toHaveCount(0);
  // With a clip in the week the source cannot be changed any more.
  await expect(page.getByLabel('Source')).toBeDisabled();
  const w = await getWeek(next1);
  expect(w.items).toHaveLength(1);
  expect(w.items[0]).toMatchObject({ headline: 'Top bins from distance', slotType: 'organic', position: 1, qualifies: true });
  // Nothing is public: the week is a draft and a week ahead.
  expect((await publicClips()).items.map((i) => i.headline)).not.toContain('Top bins from distance');
  await page.context().close();
});

test('slots: edit the headline and slot type with Save, move up and down, Sponsored is off for positions 1 to 3, Remove takes the clip out', async ({ browser }) => {
  await buildWeek(next1, 3, { headlines: ['Top bins from distance', 'Second clip headline', 'Third clip headline'] });
  const page = await openWeek(browser, next1);
  const slot = (c: Clip) => page.locator('.tl-slot').filter({ hasText: `@${c.username}` });
  await expect(page.getByText('3 of 10 slots filled')).toBeVisible();
  // Sponsored cannot be chosen in the first three places.
  await expect(slot(clips[0]).getByLabel('Slot type for slot 1').locator('option[value="sponsored"]')).toBeDisabled();

  // Edit a headline: Save appears only when something changed.
  const h = slot(clips[1]).getByLabel('Headline');
  await expect(slot(clips[1]).getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  await h.fill('Renamed second clip');
  // The box already holds the typed words, so wait for the save itself before reading the week.
  const [saved] = await Promise.all([
    page.waitForResponse((r) => /\/admin\/talents\/weeks\/[^/]+\/items\/[^/]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'PATCH'),
    slot(clips[1]).getByRole('button', { name: 'Save', exact: true }).click(),
  ]);
  expect(saved.status()).toBe(200);
  await expect(slot(clips[1]).getByLabel('Headline')).toHaveValue('Renamed second clip');
  expect((await getWeek(next1)).items.find((i: { postId: string }) => i.postId === clips[1].postId).headline).toBe('Renamed second clip');

  await slot(clips[1]).getByLabel('Slot type for slot 2').selectOption('editor_pick');
  await slot(clips[1]).getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await getWeek(next1)).items[1].slotType).toBe('editor_pick');

  // Move up / down, with the ends switched off.
  await expect(slot(clips[0]).getByRole('button', { name: 'Move up' })).toBeDisabled();
  await expect(slot(clips[2]).getByRole('button', { name: 'Move down' })).toBeDisabled();
  await slot(clips[2]).getByRole('button', { name: 'Move up' }).click();
  await expect.poll(async () => (await getWeek(next1)).items.map((i: { postId: string }) => i.postId)).toEqual([clips[0].postId, clips[2].postId, clips[1].postId]);
  await slot(clips[0]).getByRole('button', { name: 'Move down' }).click();
  await expect.poll(async () => (await getWeek(next1)).items.map((i: { postId: string }) => i.postId)).toEqual([clips[2].postId, clips[0].postId, clips[1].postId]);

  // Remove closes the gap.
  await slot(clips[0]).getByRole('button', { name: 'Remove' }).click();
  await expect(slot(clips[0])).toHaveCount(0);
  await expect(page.getByText('2 of 10 slots filled')).toBeVisible();
  expect((await getWeek(next1)).items.map((i: { position: number }) => i.position)).toEqual([1, 2]);
  // It is back in the shortlist.
  await expect(page.locator('.tl-suggestion').filter({ hasText: `@${clips[0].username}` })).toBeVisible();
  await page.context().close();
});

test('the API refuses what the rules refuse, in words, and changes nothing', async () => {
  // Two clips fill positions 1 and 2, so the next clip would sit in position 3, where Sponsored is not allowed.
  await buildWeek(next1, 2);
  const before = (await getWeek(next1)).items.length;
  const dupe = await add(next1, clips[1], 'Again');
  expect(dupe.status).toBe(409);
  expect(dupe.body.message).toBe('This clip is already in this week, or was pulled from it.');
  const blank = await add(next1, clips[3], '   ');
  expect(blank.status).toBe(400);
  expect(blank.body.message).toBe('Every clip needs a headline.');
  const sponsored = await add(next1, clips[3], 'Sponsor me', { slotType: 'sponsored', sponsorName: 'Acme' });
  expect(sponsored.status).toBe(400);
  expect(sponsored.body.message).toBe('Sponsored clips can only sit in positions 4 to 10.');
  const src = await put(next1, 'contest');
  expect(src.status).toBe(409);
  expect(src.body.message).toBe('Remove the clips before changing the source.');
  const notReal = await api('POST', `/admin/talents/weeks/${next1}/items`, { token, body: { postId: '00000000-0000-4000-8000-0000000000d4', headline: 'Ghost' } });
  expect(notReal.status).toBe(409);
  expect(notReal.body.message).toBe('This clip does not qualify for this week.');
  expect((await getWeek(next1)).items).toHaveLength(before);
  const bad = await api('GET', '/admin/talents/weeks/2026-01-09', { token });
  expect(bad.status).toBe(400);
  expect(bad.body.message).toBe('A week starts on day 1, 8, 15 or 22.');
});

test('a week in the past has ended: it cannot be edited, and nothing is created for it', async () => {
  await dropTalentWeeks([past]);
  const res = await add(past, clips[3], 'Too late');
  expect(res.status).toBe(409);
  expect(res.body.message).toBe('This week has ended.');
  const src = await put(past, 'community');
  expect(src.status).toBe(409);
  expect(src.body.message).toBe('This week has ended.');
});

test('publishing needs a clip and the checked box: an empty week and an unchecked publish are refused', async () => {
  await dropTalentWeeks([next2]);
  await buildWeek(next1, 2);
  const empty = await api('POST', `/admin/talents/weeks/${next2}/publish`, { token, body: { checked: true } });
  expect(empty.status).toBe(409);
  expect(empty.body.message).toBe('Add at least one clip before publishing.');
  const unchecked = await api('POST', `/admin/talents/weeks/${next1}/publish`, { token, body: { checked: false } });
  expect(unchecked.status).toBe(400);
  expect(unchecked.body.message).toBe('Confirm that you have checked every clip.');
  expect((await getWeek(next1)).status).toBe('draft');
});

test('Discard draft: the dialog asks first; Cancel changes nothing; confirming deletes the draft and the clips go back to the shortlist', async ({ browser }) => {
  await buildWeek(next1, 2);
  const page = await openWeek(browser, next1);
  await page.getByRole('button', { name: 'Discard draft' }).click();
  const dialog = page.getByRole('dialog', { name: 'Discard this draft?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect((await getWeek(next1)).items.length).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await dialog.getByRole('button', { name: /Discard/ }).last().click();
  // The draft is gone and the page goes back to the list.
  await expect(page).toHaveURL(/\/talents$/);
  expect((await getWeek(next1)).items).toHaveLength(0);
  expect((await getWeek(next1)).status).toBe('draft');
  await page.context().close();
});

// ---------------------------------------------------------------------------
// The live week: publish, pull, end, and what the public Home page reads
// ---------------------------------------------------------------------------
test('publish the current week: the dialog lists the headlines, needs the checkbox, then the week is Live and the public Home reads it', async ({ browser }) => {
  await dropTalentWeeks([cur]);
  expect((await put(cur, 'community')).status).toBe(200);
  expect((await add(cur, clips[0], 'Live headline one')).status).toBe(201);
  expect((await add(cur, clips[1], 'Live headline two')).status).toBe(201);
  const week = await getWeek(cur);
  const page = await openWeek(browser, cur);
  const opener = page.getByRole('button', { name: 'Publish week', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: `Publish week ${week.weekNumber}?` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Live headline one')).toBeVisible();
  await expect(dialog.getByText('Live headline two')).toBeVisible();
  const confirm = dialog.getByRole('button', { name: 'Publish week' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('I have checked every clip').check();
  await expect(confirm).toBeEnabled();
  // Nothing is public until the button is pressed.
  expect((await publicClips()).items.map((i) => i.headline)).not.toContain('Live headline one');
  await confirm.click();
  await expect(page.locator('.tl-meta .ac-pill')).toHaveText('Live');
  await expect(page.getByRole('button', { name: 'End week' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Discard draft' })).toHaveCount(0);
  await expect(page.getByLabel('Source')).toBeDisabled();
  const pub = await publicClips();
  expect(pub.source).toBe('community');
  expect(pub.items.map((i) => i.headline)).toEqual(['Live headline one', 'Live headline two']);
  expect(pub.items.map((i) => i.username)).toEqual([clips[0].username, clips[1].username]);
  // Publishing twice is refused; a published week cannot be discarded.
  expect((await api('POST', `/admin/talents/weeks/${cur}/publish`, { token, body: { checked: true } })).body.message).toBe('This week is already published.');
  const disc = await api('DELETE', `/admin/talents/weeks/${cur}`, { token });
  expect(disc.status).toBe(409);
  expect(disc.body.message).toBe('A published week cannot be discarded.');
  await page.context().close();
});

test('Pull clip: the dialog explains, Cancel keeps the clip; confirming takes it off the public page within the request and cannot be undone', async ({ browser }) => {
  await buildWeek(cur, 2, { live: true, headlines: LIVE });
  const page = await openWeek(browser, cur);
  const slot = page.locator('.tl-slot').filter({ hasText: `@${clips[1].username}` });
  await slot.getByRole('button', { name: 'Pull clip' }).click();
  const dialog = page.getByRole('dialog', { name: 'Pull this clip?' });
  await expect(dialog.getByText('It leaves the homepage within seconds. A pulled clip cannot be added to this week again.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect((await publicClips()).items).toHaveLength(2);
  await slot.getByRole('button', { name: 'Pull clip' }).click();
  await dialog.getByRole('button', { name: /Pull/ }).last().click();
  await expect(slot).toHaveCount(0);
  expect((await publicClips()).items.map((i) => i.username)).toEqual([clips[0].username]);
  const again = await add(cur, clips[1], 'Back again', { checked: true });
  expect(again.status).toBe(409);
  expect(again.body.message).toBe('This clip is already in this week, or was pulled from it.');
  await page.context().close();
});

test('on a published week a new clip needs the "I have checked this clip" confirmation; Cancel adds nothing', async ({ browser }) => {
  await buildWeek(cur, 2, { live: true, headlines: LIVE });
  const page = await openWeek(browser, cur);
  const mine = page.locator('.tl-suggestion').filter({ hasText: `@${clips[2].username}` });
  await expect(mine).toBeVisible();
  await mine.getByLabel(`Headline for @${clips[2].username}`).fill('Added while live');
  let message = '';
  page.once('dialog', async (d) => {
    message = d.message();
    await d.dismiss();
  });
  await mine.getByRole('button', { name: 'Add' }).click();
  await expect.poll(() => message).toBe(`I have checked this clip by @${clips[2].username}. Add it to the homepage?`);
  expect((await getWeek(cur)).items.map((i: { postId: string }) => i.postId)).not.toContain(clips[2].postId);
  expect((await publicClips()).items.map((i) => i.headline)).not.toContain('Added while live');
  page.once('dialog', (d) => void d.accept());
  await mine.getByRole('button', { name: 'Add' }).click();
  await expect.poll(async () => (await publicClips()).items.map((i) => i.headline)).toContain('Added while live');
  await page.context().close();
});

test('a moderator can open the week and pull a clip or end the week, but has no editing controls and the API refuses edits', async ({ browser }) => {
  await buildWeek(cur, 2, { live: true, headlines: LIVE });
  const moderator = await createQaAdmin('moderator', 'Mo Talents');
  const page = await openWeek(browser, cur, moderator.token);
  await expect(page.getByLabel('Source')).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Shortlist' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Publish week' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Discard draft' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'End week' })).toBeVisible();
  const slot = page.locator('.tl-slot').first();
  await expect(slot.getByLabel('Headline')).toBeDisabled();
  await expect(slot.getByRole('button', { name: 'Move down' })).toBeDisabled();
  await expect(slot.getByRole('button', { name: 'Pull clip' })).toBeEnabled();
  const edit = await add(cur, clips[3], 'Moderator add', {}, moderator.token);
  expect(edit.status).toBe(403);
  expect((await getWeek(cur)).items.map((i: { postId: string }) => i.postId)).not.toContain(clips[3].postId);
  await page.context().close();
});

test('a tournament coordinator gets the no-access page for both Talents screens', async ({ browser }) => {
  const c = await createQaAdmin('tournament_coordinator', 'Co Talents');
  const page = await adminPageAs(browser, c.token);
  for (const p of ['/talents', `/talents/${cur}`]) {
    await page.goto(p);
    await settled(page);
    await expect(page.getByTestId('no-access')).toBeVisible();
  }
  expect((await api('GET', '/admin/talents/weeks', { token: c.token })).status).toBe(403);
  await page.context().close();
});

test('the dialogs are keyboard-safe: focus moves into the dialog, Tab stays inside, Escape closes it and changes nothing, focus returns to the button that opened it', async ({ browser }) => {
  await buildWeek(cur, 1, { live: true, headlines: LIVE });
  const page = await openWeek(browser, cur);
  const opener = page.getByRole('button', { name: 'End week' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'End this week?' });
  await expect(dialog).toBeVisible();
  expect(await focusIsInside(page, dialog), 'focus moved into the dialog').toBe(true);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await focusIsInside(page, dialog), 'Tab stays inside the dialog').toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect((await getWeek(cur)).status).toBe('live');
  expect(await hasFocus(opener), 'focus returned to "End week"').toBe(true);
  await page.context().close();
});

test('End week: the page says Ended, the clips stay on the homepage until the next week is published, nothing can be edited, and ending twice is refused', async ({ browser }) => {
  await buildWeek(cur, 2, { live: true, headlines: LIVE });
  const page = await openWeek(browser, cur);
  await page.getByRole('button', { name: 'End week' }).click();
  const dialog = page.getByRole('dialog', { name: 'End this week?' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect((await getWeek(cur)).status).toBe('live');
  await page.getByRole('button', { name: 'End week' }).click();
  await dialog.getByRole('button', { name: /End/ }).last().click();
  await expect(page.locator('.tl-meta .ac-pill')).toHaveText('Ended');
  await expect(page.getByRole('button', { name: 'End week' })).toHaveCount(0);
  await expect(page.getByLabel('Source')).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Shortlist' })).toHaveCount(0);
  // The dialog says so: "It stays on the homepage until the next week is published."
  expect((await publicClips()).items.map((i) => i.headline)).toContain('Live headline one');
  const again = await api('POST', `/admin/talents/weeks/${cur}/end`, { token });
  expect(again.status).toBe(409);
  expect(again.body.message).toBe('Only a published week can be ended.');
  const edit = await add(cur, clips[4], 'After the end', { checked: true });
  expect(edit.status).toBe(409);
  expect(edit.body.message).toBe('This week has ended.');
  await page.context().close();
});

test('at 390px the week page fits: nothing sticks out sideways', async ({ browser }) => {
  await buildWeek(cur, 2, { live: true, headlines: LIVE });
  const page = await openWeek(browser, cur, token, MOBILE);
  expect(await sidewaysOverflow(page)).toBe(0);
  await page.context().close();
});
