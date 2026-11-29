import type { TalentSource, TalentStatus, TalentWeekSummary } from "../../api/talents";

export const SOURCE_LABELS: Record<TalentSource, string> = { community: "Community", contest: "Contest" };
export const STATUS_LABELS: Record<TalentStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  live: "Live",
  ended: "Ended",
};

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "Week 1 · 1–7 Dec 2026". weekEnd is the next week's first day. */
export function weekLabel(week: Pick<TalentWeekSummary, "weekStart" | "weekEnd" | "weekNumber">): string {
  const last = new Date(Date.parse(`${week.weekEnd}T00:00:00Z`) - 24 * 60 * 60 * 1000);
  return `Week ${week.weekNumber} · ${Number(week.weekStart.slice(8))}–${day.format(last)}`;
}

export const statusPill = (status: TalentStatus) =>
  `ac-pill ${status === "live" || status === "scheduled" ? "ac-pill--strong" : "ac-pill--soft"}`;
