// Inactive Account -- login-time interstitial. Figma:
//   "Inactive Account"                  1662:2782 / mobile "Community — Inactive Account — Mobile" 5780:8679
//   "Inactive Account — Delete (Confirm)" 6217:14677 / mobile 6215:14657
// "Soccernity-MVP" (weZWWqggy9j13eX8bhFgs6). Route: /account/inactive,
// under AuthChrome -- the logo-only "Top Bar — Soccernity", not the site
// Header. The Figma frames reuse the logged-in navbar as a matter of
// course, but the person is NOT authenticated here (their login was
// rejected), so a logged-in navbar with an avatar/messages cluster would
// be wrong -- the same reasoning the four core auth routes use (Decision
// Log #172). Flagged in this PR's report as a deliberate divergence.
//
// Reached ONLY from LoginPage: a login attempt whose credentials were
// CORRECT but whose account is "deactivated" (AuthService.login returns a
// 401 whose message mentions "deactivated", and only AFTER the password
// verifies -- so the credentials handed here are known-good). LoginPage
// passes the email in react-router's location.state and the password
// through ./inactiveSignIn.ts. The password lives in memory only: this page
// keeps it in component state while it is open, so it goes when the page is
// left or reloaded. A direct visit, a refresh or a return through browser
// history has no password, and this page then redirects to /login, which
// says to sign in again.
//
// "Activate account" -> POST /auth/reactivate-account with the carried
// credentials -> store the returned tokens (exactly as LoginPage does) ->
// "/" (HomePage sends a signed-in visitor on to /community). The Figma
// Inactive frame has no password field precisely because the password is
// already known from the login attempt.
//
// "Delete account" -> the Figma "Delete (Confirm)" sub-step, which
// re-asks for the password as a deliberate friction step for a
// destructive action, then POST /auth/delete-inactive-account
// (unauthenticated; sets pending_deletion + starts the 30-day grace
// clock, the same server path as POST /auth/delete-account). On success
// the account cannot be reactivated from here. The answer says whether
// signing in inside the grace window would cancel the deletion (A33-A;
// not for a child whose guardian has not approved). This page shows the
// matching message, then redirects to /login, which shows the same case.
// The confirm step says nothing about signing in: before the request the
// page cannot know whether that would cancel.
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import {
  AuthApiError,
  completeInactiveDeletion,
  deleteInactiveAccount,
  isTwoFactorChallenge,
  reactivateAccount,
  type LoginResponse,
} from "../api/auth";
import { storeSession } from "../lib/session";
import { routeForNextStep } from "../lib/onboarding";
import { DELETION_SCHEDULED_NOTE, deletionNoteState } from "../lib/deletionNotice";
import TwoFactorCodePrompt from "./twoFactor/TwoFactorCodePrompt";
import { dropSignInPassword, readSignInPassword, SIGN_IN_TO_REACTIVATE } from "./inactiveSignIn";
import "../styles/authForm.css";
import "./account/accountActions.css";

const REDIRECT_DELAY_MS = 2500; // see settings/DeactivateAccountPage.tsx

interface CarriedSignIn {
  email?: string;
}

type Step = "choices" | "delete-confirm" | "deleted";

