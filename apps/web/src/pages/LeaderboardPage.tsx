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
//     supports a club board for the caller's OWN represented club only
//     (`?clubId=`, Decision Log #128), which the "By club" scope uses
//     (disabled until the caller has a represented club). B-053 (Decision
//     Log #472): `?period=all-time` is the All-time board, and every row
//     carries `club` (null for a minor, and for a person with no club) and
//     `rankChange7d` (rank now minus rank seven days ago: NEGATIVE = moved
//     UP, null = not on the board then). The Club and 7-day change columns
//     are drawn on desktop (Figma 5171:6633); on mobile (5540:7264) the club
//     sits under the name and the change under the points.
//   - COMPETITION board: still illustrative -- the Competition data model
//     (Prediction / Commentary) does not exist (Decision Log #72/#73). See
//     ./leaderboard/leaderboardData.ts.
//   - CONTEST board: REAL. Wired to GET /contest/current and rendered by
//     ./leaderboard/ContestBoard.tsx against the self-running Contest
//     (backend/w7-contest, B-099): the clock-driven calendar state, weekly
//     winners with "Forfeited" in place of a forfeited week's names, the
//     week-4 final's live ranking and the crowned / "No winner this month"
//     states. `?tab=contest` deep-links this tab (used by the Contest page's
//     connector and the contest notifications).
//
// The CLUB filter's options are the caller's real joined clubs (Decision
// Log #128 ties "By club" to clubMemberships; GET /clubs, Decision Log
// #154, is the source). Its initial selection is the caller's real
// represented club from GET /users/:id (Decision Log #74, PATCH
// /users/:id/represented-club). The Overall board's "By club" scope requests
// GET /leaderboard?clubId= for that represented club only (Decision Log
// #128). A dropdown pick on the Contest or Competition tab is kept in its own
// state (tabClubId): it neither writes the represented club (the Settings
// selector owns that write) nor changes which club the Overall board requests.
// On those two tabs (Decision Log #660) "By club" filters by that pick:
// Contest sends it as GET /contest/current?clubId=, Competition passes it to
// getCompetitionRows. Picking a club in the dropdown selects "By club"; at
// Global the dropdown reads "All clubs".
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { listClubs, ClubsApiError, type ClubSummary } from "../api/clubs";
import { getUser } from "../api/users";
import { getCurrentContest, type CurrentContestResponse } from "../api/contest";
import { getLeaderboard, type LeaderboardEntryView } from "../api/leaderboard";
import { formatPoints } from "../lib/points";
import { useIsMobile } from "../layout/useIsMobile";
import { decodeAccessToken, getStoredAccessToken } from "../lib/session";
import ContestBoard from "./leaderboard/ContestBoard";
import { describeRankChange } from "./leaderboard/rankChange";
import { getCompetitionRows, initialsFor, type CompetitionType } from "./leaderboard/leaderboardData";
import "./leaderboard/LeaderboardPage.css";
import { SkeletonList } from "../components/loading/Skeleton";

type LoadState = "loading" | "loaded" | "error" | "no-session";
type BoardTab = "overall" | "contest" | "competition";
type Scope = "global" | "club";
type TimePeriod = "weekly" | "all-time";

// The 7-day change cell: an arrow and a number for places gained or lost, a dash for the same rank or no
// figure. Plain and monochrome (the frames carry a "never colour-coded" note). See ./leaderboard/rankChange.ts.
function RankChange({ value }: { value: number | null | undefined }) {
  const view = describeRankChange(value);
  return (
    <span className={`lb-change lb-change--${view.direction}`} aria-label={view.label} title={view.label}>
      {view.arrow && (
        <span className="lb-change__arrow" aria-hidden="true">
          {view.arrow}
        </span>
      )}
      <span aria-hidden="true">{view.figure}</span>
    </span>
  );
}

function medalClass(rank: number): string | null {
  if (rank === 1) return "lb-medal lb-medal--1";
  if (rank === 2) return "lb-medal lb-medal--2";
  if (rank === 3) return "lb-medal lb-medal--3";
  return null;
}

