// Community — Search & Trending. Figma source: desktop "Search page with
// trending topics" (2876:4628), mobile "Community — Search & Trending —
// Mobile" (5780:8581), "Soccernity-MVP" file (weZWWqggy9j13eX8bhFgs6).
// Route: /search.
//
// SCOPE OF THIS PR: only the search field + filter chip tabs are built
// here, wired to the real GET /search (Build Plan Section 4.7,
// api/search.ts — resolves Decision Log #139's parked people-search need
// for NewConversationPage.tsx too, see that file's own updated header
// comment). Built desktop-only side cards: right-rail "Trends for you"
// (search/TrendsForYou.tsx, public GET /trending), left-rail "Trending
// News" (search/TrendingNewsPanel.tsx, GET /articles) and right-rail
// "Fixtures" (search/FixturesPanel.tsx, GET /sports/fixtures), and left-rail
// "Suggested" people (search/SuggestedPeoplePanel.tsx, GET /users/suggested,
// Follow via POST /users/:id/follow) and the "Videos from Leaderboard" carousel
// (search/VideosCarousel.tsx, GET /posts/feed filtered to video posts, views via
// POST /posts/:id/view); the mobile frame has none of these
// sidebars, so they are not mounted (and never fetch) on mobile. The "For you"
// personalised feed content shown under the chips on both Figma frames is
// likewise not
// built here — no endpoint backs it, and it wasn't part of this task's
// scope either — so the results area shows either real search results or
// a plain "search above" prompt, never a fake feed.
//
// LOGIN REQUIRED, same family as CommunityPage.tsx / BanterPage.tsx —
// Decision Log #152's site-wide login-gating for the Community/Bants
// pillar. Both Figma frames confirm this: the mobile frame is built
// against `header 4 — mobile` (the logged-in Navbar variant) exclusively,
// with no logged-out counterpart anywhere in the file. GET /search itself
// is open to everyone (search.controller.ts) — the gate here is about which
// SCREEN a logged-out visitor may reach, not what the API requires. The
// search calls below carry the signed-in session (api/search.ts).
//
// Filter chips (mobile: For you/Trending/News; desktop: For you/Trending/
// News/Sport) GENUINELY DIFFER between the two frames — not reconciled
// into one shared set. They are visual-only in this PR: clicking one
// changes which chip is highlighted, but doesn't change what's shown
// below, since none of the four tabs' own content (a personalised feed,
// a trending-posts feed, a news feed, a sport feed) is wired yet. A
// future PR can make them drive real content once that content exists.
//
// Desktop search field — a disclosed departure from the literal Figma
// node. The frame's own top search-field node (2896:4714) is leftover,
// stale composer content cloned from the Community Home Feed template
// before this page was repurposed: an avatar plus a `brand/navy`-filled
// box with `color/text/secondary` "What's happening?" placeholder text —
// navy-on-navy, genuinely illegible (confirmed via a live screenshot, not
// assumed). Reproducing that verbatim would ship a broken, unreadable
// search field. Built instead to match the MOBILE frame's own real
// search-field treatment (green-tint background, "Search players, clubs,
// posts…" placeholder, no avatar), scaled up for the desktop column width
// — the same fix the mobile build session for this page already applied
// to its own copy of this node (see CLAUDE.md's Decision Log #132 entry:
// "composer row → search field").
import { safeImageUrl } from "../lib/safeImageUrl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { buildLoginLink } from "../lib/returnTo";
import {
  searchAll,
  searchUsers,
  searchClubs,
  searchPosts,
  SearchApiError,
  type SearchAllResult,
  type SearchClubResult,
  type SearchScope,
} from "../api/search";
import { getStoredAccessToken, decodeAccessToken } from "../lib/session";
import { useIsMobile } from "../layout/useIsMobile";
import TrendsForYou from "./search/TrendsForYou";
import TrendingNewsPanel from "./search/TrendingNewsPanel";
import FixturesPanel from "./search/FixturesPanel";
import SuggestedPeoplePanel from "./search/SuggestedPeoplePanel";
import VideosCarousel from "./search/VideosCarousel";
import "./search/SearchTrendingPage.css";
import LoadingState from "../components/loading/LoadingState";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";

