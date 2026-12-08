// The in-app "report" affordance — reused for reporting a post (with an adjacent "report the author" option),
// a comment, a user and a Bants room.
//
// B-284 (Decision Log #465): a report carries a REQUIRED reason category from a fixed list plus an OPTIONAL
// description (required only for "Other"). Figma: "Report — In-app form" frames 6946:40232 to 6946:40796
// (docs/figma-report-reason-categories.md) — a dialog over the page with the category radio list, the details
// field, a send error, and a "Reported, thanks" confirmation. The small target menu that picks post-or-user
// first is drawn as G6-1 (desktop 7116:69268) and G6-2 (mobile 7116:69318) and is unchanged.
//
// POST /reports (services/api moderation module, JwtAuthGuard only — reachable even for a restricted-pending
// minor, since reporting abuse directed at you must always be possible).
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  createReport,
  reportSubmitErrorMessage,
  type ReportReasonCategory,
  type ReportTargetType,
} from "../../api/moderation";
import { ReportCategoryField, ReportDetailsField } from "../../components/report/ReportFields";
import ReportContextStep, {
  contextSentLine,
  contextSubmitLabel,
  type ReportContextRow,
} from "../../components/report/ReportContextStep";
import { canSubmitReport, detailsToSend } from "../../lib/reportReasons";
import { getTabStops } from "./reportFocus";
import "../../styles/socialControls.css";
import "./ReportAction.css";

export interface ReportTarget {
  /** e.g. "Report post" / "Report user" / "Report comment". */
  label: string;
  targetType: ReportTargetType;
  targetId: string;
}

interface ReportActionProps {
  accessToken: string;
  /** One target -> the trigger opens the report dialog directly. More than
   *  one -> the trigger opens a small menu to pick which one first. */
  targets: ReportTarget[];
  /** Collapsed trigger label. Default: "Report". */
  triggerLabel?: string;
  /** Open straight away (no trigger click), with focus on the first choice. Used where another control has
   *  already asked to report, e.g. the media report daily-limit sheet (B-266). */
  startOpen?: boolean;
  /** Called when the person cancels, and with `startOpen` the caller takes over instead of a "Report"
   *  trigger being shown. */
  onCancel?: () => void;
  /** Called when the person presses Close on the "Reported, thanks" confirmation. With it, the caller takes over
   *  (and unmounts this) instead of the plain "Reported" note replacing the trigger. Used by the message menu. */
  onFinished?: () => void;
  /** Message reports only (B-286, Decision Log #477): the messages around the reported one, from the chat the
   *  page has already loaded, oldest first, with the reported message flagged. With at least one other message
   *  in it the report gains an optional "Add messages for context" step; without, it is the plain form. */
  contextRows?: ReportContextRow[];
}

type Stage = "closed" | "menu" | "reason" | "context" | "done" | "reported";

// The dialog title names what is being reported (Figma: "Report this post / comment / user").
const DIALOG_TITLES: Record<ReportTargetType, string> = {
  post: "Report this post",
  comment: "Report this comment",
  user: "Report this user",
  banter_room: "Report this room",
  message: "Report this message",
};

