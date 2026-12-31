// "Verify your email" prompt (B-125, Decision Log #367/#403 item 15) -- where
// an account whose `nextStep` is `verify_email` lands after register or login,
// and where the Club Picker sends someone whose join was refused with
// `email_verification_required`.
//
// Figma: the Verify Email prompt family 6750:29378 (default), 6750:29429
// (resend sent) and 6750:29480 (rate limited), mobile 6750:29531 / 29582 /
// 29633. The "Resend verification email" control (QA D-08, B-128) posts the
// signed-in account's own email to POST /auth/resend-verification-email. The
// server answers every outcome with the same generic 200, so the "sent"
// message is worded conditionally ("If that email belongs to an account that
// still needs to be verified ..."), exactly as the frame draws it; a 429 from
// the per-IP throttle shows the "too many requests" line.
// The frame's pending-review tags on this page were cleared by the
// founder (R101, Decision Log #539): it is plain-fact wording, implemented as drawn.
//
// W2-A: sign-up now ends here WITHOUT a session (no account exists until the emailed link is used). The sign-up form
// hands over the address it was given as router state (`{ email }`); with it the page shows that address and offers the
// resend, and "I've verified" becomes a sign-in link. A signed-in, not yet verified account (an older sign-up, or a
// sign-in that routes here) still gets the original behaviour.
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { AuthApiError, resendVerificationEmail } from "../api/auth";
import { getUser } from "../api/users";
import { ONBOARDING_ROUTES } from "../lib/onboarding";
import mailIcon from "../assets/icons/verify-prompt-mail.svg";
import { decodeAccessToken, getStoredAccessToken } from "../lib/session";
import { verifyThemeVars } from "./verify-email/verifyEmailThemeVars";
import "../styles/authForm.css";
import "./verify-email/VerifyEmail.css";

const SUPPORT_MAILTO_HREF = "mailto:support@soccernity.com?subject=Email%20verification%20help";

const STEPS = [
  { title: "Open the email from Soccernity", body: "Tap the link inside it. It works on any device." },
  { title: "Can't see it?", body: "Check your spam or junk folder, and that the address above is the one you used." },
  { title: "Link no longer works?", body: "The link may have expired. Use “Resend verification email” below to get a new one, and check your spam or junk folder." },
];

export default function VerifyEmailPromptPage() {
  const location = useLocation();
  const signupEmail = typeof (location.state as { email?: unknown } | null)?.email === "string" ? ((location.state as { email: string }).email) : null;
  const token = getStoredAccessToken();
  const userId = token ? decodeAccessToken(token)?.sub : undefined;
  const [email, setEmail] = useState<string | null>(signupEmail);
  const [alreadyVerified, setAlreadyVerified] = useState(false);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent" | "limited" | "error">("idle");

  useEffect(() => {
    if (!token || !userId || signupEmail) return;
    let cancelled = false;
    getUser(token, userId)
      .then((user) => {
        if (cancelled) return;
        setEmail(user.email);
        setAlreadyVerified(user.verificationStatus === "verified");
      })
      .catch(() => {
        // Not fatal: the prompt still works without echoing the address.
      });
    return () => {
      cancelled = true;
    };
  }, [token, userId, signupEmail]);

  async function handleResend() {
    if (!email) return;
    setResendState("sending");
    try {
      await resendVerificationEmail(email);
      setResendState("sent");
    } catch (err) {
      setResendState(err instanceof AuthApiError && err.status === 429 ? "limited" : "error");
    }
  }

  // The sign-up hand-over wins over a session left behind from earlier: it is the address that was just typed.
  const signedIn = Boolean(token && userId) && !signupEmail;
  if (!signedIn && !signupEmail) return <Navigate to="/login" replace />;
  if (alreadyVerified) return <Navigate to={ONBOARDING_ROUTES.resolve} replace />;

  return (
    <div className="verify-page verify-page--prompt" style={verifyThemeVars} data-testid="verify-email-prompt">
      <div className="verify-page__column">
        <img src={mailIcon} alt="" aria-hidden="true" className="verify-prompt-icon sn-ink-icon" width={88} height={88} />
        <div className="verify-header">
          <h1 className="verify-heading">{signedIn ? "Verify your email to continue" : "Check your email"}</h1>
          <p className="verify-subheading">
            {email ? `We sent a link to ${email}. ` : "We sent you a verification link. "}
            {signedIn
              ? "Once you have opened it you can finish setting up your profile."
              : "Your account is created once you have opened it. Then sign in to continue."}
          </p>
        </div>
        <div className="verify-card">
          <p className="verify-card__title">What to do</p>
          <div className="verify-list">
            {STEPS.map((row, index) => (
              <div className="verify-row" key={row.title}>
                <span className="verify-row__icon" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="verify-row__text">
                  <p className="verify-row__title">{row.title}</p>
                  <p className="verify-row__body">{row.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="verify-actions">
          {signedIn ? (
            <Link to={ONBOARDING_ROUTES.resolve} className="verify-button verify-button--primary">
              I&rsquo;ve verified, continue
            </Link>
          ) : (
            <Link to="/login" className="verify-button verify-button--primary">
              I&rsquo;ve confirmed, sign in
            </Link>
          )}
          <a href={SUPPORT_MAILTO_HREF} className="verify-button verify-button--secondary">
            Contact support
          </a>
        </div>
        {email && (
          <div className="verify-resend">
            <button
              type="button"
              className="verify-link-button"
              onClick={handleResend}
              disabled={resendState === "sending"}
            >
              Resend verification email
            </button>
            {resendState === "sent" && (
              <p className="verify-resend__message" role="status">
                If that email belongs to an account that still needs to be verified, a new verification link has been
                sent.
              </p>
            )}
            {resendState === "limited" && (
              <p className="verify-resend__message" role="alert">
                Too many requests. Please try again in a little while.
              </p>
            )}
            {resendState === "error" && (
              <p className="verify-resend__message" role="alert">
                Couldn&rsquo;t send that just now. Please try again shortly.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
