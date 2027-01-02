// Leaderboard. Figma source: "Leaderboard Page Desktop" (5171:6633),
// "Soccernity-MVP" file (weZWWqggy9j13eX8bhFgs6) -- built across
// Decision Log #61-69 (Contest tab phases, rank medals) and #128-130
// (the club/scope/points-model founder resolution that cleared this
// screen for conversion).
//
// LOGIN REQUIRED -- no logged-out view (Decision Log #129). A visit with
// no stored access token renders a "log in" prompt and never calls
// anything, the same shape ClubsPage.tsx / CommunityPage.tsx use.
//
// BACKEND STATE:
//   - OVERALL board: REAL. Wired to GET /leaderboard (Decision Log #292,
//     the materialized weekly rollup, refreshed every 15 minutes). The
//     endpoint returns { userId, publicName, points, rank } per row for
//     ONE ISO week (defaults to the current week), keyset-paginated, so the
//     board shows the current week only and pages with "Load more". It
//     takes `?clubId=` (the people who support that club, any club) and `?region=` (a continent); both keep
//     the ranks of the unfiltered board (Decision Log #662). B-053 (Decision Log #472): `?period=all-time`
//     is the All-time board, and every row carries `club` (the club the person supports, null when none)
//     and `rankChange7d` (rank now minus rank seven days ago: NEGATIVE = moved UP, null = not on the board
//     then). The Club and 7-day change columns are drawn on desktop (Figma 5171:6633); on mobile
//     (5540:7264) the club sits under the name and the change under the points.
//   - COMPETITION board: REAL (R119c). One published, leaderboard-visible competition at a time:
//     GET /leaderboard/competitions fills the picker (latest published first) and
//     GET /leaderboard/competition-results the places. See ./leaderboard/useCompetitionBoard.ts.
//   - CONTEST board: REAL. Wired to GET /contest/current and rendered by
//     ./leaderboard/ContestBoard.tsx against the self-running Contest
//     (backend/w7-contest, B-099): the clock-driven calendar state, weekly
//     winners with "Forfeited" in place of a forfeited week's names, the
//     week-4 final's live ranking and the crowned / "No winner this month"
//     states. `?tab=contest` deep-links this tab (used by the Contest page's
//     connector and the contest notifications).
//
// FILTERS (Decision Log #662), each kept per tab:
//   - SCOPE, all three tabs: Global / By region (one of six continents).
//   - CLUB, Overall and Competition only: a type-ahead over every club (./leaderboard/ClubSearch.tsx).
//     Nothing chosen reads "All clubs". Combines with the region.
//   - TIME PERIOD, Overall only.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CONTINENTS, type Continent } from "@soccernity/shared";
import { getUser } from "../api/users";
import { getCurrentContest, type CurrentContestResponse } from "../api/contest";
import { getLeaderboard, type LeaderboardEntryView } from "../api/leaderboard";
import { formatPoints } from "../lib/points";
import { useIsMobile } from "../layout/useIsMobile";
import { decodeAccessToken, getStoredAccessToken } from "../lib/session";
import ContestBoard from "./leaderboard/ContestBoard";
import ClubSearch, { type ClubOption } from "./leaderboard/ClubSearch";
import CompetitionBoard from "./leaderboard/CompetitionBoard";
import { useCompetitionBoard } from "./leaderboard/useCompetitionBoard";
import { describeRankChange } from "./leaderboard/rankChange";
import type { CompetitionType } from "../api/competitions";
import { COMPETITION_COPY, COMPETITION_RESULTS_COPY } from "./competitions/competitionCopy";
import "./leaderboard/LeaderboardPage.css";
import { SkeletonList } from "../components/loading/Skeleton";
import LeaderboardColumns from "./leaderboard/LeaderboardColumns";
import LeaderboardPageSkeleton, { LeaderboardRowsSkeleton } from "./leaderboard/LeaderboardSkeleton";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";

type LoadState = "loading" | "loaded" | "error" | "no-session";
type BoardTab = "overall" | "contest" | "competition";
type Scope = "global" | "region";
type TimePeriod = "weekly" | "all-time";

// DRAFT COPY. The footnote under every board.
const BOARD_FOOTNOTE = "Accounts that aren’t active don’t appear on this board.";

