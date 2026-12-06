// A guardian's answer to "may my child play in this tournament for this team?" (TRN-3C). Frames: "Guardian — Approve" ask
// (desktop 7824:173510, mobile 7824:173571), validation errors (7824:173633 / 7824:173706), error saving (7824:173780 /
// 7824:173845), loading (7824:173911 / 7824:173927), link expired or used (7824:173944 / 7824:173961), approved
// (7824:173979 / 7824:173996) and declined (7824:174014 / 7824:174031). Route: /guardian-consent/tournament?token=.
//
// BUILT LIKE THE ROSTER GUARDIAN PAGE (pages/grassroots/GuardianTeamPage.tsx): reached only by the emailed link, no
// account and no sign-in, no Authorization header, the guardian consent page styles. Opening the link CHANGES NOTHING
// (GET /public/tournament-consent only reads); the server records an answer only when a button is pressed (POST approve
// with the emergency contact, or POST decline). An unknown, expired, used or replaced link all get the one "can't be used"
// state, because the server answers them with the same 404.
//
// WHAT THE PAGE SHOWS. The child's username as the API writes it, the tournament and the team, and the statements the API
// sends for what approving means. No date of birth, no age, no real name: no route returns one. The emergency contact is
// typed here by the guardian and sent once; it is never shown back.
//
// Every string a guardian reads carries the pending-legal-review tag and has a row in docs/pending-copy-manifest.md. The
// statements and the server's refusals are the API's words, drawn with the tag after each.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import {
  approveGuardianConsent,
  declineGuardianConsent,
  getGuardianConsent,
  type EmergencyContact,
  type GuardianConsentView,
} from "../../../api/tournamentPlayers";
import { TournamentsApiError } from "../../../api/tournaments";
import "../../../styles/authForm.css";
import "../../guardian-consent/GuardianConsent.css";
import "../../guardian-consent/guardianShared.css";
import "../Roster.css";
import EmergencyContactForm from "./EmergencyContactForm";

type State = "loading" | "ask" | "approved" | "declined" | "dead" | "error";

export default function GuardianTournamentConsentPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<State>("loading");
  const [view, setView] = useState<GuardianConsentView | null>(null);
  const [busy, setBusy] = useState(false);
  // null: no failure. "": the server could not be reached or sent no words, so the frame's sentence shows.
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getGuardianConsent(token)
      .then((next) => {
        if (!active) return;
        setView(next);
        setState("ask");
      })
      .catch((err) => {
        if (active) setState(err instanceof TournamentsApiError && err.status === 404 ? "dead" : "error");
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function answer(work: () => Promise<void>, next: "approved" | "declined") {
    setBusy(true);
    setError(null);
    try {
      await work();
      setState(next);
    } catch (err) {
      if (err instanceof TournamentsApiError && err.status === 404) setState("dead");
      else setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  }

  const failure = error ? <>{error} [COPY PENDING LEGAL REVIEW]</> : <>Couldn’t save your answer. Please try again. [COPY PENDING LEGAL REVIEW]</>;

  return (
    <div className="consent-page guardian roster-guardian">
      <div className="consent-page__column">
        {state === "loading" && (
          <p className="consent-page__subheading" role="status">
            Loading the request… [COPY PENDING LEGAL REVIEW]
          </p>
        )}

        {state === "ask" && view && (
          <>
            <div className="consent-page__header">
              <h1 className="consent-page__heading">
                Can {view.playerName} play in {view.tournamentName}? [COPY PENDING LEGAL REVIEW]
              </h1>
              <p className="consent-page__subheading">
                {view.playerName} has been put forward by {view.teamName} to play in {view.tournamentName}, a grassroots tournament on
                Soccernity. It is up to you to say yes. [COPY PENDING LEGAL REVIEW]
              </p>
            </div>

            <div className="consent-card">
              <h2 className="consent-card__title">If you approve</h2>
              <ul className="tp-bullets">
                {view.statements.map((statement) => (
                  <li key={statement}>{statement} [COPY PENDING LEGAL REVIEW]</li>
                ))}
              </ul>
            </div>

            <EmergencyContactForm
              prompt={<>Who should we call in an emergency while {view.playerName} is playing in this tournament? [COPY PENDING LEGAL REVIEW]</>}
              relationshipLabel="Relationship to your child"
              footnote={<>Nothing changes unless you approve. You can withdraw at any time. [COPY PENDING LEGAL REVIEW]</>}
              submitLabel="Approve"
              busy={busy}
              error={error === null ? null : failure}
              onSubmit={(contact: EmergencyContact) => void answer(() => approveGuardianConsent(token, contact), "approved")}
              secondary={
                <button
                  type="button"
                  className="tp-btn tp-btn--secondary"
                  disabled={busy}
                  onClick={() => void answer(() => declineGuardianConsent(token), "declined")}
                >
                  Decline
                </button>
              }
            />
          </>
        )}

        {state === "approved" && view && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">Thank you. You approved this [COPY PENDING LEGAL REVIEW]</h1>
            <p className="consent-page__subheading" role="status">
              {view.playerName} can play for {view.teamName} in {view.tournamentName}. We’ve emailed you a link in case you want to withdraw
              later. [COPY PENDING LEGAL REVIEW]
            </p>
          </div>
        )}

        {state === "declined" && view && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">You did not approve this [COPY PENDING LEGAL REVIEW]</h1>
            <p className="consent-page__subheading" role="status">
              {view.playerName} will not play in this tournament for this team. Nothing else changes on their account. [COPY PENDING LEGAL
              REVIEW]
            </p>
          </div>
        )}

        {state === "dead" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">This link can’t be used [COPY PENDING LEGAL REVIEW]</h1>
            <p className="consent-page__subheading" role="status">
              This link has expired or has already been used. [COPY PENDING LEGAL REVIEW]
            </p>
          </div>
        )}

        {state === "error" && (
          <p className="consent-status-message consent-status-message--error" role="alert">
            Couldn’t load the request. Please try the link again shortly. [COPY PENDING LEGAL REVIEW]
          </p>
        )}
      </div>
    </div>
  );
}
