import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { getFollowRequests, UsersApiError, type FollowRequestItem } from "../../api/users";
import PersonAvatar from "../../components/DefaultAvatar/PersonAvatar";
import { getStoredAccessToken } from "../../lib/session";
import FollowRequestActions from "./FollowRequestActions";
import "./FollowRequestsPage.css";

// /follow-requests: the adults who asked to follow an account under 18, with Approve and Decline for each. Reached
// from the follow-request notification and from the follower area of the account's own profile. Newest first.
export default function FollowRequestsPage() {
  const token = getStoredAccessToken();
  const [items, setItems] = useState<FollowRequestItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "loaded" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setState("error");
      return;
    }
    setState("loading");
    try {
      const page = await getFollowRequests(token);
      setItems(page.items);
      setCursor(page.nextCursor);
      setState("loaded");
    } catch {
      setState("error");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    if (!token || !cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await getFollowRequests(token, cursor);
      setItems((previous) => [...previous, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setMoreError(err instanceof UsersApiError ? err.message : "Couldn't load more requests.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <main className="follow-requests">
      <h1 className="follow-requests__title">Follow requests</h1>
      <p className="follow-requests__intro">
        These people asked to follow you. Someone you approve can see your posts as a follower. Someone you decline is not told.
      </p>
      {state === "loading" && <p role="status">Loading…</p>}
      {state === "error" && (
        <p role="alert">
          Couldn&rsquo;t load your follow requests. <button type="button" onClick={() => void load()}>Try again</button>
        </p>
      )}
      {state === "loaded" && items.length === 0 && <p>You have no follow requests waiting.</p>}
      {state === "loaded" && items.length > 0 && token && (
        <ul className="follow-requests__list">
          {items.map((item) => (
            <li className="follow-requests__row" key={item.id}>
              <Link to={`/users/${item.requester.id}`} className="follow-requests__who">
                <span className="follow-requests__avatar" aria-hidden="true">
                  <PersonAvatar url={item.requester.picture?.url} />
                </span>
                <span className="follow-requests__name">{item.requester.publicName}</span>
              </Link>
              <FollowRequestActions accessToken={token} requestId={item.id} requesterName={item.requester.publicName} />
            </li>
          ))}
        </ul>
      )}
      {moreError && <p role="alert">{moreError}</p>}
      {state === "loaded" && cursor && (
        <button type="button" className="roster-button" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </main>
  );
}
