import { UnprocessableEntityException } from '@nestjs/common';
import { ARTICLE_IMAGE_MAX, listMarkers } from '../blog/article-image-markers.util';

// sprint-6/article-inline-images (Decision Log #866). One place for the rules, so create and update refuse the same things in the
// same words. Every breach is a 422 with a plain message the admin form shows as it is.
export const ARTICLE_IMAGE_TEXT_MAX = 200;

export interface ArticleImageInput {
  mediaAssetId: string;
  alt?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
}

export function validateArticleImages(body: string, images: ArticleImageInput[]): void {
  if (images.length > ARTICLE_IMAGE_MAX) {
    throw new UnprocessableEntityException(`An article can have up to ${ARTICLE_IMAGE_MAX} images.`);
  }
  images.forEach((image, index) => {
    const n = index + 1;
    const alt = (image.alt ?? '').trim();
    if (alt.length < 1 || alt.length > ARTICLE_IMAGE_TEXT_MAX) {
      throw new UnprocessableEntityException(`Image ${n} needs alt text (1 to ${ARTICLE_IMAGE_TEXT_MAX} characters).`);
    }
    if ((image.caption ?? '').trim().length > ARTICLE_IMAGE_TEXT_MAX) {
      throw new UnprocessableEntityException(`The caption for image ${n} can be up to ${ARTICLE_IMAGE_TEXT_MAX} characters.`);
    }
  });

  const placed = new Map<number, number>();
  for (const n of listMarkers(body)) {
    if (n < 1 || n > images.length) {
      throw new UnprocessableEntityException(`[[image:${n}]] in the text has no matching image.`);
    }
    placed.set(n, (placed.get(n) ?? 0) + 1);
  }
  for (const [n, count] of placed) {
    if (count > 1) {
      throw new UnprocessableEntityException(`[[image:${n}]] appears more than once. Each image goes in the text once.`);
    }
  }
  for (let n = 1; n <= images.length; n += 1) {
    if (!placed.has(n)) {
      throw new UnprocessableEntityException(
        `Image ${n} is not placed in the text. Add [[image:${n}]] on a line of its own, or remove the image.`,
      );
    }
  }
}
