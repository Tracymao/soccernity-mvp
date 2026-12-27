// A33-A. Shown once, on the first screen after a sign-in that cancelled the account's deletion wait (see
// lib/deletionCancelledNotice.ts for why it cannot come back). Navy text on the light green tint, never green or red text.
import { clearDeletionCancelledNotice, useDeletionCancelledNotice } from "../../lib/deletionCancelledNotice";
import "./DeletionCancelledBanner.css";

export const DELETION_CANCELLED_MESSAGE =
  "Welcome back. Your account deletion is cancelled and everything is as you left it.";

export default function DeletionCancelledBanner() {
  const shown = useDeletionCancelledNotice();
  if (!shown) return null;
  return (
    <div className="sn-deletion-cancelled" role="status" data-testid="deletion-cancelled-banner">
      <p className="sn-deletion-cancelled__text">{DELETION_CANCELLED_MESSAGE}</p>
      <button type="button" className="sn-deletion-cancelled__close" onClick={clearDeletionCancelledNotice}>
        Close
      </button>
    </div>
  );
}
