// sprint-6/user-invitations (Decision Log #865): the page behind "stop these emails" in an invitation email.
// Opening the link changes nothing; the button does. Reuses the verify-email card styles.
// The emailed link is /invitations/opt-out#token=<code>; useLinkToken reads it (or ?token=, on links already sent) and
// takes it out of the address bar.
import { useEffect, useState } from "react";
import { checkOptOutLink, confirmOptOut } from "../api/invitations";
import { useLinkToken } from "../lib/useLinkToken";
import { verifyThemeVars } from "./verify-email/verifyEmailThemeVars";
import "../styles/authForm.css";
import "./verify-email/VerifyEmail.css";

type View = "checking" | "ask" | "done" | "invalid" | "failed";

export default function InvitationOptOutPage() {
  // TODO(2027-02-15): ?token= is read only for links already sent.
  const token = useLinkToken();
  const [view, setView] = useState<View>("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    if (!token) {
      setView("invalid");
      return;
    }
    void checkOptOutLink(token).then((state) => {
      if (live)
        setView(
          state === "valid"
            ? "ask"
            : state === "invalid"
              ? "invalid"
              : "failed",
        );
    });
    return () => {
      live = false;
    };
  }, [token]);

  async function confirm() {
    setBusy(true);
    const ok = await confirmOptOut(token);
    setBusy(false);
    setView(ok ? "done" : "failed");
  }

  return (
    <main className="verify-page verify-page--invite" style={verifyThemeVars}>
      <div className="verify-page__column">
        <section className="verify-card">
          <header className="verify-header">
            {view === "done" ? (
              <h1 className="verify-heading">You won't get invitations from Soccernity</h1>
            ) : view === "invalid" ? (
              <h1 className="verify-heading">This link is not valid</h1>
            ) : (
              <h1 className="verify-heading">Stop invitations from Soccernity?</h1>
            )}
            {view === "ask" || view === "checking" ? (
              <p className="verify-subheading">We'll stop sending invitation emails to your address.</p>
            ) : null}
            {view === "done" ? (
              <p className="verify-subheading">We won't send invitation emails to this address any more.</p>
            ) : null}
            {view === "invalid" ? (
              <p className="verify-subheading">The link may be old. Use the link in the latest email.</p>
            ) : null}
            {view === "failed" ? (
              <p className="verify-subheading" role="alert">
                We couldn't do that just now. Try again in a moment.
              </p>
            ) : null}
          </header>
          {view === "ask" || view === "failed" ? (
            <div className="verify-actions">
              <button
                type="button"
                className="verify-button verify-button--primary"
                onClick={confirm}
                disabled={busy || !token}
              >
                {busy ? "Saving..." : "Stop invitations"}
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
