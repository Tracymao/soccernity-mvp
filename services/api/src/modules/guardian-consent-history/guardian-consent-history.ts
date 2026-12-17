import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  CONSENT_WORDING_VERSION,
  ConsentEventName,
  ConsentKind,
  NO_ASK_AGAIN_DAYS,
} from './guardian-consent-history.constants';

// The guardian consent history (README.md). APPEND ONLY: this file has an insert and reads, and nothing anywhere
// updates or deletes a row (guardian-consent-history.append-only.spec.ts keeps it that way).

type Writer = Pick<Prisma.TransactionClient, 'guardianConsentEvent'>;

/** sha256 of the whole link token. The token itself is never stored. null when no link was used. */
export function hashLinkToken(token: string | null | undefined): string | null {
  const text = String(token ?? '');
  return text ? createHash('sha256').update(`consent-event|${text}`).digest('hex') : null;
}

/** The roster's subject id: the pair, because the membership row is deleted on a cancel and a new one gets a new id. */
export function rosterSubjectId(teamId: string, userId: string): string {
  return `${teamId}:${userId}`;
}

export interface ConsentEventInput {
  kind: ConsentKind;
  subjectId: string;
  event: ConsentEventName;
  /** The link token the guardian used, or null where none was used (an organiser's own action). */
  token?: string | null;
  at?: Date;
}

/**
 * Writes one event. Call it with the TRANSACTION client of the write it describes, so the change and its record
 * commit together or not at all.
 */
export async function recordConsentEvent(tx: Writer, input: ConsentEventInput): Promise<void> {
  await tx.guardianConsentEvent.create({
    data: {
      kind: input.kind,
      subjectId: input.subjectId,
      event: input.event,
      wordingVersion: CONSENT_WORDING_VERSION[input.kind],
      tokenHash: hashLinkToken(input.token),
      ...(input.at ? { createdAt: input.at } : {}),
    },
  });
}

/** True when a guardian declined or withdrew for this subject within the last NO_ASK_AGAIN_DAYS. */
export async function guardianSaidNoRecently(
  db: Pick<Prisma.TransactionClient, 'guardianConsentEvent'>,
  kind: ConsentKind,
  subjectId: string,
  now: Date,
): Promise<boolean> {
  const since = new Date(now.getTime() - NO_ASK_AGAIN_DAYS * 24 * 60 * 60 * 1000);
  const found = await db.guardianConsentEvent.findFirst({
    where: { kind, subjectId, event: { in: ['declined', 'withdrawn'] }, createdAt: { gt: since } },
    select: { id: true },
  });
  return found !== null;
}
