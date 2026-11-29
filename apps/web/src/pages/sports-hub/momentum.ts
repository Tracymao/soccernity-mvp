// Calculations for the Momentum tab (MomentumChart.tsx). Everything comes from the
// API's bars and markers; the API's own numbers are not changed.
import type { MomentumBar, MomentumMarker } from "../../api/sports";

export type Side = "home" | "away";

const SPELL_MINUTES = 5;
// A spell's goal may land just after its window.
const CONVERT_GRACE = 2;
const FOLLOW_WINDOW = 3;

// Only danger above zero is charted; a card's dip below zero draws nothing.
export const valueOf = (bar: MomentumBar, side: Side): number => Math.max(bar[side], 0);

// A scored goal: open play, own goal or penalty ("Missed Penalty" does not match).
export const isGoal = (marker: MomentumMarker) => /^((own )?goal|penalty)$/i.test(marker.type);
export const isCard = (marker: MomentumMarker) => /card/i.test(marker.type);
export const goalCount = (markers: MomentumMarker[], side: Side) =>
  markers.filter((m) => m.side === side && isGoal(m)).length;

export interface Spell {
  start: number;
  end: number;
  peak: number;
  peakMinute: number;
  converted: boolean;
}

// The five-minute window with the highest total for one side; null when it never rose.
export function bestSpell(bars: MomentumBar[], markers: MomentumMarker[], side: Side): Spell | null {
  let best = 0;
  let from = 0;
  const lastStart = Math.max(bars.length - SPELL_MINUTES, 0);
  for (let i = 0; i <= lastStart; i += 1) {
    const total = bars.slice(i, i + SPELL_MINUTES).reduce((sum, bar) => sum + valueOf(bar, side), 0);
    if (total > best) {
      best = total;
      from = i;
    }
  }
  if (best === 0) return null;
  const window = bars.slice(from, from + SPELL_MINUTES);
  const start = window[0].minute;
  const end = window[window.length - 1].minute;
  const top = bars.reduce((a, b) => (valueOf(b, side) > valueOf(a, side) ? b : a));
  return {
    start,
    end,
    peak: Math.round(valueOf(top, side)),
    peakMinute: top.minute,
    converted: markers.some(
      (m) => m.side === side && isGoal(m) && m.minute >= start && m.minute <= end + CONVERT_GRACE,
    ),
  };
}

export interface DangerousMinute {
  minute: number;
  side: Side;
  value: number;
  followedBy: MomentumMarker | null;
}

// The highest single bar on either side (the earlier minute wins a tie).
export function mostDangerousMinute(bars: MomentumBar[], markers: MomentumMarker[]): DangerousMinute | null {
  let best: { minute: number; side: Side; value: number } | null = null;
  for (const bar of bars) {
    for (const side of ["home", "away"] as const) {
      const value = valueOf(bar, side);
      if (value > (best?.value ?? 0)) best = { minute: bar.minute, side, value };
    }
  }
  if (!best) return null;
  const { minute } = best;
  const followedBy =
    markers
      // Goals and red cards only: a booking is not named as what followed.
      .filter((m) => (isGoal(m) || /^red card$/i.test(m.type)) && m.minute > minute && m.minute <= minute + FOLLOW_WINDOW)
      .sort((a, b) => a.minute - b.minute)[0] ?? null;
  return { ...best, value: Math.round(best.value), followedBy };
}

export function axisTicks(lastMinute: number): { minute: number; label: string }[] {
  const ticks = [];
  for (let minute = 0; minute <= lastMinute; minute += 15) {
    ticks.push({ minute, label: minute === 45 ? "HT" : `${minute}'` });
  }
  return ticks;
}

// Puts each marker on the first row where it is clear of the one before it. The gap is a
// share of the chart so pills stay apart on a phone too, and is never under 3 minutes.
export function markerRows(markers: MomentumMarker[], lastMinute: number): MomentumMarker[][] {
  const gap = Math.max(3, Math.ceil(lastMinute * 0.11));
  const rows: MomentumMarker[][] = [];
  for (const marker of [...markers].sort((a, b) => a.minute - b.minute)) {
    const row = rows.find((r) => marker.minute - r[r.length - 1].minute > gap);
    if (row) row.push(marker);
    else rows.push([marker]);
  }
  return rows;
}
