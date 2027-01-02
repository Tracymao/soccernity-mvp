// Sports Hub / Livescores. Figma source: "Sports Page" (1009:673, logged
// in) / (205:2, logged out), "Soccernity-MVP" file
// (weZWWqggy9j13eX8bhFgs6). Route: /sports-hub.
//
// NO LOGIN REQUIRED -- unlike Leaderboard/Banter, this screen has both a
// Logged In and a Logged Out canonical Figma frame, and the content
// itself (scores, league list) doesn't depend on the caller's identity.
// The shared Header already renders the correct logged-in/out chrome
// (messages+avatar vs. Login button) -- this page's own content is
// identical either way, matching BlogPage's same-content-both-states
// precedent. Every SportsService route is also genuinely public, the
// same JwtAuthGuard-free posture (see services/api/src/modules/sports/
// README.md's own "Guard -- none, deliberately" section).
//
// B-070 (Decision Log #472): a SIGNED-IN person also gets a kickoff-alert bell on
// each match card (sports-hub/KickoffAlertButton.tsx). The list reads send the
// access token when a session exists so each match carries that person's own
// `kickoffAlert` flag (api/sports.ts); a logged-out visitor sees exactly what they
// always did, with no control.
//
// REAL DATA as of sprint-4/sports-hub-frontend-wiring (Decision Log #6
// resolved -- Highlightly -- by sprint-4/sports-hub-highlightly-backend).
// "Live" reads GET /sports/live-scores; "Today" reads
// GET /sports/fixtures?date=<today>. There is no dedicated
// "list leagues" endpoint, so the league sidebar is derived from whatever
// leagues have actually appeared across the matches this page has loaded
// so far (accumulated across loads, not just the current filtered view,
// so picking a league doesn't shrink the sidebar down to one entry) --
// a disclosed limitation, not a bug. Selecting a league re-queries the
// server (GET .../?league=), the same "server-side filter, not a client
// substring match" pattern GrassrootsPage's city search already
// established -- this codebase has no client-side-only filtering
// precedent for a resource this large. The search box above the league
// list IS a plain client-side substring filter over that accumulated
// league list (matching the original UI), not a second server call.
//
// At 960px and below the league sidebar is a drop-down, closed on every load and closed again
// when a league is picked (Decision Log #584, code-only). Only the open/closed flag is state:
// the collapsed class takes effect inside the media query in SportsHubPage.css, so the desktop
// sidebar is never hidden, whatever the flag says.
//
// "Most Recent Stories" is the latest three Blog articles (./sports-hub/RecentStories.tsx);
// the column is left out when there are none or the read fails.
//
// The chosen day lives in the URL as ?date=YYYY-MM-DD, so Back and a shared link work.
// Today carries no parameter (the history entry's state says the date view is showing).
// The picker reaches 14 days either side of today (./sports-hub/sportsDate.ts).
//
// With VITE_SPORTS_AUTO_REFRESH exactly "true" (off otherwise: every re-read costs a provider call), the Live view
// and today's list are read again every 60 seconds while the tab is visible, and on return to a
// tab last read longer ago than that. Only the rows change: no skeleton, and the scroll, league filter and
// pages already loaded stay. A failed re-read leaves what is shown. Other days are read once.
import { safeImageUrl } from "../lib/safeImageUrl";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import {
  listLiveScores,
  listFixtures,
  listLeagues,
  SportsApiError,
  type League,
  type MatchListItem,
} from "../api/sports";
import { useAccessToken } from "../lib/AuthContext";
import { listArticles } from "../api/blog";
import DateControls from "./sports-hub/DateControls";
import RecentStories, { STORY_COUNT, type StoriesState } from "./sports-hub/RecentStories";
import { isSelectableDate } from "./sports-hub/sportsDate";
import { matchHasStarted, monogramFor, phaseClass, phaseLabel, todayIso } from "./sports-hub/format";
import { KickoffAlertButton, KickoffAlertError, useKickoffAlert } from "./sports-hub/KickoffAlertButton";
import "./sports-hub/SportsHubPage.css";
import MatchListSkeleton from "./sports-hub/MatchListSkeleton";
import { SPORTS_LOAD_ERROR } from "../api/sportsLoadError";

type ViewMode = "live" | "date";
type LoadState = "loading" | "loaded" | "error";

// How often the Live view and today's list are read again.
export const SCORES_REFRESH_MS = 60_000;

function readPage(mode: ViewMode, league: string | null, day: string, cursor: string | null) {
  const options = league || cursor ? { ...(league ? { league } : {}), ...(cursor ? { cursor } : {}) } : undefined;
  return mode === "live" ? listLiveScores(options) : listFixtures(day, options);
}

