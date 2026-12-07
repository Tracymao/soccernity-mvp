// Grassroots -- Tournaments list. Frames: "1 Tournaments list" populated (desktop 7775:161944, mobile 7775:162089)
// and empty (7775:162142 / 7775:162261), section "TOURNAMENT (phase 2)", "Soccernity-MVP"
// (weZWWqggy9j13eX8bhFgs6). Route: /grassroots/tournaments. PUBLIC: no sign-in, no token sent.
//
// Real data (TRN-2A): GET /public/tournaments (api/tournaments.ts). Open, running and finished tournaments only;
// a draft or cancelled one is never listed.
//
// Frame differences, all because the public list does not carry the data (decision logged in TRN-2C): the frames'
// "3 areas . 12 teams" part of each row is not shown (the list has no counts and no plural of the area label).
//
// "Show more" (TRN-2D3, frames: more 7808:168667 / 7808:168843, loading 7808:168923 / 7808:169099, error 7808:169179 /
// 7808:169356, end 7808:169437 / 7808:169612): the list asks for 24 and reads the next 24 with the `nextCursor` the
// API answered (TRN-2D1). The rows already shown stay while the next page loads or fails; the end line shows only
// after at least one Show more.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { getStoredAccessToken } from "../../../lib/session";
import { listPublicTournaments, type PublicTournament } from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import {
  ShowMore,
  StatusPill,
  TOURNAMENTS_PAGE_SIZE,
  placeLine,
  useShowMore,
  whenLine,
  type LoadState,
} from "./tournamentShared";

export default function TournamentsListPage() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<PublicTournament[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const more = useShowMore();
  const { reset } = more;

  const load = useCallback(async () => {
    reset();
    setLoadState("loading");
    try {
      const page = await listPublicTournaments({ limit: TOURNAMENTS_PAGE_SIZE });
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, [reset]);

  const showMore = () => {
    if (!nextCursor || more.state === "loading") return;
    void more.run(
      () => listPublicTournaments({ limit: TOURNAMENTS_PAGE_SIZE, cursor: nextCursor }),
      (page) => {
        setItems((current) => [...current, ...page.items]);
        setNextCursor(page.nextCursor);
      },
    );
  };

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="grassroots-page">
      <Link to="/grassroots" className="tn-back">
        ← Grassroots
      </Link>
      <header className="grassroots-page__header">
        <h1 className="grassroots-page__title">Tournaments</h1>
        <p className="grassroots-page__subtitle">See each tournament, its areas and the teams taking part.</p>
        {/* TRN-3C: the way in to a player's own tournaments. Only a signed-in visitor can have any. */}
        {getStoredAccessToken() && (
          <div>
            <Link to="/grassroots/my-tournaments" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline">
              My tournaments
            </Link>
          </div>
        )}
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
        <>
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
          <ShowMore
            hasMore={nextCursor !== null}
            state={more.state}
            shownMore={more.shownMore}
            onShowMore={showMore}
            errorText="We couldn’t load more tournaments."
            endText="That’s all the tournaments."
          />
        </>
      )}
    </div>
  );
}
