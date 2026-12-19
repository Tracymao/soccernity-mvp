// A small "are you sure" step shown before a request is sent. It reuses the moderation dialog shell (mod-scrim, mod-dialog)
// and its focus handling: focus goes into the dialog, Tab stays inside it, Escape cancels, and focus goes back to the
// button that opened it (`returnFocusTo`, because some browsers do not focus a button when it is clicked).
//
// With `checkboxLabel` the confirm button stays switched off until the box is ticked. Cancel (and Escape) call `onCancel`
// and nothing else: no request is made from this component. Confirm calls `onConfirm` once.
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { useDialogFocus } from "../pages/moderation/HoldDialog";
import "../pages/moderation/moderation.css";

export interface ConfirmStepDialogProps {
  title: string;
  /** The plain words shown under the title, if any. */
  children?: ReactNode;
  /** When given, this must be ticked before the confirm button is enabled. */
  checkboxLabel?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** The button that opened the dialog; it gets focus back when the dialog closes. */
  returnFocusTo?: RefObject<HTMLElement | null>;
}

export default function ConfirmStepDialog({
  title,
  children,
  checkboxLabel,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  returnFocusTo,
}: ConfirmStepDialogProps) {
  const [ticked, setTicked] = useState(false);
  const titleId = useId();
  const textId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  useDialogFocus(formRef, onCancel);

  // Declared after useDialogFocus so it runs last on close and wins over the opener it remembered.
  useEffect(() => {
    return () => {
      const target = returnFocusTo?.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [returnFocusTo]);

  const canConfirm = checkboxLabel ? ticked : true;

  return (
    <div className="mod-scrim" role="presentation">
      <form
        ref={formRef}
        className="mod-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={children ? textId : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          if (canConfirm) onConfirm();
        }}
        noValidate
      >
        <div className="mod-dialog__head">
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="mod-dialog__body">
          {children ? (
            <p className="mod-dialog__text" id={textId}>
              {children}
            </p>
          ) : null}
          {checkboxLabel ? (
            <label className="mod-dialog__label">
              <input type="checkbox" data-autofocus checked={ticked} onChange={(event) => setTicked(event.target.checked)} />{" "}
              {checkboxLabel}
            </label>
          ) : null}
        </div>
        <div className="mod-dialog__actions">
          <button type="button" className="mod-btn mod-btn--neutral" data-autofocus={checkboxLabel ? undefined : true} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="submit" className="mod-btn mod-btn--primary" disabled={!canConfirm}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
