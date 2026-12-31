// Accessibility leaf. Figma: "Settings — Accessibility" 6304:15181
// (desktop) / "…— Mobile" 6303:15173.
//
// VERIFIED against live Figma MCP access (sprint-2/settings-figma-verification,
// 2026-09-22) — heading, lead, and all 3 rows (Reduce motion toggle,
// Increase contrast toggle, Text size value "Default" + chevron, no
// picker screen exists to link to) match Figma verbatim on both
// breakpoints; no change was needed.
//
// Decision Log #878: "Reduce motion" and "Increase contrast" are live. They are saved on this device only
// (localStorage, lib/accessibilityPrefs.ts) and applied before the first paint. The device's own setting
// always wins: when it already asks, the switch shows On, is locked, and says so. "Text size" is not built
// yet and stays a disabled value row. No Submit action, no backend.
//
// Decision Log #1048: "Theme" (Light, Dark, System) is kept on this device too (lib/themePref.ts). It needs no
// account, so a signed-out visitor gets it, above the log-in line for the other settings.
import { Link } from "react-router";
import { getStoredAccessToken } from "../../lib/session";
import { useAccessibilityPrefs } from "../../lib/accessibilityPrefs";
import { THEME_CHOICES, useThemeChoice, type ThemeChoice } from "../../lib/themePref";
import SettingToggle from "./SettingToggle";
import "../../styles/socialControls.css";
import "./SettingsDisplayPage.css";

const THEME_LABELS: Record<ThemeChoice, string> = { light: "Light", dark: "Dark", system: "System" };

function ThemeRow() {
  const [choice, setChoice] = useThemeChoice();
  return (
    <li className="display-row display-row--theme">
      <div className="display-row__body">
        <p className="display-row__title" id="a11y-theme-label">
          Theme
        </p>
        <p className="display-row__desc" id="a11y-theme-desc">
          System follows your device setting.
        </p>
        <p className="display-row__note">Saved on this device.</p>
      </div>
      <div className="theme-choice" role="radiogroup" aria-labelledby="a11y-theme-label" aria-describedby="a11y-theme-desc">
        {THEME_CHOICES.map((value) => (
          <label key={value} className="theme-choice__option">
            <input
              type="radio"
              name="theme"
              value={value}
              checked={choice === value}
              onChange={() => setChoice(value)}
            />
            <span>{THEME_LABELS[value]}</span>
          </label>
        ))}
      </div>
    </li>
  );
}

export default function AccessibilityPage() {
  const prefs = useAccessibilityPrefs();
  if (!getStoredAccessToken()) {
    return (
      <div className="settings-page">
        <h2 className="settings-page__title">Accessibility</h2>
        <ul className="display-rows">
          <ThemeRow />
        </ul>
        <p className="settings-status" role="status">
          Log in to manage accessibility settings. <Link to="/login">Log in</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div>
        <h2 className="settings-page__title">Accessibility</h2>
        <p className="settings-page__lead">Adjust how Soccernity looks and moves to suit you.</p>
      </div>

      <ul className="display-rows">
        <ThemeRow />

        <li className="display-row">
          <div className="display-row__body">
            <p className="display-row__title" id="a11y-motion-label">
              Reduce motion
            </p>
            <p className="display-row__desc">Limit animations and motion effects across the app.</p>
            <p className="display-row__note" id="a11y-motion-note">
              {prefs.device.motion
                ? "Your device already asks for reduced motion, so this stays on."
                : "Saved on this device."}
            </p>
          </div>
          <SettingToggle
            labelledBy="a11y-motion-label"
            describedBy="a11y-motion-note"
            checked={prefs.motion}
            disabled={prefs.device.motion}
            onChange={() => prefs.setMotion(!prefs.saved.motion)}
          />
        </li>

        <li className="display-row">
          <div className="display-row__body">
            <p className="display-row__title" id="a11y-contrast-label">
              Increase contrast
            </p>
            <p className="display-row__desc">Boost the contrast between text and backgrounds.</p>
            <p className="display-row__note" id="a11y-contrast-note">
              {prefs.device.contrast
                ? "Your device already asks for more contrast, so this stays on."
                : "Saved on this device."}
            </p>
          </div>
          <SettingToggle
            labelledBy="a11y-contrast-label"
            describedBy="a11y-contrast-note"
            checked={prefs.contrast}
            disabled={prefs.device.contrast}
            onChange={() => prefs.setContrast(!prefs.saved.contrast)}
          />
        </li>

        <li className="display-row display-row--value" aria-disabled="true">
          <div className="display-row__body">
            <p className="display-row__title">Text size</p>
            <p className="display-row__desc">Make text larger or smaller.</p>
            <p className="display-row__note">
              Not adjustable yet. Text size isn&rsquo;t available yet. This needs a client-side
              preference system first.
            </p>
          </div>
          <span className="display-row__value">
            <span>Default</span>
            <span className="display-row__chev" aria-hidden="true">
              &rsaquo;
            </span>
          </span>
        </li>
      </ul>
    </div>
  );
}
