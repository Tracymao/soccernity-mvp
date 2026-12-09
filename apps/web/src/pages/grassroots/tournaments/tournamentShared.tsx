// Small pieces the tournament pages share (TRN-2C): the load state, the status pill, the date and place lines.
// Nothing here names a place, a count or a format. The word for an area comes from the tournament (`areaLabel`).
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { countryName } from "../../../lib/countries";
import {
  getPublicTournament,
  TournamentsApiError,
  type PublicTournament,
  type PublicTournamentDetail,
  type TournamentEntryStatus,
} from "../../../api/tournaments";
import "./tournaments.css";

// The same states the Grassroots pages use. There is no "no-session": the public pages never need one.
export type LoadState = "loading" | "loaded" | "error" | "not-found";

/** The area label in running text ("any county"). The API stores one label and no plural. */
export const lowerLabel = (areaLabel: string) => areaLabel.trim().toLowerCase();

/** "a area" is wrong: "an area", "a region". Only the article changes; the label is whatever the organiser typed. */
export const withArticle = (areaLabel: string) => {
  const word = lowerLabel(areaLabel);
  return `${/^[aeiou]/.test(word) ? "an" : "a"} ${word}`;
};

/** "14 March 2027" from a calendar day (YYYY-MM-DD). The day has no time zone of its own, so none is applied. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Riverside State, Northland": the region the admin typed, then the country's name. */
export function placeLine(t: Pick<PublicTournament, "regionName" | "country">): string {
  return [t.regionName?.trim(), countryName(t.country)].filter(Boolean).join(", ");
}

/**
 * The date line under a tournament's name. TRN-4L1: when the detail read carries `startedOn` (the day it was really started,
 * in the tournament's own timezone) a running or finished tournament says "Started 8 December 2026" with that day. Without
 * it (the list read, or a tournament whose start left no record) the planned start date is used, and "Started" stands alone
 * while that date is still ahead.
 */
export function whenLine(t: Pick<PublicTournament, "status" | "startDate"> & { startedOn?: string | null }, now: Date = new Date()): string | null {
  if (t.startedOn && (t.status === "running" || t.status === "finished")) return `Started ${formatDay(t.startedOn)}`;
  if (!t.startDate) return t.status === "open" || t.status === "draft" ? "Start date to be confirmed" : null;
  const day = formatDay(t.startDate);
  switch (t.status) {
    case "running":
    case "finished": {
      // The API sends the planned start date only. A tournament can be started early, so a date still ahead of today
      // would read "Started 9 December" on 8 December. The real date is not known here, so say "Started" alone then.
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      return t.startDate > today ? "Started" : `Started ${day}`;
    }
    case "cancelled":
      return `Was due to start ${day}`;
    default:
      return `Starts ${day}`;
  }
}

export function teamCountLabel(count: number): string {
  if (count === 0) return "No teams yet";
  return count === 1 ? "1 team" : `${count} teams`;
}

type PillKind = "open" | "closed" | "running" | "finished" | "cancelled" | "draft";

export function pillKind(t: Pick<PublicTournament, "status" | "registrationOpen">): PillKind {
  if (t.status === "open") return t.registrationOpen ? "open" : "closed";
  return t.status;
}

const PILL_TEXT: Record<PillKind, string> = {
  open: "Open",
  closed: "Registration closed",
  running: "Running",
  finished: "Finished",
  cancelled: "Cancelled",
  draft: "Not open yet",
};

export function StatusPill({ tournament }: { tournament: Pick<PublicTournament, "status" | "registrationOpen"> }) {
  const kind = pillKind(tournament);
  return <span className={`tn-pill tn-pill--${kind}`}>{PILL_TEXT[kind]}</span>;
}

