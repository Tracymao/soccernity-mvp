// A guardian withdrawing an approval they gave (TRN-3C). Frames: "Guardian — Withdraw" confirm (desktop 7824:174049, mobile
// 7824:174069), done (7824:174090 / 7824:174107) and link expired or used (7824:174125 / 7824:174142). Route:
// /guardian-consent/tournament/withdraw?token=. No account and no sign-in, no Authorization header.
//
// OPENING THE LINK CHANGES NOTHING: the page makes no request on load. Only the button POSTs (public/tournament-consent
// withdraw). The withdraw link does not expire, and a second press (or a link for a player already withdrawn) gets the same
// 404 as any dead link, shown as the one "can't be used" state.
//
// WHERE THE API DIFFERS FROM THE FRAMES. The frames name the child and the tournament ("Withdraw kai_9 from Riverside
// Community Cup?"). The API has no read route for the withdraw token (only the withdraw POST, which answers
// `{status: "withdrawn"}`), so the page cannot know either name without inventing a lookup. It says "your child" and "this
// tournament" instead, and nothing about who or where. Recorded in the Decision Log.
//
// Every string a guardian reads carries the pending-legal-review tag and has a row in docs/pending-copy-manifest.md.
import { useState } from "react";
import { useSearchParams } from "react-router";
import { withdrawGuardianConsent } from "../../../api/tournamentPlayers";
import { TournamentsApiError } from "../../../api/tournaments";
import "../../../styles/authForm.css";
import "../../guardian-consent/GuardianConsent.css";
import "../../guardian-consent/guardianShared.css";
import "../Roster.css";

type State = "confirm" | "done" | "dead";

export default function GuardianTournamentWithdrawPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<State>("confirm");
  const [busy, setBusy] = useState(false);
  // null: no failure. "": the server could not be reached or sent no words, so the page's own sentence shows.
  const [error, setError] = useState<string | null>(null);

  async function withdraw() {
    setBusy(true);
    setError(null);
    try {
      await withdrawGuardianConsent(token);
      setState("done");
    } catch (err) {
      if (err instanceof TournamentsApiError && err.status === 404) setState("dead");
      else setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="consent-page guardian roster-guardian">
      <div className="consent-page__column">
        {state === "confirm" && (
          <>
            <div className="consent-page__header">
              <h1 className="consent-page__heading">Withdraw your child from this tournament? [COPY PENDING LEGAL REVIEW]</h1>
              <p className="consent-page__subheading">
                If you withdraw, your child’s name comes down from the tournament pages straight away and the emergency contact you gave is
                deleted. Results stay as “player withdrawn”. [COPY PENDING LEGAL REVIEW]
              </p>
            </div>
            <div className="tp-actions">
              <button type="button" className="tp-btn tp-btn--primary" disabled={busy || token === ""} onClick={() => void withdraw()}>
                {busy ? "Withdrawing…" : "Withdraw"}
              </button>
            </div>
            {error !== null && (
              <p className="tn-error" role="alert">
                {error ? <>{error} [COPY PENDING LEGAL REVIEW]</> : <>Couldn’t save your answer. Please try again. [COPY PENDING LEGAL REVIEW]</>}
              </p>
            )}
          </>
        )}

        {state === "done" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">Your child has been withdrawn [COPY PENDING LEGAL REVIEW]</h1>
            <p className="consent-page__subheading" role="status">
              Their name has come down from the tournament pages. We’ve emailed you to confirm. [COPY PENDING LEGAL REVIEW]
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
      </div>
    </div>
  );
}
