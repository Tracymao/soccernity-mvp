// Settings / Daily point caps (CH-H53, Decision Log #862; docs/contest-spec.md section 9b). Two whole numbers, points a
// person can GIVE and RECEIVE per day through likes and comments. GET / PUT /admin/settings/points-caps: superadmin gate
// (the admin role passes), the API writes an audit row with who changed it and the old and new values.
// A change applies from the next award only; points already awarded are never rewritten.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import TryAgainButton from "../../components/TryAgainButton";
import { useDialogFocus } from "../moderation/HoldDialog";
import { AdminApiError } from "../../api/adminClient";
import { getPointsCaps, savePointsCaps, type PointsCapsSetting } from "../../api/adminSettings";
import "./settings.css";

type Phase = "loading" | "ready" | "confirm" | "saving" | "error-load";

function parseWhole(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
}

// The inline "are you sure": focus goes into it, Tab stays inside it and Escape is the same as Cancel.
function CapsConfirm({ onConfirm, onCancel, children }: { onConfirm: () => void; onCancel: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, onCancel);
  return (
    <div ref={ref} className="rl-callout" role="alertdialog" aria-labelledby="caps-confirm-title">
      <span className="rl-callout__bar" aria-hidden />
      <div>
        <p id="caps-confirm-title">
          <strong>Change the daily caps?</strong>
        </p>
        <p>{children}</p>
        <p>
          <button type="button" className="rl-btn rl-btn--primary rl-btn--sm" onClick={onConfirm}>
            Confirm
          </button>{" "}
          <button type="button" className="rl-btn rl-btn--outline rl-btn--sm" data-autofocus onClick={onCancel}>
            Cancel
          </button>
        </p>
      </div>
    </div>
  );
}

export default function PointsCapsPage() {
  const [setting, setSetting] = useState<PointsCapsSetting | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [given, setGiven] = useState("");
  const [received, setReceived] = useState("");
  const [touched, setTouched] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Raised by "Try again" to run the load once more.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getPointsCaps()
      .then((value) => {
        if (cancelled) return;
        setSetting(value);
        setGiven(String(value.given));
        setReceived(String(value.received));
        setPhase("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof AdminApiError ? err.message : "Something went wrong. Please try again.");
        setPhase("error-load");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retryLoad() {
    setLoadError(null);
    setPhase("loading");
    setAttempt((n) => n + 1);
  }

  // The confirmation replaces the Save button, so focus goes back to it once it is on the page again.
  const saveRef = useRef<HTMLButtonElement>(null);
  const backToSave = useRef(false);
  useEffect(() => {
    if (phase !== "ready" || !backToSave.current) return;
    backToSave.current = false;
    saveRef.current?.focus();
  }, [phase]);

  function cancelConfirm() {
    backToSave.current = true;
    setPhase("ready");
  }

  const min = setting?.min ?? 1;
  const max = setting?.max ?? 1000;
  const givenValue = parseWhole(given, min, max);
  const receivedValue = parseWhole(received, min, max);
  const valid = givenValue !== null && receivedValue !== null;
  const unchanged = !!setting && givenValue === setting.given && receivedValue === setting.received;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setSaved(false);
    setSaveError(null);
    if (!valid || unchanged) return;
    setPhase("confirm");
  }

  async function confirmSave() {
    if (givenValue === null || receivedValue === null) return;
    backToSave.current = true;
    setPhase("saving");
    setSaveError(null);
    try {
      const next = await savePointsCaps({ given: givenValue, received: receivedValue });
      setSetting(next);
      setGiven(String(next.given));
      setReceived(String(next.received));
      setSaved(true);
      setTouched(false);
    } catch (err) {
      setSaveError(err instanceof AdminApiError ? err.message : "Couldn’t save the caps. Please try again.");
    }
    setPhase("ready");
  }

  return (
    <>
      <AdminPageHeader title="Daily point caps" />
      <div className="rl-page">
        <div className="rl-back">
          <Link to="/settings">← Roles</Link>
        </div>

        <p className="rl-note">
          These two limits stop points being farmed through likes and comments. A change applies from the next award
          only; points already awarded are never changed. It can take up to a minute to reach every server.
        </p>

        {phase === "loading" ? (
          <p className="rl-loading" role="status">
            Loading…
          </p>
        ) : phase === "error-load" || !setting ? (
          <>
            <p className="rl-error" role="alert">
              {loadError ?? "Something went wrong. Please try again."}
            </p>
            <div>
              <TryAgainButton onClick={retryLoad} />
            </div>
          </>
        ) : (
          <form className="rl-form" onSubmit={onSubmit} noValidate>
            <label className="rl-field">
              <span>Points a person can give per day</span>
              <input
                type="text"
                inputMode="numeric"
                value={given}
                onChange={(e) => setGiven(e.target.value)}
                aria-invalid={touched && givenValue === null}
                aria-describedby="caps-given-help"
                disabled={phase === "saving"}
              />
              <small id="caps-given-help" className="rl-help">
                The most points one person can earn per day by liking and commenting on other people’s posts. Whole
                number from {min} to {max}. Built-in default: {setting.defaultGiven}.
              </small>
            </label>

            <label className="rl-field">
              <span>Points a person can receive per day</span>
              <input
                type="text"
                inputMode="numeric"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                aria-invalid={touched && receivedValue === null}
                aria-describedby="caps-received-help"
                disabled={phase === "saving"}
              />
              <small id="caps-received-help" className="rl-help">
                The most points one person can earn per day from likes and comments on their own posts. Whole number
                from {min} to {max}. Built-in default: {setting.defaultReceived}.
              </small>
            </label>

            {touched && !valid ? (
              <p className="rl-error" role="alert">
                Enter whole numbers from {min} to {max} in both fields.
              </p>
            ) : null}
            {touched && valid && unchanged ? (
              <p className="rl-note" role="status">
                Nothing has changed.
              </p>
            ) : null}
            {saveError ? (
              <p className="rl-error" role="alert">
                {saveError}
              </p>
            ) : null}
            {saved ? (
              <div className="rl-callout" role="status">
                <span className="rl-callout__bar" aria-hidden />
                <div>
                  <p>
                    <strong>Caps saved</strong>
                  </p>
                  <p>
                    Now {setting.given} points given and {setting.received} points received per day. This applies from
                    the next award.
                  </p>
                </div>
              </div>
            ) : null}

            {phase === "confirm" && setting ? (
              <CapsConfirm onConfirm={confirmSave} onCancel={cancelConfirm}>
                Given: {setting.given} → {givenValue}. Received: {setting.received} → {receivedValue}. This applies from the
                next award and is recorded in the audit log under your name.
              </CapsConfirm>
            ) : (
              <button ref={saveRef} type="submit" className="rl-btn rl-btn--primary" disabled={phase === "saving"}>
                {phase === "saving" ? "Saving…" : "Save"}
              </button>
            )}
          </form>
        )}
      </div>
    </>
  );
}
