import { ConflictException, Injectable, NotFoundException, Optional, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ADMIN_CONTENT_DEFAULT_PAGE_SIZE,
  ADMIN_CONTENT_MAX_PAGE_SIZE,
} from './admin-content.constants';
import { decodeAdminContentCursor, encodeAdminContentCursor } from './cursor.util';
import { CreateArticleDto } from './dto/create-article.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ListArticlesQueryDto } from './dto/list-articles-query.dto';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto';
import { UpdateArticleDto } from './dto/update-article.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { ArticleImageInput, validateArticleImages } from './article-images.validation';
import { ARTICLE_IMAGE_UNREADABLE_MESSAGE, ArticleImageSizeReader } from './article-image-size.service';
import { slugify } from './slug.util';

// GET /admin/articles response shape — lean, list-appropriate columns
// only (Section 5.5's low-bandwidth discipline, the same reasoning
// ClubsService.CLUB_SELECT / CommunityGroupsService.GROUP_SELECT already
// follow). `body` is deliberately NOT selected here — ArticlesPage.tsx's
// own list only ever needs title/date/category (the task brief's own
// literal spec); a caller editing an article already has its full row
// via the create/update responses below, both of which DO include body.
//
// `coverImageId`/`coverImage` (Decision Log #334, resolved) — a nested
// ref (id/url/type), the same shape `category` already gets, so
// ArticlesPage.tsx can show what's attached (or that nothing is) without
// a second round-trip to GET /admin/media/:id. `coverImage` is `null`
// when `coverImageId` is `null`, or when a MediaAsset it once pointed at
// has since been deleted (Article.coverImageId's own onDelete: SetNull —
// see schema.prisma's comment on Article.coverImage).
const ARTICLE_LIST_SELECT = {
  id: true,
  title: true,
  status: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
  authorAdminId: true,
  publishedAt: true,
  createdAt: true,
  coverImageId: true,
  coverImage: { select: { id: true, url: true, type: true } },
} as const;

export type ArticleListItem = Prisma.ArticleGetPayload<{ select: typeof ARTICLE_LIST_SELECT }>;

export interface ArticleListPage {
  items: ArticleListItem[];
  nextCursor: string | null;
}

// POST/PATCH response shape — everything ARTICLE_LIST_SELECT has, plus
// `body`/`excerpt` (the two fields the list view omits). Also fixes a
// real, pre-existing gap found while adding this: createArticle/
// updateArticle previously called `this.prisma.article.create`/`update`
// with NO select/include at all, so — despite adminContent.ts's own
// `Article` TS type on the apps/admin side already claiming a nested
// `category: ArticleCategoryRef` — the real HTTP response never actually
// carried `category` (Prisma omits every relation by default; only
// scalar columns come back unselected). ArticlesPage.tsx's own
// Publish/Unpublish row action applies that response straight onto the
// row via `article.category.name`, so this was a latent runtime bug
// (`Cannot read properties of undefined`), not just a type mismatch —
// pre-existing, not introduced by this change, and fixed here as a
// direct, minimal, necessary side effect of making a new nested
// `coverImage` field on the very same response actually work at all.
const ARTICLE_DETAIL_SELECT = {
  ...ARTICLE_LIST_SELECT,
  body: true,
  excerpt: true,
  // sprint-6/article-inline-images (#866): the images placed in the body, in position order.
  images: {
    orderBy: { position: 'asc' },
    select: {
      id: true,
      mediaAssetId: true,
      alt: true,
      caption: true,
      position: true,
      width: true,
      height: true,
      mediaAsset: { select: { url: true } },
    },
  },
} as const;

type ArticleDetailRow = Prisma.ArticleGetPayload<{ select: typeof ARTICLE_DETAIL_SELECT }>;
type ArticleImageRow = ArticleDetailRow['images'][number];

export interface ArticleImageDetail {
  id: string;
  mediaAssetId: string;
  url: string;
  alt: string;
  caption: string | null;
  position: number;
  width: number | null;
  height: number | null;
}

export type ArticleDetail = Omit<ArticleDetailRow, 'images'> & { images: ArticleImageDetail[] };