function TeamCrest({ name, logo, side }: { name: string; logo: string | null; side: "home" | "away" }) {
  const safeLogo = safeImageUrl(logo);
  if (safeLogo) {
    return <img className={`sh-match__crest sh-match__crest--${side}`} src={safeLogo} alt="" aria-hidden="true" />;
  }
  return (
    <span className={`sh-match__crest sh-match__crest--mono sh-match__crest--${side}`} aria-hidden="true">
      {monogramFor(name)}
    </span>
  );
}

// One match card. The kickoff-alert button (B-070) is a SIBLING of the link, not inside it
// (a button inside an anchor is invalid and a click would navigate), laid over the card's right
// edge. Only a signed-in person gets it; the match list itself is public.
function MatchRow({ match: m, signedIn }: { match: MatchListItem; signedIn: boolean }) {
  const alert = useKickoffAlert({
    matchId: m.id,
    initialOn: m.kickoffAlert === true,
    started: matchHasStarted(m),
    finished: m.status === "finished",
  });
  return (
    <li>
      <div className="sh-match-row">
        <Link
          to={`/sports-hub/matches/${m.id}`}
          className={signedIn ? "sh-match sh-match--with-alert" : "sh-match"}
        >
          <span className={phaseClass(m.status)}>{phaseLabel(m)}</span>
          <TeamCrest name={m.homeTeam.name} logo={m.homeTeam.logo} side="home" />
          <span className="sh-match__team sh-match__team--home">{m.homeTeam.name}</span>
          <span className="sh-match__score sh-match__score--home">{m.homeScore ?? "-"}</span>
          <span className="sh-match__score sh-match__score--away">{m.awayScore ?? "-"}</span>
          <span className="sh-match__team sh-match__team--away">{m.awayTeam.name}</span>
          <TeamCrest name={m.awayTeam.name} logo={m.awayTeam.logo} side="away" />
        </Link>
        {signedIn && (
          <div className="sh-match-row__alert">
            <KickoffAlertButton alert={alert} variant="icon" />
          </div>
        )}
      </div>
      {signedIn && <KickoffAlertError alert={alert} />}
    </li>
  );
}

// Ranked leagues first under "Top competitions" (server order, which is rank order), then the rest
// grouped by country name A to Z (server order kept inside a country); no country goes last as "Other".
const TOP_LABEL = "Top competitions";
const NO_COUNTRY_LABEL = "Other";

export function groupLeagues(items: League[]): { label: string; leagues: League[] }[] {
  const top = items.filter((l) => l.rank !== null);
  const byCountry = new Map<string, League[]>();
  for (const l of items) {
    if (l.rank !== null) continue;
    const key = l.country ?? NO_COUNTRY_LABEL;
    byCountry.set(key, [...(byCountry.get(key) ?? []), l]);
  }
  const countries = Array.from(byCountry.keys())
    .filter((k) => k !== NO_COUNTRY_LABEL)
    .sort((a, b) => a.localeCompare(b));
  if (byCountry.has(NO_COUNTRY_LABEL)) countries.push(NO_COUNTRY_LABEL);
  return [
    ...(top.length ? [{ label: TOP_LABEL, leagues: top }] : []),
    ...countries.map((label) => ({ label, leagues: byCountry.get(label)! })),
  ];
}

