import { Inject, Injectable, Logger, Optional, ServiceUnavailableException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService, StorageListNotPermittedError } from '../../storage/direct-upload-storage.service';
import { PRIVATE_TOURNAMENT_AGE_PROOF_PREFIX } from '../../storage/storage-prefixes';
import { ageProofPlayerIdOf, removeAgeProofFiles } from './tournament-age-proof-file.util';

// The daily clean-up for the private age-proof documents (the prefix `tournament-age-proof/`). A document is an identity
// document of a person who may be a child, so a copy that outlives the registration it belonged to is a fault, not a
// leftover. Two jobs, both going through the one delete path (removeAgeProofFiles: the set-aside evidence rule first, the
// file before the pointer):
//
//   1. pointers that were left behind. A registration whose proof was decided, or that was released or removed, keeps its
//      file key until the file is really deleted. A row that still has a key and no longer waits for a decision is a delete
//      that failed once; it is retried here.
//   2. objects nothing points at. The prefix is listed and an object that is older than ORPHAN_MIN_AGE_HOURS and has no
//      live registration pointing at it, no suspected-illegal record naming it and no deferred-deletion record is deleted.
//      That catches a delete that failed when the row itself was deleted (an account or a team), an upload whose database
//      write never happened and an object replaced by a newer upload. The age keeps it away from an upload that is still
//      being written (the file is stored first and the row is pointed at it a moment later).
//
// NEEDS A LIST PERMISSION on the storage key (the same step the media sweep needs). Without it, job 2 logs one clear line
// and does nothing; job 1 still runs. At most SWEEP_MAX_DELETES objects are deleted per run. Logs carry counts only, never a
// key, a registration id or a person.

export const ORPHAN_MIN_AGE_HOURS = 24;
export const SWEEP_MAX_DELETES = 500;
const LIST_PAGE_SIZE = 500;
const HOUR_MS = 60 * 60 * 1000;

export type AgeProofListOutcome = 'ok' | 'list_not_permitted' | 'storage_unavailable' | 'failed' | 'no_storage';

export interface AgeProofSweepResult {
  /** Rows that still held a key although their proof no longer waits: how many files were deleted for them. */
  pointersRemoved: number;
  /** ...how many are kept because a suspected-illegal record protects them (a deferral owns them now). */
  pointersDeferred: number;
  /** ...how many could not be deleted and stay for the next run. */
  pointersFailed: number;
  listOutcome: AgeProofListOutcome;
  scanned: number;
  orphansRemoved: number;
  orphansDeferred: number;
  orphansFailed: number;
  skippedTooYoung: number;
  skippedReferenced: number;
  /** A key that does not have the shape this code writes: never deleted. */
  unrecognised: number;
  capped: boolean;
}

const message = (err: unknown) => (err instanceof Error ? err.name : 'error');

