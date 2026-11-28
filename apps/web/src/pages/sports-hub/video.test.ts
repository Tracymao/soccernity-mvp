import { describe, expect, it } from "vitest";
import type { Highlight } from "../../api/sports";
import { categoriesIn, categoryLabel } from "./video";

describe("video categories", () => {
  it("labels known slugs and title-cases the rest", () => {
    expect(categoryLabel("match-highlights")).toBe("Highlights");
    expect(categoryLabel("goal-clip")).toBe("Goals");
    expect(categoryLabel("post-match-content")).toBe("Post-match");
    expect(categoryLabel("fan_REACTION-clip")).toBe("Fan Reaction Clip");
  });

  it("lists only the categories present, once each", () => {
    const items = ["goal-clip", null, "match-highlights", "goal-clip"].map((category) => ({ category }) as Highlight);
    expect(categoriesIn(items)).toEqual(["goal-clip", "match-highlights"]);
  });
});
