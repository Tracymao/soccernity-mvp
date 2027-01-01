// Register -- Figma node 407:1051 ("Register"), the pre-existing screen
// this PR's brief says not to modify. Reached by both branches: directly
// from the Age Gate for 18+ users, or after Guardian Details Capture for
// under-18 users (Build Plan Section 8.3 step 2 -- guardian details are
// captured "before account creation completes", and account creation is
// this screen). The date of birth is NOT editable here (Decision Log #367,
// B-074): Age Gate collected it, and Register shows it as a read-only value
// (Figma 407:1051 "Date of Birth" row) with no date picker. The country the
// Age Gate collected is sent for every signup. No social sign-in buttons of any kind
// (Decision Log #479): Register offers only the platform's own form.
//
// W2-A: asking to sign up creates no account and starts no session. The API answers 202 (the same whether or not
// the address already has an account) and emails a confirmation link; this screen then shows the "check your email"
// page with the address the person typed. The account exists once the link is used, and the person signs in after that
// (the sign-in page routes on `nextStep`: create profile, then the Club Picker, or the restricted-pending page).
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import SignupSplitScreen from "./SignupSplitScreen";
import { lightAuthThemeVars } from "./authThemeVars";
import { toIsoDate } from "./age";
import { registerUser, AuthApiError } from "../../api/auth";
import type { RegisterRequest } from "../../api/auth";
import { isValidEmail } from "../../lib/email";
import { ONBOARDING_ROUTES } from "../../lib/onboarding";
import illustration from "../../assets/signup/register-illustration.svg";
import type { AgeGateValues, GuardianDetailsValues } from "./types";
import { findRelationshipOtherRefusal, relationshipRequestFields } from "./guardianRelationshipOther";
import "./SignupSplitScreen.css";

interface RegisterStepProps {
  dob: AgeGateValues;
  country: string;
  isMinor: boolean;
  guardianDetails: GuardianDetailsValues | null;
  /** sprint-6/user-invitations: token from the invitation link, the address it was sent to, and a notice line. */
  invite?: { token: string; email: string | null; notice: string } | null;
  // CH-H45: called when the API refuses the typed guardian relationship ("Other" text), with the API's own
  // message. SignupFlow returns to Guardian details with the values kept. Without it, the message stays here.
  // eslint-disable-next-line no-unused-vars -- named param in a function-type signature.
  onGuardianRefusal?: (message: string) => void;
}

export default function RegisterStep({ dob, country, isMinor, guardianDetails, invite, onGuardianRefusal }: RegisterStepProps) {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState(invite?.email ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!firstName.trim() || !lastName.trim()) {
      setError("Enter your full name.");
      return;
    }
    if (!isValidEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    const payload: RegisterRequest = {
      email: email.trim(),
      password,
      displayName: `${firstName.trim()} ${lastName.trim()}`,
      dateOfBirth: toIsoDate(dob),
      // Self-declared at the Age Gate, sent for every registrant (B-073).
      countryCode: country,
      ...(invite?.token && invite.email ? { inviteToken: invite.token } : {}),
      ...(isMinor && guardianDetails
        ? {
            guardian: {
              name: guardianDetails.name.trim(),
              email: guardianDetails.email.trim(),
              // Non-empty, validated on GuardianDetailsStep before this
              // step is reachable at all.
              ...relationshipRequestFields(
                guardianDetails.relationship as Exclude<GuardianDetailsValues["relationship"], "">,
                guardianDetails.relationshipOther ?? "",
              ),
            },
          }
        : {}),
    };

    setError(null);
    setSubmitting(true);
    try {
      await registerUser(payload);
      // The "check your email" page needs no session. It is given the address the person typed so it can show it and
      // offer a resend (router state: kept across a refresh, not in the address bar).
      navigate(ONBOARDING_ROUTES.verifyEmail, { state: { email: payload.email } });
    } catch (err) {
      // CH-H45: a refusal of the typed relationship is about a field on the previous screen: send the person back
      // to it. Exact whole-message match against the API's four refusals, only for a minor who typed "Other".
      const refusal =
        err instanceof AuthApiError && err.status === 400 && onGuardianRefusal && isMinor && guardianDetails?.relationship === "Other"
          ? findRelationshipOtherRefusal(err.messages)
          : null;
      if (refusal !== null && onGuardianRefusal) {
        onGuardianRefusal(refusal);
        return;
      }
      setError(err instanceof AuthApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const rightPanel = <img src={illustration} alt="" width={720} height={900} className="signup-split__illustration" />;

  return (
    <SignupSplitScreen variant="light" themeVars={lightAuthThemeVars} rightPanel={rightPanel}>
      <h1 className="signup-split__heading">Register</h1>
      <p className="signup-split__subheading">Create your Soccernity account.</p>
      {invite ? (
        <p className="signup-split__subheading" role="status">
          {invite.notice}
        </p>
      ) : null}

      <form className="signup-form" onSubmit={handleSubmit} noValidate>
        <div className="signup-form__group">
          <span className="signup-form__label" id="register-name-label">
            Full Name
          </span>
          <div className="signup-form__row" role="group" aria-labelledby="register-name-label">
            <input
              className="signup-form__input"
              placeholder="First Name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              aria-label="First name"
              autoComplete="given-name"
            />
            <input
              className="signup-form__input"
              placeholder="Last Name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              aria-label="Last name"
              autoComplete="family-name"
            />
          </div>
        </div>

        <div className="signup-form__group">
          <label className="signup-form__label" htmlFor="register-email">
            Email
          </label>
          <input
            id="register-email"
            className="signup-form__input"
            type="email"
            placeholder="example@website.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
          />
        </div>

        <div className="signup-form__group">
          <label className="signup-form__label" htmlFor="register-password">
            Password
          </label>
          <input
            id="register-password"
            className="signup-form__input"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            aria-describedby="register-password-hint"
          />
          <p className="signup-form__hint" id="register-password-hint">
            Use at least 8 characters.
          </p>
        </div>

        <div className="signup-form__group">
          <label className="signup-form__label" htmlFor="register-dob">
            Date of Birth
          </label>
          <input
            id="register-dob"
            className="signup-form__input"
            value={`${dob.day.padStart(2, "0")} / ${dob.month.padStart(2, "0")} / ${dob.year}`}
            readOnly
            aria-readonly="true"
          />
          {/* Figma tag (6627:22258) cleared by the founder (R101, Decision Log #539) -- plain-fact wording. */}
          <p className="signup-form__hint">
            Set when you signed up and cannot be changed here.
          </p>
        </div>

        {error && (
          <p className="signup-form-error" role="alert">
            {error}
          </p>
        )}

        {/* /terms and /privacy render the draft legal copy (with its own
            "not approved" banner). Open in a new tab so the form isn't lost. */}
        <p className="signup-form__fineprint">
          By creating an account, you agree to our <a className="signup-form__accent-text" href="/terms" target="_blank" rel="noopener noreferrer">Terms</a> and have
          read and acknowledge the <a className="signup-form__accent-text" href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
        </p>

        <button type="submit" className="signup-button" disabled={submitting} aria-busy={submitting || undefined}>
          {submitting ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="signup-split__footer">
        Already have an account? <Link to="/login">Log in.</Link>
      </p>
    </SignupSplitScreen>
  );
}
