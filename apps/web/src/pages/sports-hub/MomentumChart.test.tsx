import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MomentumChart from "./MomentumChart";

describe("MomentumChart markers", () => {
  const bars = Array.from({ length: 90 }, (_, i) => ({ minute: i + 1, home: 0, away: 0 }));
  const data = {
    updatedAt: null,
    bars,
    markers: [
      { minute: 10, side: "home" as const, type: "Yellow Card", label: "Yellow Card: A" },
      { minute: 30, side: "away" as const, type: "Red Card", label: "Red Card: B" },
      { minute: 50, side: "home" as const, type: "Penalty", label: "Penalty: C" },
      { minute: 70, side: null, type: "Own Goal", label: "Own Goal: D" },
    ],
  };

  it("draws each card in its own colour and tones the goal pills by side", () => {
    const { container, getByTitle, getByRole } = render(
      <MomentumChart data={data} homeTeamName="Home" awayTeamName="Away" />,
    );
    const glyph = (title: string) => getByTitle(title).querySelector(".mc-card-glyph")?.className;

    expect(glyph("Yellow Card: A")).toBe("mc-card-glyph mc-card-glyph--yellow");
    expect(glyph("Red Card: B")).toBe("mc-card-glyph mc-card-glyph--red");
    expect(container.querySelectorAll(".mc-card-glyph")).toHaveLength(2);
    expect(getByTitle("Penalty: C").className).toContain("mc-mo-pill--home");
    expect(getByTitle("Own Goal: D").className).toContain("mc-mo-pill--neutral");
    expect(getByRole("img").getAttribute("aria-label")).toBe("Match momentum chart: Home 1 goals, Away 0 goals");
  });
});
