// Pieces shared by the tournament match screens (TRN-4D): the status words, the sides of a match, the tab row, the frame that loads
// one tournament, and the helpers that put a refusal into words. Nothing here names a place, a count, a points value or a group
// size: every number is the tournament's own, read from the API.
import { type ReactNode } from "react";
import { Link, useParams } from "react-router";
import AdminPageHeader from "../../../layout/AdminPageHeader";
import { can, useCan, useRequiredAdminRole } from "../../../auth/adminRoles";
import { mayOpenPath } from "../../../auth/routeAccess";
import { getTournament, type TournamentDetail } from "../../../api/tournaments";
import { errorCode, type MatchSide, type MatchStatus, type StaffMatch } from "../../../api/tournamentMatches";
import { AdminApiError } from "../../../api/adminClient";
import { useAsyncData } from "../../contest/contestShared";
import { ErrorCallout, StatusPill } from "../tournamentShared";
import { SUPERADMIN_ONLY_MESSAGE } from "../../../auth/adminRoles";
import "../../contest/contest.css";
import "../tournaments.css";
import "./matches.css";

export const MATCH_STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: "Scheduled",
  postponed: "Postponed",
  cancelled: "Cancelled",
  result_entered: "Result in",
  confirmed: "Confirmed",
  disputed: "Disputed",
};

export function MatchStatusPill({ status }: { status: MatchStatus }) {
  const strong = status === "confirmed";
  const alert = status === "disputed";
  return (
    <span className={`ct-pill ${strong ? "ct-pill--strong" : alert ? "ct-pill--outline" : "ct-pill--soft"}`} data-status={status}>
      {alert ? <span className="tn-chip--alert" aria-hidden /> : null}
      {MATCH_STATUS_LABELS[status]}
    </span>
  );
}

/** A side as text: the team, else the waiting slot ("winner of match 3"), else "To be decided". */
export function sideText(side: MatchSide): string {
  return side.teamName ?? side.slot ?? "To be decided";
}

export function SideCell({ side }: { side: MatchSide }) {
  if (side.teamName) {
    return (
      <span className="tm-side">
        <span className="ct-cell--primary">{side.teamName}</span>
        {side.areaName ? <span className="ct-cell--secondary">{side.areaName}</span> : null}
      </span>
    );
  }
  return <span className="tm-side tm-side__slot">{side.slot ?? "To be decided"}</span>;
}

/** "3 – 1", "3 – 3 (4–2 on penalties)", "Walkover" text for a staff match, or the empty string with no result. */
export function scoreText(match: Pick<StaffMatch, "result">): string {
  const r = match.result;
  if (!r) return "";
  const score = r.homeScore !== null && r.awayScore !== null ? `${r.homeScore} – ${r.awayScore}` : "";
  const pens = r.homePenalties !== null && r.awayPenalties !== null ? ` (${r.homePenalties}–${r.awayPenalties} on penalties)` : "";
  return r.type === "walkover" ? `Walkover${score ? `, ${score}` : ""}` : `${score}${pens}`;
}

export const matchTitle = (m: Pick<StaffMatch, "home" | "away">) => `${sideText(m.home)} v ${sideText(m.away)}`;

/** Something the page itself found missing before sending anything. Its message is shown as written. */
export class FormProblem extends Error {}

/**
 * A refusal in words. The API's own message is shown as it comes; the one code the Console words itself is `superadmin_only`
 * (an admin acting on an admin or super admin account), so the page says the same thing wherever it appears.
 */
export function refusalText(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (errorCode(err) === "superadmin_only") return SUPERADMIN_ONLY_MESSAGE;
  if (err instanceof FormProblem) return err.message;
  return err instanceof AdminApiError ? err.message : fallback;
}

/** True for the 403 the API gives a role that may not use the route. */
export const isForbidden = (err: unknown) => err instanceof AdminApiError && err.status === 403;
/** True for the 409 the API gives a match that changed under the page. */
export const isConflict = (err: unknown) => err instanceof AdminApiError && err.status === 409;

