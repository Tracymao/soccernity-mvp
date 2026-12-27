import { openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { escapeLike } from '../../db/escape-like';
import { withStatementTimeout } from '../../db/statement-timeout';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { BLOG_DEFAULT_PAGE_SIZE, BLOG_MAX_PAGE_SIZE } from './blog.constants';
import {
  decodeArticleCursor,
  decodeCategoryCursor,
  encodeArticleCursor,
  encodeCategoryCursor,
} from './cursor.util';
import { ListPublicArticlesQueryDto } from './dto/list-articles-query.dto';
import { ListPublicCategoriesQueryDto } from './dto/list-categories-query.dto';
import { truncateExcerpt } from './excerpt.util';
import { textForExcerpt } from './article-image-markers.util';

// Public read-only Article select — deliberately narrower than
// admin-content.service.ts's own ARTICLE_LIST_SELECT: no
// `authorAdminId` (the raw AdminUser id must never leak publicly — only
// `authorAdmin.fullName` is exposed, never `email` or any other
// AdminUser field), no `status` (every row this service ever returns is
// already known to be 'published', per PUBLISHED_ARTICLE_FILTER below).
// `body` IS selected here — read only to derive the excerpt fallback
// (excerpt.util.ts) when `excerpt` itself is unset and, on the detail
// path, to return in full — the list-response shape
// (toPublicArticleListItem) strips it back out. `excerpt` (Decision Log
// #333, resolved) is the admin-curated summary; see
// toPublicArticleListItem's own comment for the fallback rule.
//
// `coverImageId`/`coverImage` (Decision Log #334, resolved) — same
// nested shape (id/url/type) admin-content.service.ts's own
// ARTICLE_LIST_SELECT exposes, minus `coverImageId` itself (a bare
// MediaAsset id has no public use once `coverImage.url` is already
// here — the admin side keeps the bare id too, since ArticlesPage.tsx's
// picker needs it to pre-select the current image on an edit).
const PUBLIC_ARTICLE_SELECT = {
  id: true,
  title: true,
  body: true,
  excerpt: true,
  publishedAt: true,
  category: { select: { id: true, name: true, slug: true } },
  authorAdmin: { select: { fullName: true } },
  coverImage: { select: { url: true, type: true } },
} as const;

// sprint-6/article-inline-images (#866): only the detail read carries the images (the list stays lean).
const PUBLIC_ARTICLE_DETAIL_SELECT = {
  ...PUBLIC_ARTICLE_SELECT,
  images: {
    orderBy: { position: 'asc' },
    select: { position: true, alt: true, caption: true, width: true, height: true, mediaAsset: { select: { url: true } } },
  },
} as const;

type PublicArticleRow = Prisma.ArticleGetPayload<{ select: typeof PUBLIC_ARTICLE_SELECT }>;
type PublicArticleDetailRow = Prisma.ArticleGetPayload<{ select: typeof PUBLIC_ARTICLE_DETAIL_SELECT }>;

export interface PublicArticleCategoryRef {
  id: string;
  name: string;
  slug: string;
}

// `null` when the article has no cover image set, or when the
// MediaAsset it once pointed at has since been deleted
// (Article.coverImageId's own `onDelete: SetNull`, schema.prisma).
export interface PublicArticleCoverImage {
  url: string;
  type: string;
}

export interface PublicArticleListItem {
  id: string;
  title: string;
  excerpt: string;
  publishedAt: Date;
  category: PublicArticleCategoryRef;
  author: string;
  coverImage: PublicArticleCoverImage | null;
}

export interface PublicArticleImage {
  /** 1-based; the N of the [[image:N]] line in `body` that places it. */
  position: number;
  url: string;
  alt: string;
  caption: string | null;
  width: number | null;
  height: number | null;
}

export interface PublicArticleDetail extends PublicArticleListItem {
  /** The text as written, [[image:N]] marker lines included; the page turns them into pictures. */
  body: string;
  images: PublicArticleImage[];
}

export interface PublicArticleListPage {
  items: PublicArticleListItem[];
  nextCursor: string | null;
}

// `excerpt` (Decision Log #333, resolved): use the admin's own curated
// value when set (AdminContentService.createArticle/updateArticle both
// normalize a whitespace-only value to `null`, so a non-null value here
// is always real, non-empty text — no `.trim()` needed on this side);
// otherwise fall back to excerpt.util.ts's own unstored, word-boundary
// truncation of `body`, unchanged from before this field existed.
function toPublicArticleListItem(row: PublicArticleRow): PublicArticleListItem {
  return {
    id: row.id,
    title: row.title,
    // A marker never reaches a summary, curated or computed.
    excerpt: textForExcerpt(row.excerpt ?? '').trim() || truncateExcerpt(textForExcerpt(row.body)),
    // Non-null by PUBLISHED_ARTICLE_FILTER's own WHERE clause (every row
    // reaching this function was queried with `publishedAt: { not: null }`).
    publishedAt: row.publishedAt as Date,
    category: row.category,
    author: row.authorAdmin.fullName,
    coverImage: row.coverImage,
  };
}

function toPublicArticleDetail(row: PublicArticleDetailRow): PublicArticleDetail {
  return {
    ...toPublicArticleListItem(row),
    body: row.body,
    images: (row.images ?? []).map((image) => ({
      position: image.position,
      url: image.mediaAsset.url,
      alt: image.alt,
      caption: image.caption,
      width: image.width,
      height: image.height,
    })),
  };
}

// Every published-article query in this service is gated by this.
// `status: 'published'` is the real gate; `publishedAt: { not: null }`
// is a defensive second-layer check — the invariant "status ===
// 'published' implies publishedAt is set" is enforced only in
// application code (admin-content.service.ts's createArticle/
// updateArticle), never a DB constraint — mirroring this codebase's
// established belt-and-braces style (e.g. leaderboard.service.ts's own
// defensive active-account re-check on top of the rollup's own filter).
const PUBLISHED_ARTICLE_FILTER: Prisma.ArticleWhereInput = {
  status: 'published',
  publishedAt: { not: null },
};

const PUBLIC_CATEGORY_SELECT = {
  id: true,
  name: true,
  slug: true,
  createdAt: true,
} as const;

type PublicCategoryRow = Prisma.CategoryGetPayload<{ select: typeof PUBLIC_CATEGORY_SELECT }>;

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
}

