// CH-H27 -- one substitution wherever it is drawn: a green arrow beside the player coming on, then a
// red arrow before the player going off, in brackets. The arrows and names are hidden from screen
// readers, which hear one sentence instead.
function Arrow({ direction }: { direction: "in" | "out" }) {
  return (
    <svg className={`mc-sub__arrow mc-sub__arrow--${direction}`} viewBox="0 0 16 16" aria-hidden="true">
      <path d={direction === "in" ? "M8 14 V3 M3 8 L8 3 L13 8" : "M8 2 V13 M3 8 L8 13 L13 8"} />
    </svg>
  );
}

interface SubstitutionProps {
  on: string | null;
  off: string | null;
  onClassName?: string;
}

export default function Substitution({ on, off, onClassName }: SubstitutionProps) {
  const spoken = on && off ? `${on} replaces ${off}` : on ? `${on} comes on` : `${off} goes off`;
  if (!on && !off) return null;
  return (
    <span className="mc-sub">
      <span className="mc-visually-hidden">Substitution: {spoken}</span>
      {on && (
        <span className="mc-sub__side" aria-hidden="true">
          <Arrow direction="in" />
          <span className={onClassName}>{on}</span>
        </span>
      )}
      {off && (
        <span className="mc-sub__side" aria-hidden="true">
          <Arrow direction="out" />
          <span className="mc-sub__off">({off})</span>
        </span>
      )}
    </span>
  );
}
