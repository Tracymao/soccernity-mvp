import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PRIVATE_TOURNAMENT_AGE_PROOF_PREFIX } from '../../storage/storage-prefixes';
import { recordDeferrals, suspectedMediaUnderProtection } from '../post-media/rejected-media-evidence.util';
import { AGE_PROOF_MAX_BYTES, AgeProofContentType } from './tournament-player.constants';

// TRN-3A. The age-proof document: what a file must look like to be accepted, and where it is kept.
//
// The type is decided by the file's OWN first bytes (its signature). The file name and the Content-Type the client
// declared are never trusted, never used for the decision, never stored and never logged. The key is built from the
// registration id and a random id, so it carries nothing the person typed.

const EXTENSION: Record<AgeProofContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const startsWith = (b: Buffer, bytes: number[]) => b.length >= bytes.length && bytes.every((v, i) => b[i] === v);

/** The type the bytes really are (JPEG, PNG, WebP or PDF), or null. */
export function sniffAgeProofType(file: Buffer): AgeProofContentType | null {
  if (startsWith(file, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(file, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (file.length > 12 && file.subarray(0, 4).toString('latin1') === 'RIFF' && file.subarray(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp';
  }
  if (startsWith(file, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'; // "%PDF-"
  return null;
}

/** Accepts a non-empty file of at most AGE_PROOF_MAX_BYTES whose signature is an allowed type. */
export function checkAgeProofFile(file: { buffer?: Buffer; size?: number } | undefined): AgeProofContentType | null {
  if (!file?.buffer || file.buffer.length === 0 || file.buffer.length > AGE_PROOF_MAX_BYTES) return null;
  return sniffAgeProofType(file.buffer);
}

/** A new private key for one document of one registration. Never a public address. */
export function ageProofKey(playerId: string, type: AgeProofContentType): string {
  return `${PRIVATE_TOURNAMENT_AGE_PROOF_PREFIX}/${playerId}/${randomUUID()}.${EXTENSION[type]}`;
}

const SERVED_TYPE: Record<string, AgeProofContentType> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

/** The Content-Type to send for a stored key (from the extension WE wrote, never from a client value). */
export function servedTypeOf(key: string): AgeProofContentType | null {
  return SERVED_TYPE[key.slice(key.lastIndexOf('.') + 1)] ?? null;
}

/** The registration id a stored age-proof key belongs to ("tournament-age-proof/<player id>/<file>"), or null. */
export function ageProofPlayerIdOf(key: string): string | null {
  const parts = key.split('/');
  if (parts.length !== 3 || parts[0] !== PRIVATE_TOURNAMENT_AGE_PROOF_PREFIX || !parts[1] || !parts[2]) return null;
  return parts[1];
}

// TRN-3D1 (B-206 extended to age proofs). A file a vetted admin SET ASIDE as suspected illegal imagery has a
// SuspectedIllegalMedia record whose mediaId is the registration id. That record is the ONE protection rule
// (rejected-media-evidence.util.ts, suspectedMediaUnderProtection), read here, not copied: while the record is
// 'set_aside' or now < preserveUntil the file is NOT deleted and a deferral is recorded, so the daily deferred-deletion
// job (RejectedMediaSweepService.processDeferred) finishes it once the record allows. Every delete path for this
// prefix goes through deleteAgeProofObjects, so none can skip the rule.
export interface AgeProofEvidenceCheck {
  db: Pick<Prisma.TransactionClient, 'suspectedIllegalMedia' | 'postMediaDeferredDeletion'>;
  now: Date;
}

/**
 * Of the given age-proof keys, the ones that may be deleted NOW. A key a set-aside record protects is left out and a
 * deferral is recorded for it. Throws if the lookup fails; deleteAgeProofObjects then deletes nothing (fails closed).
 */
export async function ageProofKeysToDeleteNow(evidence: AgeProofEvidenceCheck, keys: readonly string[]): Promise<string[]> {
  const items = keys.flatMap((key) => {
    const playerId = ageProofPlayerIdOf(key);
    return playerId ? [{ key, playerId }] : [];
  });
  if (items.length === 0) return [...keys];
  const held = await suspectedMediaUnderProtection(evidence.db, items.map((i) => i.playerId), evidence.now);
  if (held.size === 0) return [...keys];
  const heldItems = items.filter((i) => held.has(i.playerId));
  const records = await evidence.db.suspectedIllegalMedia.findMany({
    where: { mediaId: { in: [...held] } },
    select: { mediaId: true, uploaderId: true },
  });
  const uploaderOf = new Map(records.map((r) => [r.mediaId, r.uploaderId]));
  await recordDeferrals(
    evidence.db,
    heldItems.map((i) => ({ mediaId: i.playerId, uploaderId: uploaderOf.get(i.playerId) ?? '', postId: null, key: i.key })),
  );
  const heldKeys = new Set(heldItems.map((i) => i.key));
  return keys.filter((k) => !heldKeys.has(k));
}

/**
 * Removes stored age-proof objects, best effort, AFTER the row that pointed at them has changed. A storage outage must
 * not undo a decision, a removal or a withdrawal, so a failure is logged (never the key, the name or the bytes) and
 * the request still succeeds. The row no longer points at the object, so nothing can serve it.
 *
 * `evidence` is required on purpose: a file set aside as suspected illegal imagery is kept, not deleted (see above).
 */
export async function deleteAgeProofObjects(
  storage: { delete(key: string): Promise<void> } | undefined,
  logger: { warn(message: string): void },
  keys: ReadonlyArray<string | null | undefined>,
  evidence: AgeProofEvidenceCheck,
): Promise<void> {
  const present = keys.filter((k): k is string => Boolean(k));
  if (present.length === 0 || !storage) return;
  let deletable: string[];
  try {
    deletable = await ageProofKeysToDeleteNow(evidence, present);
  } catch {
    logger.warn('A tournament age-proof file was kept because the evidence check could not be read.');
    return;
  }
  for (const key of deletable) {
    try {
      await storage.delete(key);
    } catch {
      logger.warn('A tournament age-proof file could not be removed from storage.');
    }
  }
}
