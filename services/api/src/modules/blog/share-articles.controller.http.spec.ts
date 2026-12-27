import { INestApplication, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { RedisService } from '../../redis/redis.service';
import { ArticlesController } from './articles.controller';
import { BlogService } from './blog.service';
import { ShareArticlesController } from './share-articles.controller';

// CH-H26: GET /share/articles/:id.
const ID = '11111111-1111-4111-8111-111111111111';
const WEB = 'https://web.soccernity.test';
const API = 'https://api.soccernity.test';
const CRAWLER = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36';
const SHARE = `${API}/share/articles/${ID}`;

// A real BlogService over a mocked Prisma, so the excerpt fallback and the
// published-only filter are the public route's own.
const row = {
  id: ID,
  title: 'Zaha returns',
  body: 'Body of the article. '.repeat(40),
  excerpt: 'A curated summary.' as string | null,
  publishedAt: new Date('2026-11-01T10:00:00.000Z'),
  category: { id: 'c1', name: 'News', slug: 'news' },
  authorAdmin: { fullName: 'Editor' },
  coverImage: { url: 'https://media.soccernity.test/cover.jpg', type: 'image' } as {
    url: string;
    type: string;
  } | null,
};

describe('ShareArticlesController (HTTP layer)', () => {
  let app: INestApplication;
  const findFirst = jest.fn();
  const env: Record<string, string> = { WEB_APP_BASE_URL: `${WEB}/`, API_PUBLIC_BASE_URL: `${API}/` };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ShareArticlesController, ArticlesController],
      providers: [
        { provide: BlogService, useValue: new BlogService({ article: { findFirst } } as never) },
        { provide: ConfigService, useValue: { get: (key: string) => env[key] } },
        // ArticlesController's text-search limit needs it; no request here has a q.
        { provide: RedisService, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => findFirst.mockReset().mockResolvedValue(row));
  afterAll(async () => app.close());

  const get = (userAgent: string, path = `/share/articles/${ID}`) =>
    request(app.getHttpServer()).get(path).set('User-Agent', userAgent);

  const meta = (html: string, key: string) =>
    new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`).exec(html)?.[1];

  const expectShareHeaders = (headers: Record<string, string>) => {
    expect(headers['x-robots-tag']).toBe('noindex, follow');
    expect(headers['cache-control']).toBe('public, max-age=300');
    expect(headers['vary']).toContain('User-Agent');
    expect(headers['set-cookie']).toBeUndefined();
  };

  it('gives a preview crawler 200 HTML with the article tags and no script', async () => {
    const res = await get(CRAWLER).expect(200);

    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expectShareHeaders(res.headers);
    expect(res.text).toContain('<title>Zaha returns</title>');
    expect(meta(res.text, 'og:type')).toBe('article');
    expect(meta(res.text, 'og:site_name')).toBe('Soccernity');
    expect(meta(res.text, 'og:title')).toBe('Zaha returns');
    expect(meta(res.text, 'og:description')).toBe('A curated summary.');
    expect(meta(res.text, 'og:url')).toBe(SHARE);
    expect(meta(res.text, 'og:image')).toBe('https://media.soccernity.test/cover.jpg');
    expect(meta(res.text, 'twitter:card')).toBe('summary_large_image');
    expect(meta(res.text, 'twitter:title')).toBe('Zaha returns');
    expect(meta(res.text, 'twitter:description')).toBe('A curated summary.');
    expect(meta(res.text, 'twitter:image')).toBe('https://media.soccernity.test/cover.jpg');
    expect(meta(res.text, 'article:published_time')).toBe('2026-11-01T10:00:00.000Z');
    expect(res.text).toContain(`<a href="${WEB}/blog/${ID}">`);
    expect(res.text).not.toContain('<script');
    expect(res.text).not.toContain('og:image:width');
  });

  it.each([
    'Facebot',
    'Twitterbot/1.0',
    'WhatsApp/2.23',
    'LinkedInBot/1.0',
    'Slackbot-LinkExpanding 1.0',
    'Slack-ImgProxy (+https://api.slack.com/robots)',
    'TelegramBot (like TwitterBot)',
    'Mozilla/5.0 (compatible; Discordbot/2.0)',
    'Pinterest/0.2',
    'SkypeUriPreview Preview/0.5',
    'FACEBOOKEXTERNALHIT/1.1',
  ])('treats %s as a preview crawler', async (userAgent) => {
    await get(userAgent).expect(200);
  });

  it('redirects a normal browser to the real article page', async () => {
    const res = await get(BROWSER).expect(302);

    expect(res.headers['location']).toBe(`${WEB}/blog/${ID}`);
    expectShareHeaders(res.headers);
  });

  it('falls back to the truncated body when there is no curated excerpt', async () => {
    findFirst.mockResolvedValue({ ...row, excerpt: null });
    const res = await get(CRAWLER).expect(200);

    const description = meta(res.text, 'og:description') as string;
    expect(description.startsWith('Body of the article.')).toBe(true);
    expect(description.endsWith('…')).toBe(true);
    expect(description.length).toBeLessThanOrEqual(201);
  });

  it.each([
    ['there is no cover', null],
    ['the cover is a video', { url: 'https://media.soccernity.test/clip.mp4', type: 'video' }],
  ])('uses the site share image when %s', async (_case, coverImage) => {
    findFirst.mockResolvedValue({ ...row, coverImage });
    const res = await get(CRAWLER).expect(200);

    expect(meta(res.text, 'og:image')).toBe(`${WEB}/share-image.png`);
    expect(meta(res.text, 'twitter:image')).toBe(`${WEB}/share-image.png`);
    expect(res.text).not.toContain('clip.mp4');
  });

  it('escapes admin-entered text in attributes and in element text', async () => {
    const hostile = `He said "<script>" & 'left'`;
    findFirst.mockResolvedValue({ ...row, title: hostile, excerpt: hostile });
    const res = await get(CRAWLER).expect(200);

    const escaped = 'He said &quot;&lt;script&gt;&quot; &amp; &#39;left&#39;';
    expect(res.text).toContain(`<title>${escaped}</title>`);
    expect(res.text).toContain(`<h1>${escaped}</h1>`);
    expect(meta(res.text, 'og:title')).toBe(escaped);
    expect(meta(res.text, 'og:description')).toBe(escaped);
    expect(meta(res.text, 'twitter:title')).toBe(escaped);
    expect(res.text).not.toContain('<script');
    expect(res.text).not.toContain(hostile);
  });

  it.each([
    ['crawler', CRAWLER],
    ['browser', BROWSER],
  ])('gives a %s the same 404 as the JSON route for a draft or unknown id', async (_case, userAgent) => {
    findFirst.mockResolvedValue(null);

    const json = await get(userAgent, `/articles/${ID}`).expect(404);
    const share = await get(userAgent).expect(404);

    expect(share.body).toEqual(json.body);
    expect(share.body).toEqual(new NotFoundException('Article not found').getResponse());
    expect(share.headers['set-cookie']).toBeUndefined();
    expect(findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: ID, status: 'published' }) }),
    );
  });
});
