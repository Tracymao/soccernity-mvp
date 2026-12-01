// One score, 0 to 99: a spin button (arrows, Page Up/Down, Home, End, or type the number) between two
// large − and + buttons. Empty means no value yet; the first press of either button makes it 0.
import type { KeyboardEvent } from "react";
import { stepperLabel } from "./competitionCopy";

export const MAX_GOALS = 99;

const clamp = (n: number) => Math.min(MAX_GOALS, Math.max(0, n));

interface Props {
  team: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}

export default function ScoreStepper({ team, label, value, onChange }: Props) {
  const step = (by: number) => onChange(value === null ? 0 : clamp(value + by));

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const moves: Record<string, () => void> = {
      ArrowUp: () => step(1),
      ArrowDown: () => step(-1),
      PageUp: () => step(10),
      PageDown: () => step(-10),
      Home: () => onChange(0),
      End: () => onChange(MAX_GOALS),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  }

  return (
    <div className="competition-stepper">
      <button
        type="button"
        tabIndex={-1}
        className="competition-stepper__button"
        aria-label={stepperLabel("decrease", team)}
        disabled={value === 0}
        onClick={() => step(-1)}
      >
        <span aria-hidden="true">−</span>
      </button>
      <input
        className="competition-stepper__value"
        role="spinbutton"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={MAX_GOALS}
        aria-valuenow={value ?? undefined}
        placeholder="–"
        value={value ?? ""}
        onKeyDown={onKeyDown}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          // Digits only, and the last two typed.
          const digits = event.target.value.replace(/\D/g, "").slice(-2);
          onChange(digits === "" ? null : Number(digits));
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        className="competition-stepper__button"
        aria-label={stepperLabel("increase", team)}
        disabled={value === MAX_GOALS}
        onClick={() => step(1)}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
