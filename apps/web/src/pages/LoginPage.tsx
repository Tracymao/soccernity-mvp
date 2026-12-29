// Login screen -- Sprint 1, PR F2.
//
// Figma source: "Soccernity-MVP" (key weZWWqggy9j13eX8bhFgs6), page
// "Soccernity" (0:1), frame "Login" (node 407:844).
//
// Design-token note (flag for human review): the Figma frame itself uses
// raw hex colours (`#4F46E5` indigo for the primary button/links/focus
// state, `#F3F4F6`/`#4b5563` neutrals) rather than the "Soccernity Theme"
// Figma Variables (packages/shared/src/tokens) that figma-design-system
// produced in Sprint D. Sprint D's own retouch log
// (docs/sprint-d-design-tokens-report.md Section 4) does not list this
// frame among the screens it touched, and indigo isn't a derivation of
// either brand colour -- it would violate CLAUDE.md's "exactly two brand
// colours" rule if carried through as-is. This build therefore keeps the
// frame's layout, copy and structure, but maps the indigo CTA/link colour
// onto the existing `--sn-brand-navy` / `--sn-brand-green` tokens instead
// (navy for the primary button, matching Header's existing Login CTA;
// green for links, matching Header's active-nav-link colour) rather than
// hardcoding a third brand colour. A human should confirm this mapping
// against Sprint D's intent, or send this frame back through
// figma-design-system for a proper retouch pass.
//
// Layout note -- DECISION LOG #172, resolved: this and the three other
// core auth screens (/signup, /forgot-password, /reset-password) do NOT
// render under the full site Header. The founder confirmed they get the
// simple logo-only "Top Bar -- Soccernity" instead -- the same bar the
// Figma Guardian Consent, Verify Email and Club Picker frames already
// draw. The full Header's content-icon nav and logged-in/out auth
// cluster are noise on a pre-session screen, and it duplicated the
// wordmark / showed a "Login" affordance while already on /login. These
// four routes are now children of AuthChrome (src/layout/AuthChrome.tsx),
// not AppShell, in src/app/router.tsx. This screen stays a responsive
// two-column layout that sizes itself against the 90px Top Bar; it does
// not repeat the Top Bar's wordmark.
import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { AuthApiError, isTwoFactorChallenge, login, type LoginResponse } from "../api/auth";
import { storeSession } from "../lib/session";
import { ONBOARDING_ROUTES, routeForNextStep } from "../lib/onboarding";
import { safeReturnTo } from "../lib/returnTo";
import { setDeletionCancelledNotice } from "../lib/deletionCancelledNotice";
import { deletionNote } from "../lib/deletionNotice";
import TwoFactorCodePrompt from "./twoFactor/TwoFactorCodePrompt";
import { holdSignInPassword } from "./inactiveSignIn";
import loginHero from "../assets/illustrations/login-hero.svg";
import "../styles/authForm.css";
import "./LoginPage.css";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // signInToReactivate: set by InactiveAccountPage when it was opened without a sign-in attempt behind it (a
  // reload, a direct visit). deletionRequested: set when a delete request has just been made; cancelBySignIn then
  // says whether signing in would cancel it.
  const arrival = useLocation().state as {
    signInToReactivate?: boolean;
    deletionRequested?: boolean;
    cancelBySignIn?: boolean;
  } | null;
  const signInToReactivate = Boolean(arrival?.signInToReactivate);
  const deletionRequested = Boolean(arrival?.deletionRequested);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [staySignedIn, setStaySignedIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // B-087: an account with two-factor on is answered with a challenge instead of tokens.
  // It lives in component state only and is dropped the moment the code step ends.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  // B-278: the challenge says a lost-device recovery request is waiting for this account.
  const [recoveryPending, setRecoveryPending] = useState(false);

  function finishSignIn(result: LoginResponse) {
    // B-246: the access token goes into memory; the refresh token is the
    // httpOnly cookie the API just set. `staySignedIn` was sent with the
    // request -- true makes that cookie persistent, otherwise it is a
    // session cookie.
    storeSession(result);
    // A33-A: the sign-in that cancelled a deletion wait shows one "Welcome back" banner on the next screen; any other
    // sign-in makes sure none is left over.
    setDeletionCancelledNotice(result.deletionCancelled === true);

    // B-125 (Decision Log #367, #394 A6, #404 item 12): route on the server's onboarding
    // state instead of a blanket "/". A restricted-pending minor lands on
    // the Restricted Pending page on EVERY login (never /community), an
    // unverified account on the verify prompt, an incomplete profile on
    // Create Profile.
    const base = routeForNextStep(result.user.nextStep);

    // Decision Log #571 (code-only): a visitor sent here from the search prompt goes back to their
    // search. Only an allow-listed value (see lib/returnTo.ts) is ever used, and only when the
    // account is fully onboarded: a minor awaiting consent, an unverified account or an incomplete
    // profile always goes to its onboarding page first. Both sign-in paths (password and the
    // two-factor code step) end here, so both behave the same.
    const returnTo = safeReturnTo(searchParams.get("returnTo"));
    navigate(returnTo !== null && base === ONBOARDING_ROUTES.home ? returnTo : base);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError("Enter both your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      // NOT WIRED TO A LIVE ENDPOINT YET -- see src/api/auth.ts. This call
      // is real, but `POST /auth/login` (PR B3) has not merged as of this
      // PR, so it is expected to fail until that lands.
      const result = await login({ email: email.trim(), password, staySignedIn });

      if (isTwoFactorChallenge(result)) {
        // No session yet. Forget the password -- the code step does not need it -- and ask
        // for the code. (The email stays, so a person sent back here does not retype it.)
        setPassword("");
        setChallengeToken(result.challengeToken);
        setRecoveryPending(result.recoveryPending === true);
        return;
      }
      finishSignIn(result);
    } catch (error) {
      // A deactivated account (credentials were correct -- see
      // src/api/auth.ts's login()). Hand the known-good email + password
      // to the Inactive Account interstitial so "Activate account" there
      // can call POST /auth/reactivate-account without re-prompting. The
      // email travels in router state; the password never does (see
      // ./inactiveSignIn.ts).
      if (error instanceof AuthApiError && error.code === "account_deactivated") {
        holdSignInPassword(password);
        navigate("/account/inactive", { state: { email: email.trim() } });
        return;
      }
      setFormError(
        error instanceof AuthApiError
          ? error.message
          : "Something went wrong signing you in. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (challengeToken) {
    return (
      <TwoFactorCodePrompt
        challengeToken={challengeToken}
        email={email.trim()}
        recoveryPending={recoveryPending}
        onSignedIn={finishSignIn}
        onExpired={() => {
          setChallengeToken(null);
          setFormError("Your sign-in expired. Please log in again.");
        }}
        onBackToLogin={() => {
          setChallengeToken(null);
          setFormError(null);
        }}
      />
    );
  }

  return (
    <div className="sn-login">
      <div className="sn-login__panel">
        <h1 className="sn-login__title">Welcome Back</h1>
        <p className="sn-login__subtitle">
          Enter your email address and password to log in to Soccernity.
        </p>

        {deletionRequested && (
          <p className="sn-login__notice" role="status">
            {deletionNote(arrival?.cancelBySignIn === true)}
          </p>
        )}

        {signInToReactivate && (
          <p className="sn-login__notice" role="status">
            Sign in again to reactivate your account.
          </p>
        )}

        <form className="sn-login__form" onSubmit={handleSubmit} noValidate>
          <div className="sn-login__group">
            <label className="sn-login__label" htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="example@website.com"
              className="sn-login__input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="sn-login__group">
            <div className="sn-login__label-row">
              <label className="sn-login__label" htmlFor="login-password">
                Password
              </label>
              <Link className="sn-login__link" to="/forgot-password">
                Forgot Password?
              </Link>
            </div>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••••••••••••"
              className="sn-login__input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <label className="sn-login__remember">
            <span className="sn-login__check">
              <input
                type="checkbox"
                checked={staySignedIn}
                onChange={(event) => setStaySignedIn(event.target.checked)}
                disabled={submitting}
              />
              <svg className="sn-login__check-tick" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            Stay signed in.
          </label>

          {formError && (
            <p className="sn-login__error" role="alert">
              {formError}
            </p>
          )}

          <button type="submit" className="sn-login__submit" disabled={submitting} aria-busy={submitting || undefined}>
            {submitting ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="sn-login__footer">
          Don&rsquo;t have an account? <Link to="/signup">Create one here.</Link>
        </p>
      </div>

      <div className="sn-login__hero" aria-hidden="true">
        {/* The file's own size, so the page keeps the picture's room before it arrives and does not move. */}
        <img src={loginHero} alt="" width={720} height={900} className="sn-login__hero-image" loading="lazy" />
      </div>
    </div>
  );
}
