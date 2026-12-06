import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { DEAD_CONSENT_LINK_MESSAGE } from './tournament-player.constants';

// TRN-3A. The single-use guardian link and the separate withdraw link, built the way the roster link and the Talents
// link are: the token is "{playerId}.{secret}", only a hash of the secret and the guardian's CURRENT address is stored,
// so a link sent to a guardian who has since been replaced stops working.

// The guardian on record, only if their consent is confirmed, they have an address, and guardian notices are not
// withheld for this account (B-280). The same rule as the roster's own check (roster.service.ts, which is not edited
// here), written out again so the two stay independent.
export function guardianWeMayAsk(account: {
  guardian: { email: string; consentStatus: string } | null;
  guardianNoticeWithhold: { id: string } | null;
}): { email: string } | null {
  const guardian = account.guardian;
  if (!guardian?.email?.trim() || guardian.consentStatus !== 'confirmed' || account.guardianNoticeWithhold) return null;
  return { email: guardian.email.trim() };
}

const normal = (email: string) => email.trim().toLowerCase();

/** Hash of the consent link's secret and the guardian's current address. */
export function consentLinkHash(secret: string, guardianEmail: string): string {
  return createHash('sha256').update(`consent|${secret}|${normal(guardianEmail)}`).digest('hex');
}

/** Hash of the withdraw link's secret and the guardian's current address (a different input from the consent link). */
export function withdrawLinkHash(secret: string, guardianEmail: string): string {
  return createHash('sha256').update(`withdraw|${secret}|${normal(guardianEmail)}`).digest('hex');
}

export function newLinkSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** Constant-time comparison of two hex digests. */
export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Every link failure is this one 404: unknown, expired, used, replaced, guardian changed, registration ended. */
export function deadLink(): NotFoundException {
  return new NotFoundException(DEAD_CONSENT_LINK_MESSAGE);
}

/** Splits "{playerId}.{secret}"; anything else is a dead link. */
export function splitToken(token: string): { id: string; secret: string } {
  const [id, secret, extra] = String(token ?? '').split('.');
  if (!id || !secret || extra !== undefined) throw deadLink();
  return { id, secret };
}

// Username only, never the real or display name.
export function handle(username: string | null | undefined, fallback: string): string {
  return username ? `@${username}` : fallback;
}
