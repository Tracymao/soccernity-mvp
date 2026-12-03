// CH-H35: a guardian's answer to "may my child be listed on this team?". Reached only by the emailed link; no
// account. Reuses the guardian consent page styles. Loading the page changes nothing; only a button press does.
// An expired, used or unknown link all get the one "no longer works" state, because the server answers them alike.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { GrassrootsApiError } from "../../api/grassroots";
import {
  decideGuardianRosterRequest,
  getGuardianRosterRequest,
  type GuardianRosterView,
} from "../../api/grassrootsRoster";
import "../guardian-consent/GuardianConsent.css";
import "../guardian-consent/guardianShared.css";
import "./Roster.css";

type State = "loading" | "ask" | "approved" | "declined" | "dead" | "error";

export default function GuardianTeamPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<State>("loading");
  const [view, setView] = useState<GuardianRosterView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getGuardianRosterRequest(token)
      .then((next) => {
        if (!active) return;
        setView(next);
        setState("ask");
      })
      .catch((err) => {
        if (active) setState(err instanceof GrassrootsApiError && err.status === 404 ? "dead" : "error");
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function decide(decision: "approve" | "cancel") {
    setBusy(true);
    setError(null);
    try {
      setState((await decideGuardianRosterRequest(token, decision)).status);
    } catch (err) {
      if (err instanceof GrassrootsApiError && err.status === 404) setState("dead");
      else setError((err instanceof Error && err.message) || "Couldn't save your answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="consent-page guardian roster-guardian">
      <div className="consent-page__column">
        {state === "loading" && (
          <p className="consent-page__subheading" role="status">
            Loading the request…
          </p>
        )}
        {state === "ask" && view && (
          <>
            <div className="consent-page__header">
              <h1 className="consent-page__heading">
                Can {view.childName} join {view.teamName}? [COPY PENDING LEGAL REVIEW]
              </h1>
              <p className="consent-page__subheading">
                {view.childName} has asked to play for {view.teamName} ({view.teamCity}), a grassroots team run by{" "}
                {view.organiserName}. The organiser has said yes. [COPY PENDING LEGAL REVIEW]
              </p>
            </div>
            <div className="consent-card">
              <h2 className="consent-card__title">What the player list shows</h2>
              <p className="consent-page__subheading">
                Their username, profile picture and playing position if they add one. Anyone signed in to Soccernity
                can see the list. It never shows their age, real name, email address or your details. [COPY PENDING
                LEGAL REVIEW]
              </p>
            </div>
            <p className="consent-page__subheading">
              Nothing changes unless you approve. They can leave the team at any time. [COPY PENDING LEGAL REVIEW]
            </p>
            <div className="consent-actions">
              <button
                type="button"
                className="consent-button consent-button--primary"
                disabled={busy}
                onClick={() => decide("approve")}
              >
                Approve
              </button>
              <button
                type="button"
                className="consent-button consent-button--secondary"
                disabled={busy}
                onClick={() => decide("cancel")}
              >
                I didn&rsquo;t expect this
              </button>
            </div>
          </>
        )}
        {state === "approved" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">Thank you. You approved this</h1>
            <p className="consent-page__subheading" role="status">
              They are now on the team&rsquo;s player list. [COPY PENDING LEGAL REVIEW]
            </p>
          </div>
        )}
        {state === "declined" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">The request has been cancelled</h1>
            <p className="consent-page__subheading" role="status">
              They have not been added to the team. Nothing else changes on the account. [COPY PENDING LEGAL REVIEW]
            </p>
          </div>
        )}
        {state === "dead" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">This link no longer works</h1>
            <p className="consent-page__subheading" role="status">
              It has expired or has already been used. If a request is still open, your child can send you a new email
              from the team page. [COPY PENDING LEGAL REVIEW]
            </p>
          </div>
        )}
        {state === "error" && (
          <p className="consent-status-message consent-status-message--error" role="alert">
            Couldn&rsquo;t load the request. Please try the link again shortly.
          </p>
        )}
        {error && (
          <p className="consent-status-message consent-status-message--error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
