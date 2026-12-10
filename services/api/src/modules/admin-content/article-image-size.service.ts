import { Injectable } from '@nestjs/common';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import type SharpFactory from 'sharp';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';

// sharp is CommonJS with `export =`; required the same way the media pipeline does (post-media/ffmpeg-media-processor.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp') as typeof SharpFactory;

// sprint-6/a17-followups (Decision Log #870). The stored size of an article image comes from the stored file itself, never from the
// browser: the admin form used to send what the browser measured, and an image sent without a size showed without a reserved box,
// so the public page jumped when it loaded. The file is read back from storage and its header read with sharp (the image library
// the media pipeline already uses). Only the header is decoded; the pixels are not.
export interface ArticleImageSize {
  width: number;
  height: number;
}

export const ARTICLE_IMAGE_UNREADABLE_MESSAGE = "That image can't be read. Upload it again.";

@Injectable()
export class ArticleImageSizeReader {
  constructor(private readonly storage: DirectUploadStorageService) {}

  /** The width and height of the stored file at `key` as it is displayed (EXIF rotation applied), or null when it cannot be read. */
  async read(key: string): Promise<ArticleImageSize | null> {
    let dir: string | null = null;
    try {
      dir = await mkdtemp(path.join(tmpdir(), 'article-image-'));
      const file = path.join(dir, 'image');
      await this.storage.downloadToFile(key, file);
      return sizeFromMetadata(await sharp(file).metadata());
    } catch {
      return null;
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

/** Pure part of the read, so it is tested without a file: swaps width and height for a sideways EXIF orientation (5 to 8). */
export function sizeFromMetadata(meta: { width?: number; height?: number; orientation?: number }): ArticleImageSize | null {
  const { width, height } = meta;
  if (!Number.isInteger(width) || !Number.isInteger(height) || !width || !height || width < 1 || height < 1) return null;
  const sideways = (meta.orientation ?? 1) >= 5;
  return sideways ? { width: height, height: width } : { width, height };
}
