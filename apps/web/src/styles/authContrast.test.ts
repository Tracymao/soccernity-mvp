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

const fillShare = /\.sn-auth-field__input\s*\{[^}]*background-color:\s*color-mix\(in srgb, var\(--sn-text-primary\) (\d+)%, transparent\)/.exec(
  read("components/auth/Auth.css"),
)?.[1];
const borderShare = /--auth-border:\s*color-mix\(in srgb, var\(--sn-brand-navy\) (\d+)%, white\)/.exec(
  read("styles/authForm.css"),
)?.[1];

const fills: [string, Rgba][] = [
  ["white", white],
  ["green-tint", over(parse(light.greenTint12), white)],
  ["navy-5%", over([navy[0], navy[1], navy[2], fillShare ? Number(fillShare) / 100 : NaN], white)],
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
    expect(rule(".tf-link")).toContain("color: var(--sn-text-primary)");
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

// Verify Email and Club Picker (Decision Log #697). Every pair below is computed from the real token values
// (and the real mixes written in the two sheets), the same arithmetic as the blocks above; nothing is measured on screen.
describe("verify email and club picker contrast", () => {
  const verify = read("pages/verify-email/VerifyEmail.css");
  const club = read("pages/signup/ClubPickerStep.css");
  const ruleIn = (sheet: string, selector: string) =>
    new RegExp(`${selector.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(sheet)?.[1] ?? "";
  const share = Number(borderShare) / 100;
  const border = over([navy[0], navy[1], navy[2], share], [255, 255, 255, 1]);
  const hoverShare = Number(/--auth-border-hover:\s*color-mix\(in srgb, var\(--sn-brand-navy\) (\d+)%, white\)/.exec(read("styles/authForm.css"))?.[1]) / 100;
  const borderHover = over([navy[0], navy[1], navy[2], hoverShare], [255, 255, 255, 1]);
  const tint = over(parse(light.greenTint12), white);
  const tint28 = over(parse(light.greenTint28), white);
  const secondary = (fill: Rgba) => over(parse(light.textSecondary), fill);
  /** color-mix(in srgb, a x%, b): a plain channel mix. */
  const mix = (a: Rgba, pct: number, b: Rgba): Rgba => [0, 1, 2].map((i) => a[i] * pct + b[i] * (1 - pct)).concat(1) as Rgba;

  it.each([
    [verify, ".verify-button--secondary"],
    [club, ".club-picker__search-bar"],
    [club, ".club-picker__load-more"],
  ])("a control border is drawn with the shared mix", (sheet, selector) => {
    expect(ruleIn(sheet, selector)).toContain("border: 1px solid var(--auth-border)");
  });

  it("the joining button border uses the shared mix too", () => {
    expect(ruleIn(club, ".club-picker__join-button--joining")).toContain("border-color: var(--auth-border)");
  });

  it("the control border is at least 3:1 on white, and the hover border on white and on the green-tint hover fill", () => {
    expect(contrast(border, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(borderHover, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(borderHover, tint)).toBeGreaterThanOrEqual(3);
  });

  it("the page text pairs are at least 4.5:1 (primary, secondary and the muted link text on white and on the tint card)", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(secondary(white), white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(secondary(tint), tint)).toBeGreaterThanOrEqual(4.5);
    expect(ruleIn(verify, ".verify-page .verify-link-button:disabled")).toContain("color: var(--verify-text-secondary)");
  });

  it("the step number (navy 12px) on its green-tint-28 circle is at least 4.5:1", () => {
    expect(contrast(navy, tint28)).toBeGreaterThanOrEqual(4.5);
  });

  it("navy text on the green button, and on its darkened hover mix, is at least 4.5:1", () => {
    const hover = mix(navy, 0.08, green);
    expect(ruleIn(verify, ".verify-button--primary:hover")).toContain("color-mix(in srgb, var(--verify-brand-navy) 8%, var(--verify-brand-green))");
    expect(ruleIn(club, ".club-picker__continue:hover:not(:disabled)")).toContain("color-mix(in srgb, var(--picker-brand-navy) 8%, var(--picker-brand-green))");
    expect(contrast(navy, green)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, hover)).toBeGreaterThanOrEqual(4.5);
  });

  it("Joined (navy on green-tint) and Joining (secondary text on white) are at least 4.5:1, so neither depends on opacity", () => {
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(secondary(white), white)).toBeGreaterThanOrEqual(4.5);
    expect(ruleIn(club, ".club-picker__join-button--joined")).not.toContain("opacity");
    expect(ruleIn(club, ".club-picker__join-button--joining")).not.toContain("opacity");
  });

  it("the disabled Continue text (navy 75% on white) on its lighter green fill, and the disabled Load more text, are at least 4.5:1", () => {
    const rule = ruleIn(club, ".club-picker__continue:disabled");
    expect(rule).toContain("color-mix(in srgb, var(--picker-brand-green) 25%, var(--picker-surface))");
    expect(rule).toContain("color: color-mix(in srgb, var(--picker-text-primary) 75%, var(--picker-surface))");
    expect(rule).not.toContain("opacity");
    expect(contrast(mix(navy, 0.75, white), mix(green, 0.25, white))).toBeGreaterThanOrEqual(4.5);
    expect(ruleIn(club, ".club-picker__load-more:disabled")).toContain("color: var(--picker-text-secondary)");
    expect(contrast(secondary(white), white)).toBeGreaterThanOrEqual(4.5);
  });

  it("the search placeholder is the secondary text token at full opacity, at least 4.5:1 on the field", () => {
    const rule = ruleIn(club, ".club-picker__search::placeholder");
    expect(rule).toContain("color: var(--picker-text-secondary)");
    expect(rule).toContain("opacity: 1");
    expect(contrast(secondary(white), white)).toBeGreaterThanOrEqual(4.5);
  });
});

// Round D close-out (Decision Log #699). Computed from the real token values and the real border mix, like the blocks above;
// nothing is measured on screen. The guardian approval checkbox sits on the green-tint consent row.
describe("guardian approval checkbox contrast", () => {
  const share = Number(borderShare) / 100;
  const border = over([navy[0], navy[1], navy[2], share], [255, 255, 255, 1]);
  const row = over(parse(light.greenTint12), white);

  it("its box border is at least 3:1 on the green-tint row and on white (WCAG 1.4.11)", () => {
    expect(contrast(border, row)).toBeGreaterThanOrEqual(3);
    expect(contrast(border, white)).toBeGreaterThanOrEqual(3);
  });

  it("the navy tick on the green fill is at least 3:1, and the navy focus ring on the row is at least 3:1", () => {
    expect(contrast(navy, green)).toBeGreaterThanOrEqual(3);
    expect(contrast(navy, row)).toBeGreaterThanOrEqual(3);
  });

  it("the label (navy on the green-tint row) is at least 4.5:1", () => {
    expect(contrast(navy, row)).toBeGreaterThanOrEqual(4.5);
  });
});
