// Grassroots -- an adult player's own consent (TRN-3C). Frames: "Player — Adult consent" ask (desktop 7824:172816, mobile
// 7824:172977), approved (7824:173050 / 7824:173171), withdraw confirmation (7824:173204 / 7824:173328) and withdrawn
// (7824:173364 / 7824:173481). Route: /grassroots/my-tournaments/:playerId/consent. Signed-in adult players only.
//
// Real data: GET /users/me/tournament-players (whether consent is needed, and the API's own list of what saying yes
// means: `consentStatements`), POST .../consent (the emergency contact the player types) and POST .../withdraw-consent.
// Which screen shows is the API's call, not the page's: `consentNeeded`, `consentFrom` and `clearance` decide it. A minor
// has no route to do any of this, so a registration whose consent is a guardian's is sent back to My tournaments.
//
// The frames draw a Decline button beside Approve. The API has no route for an adult to decline (only consent and
// withdraw), so there is none here: nothing changes unless the player approves, and the back link leaves the page.
//
// Every string a child may read carries the pending-legal-review tag and has a row in docs/pending-copy-manifest.md. The
// statements are the API's, drawn one per line with the tag after each.
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import { giveAdultConsent, withdrawAdultConsent, type EmergencyContact } from "../../../api/tournamentPlayers";
import { getStoredAccessToken } from "../../../lib/session";
import "../GrassrootsPage.css";
import EmergencyContactForm from "./EmergencyContactForm";
import { SignInPrompt, useMyTournamentPlayers } from "./tournamentPlayerShared";
import { myTournamentsPath } from "./MyTournamentsPage";
import { messageOf } from "./tournamentShared";

type Step = "view" | "confirm-withdraw" | "withdrawn";

export default function AdultConsentPage() {
  const { playerId = "" } = useParams();
  const token = getStoredAccessToken();
  const { state, players, reload, retry } = useMyTournamentPlayers(token);
  const [step, setStep] = useState<Step>("view");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = (
    <Link to={myTournamentsPath} className="tn-back">
      ← My tournaments
    </Link>
  );

  if (!token) {
    return (
      <div className="grassroots-form">
        {back}
        <SignInPrompt title="Sign in to say yes" body="Only you can say yes to playing. Sign in to carry on." />
      </div>
    );
  }
  if (state === "loading") return <LoadingState variant="page" label="Loading…" />;
  if (state === "error") {
    return (
      <div className="grassroots-form">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this page. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const player = players.find((p) => p.id === playerId);
  // Not theirs, a guardian's to answer, or no longer in play: nothing to do here.
  if (!player || player.consentFrom !== "self" || player.clearance === "removed" || player.clearance === "not_eligible") {
    return <Navigate to={myTournamentsPath} replace />;
  }

  const withdrawn = step === "withdrawn" || player.clearance === "consent_withdrawn";

  async function approve(contact: EmergencyContact) {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await giveAdultConsent(token, playerId, contact);
      await reload();
    } catch (err) {
      setError(messageOf(err, ""));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await withdrawAdultConsent(token, playerId);
      setStep("withdrawn");
      await reload();
    } catch (err) {
      setError(messageOf(err, ""));
      setStep("view");
    } finally {
      setBusy(false);
    }
  }

  // The server's own words when it answered, the frame's sentence when it did not (an empty message).
  const failure = error ? <>{error} [COPY PENDING LEGAL REVIEW]</> : <>Couldn’t save your answer. Please try again. [COPY PENDING LEGAL REVIEW]</>;

  if (withdrawn) {
    return (
      <div className="grassroots-form">
        {back}
        <header className="grassroots-form__header">
          <h1 className="grassroots-form__title">You’ve withdrawn your consent [COPY PENDING LEGAL REVIEW]</h1>
          <p className="grassroots-form__lede" role="status">
            Your username has come down from this tournament’s pages. Ask your team’s manager if you want to play again. [COPY PENDING
            LEGAL REVIEW]
          </p>
        </header>
      </div>
    );
  }

  if (!player.consentNeeded) {
    return (
      <div className="grassroots-form">
        {back}
        <header className="grassroots-form__header">
          <h1 className="grassroots-form__title">You said yes to playing in {player.tournamentName} [COPY PENDING LEGAL REVIEW]</h1>
        </header>
        <section className="tp-card tp-card--static">
          {step === "confirm-withdraw" ? (
            <>
              <h2 className="tn-heading">Withdraw your consent? [COPY PENDING LEGAL REVIEW]</h2>
              <p className="tn-meta">
                Your username comes down from this tournament’s pages straight away, and the emergency contact you gave is deleted. Results
                stay as “player withdrawn”. [COPY PENDING LEGAL REVIEW]
              </p>
              <div className="tp-actions">
                <button type="button" className="tp-btn tp-btn--primary" disabled={busy} onClick={() => void withdraw()}>
                  {busy ? "Withdrawing…" : "Yes, withdraw my consent"}
                </button>
                <button type="button" className="tp-btn tp-btn--secondary" disabled={busy} onClick={() => setStep("view")}>
                  Keep
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="tn-meta">
                You can withdraw at any time. Your name comes down straight away, and results stay as “player withdrawn”. [COPY PENDING LEGAL
                REVIEW]
              </p>
              <div>
                <button type="button" className="tp-btn tp-btn--secondary" onClick={() => setStep("confirm-withdraw")}>
                  Withdraw my consent
                </button>
              </div>
            </>
          )}
        </section>
        {error !== null && (
          <p className="tn-error" role="alert">
            {failure}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grassroots-form">
      {back}
      <header className="grassroots-form__header">
        <h1 className="grassroots-form__title">Say yes to playing in {player.tournamentName} [COPY PENDING LEGAL REVIEW]</h1>
        <p className="grassroots-form__lede">
          {player.teamName} has put you forward to play in {player.tournamentName}, a grassroots tournament on Soccernity. It is up to you to
          say yes. [COPY PENDING LEGAL REVIEW]
        </p>
      </header>

      <section className="tp-card tp-card--static" aria-labelledby="tp-yes-title">
        <h2 className="tn-heading" id="tp-yes-title">
          If you say yes
        </h2>
        <ul className="tp-bullets">
          {player.consentStatements.map((statement) => (
            <li key={statement}>{statement} [COPY PENDING LEGAL REVIEW]</li>
          ))}
        </ul>
      </section>

      <EmergencyContactForm
        prompt={<>Who should we call in an emergency while you are playing in this tournament? [COPY PENDING LEGAL REVIEW]</>}
        relationshipLabel="Relationship to you"
        footnote={<>Nothing changes unless you approve. You can withdraw at any time. [COPY PENDING LEGAL REVIEW]</>}
        submitLabel="Approve"
        busy={busy}
        error={error === null ? null : failure}
        onSubmit={(contact) => void approve(contact)}
      />
    </div>
  );
}
