import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { colors } from "@soccernity/shared";

// Style guard for the admin sign-in and two-factor family (Decision Log #694, Round C).
// CSS text checks, not a rendered check: they keep the rules the round set from drifting
// (tokens only, nothing under 12px, motion off for reduced motion, readable disabled
// primary, 3:1 field and code-cell borders).
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");
const sheets = ["styles/authForm.css", "pages/AdminLoginPage.css", "pages/two-factor/twoFactor.css"];

type Rgb = [number, number, number];
const hex = (v: string): Rgb => {
  const n = parseInt(v.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: Rgb, share: number, b: Rgb): Rgb => a.map((c, i) => c * share + b[i] * (1 - share)) as Rgb;
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((x) => {
    const s = x / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

const navy = hex(colors.light.brandNavy);
const white: Rgb = [255, 255, 255];
const share = (name: string) => {
  const m = new RegExp(`--${name}:\\s*color-mix\\(in srgb, var\\(--sn-brand-navy\\) (\\d+)%, white\\)`).exec(
    read("styles/authForm.css"),
  );
  if (!m) throw new Error(`--${name} is not a navy/white mix`);
  return Number(m[1]) / 100;
};

describe("admin two-factor stylesheets", () => {
  it.each(sheets)("%s uses tokens only: no hex or rgb colours", (file) => {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
    expect(css.match(/\brgba?\(/g) ?? []).toEqual([]);
  });

  it.each(sheets)("%s sets no font under 12px and no Montserrat", (file) => {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    const sizes = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(sizes.filter((s) => s < 12)).toEqual([]);
    expect(css).not.toMatch(/montserrat/i);
  });

  it("every sheet that animates or transitions has a reduced-motion block", () => {
    for (const file of ["pages/AdminLoginPage.css", "pages/two-factor/twoFactor.css"]) {
      const css = read(file);
      expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    }
  });

  it("uses the 150ms / 240ms / 40ms motion values", () => {
    const css = read("styles/authForm.css");
    expect(css).toMatch(/--admin-auth-motion:\s*150ms/);
    expect(css).toMatch(/--admin-auth-enter-motion:\s*240ms/);
    expect(css).toMatch(/--admin-auth-stagger:\s*40ms/);
  });

  it("disabled primary buttons are guarded against pointer events and stay readable", () => {
    for (const file of ["pages/AdminLoginPage.css", "pages/two-factor/twoFactor.css"]) {
      expect(read(file)).toMatch(/:disabled[^{]*\{[^}]*pointer-events:\s*none/);
    }
    const fill = mix(navy, share("admin-auth-disabled-fill"), white);
    expect(contrast(hex(colors.light.textOnNavy), fill)).toBeGreaterThanOrEqual(4.5);
  });

  it("field and code-cell borders reach 3:1 against white", () => {
    expect(contrast(mix(navy, share("admin-auth-border"), white), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(navy, share("admin-auth-border-hover"), white), white)).toBeGreaterThanOrEqual(3);
    const cells = read("pages/two-factor/twoFactor.css");
    expect(cells).toMatch(/\.tf-code__cell\s*\{[^}]*border:\s*1px solid var\(--admin-auth-border\)/);
    expect(cells).toMatch(/\.tf-code--invalid[^{]*\{[^}]*border:\s*2px solid var\(--sn-text-primary\)/);
  });
});