// The 7-day change cell: an arrow and a number for places gained or lost, a dash for the same rank or no
// figure. Plain and monochrome (the frames carry a "never colour-coded" note). See ./leaderboard/rankChange.ts.
function RankChange({ value }: { value: number | null | undefined }) {
  const view = describeRankChange(value);
  return (
    <span className={`lb-change lb-change--${view.direction}`} role="img" aria-label={view.label} title={view.label}>
      {view.arrow && (
        <span className="lb-change__arrow" aria-hidden="true">
          {view.arrow}
        </span>
      )}
      <span aria-hidden="true">{view.figure}</span>
    </span>
  );
}

// The line for a filtered list with nothing in it, or null when no filter is on.
function filteredEmptyCopy(hasClub: boolean, hasRegion: boolean, club: string, region: string): string | null {
  if (hasClub && hasRegion) return "Nobody matches these filters yet.";
  if (hasClub) return club;
  return hasRegion ? region : null;
}

function medalClass(rank: number): string | null {
  if (rank === 1) return "lb-medal lb-medal--1";
  if (rank === 2) return "lb-medal lb-medal--2";
  if (rank === 3) return "lb-medal lb-medal--3";
  return null;
}

export default function LeaderboardPage() {
  // Reserve the scrollbar's space on <html> (the element that owns the page scrollbar) only while this page is
  // mounted, so a shorter board never shifts the page sideways. Removed on unmount: no other page is affected.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("lb-scrollbar-gutter");
    return () => root.classList.remove("lb-scrollbar-gutter");
  }, []);
  const token = getStoredAccessToken();
  const [searchParams] = useSearchParams();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [tab, setTab] = useState<BoardTab>(searchParams.get("tab") === "contest" ? "contest" : "overall");
  // Kept per tab, so one tab's choice never changes another's.
  const [scopes, setScopes] = useState<Record<BoardTab, Scope>>({
    overall: "global",
    contest: "global",
    competition: "global",
  });
  const [regions, setRegions] = useState<Record<BoardTab, Continent | "">>({
    overall: "",
    contest: "",
    competition: "",
  });
  const [clubs, setClubs] = useState<{ overall: ClubOption | null; competition: ClubOption | null }>({
    overall: null,
    competition: null,
  });
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("weekly");
  const isMobile = useIsMobile();
  const [competitionType, setCompetitionType] = useState<CompetitionType>("prediction");

  // The club the viewer supports, offered first in the CLUB search. It filters nothing until chosen.
  const [representedClub, setRepresentedClub] = useState<ClubOption | null>(null);


  // Real data: the Contest tab is wired to GET /contest/current
  // (sprint-2/contest-data-model-backend). Its derived phase and real
  // weeklyWinners / monthlyStandings drive the Contest tab (Decision Log
  // #61/#70/#71) -- a submitted contest entry that gets judged shows up
  // here as a weekly winner. null = not loaded / failed.
  const [contest, setContest] = useState<CurrentContestResponse | null>(null);
  const [contestError, setContestError] = useState(false);

  // Real data: the Overall board, GET /leaderboard (Decision Log #292). One
  // page at a time; "Load more" appends the next keyset page (the ClubsPage
  // pattern). A failed first fetch degrades to an inline message on the
  // Overall tab only -- it never blocks the page.
  const [overallRows, setOverallRows] = useState<LeaderboardEntryView[]>([]);
  const [overallCursor, setOverallCursor] = useState<string | null>(null);
  const [overallError, setOverallError] = useState(false);
  // False until the current request for the Overall board has answered, so a board that is still loading is
  // never drawn as an empty one.
  const [overallLoaded, setOverallLoaded] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);

  const myUserId = useMemo(() => (token ? (decodeAccessToken(token)?.sub ?? null) : null), [token]);

  const load = useCallback(async () => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    if (myUserId) {
      try {
        const profile = await getUser(token, myUserId);
        setRepresentedClub(profile.representedClub ?? null);
      } catch {
        // The CLUB search just has no "Your club" group; the board itself is unaffected.
      }
    }
    try {
      setContest(await getCurrentContest(token));
    } catch {
      setContestError(true);
    }
    setLoadState("loaded");
  }, [token, myUserId]);

  // The region a tab is filtered by: only with "By region" on and one of the six chosen.
  const regionFor = (t: BoardTab): Continent | undefined =>
    scopes[t] === "region" ? regions[t] || undefined : undefined;
  const competitionRegion = regionFor("competition");
  const competitionBoard = useCompetitionBoard(
    token,
    tab === "competition",
    competitionType,
    clubs.competition?.id,
    competitionRegion,
  );
  const overallClubId = clubs.overall?.id;
  const overallRegion = regionFor("overall");
  // Weekly = the server's default (the current ISO week), so no `period` is sent for it.
  const boardPeriod = timePeriod === "all-time" ? "all-time" : undefined;
  // Which board the rows belong to, so a late "Load more" for other filters is dropped.
  const boardKey = `${overallClubId ?? ""}|${overallRegion ?? ""}|${boardPeriod ?? ""}`;
  const boardKeyRef = useRef(boardKey);
  boardKeyRef.current = boardKey;

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setOverallLoaded(false);
    setOverallError(false);
    setLoadMoreError(false);
    setLoadingMore(false);
    getLeaderboard(token, { clubId: overallClubId, region: overallRegion, period: boardPeriod })
      .then((page) => {
        if (cancelled) return;
        setOverallRows(page.items);
        setOverallCursor(page.nextCursor);
        setOverallLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setOverallError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, overallClubId, overallRegion, boardPeriod]);

  async function loadMoreOverall() {
    if (!token || !overallCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    const requested = boardKey;
    try {
      const page = await getLeaderboard(token, {
        cursor: overallCursor,
        clubId: overallClubId,
        region: overallRegion,
        period: boardPeriod,
      });
      if (boardKeyRef.current !== requested) return;
      setOverallRows((prev) => [...prev, ...page.items]);
      setOverallCursor(page.nextCursor);
    } catch {
      if (boardKeyRef.current === requested) setLoadMoreError(true);
    } finally {
      if (boardKeyRef.current === requested) setLoadingMore(false);
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  const contestRegion = tab === "contest" ? regionFor("contest") : undefined;
  // The filtered contest, tagged with its region so an earlier answer is never shown for a new pick.
  const [regionContest, setRegionContest] = useState<{
    region: Continent;
    data: CurrentContestResponse | null;
  } | null>(null);

  useEffect(() => {
    if (!token || !contestRegion) return;
    let cancelled = false;
    setRegionContest(null);
    getCurrentContest(token, { region: contestRegion })
      .then((data) => {
        if (!cancelled) setRegionContest({ region: contestRegion, data });
      })
      .catch(() => {
        if (!cancelled) setRegionContest({ region: contestRegion, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [token, contestRegion]);

  if (loadState === "no-session") {
    return (
      <div className="lb-status" role="status">
        Log in to see the Leaderboard. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading" || !token) {
    // The same container, header, tabs and filter bar as the loaded page, so nothing jumps when the data arrives.
    return <LeaderboardPageSkeleton isMobile={isMobile} />;
  }

  const overall = tab === "overall";
  const scope = scopes[tab];
  const filtersAreDefault = !overallClubId && !overallRegion && timePeriod === "weekly";
  function resetFilters() {
    setScopes((prev) => ({ ...prev, overall: "global" }));
    setRegions((prev) => ({ ...prev, overall: "" }));
    setClubs((prev) => ({ ...prev, overall: null }));
    setTimePeriod("weekly");
  }
  const overallEmptyCopy = filteredEmptyCopy(
    Boolean(overallClubId),
    Boolean(overallRegion),
    "No one on this board supports this club yet.",
    "No one on this board from this region yet.",
  );

  const regionContestReady = regionContest !== null && regionContest.region === contestRegion;

  return (
    <div className="lb-page">
      <header className="lb-header">
        <div>
          <h1 className="lb-title">Leaderboard</h1>
          <p className="lb-subtitle">See how you stack up against players across Soccernity.</p>
        </div>
        <div className="lb-meta">
          <p>Points update every 15 minutes</p>
          <p className="lb-meta__muted">
            {tab === "competition"
              ? COMPETITION_RESULTS_COPY.meta
              : tab === "contest"
                ? "Contest board, live data"
                : timePeriod === "all-time"
                  ? "Overall board, live data, all-time"
                  : "Overall board, live data, current week"}
          </p>
        </div>
      </header>

      <div className="lb-tabs" role="tablist" aria-label="Leaderboard board">
        {(["overall", "contest", "competition"] as BoardTab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "lb-tab lb-tab--active" : "lb-tab"}
            onClick={() => setTab(t)}
          >
            {t === "overall" ? "Overall" : t === "contest" ? "Contest" : "Competition"}
          </button>
        ))}
      </div>

      <div className="lb-filter-bar">
        <div className="lb-filter">
          <span className="lb-filter__label">SCOPE</span>
          <div className="lb-segmented" role="radiogroup" aria-label="Scope">
            {(["global", "region"] as Scope[]).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scope === s}
                className={scope === s ? "lb-segment lb-segment--active" : "lb-segment"}
                onClick={() => setScopes((prev) => ({ ...prev, [tab]: s }))}
              >
                {s === "global" ? "Global" : "By region"}
              </button>
            ))}
          </div>
          {scope === "region" && (
            <select
              className="lb-dropdown"
              aria-label="Region"
              value={regions[tab]}
              onChange={(e) => setRegions((prev) => ({ ...prev, [tab]: e.target.value as Continent | "" }))}
            >
              <option value="">All regions</option>
              {CONTINENTS.map((continent) => (
                <option key={continent} value={continent}>
                  {continent}
                </option>
              ))}
            </select>
          )}
        </div>

        {tab !== "contest" && (
          <ClubSearch
            key={tab}
            token={token}
            value={clubs[tab]}
            yourClub={representedClub}
            onChange={(club) => setClubs((prev) => ({ ...prev, [tab]: club }))}
          />
        )}

        {tab === "competition" && (
          <div className="lb-filter">
            <span className="lb-filter__label">COMPETITION TYPE</span>
            <select
              className="lb-dropdown"
              aria-label="Competition type"
              value={competitionType}
              onChange={(e) => {
                setCompetitionType(e.target.value as CompetitionType);
                // Back to the latest published competition of the new type.
                competitionBoard.pick(null);
              }}
            >
              <option value="prediction">Prediction</option>
              <option value="commentary">Commentary</option>
            </select>
          </div>
        )}

        {tab === "competition" && competitionBoard.selected && (
          <div className="lb-filter">
            <span className="lb-filter__label">{COMPETITION_RESULTS_COPY.pickerLabel}</span>
            <select
              className="lb-dropdown"
              aria-label={COMPETITION_RESULTS_COPY.pickerName}
              value={competitionBoard.selected.id}
              onChange={(e) => competitionBoard.pick(e.target.value)}
            >
              {competitionBoard.options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {overall && (
          <div className="lb-filter">
            <span className="lb-filter__label">TIME PERIOD</span>
            <div className="lb-segmented" role="radiogroup" aria-label="Time period">
              <button
                type="button"
                role="radio"
                aria-checked={timePeriod === "weekly"}
                className={timePeriod === "weekly" ? "lb-segment lb-segment--active" : "lb-segment"}
                onClick={() => setTimePeriod("weekly")}
              >
                Weekly
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={timePeriod === "all-time"}
                className={timePeriod === "all-time" ? "lb-segment lb-segment--active" : "lb-segment"}
                onClick={() => setTimePeriod("all-time")}
              >
                All-time
              </button>
            </div>
          </div>
        )}
      </div>

      {tab === "contest" &&
        (!contestRegion ? (
          <ContestBoard contest={contest} contestError={contestError} />
        ) : regionContestReady ? (
          <ContestBoard contest={regionContest.data} contestError={regionContest.data === null} regionFiltered />
        ) : (
          <SkeletonList shape="rows" label="Loading the contest…" />
        ))}

      {tab === "overall" &&
        (overallError ? (
          <p className="lb-status lb-status--inline" role="alert">
            Couldn&rsquo;t load the leaderboard right now. Please try again later.
          </p>
        ) : !overallLoaded ? (
          <LeaderboardRowsSkeleton isMobile={isMobile} />
        ) : overallRows.length === 0 ? (
          // Figma 5542:7344 / 5542:7695 (Empty State Card). "Reset filters" is shown only when a filter differs
          // from the default (all clubs, no region, Weekly), since otherwise it would do nothing.
          <div className="lb-empty-card">
            <span className="lb-empty-card__icon" aria-hidden="true">
              —
            </span>
            {overallEmptyCopy ? (
              <p className="lb-empty-card__title" role="status">
                {overallEmptyCopy}
              </p>
            ) : (
              <>
                <p className="lb-empty-card__title">No ranked players here yet</p>
                <p className="lb-empty-card__body">
                  Nobody has earned points for the selected time period yet. Points update every 15 minutes. Check
                  back, or widen the filters.
                </p>
              </>
            )}
            {!filtersAreDefault && (
              <button type="button" className="lb-empty-card__reset" onClick={resetFilters}>
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <table className={isMobile ? "lb-table lb-table--overall lb-table--compact" : "lb-table lb-table--overall"}>
            <LeaderboardColumns kind="overall" isMobile={isMobile} />
            <thead>
              <tr>
                <th scope="col">{isMobile ? "#" : "Rank"}</th>
                <th scope="col">Player</th>
                {!isMobile && <th scope="col">Club</th>}
                {!isMobile && <th scope="col">7-day change</th>}
                <th scope="col">{isMobile ? "Pts" : "Points"}</th>
              </tr>
            </thead>
            <tbody>
              {overallRows.map((row) => {
                const isYou = row.userId === myUserId;
                // The club the person supports; a plain dash when they support none.
                const clubName = row.club?.name ?? null;
                return (
                  <tr key={row.userId} className={isYou ? "lb-row lb-row--you" : "lb-row"}>
                    <td>
                      {medalClass(row.rank) ? (
                        <span className={medalClass(row.rank) as string} aria-hidden="true">
                          {row.rank}
                        </span>
                      ) : (
                        row.rank
                      )}
                    </td>
                    <td>
                      <div className="lb-player">
                        <span className="lb-avatar" aria-hidden="true">
                          <DefaultAvatar />
                        </span>
                        <span className="lb-player__text">
                          <span className="lb-player__name">
                            <span className="lb-player__name-text" title={row.publicName}>
                              {row.publicName}
                            </span>
                            {isYou && <span className="lb-you-tag">You</span>}
                          </span>
                          {isMobile && (
                            <span className="lb-player__handle" title={clubName ?? undefined}>
                              {clubName ?? "—"}
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    {!isMobile && <td className="lb-club" title={clubName ?? undefined}>
                        {clubName ?? "—"}
                      </td>}
                    {!isMobile && (
                      <td>
                        <RankChange value={row.rankChange7d} />
                      </td>
                    )}
                    <td className="lb-points">
                      <span className="lb-points__value">{formatPoints(row.points)}</span>
                      {isMobile && <RankChange value={row.rankChange7d} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}

      {tab === "overall" && !overallError && overallLoaded && overallRows.length > 0 && (
        <p className="lb-note" data-testid="rounded-points-note">
          Points are shown rounded to the nearest whole number. Ranking uses the exact total, so players who show
          the same points can hold different ranks.
        </p>
      )}

      {tab === "competition" && (
        <p className="lb-note">
          <Link to="/competitions">{COMPETITION_COPY.browseLink} &rsaquo;</Link>
        </p>
      )}

      {tab === "competition" && (
        <CompetitionBoard
          board={competitionBoard}
          type={competitionType}
          clubFiltered={Boolean(clubs.competition)}
          regionFiltered={Boolean(competitionRegion)}
          myUserId={myUserId}
        />
      )}

      {tab === "overall" && !overallError && overallLoaded && overallCursor && (
        <button type="button" className="lb-load-more" onClick={loadMoreOverall} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}

      {tab === "overall" && loadMoreError && (
        <p className="lb-status lb-status--inline" role="alert">
          Couldn&rsquo;t load more players.
        </p>
      )}

      <p className="lb-note">{BOARD_FOOTNOTE}</p>
    </div>
  );
}
