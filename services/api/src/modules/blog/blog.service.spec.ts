import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BlogService } from './blog.service';
import { encodeArticleCursor, encodeCategoryCursor } from './cursor.util';
import { sealCursor } from '../../signed-cursor/signed-cursor';

// Mocked-Prisma unit tests, following admin-content.service.spec.ts /
// community-groups.service.spec.ts. No e2e spec accompanies this module
// — every method here is a plain findMany/findFirst against Article's
// already-existing categoryId/authorAdminId FKs, no raw SQL, no
// transaction, no novel Prisma relation or constraint (see
// test/README.md's own three e2e-add triggers, none of which apply
// here — the same conclusion admin-content/README.md and
// admin-dashboard/README.md each already reached for their own
// analogous plain-read modules).

function buildPrismaMock() {
  const prisma = {
    article: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
    },
    category: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  } as unknown as PrismaService;

  return prisma;
}

function articleRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'article-1',
    title: 'A title',
    body: 'A '.repeat(150).trim(), // 300 chars, long enough to exercise real truncation
    publishedAt: new Date('2026-09-01T10:00:00.000Z'),
    category: { id: 'category-1', name: 'Premier League', slug: 'premier-league' },
    authorAdmin: { fullName: 'Jane Editor' },
    // Decision Log #334, resolved — `null` by default, matching a
    // published article with no cover image set. `coverImageId` is
    // deliberately not on this factory — PUBLIC_ARTICLE_SELECT never
    // selects it (see that const's own comment; only the admin side
    // exposes the bare id).
    coverImage: null,
    ...overrides,
  };
}

function categoryRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'category-1',
    name: 'Premier League',
    slug: 'premier-league',
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    ...overrides,
  };
}

