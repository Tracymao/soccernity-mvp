// Admin invitations client: services/api `/admin/user-invitations*` (sprint-6/user-invitations, Decision Log #865). Same roles as the
// Users page (moderator, superadmin). Every call goes through adminFetch.
import { adminFetch } from "./adminClient";

/** Postmark's batch limit, used as our quota for one submission. The API enforces it too and never accepts more. */
export const INVITATION_BATCH_MAX = 500;

export const INVITE_RESULTS = ["sent", "skipped_existing_user", "skipped_already_invited", "skipped_opted_out", "invalid", "failed"] as const;
export type InviteResult = (typeof INVITE_RESULTS)[number];

export interface InviteRowResult {
  email: string;
  result: InviteResult;
  invitationId?: string;
  error?: string;
}

export interface InviteBatchResponse {
  batchId: string;
  results: InviteRowResult[];
  counts: Record<InviteResult, number>;
  duplicatesRemoved: number;
}

export type InvitationStatus = "pending" | "accepted" | "expired" | "cancelled" | "failed";

export interface InvitationListItem {
  id: string;
  email: string;
  status: InvitationStatus;
  createdAt: string;
  lastSentAt: string | null;
  expiresAt: string;
  sendError: string | null;
  canResend: boolean;
  canCancel: boolean;
}

export interface InvitationListPage {
  items: InvitationListItem[];
  nextCursor: string | null;
}

export function sendInvitations(emails: string[], attested: boolean): Promise<InviteBatchResponse> {
  return adminFetch<InviteBatchResponse>("/admin/user-invitations", { method: "POST", body: { emails, attested } });
}

export function listInvitations(params: { cursor?: string; limit?: number; status?: InvitationStatus } = {}): Promise<InvitationListPage> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.cursor) qs.set("cursor", params.cursor);
  if (params.limit) qs.set("limit", String(params.limit));
  const q = qs.toString();
  return adminFetch<InvitationListPage>(`/admin/user-invitations${q ? `?${q}` : ""}`);
}

export function resendInvitation(id: string): Promise<InvitationListItem> {
  return adminFetch<InvitationListItem>(`/admin/user-invitations/${id}/resend`, { method: "POST" });
}

export function cancelInvitation(id: string): Promise<InvitationListItem> {
  return adminFetch<InvitationListItem>(`/admin/user-invitations/${id}/cancel`, { method: "POST" });
}

/** Plain wording for a failed or skipped row. */
export const INVITE_RESULT_LABEL: Record<InviteResult, string> = {
  sent: "Sent",
  skipped_existing_user: "Already has an account",
  skipped_already_invited: "Already invited (resend it from the list)",
  skipped_opted_out: "Asked not to be invited",
  invalid: "Not a valid email address",
  failed: "Could not be sent",
};
