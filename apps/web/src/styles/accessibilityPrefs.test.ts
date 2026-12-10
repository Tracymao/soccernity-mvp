// Decision Log #878: the accessibility stylesheet. Reads CSS only.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const SRC = join(HERE, "..");
const css = readFileSync(join(HERE, "accessibilityPrefs.css"), "utf8");
const squash = (text: string) => text.replace(/\s+/g, "");
const cssSquashed = squash(css);
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

function allCss(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? allCss(p) : p.endsWith(".css") ? [p] : [];
  });
}

describe("accessibilityPrefs.css", () => {
  it("changes the colour tokens under data-contrast, tokens only (no hex, no rgb)", () => {
    const block = css.slice(css.indexOf(':root[data-contrast="more"] {'), css.indexOf("/* Focus ring"));
    for (const token of ["--social-border", "--social-border-hover", "--sn-text-secondary", "--sn-icon-inactive"]) {
      expect(block).toContain(token);
    }
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(css).toMatch(/:focus-visible\s*\{\s*outline-width: 3px/);
  });

  it("has the blanket reduced-motion rule and the duration tokens", () => {
    for (const token of ["--sn-duration-fast", "--sn-duration-base", "--sn-duration-slow", "--social-fast", "--social-enter"]) {
      expect(css).toMatch(new RegExp(`${token}: 0\\.01ms`));
    }
    for (const decl of ["animation-duration", "animation-delay", "transition-duration", "transition-delay"]) {
      expect(css).toMatch(new RegExp(`${decl}: 0\\.01ms !important`));
    }
    expect(css).toContain("animation-iteration-count: 1 !important");
    expect(css).toContain("scroll-behavior: auto !important");
  });

  it("every selector in every device-only reduced-motion block has a data-motion mirror", () => {
    let blocks = 0;
    for (const file of allCss(SRC)) {
      if (file.endsWith("accessibilityPrefs.css")) continue;
      const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      const re = /@media[^{]*prefers-reduced-motion:\s*reduce[^{]*\{/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        blocks += 1;
        let depth = 1;
        let i = m.index + m[0].length;
        const start = i;
        while (depth && i < text.length) {
          depth += (text[i] === "{" ? 1 : 0) - (text[i] === "}" ? 1 : 0);
          i += 1;
        }
        const body = text.slice(start, i - 1);
        for (const rule of body.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
          const sel = rule[1].trim();
          if (!sel || sel.startsWith("@media")) continue;
          for (const one of sel.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)) {
            const bare = one === ":root" ? "" : one;
            const want = bare.startsWith("::view-transition") ? `:root[data-motion="reduced"]${bare}` : `:root[data-motion="reduced"]${bare ? " " + bare : ""}`;
            expect(cssSquashed.includes(squash(want)), `${file}: ${one}`).toBe(true);
          }
        }
      }
    }
    expect(blocks).toBeGreaterThan(50);
  });

  it("no font size under 12px and no new hex colour", () => {
    expect(css).not.toMatch(/font-size:\s*(\d|1[01])px/);
    expect(cssNoComments).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
