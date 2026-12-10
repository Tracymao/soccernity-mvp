// Public tournament -- Tables and Bracket tabs (TRN-4D). Frames: Tables 7859:183745 / 7859:184927 and 7859:184667 /
// 7859:185508; Bracket 7859:185643 to 7859:186863. Routes: /grassroots/tournaments/:id/tables and /bracket. PUBLIC.
//
// Real data: GET /public/tournaments/:id/stages/:stageId/standings (a table per group, paged by a cursor) and
// GET /public/tournaments/:id/stages/:stageId/bracket (rounds, ties, legs). Both need a stage ID. The public tournament read
// carries one per stage since TRN-4E; if a response has none, the tabs that open this page are not drawn (TournamentTabs.tsx)
// and a page reached by its URL says so in a sentence and draws nothing. When a stage has an ID the page lists those stages in a selector and
// the areas in a second one. The server decides what is allowed: a knockout stage has no table, a round-robin stage has no
// bracket, a stage that is "per area" needs an area and an "overall" one refuses one. Each refusal is shown as the server
// words it. This page never computes a table, a pairing or a winner.
//
// Whole-tournament stages: the public read does not carry a stage's scope, so the page asks with the first area and, when the API
// answers `stage_area_not_allowed`, asks again for that stage with no area, remembers that the stage is an overall one (the area
// selector is then left out for it) and shows the real table or bracket. Found by the TRN-4G review: before this, a straight
// knockout cup, or the Finals after group games, showed "This stage is for the whole tournament, so it has no area."
// instead of its bracket.
//
// Default stage: until the visitor picks a stage, the page starts with the first one. If the API says that stage has no bracket
// (a round-robin stage, `stage_has_no_bracket`) or no table (a knockout stage, `stage_has_no_table`), the page moves on to the next
// stage by itself, so the Bracket tab opens on the Finals and the Tables tab on the League. Once every stage has been refused (the
// last one tried stays on screen with its sentence), or once the visitor has chosen a stage, the server's own sentence is shown. Nothing here learns a stage's format any other way.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import {
  getPublicBracket,
  getPublicStandings,
  type PublicBracket,
  type PublicStandings,
  type StandingsTable,
} from "../../../api/tournamentMatches";
import { TournamentsApiError } from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import BracketView from "./BracketView";
import StandingsTables from "./StandingsTables";
import { TournamentHeading, TournamentTabs, stagesWithId } from "./TournamentTabs";
import { NotFound, messageOf, useShowMore, usePublicTournament, ShowMore } from "./tournamentShared";

type Kind = "tables" | "bracket";

/** The API's code for an area sent with a stage that covers the whole tournament. */
const AREA_NOT_ALLOWED = "stage_area_not_allowed";
/** The API's codes for a stage that cannot answer this tab at all. */
const NO_BRACKET = "stage_has_no_bracket";
const NO_TABLE = "stage_has_no_table";

/** A page can end in the middle of a group: its remaining rows come back under the same label and join that card. */
export function mergeTables(current: StandingsTable[], next: StandingsTable[]): StandingsTable[] {
  const out = current.map((t) => ({ ...t, rows: [...t.rows] }));
  for (const t of next) {
    const last = out[out.length - 1];
    if (last && last.groupLabel === t.groupLabel) last.rows.push(...t.rows);
    else out.push({ ...t, rows: [...t.rows] });
  }
  return out;
}

