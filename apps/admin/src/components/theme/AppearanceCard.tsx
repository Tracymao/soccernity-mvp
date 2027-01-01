// The Light / Dark / System control. It sits on Admin Profile, the one settings screen every staff role can open
// (the Settings row is limited to admin and super admin). The choice is saved on this device only.
import { THEME_CHOICES, useThemeChoice, type ThemeChoice } from "../../lib/themePref";
import "./AppearanceCard.css";

const THEME_LABELS: Record<ThemeChoice, string> = { light: "Light", dark: "Dark", system: "System" };

export default function AppearanceCard() {
  const [choice, setChoice] = useThemeChoice();
  return (
    <section className="appearance-card" aria-labelledby="appearance-title">
      <h2 className="appearance-card__title" id="appearance-title">
        Appearance
      </h2>
      <p className="appearance-card__note" id="appearance-note">
        System follows your device setting. Saved on this device.
      </p>
      <div className="theme-choice" role="radiogroup" aria-label="Theme" aria-describedby="appearance-note">
        {THEME_CHOICES.map((value) => (
          <label key={value} className="theme-choice__option">
            <input type="radio" name="theme" value={value} checked={choice === value} onChange={() => setChoice(value)} />
            <span>{THEME_LABELS[value]}</span>
          </label>
        ))}
      </div>
    </section>
  );
}
