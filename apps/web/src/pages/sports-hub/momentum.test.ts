import { describe, expect, it } from "vitest";
import { axisTicks, bestSpell, goalCount, markerRows, mostDangerousMinute } from "./momentum";

const bars = (values: Record<number, [number, number]>) =>
  Array.from({ length: 90 }, (_, i) => ({ minute: i + 1, home: values[i + 1]?.[0] ?? 0, away: values[i + 1]?.[1] ?? 0 }));
const marker = (minute: number, side: "home" | "away", type = "Goal") => ({ minute, side, type, label: type });

describe("momentum calculations", () => {
  const data = bars({ 20: [10, 0], 21: [20, 0], 22: [30, 0], 60: [0, 25], 61: [-15, 0] });

  it("finds each side's best five minutes, its peak and whether it was converted", () => {
    const home = bestSpell(data, [marker(22, "home")], "home");
    expect(home).toMatchObject({ peak: 30, peakMinute: 22, converted: true });
    expect(home!.end - home!.start).toBe(4);
    expect(home!.start).toBeLessThanOrEqual(20);
    expect(bestSpell(data, [marker(70, "away")], "away")).toMatchObject({ peak: 25, converted: false });
    expect(bestSpell(bars({ 5: [-5, 0] }), [], "home")).toBeNull();
  });

  it("names the most dangerous minute and what followed within three minutes", () => {
    expect(mostDangerousMinute(data, [marker(24, "away", "Red Card")])).toMatchObject({
      minute: 22,
      side: "home",
      value: 30,
      followedBy: { minute: 24 },
    });
    expect(mostDangerousMinute(data, [marker(26, "home")])!.followedBy).toBeNull();
    expect(mostDangerousMinute(bars({}), [])).toBeNull();
  });

  it("counts penalties and own goals as goals, but not missed penalties or yellow cards", () => {
    const markers = [
      marker(22, "home", "Penalty"),
      marker(40, "home", "Own Goal"),
      marker(50, "home"),
      marker(55, "home", "Missed Penalty"),
      marker(56, "home", "Yellow Card"),
    ];
    expect(goalCount(markers, "home")).toBe(3);
    expect(bestSpell(data, [marker(22, "home", "Penalty")], "home")!.converted).toBe(true);
    expect(
      mostDangerousMinute(data, [marker(23, "away", "Yellow Card"), marker(24, "home", "Penalty")])!.followedBy,
    ).toMatchObject({ type: "Penalty" });
  });

  it("ticks every 15 minutes with HT at 45, and stacks close markers", () => {
    expect(axisTicks(94).map((t) => t.label)).toEqual(["0'", "15'", "30'", "HT", "60'", "75'", "90'"]);
    const rows = markerRows([marker(10, "home"), marker(12, "away"), marker(60, "home")], 90);
    expect(rows.map((r) => r.map((m) => m.minute))).toEqual([[10, 60], [12]]);
  });
});
