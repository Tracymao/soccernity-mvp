import { describe, expect, it } from "vitest";
import { countryName, profileCountryOptions } from "./countries";

describe("countries", () => {
  it("lists the 249 assignable countries, alphabetical, each with a code and a name", () => {
    const options = profileCountryOptions();
    expect(options).toHaveLength(249);
    expect(new Set(options.map((o) => o.code)).size).toBe(249);
    const names = options.map((o) => o.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(options.find((o) => o.code === "KE")?.name).toBe("Kenya");
  });

  it("names a code in either case and falls back to the code when the runtime cannot name it", () => {
    expect(countryName("gb")).toBe(countryName("GB"));
    expect(countryName("GB")).toContain("United Kingdom");
    expect(countryName("not a code")).toBe("NOT A CODE");
  });
});