export default function TournamentStagePage({ kind }: { kind: Kind }) {
  const { id = "" } = useParams();
  const { state: tState, tournament, reload } = usePublicTournament(id);
  const [stageId, setStageId] = useState("");
  const [areaId, setAreaId] = useState<string | null>(null);
  const [overallStageIds, setOverallStageIds] = useState<string[]>([]);
  const [skippedStageIds, setSkippedStageIds] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  // TRN-4N. The stage cannot answer this tab at all (a round-robin stage has no bracket, a knockout stage no table).
  // Trying again cannot change that, so the sentence shows with a link to the other tab and no Try again.
  const [cannotAnswer, setCannotAnswer] = useState(false);
  const [standings, setStandings] = useState<PublicStandings | null>(null);
  const [bracket, setBracket] = useState<PublicBracket | null>(null);
  const more = useShowMore();
  const generation = useRef(0);

  const stages = tournament ? stagesWithId(tournament) : [];
  // The visitor's own choice wins; otherwise the first stage this tab has not already been refused for.
  const stage = stages.find((s) => s.id === stageId) ?? stages.find((s) => !skippedStageIds.includes(s.id)) ?? stages[0] ?? null;
  const isOverall = stage !== null && overallStageIds.includes(stage.id);
  const area = isOverall ? "" : areaId ?? tournament?.areas[0]?.id ?? "";

  const load = useCallback(async () => {
    if (!stage || tState !== "loaded") return;
    const mine = ++generation.current;
    more.reset();
    setState("loading");
    setError(null);
    setCannotAnswer(false);
    try {
      if (kind === "tables") {
        const s = await getPublicStandings(id, stage.id, { areaId: area || undefined });
        if (mine !== generation.current) return;
        setStandings(s);
      } else {
        const b = await getPublicBracket(id, stage.id, { areaId: area || undefined });
        if (mine !== generation.current) return;
        setBracket(b);
      }
      setState("loaded");
    } catch (err) {
      if (mine !== generation.current) return;
      if (stageId === "" && err instanceof TournamentsApiError && err.code === (kind === "tables" ? NO_TABLE : NO_BRACKET)) {
        // Not the visitor's choice, so try the next stage. If there is none left, the sentence below is shown.
        const next = stages.find((s) => s.id !== stage.id && !skippedStageIds.includes(s.id));
        if (next) {
          setSkippedStageIds((ids) => (ids.includes(stage.id) ? ids : [...ids, stage.id]));
          return;
        }
      }
      if (area && err instanceof TournamentsApiError && err.code === AREA_NOT_ALLOWED) {
        // A whole-tournament stage: remember it. `area` becomes "" for it, which runs this load again with no area.
        setOverallStageIds((ids) => (ids.includes(stage.id) ? ids : [...ids, stage.id]));
        return;
      }
      setCannotAnswer(err instanceof TournamentsApiError && err.code === (kind === "tables" ? NO_TABLE : NO_BRACKET));
      setError(messageOf(err, kind === "tables" ? "Couldn’t load the table." : "Couldn’t load the bracket."));
      setState("error");
    }
  }, [id, stage?.id, area, kind, tState, stageId, skippedStageIds]);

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

  const title = kind === "tables" ? "Tables" : "Bracket";

  return (
    <div className="grassroots-page">
      {back}
      <TournamentHeading tournament={tournament} />
      <TournamentTabs tournament={tournament} />

      {!stage ? (
        <p className="tn-meta" role="status">
          {kind === "tables" ? "Tables are" : "The bracket is"} not available for this tournament yet.
        </p>
      ) : (
        <>
          <div className="tm-filters">
            {stages.length > 1 && (
              <label className="tm-field">
                <span className="tm-field__label">Stage</span>
                <select className="tm-select" value={stage.id} onChange={(e) => setStageId(e.target.value)}>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {tournament.areas.length > 0 && !isOverall && (
              <label className="tm-field">
                <span className="tm-field__label">{tournament.areaLabel}</span>
                <select className="tm-select" value={area} onChange={(e) => setAreaId(e.target.value)}>
                  {tournament.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                  <option value="">None</option>
                </select>
              </label>
            )}
          </div>

          {state === "loading" && <LoadingState variant="section" label={`Loading the ${title.toLowerCase()}…`} />}
          {state === "error" && (
            <>
              <p className="grassroots-status grassroots-status--error" role="alert">
                {error}
              </p>
              {cannotAnswer ? (
                <Link to={`/grassroots/tournaments/${encodeURIComponent(id)}/${kind === "tables" ? "bracket" : "tables"}`} className="tn-back">
                  {kind === "tables" ? "Go to the Bracket tab" : "Go to the Tables tab"}
                </Link>
              ) : (
                <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={() => void load()}>
                  Try again
                </button>
              )}
            </>
          )}
          {state === "loaded" && kind === "tables" && standings && (
            <>
              {standings.tables.length === 0 ? (
                <div className="tn-panel">
                  <h2 className="tn-heading">No table yet</h2>
                  <p className="tn-meta">A table appears once a result has been published.</p>
                </div>
              ) : (
                <StandingsTables standings={standings} />
              )}
              <ShowMore
                hasMore={standings.nextCursor !== null}
                state={more.state}
                shownMore={more.shownMore}
                errorText="Couldn’t load more of the table."
                endText="That’s every table."
                onShowMore={() =>
                  void more.run(
                    () => getPublicStandings(id, stage.id, { areaId: area || undefined, cursor: standings.nextCursor }),
                    (page) => setStandings((cur) => (cur ? { ...cur, tables: mergeTables(cur.tables, page.tables), nextCursor: page.nextCursor } : page)),
                  )
                }
              />
            </>
          )}
          {state === "loaded" && kind === "bracket" && bracket && (
            bracket.rounds.length === 0 ? (
              <div className="tn-panel">
                <h2 className="tn-heading">No bracket yet</h2>
                <p className="tn-meta">The bracket appears once its matches have been published.</p>
              </div>
            ) : (
              <BracketView bracket={bracket} />
            )
          )}
        </>
      )}
    </div>
  );
}
