import {
  INVITATION_BATCH_MAX_CEILING,
  INVITATION_BATCH_MAX_DEFAULT,
  INVITATIONS_PER_ADMIN_PER_DAY_DEFAULT,
} from './user-invitations.constants';

export interface InvitationConfig {
  batchMax: number;
  perAdminPerDay: number;
}

const positiveInt = (raw: string | undefined): number | null => {
  if (raw === undefined || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * INVITATION_BATCH_MAX (default 500, never above 500: Postmark's per-call limit) and INVITATIONS_PER_ADMIN_PER_DAY (default
 * 1000, confirmed by the founder 2026-12-10). An unusable value falls back to the default rather than failing start-up.
 */
export function readInvitationConfig(get: (key: string) => string | undefined): InvitationConfig {
  const batch = positiveInt(get('INVITATION_BATCH_MAX')) ?? INVITATION_BATCH_MAX_DEFAULT;
  return {
    batchMax: Math.min(batch, INVITATION_BATCH_MAX_CEILING),
    perAdminPerDay: positiveInt(get('INVITATIONS_PER_ADMIN_PER_DAY')) ?? INVITATIONS_PER_ADMIN_PER_DAY_DEFAULT,
  };
}