// The response carries a flat `url` per image (the Media library's own url), not the nested mediaAsset relation.
function toArticleDetail(row: ArticleDetailRow): ArticleDetail {
  const { images, ...rest } = row;
  return {
    ...rest,
    images: (images ?? []).map((image: ArticleImageRow) => {
      const { mediaAsset, ...own } = image;
      return { ...own, url: mediaAsset.url };
    }),
  };
}

function toImageCreate(image: ArticleImageInput, index: number): Prisma.ArticleImageCreateWithoutArticleInput {
  return {
    mediaAsset: { connect: { id: image.mediaAssetId } },
    alt: (image.alt ?? '').trim(),
    caption: image.caption?.trim() || null,
    position: index + 1,
    width: image.width ?? null,
    height: image.height ?? null,
  };
}

// GET /admin/categories response shape. `articleCount` is a computed
// field (Prisma's own `_count`, a cheap aggregate — no Article rows
// pulled), matching CategoriesPage.tsx's own "Post Count" column;
// `_count` itself is never returned verbatim to keep the response shape
// flat and simple for the frontend to consume.
const CATEGORY_LIST_SELECT = {
  id: true,
  name: true,
  slug: true,
  status: true,
  createdAt: true,
  _count: { select: { articles: true } },
} as const;

type CategoryRow = Prisma.CategoryGetPayload<{ select: typeof CATEGORY_LIST_SELECT }>;
export type CategoryListItem = Omit<CategoryRow, '_count'> & { articleCount: number };

export interface CategoryListPage {
  items: CategoryListItem[];
  nextCursor: string | null;
}

function toCategoryListItem(row: CategoryRow): CategoryListItem {
  const { _count, ...rest } = row;
  return { ...rest, articleCount: _count.articles };
}

