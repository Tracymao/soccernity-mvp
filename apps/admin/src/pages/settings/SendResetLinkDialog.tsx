// TRN-4O3 (Decision Log #875): the "Send password reset link" confirm dialog on the Roles list. Figma "Admin — Roles — Send password
// reset link — 3 Confirm dialog" 8058:248186 (narrow 8063:248792); the look is the Remove account dialog's (deactivateAccount.css).
//
// Send calls POST /admin/staff/:id/password-reset. While it is in flight Send, Cancel and the close button are disabled and a ref
// (not only state) stops a second call, so a double click cannot send two emails. The dialog never shows a link or a password (the
// API returns neither) and writes nothing to browser storage. The result (sent, could not send, refused) is the page's line above
// the table, not a second dialog: this dialog closes and hands the outcome to `onResult`.
import { useId, useRef, useState } from "react";
import { AdminApiError } from "../../api/adminClient";
import { sendStaffPasswordReset, staffErrorCode, staffErrorMessage, type AdminStaffListItem } from "../../api/adminStaff";
import { useDialogFocus } from "../moderation/HoldDialog";
import "./deactivateAccount.css";

export type ResetLinkOutcome =
  | { kind: "sent"; name: string }
  | { kind: "could-not-send" }
  | { kind: "refused"; message: string };

export const RESET_SENT = (name: string) => `We've emailed a link to ${name}.`;
export const RESET_COULD_NOT_SEND = "We couldn't send the email. Try again later.";
export const RESET_REFUSED_SUSPENDED = "This account is suspended, so a reset link can't be sent.";

/** Turns a failed call into the outcome the page shows. Exported for the specs. */
export function outcomeForResetError(err: unknown): ResetLinkOutcome {
  if (err instanceof AdminApiError) {
    // 409 staff_account_not_active: the account is deactivated (the Roles list calls that Removed, the frame says suspended).
    if (err.status === 409 && staffErrorCode(err) === "staff_account_not_active") return { kind: "refused", message: RESET_REFUSED_SUSPENDED };
    // 503 staff_reset_email_failed, and any other server fault: the mail did not go out, so trying again later is right.
    if (err.status >= 500) return { kind: "could-not-send" };
    // Every other refusal (403, 404, 409 own account, 429) keeps the API's own words.
    return { kind: "refused", message: staffErrorMessage(err, RESET_COULD_NOT_SEND) };
  }
  // No answer at all (network): nothing is known to have been sent.
  return { kind: "could-not-send" };
}

interface Props {
  admin: AdminStaffListItem;
  onResult: (outcome: ResetLinkOutcome) => void;
  onClose: () => void;
}

export default function SendResetLinkDialog({ admin, onResult, onClose }: Props) {
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus(dialogRef, () => {
    if (!inFlight.current) onClose();
  });

  async function send() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    try {
      await sendStaffPasswordReset(admin.id);
      onResult({ kind: "sent", name: admin.fullName });
    } catch (err) {
      onResult(outcomeForResetError(err));
    }
  }

  return (
    <div className="rm-scrim" role="presentation">
      <div ref={dialogRef} className="rm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="rm-dialog__head">
          <h2 id={titleId}>Send a password reset link to {admin.fullName}?</h2>
          <button type="button" className="rm-dialog__close" aria-label="Close" onClick={onClose} disabled={sending}>
            ✕
          </button>
        </div>
        <div className="rm-dialog__body">
          <p className="rm-dialog__text">The link goes to their email, lasts a short time, and signs them out everywhere when used.</p>
        </div>
        <div className="rm-dialog__actions">
          <button type="button" className="rm-btn rm-btn--neutral" onClick={onClose} disabled={sending} data-autofocus>
            Cancel
          </button>
          <button type="button" className="rm-btn rm-btn--primary" onClick={send} disabled={sending}>
            {sending ? "Sending…" : "Send link"}
          </button>
        </div>
      </div>
    </div>
  );
}
