// CH-H34: a guardian reinstates a minor's account within the 30-day deletion window.
// Route: /guardian-consent/reinstate. No Figma frames exist for it yet (follow-up); it is built from the
// existing guardian-consent card and button styles and the withdrawal page's field styles.
//
//   no token     request a link (the minor's account email) -> one fixed "sent" answer
//   token        the emailed link (token after `#`, or ?token= on links already sent; read by useLinkToken):
//                checked, then the SAME consent screen the first consent uses
//                (GuardianConsentConfirmPage), or "link expired" / "can't be reinstated".
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { useLinkToken } from "../../lib/useLinkToken";
import {
  AuthApiError,
  checkGuardianReinstatement,
  requestGuardianReinstatement,
  type ReinstatementLinkState,
} from "../../api/auth";
import LoadingState from "../../components/loading/LoadingState";
import GuardianConsentConfirmPage from "../GuardianConsentConfirmPage";
import { consentThemeVars } from "./consentThemeVars";
import "../../styles/authForm.css";
import "./GuardianConsent.css";
import "./guardianShared.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function errorText(error: unknown): string {
  if (error instanceof AuthApiError) return error.status === 429 ? "Too many attempts" : error.message;
  return "Something went wrong. Please try again.";
}

export default function GuardianReinstatementPage() {
  // W1-C: read once from the fragment (new emails) or ?token= (older ones), then removed from the address bar.
  const token = useLinkToken();
  // The dead link for which "Request a new link" was pressed. That link goes to this same route, so the token
  // held above stays; this is what opens the request form.
  const [requestingFor, setRequestingFor] = useState<string | null>(null);
  if (token && requestingFor !== token) {
    return <ReinstatementLink key={token} token={token} onRequestNew={() => setRequestingFor(token)} />;
  }
  return <RequestLink />;
}

function ReinstatementLink({ token, onRequestNew }: { token: string; onRequestNew: () => void }) {
  const [state, setState] = useState<ReinstatementLinkState | "checking">("checking");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    checkGuardianReinstatement(token)
      .then((result) => {
        if (!cancelled) setState(result.state);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (state === "ready") return <GuardianConsentConfirmPage reinstatement token={token} />;

  if (error) {
    return (
      <Shell title="We couldn’t check this link">
        <p className="consent-status-message consent-status-message--error" role="alert">
          {error}
        </p>
      </Shell>
    );
  }
  if (state === "checking") {
    return (
      <Shell title="Reinstate an account">
        <LoadingState variant="page" className="consent-status-message" label="Checking your link…" />
      </Shell>
    );
  }
  if (state === "window_closed") {
    return (
      <Shell title="This account can’t be reinstated">
        <p className="consent-status-message" role="status">
          This account can&rsquo;t be reinstated. An account that is not reinstated within 30 days of being closed
          is deleted.
        </p>
      </Shell>
    );
  }
  return (
    <Shell title="This link can’t be used">
      <p className="consent-status-message" role="status">
        This link may already have been used or replaced, or it may have expired. If 30 days have passed since the
        account was closed, it has been deleted and can&rsquo;t be reinstated.
      </p>
      <Link to="/guardian-consent/reinstate" onClick={onRequestNew}>
        Request a new link
      </Link>
    </Shell>
  );
}

function RequestLink() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
      setError("Enter the email address of the Soccernity account.");
      return;
    }
    setBusy(true);
    try {
      await requestGuardianReinstatement(value);
      setSent(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <Shell title="Check the guardian’s inbox">
        <p className="consent-status-message" role="status">
          If that account can be reinstated, a link has been sent to the guardian. Nothing changes until consent is
          given again from that link.
        </p>
      </Shell>
    );
  }

  return (
    <Shell title="Reinstate an account">
      <p className="consent-page__subheading">
        If you declined or withdrew consent, or the approval request ran out of time, you can give consent again
        within 30 days of the account being closed. Enter the email address of the Soccernity account and we will
        send a link to the guardian email on that account.
      </p>
      <form className="consent-form" onSubmit={submit} noValidate>
        <div className="gw__field">
          <label className="gw__label" htmlFor="gr-email">
            Email address of the Soccernity account
          </label>
          <input
            id="gr-email"
            className="gw__input"
            type="email"
            autoComplete="off"
            placeholder="account email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {error && (
          <p className="consent-status-message consent-status-message--error" role="alert">
            {error}
          </p>
        )}
        <div className="consent-actions consent-actions--single">
          <button type="submit" className="consent-button consent-button--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? "Sending…" : "Send reinstatement link"}
          </button>
        </div>
      </form>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="consent-page guardian" style={consentThemeVars} data-testid="guardian-reinstatement">
      <div className="consent-page__column">
        <div className="consent-card consent-card--main">
          <h1 className="consent-page__heading">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}
