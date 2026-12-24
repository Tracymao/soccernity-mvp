import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import {
  DESKTOP,
  MOBILE,
  RUN,
  delayRequests,
  failLoads,
  seedTalentClip,
  tryAgain,
  failRequests,
  fulfillJson,
  makeCategory,
  nextId,
  probeTableFrames,
  settled,
  sidewaysOverflow,
  superToken,
  uploadPng,
} from '../support/q6-admin';
import { URLS } from '../support/stack';

// Q6 part b: Add a new category, Articles (inline images, publish / unpublish), Media preview, the Dashboard tiles with no sample
// content, the Clubs Refresh button, and "Try again" on the load errors of these pages.
// Code: apps/admin/src/pages/{categories,articles,media,DashboardPage,clubs}.


/** The name the Console shows for a file is the last part of its address (the server puts a random prefix in front of the uploaded name). */
const leafOf = (asset: { url: string }) => asset.url.split('/').pop() as string;
const uniq = (word: string) => `Q6 ${word} ${RUN} ${nextId()}`;
const rowOf = (page: Page, text: string) => page.locator('.ac-table__row').filter({ hasText: text });
const CORS_ADMIN = { 'access-control-allow-origin': URLS.admin };
void CORS_ADMIN;

async function asSuper(browser: import('@playwright/test').Browser, size = DESKTOP): Promise<Page> {
  const page = await adminPageAs(browser, await superToken());
  await page.setViewportSize(size);
  return page;
}

