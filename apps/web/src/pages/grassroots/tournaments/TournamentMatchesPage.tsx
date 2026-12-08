// Public tournament -- Fixtures and Results tabs (TRN-4D). Frames: Fixtures 7858:182455 desktop / 7858:183550 mobile,
// Results 7858:182687 / 7858:183675, knockout with waiting slots 7858:182877 / 7858:183767, empty 7858:183063 /
// 7858:183855, loading 7858:183206 / 7858:183909, other area label (County) 7858:183362 / 7858:183976.
// Routes: /grassroots/tournaments/:id/fixtures and /results. PUBLIC (no sign-in, no token).
//
// Real data: GET /public/tournaments/:id (the title, stages and areas) and GET /public/tournaments/:id/matches (the
// published matches, the tournament's `timezone`, a cursor). Fixtures lists every published match; Results asks for
// `status=finished`. The Area filter is the API's `areaId`; the Stage filter is the API's `stageId` where the public read
// gave a stage id, and otherwise a filter on the stage NAME each match carries. Matches are grouped by their day in the
// tournament's zone. Undecided sides show the slot text the API wrote ("Winner of match 29"); this page never works out
// who plays whom. Nobody is named: a match is two teams and a place.
//
// Differences from the frames, all because the API does not return the data: a finished match has one public word, so
// the chip says "Result in" for every one and never "Final" (see matchShared.tsx).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { listPublicMatches, type PublicMatch } from "../../../api/tournamentMatches";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import MatchRow from "./MatchRow";
import { groupByDay } from "./matchShared";
import { TournamentHeading, TournamentTabs } from "./TournamentTabs";
import { NotFound, ShowMore, messageOf, useShowMore, usePublicTournament } from "./tournamentShared";

/** A display choice, not a rule: the API takes any `limit` up to its own cap. */
export const MATCHES_PAGE_SIZE = 50;

type Mode = "fixtures" | "results";

export default function TournamentMatchesPage({ mode }: { mode: Mode }) {
  const { id } = useParams();
  const { state: tState, tournament, reload } = usePublicTournament(id);
  const [areaId, setAreaId] = useState("");
  const [stageKey, setStageKey] = useState("");
  const [state, setState] = useState<"loading" | "loaded" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<PublicMatch[]>([]);
  const [zone, setZone] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const more = useShowMore();
  const generation = useRef(0);

  const stage = tournament?.stages.find((s) => (s.id ?? s.name) === stageKey) ?? null;
  const stageId = stage?.id;
  const stageName = stage && !stage.id ? stage.name : null;

  const request = useCallback(
    (next: string | null) =>
      listPublicMatches(id ?? "", {
        areaId: areaId || undefined,
        stageId,
        status: mode === "results" ? "finished" : undefined,
        limit: MATCHES_PAGE_SIZE,
        cursor: next,
      }),
    [id, areaId, stageId, mode],
  );

  const load = useCallback(async () => {
    if (!id || tState !== "loaded") return;
    const mine = ++generation.current;
    more.reset();
    setState("loading");
    try {
      const page = await request(null);
      if (mine !== generation.current) return;
      setItems(page.items);
      setZone(page.timezone);
      setCursor(page.nextCursor);
      setState("loaded");
    } catch (err) {
      if (mine !== generation.current) return;
      setError(messageOf(err, "Couldn’t load the matches."));
      setState("error");
    }
  }, [id, tState, request]);

  useEffect(() => {
    void load();
  }, [load]);

  const back = (
    <Link to="/grassroots/tournaments" className="tn-back">
      ← Tournaments
    </Link>
  );

  if (tState === "loading") return <LoadingState variant="page" label="Loading tournament…" />;
  if (tState === "not-found") return <div className="grassroots-page">{back}<NotFound back={null} /></div>;
  if (tState === "error" || !tournament) {
    return (
      <div className="grassroots-page">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this tournament. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }

  const shown = stageName ? items.filter((m) => m.stageName === stageName) : items;
  const timezone = zone ?? "UTC";
  const groups = zone ? groupByDay(shown, timezone) : [];
  const heading = mode === "results" ? "Results" : "Fixtures";

  return (
    <div className="grassroots-page">
      {back}
      <TournamentHeading tournament={tournament} zone={zone} />
      <TournamentTabs tournament={tournament} />

      {(tournament.stages.length > 1 || tournament.areas.length > 1) && (
        <div className="tm-filters">
          {tournament.stages.length > 1 && (
            <label className="tm-field">
              <span className="tm-field__label">Stage</span>
              <select className="tm-select" value={stageKey} onChange={(e) => setStageKey(e.target.value)}>
                <option value="">All stages</option>
                {tournament.stages.map((s, i) => (
                  <option key={`${i}-${s.id ?? s.name}`} value={s.id ?? s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tournament.areas.length > 1 && (
            <label className="tm-field">
              <span className="tm-field__label">{tournament.areaLabel}</span>
              <select className="tm-select" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                <option value="">All</option>
                {tournament.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <section className="tn-stack" aria-labelledby="tm-list-title">
        <h2 className="tn-heading" id="tm-list-title">
          {heading}
        </h2>
        {state === "loading" && <LoadingState variant="section" label={`Loading the ${heading.toLowerCase()}…`} />}
        {state === "error" && (
          <>
            <p className="grassroots-status grassroots-status--error" role="alert">
              {error}
            </p>
            <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={() => void load()}>
              Try again
            </button>
          </>
        )}
        {state === "loaded" && shown.length === 0 && (
          <div className="tn-panel">
            <h3 className="tn-heading">{mode === "results" ? "No results yet" : "No fixtures yet"}</h3>
            <p className="tn-meta">
              {mode === "results"
                ? "Results appear here once matches have been played and the organisers have published them."
                : "Fixtures appear here once the organisers have published them."}
            </p>
          </div>
        )}
        {state === "loaded" &&
          groups.map((group) => (
            <div className="tm-day" key={group.key}>
              <h3 className="tm-day__heading">{group.heading}</h3>
              <ul className="tm-list">
                {group.items.map((m) => (
                  <MatchRow key={m.id} tournamentId={tournament.id} match={m} timezone={timezone} tournamentFinished={tournament.status === "finished"} />
                ))}
              </ul>
            </div>
          ))}
        {state === "loaded" && (
          <ShowMore
            hasMore={cursor !== null}
            state={more.state}
            shownMore={more.shownMore}
            errorText="Couldn’t load more matches."
            endText="That’s every match."
            onShowMore={() =>
              void more.run(
                () => request(cursor),
                (page) => {
                  setItems((current) => [...current, ...page.items]);
                  setCursor(page.nextCursor);
                },
              )
            }
          />
        )}
      </section>
    </div>
  );
}
