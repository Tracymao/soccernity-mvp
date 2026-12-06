// Small pieces the tournament pages share (TRN-2C): the load state, the status pill, the date and place lines.
// Nothing here names a place, a count or a format. The word for an area comes from the tournament (`areaLabel`).
import { useCallback, useEffect, useState, type ReactNode } from "react";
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

/** The date line under a tournament's name. The API has a start date only, so a finished one says "Started". */
export function whenLine(t: Pick<PublicTournament, "status" | "startDate">): string | null {
  if (!t.startDate) return t.status === "open" || t.status === "draft" ? "Start date to be confirmed" : null;
  const day = formatDay(t.startDate);
  switch (t.status) {
    case "running":
    case "finished":
      return `Started ${day}`;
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