const ENTRY_TEXT: Record<TournamentEntryStatus, string> = {
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function EntryPill({ status }: { status: TournamentEntryStatus }) {
  return <span className={`tn-pill tn-pill--entry-${status}`}>{ENTRY_TEXT[status]}</span>;
}

/** The sentence in the tinted box under the heading. */
export function stateNote(t: Pick<PublicTournament, "status" | "registrationOpen" | "areaLabel">): string {
  switch (t.status) {
    case "open":
      return t.registrationOpen
        ? `Registration is open. Team organisers can enter a team in any ${lowerLabel(t.areaLabel)}.`
        : "Registration is closed. No more teams can be entered right now.";
    case "running":
      return "This tournament is under way.";
    case "finished":
      return "This tournament has finished.";
    case "cancelled":
      return "This tournament has been cancelled.";
    default:
      return "This tournament has not opened yet.";
  }
}

export function messageOf(err: unknown, fallback: string): string {
  return err instanceof TournamentsApiError ? err.message : fallback;
}

/** One public tournament with the same load states on every page that needs it. A hidden one is "not-found". */
export function usePublicTournament(id: string | undefined) {
  const [state, setState] = useState<LoadState>("loading");
  const [tournament, setTournament] = useState<PublicTournamentDetail | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setState("not-found");
      return;
    }
    setState("loading");
    try {
      setTournament(await getPublicTournament(id));
      setState("loaded");
    } catch (err) {
      setState(err instanceof TournamentsApiError && err.status === 404 ? "not-found" : "error");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return { state, tournament, reload: load };
}

export function NotFound({ back }: { back: ReactNode }) {
  return (
    <div className="grassroots-empty" role="status">
      <p className="grassroots-empty__title">Tournament not found</p>
      <p className="grassroots-empty__body">This tournament may not be open to the public, or the link may be wrong.</p>
      {back}
    </div>
  );
}

// ---------- "Show more" (TRN-2D3; frames 7808:168667 to 7808:169612 for the list, 7809:169183 to 7809:170235 for an area) ----------

/** Page sizes for the two public lists. Display choices, not rules: the API takes any `limit` up to its own cap. */
export const TOURNAMENTS_PAGE_SIZE = 24;
export const AREA_TEAMS_PAGE_SIZE = 50;

export type MoreState = "idle" | "loading" | "error";

/**
 * The state of a list that grows by "Show more". The rows already shown stay on screen while the next page loads and
 * if it fails. `shownMore` is true once at least one extra page was read, which is the only time the end line shows
 * (a short list has neither the button nor the line).
 */
export function useShowMore() {
  const [state, setState] = useState<MoreState>("idle");
  const [shownMore, setShownMore] = useState(false);
  // Bumped when the list starts over, so a page that arrives for an earlier list is dropped.
  const generation = useRef(0);

  const reset = useCallback(() => {
    generation.current += 1;
    setState("idle");
    setShownMore(false);
  }, []);

  /** Runs one page read. `apply` receives the page only if the list was not restarted meanwhile. */
  const run = useCallback(async <P,>(read: () => Promise<P>, apply: (page: P) => void) => {
    const mine = generation.current;
    setState("loading");
    try {
      const page = await read();
      if (mine !== generation.current) return;
      apply(page);
      setShownMore(true);
      setState("idle");
    } catch {
      if (mine === generation.current) setState("error");
    }
  }, []);

  return { state, shownMore, reset, run };
}

/** The button, and under the last row the error or end line. Full width, in the shape of the Grassroots button. */
export function ShowMore({
  hasMore,
  state,
  shownMore,
  onShowMore,
  errorText,
  endText,
}: {
  hasMore: boolean;
  state: MoreState;
  shownMore: boolean;
  onShowMore: () => void;
  errorText: string;
  endText: string;
}) {
  if (!hasMore) {
    return shownMore ? (
      <p className="tn-more__text" role="status">
        {endText}
      </p>
    ) : null;
  }
  return (
    <div className="tn-more">
      {state === "error" ? (
        <p className="tn-more__text" role="alert">
          {errorText}
        </p>
      ) : null}
      <button type="button" className="grassroots-load-more" onClick={onShowMore} disabled={state === "loading"} aria-busy={state === "loading"}>
        {state === "loading" ? "Loading…" : state === "error" ? "Try again" : "Show more"}
      </button>
    </div>
  );
}
