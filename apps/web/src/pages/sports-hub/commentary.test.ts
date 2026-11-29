import { describe, expect, it } from "vitest";
import type { MatchEvent } from "../../api/sports";
import { availableFilters, buildFeed, type FeedItem } from "./commentary";

const event = (minute: number, type: string, side: "home" | "away", player: string, extra: Partial<MatchEvent> = {}) =>
  ({ minute, addedTime: 0, displayMinute: `${minute}'`, type, side, player, assist: null, detail: null, ...extra }) as MatchEvent;

const match = (homeScore: number, awayScore: number) => ({
  status: "finished" as const,
  statusDetail: "Finished",
  homeScore,
  awayScore,
  homeTeam: { id: "h", name: "Home", logo: null },
  awayTeam: { id: "a", name: "Away", logo: null },
});

const text = (items: FeedItem[]) => items.map((i) => (i.kind === "band" ? i.label : i.title));

describe("commentary feed", () => {
  it("offers only the filters with a matching event; a scored penalty counts as a goal", () => {
    const events = [event(10, "Penalty", "home", "A"), event(20, "VAR Goal Cancelled", "away", "B")];
    expect(availableFilters(events).map((f) => f.key)).toEqual(["all", "goals", "var", "penalties"]);
  });

  it("places the period bands and counts the running score, newest first", () => {
    const events = [
      event(80, "Goal", "away", "C"),
      event(60, "Substitution", "home", "On", { detail: "Replaced Off" }),
      event(45, "Goal", "home", "B", { addedTime: 2 }),
      event(10, "Goal", "away", "A"),
      { ...event(0, "Kick Off", "home", ""), side: null },
    ];
    expect(text(buildFeed(events, match(1, 2), "all"))).toEqual([
      "Full time · Home 1 – 2 Away",
      "C scores – 1 – 2",
      "On (Off)",
      "Half time · Home 1 – 1 Away",
      "B scores – 1 – 1",
      "A scores – 0 – 1",
      "Kick off",
    ]);
  });

  // Filed under the scorer's own team, counting for the opposition; the score check is a guard.
  it.each(["home", "away"] as const)("credits an own goal correctly when filed under %s", (side) => {
    const score = match(0, 1);
    const feed = buildFeed([event(30, "Own Goal", side, "Own")], score, "goals");
    expect(text(feed)).toContain("Own scores – 0 – 1");
    expect(text(feed)).toContain("Half time · Home 0 – 1 Away");
  });

  it("credits own goals to the opposition when both readings fit the score", () => {
    const events = [event(70, "Own Goal", "away", "B"), event(30, "Own Goal", "home", "A")];
    expect(text(buildFeed(events, match(1, 1), "goals"))).toEqual([
      "Full time · Home 1 – 1 Away",
      "B scores – 1 – 1",
      "Half time · Home 0 – 1 Away",
      "A scores – 0 – 1",
      "Kick off",
    ]);
  });

  it("is empty when only the API's own period rows exist", () => {
    expect(buildFeed([{ ...event(0, "Kick Off", "home", ""), side: null }], match(0, 0), "all")).toEqual([]);
  });
});
