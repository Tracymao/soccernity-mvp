// TRN-4O3 (Decision Log #875): the page a staff member lands on from the "set a new password" email, /reset-password#token=...
// Figma "Admin sign-in — Set a new password" 1 Default 8061:248744, 2 error 8061:248772, 3 Submitting 8061:248803, 4 Success
// 8061:248831, Link not valid 8061:248859 (narrow 390: 8061:248888 to 8061:249003).
//
// Signed-out on purpose: the route sits outside RequireAdminAuth, and the one-time token in the address is the credential
// (POST /admin/auth/reset-password, TRN-4O1). The token is read once into memory (lib/linkToken.ts: after "#", or ?token= on links
// already sent) and the address is replaced at once, so it does not
// stay in history and cannot go out in a Referer (the site also sends Referrer-Policy: no-referrer on every path, render.yaml). It is
// never logged, never put in the page, and nothing about the reset is written to browser storage. Any refusal of the token (bad,
// used, expired, missing) is the same Link not valid state, so nothing is learned about which it was.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAdminTitle } from "../layout/adminTitle";
import { Link, useLocation, useNavigate } from "react-router";
import { AdminApiError } from "../api/adminClient";
import { resetAdminPassword } from "../api/adminAuth";
import { ADMIN_PASSWORD_MIN } from "../api/adminPassword";
import LogoMark from "../components/theme/LogoMark";
import { readLinkToken } from "../lib/linkToken";
import "./AdminLoginPage.css";
import "./ResetPasswordPage.css";

export const RESET_PASSWORD_MIN = ADMIN_PASSWORD_MIN;
// The same sentences as the Change Password panel (AdminProfilePage), so the two pages answer alike.
export const TOO_SHORT_MESSAGE = `Your new password must be at least ${ADMIN_PASSWORD_MIN} characters.`;
export const MISMATCH_MESSAGE = "The new passwords don’t match.";

type Phase = "form" | "success" | "invalid";

function Brand() {
  return (
    <div className="admin-login__brand">
      <LogoMark className="admin-login__logo" />
      <span className="admin-login__wordmark">Soccernity</span>
    </div>
  );
}

export default function ResetPasswordPage() {
  useAdminTitle("Set a new password");
  const location = useLocation();
  const navigate = useNavigate();
  // Read once, held in memory only. A missing token is the same state as a refused one.
  // TODO(2027-02-15): ?token= is read only for links already sent.
  const [token] = useState(() => readLinkToken(location));
  const [phase, setPhase] = useState<Phase>(token === "" ? "invalid" : "form");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [nextError, setNextError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  // Take the token out of the address bar: the history entry is replaced, not added.
  useEffect(() => {
    if (location.search !== "" || location.hash !== "") {
      navigate({ pathname: location.pathname, search: "", hash: "" }, { replace: true });
    }
    // Once, on arrival: the token has already been copied into state above.
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    setNextError(null);
    setConfirmError(null);
    setFormError(null);
    if (next.length < RESET_PASSWORD_MIN) {
      setNextError(TOO_SHORT_MESSAGE);
      return;
    }
    if (next !== confirm) {
      setConfirmError(MISMATCH_MESSAGE);
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    try {
      await resetAdminPassword(token, next);
      setNext("");
      setConfirm("");
      setPhase("success");
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 400) {
        // A password the server will not take. The token is not used up, so the form stays.
        setNextError(TOO_SHORT_MESSAGE);
      } else if (err instanceof AdminApiError && err.status === 429) {
        setFormError("Too many attempts. Please wait a few minutes and try again.");
      } else if (err instanceof AdminApiError && err.status < 500) {
        // 401 (bad, used or expired token) and every other refusal: one identical state.
        setNext("");
        setConfirm("");
        setPhase("invalid");
      } else {
        // No answer or a server fault: nothing was changed, the link may still work.
        setFormError("Couldn’t change your password. Please try again.");
      }
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (phase === "success") {
    return (
      <div className="admin-login">
        <div className="admin-login__card" role="status">
          <Brand />
          <p className="rp-text">Your password has been changed. Sign in with your new password.</p>
          <Link to="/login" className="rp-button">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "invalid") {
    return (
      <div className="admin-login">
        <div className="admin-login__card">
          <Brand />
          <h1 className="admin-login__title rp-title">This link can't be used.</h1>
          <p className="rp-hint rp-hint--first">It may have expired or been used already.</p>
          <p className="rp-hint">Ask a superadmin to send you a new link.</p>
          <Link to="/login" className="rp-button">
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-login">
      <form className="admin-login__card" onSubmit={handleSubmit} noValidate>
        <Brand />
        <h1 className="admin-login__title rp-title">Set a new password</h1>

        {formError ? (
          <p className="admin-login__error rp-form-error" role="alert">
            {formError}
          </p>
        ) : null}

        <label className="admin-login__field rp-field">
          <span>New password</span>
          <input
            type="password"
            name="new-password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            disabled={submitting}
            aria-invalid={nextError ? true : undefined}
            aria-describedby={nextError ? "rp-next-error" : "rp-rules"}
          />
        </label>
        {nextError ? (
          <p id="rp-next-error" className="rp-field-error" role="alert">
            {nextError}
          </p>
        ) : null}
        <p id="rp-rules" className="rp-rules">
          Use at least {ADMIN_PASSWORD_MIN} characters.
        </p>

        <label className="admin-login__field rp-field">
          <span>Confirm new password</span>
          <input
            type="password"
            name="confirm-new-password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={submitting}
            aria-invalid={confirmError ? true : undefined}
            aria-describedby={confirmError ? "rp-confirm-error" : undefined}
          />
        </label>
        {confirmError ? (
          <p id="rp-confirm-error" className="rp-field-error" role="alert">
            {confirmError}
          </p>
        ) : null}

        <button type="submit" className="admin-login__submit" disabled={submitting}>
          {submitting ? "Updating…" : "Update password"}
        </button>
      </form>
    </div>
  );
}
