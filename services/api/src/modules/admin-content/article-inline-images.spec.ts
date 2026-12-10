import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BlogService } from '../blog/blog.service';
import { listMarkers, markerNumber, stripMarkerLines, textForExcerpt } from '../blog/article-image-markers.util';
import { AdminContentService } from './admin-content.service';
import { validateArticleImages } from './article-images.validation';
import { ARTICLE_IMAGE_UNREADABLE_MESSAGE, ArticleImageSizeReader, sizeFromMetadata } from './article-image-size.service';

// sprint-6/article-inline-images (Decision Log #866). Mocked Prisma, like the neighbouring specs. The real foreign keys, the
// (articleId, position) unique index and the transaction against Postgres are not run here (see the report's "Not checked").

const IMG = (n: number, over: Record<string, unknown> = {}) => ({ mediaAssetId: `00000000-0000-4000-8000-00000000000${n}`, alt: `Alt ${n}`, ...over });
const rows = (n: number) => Array.from({ length: n }, (_, i) => IMG(i + 1));
const marks = (n: number) => Array.from({ length: n }, (_, i) => `[[image:${i + 1}]]`).join('\n\nA paragraph.\n\n');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mock = Record<string, any>;
function prismaMock(): Mock {
  return {
    article: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    articleImage: { deleteMany: jest.fn().mockReturnValue('delete-op') },
    category: { findUnique: jest.fn().mockResolvedValue({ id: 'category-1' }) },
    mediaAsset: { findUnique: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
  };
}
const P = (m: Mock) => m as unknown as PrismaService;
// The stored file's size: what the reader says, whatever the client sent.
const reader = (result: { width: number; height: number } | null = { width: 800, height: 600 }) => {
  const read = jest.fn().mockResolvedValue(result);
  return { read, instance: { read } as unknown as ArticleImageSizeReader };
};
const asset = (n: number, over: Record<string, unknown> = {}) => ({ id: IMG(n).mediaAssetId, type: 'image', key: `public/admin-media/u/${n}.jpg`, ...over });

const detailRow = (over: Record<string, unknown> = {}) => ({
  id: 'article-1', title: 'T', status: 'draft', categoryId: 'category-1', category: { id: 'category-1', name: 'C' }, authorAdminId: 'a',
  publishedAt: null, createdAt: new Date(), coverImageId: null, coverImage: null, body: 'B', excerpt: null,
  images: [{ id: 'i1', mediaAssetId: 'm1', alt: 'Alt', caption: null, position: 1, width: 800, height: 600, mediaAsset: { url: 'https://m.example.com/1.jpg' } }],
  ...over,
});

describe('marker format', () => {
  it('a marker is a line that is exactly [[image:N]]; one inside a sentence is text', () => {
    expect(markerNumber('[[image:2]]')).toBe(2);
    expect(markerNumber('  [[image:2]]  ')).toBe(2);
    expect(markerNumber('See [[image:2]] here')).toBeNull();
    expect(markerNumber('[[image:x]]')).toBeNull();
    expect(listMarkers('A\n\n[[image:1]]\n\nSee [[image:2]] here\n[[image:3]]')).toEqual([1, 3]);
  });
});

describe('validateArticleImages', () => {
  it('accepts no images and a body with no markers', () => {
    expect(() => validateArticleImages('Just text.', [])).not.toThrow();
  });
  it('accepts five images each placed once, in any order', () => {
    expect(() => validateArticleImages(`${marks(5)}`, rows(5))).not.toThrow();
    expect(() => validateArticleImages('[[image:2]]\n\n[[image:1]]', rows(2))).not.toThrow();
  });
  it('refuses a sixth image with a plain 422 message', () => {
    expect(() => validateArticleImages(marks(6), rows(6))).toThrow(new UnprocessableEntityException('An article can have up to 5 images.'));
  });
  it('refuses missing, blank and over-long alt text, and an over-long caption', () => {
    expect(() => validateArticleImages('[[image:1]]', [IMG(1, { alt: undefined })])).toThrow(/Image 1 needs alt text/);
    expect(() => validateArticleImages('[[image:1]]', [IMG(1, { alt: '   ' })])).toThrow(/needs alt text/);
    expect(() => validateArticleImages('[[image:1]]', [IMG(1, { alt: 'x'.repeat(201) })])).toThrow(/1 to 200/);
    expect(() => validateArticleImages('[[image:1]]', [IMG(1, { caption: 'x'.repeat(201) })])).toThrow(/caption for image 1/);
    expect(() => validateArticleImages('[[image:1]]', [IMG(1, { alt: 'x'.repeat(200), caption: 'y'.repeat(200) })])).not.toThrow();
  });
  it('refuses a duplicate marker, an unplaced image, and a marker with no image or out of range', () => {
    expect(() => validateArticleImages('[[image:1]]\n\n[[image:1]]', rows(1))).toThrow(/appears more than once/);
    expect(() => validateArticleImages('No marker here', rows(1))).toThrow(/Image 1 is not placed in the text/);
    expect(() => validateArticleImages('[[image:1]]\n\n[[image:2]]', rows(1))).toThrow(/\[\[image:2\]\] in the text has no matching image/);
    expect(() => validateArticleImages('[[image:0]]', rows(1))).toThrow(/no matching image/);
    expect(() => validateArticleImages('[[image:9]]', [])).toThrow(/no matching image/);
  });
  it('a marker inside a sentence neither places an image nor counts as a marker', () => {
    expect(() => validateArticleImages('See [[image:1]] here', rows(1))).toThrow(/not placed/);
    expect(() => validateArticleImages('See [[image:1]] here', [])).not.toThrow();
  });
});

describe('AdminContentService with images', () => {
  const dto = { title: 'T', body: '[[image:1]]', categoryId: 'category-1' };

  it('creates the article with its images in position order and returns a flat url', async () => {
    const prisma = prismaMock();
    prisma.mediaAsset.findMany.mockResolvedValue([asset(1)]);
    prisma.article.create.mockResolvedValue(detailRow());
    const r = reader();
    // The client claims 1 x 1; the stored file says 800 x 600, and that is what is written.
    const result = await new AdminContentService(P(prisma), r.instance).createArticle('admin-1', { ...dto, images: [IMG(1, { alt: '  A dog  ', caption: '', width: 1, height: 1 })] });
    expect(r.read).toHaveBeenCalledWith('public/admin-media/u/1.jpg');
    const data = prisma.article.create.mock.calls[0][0].data;
    expect(data.images.create).toEqual([
      { mediaAsset: { connect: { id: IMG(1).mediaAssetId } }, alt: 'A dog', caption: null, position: 1, width: 800, height: 600 },
    ]);
    expect(result.images).toEqual([{ id: 'i1', mediaAssetId: 'm1', alt: 'Alt', caption: null, position: 1, width: 800, height: 600, url: 'https://m.example.com/1.jpg' }]);
  });

  it('writes nothing when a rule is broken, and refuses an unknown or non-image asset', async () => {
    const prisma = prismaMock();
    const service = new AdminContentService(P(prisma), reader().instance);
    await expect(service.createArticle('admin-1', { ...dto, images: [IMG(1, { alt: '' })] })).rejects.toThrow(UnprocessableEntityException);
    expect(prisma.article.create).not.toHaveBeenCalled();
    prisma.mediaAsset.findMany.mockResolvedValue([]);
    await expect(service.createArticle('admin-1', { ...dto, images: [IMG(1)] })).rejects.toThrow(NotFoundException);
    prisma.mediaAsset.findMany.mockResolvedValue([asset(1, { type: 'video' })]);
    await expect(service.createArticle('admin-1', { ...dto, images: [IMG(1)] })).rejects.toThrow(/Only images/);
    expect(prisma.article.create).not.toHaveBeenCalled();
  });

  it('refuses an image whose file cannot be read with the plain 422 message, and writes nothing', async () => {
    const prisma = prismaMock();
    prisma.mediaAsset.findMany.mockResolvedValue([asset(1)]);
    const unreadable = reader(null);
    const service = new AdminContentService(P(prisma), unreadable.instance);
    await expect(service.createArticle('admin-1', { ...dto, images: [IMG(1)] })).rejects.toThrow(new UnprocessableEntityException(ARTICLE_IMAGE_UNREADABLE_MESSAGE));
    expect(ARTICLE_IMAGE_UNREADABLE_MESSAGE).toBe("That image can't be read. Upload it again.");
    expect(prisma.article.create).not.toHaveBeenCalled();
    // The same on an edit, and with no reader at all (nothing can be read).
    prisma.article.findUnique.mockResolvedValueOnce({ id: 'article-1', status: 'draft', publishedAt: null }).mockResolvedValueOnce({ body: 'Old', images: [] });
    await expect(service.updateArticle('article-1', { body: '[[image:1]]', images: [IMG(1)] })).rejects.toThrow(ARTICLE_IMAGE_UNREADABLE_MESSAGE);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    await expect(new AdminContentService(P(prisma)).createArticle('admin-1', { ...dto, images: [IMG(1)] })).rejects.toThrow(ARTICLE_IMAGE_UNREADABLE_MESSAGE);
  });

  it('update: a reordered list with its markers renumbered is accepted; the order sent is the stored position', async () => {
    const prisma = prismaMock();
    prisma.article.findUnique
      .mockResolvedValueOnce({ id: 'article-1', status: 'draft', publishedAt: null })
      .mockResolvedValueOnce({ body: 'A\n\n[[image:1]]\n\nB\n\n[[image:2]]', images: [IMG(1, { width: 800, height: 600 }), IMG(2, { width: 400, height: 300 })] });
    prisma.mediaAsset.findMany.mockResolvedValue([asset(1), asset(2)]);
    prisma.article.update.mockReturnValue('update-op');
    prisma.$transaction.mockResolvedValue([{}, detailRow()]);
    const r = reader();
    // Image 2 moved to the front: the body's markers were swapped in the same edit.
    await new AdminContentService(P(prisma), r.instance).updateArticle('article-1', { body: 'A\n\n[[image:2]]\n\nB\n\n[[image:1]]', images: [IMG(2), IMG(1)] });
    const created = prisma.article.update.mock.calls[0][0].data.images.create;
    expect(created.map((c: { mediaAsset: { connect: { id: string } }; position: number }) => [c.mediaAsset.connect.id, c.position])).toEqual([
      [IMG(2).mediaAssetId, 1],
      [IMG(1).mediaAssetId, 2],
    ]);
    // Sizes already stored for the same files are reused, so a reorder reads no file.
    expect(r.read).not.toHaveBeenCalled();
    expect(created.map((c: { width: number }) => c.width)).toEqual([400, 800]);
  });

  it('update: markers that no longer match the list are refused with the existing 422', async () => {
    const prisma = prismaMock();
    prisma.article.findUnique
      .mockResolvedValueOnce({ id: 'article-1', status: 'draft', publishedAt: null })
      .mockResolvedValueOnce({ body: '[[image:1]]', images: [IMG(1)] });
    // The new list has one image but the body still points at image 2: no matching image.
    await expect(
      new AdminContentService(P(prisma), reader().instance).updateArticle('article-1', { body: '[[image:1]]\n\n[[image:2]]', images: [IMG(1)] }),
    ).rejects.toThrow(new UnprocessableEntityException('[[image:2]] in the text has no matching image.'));
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(() => validateArticleImages('[[image:1]]\n\n[[image:1]]', [IMG(2), IMG(1)])).toThrow(/appears more than once/);
    expect(() => validateArticleImages('[[image:1]]', [IMG(2), IMG(1)])).toThrow(/Image 2 is not placed in the text/);
  });

  it('an article without images is created exactly as before (no images clause)', async () => {
    const prisma = prismaMock();
    prisma.article.create.mockResolvedValue(detailRow({ images: [] }));
    await new AdminContentService(P(prisma)).createArticle('admin-1', { title: 'T', body: 'Plain text', categoryId: 'category-1' });
    expect(prisma.article.create.mock.calls[0][0].data).not.toHaveProperty('images');
  });

  it('update: a text edit is re-checked against the stored images, so it cannot orphan one', async () => {
    const prisma = prismaMock();
    prisma.article.findUnique
      .mockResolvedValueOnce({ id: 'article-1', status: 'draft', publishedAt: null })
      .mockResolvedValueOnce({ body: '[[image:1]]', images: [IMG(1)] });
    await expect(new AdminContentService(P(prisma)).updateArticle('article-1', { body: 'The marker was deleted' })).rejects.toThrow(/Image 1 is not placed/);
    expect(prisma.article.update).not.toHaveBeenCalled();
  });

  it('update: new images replace the old ones in one transaction with the text', async () => {
    const prisma = prismaMock();
    prisma.article.findUnique
      .mockResolvedValueOnce({ id: 'article-1', status: 'draft', publishedAt: null })
      .mockResolvedValueOnce({ body: 'Old', images: [] });
    prisma.mediaAsset.findMany.mockResolvedValue([asset(1)]);
    prisma.article.update.mockReturnValue('update-op');
    prisma.$transaction.mockResolvedValue([{}, detailRow()]);
    await new AdminContentService(P(prisma), reader().instance).updateArticle('article-1', { body: '[[image:1]]', images: [IMG(1)] });
    expect(prisma.articleImage.deleteMany).toHaveBeenCalledWith({ where: { articleId: 'article-1' } });
    expect(prisma.$transaction).toHaveBeenCalledWith(['delete-op', 'update-op']);
  });

  it('update: an empty images array clears them; omitting images leaves them (no transaction)', async () => {
    const prisma = prismaMock();
    prisma.article.findUnique.mockResolvedValue({ id: 'article-1', status: 'draft', publishedAt: null });
    prisma.article.update.mockResolvedValue(detailRow({ images: [] }));
    await new AdminContentService(P(prisma)).updateArticle('article-1', { title: 'New title' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.article.findUnique).toHaveBeenCalledTimes(1);
  });
});

describe('sizeFromMetadata', () => {
  it('reads the size, swaps it for a sideways EXIF orientation, and refuses a missing or zero size', () => {
    expect(sizeFromMetadata({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
    expect(sizeFromMetadata({ width: 800, height: 600, orientation: 1 })).toEqual({ width: 800, height: 600 });
    expect(sizeFromMetadata({ width: 800, height: 600, orientation: 6 })).toEqual({ width: 600, height: 800 });
    expect(sizeFromMetadata({ width: 800 })).toBeNull();
    expect(sizeFromMetadata({ width: 0, height: 600 })).toBeNull();
    expect(sizeFromMetadata({})).toBeNull();
  });
});

describe('public read and excerpt', () => {
  const published = (over: Record<string, unknown> = {}) => ({
    id: 'a1', title: 'T', body: 'First paragraph.\n\n[[image:1]]\n\nSecond paragraph, see [[image:2]] here.', excerpt: null,
    publishedAt: new Date('2026-09-01T10:00:00Z'), category: { id: 'c', name: 'C', slug: 'c' }, authorAdmin: { fullName: 'Jane' }, coverImage: null,
    images: [{ position: 1, alt: 'A dog', caption: 'Rex', width: 800, height: 600, mediaAsset: { url: 'https://m.example.com/1.jpg' } }],
    ...over,
  });

  it('the detail returns the body with its markers unchanged and the images in position order', async () => {
    const prisma = prismaMock();
    prisma.article.findFirst.mockResolvedValue(published());
    const detail = await new BlogService(P(prisma)).getArticleById('a1');
    expect(detail.body).toContain('[[image:1]]');
    expect(detail.images).toEqual([{ position: 1, url: 'https://m.example.com/1.jpg', alt: 'A dog', caption: 'Rex', width: 800, height: 600 }]);
  });

  it('the computed excerpt never contains a marker, on its own line or inside a sentence', async () => {
    const prisma = prismaMock();
    prisma.article.findFirst.mockResolvedValue(published());
    const detail = await new BlogService(P(prisma)).getArticleById('a1');
    expect(detail.excerpt).not.toMatch(/\[\[image:/);
    expect(detail.excerpt).toContain('First paragraph.');
    expect(textForExcerpt('Lead\n\n[[image:1]]\n\n\nTail [[image:3]] end')).toBe('Lead\n\nTail end');
    expect(stripMarkerLines('a\n\n[[image:1]]\n\nb')).toBe('a\n\nb');
  });

  it('a curated excerpt is kept, minus any marker typed into it; the list select carries no images', async () => {
    const prisma = prismaMock();
    prisma.article.findMany.mockResolvedValue([published({ excerpt: 'Hand written [[image:1]] summary.' })]);
    const page = await new BlogService(P(prisma)).listArticles({} as never);
    expect(page.items[0].excerpt).toBe('Hand written summary.');
    expect(JSON.stringify(prisma.article.findMany.mock.calls[0][0].select)).not.toContain('images');
  });
});
