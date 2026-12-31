// The confirmation shown before an appeal is decided (founder decision 2026-12-30). It is the shared
// ConfirmStepDialog: Cancel and Escape send nothing and focus goes back to the button that opened it.
//
// Every sentence says what the server does (moderation.service.ts decideAppeal): the reported person gets a notice in
// the app and an email, their guardian is emailed if they are under 18, the guardian has approved the account and
// guardian notices are on, and the person who reported is not told. Overturning also lifts the removal or suspension this report made. It does not reactivate a room.
import type { RefObject } from "react";
import ConfirmStepDialog from "../../components/ConfirmStepDialog";
import type { AppealDecision } from "../../api/moderation";

const TITLES: Record<AppealDecision, string> = {
  upheld: "Uphold the original decision?",
  overturned: "Overturn this decision?",
};

export const APPEAL_DECISION_LABELS: Record<AppealDecision, string> = {
  upheld: "Uphold Original Decision",
  overturned: "Overturn Decision",
};

const TOLD =
  "The reported user is told in the app and by email (their guardian is emailed too if they are under 18, the guardian has approved the account and guardian notices are on), and the person who reported is not told.";

function overturnAlso(actionTaken: string | null | undefined): string {
  if (actionTaken === "content_removed") return ", and the removal this report made is lifted";
  if (actionTaken === "user_suspended") return ", and a suspension this report made is lifted";
  if (actionTaken === "room_deactivated") return ", but the room stays deactivated";
  return "";
}

export function appealConfirmText(decision: AppealDecision, actionTaken: string | null | undefined): string {
  if (decision === "upheld") return `The original decision stays and the appeal is closed. ${TOLD}`;
  return `The report goes back to the Moderation Queue with the action cleared${overturnAlso(actionTaken)}. ${TOLD}`;
}

export default function AppealConfirmDialog({
  decision,
  actionTaken,
  onConfirm,
  onCancel,
  returnFocusTo,
}: {
  decision: AppealDecision;
  actionTaken: string | null | undefined;
  onConfirm: () => void;
  onCancel: () => void;
  /** The decision button that opened the dialog. */
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  return (
    <ConfirmStepDialog
      title={TITLES[decision]}
      confirmLabel={APPEAL_DECISION_LABELS[decision]}
      onConfirm={onConfirm}
      onCancel={onCancel}
      returnFocusTo={returnFocusTo}
    >
      {appealConfirmText(decision, actionTaken)}
    </ConfirmStepDialog>
  );
}
