// A place in a list: the palette-only rank medal for ranks 1 to 3 (Decision Log #69), else the number.
export default function Medal({ rank }: { rank: number }) {
  if (rank > 3) return <>{rank}</>;
  return (
    <>
      <span className={`lb-medal lb-medal--${rank}`} aria-hidden="true">
        {rank}
      </span>
      <span className="sn-visually-hidden">{rank}</span>
    </>
  );
}
