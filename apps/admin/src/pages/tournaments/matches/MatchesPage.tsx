// The Matches tab of one tournament (TRN-4C frames 2a to 2e). GET /admin/tournaments/:id/matches with filters (stage, area, status),
// cursor paging and the disputed count (the badge on the Disputed filter). The coordinator, admin and superadmin work here; the
// shell never draws this route for anyone else, and the API answers an editor or moderator with a 403 that is shown as it comes.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { listMatches, MATCH_STATUSES, type MatchStatus, type StaffMatch } from "../../../api/tournamentMatches";
import type { TournamentDetail } from "../../../api/tournaments";
import { ErrorCallout } from "../tournamentShared";
import { formatZoned } from "../zonedTime";
import FinishTournament from "./FinishTournament";
import { FinishedNotice, MATCH_STATUS_LABELS, MatchStatusPill, SideCell, TournamentFrame, WriteLink, isForbidden, isTournamentFinished, refusalText, roundText, scoreText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

const PAGE = 25;

function MatchesBody({ t, reload }: { t: TournamentDetail; reload: () => void }) {
  const works = useWorksMatches();
  const closed = isTournamentFinished(t);
  // `?status=disputed` is how the Finish panel links to the disputed matches.
  const [params] = useSearchParams();
  const fromLink = params.get("status");
  const [stageId, setStageId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [status, setStatus] = useState<MatchStatus | "">(MATCH_STATUSES.includes(fromLink as MatchStatus) ? (fromLink as MatchStatus) : "");
  const [items, setItems] = useState<StaffMatch[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [disputed, setDisputed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const request = useRef(0);

  const load = useCallback(
    async (cursor?: string) => {
      const mine = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const page = await listMatches(t.id, { stageId, areaId, status, cursor, limit: PAGE });
        if (mine !== request.current) return;
        setItems((prev) => (cursor ? [...prev, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
        setDisputed(page.disputedCount);
      } catch (err) {
        if (mine !== request.current) return;
        setForbidden(isForbidden(err));
        setError(refusalText(err));
      } finally {
        if (mine === request.current) setLoading(false);
      }
    },
    [t.id, stageId, areaId, status],
  );

  useEffect(() => {
    setItems([]);
    void load();
  }, [load]);

  const filtered = stageId !== "" || areaId !== "" || status !== "";

  return (
    <>
      <div className="ct-top-row">
        <SectionTitle>Matches</SectionTitle>
        {works ? (
          <div className="tm-actions">
            <FinishTournament tournament={t} onFinished={reload} />
            <WriteLink closed={closed} className="ct-btn ct-btn--outline" to={`/tournaments/${t.id}/matches/new`}>
              Add a match
            </WriteLink>
            <WriteLink closed={closed} className="ct-btn ct-btn--outline" to={`/tournaments/${t.id}/schedule`}>
              Schedule matches
            </WriteLink>
            <WriteLink closed={closed} className="ct-btn ct-btn--primary" to={`/tournaments/${t.id}/generate`}>
              Generate fixtures
            </WriteLink>
          </div>
        ) : null}
      </div>

      {closed ? <FinishedNotice /> : null}

      <div className="tn-filters">
        <label className="ct-field">
          <span className="ct-field__label">Stage</span>
          <select value={stageId} onChange={(e) => setStageId(e.target.value)}>
            <option value="">All stages</option>
            {t.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="ct-field">
          <span className="ct-field__label">{t.areaLabel}</span>
          <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">All</option>
            {t.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="ct-field">
          <span className="ct-field__label">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as MatchStatus | "")}>
            <option value="">All statuses</option>
            {MATCH_STATUSES.map((s) => (
              <option key={s} value={s}>
                {MATCH_STATUS_LABELS[s]}
                {s === "disputed" && disputed > 0 ? ` (${disputed})` : ""}
              </option>
            ))}
          </select>
        </label>
        {disputed > 0 && status !== "disputed" ? (
          <button type="button" className="ct-btn ct-btn--outline" onClick={() => setStatus("disputed")} data-testid="disputed-badge">
            {disputed} disputed
          </button>
        ) : null}
      </div>

      {error ? (
        <div>
          <ErrorCallout message={error} />
          {!forbidden ? (
            <button type="button" className="ct-link ct-link--button" onClick={() => void load(items.length > 0 ? (nextCursor ?? undefined) : undefined)}>
              Try again
            </button>
          ) : null}
        </div>
      ) : null}

      {loading && items.length === 0 ? <p className="ct-loading">Loading matches…</p> : null}

      {!loading && !error && items.length === 0 ? (
        <div className="ct-card" data-testid="matches-empty">
          <h2 className="ct-card__title">{filtered ? "No matches match" : "No matches yet"}</h2>
          <p className="ct-note">
            {filtered
              ? "Try a different filter."
              : works && !closed
                ? "Generate fixtures from the entries, or add a match by hand."
                : "No match has been set up for this tournament."}
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="ct-table tm-rows" role="table" aria-label="Matches">
          <div className="ct-table__row ct-table__row--head" role="row">
            {["No.", "Home", "Away", "When", "Status", ""].map((h, i) => (
              <span key={i} role="columnheader">
                {h}
              </span>
            ))}
          </div>
          {items.map((m) => (
            <div className="ct-table__row" role="row" key={m.id} data-match={m.id}>
              <span className="ct-cell--secondary tm-num" role="cell">
                {m.matchNumber ?? "–"}
              </span>
              <span role="cell">
                <SideCell side={m.home} />
              </span>
              <span role="cell">
                <SideCell side={m.away} />
                <span className="ct-cell--secondary">{roundText(m)}</span>
              </span>
              <span className="ct-cell--secondary" role="cell">
                {formatZoned(m.scheduledAt, t.timezone)}
                {m.venueName ? <span className="ct-cell--secondary"> · {m.venueName}</span> : null}
                {scoreText(m) ? <span className="tm-score"> {scoreText(m)}</span> : null}
              </span>
              <span role="cell">
                <MatchStatusPill status={m.status} />
              </span>
              <span role="cell">
                <Link className="ct-link" to={`/tournaments/${t.id}/matches/${m.id}`} aria-label={`Open match ${m.matchNumber ?? ""}`}>
                  Open ›
                </Link>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {!loading && !error && nextCursor ? (
        <div className="ct-action-row">
          <button type="button" className="ct-btn ct-btn--outline" onClick={() => void load(nextCursor)}>
            Load more
          </button>
        </div>
      ) : null}
      {items.length > 0 ? <p className="ct-note">Times are in the tournament’s time zone ({t.timezone}).</p> : null}
    </>
  );
}

export default function MatchesPage() {
  return <TournamentFrame active="matches">{(t, reload) => <MatchesBody t={t} reload={reload} />}</TournamentFrame>;
}