export default function LeaderboardPage() {
  const token = getStoredAccessToken();
  const [searchParams] = useSearchParams();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [tab, setTab] = useState<BoardTab>(searchParams.get("tab") === "contest" ? "contest" : "overall");
  const [scope, setScope] = useState<Scope>("global");
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("weekly");
  const isMobile = useIsMobile();
  const [competitionType, setCompetitionType] = useState<CompetitionType>("prediction");

  // Real data: the caller's own club memberships, via the already-live
  // GET /clubs (Decision Log #154's per-caller `joined` field). Used only
  // to populate the CLUB filter -- see this file's header comment.
  const [myClubs, setMyClubs] = useState<ClubSummary[]>([]);
  const [representedClubId, setRepresentedClubId] = useState<string | null>(null);
  const [representedClub, setRepresentedClub] = useState<{ id: string; name: string } | null>(null);
  // The CLUB dropdown's pick on the Contest and Competition tabs. Starts as the represented club.
  const [tabClubId, setTabClubId] = useState<string | null>(null);
  const [clubsError, setClubsError] = useState(false);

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
    try {
      const page = await listClubs(token);
      setMyClubs(page.items.filter((c) => c.joined));
    } catch (err) {
      // A failed clubs fetch shouldn't block the whole board -- Global
      // scope and the tables still render; only the "By club" option
      // becomes unavailable.
      setClubsError(err instanceof ClubsApiError);
    }
    if (myUserId) {
      try {
        const profile = await getUser(token, myUserId);
        setRepresentedClubId(profile.representedClub?.id ?? null);
        setRepresentedClub(profile.representedClub ?? null);
        setTabClubId(profile.representedClub?.id ?? null);
      } catch {
        // Leaves the CLUB filter with no represented club selected; the
        // board itself is unaffected.
      }
    }
    try {
      setContest(await getCurrentContest(token));
    } catch {
      setContestError(true);
    }
    setLoadState("loaded");
  }, [token, myUserId]);

  // Decision Log #128 -- "By club" on the Overall board is the viewer's OWN
  // represented club. Scope "club" with no represented club is shown as an
  // explicit note (clubScopeUnavailable), never as a silent global fallback.
  const clubScopeActive = scope === "club";
  const clubScopeUnavailable = clubScopeActive && representedClubId === null;
  const boardClubId = clubScopeActive ? representedClubId : null;
  // Weekly = the server's default (the current ISO week), so no `period` is sent for it.
  const boardPeriod = timePeriod === "all-time" ? "all-time" : undefined;

  useEffect(() => {
    if (!token || clubScopeUnavailable) return;
    let cancelled = false;
    setOverallLoaded(false);
    getLeaderboard(token, { clubId: boardClubId ?? undefined, period: boardPeriod })
      .then((page) => {
        if (cancelled) return;
        setOverallRows(page.items);
        setOverallCursor(page.nextCursor);
        setOverallError(false);
        setLoadMoreError(false);
        setOverallLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setOverallError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, boardClubId, boardPeriod, clubScopeUnavailable]);

  async function loadMoreOverall() {
    if (!token || !overallCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const page = await getLeaderboard(token, {
        cursor: overallCursor,
        clubId: boardClubId ?? undefined,
        period: boardPeriod,
      });
      setOverallRows((prev) => [...prev, ...page.items]);
      setOverallCursor(page.nextCursor);
    } catch {
      setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  // The club the Contest and Competition tabs are filtered by, or null for Global (or nothing picked yet).
  const tabClubFilterId = scope === "club" ? tabClubId : null;
  const contestClubId = tab === "contest" ? tabClubFilterId : null;
  // The filtered contest, tagged with its club so an earlier club's answer is never shown for a new pick.
  const [clubContest, setClubContest] = useState<{ clubId: string; data: CurrentContestResponse | null } | null>(
    null,
  );

  useEffect(() => {
    if (!token || !contestClubId) return;
    let cancelled = false;
    setClubContest(null);
    getCurrentContest(token, { clubId: contestClubId })
      .then((data) => {
        if (!cancelled) setClubContest({ clubId: contestClubId, data });
      })
      .catch(() => {
        if (!cancelled) setClubContest({ clubId: contestClubId, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [token, contestClubId]);

  if (loadState === "no-session") {
    return (
      <div className="lb-status" role="status">
        Log in to see the Leaderboard. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <SkeletonList shape="rows" label="Loading the leaderboard…" />
    );
  }

  // Club scope on the Overall board is for the viewer's own represented club only (Decision Log #128).
  // The time period (Weekly / All-time) applies to the Overall board since B-053.
  const overall = tab === "overall";
  const scopeValue: Scope = scope;
  const periodValue: TimePeriod = timePeriod;
  const filtersAreDefault = scope === "global" && timePeriod === "weekly";
  function resetFilters() {
    setScope("global");
    setTimePeriod("weekly");
  }

  // The represented club is always offered, even if it is not on the first page of GET /clubs.
  const clubOptions =
    representedClub && !myClubs.some((c) => c.id === representedClub.id) ? [representedClub, ...myClubs] : myClubs;
  const competitionRows = getCompetitionRows(competitionType, { clubId: tabClubFilterId ?? undefined }, clubOptions);
  const clubContestReady = clubContest !== null && clubContest.clubId === contestClubId;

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
              ? "Competition board shows sample data for now"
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
            <button
              type="button"
              role="radio"
              aria-checked={scopeValue === "global"}
              className={scopeValue === "global" ? "lb-segment lb-segment--active" : "lb-segment"}
              onClick={() => setScope("global")}
            >
              Global
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={scopeValue === "club"}
              disabled={overall && representedClubId === null}
              title={
                overall && representedClubId === null
                  ? "Choose a club to represent in Settings to see the club board"
                  : undefined
              }
              className={scopeValue === "club" ? "lb-segment lb-segment--active" : "lb-segment"}
              onClick={() => setScope("club")}
            >
              By club
            </button>
          </div>
        </div>

        <div className="lb-filter">
          <span className="lb-filter__label">CLUB</span>
          <select
            className="lb-dropdown"
            aria-label="Club"
            disabled={overall || clubOptions.length === 0}
            value={(overall ? representedClubId : tabClubFilterId) ?? ""}
            onChange={(e) => {
              setTabClubId(e.target.value || null);
              if (e.target.value) setScope("club");
            }}
          >
            {clubOptions.length === 0 && <option value="">No clubs joined yet</option>}
            {/* Off Overall, nothing is filtered at Global, so the dropdown does not name a club (Figma, #660). */}
            {clubOptions.length > 0 && !overall && scope === "global" && <option value="">All clubs</option>}
            {clubOptions.length > 0 && representedClubId === null && (overall || scope === "club") && (
              <option value="">No represented club</option>
            )}
            {clubOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {tab === "competition" && (
          <div className="lb-filter">
            <span className="lb-filter__label">COMPETITION TYPE</span>
            <select
              className="lb-dropdown"
              aria-label="Competition type"
              value={competitionType}
              onChange={(e) => setCompetitionType(e.target.value as CompetitionType)}
            >
              <option value="prediction">Prediction</option>
              <option value="commentary">Commentary</option>
            </select>
          </div>
        )}

        <div className="lb-filter">
          <span className="lb-filter__label">TIME PERIOD</span>
          <div className="lb-segmented" role="radiogroup" aria-label="Time period">
            <button
              type="button"
              role="radio"
              aria-checked={periodValue === "weekly"}
              className={periodValue === "weekly" ? "lb-segment lb-segment--active" : "lb-segment"}
              onClick={() => setTimePeriod("weekly")}
            >
              Weekly
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={periodValue === "all-time"}
              className={periodValue === "all-time" ? "lb-segment lb-segment--active" : "lb-segment"}
              onClick={() => setTimePeriod("all-time")}
            >
              All-time
            </button>
          </div>
        </div>
      </div>

      {overall && representedClubId === null && (
        <p className="lb-status lb-status--inline" role="status">
          You don&rsquo;t represent a club yet, so the club board isn&rsquo;t available.{" "}
          <Link to="/settings/account/club-representation">Choose a club to represent</Link>
        </p>
      )}

      {!overall && scope === "club" && clubOptions.length === 0 && (
        <p className="lb-status lb-status--inline" role="status">
          {clubsError
            ? "Couldn't load your clubs. Showing Global instead."
            : "You haven't joined a club yet, so club scope has nothing to show. "}
          <Link to="/clubs">Browse clubs</Link>
        </p>
      )}

      {tab === "contest" &&
        (!contestClubId ? (
          <ContestBoard contest={contest} contestError={contestError} />
        ) : clubContestReady ? (
          <ContestBoard contest={clubContest.data} contestError={clubContest.data === null} clubFiltered />
        ) : (
          <SkeletonList shape="rows" label="Loading the contest…" />
        ))}

      {tab === "overall" &&
        !clubScopeUnavailable &&
        (overallError ? (
          <p className="lb-status lb-status--inline" role="alert">
            Couldn&rsquo;t load the leaderboard right now. Please try again later.
          </p>
        ) : overallRows.length === 0 ? (
          overallLoaded && (
            // Figma 5542:7344 / 5542:7695 (Empty State Card). The frame's copy says "in this club" because it
            // is drawn for By club; the board-wide wording is used when the scope is Global. "Reset filters" is
            // shown only when a filter differs from the default (Global, Weekly), since otherwise it would do
            // nothing.
            <div className="lb-empty-card">
              <span className="lb-empty-card__icon" aria-hidden="true">
                —
              </span>
              <p className="lb-empty-card__title">No ranked players here yet</p>
              <p className="lb-empty-card__body">
                {scope === "club" ? "Nobody in this club" : "Nobody"} has earned points for the selected time
                period yet. Points update every 15 minutes. Check back, or widen the filters.
              </p>
              {!filtersAreDefault && (
                <button type="button" className="lb-empty-card__reset" onClick={resetFilters}>
                  Reset filters
                </button>
              )}
            </div>
          )
        ) : (
          <table className={isMobile ? "lb-table lb-table--overall lb-table--compact" : "lb-table lb-table--overall"}>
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
                // A minor's club arrives as null, like a person with no club: both show a plain dash, never a
                // marker that would hint a club is being withheld.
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
                          {initialsFor(row.publicName)}
                        </span>
                        <span className="lb-player__text">
                          <span className="lb-player__name">
                            {row.publicName}
                            {isYou && <span className="lb-you-tag">You</span>}
                          </span>
                          {isMobile && <span className="lb-player__handle">{clubName ?? "—"}</span>}
                        </span>
                      </div>
                    </td>
                    {!isMobile && <td className="lb-club">{clubName ?? "—"}</td>}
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

      {tab === "overall" && !clubScopeUnavailable && !overallError && overallRows.length > 0 && (
        <p className="lb-note" data-testid="rounded-points-note">
          Points are shown rounded to the nearest whole number. Ranking uses the exact total, so players who show
          the same points can hold different ranks.
        </p>
      )}

      {tab === "competition" && competitionRows.length === 0 && (
        <p className="lb-status lb-status--inline" role="status">
          No entries from this club yet.
        </p>
      )}

      {tab === "competition" && competitionRows.length > 0 && (
        <table className="lb-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Player</th>
              <th scope="col">Club</th>
              <th scope="col">{competitionType === "prediction" ? "Accuracy" : "Votes"}</th>
              <th scope="col">Score</th>
            </tr>
          </thead>
          <tbody>
            {competitionRows.map((row) => (
              <tr key={row.rank} className="lb-row">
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
                      {initialsFor(row.name)}
                    </span>
                    <span className="lb-player__text">
                      <span className="lb-player__name">{row.name}</span>
                      <span className="lb-player__handle">{row.handle}</span>
                    </span>
                  </div>
                </td>
                <td>{row.club}</td>
                <td>{row.metric}</td>
                <td className="lb-points">{formatPoints(row.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === "competition" && (
        <p className="lb-note">
          The Competition board (Prediction / Commentary) isn&rsquo;t live yet. This table shows sample
          data.
        </p>
      )}

      {tab === "overall" && !clubScopeUnavailable && !overallError && overallCursor && (
        <button type="button" className="lb-load-more" onClick={loadMoreOverall} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}

      {tab === "overall" && loadMoreError && (
        <p className="lb-status lb-status--inline" role="alert">
          Couldn&rsquo;t load more players.
        </p>
      )}

      <p className="lb-note">
        Restricted-pending accounts (guardian consent still pending) and minors under review do not appear on this
        board, per Soccernity&rsquo;s safeguarding rules.
      </p>
    </div>
  );
}
