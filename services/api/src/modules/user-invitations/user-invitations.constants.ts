// sprint-6/user-invitations (Decision Log #865).

/** Postmark's POST /email/batch takes at most 500 messages per call; the founder's rule is to use 500 as our batch quota. */
export const INVITATION_BATCH_MAX_CEILING = 500;
export const INVITATION_BATCH_MAX_DEFAULT = 500;
/** Invitations one admin may create in a rolling 24 hours. Confirmed by the founder, 2026-12-10; changeable with INVITATIONS_PER_ADMIN_PER_DAY. */
export const INVITATIONS_PER_ADMIN_PER_DAY_DEFAULT = 1000;

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const INVITATION_RESEND_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** Pending, expired, cancelled and failed invitations are deleted this long after they expired. */
export const INVITATION_RETENTION_DAYS_AFTER_EXPIRY = 90;
export const INVITATION_RETENTION_MAX_PER_RUN = 5000;

export const INVITATION_STATUSES = ['pending', 'accepted', 'expired', 'cancelled', 'failed'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const INVITE_RESULTS = [
  'sent',
  'skipped_existing_user',
  'skipped_already_invited',
  'skipped_opted_out',
  'invalid',
  'failed',
] as const;
export type InviteResult = (typeof INVITE_RESULTS)[number];

export const INVITATION_EMAIL_MAX = 254;
export const INVITATION_TOKEN_MIN_BYTES = 32;

export const INVITATION_NOT_VALID_MESSAGE = 'This invitation link is not valid.';
export const INVITATION_TOO_MANY_MESSAGE = (max: number) =>
  `That's more than ${max} addresses. Split it into files of up to ${max}.`;
