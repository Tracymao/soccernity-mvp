// The Sports Hub's date control: previous day, the chosen date, next day and a calendar
// button over a native date input.
import { useRef } from "react";
import { formatDate } from "../../lib/formatDate";
import { addDays, dateBounds, isSelectableDate, noonOf } from "./sportsDate";

interface DateControlsProps {
  date: string;
  today: string;
  // False while the Live view is showing, which ignores the date.
  active: boolean;
  onChoose: (date: string) => void;
}

export default function DateControls({ date, today, active, onChoose }: DateControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { min, max } = dateBounds(today);
  const hasPicker = typeof HTMLInputElement !== "undefined" && "showPicker" in HTMLInputElement.prototype;

  function openPicker() {
    try {
      inputRef.current?.showPicker();
    } catch {
      inputRef.current?.focus();
    }
  }

  return (
    <div className="sh-date">
      <button
        type="button"
        className="sh-date__step"
        aria-label="Previous day"
        disabled={date <= min}
        onClick={() => onChoose(addDays(date, -1))}
      >
        <span aria-hidden="true">‹</span>
      </button>
      <button
        type="button"
        className={active ? "sh-pill sh-pill--active sh-date__label" : "sh-pill sh-date__label"}
        aria-pressed={active}
        onClick={() => onChoose(date)}
      >
        {date === today ? "Today" : formatDate(noonOf(date))}
      </button>
      <button
        type="button"
        className="sh-date__step"
        aria-label="Next day"
        disabled={date >= max}
        onClick={() => onChoose(addDays(date, 1))}
      >
        <span aria-hidden="true">›</span>
      </button>
      {hasPicker && (
        <button type="button" className="sh-date__step" aria-label="Open calendar" onClick={openPicker}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path
              d="M4 5h12a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zm-1 4h14M7 3v4m6-4v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
      <input
        ref={inputRef}
        type="date"
        className={hasPicker ? "sh-date__input sh-date__input--hidden" : "sh-date__input"}
        aria-label="Choose a date"
        tabIndex={hasPicker ? -1 : 0}
        min={min}
        max={max}
        value={date}
        onChange={(e) => {
          if (isSelectableDate(e.target.value, today)) onChoose(e.target.value);
        }}
      />
      {date !== today && (
        <button type="button" className="sh-date__today" onClick={() => onChoose(today)}>
          Today
        </button>
      )}
    </div>
  );
}
