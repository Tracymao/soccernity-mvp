// The emergency-contact form and its Approve button, shared by the adult's own consent page and the guardian's approve page
// (TRN-3C). Frames: "Player — Adult consent, ask" (7824:172816 / 7824:172977) and "Guardian — Approve" ask, validation
// errors and error saving (7824:173510, 7824:173633, 7824:173780 and their mobile twins).
//
// Three required fields and nothing else: a name, a relationship and a phone number. No medical detail is asked for or
// kept, and the manager never types any of this (Decision Log #749). The three checks below are the same shapes the API
// checks (EmergencyContactDto: lengths and the phone shape), run first so an obvious slip does not cost a trip; the API
// still decides, and anything it says is shown as it comes. No country is assumed for the phone number.
//
// Every string a child or a guardian reads here carries the pending-legal-review tag and has a row in
// docs/pending-copy-manifest.md.
import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { EmergencyContact } from "../../../api/tournamentPlayers";

// The limits and the phone shape the API checks (tournament-player.constants.ts).
const NAME_MAX = 100;
const RELATIONSHIP_MAX = 60;
const PHONE_MAX = 30;
const PHONE_SHAPE = /^\+?[0-9][0-9 ()./-]{4,28}[0-9]$/;

type Errors = Partial<Record<keyof EmergencyContact, true>>;

export default function EmergencyContactForm({
  prompt,
  relationshipLabel,
  footnote,
  submitLabel,
  busy,
  error,
  onSubmit,
  secondary,
}: {
  /** The question above the fields, with its own tag. */
  prompt: ReactNode;
  relationshipLabel: string;
  /** The line above the buttons, with its own tag. */
  footnote: ReactNode;
  submitLabel: string;
  busy: boolean;
  /** What the server said, or the frame's sentence when it could not be reached. Drawn under the buttons. */
  error: ReactNode;
  onSubmit: (contact: EmergencyContact) => void;
  /** The outline button beside the primary one (Decline), when the page has one. */
  secondary?: ReactNode;
}) {
  const uid = useId();
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {};
    if (!name.trim()) next.emergencyName = true;
    if (!relationship.trim()) next.emergencyRelationship = true;
    if (!PHONE_SHAPE.test(phone.trim())) next.emergencyPhone = true;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSubmit({ emergencyName: name.trim(), emergencyRelationship: relationship.trim(), emergencyPhone: phone.trim() });
  }

  const field = (key: keyof EmergencyContact, label: string, input: ReactNode, message: ReactNode) => (
    <div className="tp-field">
      <label className="tp-field__label" htmlFor={`${uid}-${key}`}>
        {label}
      </label>
      {input}
      {errors[key] ? (
        <span className="tp-field__error" id={`${uid}-${key}-error`} role="alert">
          {message}
        </span>
      ) : null}
    </div>
  );
  const common = (key: keyof EmergencyContact) => ({
    id: `${uid}-${key}`,
    className: `tp-field__control${errors[key] ? " tp-field__control--error" : ""}`,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${uid}-${key}-error` : undefined,
  });

  return (
    <form className="tp-form" onSubmit={submit} noValidate>
      <section className="tp-card tp-card--static" aria-labelledby={`${uid}-title`}>
        <h2 className="tn-heading" id={`${uid}-title`}>
          Emergency contact
        </h2>
        <p className="tn-meta">{prompt}</p>
        {field(
          "emergencyName",
          "Emergency contact name",
          <input {...common("emergencyName")} type="text" autoComplete="off" maxLength={NAME_MAX} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />,
          <>Enter a name. [COPY PENDING LEGAL REVIEW]</>,
        )}
        {field(
          "emergencyRelationship",
          relationshipLabel,
          <input
            {...common("emergencyRelationship")}
            type="text"
            autoComplete="off"
            maxLength={RELATIONSHIP_MAX}
            placeholder="For example, parent or carer"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
          />,
          <>Enter a relationship. [COPY PENDING LEGAL REVIEW]</>,
        )}
        {field(
          "emergencyPhone",
          "Phone number",
          <input {...common("emergencyPhone")} type="tel" inputMode="tel" autoComplete="off" maxLength={PHONE_MAX} placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />,
          <>Enter a phone number with digits, spaces and an optional + at the start. [COPY PENDING LEGAL REVIEW]</>,
        )}
      </section>

      <p className="tn-meta">{footnote}</p>

      <div className="tp-actions">
        <button type="submit" className="tp-btn tp-btn--primary" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
        {secondary}
      </div>

      {error ? (
        <p className="tn-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
