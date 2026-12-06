// Grassroots -- Tournaments list. Frames: "1 Tournaments list" populated (desktop 7775:161944, mobile 7775:162089)
// and empty (7775:162142 / 7775:162261), section "TOURNAMENT (phase 2)", "Soccernity-MVP"
// (weZWWqggy9j13eX8bhFgs6). Route: /grassroots/tournaments. PUBLIC: no sign-in, no token sent.
//
// Real data (TRN-2A): GET /public/tournaments (api/tournaments.ts). Open, running and finished tournaments only;
// a draft or cancelled one is never listed.
//
// Frame differences, all because the public list does not carry the data (decision logged in TRN-2C): the frames'
// "3 areas . 12 teams" part of each row is not shown (the list has no counts and no plural of the area label).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { listPublicTournaments, type PublicTournament } from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import { StatusPill, placeLine, whenLine, type LoadState } from "./tournamentShared";

export default function TournamentsListPage() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<PublicTournament[]>([]);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      setItems(await listPublicTournaments());
      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="grassroots-page">
      <header className="grassroots-page__header">
        <h1 className="grassroots-page__title">Tournaments</h1>
        <p className="grassroots-page__subtitle">See each tournament, its areas and the teams taking part.</p>
      </header>

      {loadState === "loading" && (
        <LoadingState variant="section" className="grassroots-status" label="Loading tournaments…" />
      )}

      {loadState === "error" && (
        <div className="tn-stack">
          <p className="grassroots-status grassroots-status--error" role="alert">
            Couldn&rsquo;t load tournaments. Please try again shortly.
          </p>
          <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={load}>
            Try again
          </button>
        </div>
      )}

      {loadState === "loaded" && items.length === 0 && (
        <div className="grassroots-empty">
          <p className="grassroots-empty__title">No tournaments yet</p>
          <p className="grassroots-empty__body">A tournament shows here once it is open for teams to enter.</p>
        </div>
      )}

      {loadState === "loaded" && items.length > 0 && (
        <ul className="grassroots-list">
          {items.map((t) => (
            <li key={t.id}>
              <Link to={`/grassroots/tournaments/${t.id}`} className="tn-card">
                <span className="tn-card__top">
                  <span className="tn-card__name">{t.name}</span>
                  <StatusPill tournament={t} />
                </span>
                <span className="tn-meta">{placeLine(t)}</span>
                {whenLine(t) && <span className="tn-meta">{whenLine(t)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
