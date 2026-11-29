// Match Centre Momentum tab (Figma 6508:21059): legend, minute-by-minute chart with
// marker pills, three summary cards and the source note. The only inline styles are
// bar heights and positions along the minute axis.
import type { Momentum, MomentumMarker } from "../../api/sports";
import {
  axisTicks,
  bestSpell,
  goalCount,
  isCard,
  isGoal,
  markerRows,
  mostDangerousMinute,
  valueOf,
} from "./momentum";

interface MomentumChartProps {
  data: Momentum;
  homeTeamName: string;
  awayTeamName: string;
}

export default function MomentumChart({ data, homeTeamName, awayTeamName }: MomentumChartProps) {
  const { bars, markers } = data;
  const last = bars[bars.length - 1].minute;
  const max = bars.reduce((m, b) => Math.max(m, valueOf(b, "home"), valueOf(b, "away")), 1);
  const at = (minute: number) => ({ left: `${(Math.min(Math.max(minute - 0.5, 0), last) / last) * 100}%` });
  const names = { home: homeTeamName, away: awayTeamName };
  const danger = mostDangerousMinute(bars, markers);

  function pill(marker: MomentumMarker, key: number) {
    const card = isCard(marker);
    const tone = !card && (isGoal(marker) || /goal/i.test(marker.type)) && marker.side ? marker.side : "neutral";
    const colour = /^yellow card$/i.test(marker.type) ? "yellow" : "red";
    return (
      <li key={key} className={`mc-mo-pill mc-mo-pill--${tone}`} style={at(marker.minute)} title={marker.label}>
        {card && <span className={`mc-card-glyph mc-card-glyph--${colour}`} aria-hidden="true" />}
        <span aria-hidden="true">{marker.minute}&rsquo;</span>
        <span className="mc-visually-hidden">
          {marker.minute} minutes: {marker.label}
        </span>
      </li>
    );
  }

  return (
    <section className="mc-section mc-mo">
      <h3 className="mc-band">Match momentum</h3>
      <div className="mc-mo-legend">
        <span className="mc-mo-legend__team">
          <span className="mc-swatch mc-swatch--home" aria-hidden="true" />
          <span className="mc-mo-legend__name">{homeTeamName}</span>
          <span>above the line</span>
        </span>
        <span className="mc-mo-legend__team">
          <span className="mc-swatch mc-swatch--away" aria-hidden="true" />
          <span className="mc-mo-legend__name">{awayTeamName}</span>
          <span>below the line</span>
        </span>
        <span className="mc-mo-legend__note">Attacking danger, minute by minute</span>
      </div>

      <div className="mc-card mc-mo-card">
        <div className="mc-mo-track">
          {markerRows(markers, last).map((row, i) => (
            <ul key={i} className="mc-mo-pills">
              {row.map(pill)}
            </ul>
          ))}
          <div
            className="mc-mo-plot"
            role="img"
            aria-label={`Match momentum chart: ${homeTeamName} ${goalCount(markers, "home")} goals, ${awayTeamName} ${goalCount(markers, "away")} goals`}
          >
            {bars.map((bar) => (
              <span key={bar.minute} className="mc-mo-col">
                {(["home", "away"] as const).map((side) => (
                  <span key={side} className={`mc-mo-half mc-mo-half--${side}`}>
                    {valueOf(bar, side) > 0 && (
                      <span className="mc-mo-bar" style={{ height: `${(valueOf(bar, side) / max) * 100}%` }} />
                    )}
                  </span>
                ))}
              </span>
            ))}
            {last > 45 && <span className="mc-mo-halftime" style={{ left: `${(45 / last) * 100}%` }} />}
          </div>
          <div className="mc-mo-axis" aria-hidden="true">
            {axisTicks(last).map((tick) => (
              <span key={tick.minute} style={{ left: `${(tick.minute / last) * 100}%` }}>
                {tick.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mc-mo-summary">
        {(["home", "away"] as const).map((side) => {
          const spell = bestSpell(bars, markers, side);
          return (
            <div key={side} className="mc-card mc-mo-stat">
              <h4>
                {names[side]}
                {names[side].endsWith("s") ? "’" : "’s"} best spell
              </h4>
              {spell ? (
                <>
                  <strong>
                    {spell.start}&rsquo; – {spell.end}&rsquo;
                  </strong>
                  <p>
                    Peak value {spell.peak} at {spell.peakMinute}&rsquo;{spell.converted && " – converted"}
                  </p>
                </>
              ) : (
                <p>No spell recorded</p>
              )}
            </div>
          );
        })}
        <div className="mc-card mc-mo-stat">
          <h4>Most dangerous minute</h4>
          {danger ? (
            <>
              <strong>{danger.minute}&rsquo;</strong>
              <p>
                {names[danger.side]} {danger.value}
                {danger.followedBy &&
                  ` – followed by ${danger.followedBy.label} at ${danger.followedBy.minute}’`}
              </p>
            </>
          ) : (
            <p>No spell recorded</p>
          )}
        </div>
      </div>

      <p className="mc-note">
        Momentum is a derived estimate based on goals and cards, not a measure of shots or possession.
      </p>
    </section>
  );
}
