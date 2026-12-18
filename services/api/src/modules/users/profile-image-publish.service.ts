import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { ProfileImageKind } from './user-image-review.service';
import { profileKeysToDeleteNow } from './profile-image-evidence.util';
import { publicProfileKeyFor } from './profile-image.util';

// backend/b036-avatar-cover-check + backend/b037-profile-image-review (B-036, B-037; Decision Log #411 item 1).
// The ONE place a pending profile picture is PUBLISHED. Used by the automatic check (ProfileImageCheckService,
// when the result is clearly fine) and by the moderator queue (ProfileImageReviewService, on Approve), so the
// two can never publish differently.

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export interface PendingProfileImage {
  userId: string;
  kind: ProfileImageKind;
  /** The private key the decision was made on. */
  key: string;
}

@Injectable()
export class ProfileImagePublishService {
  private readonly logger = new Logger(ProfileImagePublishService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DirectUploadStorageService,
  ) {}

  /**
   * Copies the checked file to the public prefix, verifies the copy, then flips the row to 'approved' pointing at the
   * public key -- ONLY if the row still points at the key that was checked and is still 'pending'. Returns false (and
   * removes the copy) when it does not: the picture was replaced, removed or decided while the copy was made. The old
   * private object is removed afterwards, best effort.
   *
   * FAIL CLOSED: if the copy fails or does not match, this throws and nothing is approved (the picture stays pending
   * and private).
   */
  // `audit`, when given, is written in the same transaction as the approval (the moderator queue's audit row).
  async publish(image: PendingProfileImage, audit?: (tx: Prisma.TransactionClient) => Promise<unknown>): Promise<boolean> {
    const { userId, kind, key } = image;
    const publicKey = publicProfileKeyFor(key);

    const original = await this.storage.head(key);
    if (!original) throw new Error(`The stored ${kind} ${key} is missing`);
    const contentType = original.contentType ?? CONTENT_TYPE_BY_EXT[key.split('.').pop() ?? ''] ?? 'application/octet-stream';
    await this.storage.copyObject(key, publicKey, contentType);
    const copy = await this.storage.head(publicKey);
    if (!copy || copy.size !== original.size) {
      await this.deleteQuietly(publicKey, `Bad public copy of ${kind}`);
      throw new Error(`The public copy of ${kind} ${key} does not match the original`);
    }

    const url = this.storage.publicUrlFor(publicKey);
    let written: number;
    try {
      const approve = (db: Pick<Prisma.TransactionClient, 'user'>) =>
        kind === 'avatar'
          ? db.user.updateMany({
              where: { id: userId, avatarKey: key, avatarStatus: 'pending' },
              data: {
                avatarKey: publicKey,
                avatarStatus: 'approved',
                avatarUrl: url,
              },
            })
          : db.user.updateMany({
              where: { id: userId, coverKey: key, coverStatus: 'pending' },
              data: {
                coverKey: publicKey,
                coverStatus: 'approved',
                coverUrl: url,
              },
            });
      const result = audit
        ? await this.prisma.$transaction(async (tx) => {
            const r = await approve(tx);
            if (r.count > 0) await audit(tx);
            return r;
          })
        : await approve(this.prisma);
      written = result.count;
    } catch (err) {
      await this.deleteQuietly(publicKey, `Unrecorded public copy of ${kind}`);
      throw err;
    }

    if (written === 0) {
      // The picture was replaced, removed or decided while the copy was made. The public copy is not the live file.
      await this.discardUnrecordedCopy(userId, kind, publicKey);
      return false;
    }
    await this.deletePrivateOriginal(userId, kind, key);
    return true;
  }

  // The private original left behind once the public copy is live. backend/suspected-illegal-profile-images (B-206):
  // between publishing and this delete a child-safety-vetted admin may set the picture aside. That path withdraws the
  // public file back to THIS SAME private key (same user and file name) and points the row at it, so the "original"
  // is now the only copy of the evidence. It is therefore kept when (a) the row points at it again, or (b) a
  // set-aside record protects the file (the deferral is written so the sweep finishes it later). Fail closed: if the
  // check cannot run, nothing is deleted. A residual window of a few milliseconds remains between this check and the
  // delete (a set-aside that completes entirely inside it), recorded in the users README.
  private async deletePrivateOriginal(userId: string, kind: ProfileImageKind, key: string): Promise<void> {
    try {
      const row = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { avatarKey: true, coverKey: true },
      });
      const live = row ? (kind === 'avatar' ? row.avatarKey : row.coverKey) : null;
      if (live === key) return;
      const free = await profileKeysToDeleteNow(this.prisma, [{ kind, userId, key }], new Date());
      if (free.length === 0) return;
    } catch (err) {
      this.logger.warn(
        `Private original of ${kind}: ${key} kept because the set-aside check could not run (${err instanceof Error ? err.message : String(err)}).`,
      );
      return;
    }
    await this.deleteQuietly(key, `Private original of ${kind}`);
  }

  /** Removes a public copy that was made but never recorded -- unless something else has since made it the live file. */
  private async discardUnrecordedCopy(userId: string, kind: ProfileImageKind, publicKey: string): Promise<void> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarKey: true, coverKey: true },
    });
    const live = row ? (kind === 'avatar' ? row.avatarKey : row.coverKey) : null;
    if (live === publicKey) return;
    await this.deleteQuietly(publicKey, `Unrecorded public copy of ${kind}`);
  }

  private async deleteQuietly(key: string, context: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (err) {
      this.logger.warn(`${context}: ${key} not deleted (${err instanceof Error ? err.message : String(err)}).`);
    }
  }
}
