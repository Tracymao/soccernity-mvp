// Placeholder text has a colour of its own in both themes, not the browser's grey. Reads CSS only.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "global.css"), "utf8");

describe("global.css placeholder text", () => {
  it("gives every input and textarea the secondary text colour at full opacity, as the weakest rule", () => {
    const rule = /:where\(input, textarea\)::placeholder\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/color: var\(--sn-text-secondary\);/);
    expect(rule).toMatch(/opacity: 1;/);
  });
});
