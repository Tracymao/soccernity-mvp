import { test, expect, type Page } from '@playwright/test';
import { api, createQaAdmin, type QaAdmin } from '../support/helpers';
import { addClub } from '../support/clubs-q5';
import { DESKTOP, MOBILE, RUN, adult, createComment, createPost, expectNoSidewaysScroll, seedMatch, signIn, type Verified } from '../support/q5-community';

// FX15 (94-a): the /search filter tabs (For you, Trending, News, Sport) each change what is shown (Decision Log #996),
// on a wide screen and at 390 px. Real Chrome against the real API, Postgres and Redis. Posts, the articles and the club
// are made through the real APIs; the one match is a database row, because this stack has no sports data provider.

const WORD = `word${RUN}`;
const TAG = `tag${RUN}`;
const OLDER = `${WORD} the older post with the replies`;
const NEWER = `${WORD} the newer post without replies`;
const TAGGED = `A tagged line #${TAG}`;
const HOME = `${WORD} Rovers`;
const AWAY = `Hillside ${RUN}`;
const CLUB = `${WORD} Athletic`;

let viewer: Verified;
let author: Verified;
let editor: QaAdmin;
let inTitle = '';
let inBody = '';
let unrelated = '';

async function publish(categoryId: string, title: string, body: string): Promise<string> {
  const res = await api('POST', '/admin/articles', { token: editor.token, body: { title, body, categoryId, status: 'published' } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}

test.beforeAll(async () => {
  viewer = await adult('fx-search-v');
  author = await adult('fx-search-a');
  // The older post has two replies and a like, the newer one has nothing: newest first and "trending" differ.
  const older = await createPost(author, OLDER);
  await createComment(viewer, older, 'First reply');
  await createComment(viewer, older, 'Second reply');
  const liked = await api('POST', `/posts/${older}/like`, { token: viewer.token });
  expect([200, 201], JSON.stringify(liked.body)).toContain(liked.status);
  await createPost(author, NEWER);
  // Several posts on one tag, so it is in the top trending topics whatever else this run has posted.
  for (let i = 0; i < 6; i += 1) await createPost(i % 2 ? viewer : author, `${TAGGED} ${i}`);

  editor = await createQaAdmin('editor', `Sam Editor ${RUN}`);
  const category = await api('POST', '/admin/categories', { token: editor.token, body: { name: `FX Cat ${RUN}` } });
  expect(category.status, JSON.stringify(category.body)).toBe(201);
  const categoryId = category.body.id as string;
  inTitle = await publish(categoryId, `${WORD} wins the cup`, 'A short report.');
  inBody = await publish(categoryId, `Weekend round up ${RUN}`, `The side called ${WORD} played twice.`);
  unrelated = await publish(categoryId, `Nothing to do with it ${RUN}`, 'Another story.');

  await addClub(CLUB);
  await seedMatch('fx-search', HOME, AWAY, new Date(`${new Date().toISOString().slice(0, 10)}T23:00:00.000Z`));
});

const main = (page: Page) => page.locator('.search-page__main');
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search players, clubs, posts' });
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Content filter' }).getByRole('tab', { name, exact: true });
const group = (page: Page, heading: string) =>
  main(page).locator('section.search-page__group', { has: page.getByRole('heading', { name: heading, exact: true }) });

/** What the For you, Trending and News tabs show for the word; the same on both screen sizes. */
async function checkForYou(page: Page): Promise<void> {
  await expect(tab(page, 'For you')).toHaveAttribute('aria-selected', 'true');
  await expect(group(page, 'Clubs').locator('.search-page__club-row')).toContainText(CLUB);
  await expect(group(page, 'Posts').locator('.search-page__post-text')).toHaveText([NEWER, OLDER]);
}

async function checkTrending(page: Page): Promise<void> {
  await tab(page, 'Trending').click();
  await expect(tab(page, 'Trending')).toHaveAttribute('aria-selected', 'true');
  await expect(group(page, 'Trending posts').locator('.search-page__post-text')).toHaveText([OLDER, NEWER]);
  await expect(group(page, 'Clubs')).toHaveCount(0);
}

async function checkNews(page: Page): Promise<void> {
  await tab(page, 'News').click();
  await expect(tab(page, 'News')).toHaveAttribute('aria-selected', 'true');
  const rows = group(page, 'News').locator('a.news-card__link');
  await expect(rows).toHaveCount(2);
  await expect(main(page).locator(`a[href="/blog/${inTitle}"]`)).toBeVisible();
  await expect(main(page).locator(`a[href="/blog/${inBody}"]`)).toBeVisible();
  await expect(main(page).locator(`a[href="/blog/${unrelated}"]`)).toHaveCount(0);
  await expect(group(page, 'Trending posts')).toHaveCount(0);
}

test.describe('the /search filter tabs, wide screen', () => {
  test.use({ viewport: DESKTOP });

  test('each tab shows its own results for the same search, and For you comes back', async ({ page }) => {
    await signIn(page, viewer);
    await page.goto(`/search?q=${WORD}`);
    await checkForYou(page);
    await checkTrending(page);
    await checkNews(page);

    await tab(page, 'Sport').click();
    await expect(tab(page, 'Sport')).toHaveAttribute('aria-selected', 'true');
    await expect(group(page, 'Clubs').locator('.search-page__club-row')).toContainText(CLUB);
    const fixtures = group(page, 'Today’s fixtures').locator('.fixtures-card__row');
    await expect(fixtures).toHaveCount(1);
    await expect(fixtures).toContainText(HOME);
    await expect(fixtures).toContainText(AWAY);
    await expect(group(page, 'Posts')).toHaveCount(0);
    await expect(group(page, 'News')).toHaveCount(0);

    await tab(page, 'For you').click();
    await checkForYou(page);
  });

  test('Trending with nothing searched lists the topics, and choosing one searches for it', async ({ page }) => {
    await signIn(page, viewer);
    await page.goto('/search');
    await tab(page, 'Trending').click();
    await group(page, 'Trending topics').getByRole('button', { name: new RegExp(`#${TAG}`, 'i') }).click();
    await expect(searchBox(page)).toHaveValue(new RegExp(`^#${TAG}$`, 'i'));
    const posts = group(page, 'Trending posts').locator('.search-page__post-text');
    await expect(posts).toHaveCount(6);
    await expect(posts.first()).toContainText(TAGGED);
  });

  test('a search typed on the News tab is there on For you, and an empty tab says so', async ({ page }) => {
    await signIn(page, viewer);
    await page.goto('/search');
    await tab(page, 'News').click();
    await searchBox(page).fill(`nothing${RUN}here`);
    await expect(main(page).getByRole('status').filter({ hasText: `No news for “nothing${RUN}here”.` })).toBeVisible();
    await tab(page, 'Trending').click();
    await expect(main(page).getByRole('status').filter({ hasText: `No trending posts for “nothing${RUN}here” right now.` })).toBeVisible();
    await searchBox(page).fill(WORD);
    await expect(group(page, 'Trending posts').locator('.search-page__post-text')).toHaveText([OLDER, NEWER]);
    await tab(page, 'For you').click();
    await checkForYou(page);
  });

  test('narrowing the window while on Sport goes back to For you', async ({ page }) => {
    await signIn(page, viewer);
    await page.goto(`/search?q=${WORD}`);
    await tab(page, 'Sport').click();
    await expect(group(page, 'Today’s fixtures')).toBeVisible();
    await page.setViewportSize(MOBILE);
    await expect(tab(page, 'Sport')).toHaveCount(0);
    await checkForYou(page);
  });
});

test.describe('the /search filter tabs, 390 px', () => {
  test.use({ viewport: MOBILE });

  test('For you, Trending and News each show their own results and nothing scrolls sideways', async ({ page }) => {
    await signIn(page, viewer);
    await page.goto(`/search?q=${WORD}`);
    await expect(page.getByRole('tablist', { name: 'Content filter' }).getByRole('tab')).toHaveText(['For you', 'Trending', 'News']);
    await checkForYou(page);
    await expectNoSidewaysScroll(page);
    await checkTrending(page);
    await expectNoSidewaysScroll(page);
    await checkNews(page);
    await expectNoSidewaysScroll(page);
    await tab(page, 'For you').click();
    await checkForYou(page);
  });
});
