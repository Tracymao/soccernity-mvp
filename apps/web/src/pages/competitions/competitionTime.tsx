// Competition times are shown in Europe/London whatever the viewer's own clock says, as the Contest's are.
import { londonClock } from "../contest/contestTime";

/** "Sat 6 Dec, 18:00" (London). Empty for an unreadable value. */
export function londonShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${londonClock(iso)}`;
}

/** The London date and time, with the UTC value kept on the element. */
export function CompetitionTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{londonShortDateTime(iso)}</time>;
}
