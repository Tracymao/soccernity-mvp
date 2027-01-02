// Competitions list -- GET /admin/competitions (R115): newest first, filtered by status and type, paged
// by the API's cursor. Layout follows the Contest's Cycle History table.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import {
  COMPETITION_STATUSES,
  listCompetitions,
  type CompetitionListItem,
  type CompetitionStatus,
  type CompetitionType,
} from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import {
  CompetitionStatusPill,
  ErrorCallout,
  STATUS_LABELS,
  TYPE_LABELS,
  useCanManageCompetitions,
} from "./competitionShared";
import { formatLondon } from "./londonTime";

export default function CompetitionListPage() {
  const canManage = useCanManageCompetitions();
  const [status, setStatus] = useState<CompetitionStatus | "">("");
  const [type, setType] = useState<CompetitionType | "">("");
  const [items, setItems] = useState<CompetitionListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the latest request may write: a slow answer for old filters is dropped.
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
        const page = await listCompetitions({ status, type, cursor });
        if (request !== latest.current) return;
        setItems((current) => (cursor ? [...current, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
      } catch (err) {
        if (request !== latest.current) return;
        setError(err instanceof AdminApiError ? err.message : "Couldn’t load competitions.");
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [status, type],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = status !== "" || type !== "";

  return (
    <>
      <AdminPageHeader title="Competitions" />
      <div className="ct-page">
        <div className="ct-top-row">
          <SectionTitle>All competitions</SectionTitle>
          {canManage ? (
            <div className="ct-top-actions">
              <Link className="ct-btn ct-btn--primary" to="/competitions/new">
                Create competition
              </Link>
            </div>
          ) : null}
        </div>

        <div className="cp-filters">
          <label className="ct-field">
            <span className="ct-field__label">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as CompetitionStatus | "")}>
              <option value="">All statuses</option>
              {COMPETITION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Type</span>
            <select value={type} onChange={(e) => setType(e.target.value as CompetitionType | "")}>
              <option value="">All types</option>
              {(Object.keys(TYPE_LABELS) as CompetitionType[]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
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
            <h2 className="ct-card__title">{filtered ? "No competitions match" : "No competitions yet"}</h2>
            <p className="ct-note">
              {filtered ? "Try a different status or type." : "No competition has been created."}
            </p>
          </div>
        ) : null}

        {items.length > 0 ? (
          <div className="ct-table cp-list" role="table" aria-label="Competitions">
            <div className="ct-table__row ct-table__row--head" role="row">
              {["Name", "Type", "Status", "Opens", "Closes", "Entries"].map((heading) => (
                <span key={heading} role="columnheader">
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
                  {TYPE_LABELS[item.type]}
                </span>
                <span role="cell">
                  <CompetitionStatusPill status={item.status} />
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {formatLondon(item.opensAt)}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {formatLondon(item.closesAt)}
                </span>
                <span className="ct-cell--primary" role="cell">
                  {item.entryCount}
                </span>
                <span role="cell">
                  <Link className="ct-link" to={`/competitions/${item.id}`} aria-label={`View ${item.name}`}>
                    View ›
                  </Link>
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {loading ? <p className="ct-loading">Loading competitions…</p> : null}
        {!loading && !error && nextCursor ? (
          <div className="ct-action-row">
            <button type="button" className="ct-btn ct-btn--outline" onClick={() => void load(nextCursor)}>
              Load more
            </button>
          </div>
        ) : null}
        {items.length > 0 ? <p className="ct-note">Newest first. Times are UK time (Europe/London).</p> : null}
      </div>
    </>
  );
}
