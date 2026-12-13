import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { PUBLIC_POST_MEDIA_PREFIX } from '../../storage/storage-prefixes';
import { CLEANUP_SELECT, deleteStoredObjects, HASH_RECORD_CLEARED, keysToDeleteNow } from './post-media-cleanup.util';

// backend/media-privacy-vetting-followups (B-257; Decision Log #430 item 2). WHERE a processed media file
// lives, and the moves between the two prefixes. The rule:
//
//     a file is in the PUBLIC prefix (post-media/) only while it is approved and not held by reports;
//     anything awaiting a decision, held, or rejected lives in the PRIVATE prefix (private-media/).
//
// Two moves, with deliberately opposite failure behaviour:
//
//   PUBLISH  private -> public. FAILS CLOSED: copy, verify the copy, and only then (the caller) writes
//            'approved'. If anything fails the item stays pending and nothing is public.
//   WITHDRAW public -> private. Fails SAFE the other way round: the database gate (the post-media
//            visibility fragment) already hides the item the moment its status changes, so a failed move
//            only leaves an object lingering; publishedAt stays set and reconcile() retries it.
//
// backend/b290-removed-post-media (B-290, Decision Log #484): the invariant gains one more condition. A public
// object exists iff the file is approved, not held by reports AND its post is not removed by moderation
// (Post.removedByModerationAt). When Remove Content is recorded the public copy is withdrawn at once (withdrawForPost,
// after the commit, best effort); the PRIVATE copy is kept as evidence. An approved file normally has NO private copy
// (finishPublish deletes it after publishing), so withdraw() makes one first (copy public -> private, verify) -- the
// same path a report-held file takes. An overturned appeal clears the removal and the same reconciler republishes
// (republishForPost). The private object is deleted only when the removing report closes: that is the daily
// RejectedMediaSweepService.confirmModerationRemovals, not this file. If the withdraw's copy fails, the public object
// lingers but the post is already hidden by the database read gate, and reconcile() retries.
//
// Nothing IN HERE deletes a REJECTED file's private object: reconcile() selects only approved rows for deletion.
// (B-283, Decision Log #464: the object IS deleted, by the lifecycle paths -- post deleted, upload deleted,
// quarantine/unattached purge, account anonymised or purged -- and by the daily stray sweep, unless the uploader
// is under an active hold or the post has a report not yet closed. See rejected-media-evidence.util.ts.
// Statutory-reporting/evidence handling beyond that stays OPEN under counsel, B-206.)
//
// KNOWN NARROW RACE (documented in README.md): a moderator "keep" landing in the same instant as an
// automatic withdraw of that same item can leave an approved row whose public object was just removed.
// reconcile() heals it from the retained private copy. Every other transition is serialised by the guarded
// updateMany (status in the WHERE) on every write.

export const PRIVATE_PREFIX = 'private-media';
export const PUBLIC_PREFIX = PUBLIC_POST_MEDIA_PREFIX;

/** The private key for a media row: same shape as the public key, different prefix. */
export function privateKeyFor(uploaderId: string, id: string, ext: string): string {
  return `${PRIVATE_PREFIX}/${uploaderId}/${id}.${ext}`;
}

export function publicKeyFor(uploaderId: string, id: string, ext: string): string {
  return `${PUBLIC_PREFIX}/${uploaderId}/${id}.${ext}`;
}

interface ObjectRow {
  id: string;
  status: string;
  hiddenPendingReview: boolean;
  contentType: string | null;
  privateKey: string | null;
  publicKey: string | null;
  publishedAt: Date | null;
  /** The post the file is attached to (null while unattached). Selected so the moderation-removal condition is known. */
  post?: { removedByModerationAt: Date | null } | null;
}

const OBJECT_SELECT = {
  id: true,
  status: true,
  hiddenPendingReview: true,
  contentType: true,
  privateKey: true,
  publicKey: true,
  publishedAt: true,
  post: { select: { removedByModerationAt: true } },
} as const;

/** The Prisma condition for "this file's post is removed by moderation" (used in the withdraw queries). */
export const POST_REMOVED_BY_MODERATION: Prisma.PostMediaWhereInput = { post: { is: { removedByModerationAt: { not: null } } } };

/** The Prisma condition for "this file is not attached to a post removed by moderation". */
export const POST_NOT_REMOVED_BY_MODERATION: Prisma.PostMediaWhereInput = {
  OR: [{ postId: null }, { post: { is: { removedByModerationAt: null } } }],
};

/** True when the item should have an object in the public prefix. */
export function shouldBePublic(row: {
  status: string;
  hiddenPendingReview: boolean;
  post?: { removedByModerationAt: Date | null } | null;
}): boolean {
  return row.status === 'approved' && !row.hiddenPendingReview && !row.post?.removedByModerationAt;
}