type SearchState = "idle" | "loading" | "loaded" | "error";

type FilterChip = "for-you" | "trending" | "news" | "sport";

const MOBILE_FILTERS: FilterChip[] = ["for-you", "trending", "news"];
const DESKTOP_FILTERS: FilterChip[] = ["for-you", "trending", "news", "sport"];

const FILTER_LABELS: Record<FilterChip, string> = {
  "for-you": "For you",
  trending: "Trending",
  news: "News",
  sport: "Sport",
};

function clubPlace(club: SearchClubResult): string {
  const place = [club.league, club.country].filter(Boolean).join(" • ");
  return place || "Independent";
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.round((Date.now() - then) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function SearchTrendingPage() {
  const token = getStoredAccessToken();
  const decoded = token ? decodeAccessToken(token) : null;
  const isMobile = useIsMobile();

  const [activeFilter, setActiveFilter] = useState<FilterChip>("for-you");

  // Decision Log #568 (code-only): the page reads and writes the `q` URL parameter so the header
  // search box (and a shared link) can open a search.
  const [searchParams, setSearchParams] = useSearchParams();
  // Decision Log #571 (code-only): the logged-out prompt sends the visitor to log in and back here.
  const location = useLocation();
  const urlQuery = searchParams.get("q") ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);
  const [activeQuery, setActiveQuery] = useState("");
  // The last query this page itself ran; lets the URL -> input effect ignore our own URL writes.
  const lastRunRef = useRef("");
  const [searchState, setSearchState] = useState<SearchState>("idle");
  const [results, setResults] = useState<SearchAllResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState<Record<SearchScope, boolean>>({
    users: false,
    clubs: false,
    posts: false,
  });

  // `retry` is a "Try again" press on the search error: the same search with no loading state, so the error
  // stays until it succeeds.
  const runSearch = useCallback(async (raw: string, retry = false) => {
    const trimmed = raw.trim();
    lastRunRef.current = trimmed;
    setActiveQuery(trimmed);
    // Keep the URL in step (replace, no history entry); drop q when there is no usable query.
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const wanted = trimmed.length >= 2 ? trimmed : null;
        if (next.get("q") === wanted) return prev;
        if (wanted === null) next.delete("q");
        else next.set("q", wanted);
        return next;
      },
      { replace: true },
    );
    // Mirrors the server's own minimum (SearchQueryDto / normalizeQuery,
    // 2 chars after trim) — skip the call entirely rather than let every
    // one- or zero-character keystroke round-trip a guaranteed 400.
    if (trimmed.length < 2) {
      setSearchState("idle");
      setResults(null);
      setSearchError(null);
      return;
    }
    if (!retry) {
      setSearchState("loading");
      setSearchError(null);
    }
    try {
      const page = await searchAll(trimmed);
      setResults(page);
      setSearchError(null);
      setSearchState("loaded");
    } catch (err) {
      setSearchError(err instanceof SearchApiError ? err.message : "Couldn't search right now.");
      setSearchState("error");
    }
  }, [setSearchParams]);

  // A new q in the URL that this page did not write (a search from the header box) fills the field;
  // the debounced effect below then runs the search.
  useEffect(() => {
    if (urlQuery.trim() !== lastRunRef.current && urlQuery.trim() !== queryInput.trim()) {
      setQueryInput(urlQuery);
    }
    // Only a change of the URL value should trigger this, not typing.
  }, [urlQuery]);

  // Debounced re-query as the user types (300ms — a real server round
  // trip, not a local filter, same "stop typing then search" feel
  // GrassrootsPage.tsx's own city filter and BanterPage.tsx's own room
  // search already use).
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signedIn = Boolean(token && decoded);
  useEffect(() => {
    // Logged out: the page only shows its log-in prompt, so no search call is made (Decision Log #568).
    if (!signedIn) return;
    if (queryInput.trim() === activeQuery) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(queryInput), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [queryInput, activeQuery, runSearch, signedIn]);

  const [retrying, setRetrying] = useState(false);
  async function retrySearch() {
    if (retrying) return;
    setRetrying(true);
    try {
      await runSearch(activeQuery, true);
    } finally {
      setRetrying(false);
    }
  }

  async function loadMoreUsers() {
    if (!results?.users.nextCursor || loadingMore.users) return;
    setLoadingMore((prev) => ({ ...prev, users: true }));
    try {
      const page = await searchUsers(activeQuery, results.users.nextCursor);
      setResults((prev) => (prev ? { ...prev, users: { items: [...prev.users.items, ...page.items], nextCursor: page.nextCursor } } : prev));
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setLoadingMore((prev) => ({ ...prev, users: false }));
    }
  }

  async function loadMoreClubs() {
    if (!results?.clubs.nextCursor || loadingMore.clubs) return;
    setLoadingMore((prev) => ({ ...prev, clubs: true }));
    try {
      const page = await searchClubs(activeQuery, results.clubs.nextCursor);
      setResults((prev) => (prev ? { ...prev, clubs: { items: [...prev.clubs.items, ...page.items], nextCursor: page.nextCursor } } : prev));
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setLoadingMore((prev) => ({ ...prev, clubs: false }));
    }
  }

  async function loadMorePosts() {
    if (!results?.posts.nextCursor || loadingMore.posts) return;
    setLoadingMore((prev) => ({ ...prev, posts: true }));
    try {
      const page = await searchPosts(activeQuery, results.posts.nextCursor);
      setResults((prev) => (prev ? { ...prev, posts: { items: [...prev.posts.items, ...page.items], nextCursor: page.nextCursor } } : prev));
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setLoadingMore((prev) => ({ ...prev, posts: false }));
    }
  }

  if (!token || !decoded) {
    return (
      <div className="search-page-status" role="status">
        Log in to search Soccernity.{" "}
        <Link to={buildLoginLink(location.pathname + location.search)}>Log in</Link>
      </div>
    );
  }

  const filters = isMobile ? MOBILE_FILTERS : DESKTOP_FILTERS;
  const noResults = results && results.users.items.length === 0 && results.clubs.items.length === 0 && results.posts.items.length === 0;

  return (
    <div className="search-page">
      <div className="search-page__layout">
        {!isMobile && (
          <aside className="search-page__rail search-page__rail--left">
            <TrendingNewsPanel />
            <SuggestedPeoplePanel accessToken={token} currentUserId={decoded.sub} />
          </aside>
        )}

        <div className="search-page__main">
          <div className="search-page__field">
            <input
              type="search"
              className="search-page__input"
              placeholder="Search players, clubs, posts…"
              aria-label="Search players, clubs, posts"
              maxLength={64}
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
            />
          </div>

          <div className="search-page__filters" role="tablist" aria-label="Content filter">
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={activeFilter === f}
                className={`search-page__chip${activeFilter === f ? " search-page__chip--active" : ""}`}
                onClick={() => setActiveFilter(f)}
              >
                {FILTER_LABELS[f]}
              </button>
            ))}
          </div>

          {!isMobile && <VideosCarousel />}

          {searchState === "idle" && (
            <p className="search-page__status" role="status">
              Search for players, clubs, or posts above.
            </p>
          )}

          {searchState === "loading" && (
            <LoadingState variant="section" className="search-page__status" label="Searching…" />
          )}

          {searchState === "error" && (
            <p className="search-page__status search-page__status--error" role="alert">
              {searchError}
              <button type="button" className="search-page__retry" onClick={retrySearch} disabled={retrying}>
                Try again
              </button>
            </p>
          )}

          {searchState === "loaded" && results && noResults && (
            <p className="search-page__status" role="status">
              No results for &ldquo;{activeQuery}&rdquo;.
            </p>
          )}

          {searchState === "loaded" && results && !noResults && (
            <div className="search-page__results">
              <section className="search-page__group">
                <h2 className="search-page__group-title">People</h2>
                {results.users.items.length === 0 ? (
                  <p className="search-page__group-empty">No people found.</p>
                ) : (
                  <ul className="search-page__user-list">
                    {results.users.items.map((u) => (
                      <li key={u.id} className="search-page__user-row">
                        {u.id === decoded.sub ? (
                          // The viewer's own account (the search does not leave it out): plain text, like PostCard's own
                          // name. Their own profile is reached from the header menu, not from here.
                          <>
                            <span className="search-page__avatar" aria-hidden="true">
                              <DefaultAvatar />
                            </span>
                            <span className="search-page__user-name">{u.publicName}</span>
                          </>
                        ) : (
                          // One link on the avatar and the name, as PostCard links an author (B-082, /users/:userId).
                          // The avatar is decorative, so the visible name is the link's accessible name.
                          <Link to={`/users/${u.id}`} className="search-page__user-link">
                            <span className="search-page__avatar" aria-hidden="true">
                              <DefaultAvatar />
                            </span>
                            <span className="search-page__user-name">{u.publicName}</span>
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {results.users.nextCursor && (
                  <button type="button" className="search-page__load-more" onClick={loadMoreUsers} disabled={loadingMore.users}>
                    {loadingMore.users ? "Loading…" : "Load more people"}
                  </button>
                )}
              </section>

              <section className="search-page__group">
                <h2 className="search-page__group-title">Clubs</h2>
                {results.clubs.items.length === 0 ? (
                  <p className="search-page__group-empty">No clubs found.</p>
                ) : (
                  <ul className="search-page__club-list">
                    {results.clubs.items.map((c) => (
                      <li key={c.id}>
                        <Link to={`/clubs/${c.id}`} className="search-page__club-row">
                          {safeImageUrl(c.logoUrl) ? (
                            <img src={safeImageUrl(c.logoUrl) as string} alt="" className="search-page__club-badge" width={40} height={40} />
                          ) : (
                            <span className="search-page__club-badge search-page__club-badge--initial" aria-hidden="true">
                              {c.name.trim()[0]?.toUpperCase() ?? "?"}
                            </span>
                          )}
                          <span className="search-page__club-meta">
                            <span className="search-page__club-name">{c.name}</span>
                            <span className="search-page__club-place">{clubPlace(c)}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {results.clubs.nextCursor && (
                  <button type="button" className="search-page__load-more" onClick={loadMoreClubs} disabled={loadingMore.clubs}>
                    {loadingMore.clubs ? "Loading…" : "Load more clubs"}
                  </button>
                )}
              </section>

              <section className="search-page__group">
                <h2 className="search-page__group-title">Posts</h2>
                {results.posts.items.length === 0 ? (
                  <p className="search-page__group-empty">No posts found.</p>
                ) : (
                  <ul className="search-page__post-list">
                    {results.posts.items.map((p) => (
                      <li key={p.id} className="search-page__post-row">
                        <div className="search-page__post-header">
                          <span className="search-page__avatar" aria-hidden="true">
                            <DefaultAvatar />
                          </span>
                          <span className="search-page__post-author">{p.author.publicName}</span>
                          <span className="search-page__post-time">{relativeTime(p.createdAt)}</span>
                        </div>
                        <p className="search-page__post-text">{p.contentText}</p>
                        <div className="search-page__post-stats">
                          <span>{p.commentCount} comments</span>
                          <span>{p.likeCount} likes</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {results.posts.nextCursor && (
                  <button type="button" className="search-page__load-more" onClick={loadMorePosts} disabled={loadingMore.posts}>
                    {loadingMore.posts ? "Loading…" : "Load more posts"}
                  </button>
                )}
              </section>
            </div>
          )}
        </div>

        {!isMobile && (
          <aside className="search-page__rail search-page__rail--right">
            <TrendsForYou />
            <FixturesPanel />
          </aside>
        )}
      </div>
    </div>
  );
}
