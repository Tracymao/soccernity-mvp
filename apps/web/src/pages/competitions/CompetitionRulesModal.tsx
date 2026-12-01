// "Competition rules" modal. ContestRulesModal's structure (scrim closes, card stops the click, dialog
// role, Escape), with its own competition- classes. The wording is DRAFT (competitionCopy.ts).
// Unlike the Contest's it also returns focus to whatever opened it and keeps Tab inside the dialog.
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { COMPETITION_RULES_COPY as rules } from "./competitionCopy";
import "./Competitions.css";

export default function CompetitionRulesModal({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Two stops only (Close and the scrolling body), so Tab simply alternates between them.
  function trapTab(e: ReactKeyboardEvent) {
    if (e.key !== "Tab") return;
    e.preventDefault();
    (document.activeElement === closeRef.current ? bodyRef.current : closeRef.current)?.focus();
  }

  return (
    <div className="competition-rules-overlay" onClick={onClose} data-testid="competition-rules-overlay">
      <div
        className="competition-rules-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="competition-rules-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={trapTab}
      >
        <div className="competition-rules-modal__header">
          <h2 className="competition-rules-modal__title" id="competition-rules-title">
            {rules.title}
          </h2>
          <button
            type="button"
            className="competition-rules-modal__close"
            onClick={onClose}
            aria-label={rules.close}
            ref={closeRef}
          >
            &times;
          </button>
        </div>
        <div className="competition-rules-modal__body" ref={bodyRef} tabIndex={0}>
          {rules.sections.map((section) => (
            <section key={section.heading}>
              <h3 className="competition-rules-modal__heading">{section.heading}</h3>
              <ul className="competition-rules-modal__list">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