export default function ReportAction({
  accessToken,
  targets,
  triggerLabel = "Report",
  startOpen = false,
  onCancel,
  onFinished,
  contextRows,
}: ReportActionProps) {
  const [stage, setStage] = useState<Stage>(() => {
    if (!startOpen || targets.length === 0) return "closed";
    return targets.length === 1 ? "reason" : "menu";
  });
  const [selected, setSelected] = useState<ReportTarget | null>(() =>
    startOpen && targets.length === 1 ? targets[0] : null,
  );
  const [category, setCategory] = useState<ReportReasonCategory | null>(null);
  const [details, setDetails] = useState("");
  const [contextIds, setContextIds] = useState<string[]>([]);
  // How many messages went with the report that was just sent (for the confirmation line).
  const [sentWith, setSentWith] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const subtitleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reportedRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Opened by another control: that control, not a trigger here, gets focus back.
  const handedOver = startOpen && Boolean(onCancel);

  // Moving between the steps removes the button that had focus, which would drop it to the page (and Escape and
  // Tab would stop working inside the dialog). The context step takes focus on the dialog itself; going Back puts
  // it on the category that is chosen, or the first.
  const cameBackRef = useRef(false);

  // The confirmation takes focus so it does not fall back to the page; so does the "Reported" note.
  useEffect(() => {
    if (stage === "context") dialogRef.current?.focus();
    if (stage === "reason" && cameBackRef.current) {
      cameBackRef.current = false;
      const radios = dialogRef.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]');
      const target = Array.from(radios ?? []).find((r) => r.checked) ?? radios?.[0];
      target?.focus();
    }
    if (stage === "done") dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    if (stage === "reported") reportedRef.current?.focus();
    // The target menu replaces the trigger that had focus: its first item takes it, so the keyboard keeps its place.
    if (stage === "menu") menuRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [stage]);

  if (targets.length === 0) return null;

  function open() {
    if (targets.length === 1) {
      setSelected(targets[0]);
      setStage("reason");
    } else {
      setStage("menu");
    }
  }

  function pick(target: ReportTarget) {
    setSelected(target);
    setStage("reason");
  }

  // The context step exists only for a message report that has other messages to offer.
  const hasContextStep = selected?.targetType === "message" && (contextRows?.some((r) => !r.reported) ?? false);

  function cancel() {
    setStage("closed");
    setSelected(null);
    setCategory(null);
    setDetails("");
    setContextIds([]);
    setError(null);
    onCancel?.();
    if (!handedOver) setTimeout(() => triggerRef.current?.focus(), 0);
  }

  // After the confirmation there is nothing more to send, so the trigger gives way to a plain "Reported" note.
  function close() {
    if (onFinished) {
      onFinished();
      return;
    }
    setStage("reported");
  }

  // On the first step of a message report with a context step, the main button moves on instead of sending.
  function next() {
    if (!canSubmitReport(category, details)) return;
    setError(null);
    setStage("context");
  }

  async function submit() {
    if (submitting || !selected || category === null || !canSubmitReport(category, details)) return;
    // Only a message report may carry context, and only when something was chosen: the server refuses the field
    // on any other target, even as an empty list.
    const contextMessageIds = hasContextStep && contextIds.length > 0 ? contextIds : undefined;
    setSubmitting(true);
    setError(null);
    try {
      await createReport(accessToken, {
        targetType: selected.targetType,
        targetId: selected.targetId,
        reasonCategory: category,
        reason: detailsToSend(details),
        contextMessageIds,
      });
      setSentWith(contextMessageIds?.length ?? 0);
      setStage("done");
    } catch (err) {
      setError(reportSubmitErrorMessage(err, selected.targetType));
    } finally {
      setSubmitting(false);
    }
  }

  // Escape closes (not mid-send); Tab stays inside the dialog.
  function onDialogKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      if (submitting) return;
      e.preventDefault();
      if (stage === "done") close();
      else cancel();
      return;
    }
    if (e.key !== "Tab") return;
    // The real Tab order (one radio per group), so the first and last stops are the true edges (Decision Log #824).
    const stops = dialogRef.current ? getTabStops(dialogRef.current) : [];
    if (stops.length === 0) return;
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = document.activeElement;
    const onStop = stops.includes(active as HTMLElement);
    if (e.shiftKey && (active === first || !onStop)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !onStop)) {
      e.preventDefault();
      first.focus();
    }
  }

  if (stage === "reported") {
    return (
      <span className="report-action__done" tabIndex={-1} ref={reportedRef}>
        Reported
      </span>
    );
  }

  if (stage === "menu") {
    return (
      <div
        className="report-action report-action__menu"
        role="menu"
        ref={menuRef}
        onKeyDown={(e) => {
          // Escape closes the menu and focus goes back to the trigger (cancel does both).
          if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
      >
        {targets.map((t, index) => (
          <button
            key={t.targetType + t.targetId}
            type="button"
            className="report-action__menu-item"
            autoFocus={startOpen && index === 0}
            onClick={() => pick(t)}
          >
            {t.label}
          </button>
        ))}
        <button type="button" className="report-action__menu-item report-action__menu-item--cancel" onClick={cancel}>
          Cancel
        </button>
      </div>
    );
  }

  const trigger =
    (handedOver && stage === "closed") || onFinished ? null : (
      <button type="button" className="report-action__trigger" onClick={open} ref={triggerRef}>
        {triggerLabel}
      </button>
    );

  if (stage === "closed") return trigger;

  const dialog = (
    <div
      className="report-dialog-overlay"
      onClick={() => {
        if (submitting) return;
        if (stage === "done") close();
        else cancel();
      }}
      data-testid="report-dialog-overlay"
    >
      <div
        className="report-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
        tabIndex={-1}
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onDialogKeyDown}
      >
        {stage === "done" ? (
          <>
            <h2 className="report-dialog__title" id={titleId}>
              Reported, thanks
            </h2>
            <p className="report-dialog__subtitle" id={subtitleId}>
              Our team will review it.
            </p>
            {sentWith > 0 && <p className="report-dialog__subtitle">{contextSentLine(sentWith)}</p>}
            <div className="report-dialog__buttons">
              <button type="button" className="report-dialog__submit" onClick={close}>
                Close
              </button>
            </div>
          </>
        ) : stage === "context" ? (
          <>
            <ReportContextStep
              rows={contextRows ?? []}
              selected={contextIds}
              onChange={setContextIds}
              disabled={submitting}
              titleId={titleId}
            />
            {error && (
              <p className="report-dialog__error" role="alert">
                {error}
              </p>
            )}
            <div className="report-dialog__buttons">
              <button type="button" className="report-dialog__submit" onClick={submit} disabled={submitting}>
                {submitting ? "Submitting…" : contextSubmitLabel(contextIds.length)}
              </button>
              <button
                type="button"
                className="report-dialog__cancel"
                onClick={() => {
                  setError(null);
                  cameBackRef.current = true;
                  setStage("reason");
                }}
                disabled={submitting}
              >
                Back
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="report-dialog__title" id={titleId}>
              {DIALOG_TITLES[selected?.targetType ?? "post"]}
            </h2>
            <p className="report-dialog__subtitle" id={subtitleId}>
              Tell us what’s wrong. Our team will review it.
            </p>
            <ReportCategoryField value={category} onChange={setCategory} disabled={submitting} autoFocus />
            <ReportDetailsField
              category={category}
              value={details}
              onChange={setDetails}
              placeholder="Add anything that would help our team look into it."
              disabled={submitting}
            />
            {error && (
              <p className="report-dialog__error" role="alert">
                {error}
              </p>
            )}
            <div className="report-dialog__buttons">
              <button
                type="button"
                className="report-dialog__submit"
                onClick={hasContextStep ? next : submit}
                disabled={!canSubmitReport(category, details) || submitting}
              >
                {submitting ? "Submitting…" : hasContextStep ? "Next" : "Submit report"}
              </button>
              <button type="button" className="report-dialog__cancel" onClick={cancel} disabled={submitting}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {trigger}
      {createPortal(dialog, document.body)}
    </>
  );
}