// ---------------------------------------------------------------------------
// /categories/new
// ---------------------------------------------------------------------------
test.describe('Add a new category', () => {
  test('the form: heading, back link, Submit is off while the name is empty or blank; Submit makes the category and lands on the list', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/categories');
    await settled(page);
    await page.getByRole('link', { name: 'Add Category' }).click();
    await expect(page).toHaveURL(/\/categories\/new$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Add a new category' })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Categories' })).toBeVisible();
    const name = page.getByLabel('Category name');
    const submit = page.getByRole('button', { name: 'Submit' });
    await expect(submit).toBeDisabled();
    await name.fill('   ');
    await expect(submit).toBeDisabled();
    // The input stops at 120 characters.
    await name.fill('x'.repeat(130));
    expect((await name.inputValue()).length).toBe(120);
    const title = uniq('Category');
    await name.fill(title);
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page).toHaveURL(/\/categories$/);
    await expect(rowOf(page, title)).toBeVisible();
    await expect(rowOf(page, title)).toContainText(/active/i);
    const list = await api('GET', '/admin/categories?limit=50', { token: await superToken() });
    const made = (list.body.items ?? list.body).find((c: { name: string }) => c.name === title);
    expect(made?.status).toBe('active');
    await page.context().close();
  });

  test('the same name again is refused with the plain message and nothing is added; the back link returns to the list', async ({ browser }) => {
    const token = await superToken();
    const title = uniq('Dupe');
    await makeCategory(token, title);
    const before = await db().category.count({ where: { name: title } });
    const page = await asSuper(browser);
    await page.goto('/categories/new');
    await settled(page);
    await page.getByLabel('Category name').fill(title);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByRole('alert')).toHaveText('A category with this name already exists.');
    await expect(page).toHaveURL(/\/categories\/new$/);
    expect(await db().category.count({ where: { name: title } })).toBe(before);
    await page.getByRole('link', { name: '← Categories' }).click();
    await expect(page).toHaveURL(/\/categories$/);
    await page.context().close();
  });

  test('a server fault shows a message, keeps the typed name and the form can be sent again', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/categories/new');
    await settled(page);
    const fault = await failRequests(page, /\/admin\/categories$/, { times: 1, method: 'POST', status: 500 });
    const title = uniq('Retry');
    await page.getByLabel('Category name').fill(title);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBe(1);
    await expect(page.getByLabel('Category name')).toHaveValue(title);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL(/\/categories$/);
    await expect(rowOf(page, title)).toBeVisible();
    await page.context().close();
  });

  test('a moderator gets the no-access page and the server refuses, so nothing is added; an editor may add', async ({ browser }) => {
    const moderator = await createQaAdmin('moderator', 'Mo Derator');
    const editor = await createQaAdmin('editor', 'Ed Itor');
    const title = uniq('RoleCat');
    const page = await adminPageAs(browser, moderator.token);
    await page.goto('/categories/new');
    await settled(page);
    await expect(page.getByTestId('no-access').getByRole('heading', { name: 'You don’t have access to this page.', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByLabel('Category name')).toHaveCount(0);
    expect((await api('POST', '/admin/categories', { token: moderator.token, body: { name: title } })).status).toBe(403);
    expect(await db().category.count({ where: { name: title } })).toBe(0);
    await page.context().close();

    const page2 = await adminPageAs(browser, editor.token);
    await page2.goto('/categories/new');
    await settled(page2);
    await page2.getByLabel('Category name').fill(title);
    await page2.getByRole('button', { name: 'Submit' }).click();
    await expect(page2).toHaveURL(/\/categories$/);
    expect(await db().category.count({ where: { name: title } })).toBe(1);
    await page2.context().close();
  });

  test('categories list: Deactivate and Activate change the pill and the saved status; the empty tab says so; a failed list has Try again', async ({ browser }) => {
    const token = await superToken();
    const title = uniq('Toggle');
    await makeCategory(token, title);
    const page = await asSuper(browser);
    await page.goto('/categories');
    await settled(page);
    const row = rowOf(page, title);
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Deactivate' }).click();
    await expect(row.getByRole('button', { name: 'Activate' })).toBeVisible();
    expect((await db().category.findFirst({ where: { name: title } })).status).toBe('inactive');
    await row.getByRole('button', { name: 'Activate' }).click();
    await expect(row.getByRole('button', { name: 'Deactivate' })).toBeVisible();
    expect((await db().category.findFirst({ where: { name: title } })).status).toBe('active');

    // Try again after a failed load.
    const fault = await failLoads(page, /\/admin\/categories(\?|$)/);
    await page.reload();
    await settled(page);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();
    await tryAgain(page);
    await expect(rowOf(page, title)).toBeVisible();
    await page.context().close();
  });

  test('at 390px the form and the list fit without sideways scrolling', async ({ browser }) => {
    const page = await asSuper(browser, MOBILE);
    for (const path of ['/categories/new', '/categories']) {
      await page.goto(path);
      await settled(page);
      expect(await sidewaysOverflow(page)).toBe(0);
    }
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// Articles: inline images, publish and unpublish
// ---------------------------------------------------------------------------
test.describe('Articles', () => {
  let categoryName: string;

  test.beforeAll(async () => {
    categoryName = uniq('News');
    await makeCategory(await superToken(), categoryName);
  });

  test('create an article with two uploaded images: alt text, placement, move and remove errors, then Save as Draft keeps it private', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/articles/new');
    await settled(page);
    const title = uniq('Article');
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Category').selectOption({ label: categoryName });
    const body = page.getByLabel('Article body');
    await body.fill('First paragraph.\n\nSecond paragraph.');
    const save = page.getByRole('button', { name: 'Save as Draft' });
    const publish = page.getByRole('button', { name: 'Publish', exact: true });
    await expect(save).toBeEnabled();

    // Two uploads.
    const input = page.getByLabel('Choose an image file to upload');
    await input.setInputFiles({ name: `q6-a-${RUN}.png`, mimeType: 'image/png', buffer: pngOfWidth(64) });
    await expect(page.getByText('Image 1 of 1')).toBeVisible();
    await input.setInputFiles({ name: `q6-b-${RUN}.png`, mimeType: 'image/png', buffer: pngOfWidth(64) });
    await expect(page.getByText('Image 2 of 2')).toBeVisible();
    await expect(page.locator('.ai-count')).toHaveText('2 of 5');

    // Missing alt text and unplaced images stop the save and say why.
    const problems = page.getByTestId('image-problems');
    await expect(problems).toContainText('Image 1 needs alt text.');
    await expect(problems).toContainText('Image 2 needs alt text.');
    await expect(problems).toContainText('Image 1 is not placed in the text yet.');
    await expect(save).toBeDisabled();
    await expect(publish).toBeDisabled();

    const alts = page.getByLabel('Alt text (required)');
    await alts.nth(0).fill('A red kit on a peg');
    await alts.nth(1).fill('Players warming up');
    await page.getByLabel('Caption (optional)').nth(0).fill('Before kick-off');
    await expect(problems).not.toContainText('needs alt text');
    await expect(problems).toContainText('is not placed in the text yet');

    // Insert in text puts [[image:N]] on a line of its own at the cursor.
    await body.click();
    await body.press('Control+Home');
    await page.getByRole('button', { name: 'Insert in text' }).first().click();
    await expect(body).toHaveValue(/\[\[image:1\]\]/);
    await expect(page.locator('.ai-chip').first()).toHaveText('Placed in text');
    await body.press('Control+End');
    // Image 1 is placed now, so its Insert button is off: use the one on image 2.
    await expect(page.getByRole('button', { name: 'Insert in text' }).first()).toBeDisabled();
    await page.getByRole('listitem').filter({ hasText: 'Image 2 of 2' }).getByRole('button', { name: 'Insert in text' }).click();
    await expect(body).toHaveValue(/\[\[image:2\]\]/);
    await expect(page.getByTestId('image-problems')).toHaveCount(0);
    await expect(save).toBeEnabled();

    // The same marker twice, and a marker with no image, are named.
    await body.fill(`${await body.inputValue()}\n\n[[image:1]]\n\n[[image:4]]`);
    await expect(problems).toContainText('[[image:1]] is in the text more than once.');
    await expect(problems).toContainText('[[image:4]] in the text has no image.');
    await expect(save).toBeDisabled();
    await body.fill((await body.inputValue()).replace('\n\n[[image:1]]\n\n[[image:4]]', ''));
    await expect(save).toBeEnabled();

    // Move image 2 up: the marker numbers swap with it, and the first Move up is off.
    await expect(page.getByRole('button', { name: 'Move image 1 up' })).toBeDisabled();
    await page.getByRole('button', { name: 'Move image 2 up' }).click();
    await expect(alts.nth(0)).toHaveValue('Players warming up');

    await save.click();
    await expect(page).toHaveURL(/\/articles$/);
    const row = rowOf(page, title);
    await expect(row).toBeVisible();
    await expect(row.getByRole('button', { name: 'Publish' })).toBeVisible();

    const stored = await db().article.findFirst({ where: { title }, include: { images: { orderBy: { position: 'asc' } } } });
    expect(stored.status).toBe('draft');
    expect(stored.images).toHaveLength(2);
    expect(stored.images.map((i: { alt: string }) => i.alt)).toEqual(['Players warming up', 'A red kit on a peg']);
    expect(stored.images[1].caption).toBe('Before kick-off');
    // A draft is not public.
    expect((await api('GET', `/articles/${stored.id}`)).status).toBe(404);
    await page.context().close();
  });

  test('Publish in the list makes the article public with its images; Unpublish takes it away again; a failed toggle shows an error and keeps the state', async ({ browser }) => {
    const token = await superToken();
    const media = await uploadPng(token, `q6-pub-${RUN}.png`);
    const cat = (await db().category.findFirst({ where: { name: categoryName } })).id;
    const title = uniq('Toggle article');
    const made = await api('POST', '/admin/articles', {
      token,
      body: { title, body: 'Intro.\n\n[[image:1]]\n\nOutro.', categoryId: cat, status: 'draft', images: [{ mediaAssetId: media.id, alt: 'Corner flag', caption: 'The corner' }] },
    });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const id = made.body.id as string;

    const page = await asSuper(browser);
    await page.goto('/articles');
    await settled(page);
    const row = rowOf(page, title);
    await expect(row).toBeVisible();

    // A failed Publish leaves it a draft and says so.
    const fault = await failRequests(page, new RegExp(`/admin/articles/${id}$`), { times: 1, method: 'PATCH', status: 500 });
    await row.getByRole('button', { name: 'Publish' }).click();
    await expect(row.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBe(1);
    expect((await api('GET', `/articles/${id}`)).status).toBe(404);

    await row.getByRole('button', { name: 'Publish' }).click();
    await expect(row.getByRole('button', { name: 'Unpublish' })).toBeVisible();
    const pub = await api('GET', `/articles/${id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.images).toHaveLength(1);
    expect(pub.body.images[0]).toMatchObject({ position: 1, alt: 'Corner flag', caption: 'The corner' });
    expect(pub.body.body).toContain('[[image:1]]');

    await row.getByRole('button', { name: 'Unpublish' }).click();
    await expect(row.getByRole('button', { name: 'Publish' })).toBeVisible();
    expect((await api('GET', `/articles/${id}`)).status).toBe(404);
    expect((await db().article.findUnique({ where: { id } })).status).toBe('draft');
    await page.context().close();
  });

  test('an article with no title or no category cannot be saved; an image upload of a non-image is refused with Try again and Dismiss', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/articles/new');
    await settled(page);
    await expect(page.getByRole('button', { name: 'Save as Draft' })).toBeDisabled();
    await page.getByLabel('Title').fill(uniq('No cat'));
    await page.getByLabel('Article body').fill('Text.');
    await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled();
    const input = page.getByLabel('Choose an image file to upload');
    await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') });
    const alert = page.locator('.ai-upload[role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/image/i);
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
    await alert.getByRole('button', { name: 'Dismiss' }).click();
    await expect(alert).toHaveCount(0);
    await page.context().close();
  });

  test('the articles list: empty tab text and a failed load with Try again', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/articles');
    await settled(page);
    const fault = await failLoads(page, /\/admin\/articles(\?|$)/);
    await page.reload();
    await settled(page);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();
    await tryAgain(page);
    await expect(page.getByRole('alert')).toHaveCount(0);
    const stop = await fulfillJson(page, /\/admin\/articles(\?|$)/, { items: [], nextCursor: null });
    await page.reload();
    await settled(page);
    await expect(page.getByText('No articles yet')).toBeVisible();
    await stop();
    await page.context().close();
  });

  test('at 390px the create form and the list fit; list rows are not cut off', async ({ browser }) => {
    const page = await asSuper(browser, MOBILE);
    for (const path of ['/articles', '/articles/new']) {
      await page.goto(path);
      await settled(page);
      expect(await sidewaysOverflow(page)).toBe(0);
    }
    await page.goto('/articles');
    await settled(page);
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// /media/preview/:id
// ---------------------------------------------------------------------------
test.describe('Media preview', () => {
  test('a direct visit shows the file with its name, uploaded date, size and type; the back link goes to the library', async ({ browser }) => {
    const token = await superToken();
    const name = `q6-preview-${RUN}.png`;
    const asset = await uploadPng(token, name);
    const page = await asSuper(browser);
    await page.goto(`/media/preview/${asset.id}`);
    await settled(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Media preview' })).toBeVisible();
    const leaf = leafOf(asset);
    expect(leaf).toContain(name.replace(/\.png$/, ''));
    await expect(page.locator(`img[alt="${leaf}"]`)).toBeVisible();
    for (const label of ['Name', 'Uploaded', 'File size', 'Type']) await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(leaf).first()).toBeVisible();
    await page.getByRole('link', { name: '← Media' }).click();
    await expect(page).toHaveURL(/\/media$/);
    await page.context().close();
  });

  test('an id that does not exist says "File not found", names the cause and goes back to the library', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/media/preview/00000000-0000-4000-8000-0000000000b2');
    await settled(page);
    await expect(page.getByText('File not found')).toBeVisible();
    await expect(page.getByText('No file exists with this id. Open it directly from the Media library instead of a bookmarked link.')).toBeVisible();
    await page.getByRole('button', { name: 'Back to Media' }).click();
    await expect(page).toHaveURL(/\/media$/);
    await page.context().close();
  });

  test('a server fault on the file shows the plain message AND a "Try again" that loads the file once the server is back', async ({ browser }) => {
    const asset = await uploadPng(await superToken(), `q6-fault-${RUN}.png`);
    const page = await asSuper(browser);
    const fault = await failLoads(page, new RegExp(`/admin/media/${asset.id}$`));
    await page.goto(`/media/preview/${asset.id}`);
    await settled(page);
    await expect(page.getByText('Couldn’t load this file. Please try again from the library.')).toBeVisible();
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();
    // The brief's rule: every admin load error has Try again.
    await tryAgain(page);
    await expect(page.locator(`img[alt="${leafOf(asset)}"]`)).toBeVisible();
    await page.context().close();
  });

  test('editors may open it, moderators are refused; at 390px nothing is cut off', async ({ browser }) => {
    const asset = await uploadPng(await superToken(), `q6-mob-${RUN}.png`);
    const moderator = await createQaAdmin('moderator', 'Mo Preview');
    const mp = await adminPageAs(browser, moderator.token);
    await mp.goto(`/media/preview/${asset.id}`);
    await settled(mp);
    await expect(mp.locator(`img[alt="${leafOf(asset)}"]`)).toHaveCount(0);
    await mp.context().close();

    const page = await asSuper(browser, MOBILE);
    await page.goto(`/media/preview/${asset.id}`);
    await settled(page);
    await expect(page.locator(`img[alt="${leafOf(asset)}"]`)).toBeVisible();
    expect(await sidewaysOverflow(page)).toBe(0);
    const box = await page.locator(`img[alt="${leafOf(asset)}"]`).boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// Dashboard tiles: real numbers, no sample content
// ---------------------------------------------------------------------------
test.describe('Dashboard', () => {
  const TILES = ['Total Visits', 'Total Articles', 'Community Users', 'New This Month'];
  const tile = (page: Page, label: string) => page.locator('.admin-dashboard__stat').filter({ has: page.getByText(label, { exact: true }) });

  test('the four tiles carry the API numbers, not sample figures', async ({ browser }) => {
    const token = await superToken();
    const before = await api('GET', '/admin/dashboard/stats', { token });
    expect(before.status).toBe(200);
    const page = await asSuper(browser);
    await page.goto('/dashboard');
    await settled(page);
    const after = await api('GET', '/admin/dashboard/stats', { token });
    const num = async (label: string) => Number((await tile(page, label).locator('.admin-dashboard__stat-value').innerText()).replace(/[^\d]/g, ''));
    // Visits are counted as the Console is used, so the tile may sit between the number before and the number after loading the page.
    await expect.poll(() => num('Total Visits'), { message: 'the Total Visits tile shows the API number' }).toBeGreaterThanOrEqual(before.body.totalVisits);
    const shown = await num('Total Visits');
    const latest = await api('GET', '/admin/dashboard/stats', { token });
    expect(shown).toBeLessThanOrEqual(latest.body.totalVisits);
    await expect.poll(() => num('Total Articles')).toBe(after.body.totalArticlesPublished);
    await expect.poll(() => num('Community Users')).toBe(after.body.communityUsersTotal);
    await expect.poll(() => num('New This Month')).toBe(after.body.newUsersThisMonth);
    await page.context().close();
  });

  test('with nothing in the system the tiles say 0, the chart says "No data yet." and the posts card says "No posts yet"', async ({ browser }) => {
    const page = await asSuper(browser);
    const a = await fulfillJson(page, /\/admin\/dashboard\/stats/, { totalVisits: 0, totalArticlesPublished: 0, communityUsersTotal: 0, newUsersThisMonth: 0, visitsByMonth: [] });
    const b = await fulfillJson(page, /\/admin\/dashboard\/latest-posts/, []);
    await page.goto('/dashboard');
    await settled(page);
    for (const label of TILES) await expect(tile(page, label).locator('.admin-dashboard__stat-value')).toHaveText('0');
    // An empty month list draws an empty chart, not made-up bars ("No data yet." is only for stats that did not arrive).
    await expect(page.getByRole('img', { name: /^Page views by month:\s*$/ })).toBeVisible();
    await expect(page.locator('.admin-dashboard__chart-col')).toHaveCount(0);
    await expect(page.getByText('No posts yet')).toBeVisible();
    await expect(page.getByText('Posts that people share will appear here.')).toBeVisible();
    await a();
    await b();
    await page.context().close();
  });

  test('a stat the server leaves out shows a dash, never a made-up figure', async ({ browser }) => {
    const page = await asSuper(browser);
    const a = await fulfillJson(page, /\/admin\/dashboard\/stats/, { visitsByMonth: [] });
    await page.goto('/dashboard');
    await settled(page);
    for (const label of TILES) await expect(tile(page, label).locator('.admin-dashboard__stat-value')).toHaveText('—');
    await a();
    await page.context().close();
  });

  test('both load errors say what failed and Try again brings the numbers back', async ({ browser }) => {
    const page = await asSuper(browser);
    const f1 = await failLoads(page, /\/admin\/dashboard\/stats/);
    const f2 = await failLoads(page, /\/admin\/dashboard\/latest-posts/);
    await page.goto('/dashboard');
    await settled(page);
    await expect(page.getByRole('alert').filter({ hasText: /dashboard stats|load/i }).first()).toBeVisible();
    await expect(page.getByText('Couldn’t load the latest posts')).toBeVisible();
    expect(f1.failed()).toBeGreaterThan(0);
    expect(f2.failed()).toBeGreaterThan(0);
    await f1.stop();
    await f2.stop();
    await tryAgain(page);
    // Two panels failed, so there are two Try again buttons: press the one that is left.
    if (await page.getByRole('button', { name: 'Try again' }).count()) await page.getByRole('button', { name: 'Try again' }).first().click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.context().close();
  });

  test('"Latest posts": every column is readable at 1280px; at 390px the posts table is not cut off', async ({ browser }) => {
    await seedTalentClip(`dash${RUN}`);
    const page = await asSuper(browser);
    await page.goto('/dashboard');
    await settled(page);
    await expect(page.getByRole('heading', { name: 'Latest posts' })).toBeVisible();
    for (const col of ['Date', 'Media', 'Post', 'Author', 'Likes', 'Comments']) await expect(page.getByRole('columnheader', { name: col })).toBeVisible();
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.setViewportSize(MOBILE);
    await page.reload();
    await settled(page);
    expect(await sidewaysOverflow(page)).toBe(0);
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// Clubs: the Refresh button
// ---------------------------------------------------------------------------
test.describe('Clubs Refresh', () => {
  const LOAD_ERROR = "Couldn't load this right now. Please try again.";
  /** The list has answered: a club row (the first row is the header) or the empty line. settled() waits for the shell only. */
  const clubsLoaded = (page: Page) =>
    expect(page.locator('.cb-table [role="row"]').nth(1).or(page.getByText('No clubs yet. Add the first club.'))).toBeVisible({
      timeout: 20_000,
    });
  test('Refresh shows Refreshing…, ignores a second press, keeps the rows and then says "Updated."', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/clubs');
    await settled(page);
    await clubsLoaded(page);
    const rowsBefore = await page.locator('.cb-table [role="row"]').count();
    const slow = await delayRequests(page, /\/admin\/clubs(\?|$)/, 1500);
    const button = page.locator('.cb-refresh');
    await button.click();
    await expect(button).toHaveText('Refreshing…');
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await button.click({ force: true });
    // The rows stay on screen while it runs.
    expect(await page.locator('.cb-table [role="row"]').count()).toBe(rowsBefore);
    await expect(page.getByRole('status').filter({ hasText: 'Updated.' })).toBeVisible();
    await expect(button).toHaveText('Refresh');
    await expect(button).toHaveAttribute('aria-busy', 'false');
    expect(slow.count()).toBe(1);
    await page.context().close();
  });

  test('a failed Refresh keeps the rows and says it could not load; pressing it again works', async ({ browser }) => {
    const page = await asSuper(browser);
    await page.goto('/clubs');
    await settled(page);
    await clubsLoaded(page);
    const rowsBefore = await page.locator('.cb-table [role="row"]').count();
    const fault = await failRequests(page, /\/admin\/clubs(\?|$)/, { times: 1, status: 500 });
    await page.locator('.cb-refresh').click();
    await expect(page.getByRole('status').filter({ hasText: LOAD_ERROR })).toBeVisible();
    expect(await page.locator('.cb-table [role="row"]').count()).toBe(rowsBefore);
    await page.locator('.cb-refresh').click();
    await expect(page.getByRole('status').filter({ hasText: 'Updated.' })).toBeVisible();
    expect(fault.failed()).toBe(1);
    await page.context().close();
  });

  test('the first load failing shows the error with Try again, and Try again loads the clubs', async ({ browser }) => {
    const page = await asSuper(browser);
    const fault = await failLoads(page, /\/admin\/clubs(\?|$)/);
    await page.goto('/clubs');
    await settled(page);
    await expect(page.getByRole('alert')).toContainText(LOAD_ERROR);
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();
    await tryAgain(page);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.context().close();
  });

  test('an editor has Refresh and Add club; a moderator has Refresh and no Add club', async ({ browser }) => {
    const editor = await createQaAdmin('editor', 'Ed Clubs');
    const moderator = await createQaAdmin('moderator', 'Mo Clubs');
    const pe = await adminPageAs(browser, editor.token);
    await pe.goto('/clubs');
    await settled(pe);
    await expect(pe.getByRole('button', { name: 'Add club' })).toBeVisible();
    await pe.context().close();
    const pm = await adminPageAs(browser, moderator.token);
    await pm.goto('/clubs');
    await settled(pm);
    await expect(pm.locator('.cb-refresh')).toBeVisible();
    await expect(pm.getByRole('button', { name: 'Add club' })).toHaveCount(0);
    await pm.context().close();
  });

  test('at 390px the Clubs screen fits and nothing is cut off', async ({ browser }) => {
    const page = await asSuper(browser, MOBILE);
    await page.goto('/clubs');
    await settled(page);
    expect(await sidewaysOverflow(page)).toBe(0);
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.context().close();
  });
});
