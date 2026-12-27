// Past contests -- the ended months, newest first (CH-H53, Decision Log #862; docs/contest-spec.md section 12).
// Fed by GET /contest/cycles. Names only (public name, no club) and no counts of any kind. Login required, like the
// Contest page: a visit with no session shows a "log in" prompt and calls nothing.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { listPastContests, type PastContestSummary } from "../../api/contest";
import LoadingState from "../../components/loading/LoadingState";
import { getStoredAccessToken } from "../../lib/session";
import { monthLabel, ordinalPlace } from "./contestTime";
import WinnerRow from "./WinnerRow";
import "./ContestPage.css";
import "./PastContests.css";

type LoadState = "loading" | "loaded" | "error" | "no-session";

export default function PastContestsPage() {
  const token = getStoredAccessToken();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<PastContestSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [moreFailed, setMoreFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    try {
      const page = await listPastContests(token);
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    if (!token || !nextCursor) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await listPastContests(token, { cursor: nextCursor });
      setItems((current) => [...current, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="contest-status" role="status">
        Log in to see past contests. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return <LoadingState variant="page" className="contest-status" label="Loading past contests…" />;
  }

  if (loadState === "error") {
    return (
      <div className="contest-status contest-status--error" role="alert">
        Couldn&rsquo;t load past contests. Please try again shortly.
      </div>
    );
  }

  return (
    <div className="contest-page">
      <Link to="/contest" className="contest-back">
        &larr; Contest
      </Link>

      <header className="contest-hero">
        <h1 className="contest-hero__title">Past contests</h1>
      </header>

      {items.length === 0 ? (
        <p className="contest-status" role="status">
          No past contests yet.
        </p>
      ) : (
        <ul className="past-contests" aria-label="Past contests">
          {items.map((item) => (
            <li key={item.id} className="contest-section past-contests__item">
              <h2 className="contest-section__title">{monthLabel(item.monthKey)}</h2>
              {item.outcome === "winners" ? (
                <ul className="contest-winners">
                  {item.topThree.map((s) => (
                    <WinnerRow
                      key={s.userId}
                      name={s.publicName}
                      label={`${ordinalPlace(s.position)} · Monthly winner`}
                      to={`/users/${s.userId}`}
                      pictureUrl={s.picture?.url}
                    />
                  ))}
                </ul>
              ) : (
                <p className="contest-section__body">No winner this month.</p>
              )}
              <p className="contest-footnote">
                <Link to={`/contest/past/${item.id}`} aria-label={`See ${monthLabel(item.monthKey)}`}>
                  See the month &rsaquo;
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}

      {nextCursor && (
        <div className="past-contests__more">
          {moreFailed && (
            <p className="contest-status contest-status--error" role="alert">
              Couldn&rsquo;t load more. Please try again.
            </p>
          )}
          <button type="button" className="contest-cta" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Show earlier months"}
          </button>
        </div>
      )}
    </div>
  );
}
