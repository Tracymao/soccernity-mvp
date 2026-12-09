// Public tournament -- one match (TRN-4D). Frames: "Match, names shown" 7858:184498 desktop / 7858:185964 mobile and
// "Match, names off" 7858:184656 / 7858:186035. Route: /grassroots/tournaments/:id/matches/:matchId. PUBLIC.
//
// Real data: GET /public/tournaments/:id/matches/:matchId. The header card is the two sides, the score (or the slot text),
// the time in the tournament's zone and the place. The Scorers and Team sheets cards are drawn ONLY when the response
// carries them, which the API does only when the tournament shows player names AND the match has a result; with names
// off nothing is drawn for them (no empty card, no sentence about names). A name is a username as the API wrote it.
//
// Differences from the frames, all because the API does not return the data: a team sheet is usernames only, so the
// frame's "#9" shirt numbers are not drawn; a goal with no known scorer is not in the list at all (the API leaves it out,
// the score still counts), so the frame's "Scorer not recorded" row never appears.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { getPublicMatch, type PublicMatchDetail } from "../../../api/tournamentMatches";
import { TournamentsApiError, getPublicTournament } from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import { MatchStatusChip, matchMeta, penaltiesLine, scoreText, sideLabel, walkoverLine } from "./matchShared";
import { kickoffLong, zoneLine } from "./matchTime";
import { tournamentPath } from "./TournamentTabs";
import type { LoadState } from "./tournamentShared";
import "./matches.css";

export default function TournamentMatchPage() {
  const { id = "", matchId = "" } = useParams();
  const [state, setState] = useState<LoadState>("loading");
  const [match, setMatch] = useState<PublicMatchDetail | null>(null);
  // The match answer does not say whether its tournament is finished, so that is read beside it. If that read fails the page
  // still draws, as for a tournament that is not finished (the chip keeps the match's own word).
  const [tournamentFinished, setTournamentFinished] = useState(false);

  useEffect(() => {
    let live = true;
    setState("loading");
    setTournamentFinished(false);
    // The tournament read never fails the page: its answer only decides one word on the chip.
    const tournamentRead = getPublicTournament(id).then((t) => t.status === "finished", () => false);
    Promise.all([getPublicMatch(id, matchId), tournamentRead])
      .then(([m, finished]) => {
        if (!live) return;
        setMatch(m);
        setTournamentFinished(finished);
        setState("loaded");
      })
      .catch((err) => {
        if (live) setState(err instanceof TournamentsApiError && err.status === 404 ? "not-found" : "error");
      });
    return () => {
      live = false;
    };
  }, [id, matchId]);

  const back = (
    <Link to={`${tournamentPath(id)}/fixtures`} className="tn-back">
      ← Fixtures and results
    </Link>
  );

  if (state === "loading") return <LoadingState variant="page" label="Loading match…" />;
  if (state === "not-found") {
    return (
      <div className="grassroots-page">
        {back}
        <div className="grassroots-empty" role="status">
          <p className="grassroots-empty__title">Match not found</p>
          <p className="grassroots-empty__body">This match may not be published yet, or the link may be wrong.</p>
        </div>
      </div>
    );
  }
  if (state === "error" || !match) {
    return (
      <div className="grassroots-page">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this match. Please try again shortly.
        </p>
      </div>
    );
  }

  const when = [kickoffLong(match.scheduledAt, match.timezone) && `${kickoffLong(match.scheduledAt, match.timezone)} ${zoneLine(match.timezone)}`, match.venueName]
    .filter(Boolean)
    .join(" · ");
  const pens = penaltiesLine(match.result);
  const walkover = walkoverLine(match.result, match.home, match.away);
  const teamOf = (side: "home" | "away") => sideLabel(match[side]);

  return (
    <div className="grassroots-page">
      {back}
      <section className="tm-card" aria-label="Match">
        <div className="tm-card__top">
          <span className="tn-meta">{matchMeta(match, true)}</span>
          <MatchStatusChip status={match.status} tournamentFinished={tournamentFinished} />
        </div>
        <h1 className="tm-scoreline">
          <span>{teamOf("home")}</span>
          {match.result && (
            <span className="tm-scoreline__score" aria-label="Score">
              {scoreText(match.result, "home")} – {scoreText(match.result, "away")}
            </span>
          )}
          {!match.result && <span className="tn-meta">v</span>}
          <span>{teamOf("away")}</span>
        </h1>
        {(pens || walkover) && <p className="tm-note-line">{[walkover, pens].filter(Boolean).join(" · ")}</p>}
        {when && <p className="tn-meta">{when}</p>}
      </section>

      {match.scorers && match.scorers.length > 0 && (
        <section className="tm-card" aria-labelledby="tm-scorers-title">
          <h2 className="tn-heading" id="tm-scorers-title">
            Scorers
          </h2>
          <ul className="tm-scorers">
            {match.scorers.map((s, i) => (
              <li key={`${i}-${s.publicName}`}>
                <span className="tm-scorers__minute">{s.minute === null ? "" : `${s.minute}′`}</span>
                <span>
                  {s.publicName}
                  {s.ownGoal ? " (own goal)" : ""}
                </span>
                <span className="tm-scorers__side">{teamOf(s.side)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {match.teamSheets && (match.teamSheets.home.length > 0 || match.teamSheets.away.length > 0) && (
        <section className="tm-card" aria-labelledby="tm-sheets-title">
          <h2 className="tn-heading" id="tm-sheets-title">
            Team sheets
          </h2>
          <div className="tm-sheets">
            {(["home", "away"] as const).map((which) => (
              <div key={which}>
                <h3>{teamOf(which)}</h3>
                <ul className="tm-names">
                  {match.teamSheets?.[which].map((n, i) => (
                    <li key={`${i}-${n.publicName}`}>{n.publicName}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="tm-note-line">Players are shown by username only.</p>
        </section>
      )}
    </div>
  );
}
