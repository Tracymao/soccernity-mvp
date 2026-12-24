import { test, expect } from '@playwright/test';
import { api, createQaAdmin, db, type QaAdmin } from '../support/helpers';
import { MOBILE, DESKTOP, RUN, adult, expectNoSidewaysScroll, expectTapTargets, failOnce, shot, signIn } from '../support/q5-community';
import { URLS } from '../support/stack';

// Q5 (92-b): the public article page /blog/:articleId and the pieces that feed it. In real Chrome against the real API,
// Postgres and Redis. Articles are made through the real admin API (an editor's token); the inline pictures are database
// rows, because the admin route reads each picture's size back from the object store and this suite's one question here is
// what the public page does with them. Roles: signed out and signed in see the same page (no login gate).
// STUBBED IN THE BROWSER: only the failed loads.

// A real 1x1 PNG, as a data URL (the web app's picture rule accepts data:image/ and same-origin pictures).
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let editor: QaAdmin;
let categoryId = '';
let counter = 0;
const title = (label: string) => `QA Article ${RUN} ${label} ${(counter += 1)}`;

test.beforeAll(async () => {
  editor = await createQaAdmin('editor', `Ada Editor ${RUN}`);
  const res = await api('POST', '/admin/categories', { token: editor.token, body: { name: `QA Cat ${RUN}` } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  categoryId = res.body.id as string;
});

interface Made {
  id: string;
  title: string;
  publishedAt: string;
  body: string;
}

async function publish(
  heading: string,
  body: string,
  extra: Record<string, unknown> = {},
  status: 'published' | 'draft' = 'published',
): Promise<Made> {
  const res = await api('POST', '/admin/articles', { token: editor.token, body: { title: heading, body: body.replace(/\[\[image:\d+\]\]\n?/g, '') || 'Body.', categoryId, status, ...extra } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { id: res.body.id as string, title: heading, publishedAt: res.body.publishedAt as string, body };
}

async function mediaAsset(url: string, type = 'image'): Promise<string> {
  const row = await db().mediaAsset.create({ data: { uploaderId: editor.id, url, type, size: 100, key: `qa-q5b/${RUN}/${(counter += 1)}.png` } });
  return row.id as string;
}
async function addPicture(articleId: string, position: number, url: string, extra: { alt: string; caption?: string; width?: number; height?: number }) {
  const mediaAssetId = await mediaAsset(url);
  await db().articleImage.create({ data: { articleId, mediaAssetId, position, alt: extra.alt, caption: extra.caption ?? null, width: extra.width ?? null, height: extra.height ?? null } });
}

/** Puts the [[image:n]] marker lines into the stored text, after the picture rows exist (the create route refuses a marker with no picture, so the marker lines go in last). */
async function placeMarkers(made: Made): Promise<void> {
  await db().article.update({ where: { id: made.id }, data: { body: made.body } });
}

const dateText = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
const timeText = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

test.describe('A published article, signed out', () => {
  test('shows the title, byline with author, date and time, the body paragraphs, two share rows, a back link and the site footer', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const made = await publish(title('plain'), 'First paragraph of the match report.\n\nSecond paragraph, after a blank line.\n   \nThird paragraph.');

    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
    await expect(page.locator('.article-detail__meta')).toHaveText(`Posted by ${editor.fullName} · ${dateText(made.publishedAt)} · ${timeText(made.publishedAt)}`);
    const body = page.locator('.article-detail__body');
    await expect(body.locator('p')).toHaveText(['First paragraph of the match report.', 'Second paragraph, after a blank line.', 'Third paragraph.']);
    // No comments section (Decision Log #879), and no sample thread.
    await expect(page.getByRole('heading', { name: /comments/i })).toHaveCount(0);
    // The site footer, as on Home, Sports Hub and Blog.
    await expect(page.locator('footer.sn-footer')).toBeVisible();
    // The hero slot is there with no picture inside it.
    await expect(page.locator('.article-detail__hero')).toBeVisible();
    await expect(page.locator('.article-detail__hero img')).toHaveCount(0);
    await shot(page, '92b-article-plain-desktop');

    await page.getByRole('link', { name: '← Blog' }).click();
    await expect(page).toHaveURL(/\/blog$/);
    await expect(page.getByRole('link', { name: new RegExp(made.title) }).first()).toBeVisible();
  });

  test('the share rows: three real links each (Facebook, X, WhatsApp) that open in a new tab and point at the preview address of this article', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const made = await publish(title('share'), 'Share me.');
    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();

    const rows = page.getByRole('group', { name: 'Share this article' });
    await expect(rows).toHaveCount(2); // under the title and after the body
    for (let i = 0; i < 2; i += 1) {
      const row = rows.nth(i);
      await expect(row.getByText('Share via:')).toBeVisible();
      const fb = row.getByRole('link', { name: 'Share on Facebook (opens in a new tab)' });
      const x = row.getByRole('link', { name: 'Share on X (opens in a new tab)' });
      const wa = row.getByRole('link', { name: 'Share on WhatsApp (opens in a new tab)' });
      for (const link of [fb, x, wa]) {
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
      const shareUrl = `/share/articles/${encodeURIComponent(made.id)}`;
      const fbHref = new URL((await fb.getAttribute('href'))!);
      expect(fbHref.origin + fbHref.pathname).toBe('https://www.facebook.com/sharer/sharer.php');
      expect(fbHref.searchParams.get('u')).toContain(shareUrl);
      const xHref = new URL((await x.getAttribute('href'))!);
      expect(xHref.origin + xHref.pathname).toBe('https://x.com/intent/post');
      expect(xHref.searchParams.get('url')).toContain(shareUrl);
      expect(xHref.searchParams.get('text')).toBe(made.title);
      const waHref = new URL((await wa.getAttribute('href'))!);
      expect(waHref.origin + waHref.pathname).toBe('https://wa.me/');
      expect(waHref.searchParams.get('text')).toBe(`${made.title} ${xHref.searchParams.get('url')}`);
    }
  });

  test('a signed-in reader sees the same article with the signed-in header', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const made = await publish(title('signedin'), 'Same page for everyone.');
    const reader = await adult('blogreader');
    await signIn(page, reader);
    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Share this article' })).toHaveCount(2);
    await expect(page.getByText('Same page for everyone.')).toBeVisible();
  });
});

test.describe('Pictures: the cover and the pictures inside the text', () => {
  test('a cover picture fills the hero slot; the inline pictures sit where their marker lines are, with alt text, caption and size; the marker text is never shown', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const cover = await mediaAsset(PIXEL);
    const body = ['Before the first picture.', '[[image:1]]', 'Between the pictures.', '[[image:2]]', 'After the last picture.'].join('\n');
    const made = await publish(title('pictures'), body, { coverImageId: cover });
    await addPicture(made.id, 1, PIXEL, { alt: 'Players warming up', caption: 'Warm-up before kickoff', width: 800, height: 600 });
    await addPicture(made.id, 2, PIXEL, { alt: 'The final whistle', width: 1200, height: 600 });
    await placeMarkers(made);

    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();

    const heroImg = page.locator('.article-detail__hero img.cover-media__img');
    await expect(heroImg).toHaveCount(1);
    await expect.poll(() => heroImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);

    const figures = page.locator('figure.article-body__figure');
    await expect(figures).toHaveCount(2);
    const first = figures.nth(0).locator('img');
    await expect(first).toHaveAttribute('alt', 'Players warming up');
    await expect(first).toHaveAttribute('width', '800');
    await expect(first).toHaveAttribute('height', '600');
    await expect(first).toHaveCSS('aspect-ratio', '800 / 600');
    await expect(figures.nth(0).locator('figcaption')).toHaveText('Warm-up before kickoff');
    await expect(figures.nth(1).locator('img')).toHaveAttribute('alt', 'The final whistle');
    await expect(figures.nth(1).locator('figcaption')).toHaveCount(0);
    await expect.poll(() => first.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);

    // Order on the page: paragraph, picture, paragraph, picture, paragraph.
    const order = await page.locator('.article-detail__body').evaluate((root) =>
      Array.from(root.children).map((c) => (c.tagName === 'FIGURE' ? 'figure' : (c.textContent ?? ''))),
    );
    expect(order).toEqual(['Before the first picture.', 'figure', 'Between the pictures.', 'figure', 'After the last picture.']);
    await expect(page.getByText('[[image:')).toHaveCount(0);
    await shot(page, '92b-article-pictures-desktop');
  });

  test('a picture that cannot be shown leaves no hole: an address outside the app, a missing file and a marker with no picture draw nothing', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const body = ['Intro line.', '[[image:1]]', '[[image:2]]', '[[image:3]]', 'Closing line.'].join('\n');
    const made = await publish(title('badpictures'), body);
    // 1: another site's address (refused by the app's picture rule). 2: a same-origin address that is not a picture.
    // 3: a marker whose picture row does not exist (the last marker has no row at all).
    await addPicture(made.id, 1, 'https://pictures.qa-example.test/outside.png', { alt: 'Outside picture' });
    await addPicture(made.id, 2, `/qa-missing-${RUN}.png`, { alt: 'Missing picture' });
    await placeMarkers(made);

    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
    await expect(page.locator('.article-detail__body p')).toHaveText(['Intro line.', 'Closing line.']);
    await expect(page.locator('figure.article-body__figure')).toHaveCount(0);
    await expect(page.getByAltText('Outside picture')).toHaveCount(0);
    await expect(page.getByText('[[image:')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('Not available and load errors', () => {
  test('an id nobody has, junk, and a draft all show the same "Article not found" page with a way back; the API says 404 for each', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const draft = await publish(title('draft'), 'Not yet.', {}, 'draft');
    const unknown = '00000000-0000-4000-8000-0000000000cc';
    for (const id of [unknown, 'not-an-article', draft.id]) {
      expect((await api('GET', `/articles/${id}`)).status).toBe(404);
      await page.goto(`/blog/${id}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Article not found' })).toBeVisible();
      await expect(page.getByText('That article doesn’t exist, isn’t published, or the link is wrong.')).toBeVisible();
      await expect(page.getByRole('group', { name: 'Share this article' })).toHaveCount(0);
      await page.getByRole('link', { name: '← Back to Blog' }).click();
      await expect(page).toHaveURL(/\/blog$/);
    }
    // A draft is also absent from the public list.
    const list = await api('GET', '/articles?limit=50');
    expect((list.body.items as Array<{ id: string }>).some((a) => a.id === draft.id)).toBe(false);
  });

  test('publishing makes the article public, and taking it back to draft makes the page say "Article not found" again', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const draft = await publish(title('toggle'), 'Now you see it.', {}, 'draft');
    await page.goto(`/blog/${draft.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Article not found' })).toBeVisible();

    const live = await api('PATCH', `/admin/articles/${draft.id}`, { token: editor.token, body: { status: 'published' } });
    expect(live.status, JSON.stringify(live.body)).toBe(200);
    await page.goto(`/blog/${draft.id}`);
    await expect(page.getByRole('heading', { level: 1, name: draft.title })).toBeVisible();

    const back = await api('PATCH', `/admin/articles/${draft.id}`, { token: editor.token, body: { status: 'draft' } });
    expect(back.status, JSON.stringify(back.body)).toBe(200);
    await page.goto(`/blog/${draft.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Article not found' })).toBeVisible();
  });

  test('only an editor or superadmin can make an article: a moderator is refused and nothing is written', async () => {
    const moderator = await createQaAdmin('moderator', 'Mo Moderator');
    const before = await db().article.count();
    const res = await api('POST', '/admin/articles', { token: moderator.token, body: { title: title('refused'), body: 'x', categoryId, status: 'published' } });
    expect(res.status).toBe(403);
    expect(await db().article.count()).toBe(before);
    const anon = await api('POST', '/admin/articles', { body: { title: title('anon'), body: 'x', categoryId } });
    expect(anon.status).toBe(401);
    const superadmin = await createQaAdmin('superadmin', 'Sue Superadmin');
    const ok = await api('POST', '/admin/articles', { token: superadmin.token, body: { title: title('bysuper'), body: 'x', categoryId, status: 'draft' } });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
  });

  test('a failed article load says so in an alert (the page offers no button: the visitor reloads), and the reload shows the article', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const made = await publish(title('loaderror'), 'Worth the wait.');
    await failOnce(page, new RegExp(`/articles/${made.id}$`));
    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this article. Please try again shortly.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('if only the "More Trending News" strip fails to load, the article still shows, with no strip and no error', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const made = await publish(title('stripfails'), 'The strip is not critical.');
    await failOnce(page, /\/articles(\?[^/]*)?$/);
    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
    await expect(page.getByText('The strip is not critical.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'More Trending News' })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('More Trending News', () => {
  test('lists the newest other articles (never this one), and a card opens that article', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const a = await publish(title('related-a'), 'Article A body.');
    const b = await publish(title('related-b'), 'Article B body.');
    await page.goto(`/blog/${a.id}`);
    await expect(page.getByRole('heading', { level: 1, name: a.title })).toBeVisible();
    const strip = page.locator('section.article-related');
    await expect(strip.getByRole('heading', { name: 'More Trending News' })).toBeVisible();
    await expect(strip.getByRole('link', { name: new RegExp(b.title) })).toBeVisible();
    await expect(strip.getByRole('link', { name: new RegExp(a.title) })).toHaveCount(0);
    expect(await strip.locator('a.article-related-card').count()).toBeLessThanOrEqual(3);
    await strip.getByRole('link', { name: new RegExp(b.title) }).click();
    await expect(page).toHaveURL(new RegExp(`/blog/${b.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: b.title })).toBeVisible();
  });
});

test.describe('The share preview address (what Facebook, X and WhatsApp read)', () => {
  const CRAWLER = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uagent.php)';
  const meta = (html: string, key: string, attr: 'property' | 'name' = 'property') => {
    const m = new RegExp(`<meta ${attr}="${key}" content="([^"]*)">`).exec(html);
    return m ? m[1] : null;
  };
  const get = (id: string, userAgent: string) => fetch(`${URLS.api}/share/articles/${encodeURIComponent(id)}`, { redirect: 'manual', headers: { 'user-agent': userAgent } });

  test('a preview crawler gets the title, description, type, published time and the cover picture; the text is escaped', async () => {
    const cover = await mediaAsset('https://media.qa-example.test/cover.png');
    const heading = `QA Share ${RUN} "Derby" & <b>night</b>`;
    const made = await publish(heading, 'The body is longer than the excerpt.', { excerpt: '  A  short   summary\nof the night.  ', coverImageId: cover });
    const res = await get(made.id, CRAWLER);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/html/);
    expect(res.headers.get('x-robots-tag')).toBe('noindex, follow');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.headers.get('vary') ?? '').toMatch(/user-agent/i);
    const html = await res.text();
    const esc = `QA Share ${RUN} &quot;Derby&quot; &amp; &lt;b&gt;night&lt;/b&gt;`;
    expect(meta(html, 'og:title')).toBe(esc);
    expect(meta(html, 'twitter:title', 'name')).toBe(esc);
    expect(meta(html, 'og:type')).toBe('article');
    expect(meta(html, 'og:site_name')).toBe('Soccernity');
    expect(meta(html, 'og:description')).toBe('A short summary of the night.');
    expect(meta(html, 'description', 'name')).toBe('A short summary of the night.');
    expect(meta(html, 'og:image')).toBe('https://media.qa-example.test/cover.png');
    expect(meta(html, 'twitter:image', 'name')).toBe('https://media.qa-example.test/cover.png');
    expect(meta(html, 'twitter:card', 'name')).toBe('summary_large_image');
    expect(meta(html, 'article:published_time')).toBe(new Date(made.publishedAt).toISOString());
    expect(html).not.toContain('<b>night</b>');
    expect(html).toContain(`href="${URLS.web}/blog/${made.id}"`);
  });

  test('with no usable cover picture the card is the small "summary" one and no image tag is written', async () => {
    const dataCover = await mediaAsset(PIXEL); // not an https address, so never used as the preview picture
    const none = await publish(title('nocover'), 'Body only, so the excerpt comes from the body.');
    const odd = await publish(title('datacover'), 'Another body.', { coverImageId: dataCover });
    for (const made of [none, odd]) {
      const html = await (await get(made.id, CRAWLER)).text();
      expect(meta(html, 'twitter:card', 'name')).toBe('summary');
      expect(meta(html, 'og:image')).toBeNull();
      expect(meta(html, 'twitter:image', 'name')).toBeNull();
      expect(meta(html, 'og:title')).toBe(made.title);
    }
    expect(meta(await (await get(none.id, CRAWLER)).text(), 'og:description')).toBe('Body only, so the excerpt comes from the body.');
  });

  test('a person following the shared link (no crawler) is sent on to the article page; a draft or unknown id is a 404 for both', async () => {
    const made = await publish(title('redirect'), 'Redirect me.');
    const res = await get(made.id, 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`${URLS.web}/blog/${made.id}`);
    expect(res.headers.get('x-robots-tag')).toBe('noindex, follow');
    const draft = await publish(title('sharedraft'), 'Hidden.', {}, 'draft');
    for (const id of [draft.id, '00000000-0000-4000-8000-0000000000dd']) {
      expect((await get(id, CRAWLER)).status).toBe(404);
      expect((await get(id, 'Mozilla/5.0')).status).toBe(404);
    }
  });
});

test.describe('Mobile (390px)', () => {
  test('the article, its pictures and its share icons fit the window, and the icons are 44px targets', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const body = ['A long opening line that has to wrap on a narrow phone screen without making the page scroll sideways at all.', '[[image:1]]', 'Closing line.'].join('\n');
    const made = await publish(`${title('mobile')} with a rather long headline that must wrap`, body, { coverImageId: await mediaAsset(PIXEL) });
    await addPicture(made.id, 1, PIXEL, { alt: 'Wide picture', caption: 'A caption under the picture', width: 1600, height: 400 });
    await placeMarkers(made);

    await page.goto(`/blog/${made.id}`);
    await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
    await expect(page.locator('figure.article-body__figure')).toHaveCount(1);
    await expectNoSidewaysScroll(page);
    const links = page.locator('.share-links__link');
    await expect(links).toHaveCount(6);
    await expectTapTargets(links, 44);
    const fig = await page.locator('figure.article-body__figure').boundingBox();
    expect(fig!.x).toBeGreaterThanOrEqual(0);
    expect(fig!.x + fig!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    // On a phone the byline sits above the share row.
    const meta = await page.locator('.article-detail__meta').boundingBox();
    const share = await page.locator('.article-detail__byline .share-links').boundingBox();
    expect(share!.y).toBeGreaterThanOrEqual(meta!.y + meta!.height - 1);
    await shot(page, '92b-article-mobile');

    // The not-found page fits too.
    await page.goto('/blog/00000000-0000-4000-8000-0000000000ee');
    await expect(page.getByRole('heading', { level: 1, name: 'Article not found' })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});
