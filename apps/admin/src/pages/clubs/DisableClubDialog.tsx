// The "Disable this club?" confirm dialog (CH-H57, founder decision 2026-12-16: clubs are disabled, never deleted).
// The same shell and focus handling as the Add and Edit dialogs (useDialogFocus: focus moves in, Tab stays inside, Escape
// and Cancel close it, focus returns to the button that opened it). Cancel has the first focus, because Disable club is
// the action that changes what fans see. While the request is in flight both buttons are off and a ref stops a second call.
// Enabling a club has no dialog: it acts at once from the row.
import { useId, useRef, useState } from "react";
import { disableClub, type AdminClub } from "../../api/adminClubs";
import { useDialogFocus } from "../moderation/HoldDialog";

export const DISABLE_TITLE = "Disable this club?";
export const disableBody = (name: string) =>
  `Fans will no longer see ${name} in the club lists, search or pickers, and nobody can join it. People who already belong keep it. You can enable it again at any time.`;

interface Props {
  club: AdminClub;
  /** The page's own load-error sentence, shown inline when the call fails. */
  errorText: string;
  onDisabled: (club: AdminClub) => void;
  onClose: () => void;
}

export default function DisableClubDialog({ club, errorText, onDisabled, onClose }: Props) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useDialogFocus(ref, () => {
    if (!busyRef.current) onClose();
  });

  async function confirm() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      onDisabled(await disableClub(club.id));
    } catch {
      busyRef.current = false;
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <div className="cb-scrim" role="presentation">
      <div ref={ref} className="cb-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{DISABLE_TITLE}</h2>
        <p className="cb-dialog__text">{disableBody(club.name)}</p>
        <div className="cb-callout-slot" aria-live="polite">
          {failed && (
            <div className="ac-callout" role="alert">
              <span className="ac-callout__bar" aria-hidden="true" />
              <p>{errorText}</p>
            </div>
          )}
        </div>
        <div className="cb-dialog__actions">
          <button type="button" className="ac-btn ac-btn--outline" onClick={onClose} disabled={busy} data-autofocus>
            Cancel
          </button>
          <button type="button" className="ac-btn ac-btn--primary" onClick={confirm} disabled={busy}>
            Disable club
          </button>
        </div>
      </div>
    </div>
  );
}
