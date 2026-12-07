// The emergency-contact reveal (TRN-4C2 frame 20; founder decision: keep it). For a match-day injury only: a coordinator, admin or
// superadmin asks for ONE player's emergency contact (name, relationship, phone), once per request, giving a reason (5 to 300
// characters) that the API writes to the action log BEFORE it returns anything. No other role is shown the control.
//
// THE CONTACT LIVES ONLY IN THIS COMPONENT'S STATE. It is never put in a URL, router state, the page title, storage, analytics, an
// error message or a log line (nothing in this file logs). It is cleared on Hide, after REVEAL_SECONDS, when the route changes
// and when the component unmounts. A refusal shows the API's message, which never carries the contact.
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router";
import { can, useCan } from "../../../auth/adminRoles";
import { REVEAL_REASON_MAX, REVEAL_REASON_MIN, revealEmergencyContact, type RevealedContact } from "../../../api/tournamentMatches";
import { ErrorCallout } from "../tournamentShared";
import { refusalText } from "./matchShared";

/** How long a revealed contact stays on screen. The API has no timeout of its own; this is the front end's rule. */
export const REVEAL_SECONDS = 60;

interface Props {
  tournamentId: string;
  matchId: string;
  playerId: string;
  /** The player's username (or the neutral placeholder) for the button's name. Never a real name. */
  playerLabel: string;
}

export default function EmergencyContactReveal({ tournamentId, matchId, playerId, playerLabel }: Props) {
  const allowed = useCan(can.revealEmergencyContact);
  const location = useLocation();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState<RevealedContact | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(REVEAL_SECONDS);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const mounted = useRef(true);

  const clear = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setContact(null);
    setReason("");
    setAsking(false);
    setSecondsLeft(REVEAL_SECONDS);
  }, []);

  // Unmount: drop the timer and (the state goes with the component) the contact.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    };
  }, []);

  // A route change while this component stays mounted (a different match or tab with the same element) clears it too.
  const routeKey = `${location.pathname}${location.search}`;
  useEffect(() => {
    clear();
    setError(null);
  }, [routeKey, clear]);

  if (!allowed) return null;

  const trimmed = reason.trim();
  const reasonOk = trimmed.length >= REVEAL_REASON_MIN && trimmed.length <= REVEAL_REASON_MAX;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reasonOk) return;
    setBusy(true);
    setError(null);
    try {
      const result = await revealEmergencyContact(tournamentId, matchId, playerId, trimmed);
      if (!mounted.current) return; // gone before the answer: keep nothing
      setContact(result);
      setAsking(false);
      setReason("");
      setSecondsLeft(REVEAL_SECONDS);
      if (timer.current) clearInterval(timer.current);
      timer.current = setInterval(() => {
        setSecondsLeft((s) => {
          if (s <= 1) {
            if (timer.current) clearInterval(timer.current);
            timer.current = null;
            setContact(null);
            return REVEAL_SECONDS;
          }
          return s - 1;
        });
      }, 1000);
    } catch (err) {
      if (mounted.current) setError(refusalText(err));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  if (contact) {
    return (
      <div className="tm-contact" role="region" aria-label={`Emergency contact for ${playerLabel}`} data-testid="emergency-contact">
        <dl>
          <dt>Name</dt>
          <dd>{contact.emergencyContact.name ?? "Not recorded"}</dd>
          <dt>Relationship</dt>
          <dd>{contact.emergencyContact.relationship ?? "Not recorded"}</dd>
          <dt>Phone</dt>
          <dd>{contact.emergencyContact.phone ?? "Not recorded"}</dd>
        </dl>
        <p className="ct-note">This is hidden again in {secondsLeft} seconds. Your reason was recorded in the action log.</p>
        <button type="button" className="ct-btn ct-btn--outline" onClick={clear}>
          Hide
        </button>
      </div>
    );
  }

  if (!asking) {
    return (
      <>
        <button type="button" className="ct-link ct-link--button" onClick={() => setAsking(true)} aria-label={`Show emergency contact for ${playerLabel}`}>
          Emergency contact
        </button>
        {error ? <ErrorCallout message={error} /> : null}
      </>
    );
  }

  return (
    <form className="tm-contact" onSubmit={submit} aria-label={`Ask for the emergency contact of ${playerLabel}`}>
      <p className="ct-note">
        For a match-day injury only. Say why you need it; the reason is written to the action log before the contact is shown.
      </p>
      <div className="ct-field">
        <label htmlFor={`reveal-reason-${playerId}`} className="ct-field__label">Reason</label>
        <textarea id={`reveal-reason-${playerId}`} aria-describedby={`reveal-hint-${playerId}`} rows={2} value={reason} maxLength={REVEAL_REASON_MAX} onChange={(e) => setReason(e.target.value)} />
        <span className="ct-field__hint" id={`reveal-hint-${playerId}`}>{REVEAL_REASON_MIN} to {REVEAL_REASON_MAX} characters.</span>
      </div>
      {error ? <ErrorCallout message={error} /> : null}
      <div className="tm-actions">
        <button type="button" className="ct-btn ct-btn--outline" disabled={busy} onClick={() => { setAsking(false); setReason(""); setError(null); }}>
          Cancel
        </button>
        <button type="submit" className="ct-btn ct-btn--primary" disabled={busy || !reasonOk}>
          {busy ? "Asking…" : "Show contact"}
        </button>
      </div>
    </form>
  );
}
