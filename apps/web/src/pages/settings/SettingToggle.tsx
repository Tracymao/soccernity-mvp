// The live "Settings Toggle" (Figma component 5694:8219): a switch, not an image. Off = white
// track with the knob left; On = green track with the knob right and a check mark on the knob.
// State is shown by colour, knob position and the check, never colour alone. Premium pass
// (Decision Log #725): classes and CSS only, the markup and role="switch" are unchanged.
import "../../styles/socialControls.css";
import "./SettingToggle.css";

interface Props {
  /** Id of the element that names this switch. */
  labelledBy: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}

export default function SettingToggle({ labelledBy, checked, disabled, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      className={`setting-toggle${checked ? " setting-toggle--on" : ""}`}
      onClick={onChange}
    >
      <span className="setting-toggle__knob" />
    </button>
  );
}
