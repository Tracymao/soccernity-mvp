import { describe, expect, it } from "vitest";
import { readRecoveryToken } from "./useRecoveryToken";

describe("readRecoveryToken", () => {
  it("reads the token from the fragment", () => {
    expect(readRecoveryToken({ hash: "#token=abc.def", search: "" })).toBe("abc.def");
  });
  it("decodes it", () => {
    expect(readRecoveryToken({ hash: "#token=a+b%2Fc", search: "" })).toBe("a b/c");
  });
  it("prefers the fragment over the query string", () => {
    expect(readRecoveryToken({ hash: "#token=frag", search: "?token=query" })).toBe("frag");
  });
  it("falls back to the query string (emails sent before the fragment links; TODO 2026-12-30)", () => {
    expect(readRecoveryToken({ hash: "", search: "?token=query" })).toBe("query");
  });
  it("is empty when there is none", () => {
    expect(readRecoveryToken({ hash: "", search: "" })).toBe("");
    expect(readRecoveryToken({ hash: "#other=1", search: "" })).toBe("");
    expect(readRecoveryToken({ hash: "#token=%20", search: "" })).toBe("");
  });
});