// Build Plan Section 4.8 (Admin Service) — Article/Category management.
// See README.md for the full endpoint table, the role-gating reasoning,
// and every Decision Log candidate this module surfaces (the GET/PATCH
// routes beyond Section 4.8's literal POST-only lines, Category.status/
// Article.createdAt/Category.createdAt schema additions).
@Injectable()
export class AdminContentService {
  // `imageSizes` is optional only so the older specs that build this service with a fake prisma alone keep compiling; Nest always
  // provides it. Without it no image can be read, so attaching one is refused with the plain "can't be read" message.
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly imageSizes?: ArticleImageSizeReader,
  ) {}

  // -------------------------------------------------------------------
  // Articles
  // -------------------------------------------------------------------

  private async assertCategoryExists(categoryId: string): Promise<void> {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
  }

  // Same shape as assertCategoryExists, for the OPTIONAL coverImageId FK
  // (Decision Log #334, resolved). Queries `mediaAsset` directly via
  // Prisma rather than injecting MediaService/MediaModule — this
  // module's own established cross-module FK-validation precedent
  // (ContestService.recordRoundResults does the identical thing for
  // ContestEntry.postId, a FK into FeedModule's own Post table) is a
  // direct Prisma read, not a cross-module service call, so this follows
  // that rather than adding a new dependency edge for the first time.
  private async assertMediaAssetExists(mediaAssetId: string): Promise<void> {
    const media = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      select: { id: true },
    });
    if (!media) {
      throw new NotFoundException('Cover image not found');
    }
  }

  private async assertArticleExists(id: string): Promise<{ id: string; status: string; publishedAt: Date | null }> {
    const article = await this.prisma.article.findUnique({
      where: { id },
      select: { id: true, status: true, publishedAt: true },
    });
    if (!article) {
      throw new NotFoundException('Article not found');
    }
    return article;
  }

  // POST /admin/articles (AdminRolesGuard('editor', 'superadmin')).
  // authorAdminId comes from the caller's own verified access token
  // (@CurrentAdmin()), never the body. `status` defaults to Article's
  // own schema @default("draft") when the caller omits it; a caller MAY
  // create an already-published article directly (status: 'published'),
  // in which case publishedAt is set to now() in the same write.
  //
  // `excerpt` (Decision Log #333, resolved) is trimmed and normalized to
  // `null` when omitted or whitespace-only — never stored as `""` —
  // mirroring GrassrootsService.createFixture's own
  // `dto.opponentName?.trim() || undefined` treatment of an optional
  // free-text field. A `null` excerpt is exactly the signal
  // blog.service.ts's public read path already looks for to fall back
  // to excerpt.util.ts's truncateExcerpt(body).
  //
  // `coverImageId` (Decision Log #334, resolved) is OPTIONAL — an
  // article can be created with no cover image at all, same as excerpt.
  // When supplied, it's checked against a real MediaAsset row
  // (assertMediaAssetExists) BEFORE the create runs, same ordering as
  // the category check just above — a bad id is a clean 404, never a
  // raw FK-constraint failure from Postgres.
  async createArticle(adminId: string, dto: CreateArticleDto) {
    await this.assertCategoryExists(dto.categoryId);
    if (dto.coverImageId) {
      await this.assertMediaAssetExists(dto.coverImageId);
    }

    // sprint-6/article-inline-images (#866): the rules run before anything is written, so a refused article leaves nothing behind.
    const given = dto.images ?? [];
    validateArticleImages(dto.body, given);
    const images = await this.withStoredSizes(given);

    const status = dto.status ?? 'draft';
    const created = await this.prisma.article.create({
      data: {
        title: dto.title,
        body: dto.body,
        categoryId: dto.categoryId,
        authorAdminId: adminId,
        status,
        publishedAt: status === 'published' ? new Date() : null,
        excerpt: dto.excerpt?.trim() || null,
        coverImageId: dto.coverImageId ?? null,
        ...(images.length > 0 ? { images: { create: images.map(toImageCreate) } } : {}),
      },
      select: ARTICLE_DETAIL_SELECT,
    });
    return toArticleDetail(created);
  }

  // Every attached image must be a real image in the Media library (the existing upload path processed it already), and its width
  // and height are read from the stored file (sprint-6/a17-followups, #876). Whatever width and height the client sent is dropped:
  // it is never trusted. `known` holds sizes already stored for the same file on this article (an edit that only reorders or
  // re-words does not read the files again). A file that cannot be read refuses the whole request with a plain 422.
  private async withStoredSizes(
    images: ArticleImageInput[],
    known: Map<string, { width: number | null; height: number | null }> = new Map(),
  ): Promise<ArticleImageInput[]> {
    if (images.length === 0) return [];
    const ids = [...new Set(images.map((i) => i.mediaAssetId))];
    const found = await this.prisma.mediaAsset.findMany({ where: { id: { in: ids } }, select: { id: true, type: true, key: true } });
    if (found.length !== ids.length) {
      throw new NotFoundException('One of the images was not found in the Media library.');
    }
    if (found.some((m) => m.type !== 'image')) {
      throw new UnprocessableEntityException('Only images can be placed in the text.');
    }
    const sizes = new Map<string, { width: number; height: number }>();
    for (const asset of found) {
      const stored = known.get(asset.id);
      if (stored?.width && stored?.height) {
        sizes.set(asset.id, { width: stored.width, height: stored.height });
        continue;
      }
      const read = this.imageSizes ? await this.imageSizes.read(asset.key) : null;
      if (!read) throw new UnprocessableEntityException(ARTICLE_IMAGE_UNREADABLE_MESSAGE);
      sizes.set(asset.id, read);
    }
    return images.map((i) => ({ ...i, width: sizes.get(i.mediaAssetId)!.width, height: sizes.get(i.mediaAssetId)!.height }));
  }

  // GET /admin/articles/:id: the same shape POST and PATCH answer with. 404 for an unknown id, like PATCH.
  async getArticle(id: string): Promise<ArticleDetail> {
    await this.assertArticleExists(id);
    return toArticleDetail(await this.prisma.article.findUniqueOrThrow({ where: { id }, select: ARTICLE_DETAIL_SELECT }));
  }

  // GET /admin/articles (AdminRolesGuard('editor', 'superadmin') — see
  // README.md's "who may view" reasoning for why this diverges from
  // moderation's own view-vs-mutate role split). Keyset-paginated,
  // newest-first, two optional exact-match filters.
  async listArticles(query: ListArticlesQueryDto): Promise<ArticleListPage> {
    const limit = Math.min(query.limit ?? ADMIN_CONTENT_DEFAULT_PAGE_SIZE, ADMIN_CONTENT_MAX_PAGE_SIZE);

    const conditions: Prisma.ArticleWhereInput[] = [];
    if (query.status) {
      conditions.push({ status: query.status });
    }
    if (query.categoryId) {
      conditions.push({ categoryId: query.categoryId });
    }
    if (query.cursor) {
      const cursor = decodeAdminContentCursor(query.cursor);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }

    const where: Prisma.ArticleWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const rows = await this.prisma.article.findMany({
      where,
      select: ARTICLE_LIST_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeAdminContentCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items, nextCursor };
  }

  // PATCH /admin/articles/:id (AdminRolesGuard('editor', 'superadmin')).
  // Every field optional. No per-author edit restriction is enforced —
  // a deliberate choice, disclosed in README.md, not an oversight: unlike
  // Grassroots fixtures or Contest entries, Article carries no product
  // requirement anywhere in Section 4.8/8.4 that only its own author may
  // edit it, and this codebase's only precedent for that kind of
  // restriction (GrassrootsService) is justified by a genuinely different
  // shape of resource (two-party sports records, not shared editorial
  // content) — any editor/superadmin may edit any article, the same
  // shared-newsroom model most CMSes use.
  //
  // publishedAt is set to now() the FIRST time an article's status moves
  // to 'published' (i.e. it was previously null). Reverting to 'draft'
  // deliberately does NOT clear a previously-set publishedAt — preserved
  // as the historical "first went live at" record, mirroring this
  // codebase's own precedent of preserving a historical timestamp field
  // rather than nulling it out on a later state change (e.g.
  // ModerationService.decideAppeal leaving appealStatus as 'overturned'
  // rather than resetting it to null). Re-publishing a second time is a
  // no-op on publishedAt (it already has a value).
  async updateArticle(id: string, dto: UpdateArticleDto) {
    const existing = await this.assertArticleExists(id);

    if (dto.categoryId) {
      await this.assertCategoryExists(dto.categoryId);
    }
    // A real, non-null coverImageId is checked against a real MediaAsset
    // row (assertMediaAssetExists) BEFORE the update runs, same as
    // category above. An explicit `coverImageId: null` is the clear
    // signal (see below) — nothing to validate for that case.
    if (dto.coverImageId) {
      await this.assertMediaAssetExists(dto.coverImageId);
    }

    // sprint-6/article-inline-images (#866): changing the text OR the images re-checks the pair, so a text edit cannot leave a
    // marker pointing at nothing and an images edit cannot leave an image unplaced. Images omitted = left as they are.
    let replaceImages: ArticleImageInput[] | null = null;
    if (dto.body !== undefined || dto.images !== undefined) {
      const current = await this.prisma.article.findUnique({
        where: { id },
        select: { body: true, images: { orderBy: { position: 'asc' }, select: { mediaAssetId: true, alt: true, caption: true, width: true, height: true } } },
      });
      const effectiveBody = dto.body ?? current?.body ?? '';
      const effectiveImages: ArticleImageInput[] = dto.images ?? current?.images ?? [];
      validateArticleImages(effectiveBody, effectiveImages);
      if (dto.images !== undefined) {
        const known = new Map((current?.images ?? []).map((i) => [i.mediaAssetId, { width: i.width, height: i.height }] as const));
        replaceImages = await this.withStoredSizes(dto.images, known);
      }
    }

    const data: Prisma.ArticleUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.body !== undefined) data.body = dto.body;
    if (dto.categoryId !== undefined) data.category = { connect: { id: dto.categoryId } };
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'published' && existing.publishedAt === null) {
        data.publishedAt = new Date();
      }
    }
    // A caller explicitly sending `excerpt: ""` (or whitespace-only)
    // clears a previously-set curated excerpt back to `null` — reverting
    // to blog.service.ts's own auto-truncated fallback — rather than
    // storing the empty string. Same normalization as createArticle.
    if (dto.excerpt !== undefined) data.excerpt = dto.excerpt.trim() || null;
    // `coverImageId` (Decision Log #334, resolved) is a genuinely
    // three-way-optional field on this DTO, distinguished by
    // `!== undefined`: omitted entirely -> leave the current cover image
    // untouched (this `if` never runs); a real MediaAsset id -> connect
    // it (already validated to exist, above); an EXPLICIT `null` -> clear
    // it back to no cover image at all, via Prisma's own `disconnect`
    // relation op (sets the FK column to NULL) — mirroring `category`'s
    // own relation-object style immediately above, rather than writing
    // the raw scalar `coverImageId` column directly (Prisma's CHECKED
    // `ArticleUpdateInput`, which `data` is typed as here, doesn't expose
    // that scalar for a `@relation` field at all — only the nested
    // connect/disconnect object).
    if (dto.coverImageId !== undefined) {
      data.coverImage = dto.coverImageId === null ? { disconnect: true } : { connect: { id: dto.coverImageId } };
    }

    if (replaceImages === null) {
      return toArticleDetail(await this.prisma.article.update({ where: { id }, data, select: ARTICLE_DETAIL_SELECT }));
    }
    // New set of images: the old rows go and the new ones are written in the same transaction as the text.
    const replacement = replaceImages;
    const [, updated] = await this.prisma.$transaction([
      this.prisma.articleImage.deleteMany({ where: { articleId: id } }),
      this.prisma.article.update({
        where: { id },
        data: { ...data, ...(replacement.length > 0 ? { images: { create: replacement.map(toImageCreate) } } : {}) },
        select: ARTICLE_DETAIL_SELECT,
      }),
    ]);
    return toArticleDetail(updated);
  }

  // -------------------------------------------------------------------
  // Categories
  // -------------------------------------------------------------------

  // POST /admin/categories (AdminRolesGuard('editor', 'superadmin')).
  // `slug` is always derived server-side (slug.util.ts) — never trusted
  // from the client. A duplicate slug (i.e. an effectively-duplicate
  // name) surfaces as a clear 409, not a raw P2002 — the same
  // pre-check-plus-race-safe-backstop pattern
  // CommunityGroupsService.createGroup already established for its own
  // nameNormalized @@unique constraint.
  async createCategory(dto: CreateCategoryDto) {
    const slug = slugify(dto.name);
    try {
      return await this.prisma.category.create({
        data: { name: dto.name, slug },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('A category with this name already exists');
      }
      throw err;
    }
  }

  // GET /admin/categories (AdminRolesGuard('editor', 'superadmin')).
  // Keyset-paginated, newest-first, one optional exact-match `status`
  // filter. `articleCount` is CategoriesPage.tsx's own "Post Count"
  // column, computed via Prisma's `_count` (a cheap aggregate).
  async listCategories(query: ListCategoriesQueryDto): Promise<CategoryListPage> {
    const limit = Math.min(query.limit ?? ADMIN_CONTENT_DEFAULT_PAGE_SIZE, ADMIN_CONTENT_MAX_PAGE_SIZE);

    const conditions: Prisma.CategoryWhereInput[] = [];
    if (query.status) {
      conditions.push({ status: query.status });
    }
    if (query.cursor) {
      const cursor = decodeAdminContentCursor(query.cursor);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }

    const where: Prisma.CategoryWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const rows = await this.prisma.category.findMany({
      where,
      select: CATEGORY_LIST_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map(toCategoryListItem);
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last ? encodeAdminContentCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items, nextCursor };
  }

  // PATCH /admin/categories/:id (AdminRolesGuard('editor', 'superadmin')).
  // Covers a rename (slug re-derived server-side, re-checked for
  // uniqueness the same way createCategory is) and/or the active/
  // inactive status toggle. No category-deletion route exists anywhere
  // in this module by design — see README.md; retiring a category via
  // this same PATCH covers the real underlying need (Article.categoryId
  // has no ON DELETE CASCADE, so a hard delete would orphan every
  // Article referencing it).
  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    const data: Prisma.CategoryUpdateInput = {};
    if (dto.name !== undefined) {
      data.name = dto.name;
      data.slug = slugify(dto.name);
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }

    try {
      return await this.prisma.category.update({ where: { id }, data });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('A category with this name already exists');
      }
      throw err;
    }
  }
}