export default function InactiveAccountPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const carried = (location.state ?? null) as CarriedSignIn | null;
  const email = carried?.email ?? "";
  // Taken into this page's state on arrival; the shared holder is emptied straight after.
  const [loginPassword] = useState(readSignInPassword);
  useEffect(() => dropSignInPassword(), []);

  const [step, setStep] = useState<Step>("choices");
  const [deletePassword, setDeletePassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // From the delete answer: whether signing in would cancel the deletion just asked for.
  const [cancelBySignIn, setCancelBySignIn] = useState(false);
  // B-111: with two-factor on, "Activate account" is answered with a challenge, and the
  // account is only reactivated once POST /auth/login/two-factor accepts a code.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  // B-278: the challenge says a lost-device recovery request is waiting for this account.
  const [recoveryPending, setRecoveryPending] = useState(false);
  // W1-D: the same for "Delete account": with two-factor on, the password step is answered with a challenge and the
  // deletion starts only when a code is accepted (POST /auth/delete-inactive-account/two-factor).
  const [deleteChallengeToken, setDeleteChallengeToken] = useState<string | null>(null);

  useEffect(() => {
    if (step !== "deleted") return;
    const timer = window.setTimeout(
      () => navigate("/login", { state: deletionNoteState(cancelBySignIn) }),
      REDIRECT_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [step, cancelBySignIn, navigate]);

  // No sign-in behind this visit (direct visit / refresh) -- nothing to act with.
  if (!email || !loginPassword) {
    return <Navigate to="/login" replace state={SIGN_IN_TO_REACTIVATE} />;
  }

  function finishActivation(result: LoginResponse) {
    // Same as a login with "Stay signed in" unticked: in-memory access token,
    // session refresh cookie (B-246).
    storeSession(result);
    // B-125: route on the server's onboarding state, like a login.
    navigate(routeForNextStep(result.user.nextStep));
  }

  async function handleActivate() {
    setError(null);
    setBusy(true);
    try {
      const result = await reactivateAccount(email, loginPassword);
      if (isTwoFactorChallenge(result)) {
        setChallengeToken(result.challengeToken);
        setRecoveryPending(result.recoveryPending === true);
        return;
      }
      finishActivation(result);
    } catch (err) {
      setError(
        err instanceof AuthApiError ? err.message : "Couldn't reactivate your account. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!deletePassword) {
      setError("Enter your password to confirm.");
      return;
    }
    setBusy(true);
    try {
      const answer = await deleteInactiveAccount(email, deletePassword);
      setDeletePassword("");
      if (isTwoFactorChallenge(answer)) {
        setDeleteChallengeToken(answer.challengeToken);
        setRecoveryPending(answer.recoveryPending === true);
        return;
      }
      setCancelBySignIn(answer.cancelBySignIn);
      setStep("deleted");
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : "Couldn't process that request.");
    } finally {
      setBusy(false);
    }
  }

  if (deleteChallengeToken) {
    return (
      <TwoFactorCodePrompt
        challengeToken={deleteChallengeToken}
        email={email}
        recoveryPending={recoveryPending}
        complete={completeInactiveDeletion}
        onCompleted={(answer) => {
          setDeleteChallengeToken(null);
          setCancelBySignIn(answer.cancelBySignIn);
          setStep("deleted");
        }}
        onBackToLogin={() => {
          setDeleteChallengeToken(null);
          navigate("/login");
        }}
        onExpired={() => {
          setDeleteChallengeToken(null);
          setError("This step has expired. Select Delete account to try again.");
        }}
      />
    );
  }

  if (challengeToken) {
    return (
      <TwoFactorCodePrompt
        challengeToken={challengeToken}
        email={email}
        recoveryPending={recoveryPending}
        onBackToLogin={() => {
          setChallengeToken(null);
          navigate("/login");
        }}
        onSignedIn={finishActivation}
        onExpired={() => {
          setChallengeToken(null);
          setError("This step has expired. Select Activate account to try again.");
        }}
      />
    );
  }

  return (
    <div className="acct-interstitial">
      <div className="acct-interstitial__inner">
        {step === "choices" && (
          <>
            <h1 className="acct-heading">Hello!</h1>
            <p className="acct-lead">
              Your Soccernity account is currently inactive. You can activate it instantly, or
              permanently delete the account.
            </p>
            {error && (
              <p className="acct-error" role="alert">
                {error}
              </p>
            )}
            <div className="acct-actions">
              <button
                type="button"
                className="acct-btn acct-btn--go"
                onClick={handleActivate}
                disabled={busy}
                aria-busy={busy || undefined}
              >
                {busy ? "Activating…" : "Activate account"}
              </button>
              <button
                type="button"
                className="acct-btn acct-btn--ghost"
                onClick={() => {
                  setError(null);
                  setStep("delete-confirm");
                }}
                disabled={busy}
              >
                Delete account
              </button>
            </div>
          </>
        )}

        {step === "delete-confirm" && (
          <>
            <h1 className="acct-heading">Delete your account?</h1>
            <p className="acct-lead">
              Deleting starts a 30-day grace period. After 30 days, your account and everything in it
              are permanently deleted and can&rsquo;t be recovered.
            </p>
            <form className="acct-field" onSubmit={handleDelete}>
              <label className="acct-label" htmlFor="inactive-delete-password">
                Enter your password to confirm
              </label>
              <input
                id="inactive-delete-password"
                className="acct-input"
                type="password"
                autoComplete="current-password"
                placeholder="Password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                disabled={busy}
              />
              {error && (
                <p className="acct-error" role="alert">
                  {error}
                </p>
              )}
              <div className="acct-actions">
                <button
                  type="button"
                  className="acct-btn acct-btn--ghost"
                  onClick={() => {
                    setError(null);
                    setStep("choices");
                  }}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button type="submit" className="acct-btn acct-btn--primary" disabled={busy} aria-busy={busy || undefined}>
                  {busy ? "Processing…" : "Delete account"}
                </button>
              </div>
            </form>
          </>
        )}

        {step === "deleted" && (
          <p className="acct-success" role="status">
            {cancelBySignIn
              ? "Your request has been received. You have 30 days to sign back in and cancel before your account is permanently deleted. Taking you to the login page…"
              : DELETION_SCHEDULED_NOTE}
          </p>
        )}
      </div>
    </div>
  );
}
