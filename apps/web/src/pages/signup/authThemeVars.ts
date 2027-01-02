// CSS custom properties for the signup entry flow (Age Gate, Guardian Details,
// Register, and Create Profile, which reuses the same shell). Each one points
// at the app's live --sn-* token, so the flow follows the light or dark theme.
//
// Why component-local names at all: this flow predates src/theme/applyTheme.ts
// and scopes its own set, which also keeps the Register step's older Figma
// frame (407:1051, raw indigo fills outside the two-colour palette, CLAUDE.md
// non-negotiable #3) mapped onto brand navy rather than invented hex. The name
// lightAuthThemeVars is historical.
import type { CSSProperties } from "react";

export const lightAuthThemeVars = {
  "--signup-bg": "var(--sn-background-page)",
  "--signup-surface": "var(--sn-background-surface)",
  "--signup-text-primary": "var(--sn-text-primary)",
  "--signup-text-secondary": "var(--sn-text-secondary)",
  "--signup-brand-green": "var(--sn-brand-green)",
  "--signup-brand-navy": "var(--sn-brand-navy)",
  "--signup-text-on-green": "var(--sn-text-on-green)",
  "--signup-green-tint": "var(--sn-green-tint-12)",
  "--signup-icon-inactive": "var(--sn-icon-inactive)",
} as unknown as CSSProperties;
