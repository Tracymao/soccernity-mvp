// The confirmation shown before Remove Content, Warn User, Dismiss Report or Deactivate Room is recorded (founder
// decision 2026-12-29). Suspend User has its own dialog (SuspendAccountDialog). It is the shared ConfirmStepDialog:
// Cancel and Escape send nothing and focus goes back to the button that opened it.
//
// Every sentence says what the server does (moderation.service.ts actionReport): the person who reported is told the
// outcome, the reported person gets a notice for everything except a dismissal, and the guardian of a reported person
// under 18 is emailed about a removal, a warning or a deactivated room if they have approved the account and guardian
// notices are on. A report made from a Contact Us enquiry has no reporter and no reported account, so nobody is told.
import type { RefObject } from "react";
import ConfirmStepDialog from "../../components/ConfirmStepDialog";
import { REPORT_ACTION_LABELS, type ReportAction } from "../../api/moderation";

// Every action except Suspend User, which asks in its own dialog.
export type ConfirmableAction = Exclude<ReportAction, "user_suspended">;

const TITLES: Record<ConfirmableAction, string> = {
  content_removed: "Remove this content?",
  warning_issued: "Warn this user?",
  dismissed: "Dismiss this report?",
  room_deactivated: "Deactivate this room?",
};

// The person a report is about, by what was reported (report-target.util.ts resolveReportedUserId).
function reportedPerson(targetType: string): string {
  if (targetType === "post") return "the author of the reported post";
  if (targetType === "comment") return "the author of the reported comment";
  if (targetType === "message") return "the sender of the reported message";
  if (targetType === "banter_room") return "the person who created the reported room";
  if (targetType === "grassroots_team") return "the organiser of the reported team";
  if (targetType === "fixture") return "the organiser of the reported fixture";
  return "the reported user";
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function confirmText(action: ConfirmableAction, targetType: string): string {
  const who = reportedPerson(targetType);
  if (action === "content_removed") {
    const what = targetType === "comment" ? "comment" : targetType === "message" ? "message" : "post";
    return `The reported ${what} will be hidden from everyone except moderators, and the person who reported is told the outcome. ${capitalise(who)} is told in the app, and their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on.`;
  }
  if (action === "warning_issued") {
    return `${capitalise(who)} is told in the app that they were warned, and their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on. The person who reported is told the outcome.`;
  }
  if (action === "room_deactivated") {
    return `Nobody will be able to post in the room, join it or change its topics, but it can still be read. ${capitalise(who)} is told in the app (their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on), and the person who reported is told the outcome.`;
  }
  if (targetType === "enquiry") return "The report is closed with no action. Nobody is told.";
  return "The report is closed with no action, and the person who reported is told the outcome. The reported person is not told.";
}

export default function ActionConfirmDialog({
  action,
  targetType,
  onConfirm,
  onCancel,
  returnFocusTo,
}: {
  action: ConfirmableAction;
  targetType: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** The action button that opened the dialog. */
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  return (
    <ConfirmStepDialog
      title={TITLES[action]}
      confirmLabel={REPORT_ACTION_LABELS[action]}
      onConfirm={onConfirm}
      onCancel={onCancel}
      returnFocusTo={returnFocusTo}
    >
      {confirmText(action, targetType)}
    </ConfirmStepDialog>
  );
}
