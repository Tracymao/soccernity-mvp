// Decision Log #872: no illustrative sample content ships. Fails if "Sample content", "Sample, not", "lorem" or
// "SAMPLE_" appears in any non-test source file under apps/web/src and apps/admin/src, apart from the allow-list.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_SRC = join(HERE, "..");
const ADMIN_SRC = join(HERE, "..", "..", "..", "admin", "src");

// Each entry: path relative to its src folder -> why it may mention the words.
const ALLOW: Record<string, string> = {};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.(ts|tsx|css)$/.test(name) && !/\.test\.|\.spec\./.test(name) ? [p] : [];
  });
}

describe("no sample content in shipped source", () => {
  const found: string[] = [];
  for (const [root, label] of [[WEB_SRC, "web"], [ADMIN_SRC, "admin"]] as const) {
    for (const file of walk(root)) {
      const key = relative(root, file);
      if (ALLOW[key]) continue;
      const text = readFileSync(file, "utf8");
      if (/Sample content|Sample, not|lorem|SAMPLE_/i.test(text)) found.push(`${label}/${key}`);
    }
  }
  it("finds none outside the allow-list", () => {
    expect(found).toEqual([]);
  });
  it("every allow-list entry still exists and still needs its entry", () => {
    for (const key of Object.keys(ALLOW)) {
      const text = readFileSync(join(WEB_SRC, key), "utf8");
      expect(/Sample content|Sample, not|lorem|SAMPLE_/i.test(text), key).toBe(true);
    }
  });
});
