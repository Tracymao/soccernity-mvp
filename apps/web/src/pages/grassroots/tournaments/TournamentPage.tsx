// Grassroots -- Tournament page. Frames: "2 Tournament page" in six states (open small 7776:162201, open large with the
// start date to be confirmed 7776:162401, registration closed 7776:162716, running 7776:162916, finished 7777:162717,
// cancelled 7777:162917) and the many-areas pair with search (7777:163117) and no match (7777:163541), each with its
// mobile twin, section "TOURNAMENT (phase 2)". Route: /grassroots/tournaments/:id. PUBLIC.
//
// Real data: GET /public/tournaments/:id (name, place, status, start date, stages, areas with approved-team counts).
// The area label is the tournament's own word. The search box appears only above SEARCH_ABOVE areas (the frames'
// 24), and filters by name on the client.
//
// Differences from the frames, all because the API does not return the data: a stage card has no "Per area .
// Knockout" line (the public read carries a stage's name and status only), and a cancelled tournament answers 404
// like one that does not exist, so the "cancelled" frame is never reached from here (it shows "not found").
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import { TournamentTabs } from "./TournamentTabs";
import {
  NotFound,
  StatusPill,
  lowerLabel,
  placeLine,
  stateNote,
  teamCountLabel,
  usePublicTournament,
  whenLine,
} from "./tournamentShared";

// The frames put a search box above a long list of areas. 24 is the point where the frames start showing it.
export const SEARCH_ABOVE = 24;

const STAGE_STATUS_TEXT = { pending: null, running: "Running", finished: "Finished" } as const;

export default function TournamentPage() {
  const { id } = useParams();
  const { state, tournament, reload } = usePublicTournament(id);
  const [query, setQuery] = useState("");

  const areas = useMemo(() => {
    const all = tournament?.areas ?? [];
    const needle = query.trim().toLowerCase();
    return needle ? all.filter((a) => a.name.toLowerCase().includes(needle)) : all;
  }, [tournament, query]);

  const back = (
    <Link to="/grassroots/tournaments" className="tn-back">
      ← Tournaments
    </Link>
  );

  if (state === "loading") return <LoadingState variant="page" label="Loading tournament…" />;
  if (state === "not-found") return <div className="grassroots-page">{back}<NotFound back={null} /></div>;
  if (state === "error" || !tournament) {
    return (
      <div className="grassroots-page">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this tournament. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }

  const label = lowerLabel(tournament.areaLabel);
  const when = whenLine(tournament);

  return (
    <div className="grassroots-page">
      {back}
      <header className="tn-head">
        <h1 className="tn-title">{tournament.name}</h1>
        <StatusPill tournament={tournament} />
        <p className="tn-meta">{placeLine(tournament)}</p>
        {when && <p className="tn-meta">{when}</p>}
      </header>

      <TournamentTabs tournament={tournament} />

      <p className="tn-note">{stateNote(tournament)}</p>

      <section className="tn-stack" aria-labelledby="tn-stages-title">
        <h2 className="tn-heading" id="tn-stages-title">
          Stages
        </h2>
        {tournament.stages.length === 0 ? (
          <p className="tn-meta">No stages have been added yet.</p>
        ) : (
          <ol className="tn-stages">
            {tournament.stages.map((stage, index) => (
              <li className="tn-stage" key={`${index}-${stage.name}`}>
                <span className="tn-stage__number" aria-hidden="true">
                  {index + 1}
                </span>
                <span>
                  <span className="tn-stage__name">{stage.name}</span>
                  {STAGE_STATUS_TEXT[stage.status] && (
                    <span className="tn-stage__sub">{STAGE_STATUS_TEXT[stage.status]}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="tn-stack" aria-labelledby="tn-areas-title">
        <h2 className="tn-heading" id="tn-areas-title">
          Teams by {label}
        </h2>
        {tournament.areas.length > SEARCH_ABOVE && (
          <div className="tn-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Search by name"
              aria-label={`Search ${label} by name`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
        {tournament.areas.length === 0 ? (
          <p className="tn-meta">Nothing has been added here yet.</p>
        ) : areas.length === 0 ? (
          <p className="tn-meta" role="status">
            No {label} matches &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : (
          <ul className="tn-areas">
            {areas.map((area) => (
              <li key={area.id}>
                <Link to={`/grassroots/tournaments/${tournament.id}/areas/${area.id}`} className="tn-area">
                  <span className="tn-area__name">{area.name}</span>
                  <span className="tn-area__count">{teamCountLabel(area.approvedTeamCount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