export function TournamentTabsBar({ id, active }: { id: string; active: "details" | "entries" | "matches" | "standings" }) {
  const tabs: Array<[typeof active, string, string]> = [
    ["details", "Details", `/tournaments/${id}`],
    ["entries", "Entries", `/tournaments/${id}/entries`],
    ["matches", "Matches", `/tournaments/${id}/matches`],
    ["standings", "Standings", `/tournaments/${id}/standings`],
  ];
  // Only the tabs the signed-in role can open (founder default 2026-12-23): the same route rules as the page guard.
  const role = useRequiredAdminRole();
  return (
    <nav className="tn-tabs tm-tabs" aria-label="Tournament sections">
      {tabs.filter(([, , to]) => mayOpenPath(role, to)).map(([key, label, to]) => (
        <Link key={key} to={to} className="tn-tab" aria-current={active === key ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function useWorksMatches(): boolean {
  return useCan(can.workMatches);
}

/**
 * True once the tournament is finished (TRN-4F1: every match write then answers a plain 409 "This tournament is finished." for every
 * role, except the match reopen). The Console draws the match write controls disabled so nobody finds out by pressing them; the API
 * still refuses, and its words are shown if a stale page tries anyway.
 */
export const isTournamentFinished = (t: Pick<TournamentDetail, "status">): boolean => t.status === "finished";

/** The plain sentence a finished tournament shows where its match controls were (frame 21i). */
export function FinishedNotice({ title = "This tournament is finished" }: { title?: string }) {
  return (
    <div className="ct-callout tm-finished" role="note" data-testid="tournament-finished-notice">
      <span className="ct-callout__bar" aria-hidden />
      <div>
        <strong className="tm-finish__lead">{title}</strong>
        <p>Results can no longer be entered or changed, and the stages are marked finished.</p>
      </div>
    </div>
  );
}

/**
 * Wraps the controls of a match write page. Once the tournament is finished it shows the notice and puts the controls in a
 * disabled fieldset (every field and button inside is disabled by the browser itself; nothing is hidden, so a person can still read
 * what was entered).
 */
export function WritesClosed({ closed, children }: { closed: boolean; children: ReactNode }) {
  if (!closed) return <>{children}</>;
  return (
    <>
      <FinishedNotice />
      <fieldset className="tm-closed" disabled>
        {children}
      </fieldset>
    </>
  );
}

/** A link that is a disabled button once the tournament is finished (a link cannot be disabled). Same look either way. */
export function WriteLink({ closed, to, className, children }: { closed: boolean; to: string; className: string; children: ReactNode }) {
  if (closed) {
    return (
      <button type="button" className={className} disabled>
        {children}
      </button>
    );
  }
  return (
    <Link className={className} to={to}>
      {children}
    </Link>
  );
}

/**
 * Loads the tournament (name, zone, areas, stages) for a match screen and draws the page header, the back link and the loading,
 * not-found and error states. `children` receives the loaded tournament.
 */
export function TournamentFrame({
  active,
  children,
  title = "Tournaments",
  back,
}: {
  active?: "details" | "entries" | "matches" | "standings";
  children: (t: TournamentDetail, reload: () => void) => ReactNode;
  title?: string;
  back?: { to: string; label: string };
}) {
  const { id = "" } = useParams();
  const { data, loading, error, errorStatus, reload } = useAsyncData(() => getTournament(id), [id]);
  const backLink = (
    <div className="ct-back">
      <Link to={back?.to ?? "/tournaments"}>{back?.label ?? "← Tournaments"}</Link>
    </div>
  );
  if (!data) {
    return (
      <>
        <AdminPageHeader title={title} />
        <div className="ct-page">
          {backLink}
          {loading ? <p className="ct-loading">Loading tournament…</p> : null}
          {error ? <ErrorCallout message={errorStatus === 404 ? "Tournament not found." : error} /> : null}
          {error && errorStatus !== 404 ? (
            <button type="button" className="ct-link ct-link--button" onClick={reload}>
              Try again
            </button>
          ) : null}
        </div>
      </>
    );
  }
  return (
    <>
      <AdminPageHeader title={title} />
      <div className="ct-page">
        {backLink}
        <div className="tn-head">
          <div className="tn-head__title">
            <h2>{data.name}</h2>
            <StatusPill tournament={data} />
          </div>
        </div>
        {active ? <TournamentTabsBar id={data.id} active={active} /> : null}
        {children(data, reload)}
      </div>
    </>
  );
}

/** "Group A", "Round 2", the round label, whichever the match has. */
export function roundText(m: Pick<StaffMatch, "groupLabel" | "round" | "roundLabel">): string {
  return [m.groupLabel, m.roundLabel ?? (m.round !== null ? `Round ${m.round}` : null)].filter(Boolean).join(" · ");
}
