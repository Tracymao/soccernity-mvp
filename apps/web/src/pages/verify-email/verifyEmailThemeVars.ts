// CSS custom properties for the Verify Email screens
// (VerifyEmailPage, VerifyEmailPromptPage). Each one points at
// the app's live --sn-* token, so these screens follow the light or dark theme.
// Kept as its own file because each route/flow gets its own scoped set.
import type { CSSProperties } from "react";

export const verifyThemeVars = {
  "--verify-bg": "var(--sn-background-page)",
  "--verify-surface": "var(--sn-background-surface)",
  "--verify-text-primary": "var(--sn-text-primary)",
  "--verify-text-secondary": "var(--sn-text-secondary)",
  "--verify-brand-green": "var(--sn-brand-green)",
  "--verify-brand-navy": "var(--sn-brand-navy)",
  "--verify-text-on-green": "var(--sn-text-on-green)",
  "--verify-green-tint": "var(--sn-green-tint-12)",
  "--verify-green-tint-28": "var(--sn-green-tint-28)",
  "--verify-icon-inactive": "var(--sn-icon-inactive)",
} as unknown as CSSProperties;
