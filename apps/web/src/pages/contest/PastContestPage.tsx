// One past month (CH-H53, Decision Log #862): the weekly winners week by week, then the month's top 3 or
// "No winner this month". Fed by GET /contest/cycles/:id. Names only (public name, no club); no view, like or comment
// count and no minimum tally is shown. (The response no longer carries the ranking with points for an ended month: CH-H54.)
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ContestApiError, getContestCycle, type ContestCycleDetailResponse } from "../../api/contest";
import LoadingState from "../../components/loading/LoadingState";
import { getStoredAccessToken } from "../../lib/session";
import { monthLabel, notRunLine, ordinalPlace } from "./contestTime";
import WinnerRow from "./WinnerRow";
import "./ContestPage.css";
import "./PastContests.css";

type LoadState = "loading" | "loaded" | "error" | "not-found" | "no-session";

const WEEKS = [1, 2, 3] as const;

export default function PastContestPage() {
  const { cycleId = "" } = useParams();
  const token = getStoredAccessToken();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [data, setData] = useState<ContestCycleDetailResponse | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    try {
      setData(await getContestCycle(token, cycleId));
      setLoadState("loaded");
    } catch (error) {
      setLoadState(error instanceof ContestApiError && error.status === 404 ? "not-found" : "error");
    }
  }, [token, cycleId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loadState === "no-session") {
    return (
      <div className="contest-status" role="status">
        Log in to see past contests. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return <LoadingState variant="page" className="contest-status" label="Loading this contest…" />;
  }

  if (loadState === "not-found" || loadState === "error" || !data) {
    return (
      <div className="contest-page">
        <Link to="/contest/past" className="contest-back">
          &larr; Past contests
        </Link>
        <div className="contest-status contest-status--error" role="alert">
          {loadState === "not-found"
            ? "We couldn’t find that contest."
            : "Couldn’t load this contest. Please try again shortly."}
        </div>
      </div>
    );
  }

  const { cycle, weeklyWinners, forfeitedWeeks, monthlyStandings } = data;
  const forfeited = new Set(forfeitedWeeks.map((w) => w.weekNumber));
  // CH-H54: a week that did not run is named once, in one plain line, and has no list entry (not a forfeit).
  const notRun = new Set(data.notRunWeeks ?? []);
  const didNotRun = notRunLine(data.notRunWeeks);

  return (
    <div className="contest-page">
      <Link to="/contest/past" className="contest-back">
        &larr; Past contests
      </Link>

      <header className="contest-hero">
        <p className="contest-hero__eyebrow">{cycle.monthKey ? monthLabel(cycle.monthKey) : "Past contest"}</p>
        <h1 className="contest-hero__title">{cycle.title}</h1>
      </header>

      <section className="contest-section">
        <h2 className="contest-section__title">Weekly winners</h2>
        {didNotRun ? (
          <p className="contest-section__body" data-testid="past-not-run">
            {didNotRun}
          </p>
        ) : null}
        {WEEKS.filter((week) => !notRun.has(week)).map((week) => {
          const winners = weeklyWinners.filter((w) => w.weekNumber === week);
          return (
            <div key={week} className="past-contest__week">
              <h3 className="past-contest__week-title">Week {week}</h3>
              {winners.length > 0 ? (
                <ul className="contest-winners">
                  {winners.map((w) => (
                    <WinnerRow
                      key={w.entryId}
                      name={w.publicName}
                      label={ordinalPlace(w.position)}
                      to={`/users/${w.userId}`}
                      pictureUrl={w.picture?.url}
                    />
                  ))}
                </ul>
              ) : (
                <p className="contest-section__body">
                  {forfeited.has(week) ? "This week was forfeited. No winners." : "No winners this week."}
                </p>
              )}
            </div>
          );
        })}
      </section>

      <section className="contest-section">
        <h2 className="contest-section__title">Monthly winners</h2>
        {monthlyStandings.length > 0 ? (
          <ul className="contest-winners">
            {monthlyStandings.map((s) => (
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
      </section>
    </div>
  );
}
