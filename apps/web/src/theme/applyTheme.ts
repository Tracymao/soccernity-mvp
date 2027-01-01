// Bridges @soccernity/shared's design tokens (Sprint D output, mirrored
// from the Figma "Soccernity Theme" variable collection) into CSS custom
// properties the rest of apps/web reads from.
//
// Do not hardcode colour values in components -- add a mapping entry here
// once, then reference `var(--sn-*)` everywhere else. That's what keeps a
// future token change (e.g. a contrast fix in packages/shared) applying
// across the app without a second pass through every screen.
//
// Which mode is applied (the device's, or the one chosen in Settings) is
// decided in lib/themePref.ts.
import { colors } from "@soccernity/shared";

export type ThemeMode = keyof typeof colors;

type Palette = (typeof colors)[ThemeMode];

const CSS_VAR_MAP: Record<keyof Palette, string> = {
  brandGreen: "--sn-brand-green",
  brandNavy: "--sn-brand-navy",
  backgroundPage: "--sn-background-page",
  backgroundSurface: "--sn-background-surface",
  textPrimary: "--sn-text-primary",
  textSecondary: "--sn-text-secondary",
  textOnGreen: "--sn-text-on-green",
  textOnNavy: "--sn-text-on-navy",
  greenTint12: "--sn-green-tint-12",
  greenTint28: "--sn-green-tint-28",
  iconInactive: "--sn-icon-inactive",
  // Overlay family (Figma color/overlay/scrim + color/shadow/*, Decision
  // Log #352/#353).
  overlayScrim: "--sn-overlay-scrim",
  shadowAmbient: "--sn-shadow-ambient",
  shadowElevated: "--sn-shadow-elevated",
  shadowKey: "--sn-shadow-key",
  semanticAlert: "--sn-semantic-alert",
  buttonPrimaryBg: "--sn-button-primary-bg",
  buttonPrimaryText: "--sn-button-primary-text",
};

export function applyTheme(mode: ThemeMode = "light"): void {
  const palette = colors[mode];
  const root = document.documentElement;

  (Object.keys(palette) as Array<keyof Palette>).forEach((key) => {
    root.style.setProperty(CSS_VAR_MAP[key], palette[key]);
  });

  root.dataset.theme = mode;
}
