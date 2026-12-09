// Motion layer (Decision Log #833): route transitions. Reads the stylesheets, no browser.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const vt = readFileSync(join(src, "styles/viewTransitions.css"), "utf8");
// Comments carry prose; every assertion below reads the rules only.
const rules = vt.replace(/\/\*[\s\S]*?\*\//g, "");

function sheets(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sheets(p);
    return p.endsWith(".css") ? [p] : [];
  });
}

// ProfileImageControl.css is fixed in the A12-C2 sweep (not on main yet when this landed): remove it
// from this list when that PR is on main.
const PENDING_REDUCED_MOTION = ["pages/profile/ProfileImageControl.css"];

describe("viewTransitions.css", () => {
  it("has a prefers-reduced-motion block that stops every view-transition animation", () => {
    const block = rules.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}\s*$/)?.[1] ?? "";
    for (const part of ["group", "old", "new"]) expect(block).toContain(`::view-transition-${part}(*)`);
    expect(block).toMatch(/animation:\s*none/);
  });

  it("animates only opacity and transform", () => {
    const frames = [...rules.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?\})\s*\}/g)].map((m) => m[1]);
    expect(frames.length).toBe(2);
    for (const body of frames) {
      const props = [...body.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
      expect(props.length).toBeGreaterThan(0);
      for (const prop of props) expect(["opacity", "transform"]).toContain(prop);
    }
  });

  it("uses tokens for every duration and easing", () => {
    const bare = rules.replace(/var\([^)]*\)/g, "");
    expect(bare).not.toMatch(/\d(ms|s)\b/);
    expect(bare).not.toMatch(/cubic-bezier|ease/);
    const anims = [...rules.matchAll(/animation:\s*([^;]+);/g)].map((m) => m[1]).filter((a) => a !== "none");
    expect(anims.length).toBe(2);
    for (const a of anims) {
      expect(a).toMatch(/var\(--sn-duration-(fast|base)\)/);
      expect(a).toMatch(/var\(--sn-ease-(in|out)\)/);
    }
  });

  it("names sn-page once, and exits are shorter than entrances", () => {
    expect(rules.match(/view-transition-name:\s*sn-page\s*;/g)?.length).toBe(1);
    expect(rules).toMatch(/::view-transition-old\(sn-page\)\s*\{[^}]*--sn-duration-fast/);
    expect(rules).toMatch(/::view-transition-new\(sn-page\)\s*\{[^}]*--sn-duration-base/);
  });

  it("names nothing while the browser is replaying back or forward", () => {
    const names = [...rules.matchAll(/([^{}]+)\{[^}]*view-transition-name/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    for (const sel of names) expect(sel).toContain(":not([data-sn-pop])");
  });
});

describe("every stylesheet", () => {
  const all = sheets(src);

  it("never uses transition: all", () => {
    const bad = all.filter((f) => /transition\s*:\s*all\b/.test(readFileSync(f, "utf8")));
    expect(bad.map((f) => relative(src, f))).toEqual([]);
  });

  it("has a prefers-reduced-motion rule wherever there are keyframes, transitions or animations", () => {
    const bad = all
      .filter((f) => {
        const text = readFileSync(f, "utf8");
        return /@keyframes|transition\s*:|animation\s*:/.test(text) && !text.includes("prefers-reduced-motion");
      })
      .map((f) => relative(src, f).split("\\").join("/"))
      .filter((f) => !PENDING_REDUCED_MOTION.includes(f));
    expect(bad).toEqual([]);
  });
});
