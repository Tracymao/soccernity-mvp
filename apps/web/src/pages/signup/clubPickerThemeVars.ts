// CSS custom properties for the Club Picker step of signup (see
// ClubPickerStep.tsx). Each one points at
// the app's live --sn-* token, so these screens follow the light or dark theme.
// Kept as its own file because each route/flow gets its own scoped set.
import type { CSSProperties } from "react";

export const clubPickerThemeVars = {
  "--picker-bg": "var(--sn-background-page)",
  "--picker-surface": "var(--sn-background-surface)",
  "--picker-text-primary": "var(--sn-text-primary)",
  "--picker-text-secondary": "var(--sn-text-secondary)",
  "--picker-brand-green": "var(--sn-brand-green)",
  "--picker-brand-navy": "var(--sn-brand-navy)",
  "--picker-text-on-green": "var(--sn-text-on-green)",
  "--picker-green-tint": "var(--sn-green-tint-12)",
  "--picker-green-tint-28": "var(--sn-green-tint-28)",
  "--picker-icon-inactive": "var(--sn-icon-inactive)",
} as unknown as CSSProperties;
