// The live "Settings Toggle" (Figma component 5694:8219): a switch, not an image. Off = white
// track with the knob left; On = green track with the knob right and a check mark on the knob.
// State is shown by colour, knob position and the check, never colour alone. Premium pass
// (Decision Log #725): classes and CSS only, the markup and role="switch" are unchanged.
//
// Follow-ups (Decision Log #776):
//   busy       a change is saving. The button stays focusable (a `disabled` button drops keyboard focus to
//              the body), sets aria-busy, and onChange does nothing until the save ends. The knob and track
//              do not move or change colour; the page's own "Saving" message is the visible cue.
//   disabled   a switch that is genuinely unavailable (nothing behind it yet). Greyed, not-allowed.
//   describedBy  id of a sentence that describes the switch (aria-describedby).
//
// SettingSwitchIndicator (Decision Log #816): the same switch drawn as a status picture, not a control, for a
// page whose real actions are buttons next to it (Two-Factor Auth: "Turn on" / "Turn off"). Same track,
// border, knob and check as the switch (the shared rules), but a span with role="img": not a button, not
// focusable, no hit area, no hover.
import "../../styles/socialControls.css";
import "./SettingToggle.css";

interface Props {
  /** Id of the element that names this switch. */
  labelledBy: string;
  checked: boolean;
  disabled?: boolean;
  /** A change is saving: stays focusable, ignores presses, shows aria-busy. */
  busy?: boolean;
  /** Id of the element that describes this switch. */
  describedBy?: string;
  onChange: () => void;
}

export default function SettingToggle({ labelledBy, checked, disabled, busy, describedBy, onChange }: Props) {
  const classes = ["setting-toggle"];
  if (checked) classes.push("setting-toggle--on");
  if (busy) classes.push("setting-toggle--busy");
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-busy={busy ? true : undefined}
      disabled={disabled}
      className={classes.join(" ")}
      onClick={() => {
        if (busy) return;
        onChange();
      }}
    >
      <span className="setting-toggle__knob" />
    </button>
  );
}

interface IndicatorProps {
  checked: boolean;
  /** The accessible name, e.g. "Authenticator app: on". The state is in the name, as there is no aria-checked. */
  label: string;
}

export function SettingSwitchIndicator({ checked, label }: IndicatorProps) {
  const classes = ["setting-toggle", "setting-toggle--indicator"];
  if (checked) classes.push("setting-toggle--on");
  return (
    <span className={classes.join(" ")} role="img" aria-label={label}>
      <span className="setting-toggle__knob" />
    </span>
  );
}
