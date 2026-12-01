// The plain sentence for a refused competition write, chosen by the server's `code` and status, never its
// message.
import type { CompetitionApiError, NotEligibleReason } from "../../api/competitions";
import { UNDER_16_MESSAGE, UNDER_16_RESTRICTED_CODE } from "../../lib/under16";
import { COMPETITION_PLAY_COPY as copy, ENTER_ERROR_COPY, NOT_ELIGIBLE_COPY } from "./competitionCopy";

const GUARD_CODES: Record<string, NotEligibleReason> = {
  guardian_consent_pending: "guardian_consent_pending",
  email_verification_required: "email_not_verified",
  profile_incomplete: "profile_incomplete",
};

export function refusalText(error: unknown, fallback: string = copy.actionError): string {
  const { status, code, notEligibleBecause } = (error ?? {}) as Partial<CompetitionApiError>;
  if (status === 429) return copy.rateLimited;
  if (code === "competition_not_eligible") return NOT_ELIGIBLE_COPY[notEligibleBecause ?? "account_restricted"];
  if (code === UNDER_16_RESTRICTED_CODE) return UNDER_16_MESSAGE;
  if (code && GUARD_CODES[code]) return NOT_ELIGIBLE_COPY[GUARD_CODES[code]];
  if (code && ENTER_ERROR_COPY[code]) return ENTER_ERROR_COPY[code];
  if (status === 403) return NOT_ELIGIBLE_COPY.account_restricted;
  return fallback;
}
