import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { INVITATION_TOKEN_MIN_BYTES } from './user-invitations.constants';

/** A fresh random invitation token (32 bytes, base64url) and its SHA-256 hash. Only the hash is stored. */
export function newInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(INVITATION_TOKEN_MIN_BYTES).toString('base64url');
  return { token, tokenHash: hashInvitationToken(token) };
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

// The opt-out link must keep working after a resend replaced the invitation's token, and after the invitation row was deleted by
// retention, so it is not a stored token: it is the (normalised) address plus an HMAC of it under a server secret.
export function signOptOutToken(email: string, secret: string): string {
  const body = Buffer.from(email, 'utf8').toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(`optout:${email}`).digest('base64url')}`;
}

/** The address inside a valid opt-out token, or null. Constant-time comparison. */
export function verifyOptOutToken(token: unknown, secret: string): string | null {
  if (typeof token !== 'string' || token.length > 600) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  let email: string;
  try {
    email = Buffer.from(token.slice(0, dot), 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const expected = Buffer.from(createHmac('sha256', secret).update(`optout:${email}`).digest('base64url'));
  const given = Buffer.from(token.slice(dot + 1));
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return email;
}
