// CSS custom properties for the guardian-consent screens
// (GuardianConsentPage, GuardianConsentConfirmPage, CardVerificationPanel). Each one points at
// the app's live --sn-* token, so these screens follow the light or dark theme.
// Kept as its own file because each route/flow gets its own scoped set.
import type { CSSProperties } from "react";

export const consentThemeVars = {
  "--consent-bg": "var(--sn-background-page)",
  "--consent-surface": "var(--sn-background-surface)",
  "--consent-text-primary": "var(--sn-text-primary)",
  "--consent-text-secondary": "var(--sn-text-secondary)",
  "--consent-brand-green": "var(--sn-brand-green)",
  "--consent-brand-navy": "var(--sn-brand-navy)",
  "--consent-text-on-green": "var(--sn-text-on-green)",
  "--consent-green-tint": "var(--sn-green-tint-12)",
  "--consent-green-tint-28": "var(--sn-green-tint-28)",
  "--consent-icon-inactive": "var(--sn-icon-inactive)",
} as unknown as CSSProperties;
