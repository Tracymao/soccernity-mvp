// Labels and small pieces shared by the Tournament screens (TRN-2C). Layout and styles are the Contest admin's (ct-*)
// plus tournaments.css; the dialog is the existing TwoFactorDialog. Nothing here names a place, a count or a format:
// the word for an area is each tournament's own `areaLabel`.
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { AdminApiError } from "../../api/adminClient";
import { countryName } from "../../lib/countries";
import type {
  EntryStatus,
  StageFormat,
  StageScope,
  TournamentDetail,
  TournamentRecord,
  TournamentStatus,
} from "../../api/tournaments";
import "../contest/contest.css";
import "./tournaments.css";

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: "Draft",
  open: "Open",
  running: "Running",
  finished: "Finished",
  cancelled: "Cancelled",
};

export const ENTRY_LABELS: Record<EntryStatus, string> = {
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export const FORMAT_LABELS: Record<StageFormat, string> = {
  knockout: "Knockout",
  groups_knockout: "Groups then knockout",
  round_robin: "Round robin",
};

/** The area label in running text ("any county"). The API stores one label and no plural. */
export const lowerLabel = (areaLabel: string) => (areaLabel.trim() || "area").toLowerCase();

export const scopeLabel = (scope: StageScope, areaLabel: string) =>
  scope === "per_area" ? `Per ${lowerLabel(areaLabel)}` : "Overall";

/** "14 March 2027" from a calendar day (YYYY-MM-DD); the day has no zone of its own. */
export function formatDay(day: string | null): string {
  if (!day) return "Not set";
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Riverside State, Northland". */
export function placeLine(t: Pick<TournamentRecord, "regionName" | "country">): string {
  return [t.regionName?.trim(), countryName(t.country)].filter(Boolean).join(", ");
}

/** Today's calendar day (YYYY-MM-DD) in a time zone; the API's "must be in the future" rule counts from this. */
export function todayIn(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** What stops a draft from opening, in the words the Open callout lists. Empty when it can open. */
export function openBlockers(t: TournamentDetail, now = new Date()): string[] {
  const out: string[] = [];
  if (!t.startDate) out.push("The start date has not been set.");
  else if (t.startDate <= todayIn(t.timezone, now)) out.push("The start date has passed. Choose a later one.");
  if (t.areas.length === 0) out.push(`No ${lowerLabel(t.areaLabel)} has been added.`);
  if (t.stages.length === 0) out.push("No stages have been added.");
  return out;
}

export function StatusPill({ tournament }: { tournament: Pick<TournamentRecord, "status" | "registrationOpen"> }) {
  const closed = tournament.status === "open" && !tournament.registrationOpen;
  const text = closed ? "Registration closed" : STATUS_LABELS[tournament.status];
  const strong = tournament.status === "open" && tournament.registrationOpen;
  return <span className={`ct-pill ${strong ? "ct-pill--strong" : "ct-pill--soft"}`}>{text}</span>;
}

/** Editors and superadmins write; a moderator (or an unknown role) only reads. The server enforces it too. */
export function useCanManageTournaments(): boolean {
  const { admin } = useAdminAuth();
  return admin?.role === "editor" || admin?.role === "superadmin";
}

export function ErrorCallout({ message }: { message: string }) {
  return (
    <div className="ct-callout ct-callout--alert" role="alert">
      <span className="ct-callout__bar" aria-hidden />
      <p>{message}</p>
    </div>
  );
}

/** The API's own words, shown as they come. */
export const messageOf = (err: unknown, fallback = "Something went wrong. Please try again.") =>
  err instanceof AdminApiError ? err.message : fallback;

/**
 * The Organiser cell on the entries list: public name over @username, nothing else about the person. The API's two
 * fields are nullable, so a team with no organiser (or no name or username) is said plainly. Long values are cut by
 * CSS; the full text stays available as the title.
 */
export function OrganiserCell({ name, username }: { name: string | null; username: string | null }) {
  const publicName = name?.trim() || null;
  const handle = username?.trim() || null;
  if (!publicName && !handle) {
    return (
      <span className="tn-organiser">
        <span className="tn-organiser__name">Not available</span>
        <span className="tn-organiser__user">No organiser on this team</span>
      </span>
    );
  }
  return (
    <span className="tn-organiser">
      {publicName ? (
        <span className="tn-organiser__name" title={publicName}>
          {publicName}
        </span>
      ) : null}
      {handle ? (
        <span className="tn-organiser__user" title={`@${handle}`}>
          @{handle}
        </span>
      ) : null}
    </span>
  );
}
