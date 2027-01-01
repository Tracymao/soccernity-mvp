// Tournaments list -- GET /admin/tournaments (TRN-2A): newest first, paged by the API's cursor. Frames (A32-C):
// populated (8332:264789), empty (8332:265267), loading (8332:265620) and load error (8332:265972) on the page's free
// space; the moderator frame is still 7781:167807 in section "TOURNAMENT (phase 2)". The first three older frames
// (7781:167286, 7781:167425, 7781:167568) are archived. File: Soccernity-MVP (weZWWqggy9j13eX8bhFgs6). Editor and superadmin get "Create tournament";
// a moderator sees the list only (the control is not rendered).
//
// Frame difference: the frames' "Teams" column is the API's `entryCount`, which counts every entry whatever its
// status (submitted, approved, rejected and withdrawn), so the column is headed "Entries".
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import { listTournaments, TOURNAMENT_STATUSES, type TournamentListItem, type TournamentStatus } from "../../api/tournaments";
import { countryName } from "../../lib/countries";
import { ErrorCallout, STATUS_LABELS, StatusPill, formatDay, messageOf, useCanManageTournaments, TournamentTabs } from "./tournamentShared";

const HEADINGS = ["Name", "Country", "Region", "Status", "Start date", "Areas", "Entries"];

export default function TournamentListPage() {
  const canManage = useCanManageTournaments();
  const [status, setStatus] = useState<TournamentStatus | "">("");
  const [items, setItems] = useState<TournamentListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the latest request may write: a slow answer for an old filter is dropped.
  const latest = useRef(0);

  const load = useCallback(
    async (cursor?: string) => {
      const request = ++latest.current;
      setLoading(true);
      setError(null);
      if (!cursor) {
        setItems([]);
        setNextCursor(null);
      }
      try {
        const page = await listTournaments({ status, cursor });
        if (request !== latest.current) return;
        setItems((current) => (cursor ? [...current, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
      } catch (err) {
        if (request !== latest.current) return;
        setError(messageOf(err, "Couldn’t load tournaments."));
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [status],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        <TournamentTabs active="tournaments" />
        <div className="ct-top-row">
          <SectionTitle>All tournaments</SectionTitle>
          {canManage ? (
            <div className="ct-top-actions">
              <Link className="ct-btn ct-btn--primary" to="/tournaments/new">
                Create tournament
              </Link>
            </div>
          ) : null}
        </div>

        <div className="tn-filters">
          <label className="ct-field">
            <span className="ct-field__label">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as TournamentStatus | "")}>
              <option value="">All statuses</option>
              {TOURNAMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error ? (
          <div>
            <ErrorCallout message={error} />
            <button
              type="button"
              className="ct-link ct-link--button"
              onClick={() => void load(items.length > 0 ? (nextCursor ?? undefined) : undefined)}
            >
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <div className="ct-card">
            <h2 className="ct-card__title">{status ? "No tournaments match" : "No tournaments yet"}</h2>
            <p className="ct-note">
              {status ? "Try a different status." : canManage ? "Create one to get started." : "No tournament has been created."}
            </p>
          </div>
        ) : null}

        {items.length > 0 ? (
          <div className="ct-table tn-list" role="table" aria-label="Tournaments">
            <div className="ct-table__row ct-table__row--head" role="row">
              {HEADINGS.map((heading) => (
                <span key={heading} role="columnheader" className={heading === "Areas" || heading === "Entries" ? "tn-num" : undefined}>
                  {heading}
                </span>
              ))}
              <span aria-hidden />
            </div>
            {items.map((item) => (
              <div className="ct-table__row" role="row" key={item.id}>
                <span className="ct-cell--primary" role="cell">
                  {item.name}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {countryName(item.country)}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {item.regionName ?? "—"}
                </span>
                <span role="cell">
                  <StatusPill tournament={item} />
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {formatDay(item.startDate)}
                </span>
                <span className="ct-cell--secondary tn-num" role="cell">
                  {item.areaCount}
                </span>
                <span className="ct-cell--primary tn-num" role="cell">
                  {item.entryCount}
                </span>
                <span role="cell">
                  <Link className="ct-link" to={`/tournaments/${item.id}`} aria-label={`View ${item.name}`}>
                    View ›
                  </Link>
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {loading ? <p className="ct-loading">Loading tournaments…</p> : null}
        {!loading && !error && nextCursor ? (
          <div className="ct-action-row">
            <button type="button" className="ct-btn ct-btn--outline" onClick={() => void load(nextCursor)}>
              Load more
            </button>
          </div>
        ) : null}
        {items.length > 0 ? (
          <p className="ct-note">Newest first. Entries counts every entry, whatever its status.</p>
        ) : null}
      </div>
    </>
  );
}
