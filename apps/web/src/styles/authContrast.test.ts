import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { colors } from "@soccernity/shared";

// Contrast guard for the core auth pages (Decision Log #680). The values come from the light
// theme tokens, the border mix from authForm.css and the navy-5% fill from Auth.css, so a
// change to any of them that drops a pair below its minimum fails here.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");

type Rgba = [number, number, number, number];

function parse(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!rgb) throw new Error(`unreadable colour: ${value}`);
  const [r, g, b, a = 1] = rgb[1].split(",").map(Number);
  return [r, g, b, a];
}

/** `top` painted over an opaque `bottom`. */
function over(top: Rgba, bottom: Rgba): Rgba {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1) as Rgba;
}

function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
}

const light = colors.light;
const navy = parse(light.brandNavy);
const green = parse(light.brandGreen);
const white = parse(light.backgroundSurface);

const navyFill = /\.sn-auth-field__input\s*\{[^}]*background-color:\s*(rgba\([^)]*\))/.exec(
  read("components/auth/Auth.css"),
)?.[1];
const borderShare = /--auth-border:\s*color-mix\(in srgb, var\(--sn-brand-navy\) (\d+)%, white\)/.exec(
  read("styles/authForm.css"),
)?.[1];

const fills: [string, Rgba][] = [
  ["white", white],
  ["green-tint", over(parse(light.greenTint12), white)],
  ["navy-5%", over(parse(navyFill ?? "unset"), white)],
];

describe("core auth contrast", () => {
  it.each(fills)("navy text on %s is at least 4.5:1", (_name, fill) => {
    expect(contrast(navy, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it("navy on the green button is at least 4.5:1", () => {
    expect(contrast(parse(light.textOnGreen), green)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, green)).toBeGreaterThanOrEqual(4.5);
  });

  it("white on navy is at least 4.5:1", () => {
    expect(contrast(parse(light.textOnNavy), navy)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(fills)("the field border on %s is at least 3:1", (_name, fill) => {
    expect(borderShare).toBeDefined();
    const share = Number(borderShare) / 100;
    const border = over([navy[0], navy[1], navy[2], share], [255, 255, 255, 1]);
    expect(contrast(border, fill)).toBeGreaterThanOrEqual(3);
  });

  it.each(fills)("placeholder (secondary text) on %s is at least 4.5:1", (_name, fill) => {
    expect(contrast(over(parse(light.textSecondary), fill), fill)).toBeGreaterThanOrEqual(4.5);
  });

  it("the green accent on navy is at least 3:1", () => {
    expect(contrast(green, navy)).toBeGreaterThanOrEqual(3);
  });
});

// Two-factor pages (Decision Log #694). The sheet must paint its borders with the shared mix, and the
// text it puts on the green-tint banner must hold 4.5:1; the border mix itself is measured above.
describe("two-factor contrast", () => {
  const sheet = read("pages/twoFactor/twoFactor.css");
  const rule = (selector: string) =>
    new RegExp(`${selector.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(sheet)?.[1] ?? "";
  const share = Number(borderShare) / 100;
  const border = over([navy[0], navy[1], navy[2], share], [255, 255, 255, 1]);
  const tint = over(parse(light.greenTint12), white);

  it.each([".tf-input", ".tf-code__digit", ".tf-qr", ".tf-codes__item", ".tf-key"])(
    "%s draws its border with the shared mix",
    (selector) => {
      expect(rule(selector)).toContain("border: 1px solid var(--auth-border)");
    },
  );

  it("the field and code-box border on white is at least 3:1", () => {
    expect(contrast(border, white)).toBeGreaterThanOrEqual(3);
  });

  it("the setup-key border on the green-tint fill is at least 3:1", () => {
    expect(contrast(border, tint)).toBeGreaterThanOrEqual(3);
  });

  it("the link text (navy) on the banner and callout fill is at least 4.5:1", () => {
    expect(rule(".tf-link")).toContain("color: var(--sn-brand-navy)");
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("the banner title and body text on the banner fill is at least 4.5:1", () => {
    expect(contrast(parse(light.textPrimary), tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(over(parse(light.textSecondary), tint), tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("the 2px invalid code-box border (navy) on white is at least 3:1", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(3);
  });
});