function toPublicCategory(row: PublicCategoryRow): PublicCategory {
  return { id: row.id, name: row.name, slug: row.slug };
}

export interface PublicCategoryListPage {
  items: PublicCategory[];
  nextCursor: string | null;
}

// Build Plan Section 4 — the public-facing Blog/Articles feed (Sprint
// 4's second deliverable, independent of the Sports Hub work). A
// dedicated top-level service, deliberately NOT folded into
// AdminContentService — see README.md's "one service or two" section
// for the full reasoning. Nothing in this file has any notion of "am I
// allowed to see the draft version" — every method is gated to
// status: 'published' (Article) / status: 'active' (Category) at the
// query level, not by a guard, because these routes carry no auth at
// all (Build Plan Section 4's own "no auth required" line for this
// feed).
@Injectable()
export class BlogService {
  constructor(private readonly prisma: PrismaService) {}

  // GET /articles — no auth. `categoryId`/`categorySlug` are alternate,
  // combinable filters on the referenced Category (see
  // ListPublicArticlesQueryDto's own header comment).
  //
  // When either filter is supplied, the referenced Category must also be
  // 'active' — the same gate GET /categories already applies to its own
  // listing. A request scoped to an inactive category's articles behaves
  // as if that category has no published articles at all (an empty page,
  // never an error), matching how GET /categories already hides an
  // inactive category from the public tab list. This is a genuine,
  // disclosed change from this service's earlier behavior, which left an
  // inactive category's already-published articles reachable through
  // this filtered path (they remain reachable via the unfiltered "All"
  // listing and via GET /articles/:id — this filter does not touch
  // either of those).
  async listArticles(query: ListPublicArticlesQueryDto): Promise<PublicArticleListPage> {
    const limit = Math.min(query.limit ?? BLOG_DEFAULT_PAGE_SIZE, BLOG_MAX_PAGE_SIZE);

    const conditions: Prisma.ArticleWhereInput[] = [PUBLISHED_ARTICLE_FILTER];
    if (query.categoryId) {
      conditions.push({ categoryId: query.categoryId, category: { status: 'active' } });
    }
    if (query.categorySlug) {
      conditions.push({ category: { slug: query.categorySlug, status: 'active' } });
    }
    // Public route, no sign-in: the page limit for a signed-out reader applies (signed-cursor/signed-cursor.ts).
    const opened = openCursor(query.cursor, 'blog:articles', false);
    if (opened.exhausted) return { items: [], nextCursor: null };
    if (opened.inner) {
      const cursor = decodeArticleCursor(opened.inner);
      conditions.push({
        OR: [{ publishedAt: { lt: cursor.publishedAt } }, { publishedAt: cursor.publishedAt, id: { lt: cursor.id } }],
      });
    }

    const q = query.q?.trim();
    if (q) {
      const contains = { contains: escapeLike(q), mode: 'insensitive' as const };
      conditions.push({ OR: [{ title: contains }, { excerpt: contains }, { body: contains }] });
    }

    const findArgs = {
      where: { AND: conditions },
      select: PUBLIC_ARTICLE_SELECT,
      orderBy: [{ publishedAt: 'desc' as const }, { id: 'desc' as const }],
      take: limit + 1,
    };
    // A text query reads article bodies, so it runs under the same time limit as search.
    const rows = q
      ? await withStatementTimeout(this.prisma, 'article-search', (tx) => tx.article.findMany(findArgs))
      : await this.prisma.article.findMany(findArgs);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map(toPublicArticleListItem);
    const last = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && last
        ? sealCursor(encodeArticleCursor({ publishedAt: last.publishedAt as Date, id: last.id }), 'blog:articles', opened.pages + 1)
        : null;

    return { items, nextCursor };
  }

