/* global process */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sliceLegalCopy } from "./legalSlice";
import * as legal from "./legalDocument";

const SOURCE_PATH = path.resolve(process.cwd(), "../../docs/legal-copy-draft-tos-privacy-policy.md");
const raw = fs.readFileSync(SOURCE_PATH, "utf8");

// The two public parts as they stand in the source file, before any change note is taken out.
function rawParts(rawSource: string) {
  const source = rawSource.replace(/\r\n?/g, "\n");
  const between = (startMarker: string, endMarker: string): string => {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    return (end === -1 ? source.slice(start) : source.slice(start, end)).replace(/\n---\s*$/, "").trim();
  };
  return {
    TERMS_MARKDOWN: between("# Soccernity Terms of Service", "## PART B"),
    PRIVACY_MARKDOWN: between("# Soccernity Privacy Policy", "## PART C"),
  };
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

describe("legal copy build-time slice", () => {
  it("the virtual module exports equal sliceLegalCopy on the real file", () => {
    expect({ ...legal }).toEqual(sliceLegalCopy(raw));
  });

  it.each(["TERMS_MARKDOWN", "PRIVACY_MARKDOWN"] as const)("%s loses only the change and internal notes", (key) => {
    // The one open point written inside a note is kept.
    const before = rawParts(raw)[key].replace(/<!--internal-->[\s\S]*?<!--\/internal-->/g, "");
    const expected = before.replace(/\[v0\.[^\]]*?;\s*(OPEN:[^\]]*)\]/g, "[$1]").replace(/\[v0\.[^\]]*\]/g, "");
    expect(words(legal[key])).toBe(words(expected));
  });

  it("strips every note shape, keeping [OPEN] and [PROPOSAL], with LF and with CRLF input", () => {
    const fixture = [
      "# Header",
      "- **Version:** 9.9 (draft, NOT APPROVED). Earlier versions: v0.1 drafted.",
      "",
      "# Soccernity Terms of Service",
      "One. ****[v0.18 CHANGED — #370: built]**** Two (three) **[v0.19 CHANGED, #536]**. Four.",
      "****[v0.18 CHANGED — #368: built]** **[OPEN: counsel to confirm]**** Five.",
      "- **Bullet**: **[v0.18 CHANGED — #479]** six",
      "  **[v0.22 CHANGED, accounts live]** **[v0.23 CHANGED]**",
      "  seven. **[PROPOSAL, carried]**",
      "**[v0.18 CHANGED — built state (B-246); OPEN: no audit, row 15]** Eight.",
      "",
      "---",
      "",
      "## PART B",
      "# Soccernity Privacy Policy",
      "privacy body",
      "",
      "---",
      "",
      "## PART C",
      "counsel notes DISPOSITION",
      "",
    ].join("\n");
    for (const input of [fixture, fixture.replace(/\n/g, "\r\n")]) {
      expect(sliceLegalCopy(input)).toEqual({
        IS_NOT_APPROVED: true,
        SOURCE_VERSION: "9.9",
        TERMS_MARKDOWN: [
          "# Soccernity Terms of Service",
          "One. Two (three). Four.",
          "**[OPEN: counsel to confirm]** Five.",
          "- **Bullet**: six",
          "  seven. **[PROPOSAL, carried]**",
          "**[OPEN: no audit, row 15]** Eight.",
        ].join("\n"),
        PRIVACY_MARKDOWN: "# Soccernity Privacy Policy\nprivacy body",
      });
    }
  });

  it("strips <!--internal--> spans, within a line and across lines", () => {
    const fixture = [
      "# Soccernity Terms of Service",
      "One <!--internal-->(Decision Log #1)<!--/internal-->. Two [OPEN<!--internal-->: counsel to confirm<!--/internal-->]",
      "Three (<!--internal-->B-1; <!--/internal-->see 2). <!--internal-->*A note that runs",
      "over two lines.*<!--/internal--> Four.",
      "## PART B",
      "# Soccernity Privacy Policy",
      "body",
      "## PART C",
    ].join("\n");
    for (const input of [fixture, fixture.replace(/\n/g, "\r\n")]) {
      expect(sliceLegalCopy(input).TERMS_MARKDOWN).toBe(
        "# Soccernity Terms of Service\nOne. Two [OPEN]\nThree (see 2). Four.",
      );
    }
  });

  it("the public text carries no Part C or disposition marker", () => {
    // Part C and the disposition markers are counsel notes. [OPEN and [PROPOSAL
    // legitimately appear inside the rendered Terms and Privacy text.
    for (const text of [legal.TERMS_MARKDOWN, legal.PRIVACY_MARKDOWN]) {
      expect(text).not.toContain("PART C");
      expect(text).not.toContain("DISPOSITION");
    }
  });

  it("only the four public values are exported", () => {
    expect(Object.keys(legal).sort()).toEqual([
      "IS_NOT_APPROVED",
      "PRIVACY_MARKDOWN",
      "SOURCE_VERSION",
      "TERMS_MARKDOWN",
    ]);
  });
});