@Injectable()
export class TournamentAgeProofSweepService {
  private readonly logger = new Logger(TournamentAgeProofSweepService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Optional so the schedule still loads where no object store is wired; it then reports 'no_storage'.
    @Optional() private readonly storage?: DirectUploadStorageService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  // 04:45 daily, after the media sweep (04:00) and the data export sweep (04:15). Six fields, seconds first.
  @Cron('0 45 4 * * *')
  async scheduledSweep(): Promise<void> {
    try {
      const r = await this.sweep();
      this.logger.log(
        `Age-proof sweep: pointers removed=${r.pointersRemoved} deferred=${r.pointersDeferred} failed=${r.pointersFailed}; ` +
          `list=${r.listOutcome} scanned=${r.scanned} orphans removed=${r.orphansRemoved} deferred=${r.orphansDeferred} failed=${r.orphansFailed} ` +
          `tooYoung=${r.skippedTooYoung} referenced=${r.skippedReferenced} unrecognised=${r.unrecognised} capped=${r.capped}`,
      );
    } catch (err) {
      this.logger.error(`Age-proof sweep failed: ${message(err)}`);
    }
  }

  async sweep(now: Date = this.clock.now()): Promise<AgeProofSweepResult> {
    const result: AgeProofSweepResult = {
      pointersRemoved: 0,
      pointersDeferred: 0,
      pointersFailed: 0,
      listOutcome: 'ok',
      scanned: 0,
      orphansRemoved: 0,
      orphansDeferred: 0,
      orphansFailed: 0,
      skippedTooYoung: 0,
      skippedReferenced: 0,
      unrecognised: 0,
      capped: false,
    };
    if (!this.storage) {
      result.listOutcome = 'no_storage';
      return result;
    }
    await this.retryPointers(this.storage, now, result);
    await this.removeOrphans(this.storage, now, result);
    return result;
  }

  // ---- 1. a key that is still on a row that no longer waits for a decision --------------------------------

  private async retryPointers(storage: DirectUploadStorageService, now: Date, result: AgeProofSweepResult): Promise<void> {
    const rows = await this.prisma.tournamentPlayer.findMany({
      where: { ageProofKey: { not: null }, OR: [{ ageProofStatus: { not: 'submitted' } }, { removedAt: { not: null } }] },
      orderBy: { id: 'asc' },
      take: SWEEP_MAX_DELETES,
      select: { ageProofKey: true },
    });
    const keys = rows.map((r) => r.ageProofKey).filter((k): k is string => Boolean(k));
    if (keys.length === 0) return;
    const done = await removeAgeProofFiles(storage, this.logger, keys, { db: this.prisma, now });
    result.pointersRemoved += done.removed.length;
    result.pointersDeferred += done.deferred.length;
    result.pointersFailed += done.failed.length;
    if (rows.length === SWEEP_MAX_DELETES) result.capped = true;
  }

  // ---- 2. an object nothing points at ---------------------------------------------------------------------

  private async removeOrphans(storage: DirectUploadStorageService, now: Date, result: AgeProofSweepResult): Promise<void> {
    const youngerThan = now.getTime() - ORPHAN_MIN_AGE_HOURS * HOUR_MS;
    let token: string | null = null;
    let budget = SWEEP_MAX_DELETES;
    try {
      do {
        const page: Awaited<ReturnType<DirectUploadStorageService['listObjects']>> = await storage.listObjects(
          `${PRIVATE_TOURNAMENT_AGE_PROOF_PREFIX}/`,
          { maxKeys: LIST_PAGE_SIZE, continuationToken: token },
        );
        token = page.nextToken;
        result.scanned += page.objects.length;

        const old: string[] = [];
        for (const object of page.objects) {
          // The store did not say how old it is: it is left alone (it is looked at again on the next run).
          if (!object.lastModified || object.lastModified.getTime() > youngerThan) result.skippedTooYoung += 1;
          else if (ageProofPlayerIdOf(object.key) === null) result.unrecognised += 1;
          else old.push(object.key);
        }
        if (old.length === 0) continue;

        const referenced = await this.referenced(old);
        result.skippedReferenced += referenced.size;
        const orphans = old.filter((k) => !referenced.has(k));
        if (orphans.length === 0) continue;
        const batch = orphans.slice(0, budget);
        if (batch.length < orphans.length) result.capped = true;
        const done = await removeAgeProofFiles(storage, this.logger, batch, { db: this.prisma, now });
        result.orphansRemoved += done.removed.length;
        result.orphansDeferred += done.deferred.length;
        result.orphansFailed += done.failed.length;
        budget -= batch.length;
        if (budget <= 0) {
          result.capped = true;
          return;
        }
      } while (token);
    } catch (err) {
      if (err instanceof StorageListNotPermittedError) {
        result.listOutcome = 'list_not_permitted';
        this.logger.error('Age-proof sweep: the storage key may not list objects, so unreferenced files cannot be found. Grant the list permission.');
      } else if (err instanceof ServiceUnavailableException) {
        result.listOutcome = 'storage_unavailable';
      } else {
        result.listOutcome = 'failed';
        this.logger.error(`Age-proof sweep: listing failed: ${message(err)}`);
      }
    }
  }

  /** Which of these keys something still refers to: a registration, a suspected-illegal record or a deferred deletion. */
  private async referenced(keys: string[]): Promise<Set<string>> {
    const [players, records, deferred] = await Promise.all([
      this.prisma.tournamentPlayer.findMany({ where: { ageProofKey: { in: keys } }, select: { ageProofKey: true } }),
      this.prisma.suspectedIllegalMedia.findMany({ where: { objectKey: { in: keys } }, select: { objectKey: true } }),
      this.prisma.postMediaDeferredDeletion.findMany({ where: { objectKey: { in: keys } }, select: { objectKey: true } }),
    ]);
    const set = new Set<string>();
    for (const p of players) if (p.ageProofKey) set.add(p.ageProofKey);
    for (const r of records) if (r.objectKey) set.add(r.objectKey);
    for (const d of deferred) set.add(d.objectKey);
    return set;
  }
}
