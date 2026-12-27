// A guardian withdrawing an approval they gave (TRN-3C, TRN-3D3). Frames: "Guardian — Withdraw" ready with tournament, team and
// player (desktop 7843:180743, mobile 7843:180797), loading (7843:180851 / 7843:180867), already withdrawn (7843:180883 /
// 7843:180900), dead link (7843:180917 / 7843:180934) and withdrawn, result (7843:180951 / 7843:180968).
// Route: /guardian-consent/tournament/withdraw?token=. No account and no sign-in, no Authorization header.
//
// OPENING THE LINK CHANGES NOTHING. On load the page READS the link (GET /public/tournament-consent/withdraw, TRN-3D1)
// to name the tournament, the team and the child's public username; that route only reads. ONLY THE BUTTON withdraws (POST).
// The link is read like the guardian consent page reads its own: `useLinkToken` (the fragment, or ?token= for links already sent), passed back untouched.
//
// THE TOKEN. It is a credential. The page reads it once from the link (the fragment, or ?token=), keeps it in state, removes it from
// the address bar, and sends it in the two API calls (the X-Consent-Token header on the read, the body on the write), and nowhere else:
// not in localStorage or sessionStorage, not in analytics, not in the page title, not in the text of the page. (`Cache-Control:
// no-store` is the API's job; the request is also made with `cache: "no-store"`.)
//
// THE STATES. loading; ready (the three facts, what withdrawing does, the button); done; dead (an unknown, used, replaced or
// already-withdrawn link on OPEN: the read route answers one 404 for all of them and cannot say "already withdrawn", so the
// page says "can't be used"); and already withdrawn (a press that is answered 404 after the read worked: the approval was
// withdrawn in the meantime, which is the only way that happens, so the page says so and that nothing more is needed here).
//
// WHERE THE API DIFFERS FROM THE FRAMES. The child's name is the API's `playerName`, drawn as it comes. The read route has no
// way to say "already withdrawn" on open (Decision Log #786), so that frame is reached only after a press; on open it is the
// dead-link frame, whose sentence covers a link that "has already been used".
//
// Guardian strings carry no pending-legal-review tag (the founder removed them on 2026-12-06).
import { useEffect, useState } from "react";
import { useLinkToken } from "../../../lib/useLinkToken";
import { getGuardianWithdraw, withdrawGuardianConsent, type GuardianWithdrawView } from "../../../api/tournamentPlayers";
import { TournamentsApiError } from "../../../api/tournaments";
import "../../../styles/authForm.css";
import "../../guardian-consent/GuardianConsent.css";
import "../../guardian-consent/guardianShared.css";
import "../Roster.css";
import ResendWithdrawLink from "./ResendWithdrawLink";
import "./tournaments.css";

type State = "loading" | "ready" | "done" | "already" | "dead" | "error";

export default function GuardianTournamentWithdrawPage() {
  // The token is in the link's fragment (new emails) or ?token= (links already sent); it is read once and removed from the address bar.
  const token = useLinkToken();
  const [state, setState] = useState<State>("loading");
  const [view, setView] = useState<GuardianWithdrawView | null>(null);
  const [busy, setBusy] = useState(false);
  // null: no failure. "": the server could not be reached or sent no words, so the page's own sentence shows.
  const [error, setError] = useState<string | null>(null);

  // Opening the link: a read, never a write.
  useEffect(() => {
    let active = true;
    setState("loading");
    getGuardianWithdraw(token)
      .then((next) => {
        if (!active) return;
        setView(next);
        setState("ready");
      })
      .catch((err) => {
        if (active) setState(err instanceof TournamentsApiError && err.status === 404 ? "dead" : "error");
      });
    return () => {
      active = false;
    };
  }, [token]);

  // Only this runs the withdrawal.
  async function withdraw() {
    setBusy(true);
    setError(null);
    try {
      await withdrawGuardianConsent(token);
      setState("done");
    } catch (err) {
      if (err instanceof TournamentsApiError && err.status === 404) setState("already");
      else setError(err instanceof Error ? err.message : "");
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

        {state === "ready" && view && (
          <>
            <div className="consent-page__header">
              <h1 className="consent-page__heading">Withdraw your approval?</h1>
              <p className="consent-page__subheading">You gave your approval for this player to take part in the tournament below.</p>
            </div>
            <dl className="tp-facts" aria-label="What you are withdrawing">
              <div className="tp-facts__row">
                <dt>Tournament</dt>
                <dd>{view.tournamentName}</dd>
              </div>
              <div className="tp-facts__row">
                <dt>Team</dt>
                <dd>{view.teamName}</dd>
              </div>
              <div className="tp-facts__row">
                <dt>Player</dt>
                <dd>{view.playerName}</dd>
              </div>
            </dl>
            <p className="consent-page__subheading">
              If you withdraw, {view.playerName}’s name comes down from the tournament pages straight away and the emergency contact you
              gave is deleted. Results stay as “player withdrawn”.
            </p>
            <div className="tp-actions">
              <button type="button" className="tp-btn tp-btn--green" disabled={busy || token === ""} onClick={() => void withdraw()}>
                {busy ? "Withdrawing…" : "Withdraw approval"}
              </button>
            </div>
            {error !== null && (
              <p className="tn-error" role="alert">
                {error ? <>{error}</> : <>Couldn’t save your answer. Please try again.</>}
              </p>
            )}
            <p className="tp-footnote">Opening this page changes nothing. Your approval is withdrawn only when you press the button.</p>
          </>
        )}

        {state === "done" && view && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">{view.playerName} has been withdrawn</h1>
            <p className="consent-page__subheading" role="status">
              Their name has come down from the tournament pages. We’ve emailed you to confirm.
            </p>
          </div>
        )}

        {state === "already" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">Consent was already withdrawn.</h1>
            <p className="consent-page__subheading" role="status">
              There is nothing more to do here.
            </p>
          </div>
        )}

        {state === "dead" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">This link can’t be used</h1>
            <p className="consent-page__subheading" role="status">
              This link has expired or has already been used.
            </p>
            <ResendWithdrawLink token={token} />
          </div>
        )}

        {state === "error" && (
          <p className="consent-status-message consent-status-message--error" role="alert">
            Couldn’t load the request. Please try the link again shortly.
          </p>
        )}
      </div>
    </div>
  );
}