describe('BlogService', () => {
  describe('listArticles', () => {
    it('always filters to status: published, publishedAt not null', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      await service.listArticles({});

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([{ status: 'published', publishedAt: { not: null } }]),
      );
      expect(call.orderBy).toEqual([{ publishedAt: 'desc' }, { id: 'desc' }]);
    });

    it('q matches the title, excerpt or body, on top of the published filter, under a time limit', async () => {
      const prisma = buildPrismaMock();
      const transaction = jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma));
      Object.assign(prisma, { $transaction: transaction, $executeRaw: jest.fn().mockResolvedValue(0) });
      const service = new BlogService(prisma);

      await service.listArticles({ q: ' 100% derby ' });

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      const contains = { contains: '100\\% derby', mode: 'insensitive' };
      expect(call.where.AND).toEqual([
        { status: 'published', publishedAt: { not: null } },
        { OR: [{ title: contains }, { excerpt: contains }, { body: contains }] },
      ]);
      expect(transaction).toHaveBeenCalledTimes(1);
    });

    it('never selects authorAdminId or status directly — only authorAdmin.fullName', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      await service.listArticles({});

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      expect(call.select.authorAdminId).toBeUndefined();
      expect(call.select.status).toBeUndefined();
      expect(call.select.authorAdmin).toEqual({ select: { fullName: true } });
    });

    it('filters by categoryId when supplied, ANDed with the published filter AND the category being active', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      await service.listArticles({ categoryId: 'category-1' });

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([{ categoryId: 'category-1', category: { status: 'active' } }]),
      );
    });

    it('filters by categorySlug when supplied, also requiring the category to be active', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      await service.listArticles({ categorySlug: 'premier-league' });

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([{ category: { slug: 'premier-league', status: 'active' } }]),
      );
    });

    it('combines categoryId and categorySlug when both are supplied, each still requiring an active category', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      await service.listArticles({ categoryId: 'category-1', categorySlug: 'premier-league' });

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          { categoryId: 'category-1', category: { status: 'active' } },
          { category: { slug: 'premier-league', status: 'active' } },
        ]),
      );
    });

    it('returns an empty page for a categoryId scoped to an inactive category — never an error', async () => {
      // The service passes `category: { status: 'active' }` through to
      // Prisma's own WHERE clause; a real Postgres query against an
      // inactive category's id would then match zero rows. This test
      // proves the service-level behavior on that "zero rows" outcome —
      // an inactive category's already-published articles behave as if
      // that category has no published articles at all, matching
      // listCategories' own "inactive is simply absent" behavior — not
      // that the WHERE clause itself is correct (the two tests above
      // already prove that).
      const prisma = buildPrismaMock();
      (prisma.article.findMany as jest.Mock).mockResolvedValue([]);
      const service = new BlogService(prisma);

      const page = await service.listArticles({ categoryId: 'inactive-category-1' });

      expect(page.items).toEqual([]);
      expect(page.nextCursor).toBeNull();
    });

    it('applies the cursor as an additional AND condition on publishedAt/id', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);
      const cursor = sealCursor(
        encodeArticleCursor({ publishedAt: new Date('2026-09-01T00:00:00.000Z'), id: 'article-0' }),
        'blog:articles',
        1,
      ) as string;

      await service.listArticles({ cursor, limit: 5 });

      const call = (prisma.article.findMany as jest.Mock).mock.calls[0][0];
      expect(call.take).toBe(6);
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          {
            OR: [
              { publishedAt: { lt: new Date('2026-09-01T00:00:00.000Z') } },
              { publishedAt: new Date('2026-09-01T00:00:00.000Z'), id: { lt: 'article-0' } },
            ],
          },
        ]),
      );
    });

    it('strips body and derives a truncated excerpt in the response, and returns nextCursor only when a further page exists', async () => {
      const prisma = buildPrismaMock();
      const rows = Array.from({ length: 3 }, (_, i) =>
        articleRow({ id: `article-${i}`, publishedAt: new Date(2026, 8, 1 + i) }),
      );
      (prisma.article.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new BlogService(prisma);

      const page = await service.listArticles({ limit: 2 });

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).not.toBeNull();
      const first = page.items[0] as unknown as { body?: unknown; excerpt: string };
      expect(first.body).toBeUndefined();
      expect(first.excerpt.length).toBeLessThan(rows[0].body.length);
      expect(first.excerpt.endsWith('…')).toBe(true);
    });

    it('returns the full body untruncated as the excerpt when it is already short', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findMany as jest.Mock).mockResolvedValue([articleRow({ body: 'Short body.' })]);
      const service = new BlogService(prisma);

      const page = await service.listArticles({});

      expect(page.items[0].excerpt).toBe('Short body.');
    });

    it('uses the admin-curated excerpt when set, never the truncated body', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findMany as jest.Mock).mockResolvedValue([
        articleRow({ excerpt: 'A hand-written summary.' }),
      ]);
      const service = new BlogService(prisma);

      const page = await service.listArticles({});

      expect(page.items[0].excerpt).toBe('A hand-written summary.');
    });

    it('falls back to the truncated body when excerpt is explicitly null', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findMany as jest.Mock).mockResolvedValue([articleRow({ excerpt: null, body: 'Short body.' })]);
      const service = new BlogService(prisma);

      const page = await service.listArticles({});

      expect(page.items[0].excerpt).toBe('Short body.');
    });

    // Decision Log #334, resolved.
    it('exposes coverImage as null when the article has none set', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findMany as jest.Mock).mockResolvedValue([articleRow()]);
      const service = new BlogService(prisma);

      const page = await service.listArticles({});

      expect(page.items[0].coverImage).toBeNull();
    });

    it('passes through the resolved coverImage (url/type) when one is set', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findMany as jest.Mock).mockResolvedValue([
        articleRow({ coverImage: { url: 'https://media.example.com/cover.jpg', type: 'image' } }),
      ]);
      const service = new BlogService(prisma);

      const page = await service.listArticles({});

      expect(page.items[0].coverImage).toEqual({ url: 'https://media.example.com/cover.jpg', type: 'image' });
    });
  });

  describe('getArticleById', () => {
    it('queries with status: published, publishedAt not null, ANDed with the id', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findFirst as jest.Mock).mockResolvedValue(articleRow());
      const service = new BlogService(prisma);

      await service.getArticleById('article-1');

      const call = (prisma.article.findFirst as jest.Mock).mock.calls[0][0];
      expect(call.where).toEqual({ id: 'article-1', status: 'published', publishedAt: { not: null } });
    });

    it('404s for a non-existent id', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findFirst as jest.Mock).mockResolvedValue(null);
      const service = new BlogService(prisma);

      await expect(service.getArticleById('missing')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('404s for a real but unpublished (draft) article — same as a non-existent id', async () => {
      // A draft never matches the findFirst's own status: 'published'
      // filter, so Prisma itself returns null — this test documents that
      // a draft's real id is indistinguishable from a missing one from
      // the caller's side, matching this codebase's don't-leak-existence
      // convention.
      const prisma = buildPrismaMock();
      (prisma.article.findFirst as jest.Mock).mockResolvedValue(null);
      const service = new BlogService(prisma);

      await expect(service.getArticleById('a-real-draft-id')).rejects.toBeInstanceOf(NotFoundException);
      const call = (prisma.article.findFirst as jest.Mock).mock.calls[0][0];
      expect(call.where.status).toBe('published');
    });

    it('returns the full body on a real published article', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findFirst as jest.Mock).mockResolvedValue(articleRow({ body: 'Full body here.' }));
      const service = new BlogService(prisma);

      const result = await service.getArticleById('article-1');
      expect(result.body).toBe('Full body here.');
      expect(result.author).toBe('Jane Editor');
    });

    it('uses the admin-curated excerpt when set, on the detail path too', async () => {
      const prisma = buildPrismaMock();
      (prisma.article.findFirst as jest.Mock).mockResolvedValue(
        articleRow({ body: 'Full body here.', excerpt: 'A hand-written summary.' }),
      );
      const service = new BlogService(prisma);

      const result = await service.getArticleById('article-1');
      expect(result.excerpt).toBe('A hand-written summary.');
      expect(result.body).toBe('Full body here.');
      expect(result.coverImage).toBeNull();
    });
  });

  describe('listCategories', () => {
    it('always filters to status: active', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      await service.listCategories({});

      const call = (prisma.category.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(expect.arrayContaining([{ status: 'active' }]));
      expect(call.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    });

    it('has no status query param path — a caller cannot ask for inactive categories', async () => {
      const prisma = buildPrismaMock();
      const service = new BlogService(prisma);

      // ListPublicCategoriesQueryDto has no `status` field at all; even
      // if a caller's raw query object carried one (bypassing the DTO),
      // the service itself never reads query.status.
      await service.listCategories({ cursor: undefined, limit: undefined } as never);

      const call = (prisma.category.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual([{ status: 'active' }]);
    });

    it('strips createdAt from the response shape', async () => {
      const prisma = buildPrismaMock();
      (prisma.category.findMany as jest.Mock).mockResolvedValue([categoryRow()]);
      const service = new BlogService(prisma);

      const page = await service.listCategories({});

      expect(page.items[0]).toEqual({ id: 'category-1', name: 'Premier League', slug: 'premier-league' });
    });

    it('applies the cursor and returns nextCursor only when a further page exists', async () => {
      const prisma = buildPrismaMock();
      const cursor = sealCursor(
        encodeCategoryCursor({ createdAt: new Date('2026-09-01T00:00:00.000Z'), id: 'category-0' }),
        'blog:categories',
        1,
      ) as string;
      const rows = Array.from({ length: 2 }, (_, i) =>
        categoryRow({ id: `category-${i}`, createdAt: new Date(2026, 8, 1 + i) }),
      );
      (prisma.category.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new BlogService(prisma);

      const page = await service.listCategories({ cursor, limit: 1 });

      expect(page.items).toHaveLength(1);
      expect(page.nextCursor).not.toBeNull();
    });
  });
});
