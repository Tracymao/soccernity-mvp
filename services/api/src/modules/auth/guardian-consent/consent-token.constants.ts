import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';

// W1-C: how the three guardian link tokens (consent, withdrawal, reinstatement) are made and stored.
//
// A token is 32 bytes from the operating system's secure generator (crypto.randomBytes), written as base64url (43
// characters, URL- and fragment-safe, no padding). That is 256 bits; the v4 UUIDs used before had 122. Links already
// emailed are UUIDs and still work: the migration hashed each stored value, and a lookup hashes whatever it is given.
//
// Only the hash is stored (Guardian.consentTokenHash, withdrawalTokenHash, reinstatementTokenHash). The raw token
// exists in the email being sent and nowhere else, so these functions are the only place a token and its hash meet.
// No salt or key: a 32-byte random input cannot be guessed from its hash, and a salt would stop the hash being a
// unique, indexed lookup key.
export const GUARDIAN_TOKEN_BYTES = 32;

export function generateGuardianToken(): string {
  return randomBytes(GUARDIAN_TOKEN_BYTES).toString('base64url');
}

// Lowercase SHA-256 hex of the UTF-8 token. Must match the SQL in migration 20261216100000_guardian_token_hashes:
// encode(sha256(convert_to(token, 'UTF8')), 'hex').
export function hashGuardianToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

// A fresh token and the hash to store for it, together, so no caller can store one and send the other.
export function newGuardianToken(): { token: string; tokenHash: string } {
  const token = generateGuardianToken();
  return { token, tokenHash: hashGuardianToken(token) };
}

// DPIA finding R5 (docs/sprint-1-dpia-outline-draft.md): Guardian.consentToken
// had no expiry at all -- a permanent credential granting the power to
// activate a child's account, sitting in an email inbox indefinitely. R5's
// own proposal is explicit that it's "not a decision" and has "no security
// analysis behind it" -- 72 hours is offered purely as a starting number
// for counsel and engineering to accept or replace. Implemented as
// proposed rather than re-litigated here.
//
// Overridable via env without a code change, same pattern as
// password-reset/reset-token.constants.ts's RESET_TOKEN_TTL_MINUTES --
// both RegistrationService (issues the initial token) and
// GuardianConsentService (issues a fresh one on resend, and checks
// expiry on confirm) read this via the same helper so the two can never
// drift out of sync with each other.
export const DEFAULT_CONSENT_TOKEN_TTL_HOURS = 72;

export function getConsentTokenTtlHours(config: ConfigService): number {
  const configured = Number(config.get('GUARDIAN_CONSENT_TOKEN_TTL_HOURS'));
  return configured > 0 ? configured : DEFAULT_CONSENT_TOKEN_TTL_HOURS;
}

export function computeConsentTokenExpiresAt(config: ConfigService): Date {
  return new Date(Date.now() + getConsentTokenTtlHours(config) * 60 * 60 * 1000);
}

// sprint-1/guardian-consent-decline-withdraw-expiry — the withdrawal
// token (Guardian.withdrawalToken) gets its OWN TTL, deliberately not
// reusing getConsentTokenTtlHours above even though both default to the
// same 72 hours today. They are different credentials authorising
// opposite actions, and a future decision to (say) shorten the
// withdrawal window for safeguarding reasons, or lengthen the consent
// window on counsel's advice, should not silently move the other one
// too. Same env-overridable shape as its sibling so neither can drift
// from its own configured value.
//
// 72 hours carries exactly the same caveat DPIA finding R5 attaches to
// the consent TTL above: a starting number, not a counsel-reviewed
// decision.
export const DEFAULT_WITHDRAWAL_TOKEN_TTL_HOURS = 72;

export function getWithdrawalTokenTtlHours(config: ConfigService): number {
  const configured = Number(config.get('GUARDIAN_CONSENT_WITHDRAWAL_TOKEN_TTL_HOURS'));
  return configured > 0 ? configured : DEFAULT_WITHDRAWAL_TOKEN_TTL_HOURS;
}

export function computeWithdrawalTokenExpiresAt(config: ConfigService): Date {
  return new Date(Date.now() + getWithdrawalTokenTtlHours(config) * 60 * 60 * 1000);
}
