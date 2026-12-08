// Clubs — Browse. Figma source: "Clubs — Browse — Desktop" (5841:9240) /
// "Clubs — Browse — Mobile" (5841:9306), "Soccernity-MVP" file
// (weZWWqggy9j13eX8bhFgs6), from sprint-2/club-pages-design (PR #142).
// Route: /clubs. Closes the code half of Decision Log #155 — Sprint 2's
// "Club Pages" scope shipped only the one-time onboarding join-picker
// (ClubPickerStep.tsx); this is the persistent, always-reachable version.
//
// Real data only (Build Plan Section 4.4, ClubsService.listClubs):
//   - GET /clubs, cursor-paginated "Load more"          (api/clubs.ts)
//   - each club's Join / Leave button                   (ClubJoinButton)
//
// The search box is a server search over the WHOLE catalogue (R133, Decision Log #662):
// GET /clubs?q= is case and accent insensitive and q must start a word of the official
// name, so "Brighton", "Albion" or "Sao Paulo" find the full club even if it was never in
// a loaded page. Debounced like the Leaderboard's ClubSearch (CLUB_SEARCH_DEBOUNCE_MS),
// the previous request is aborted on every change, each new term starts again from the
// first page, and "Load more" carries the same q. A failed search keeps the list already
// on screen and shows the error with a retry. Empty box = the normal first page.
//
// No-session handling mirrors ProfilePage.tsx / CommunityPage.tsx: a
// visit with no stored access token renders a "log in" prompt and never
// calls the API. GET /clubs is JwtAuthGuard-only (clubs.controller.ts).
//
// NOT here, and deliberately so:
//   - No Navbar entry point. The shared Navbar component has no Clubs
//     slot (Decision Log #156, still open) — that's shared-component work
//     touching every screen, out of this task's scope. These pages are
//     reachable by direct URL and via the Club Picker → Fan Page link
//     path; full in-app discoverability waits on #156.
import { safeImageUrl } from "../lib/safeImageUrl";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { listClubs, ClubsApiError, type ClubSummary } from "../api/clubs";
import { getStoredAccessToken } from "../lib/session";
import ClubJoinButton from "./clubs/ClubJoinButton";
import "./clubs/ClubsPage.css";
import LoadingState from "../components/loading/LoadingState";
import { CLUB_SEARCH_DEBOUNCE_MS } from "./leaderboard/ClubSearch";

type LoadState = "loading" | "loaded" | "error" | "no-session";

function initialFor(name: string): string {
  return name.trim()[0]?.toUpperCase() ?? "?";
}

function metaLine(club: ClubSummary): string {
  const place = [club.league, club.country].filter(Boolean).join(" • ");
  return place || "Independent";
}

function memberLine(count: number): string {
  return `${count.toLocaleString("en-GB")} ${count === 1 ? "member" : "members"}`;
}

export default function ClubsPage() {
  const token = getStoredAccessToken();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  // A new search, or a retry after a failed one.
  const [attempt, setAttempt] = useState(0);
  // True while a search for a changed term is in flight and the previous list is still on screen.
  const [searching, setSearching] = useState(false);
  // The q the list on screen (and its cursor) belongs to; "Load more" must carry the same one.
  const listQ = useRef<string | undefined>(undefined);
  const loadMoreController = useRef<AbortController | null>(null);
  const search = filter.trim();

  useEffect(() => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    // Aborting on every change is what keeps an older answer from replacing a newer one.
    const controller = new AbortController();
    loadMoreController.current?.abort();
    setLoadMoreError(null);
    setLoadingMore(false);
    setSearching(true);
    const q = search || undefined;
    const timer = setTimeout(
      () => {
        listClubs(token, undefined, { q, signal: controller.signal })
          .then((page) => {
            if (controller.signal.aborted) return;
            listQ.current = q;
            setClubs(page.items);
            setCursor(page.nextCursor);
            setLoadState("loaded");
            setSearching(false);
          })
          .catch(() => {
            if (controller.signal.aborted) return;
            // The list already on screen stays; only the error line is added.
            setLoadState("error");
            setSearching(false);
          });
      },
      q ? CLUB_SEARCH_DEBOUNCE_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, search, attempt]);

  async function loadMore() {
    if (!token || !cursor || loadingMore) return;
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await listClubs(token, cursor, { q: listQ.current, signal: controller.signal });
      if (controller.signal.aborted) return;
      setClubs((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadMoreError(err instanceof ClubsApiError ? err.message : "Couldn't load more clubs.");
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  function applyToggle(clubId: string, next: { joined: boolean; memberCount: number }) {
    setClubs((prev) => prev.map((c) => (c.id === clubId ? { ...c, joined: next.joined, memberCount: next.memberCount } : c)));
  }

  if (loadState === "no-session") {
    return (
      <div className="clubs-status" role="status">
        Log in to browse clubs. <Link to="/login">Log in</Link>
      </div>
    );
  }

  return (
    <div className="clubs-page">
      <header className="clubs-page__header">
        <h1 className="clubs-page__title">Clubs</h1>
        <p className="clubs-page__subtitle">
          Browse clubs on Soccernity and follow the ones you support. Join or leave at any time.
        </p>
      </header>

      <div className="clubs-search">
        <span className="clubs-search__icon" aria-hidden="true">
          ⌕
        </span>
        <input
          type="search"
          className="clubs-search__input"
          placeholder="Search clubs by name"
          aria-label="Search clubs by name"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {(loadState === "loading" || (searching && clubs.length === 0 && loadState !== "error")) && (
        <LoadingState variant="section" className="clubs-status" label="Loading clubs…" />
      )}

      {loadState === "error" && (
        <p className="clubs-status clubs-status--error" role="alert">
          Couldn&rsquo;t load clubs. Please try again shortly.{" "}
          <button type="button" className="clubs-load-more" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      )}

      {loadState === "loaded" && !searching && clubs.length === 0 && (
        <p className="clubs-status" role="status">
          {search ? "No clubs match that filter." : "No clubs yet."}
        </p>
      )}

      {clubs.length > 0 && (
        <ul className="clubs-list" aria-busy={searching}>
          {clubs.map((club) => (
            <li key={club.id} className="clubs-card">
              <Link to={`/clubs/${club.id}`} className="clubs-card__link">
                {safeImageUrl(club.logoUrl) ? (
                  <img src={safeImageUrl(club.logoUrl) as string} alt="" className="clubs-card__badge" width={48} height={48} />
                ) : (
                  <span className="clubs-card__badge clubs-card__badge--initial" aria-hidden="true">
                    {initialFor(club.name)}
                  </span>
                )}
                <span className="clubs-card__meta">
                  <span className="clubs-card__name">{club.name}</span>
                  <span className="clubs-card__place">{metaLine(club)}</span>
                  <span className="clubs-card__members">{memberLine(club.memberCount)}</span>
                </span>
              </Link>
              {token && (
                <ClubJoinButton
                  accessToken={token}
                  clubId={club.id}
                  joined={club.joined}
                  onToggled={(next) => applyToggle(club.id, next)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {cursor && loadState === "loaded" && !searching && (
        <button type="button" className="clubs-load-more" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}

      {loadMoreError && (
        <p className="clubs-status clubs-status--error" role="alert">
          {loadMoreError}
        </p>
      )}
    </div>
  );
}
