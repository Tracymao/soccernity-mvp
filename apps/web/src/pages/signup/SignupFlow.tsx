// Step machine for the signup entry flow (Sprint 1, PR F3).
//
// Age Gate (Figma 5108:6626)
//   -> under 18 (Decision Log #8): Guardian Details Capture (5108:6627)
//        -> Register (407:1051)
//   -> 18+: Register (407:1051) directly
//
// B-073: the Age Gate also collects the country, held here and sent on
// Register for every signup (RegisterDto.countryCode). B-075: Guardian
// Details no longer asks for a country.
//
// CH-H45: if the API refuses the typed guardian relationship at registration, Register hands the message back and
// the flow returns to Guardian Details with the values kept, the box focused and marked invalid.
//
// All three steps live under the single /signup route wired by F1
// (src/app/router.tsx: "F3 (age gate + signup)") -- this is deliberate,
// matching how Register (407:1051) has no dedicated Figma screen of its
// own in this flow's numbering and the flow is one continuous signup
// journey, not three separate pages a user could deep-link into
// mid-flow (a mid-flow deep link would have no DOB/guardian state to
// resume from). See Build Plan Section 8.3 for the six-screen safeguarding
// workflow this implements steps 1-2 of (steps 3-6 -- the consent email,
// the guardian's own confirmation screen, and activation -- are backend
// and PR F5's guardian-consent route, not this PR's scope).
import { useEffect, useState } from "react";
import { previewInvitation } from "../../api/invitations";
import { useLinkToken } from "../../lib/useLinkToken";
import AgeGateStep from "./AgeGateStep";
import GuardianDetailsStep from "./GuardianDetailsStep";
import RegisterStep from "./RegisterStep";
import type { AgeGateValues, GuardianDetailsValues } from "./types";

type Step = "age-gate" | "guardian-details" | "register";

const EMPTY_DOB: AgeGateValues = { day: "", month: "", year: "" };
const EMPTY_GUARDIAN: GuardianDetailsValues = { name: "", email: "", relationship: "" };

export default function SignupFlow() {
  const [step, setStep] = useState<Step>("age-gate");
  const [dob, setDob] = useState<AgeGateValues>(EMPTY_DOB);
  const [country, setCountry] = useState("");
  const [age, setAge] = useState(0);
  const [isMinor, setIsMinor] = useState(false);
  const [guardianDetails, setGuardianDetails] = useState<GuardianDetailsValues>(EMPTY_GUARDIAN);
  // CH-H45: the API's refusal of the typed relationship, shown on Guardian details when Register sends the person back.
  const [guardianRefusal, setGuardianRefusal] = useState<string | null>(null);

  // sprint-6/user-invitations: /signup#invite=<token>. A valid link pre-fills the invited address and says so; a link
  // that is not valid says that and leaves the form as it was. The age gate still runs for everyone.
  // TODO(2027-02-15): ?invite= is read only for links already sent.
  const inviteToken = useLinkToken("invite");
  const [invite, setInvite] = useState<{ token: string; email: string | null; notice: string } | null>(null);
  useEffect(() => {
    if (!inviteToken) return;
    let live = true;
    void previewInvitation(inviteToken).then((found) => {
      if (!live) return;
      setInvite(
        found
          ? { token: inviteToken, email: found.email, notice: "You've been invited to join Soccernity." }
          : { token: inviteToken, email: null, notice: "This invitation link has expired. You can still sign up below." },
      );
    });
    return () => {
      live = false;
    };
  }, [inviteToken]);

  switch (step) {
    case "age-gate":
      return (
        <AgeGateStep
          initialValues={dob}
          initialCountry={country}
          // B-073 / Decision Log #394 A4: a below-minimum-age denial followed
          // by "Back to sign up" drops the held date of birth AND country.
          onDenialBack={() => {
            setDob(EMPTY_DOB);
            setCountry("");
          }}
          onContinue={(values, computedAge, minor, selectedCountry) => {
            setDob(values);
            setCountry(selectedCountry);
            setAge(computedAge);
            setIsMinor(minor);
            setStep(minor ? "guardian-details" : "register");
          }}
        />
      );

    case "guardian-details":
      return (
        <GuardianDetailsStep
          dob={dob}
          age={age}
          initialValues={guardianDetails}
          refusalMessage={guardianRefusal}
          onBack={() => {
            setGuardianRefusal(null);
            setStep("age-gate");
          }}
          onContinue={(values) => {
            setGuardianDetails(values);
            setGuardianRefusal(null);
            setStep("register");
          }}
        />
      );

    case "register":
      return (
        <RegisterStep
          dob={dob}
          country={country}
          isMinor={isMinor}
          guardianDetails={isMinor ? guardianDetails : null}
          // key: the register step reads the invited address once, when it mounts.
          key={invite?.email ?? "no-invite"}
          invite={invite}
          onGuardianRefusal={(message) => {
            // CH-H45: the guardian values stay in state; only the message is added.
            setGuardianRefusal(message);
            setStep("guardian-details");
          }}
        />
      );

    default:
      return null;
  }
}
