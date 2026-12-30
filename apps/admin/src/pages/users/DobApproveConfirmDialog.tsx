// The confirmation shown before a date of birth correction is approved (founder decision 2026-12-30). It is the shared
// ConfirmStepDialog: Cancel and Escape send nothing and focus goes back to the button that opened it.
//
// Every sentence says what the server does (admin-user-dob-correction.service.ts approveRequest and
// decideGuardianPlan):
//  * under 16: direct messages and Banter Rooms are closed and Community Groups are read only;
//  * adult to under 18: a guardian consent request is emailed and the account is restricted until it is approved
//    (not for an account waiting to be deleted). Under 13 the guardian may also have to verify with a card;
//  * under 18 to adult: a consent request still waiting is cancelled;
//  * a guardian who had confirmed consent before the change is emailed that the date of birth was corrected, unless
//    guardian notices are off;
//  * staying under 18: consent not yet given is asked for again, and confirmed consent is asked for again only when a
//    card check is now needed (under 13);
//  * the account holder is sent nothing.
// No date of birth is shown: only the name and age groups the list already shows.
import type { RefObject } from "react";
import ConfirmStepDialog from "../../components/ConfirmStepDialog";
import type { AdminAgeTier } from "../../api/adminUsers";

export const AGE_TIER_LABEL: Record<AdminAgeTier, string> = {
  under_13: "Under 13",
  under_16: "Under 16",
  under_18: "Under 18",
  adult: "Adult",
};

const isUnder16 = (tier: AdminAgeTier) => tier === "under_13" || tier === "under_16";

const CLOSED = "direct messages and Banter Rooms close to them and Community Groups become read only";

export function dobApproveText(name: string, before: AdminAgeTier, after: AdminAgeTier): string {
  let change = `The age group for ${name} changes from ${AGE_TIER_LABEL[before]} to ${AGE_TIER_LABEL[after]}`;
  if (isUnder16(after) && !isUnder16(before)) change += `, so ${CLOSED}`;
  else if (isUnder16(before) && !isUnder16(after)) change += ", so the under 16 limits are lifted";

  if (after === "adult") {
    return `${change}, and any guardian consent request still waiting is cancelled. A guardian who had given consent is emailed that the date of birth was corrected, unless guardian notices are off, and the account holder is not told.`;
  }
  if (before === "adult") {
    const card = after === "under_13" ? " (the guardian may also have to verify with a card)" : "";
    return `${change}. Unless the account is waiting to be deleted, a consent request is emailed to the guardian and the account is restricted until they approve${card}; the account holder is not told.`;
  }
  const card = after === "under_13" ? " (consent already given is also asked for again if a card check is now needed)" : "";
  return `${change}. A guardian who had given consent is emailed about the correction unless guardian notices are off, consent not yet given is asked for again unless the account is waiting to be deleted${card}, and the account holder is not told.`;
}

export default function DobApproveConfirmDialog({
  name,
  before,
  after,
  onConfirm,
  onCancel,
  returnFocusTo,
}: {
  name: string;
  before: AdminAgeTier;
  after: AdminAgeTier;
  onConfirm: () => void;
  onCancel: () => void;
  /** The Approve button that opened the dialog. */
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  return (
    <ConfirmStepDialog
      title="Approve this date of birth correction?"
      confirmLabel="Approve"
      onConfirm={onConfirm}
      onCancel={onCancel}
      returnFocusTo={returnFocusTo}
    >
      {dobApproveText(name, before, after)}
    </ConfirmStepDialog>
  );
}