export default function SportsHubPage() {
  const signedIn = useAccessToken() !== null;
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const today = todayIso();
  const rawDate = searchParams.get("date");
  const urlDate = rawDate !== null && rawDate !== today && isSelectableDate(rawDate, today) ? rawDate : null;
  const date = urlDate ?? today;
  const todayView = rawDate === today || (location.state as { view?: string } | null)?.view === "date";
  const viewMode: ViewMode = urlDate !== null || todayView ? "date" : "live";

  // Writes the day to the URL; null is the Live view. Today never carries a parameter.
  const showDay = useCallback(
    (day: string | null, replace = false) => {
      setSearchParams(
        (params) => {
          if (day === null || day === today) params.delete("date");
          else params.set("date", day);
          return params;
        },
        { replace, state: day === null ? null : { view: "date" } },
      );
    },
    [setSearchParams, today],
  );

  // An invalid or out-of-range value is dropped; ?date=<today> is tidied to no parameter.
  useEffect(() => {
    if (rawDate === null || urlDate !== null) return;
    showDay(rawDate === today ? today : null, true);
  }, [rawDate, urlDate, today, showDay]);

  const [stories, setStories] = useState<StoriesState>({ status: "loading" });
  useEffect(() => {
    let active = true;
    listArticles()
      .then((page) => {
        if (active) setStories({ status: "ready", items: page.items.slice(0, STORY_COUNT) });
      })
      .catch(() => {
        if (active) setStories({ status: "error" });
      });
    return () => {
      active = false;
    };
  }, []);
  const showStories = stories.status === "loading" || (stories.status === "ready" && stories.items.length > 0);

  // Only the newest list request may write: a slower, older answer is ignored.
  const requestRef = useRef(0);
  // For the timed re-read: how many pages are on screen, when they were last asked for, and what is in flight.
  const pagesRef = useRef(1);
  const lastReadRef = useRef(0);
  const refreshingRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const [leagueFilter, setLeagueFilter] = useState<string | null>(null);
  const [leagueSearch, setLeagueSearch] = useState("");
  const [leaguesOpen, setLeaguesOpen] = useState(false);
  const leagueToggleRef = useRef<HTMLButtonElement>(null);

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [matches, setMatches] = useState<MatchListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  // League list for the sidebar: GET /sports/leagues, in the server's order (ranked leagues first).
  const [leagues, setLeagues] = useState<League[]>([]);

  useEffect(() => {
    let active = true;
    listLeagues()
      .then((items) => {
        if (active) setLeagues(items);
      })
      .catch(() => {
        // The sidebar simply stays empty; matches still load.
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async (mode: ViewMode, league: string | null, day: string) => {
    const request = ++requestRef.current;
    pagesRef.current = 1;
    lastReadRef.current = Date.now();
    loadingMoreRef.current = false;
    setLoadState("loading");
    setLoadingMore(false);
    setLoadMoreError(null);
    try {
      const page = await readPage(mode, league, day, null);
      if (request !== requestRef.current) return;
      setMatches(page.items);
      setCursor(page.nextCursor);
      setLoadState("loaded");
    } catch {
      if (request === requestRef.current) setLoadState("error");
    }
  }, []);

  // `signedIn` is a dependency on purpose: the three reads only fill in each match's `kickoffAlert`
  // for a request that carries the access token, so signing in or out re-reads the list.
  useEffect(() => {
    load(viewMode, leagueFilter, date);
  }, [load, viewMode, leagueFilter, date, signedIn]);

  // Reads the pages on screen again and swaps the rows in place. Silent either way: nothing shows while it runs,
  // and a failure keeps the list as it is until the next turn.
  const refresh = useCallback(async (mode: ViewMode, league: string | null, day: string) => {
    if (refreshingRef.current || loadingMoreRef.current) return;
    refreshingRef.current = true;
    lastReadRef.current = Date.now();
    const request = requestRef.current;
    try {
      // By id: a match can move between pages from one request to the next.
      const rows = new Map<string, MatchListItem>();
      let next: string | null = null;
      for (let n = 0; n < pagesRef.current; n += 1) {
        const page: Awaited<ReturnType<typeof readPage>> = await readPage(mode, league, day, next);
        if (request !== requestRef.current) return;
        for (const item of page.items) rows.set(item.id, item);
        next = page.nextCursor;
        if (!next) break;
      }
      setMatches([...rows.values()]);
      setCursor(next);
    } catch {
      // Kept as it is.
    } finally {
      refreshingRef.current = false;
    }
  }, []);

  const autoRefresh = import.meta.env.VITE_SPORTS_AUTO_REFRESH === "true";
  const keepsRefreshing = autoRefresh && loadState === "loaded" && (viewMode === "live" || date === today);
  useEffect(() => {
    if (!keepsRefreshing) return;
    const readAgain = () => {
      if (document.visibilityState === "visible") void refresh(viewMode, leagueFilter, date);
    };
    const onVisibilityChange = () => {
      if (Date.now() - lastReadRef.current >= SCORES_REFRESH_MS) readAgain();
    };
    const timer = window.setInterval(readAgain, SCORES_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [keepsRefreshing, refresh, viewMode, leagueFilter, date]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    // Supersedes a re-read still in flight, which would otherwise drop the page being added.
    const request = ++requestRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await readPage(viewMode, leagueFilter, date, cursor);
      if (request !== requestRef.current) return;
      pagesRef.current += 1;
      setMatches((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      if (request !== requestRef.current) return;
      setLoadMoreError(err instanceof SportsApiError ? err.message : SPORTS_LOAD_ERROR);
    } finally {
      if (request === requestRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }

  const filteredLeagueOptions = leagueSearch.trim()
    ? leagues.filter((l) => l.name.toLowerCase().includes(leagueSearch.trim().toLowerCase()))
    : leagues;
  const leagueGroups = groupLeagues(filteredLeagueOptions);

  const selectedLeagueName = leagueFilter ? leagues.find((l) => l.id === leagueFilter)?.name : null;

  // Picking a league closes the drop-down so the scores are in view. The button that was pressed
  // is about to be hidden, so focus moves to the toggle (on desktop the toggle is not displayed
  // and the browser ignores the focus call).
  function chooseLeague(id: string | null) {
    setLeagueFilter(id);
    if (!leaguesOpen) return;
    setLeaguesOpen(false);
    leagueToggleRef.current?.focus();
  }

  function emptyMessage(): string {
    const inLeague = selectedLeagueName ? ` in ${selectedLeagueName}` : "";
    if (viewMode === "live") return `No live matches${inLeague} right now.`;
    if (date === today) return `No matches${inLeague} today.`;
    return date < today ? `No matches${inLeague} on this date.` : `No matches scheduled${inLeague} for this date.`;
  }

  return (
    <div className={showStories ? "sh-page" : "sh-page sh-page--no-stories"}>
      <aside className="sh-sidebar">
        <button
          type="button"
          ref={leagueToggleRef}
          className="sh-league-toggle"
          aria-expanded={leaguesOpen}
          aria-controls="sh-league-panel"
          onClick={() => setLeaguesOpen((open) => !open)}
        >
          <span className="sh-league-toggle__text">
            <span className="sh-league-toggle__label">Leagues</span>
            <span className="sh-league-toggle__current">{selectedLeagueName ?? "All leagues"}</span>
          </span>
          <svg className="sh-league-toggle__chevron" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path
              d="M5 7.5l5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <div
          id="sh-league-panel"
          className={leaguesOpen ? "sh-sidebar__panel" : "sh-sidebar__panel sh-sidebar__panel--collapsed"}
        >
          <div className="sh-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Search league"
              aria-label="Search league"
              value={leagueSearch}
              onChange={(e) => setLeagueSearch(e.target.value)}
            />
          </div>
          <p className="sh-sidebar__title">Sort by league</p>
          <ul className="sh-league-list">
            <li>
              <button
                type="button"
                className={leagueFilter === null ? "sh-league sh-league--active" : "sh-league"}
                onClick={() => chooseLeague(null)}
              >
                All leagues
              </button>
            </li>
            {leagueGroups.map((group) => (
              <Fragment key={group.label}>
                <li className="sh-league-group">
                  {group.label}
                </li>
                {group.leagues.map((league) => (
                  <li key={league.id}>
                    <button
                      type="button"
                      className={leagueFilter === league.id ? "sh-league sh-league--active" : "sh-league"}
                      onClick={() => chooseLeague(league.id)}
                    >
                      {league.name}
                    </button>
                  </li>
                ))}
              </Fragment>
            ))}
            {filteredLeagueOptions.length === 0 && <li className="sh-league-empty">No leagues match that search.</li>}
          </ul>
        </div>
      </aside>

      <div className="sh-main">
        <header className="sh-main__header">
          <h1 className="sh-title">Livescores</h1>
          <nav className="sh-tabs" aria-label="Sports Hub sections">
            <span className="sh-tab sh-tab--active" aria-current="page">
              Scores
            </span>
            <Link to="/blog" className="sh-tab">
              News
            </Link>
          </nav>
        </header>

        <div className="sh-filters">
          <button
            type="button"
            className={viewMode === "live" ? "sh-pill sh-pill--active" : "sh-pill"}
            aria-pressed={viewMode === "live"}
            onClick={() => showDay(null)}
          >
            Live
          </button>
          <DateControls date={date} today={today} active={viewMode === "date"} onChoose={showDay} />
        </div>

        <p className="sh-section-title">{selectedLeagueName ?? "All matches"}</p>

        {loadState === "loading" && <MatchListSkeleton signedIn={signedIn} />}

        {loadState === "error" && (
          <div className="sh-page-error">
            <p className="sh-page-status sh-page-status--error" role="alert">
              {SPORTS_LOAD_ERROR}
            </p>
            {/* Founder decision 2026-12-20: the list error offers "Try again", the same read as the one that failed. */}
            <button type="button" className="sh-load-more" onClick={() => load(viewMode, leagueFilter, date)}>
              Try again
            </button>
          </div>
        )}

        {loadState === "loaded" && (
          <ul className="sh-match-list sh-match-list--fade">
            {matches.length === 0 && <li className="sh-league-empty">{emptyMessage()}</li>}
            {matches.map((m) => (
              <MatchRow key={m.id} match={m} signedIn={signedIn} />
            ))}
          </ul>
        )}

        {cursor && loadState === "loaded" && (
          <button type="button" className="sh-load-more" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        )}

        {loadMoreError && (
          <p className="sh-page-status sh-page-status--error" role="alert">
            {loadMoreError}
          </p>
        )}
      </div>

      {showStories && <RecentStories state={stories} />}
    </div>
  );
}