@Injectable()
export class PostMediaObjectsService {
  private readonly logger = new Logger(PostMediaObjectsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DirectUploadStorageService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  // ---- PUBLISH ------------------------------------------------------------------------------------

  /**
   * Copies the file from the private prefix to the public one and VERIFIES the copy (size matches the
   * private original). Does not touch the database and does not delete the private object: the caller
   * writes 'approved' + publishedAt (guarded) afterwards, then calls finishPublish. Throws on any failure
   * (nothing is left public: a bad copy is deleted), so the caller keeps the item pending.
   * A file that is already published is left alone.
   */
  async copyToPublic(row: Pick<ObjectRow, 'id' | 'contentType' | 'privateKey' | 'publicKey' | 'publishedAt'>): Promise<void> {
    if (row.publishedAt) return;
    if (!row.privateKey || !row.publicKey || !row.contentType) {
      throw new Error(`Media ${row.id} has no private file to publish`);
    }
    const original = await this.storage.head(row.privateKey);
    if (!original) throw new Error(`Media ${row.id}: private file ${row.privateKey} is missing`);
    await this.storage.copyObject(row.privateKey, row.publicKey, row.contentType);
    const copy = await this.storage.head(row.publicKey);
    if (!copy || copy.size !== original.size) {
      await this.deleteQuietly(row.publicKey, `Bad copy of media ${row.id}`);
      throw new Error(`Media ${row.id}: the public copy does not match the original`);
    }
  }

  /**
   * Removes a public copy that was made but never recorded because the approval lost a race. Called only
   * after a guarded 'approved' write found nothing to update, so somebody else's write has already
   * committed: if that write approved the item, the copy IS the live file and is kept.
   */
  async discardUnrecordedCopy(id: string, publicKey: string): Promise<void> {
    const now = await this.prisma.postMedia.findUnique({ where: { id }, select: OBJECT_SELECT });
    if (now && shouldBePublic(now)) return;
    await this.deleteQuietly(publicKey, `Unrecorded public copy of media ${id}`);
  }

  /** After 'approved' + publishedAt are written: the private original is no longer needed. Best effort. */
  async finishPublish(id: string): Promise<void> {
    const row = await this.prisma.postMedia.findUnique({ where: { id }, select: OBJECT_SELECT });
    if (!row || !row.privateKey || !row.publishedAt || !shouldBePublic(row)) return;
    try {
      await this.storage.delete(row.privateKey);
      await this.prisma.postMedia.updateMany({
        where: { id, status: 'approved', hiddenPendingReview: false, publishedAt: { not: null } },
        data: { privateKey: null },
      });
    } catch (err) {
      this.logger.warn(`Private original of ${id} not deleted yet (${msg(err)}); reconcile will retry.`);
    }
  }

  // ---- WITHDRAW -----------------------------------------------------------------------------------

  /**
   * Takes a file back out of the public prefix: makes sure a private copy exists (copy + verify), clears
   * publishedAt, and deletes the public object. A no-op unless the item is published AND should not be
   * (not approved, or held by reports). If the object delete fails the marker is put back so reconcile()
   * retries; meanwhile the database gate already hides the item.
   */
  async withdraw(id: string): Promise<'withdrawn' | 'noop' | 'failed'> {
    const row = await this.prisma.postMedia.findUnique({ where: { id }, select: OBJECT_SELECT });
    if (!row || !row.publishedAt || !row.publicKey || shouldBePublic(row)) return 'noop';

    const contentType = row.contentType ?? 'application/octet-stream';
    let privateKey = row.privateKey;
    try {
      if (!privateKey) {
        const ext = row.publicKey.split('.').pop() ?? 'bin';
        const owner = row.publicKey.split('/')[1];
        privateKey = privateKeyFor(owner, row.id, ext);
        const original = await this.storage.head(row.publicKey);
        if (!original) throw new Error(`public file ${row.publicKey} is missing`);
        await this.storage.copyObject(row.publicKey, privateKey, contentType);
        const copy = await this.storage.head(privateKey);
        if (!copy || copy.size !== original.size) {
          await this.deleteQuietly(privateKey, `Bad private copy of media ${id}`);
          throw new Error('the private copy does not match the public original');
        }
      }
    } catch (err) {
      this.logger.warn(`Withdraw of media ${id} deferred: ${msg(err)}. The item is already hidden; reconcile will retry.`);
      return 'failed';
    }

    // Claim the withdrawal, recording where the file now lives, only while it still should not be public.
    const claimed = await this.prisma.postMedia.updateMany({
      where: {
        id,
        publishedAt: { not: null },
        OR: [{ status: { not: 'approved' } }, { hiddenPendingReview: true }, POST_REMOVED_BY_MODERATION],
      },
      data: { privateKey, publishedAt: null },
    });
    if (claimed.count === 0) return 'noop'; // approved again in the meantime: leave the public file alone

    try {
      await this.storage.delete(row.publicKey);
    } catch (err) {
      // Put the marker back so the next reconcile retries; the item is hidden by the database gate meanwhile.
      this.logger.warn(`Public object ${row.publicKey} of media ${id} not removed (${msg(err)}); will retry.`);
      await this.prisma.postMedia.updateMany({ where: { id, publishedAt: null }, data: { publishedAt: this.clock.now() } });
      return 'failed';
    }
    return 'withdrawn';
  }

  // ---- RECONCILE ----------------------------------------------------------------------------------

  /**
   * The safety net, run by the media sweep. Restores the invariant "a public object exists iff the item is
   * approved and not held" after any failed or interrupted move:
   *   1. published but should not be -> withdraw
   *   2. approved, not held, not published, still has a private file -> publish
   *   3. approved, not held, published, private original still there -> delete the private original
   * It never deletes the private object of a rejected, pending or held item (those follow the lifecycle
   * deletion paths, B-283).
   */
  async reconcile(): Promise<{ withdrawn: number; published: number; cleaned: number; removedFinalised: number }> {
    let withdrawn = 0;
    let published = 0;
    let cleaned = 0;

    const toWithdraw = await this.prisma.postMedia.findMany({
      where: {
        publishedAt: { not: null },
        OR: [{ status: { not: 'approved' } }, { hiddenPendingReview: true }, POST_REMOVED_BY_MODERATION],
      },
      select: { id: true },
      take: 100,
      orderBy: { sequence: 'asc' },
    });
    for (const { id } of toWithdraw) {
      if ((await this.withdraw(id)) === 'withdrawn') withdrawn += 1;
    }

    const toPublish = await this.prisma.postMedia.findMany({
      where: {
        status: 'approved',
        hiddenPendingReview: false,
        publishedAt: null,
        privateKey: { not: null },
        uploadState: 'ready',
        deletedByModerationAt: null,
        removedByUserAt: null,
        ...POST_NOT_REMOVED_BY_MODERATION,
      },
      select: OBJECT_SELECT,
      take: 100,
      orderBy: { sequence: 'asc' },
    });
    for (const row of toPublish) {
      if (await this.publishRow(row)) published += 1;
    }

    const toClean = await this.prisma.postMedia.findMany({
      where: { status: 'approved', hiddenPendingReview: false, publishedAt: { not: null }, privateKey: { not: null } },
      select: { id: true },
      take: 100,
      orderBy: { sequence: 'asc' },
    });
    for (const { id } of toClean) {
      await this.finishPublish(id);
      cleaned += 1;
    }
    // sprint-6/remove-keeps-hash (#916): the safety net for a decision whose immediate finalisation failed.
    const finalised = await this.finalizeRemovedBatch();
    return { withdrawn, published, cleaned, ...finalised };
  }

  // ---- UPLOADER-REMOVED FILES (sprint-6/remove-keeps-hash, Decision Log #916) ---------------------------------

  /**
   * A file its uploader pressed Remove on (removedByUserAt set) has now been DECIDED (by the automatic check or a
   * moderator). Called right after every decision and by reconcile():
   *   - approved: deleted as an unattached removed upload (objects and row), as Remove does for an approved file;
   *   - rejected: its stored objects are deleted and the row stays as the hash record (HASH_RECORD_CLEARED);
   *   - still pending (or not removed, or not ready): nothing.
   * Objects go through keysToDeleteNow, so the hold / open-report / suspected-illegal set-aside protection is the
   * same one every other delete path uses: a protected object is NOT deleted, a deferral record is written in the
   * same transaction, and the daily sweep finishes it later. Never throws: a failure is retried by reconcile().
   */
  async finalizeRemoved(id: string): Promise<'deleted' | 'kept_record' | 'noop' | 'failed'> {
    try {
      let outcome: 'deleted' | 'kept_record' | 'noop' = 'noop';
      let keys: string[] = [];
      await this.prisma.$transaction(async (tx) => {
        const row = await tx.postMedia.findFirst({
          where: { id, uploadState: 'ready', removedByUserAt: { not: null } },
          select: CLEANUP_SELECT,
        });
        if (!row || row.status === 'pending') return;
        keys = await keysToDeleteNow(tx, [row], this.clock.now());
        if (row.status === 'rejected') {
          await tx.postMedia.update({ where: { id }, data: HASH_RECORD_CLEARED });
          outcome = 'kept_record';
        } else {
          await tx.postMedia.delete({ where: { id } });
          outcome = 'deleted';
        }
      });
      await deleteStoredObjects(this.storage, this.logger, keys, `Finalise of removed upload ${id}`);
      return outcome;
    } catch (err) {
      this.logger.warn(`Removed upload ${id} not finalised yet (${msg(err)}); reconcile will retry.`);
      return 'failed';
    }
  }

  /** Decided, uploader-removed files that still hold objects or a row that should be gone: finalise them. */
  private async finalizeRemovedBatch(): Promise<{ removedFinalised: number }> {
    const rows = await this.prisma.postMedia.findMany({
      where: {
        uploadState: 'ready',
        removedByUserAt: { not: null },
        OR: [
          { status: 'approved' },
          {
            status: 'rejected',
            OR: [{ privateKey: { not: null } }, { quarantineKey: { not: null } }, { publicKey: { not: null } }, { publishedAt: { not: null } }],
          },
        ],
      },
      select: { id: true },
      take: 100,
      orderBy: { sequence: 'asc' },
    });
    let removedFinalised = 0;
    for (const { id } of rows) {
      const r = await this.finalizeRemoved(id);
      if (r === 'deleted' || r === 'kept_record') removedFinalised += 1;
    }
    return { removedFinalised };
  }

  // ---- MODERATION REMOVAL (B-290) -----------------------------------------------------------------------

  /**
   * Remove Content was just recorded for this post (called after the commit): withdraws the public copy of every
   * file attached to it. Best effort and never throws; the database read gate already hides the post, and
   * reconcile() repairs anything that fails here. Returns how many files it moved.
   */
  async withdrawForPost(postId: string): Promise<{ withdrawn: number; failed: number }> {
    let withdrawn = 0;
    let failed = 0;
    try {
      const rows = await this.prisma.postMedia.findMany({
        where: { postId, publishedAt: { not: null } },
        select: { id: true },
        orderBy: { sequence: 'asc' },
      });
      for (const { id } of rows) {
        const outcome = await this.withdraw(id);
        if (outcome === 'withdrawn') withdrawn += 1;
        else if (outcome === 'failed') failed += 1;
      }
    } catch (err) {
      failed += 1;
      this.logger.warn(`Withdraw of the media of removed post ${postId} failed (${msg(err)}); reconcile will retry.`);
    }
    return { withdrawn, failed };
  }

  /**
   * An appeal on a content_removed report was overturned and the post is back (called after the commit):
   * republishes the files that are approved and not held, from the private copy withdraw kept. Best effort, never
   * throws; reconcile() does the same on its next pass. A file whose private object was already deleted at
   * closure (deletedByModerationAt) cannot come back; closure and an overturn cannot both happen.
   */
  async republishForPost(postId: string): Promise<{ published: number; failed: number }> {
    let published = 0;
    let failed = 0;
    try {
      const rows = await this.prisma.postMedia.findMany({
        where: {
          postId,
          status: 'approved',
          hiddenPendingReview: false,
          publishedAt: null,
          privateKey: { not: null },
          uploadState: 'ready',
          deletedByModerationAt: null,
          removedByUserAt: null,
        },
        select: OBJECT_SELECT,
        orderBy: { sequence: 'asc' },
      });
      for (const row of rows) {
        if (await this.publishRow(row)) published += 1;
        else failed += 1;
      }
    } catch (err) {
      failed += 1;
      this.logger.warn(`Republish of the media of restored post ${postId} failed (${msg(err)}); reconcile will retry.`);
    }
    return { published, failed };
  }

  /** Copy + verify + guarded 'published' write + drop the private original. False (and logged) if anything fails. */
  private async publishRow(row: ObjectRow): Promise<boolean> {
    try {
      await this.copyToPublic(row);
      const r = await this.prisma.postMedia.updateMany({
        where: {
          id: row.id,
          status: 'approved',
          hiddenPendingReview: false,
          publishedAt: null,
          ...POST_NOT_REMOVED_BY_MODERATION,
        },
        data: { publishedAt: this.clock.now() },
      });
      if (r.count !== 1) {
        // Lost a race (the post was removed again, or the file was held): the copy is not live.
        if (row.publicKey) await this.discardUnrecordedCopy(row.id, row.publicKey);
        return false;
      }
      await this.finishPublish(row.id);
      return true;
    } catch (err) {
      this.logger.warn(`Publish of media ${row.id} failed (${msg(err)}); will retry.`);
      return false;
    }
  }

  private async deleteQuietly(key: string, context: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (err) {
      this.logger.warn(`${context}: ${key} not deleted (${msg(err)}).`);
    }
  }
}

function msg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