  // GET /articles/:id — no auth. A draft (or a non-existent id) is a
  // plain 404, indistinguishable from each other — matching this
  // codebase's established "don't leak existence" convention (e.g.
  // UsersService.assertFollowGraphVisible, ModerationService's own
  // 404-before-403 ordering). A public caller has no way to tell "this
  // id doesn't exist" apart from "this id is a real, unpublished draft."
  async getArticleById(id: string): Promise<PublicArticleDetail> {
    const row = await this.prisma.article.findFirst({
      where: { id, ...PUBLISHED_ARTICLE_FILTER },
      select: PUBLIC_ARTICLE_DETAIL_SELECT,
    });
    if (!row) {
      throw new NotFoundException('Article not found');
    }
    return toPublicArticleDetail(row);
  }

  // GET /categories — no auth, active only. Deliberately no `status`
  // query param at all (unlike GET /admin/categories) — see
  // ListPublicCategoriesQueryDto's own header comment.
  async listCategories(query: ListPublicCategoriesQueryDto): Promise<PublicCategoryListPage> {
    const limit = Math.min(query.limit ?? BLOG_DEFAULT_PAGE_SIZE, BLOG_MAX_PAGE_SIZE);

    const conditions: Prisma.CategoryWhereInput[] = [{ status: 'active' }];
    const opened = openCursor(query.cursor, 'blog:categories', false);
    if (opened.exhausted) return { items: [], nextCursor: null };
    if (opened.inner) {
      const cursor = decodeCategoryCursor(opened.inner);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }

    const rows = await this.prisma.category.findMany({
      where: { AND: conditions },
      select: PUBLIC_CATEGORY_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map(toPublicCategory);
    const last = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && last
        ? sealCursor(encodeCategoryCursor({ createdAt: last.createdAt, id: last.id }), 'blog:categories', opened.pages + 1)
        : null;

    return { items, nextCursor };
  }
}
