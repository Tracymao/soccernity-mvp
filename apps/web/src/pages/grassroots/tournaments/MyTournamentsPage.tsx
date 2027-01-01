// Grassroots -- My tournaments (TRN-3C). Frames: "Player — My tournaments" populated (desktop 7822:171139, mobile
// 7822:171327), empty (7822:171427 / 7822:171546) and awaiting guardian (7822:171577 / 7822:171700). Route:
// /grassroots/my-tournaments. Signed-in players only.
//
// Real data: GET /users/me/tournament-players. Each card is a tournament the person's team's manager has put them forward
// for, with the API's clearance as a chip and, on every card, the API's `bornOnOrAfter` date in the prominent line.
// THE PAGE NEVER COMPUTES AN AGE OR AN ELIGIBILITY DATE: the line is the API's date, formatted as a day and nothing more.
// No date of birth, no age and no other person's data is on this page.
//
// Every sentence a child may read here carries the pending-legal-review tag and has a row in
// docs/pending-copy-manifest.md. The words under each card follow the clearance: what is still needed, or that the
// person is cleared. A consent that was withdrawn by a guardian has no sentence of its own in the frames, so only the chip
// is drawn for it (the sentence for an adult's own withdrawal is the frame's).
import { Link } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import type { MyTournamentPlayer } from "../../../api/tournamentPlayers";
import { getStoredAccessToken } from "../../../lib/session";
import "../GrassrootsPage.css";
import { ClearanceChip, SignInPrompt, useMyTournamentPlayers } from "./tournamentPlayerShared";
import { formatDay } from "./tournamentShared";

export const myTournamentsPath = "/grassroots/my-tournaments";
export const ageProofPath = (playerId: string) => `${myTournamentsPath}/${encodeURIComponent(playerId)}/age-proof`;
export const consentPath = (playerId: string) => `${myTournamentsPath}/${encodeURIComponent(playerId)}/consent`;

function Card({ player }: { player: MyTournamentPlayer }) {
  const adult = player.consentFrom === "self";
  return (
    <li className="tp-card">
      <div className="tn-card__top">
        <span className="tp-card__text">
          <span className="tn-card__name">{player.tournamentName}</span>
          <span className="tn-meta">{player.teamName}</span>
        </span>
        <ClearanceChip clearance={player.clearance} />
      </div>

      {player.bornOnOrAfter && (
        <p className="tp-born">
          You can play in this tournament if you were born on or after {formatDay(player.bornOnOrAfter)}
        </p>
      )}

      {player.clearance === "awaiting_age_proof" && (
        <p className="tn-meta">We need to check your age proof before you can play.</p>
      )}
      {player.clearance === "awaiting_player_consent" && (
        <p className="tn-meta">You need to say yes to playing in this tournament.</p>
      )}
      {player.clearance === "awaiting_guardian" && (
        <p className="tn-meta">We’ve emailed your guardian. You can play once they say yes.</p>
      )}
      {player.clearance === "cleared" && <p className="tn-meta">You’re cleared to play in this tournament.</p>}
      {player.clearance === "consent_withdrawn" && adult && (
        <p className="tn-meta">
          You withdrew your consent. Ask your team’s manager if you want to play again.
        </p>
      )}

      <div className="tn-actions">
        {player.clearance === "awaiting_age_proof" && (
          <Link to={ageProofPath(player.id)} className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
            Upload your age proof
          </Link>
        )}
        {adult && player.consentNeeded && player.clearance !== "consent_withdrawn" && (
          <Link to={consentPath(player.id)} className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
            Review and say yes
          </Link>
        )}
      </div>
    </li>
  );
}

export default function MyTournamentsPage() {
  const token = getStoredAccessToken();
  const { state, players, retry } = useMyTournamentPlayers(token);

  // CH-H49: the way back to the tournaments list, drawn in every state (signed out, loading, error, empty, loaded).
  const back = (
    <Link to="/grassroots/tournaments" className="tn-back">
      ← Tournaments
    </Link>
  );

  if (!token) {
    return (
      <div className="grassroots-page">
        {back}
        <SignInPrompt pageHeading title="Sign in to see your tournaments" body="Your tournaments show here once you sign in." />
      </div>
    );
  }
  if (state === "loading") {
    return (
      <div className="grassroots-page">
        {back}
        <LoadingState variant="page" label="Loading your tournaments…" />
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="grassroots-page">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load your tournaments. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="grassroots-page">
      {back}
      <header className="tn-head">
        <h1 className="tn-title">My tournaments</h1>
        <p className="tn-meta">The tournaments your team’s manager has put you forward for.</p>
      </header>

      {players.length === 0 ? (
        <div className="grassroots-empty">
          <p className="grassroots-empty__title">No tournaments yet</p>
          <p className="grassroots-empty__body">
            When your team’s manager puts you forward for a tournament, it shows here.
          </p>
        </div>
      ) : (
        <ul className="tp-cards">
          {players.map((player) => (
            <Card key={player.id} player={player} />
          ))}
        </ul>
      )}
    </div>
  );
}
