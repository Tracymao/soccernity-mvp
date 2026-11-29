// Match Centre Commentary tab (Figma 6508:21321): filter chips over an automated
// match-event feed. It is not written commentary and the note says so.
import { useState } from "react";
import type { MatchEvent, MatchSummary } from "../../api/sports";
import { availableFilters, buildFeed, type Filter } from "./commentary";
import { playerOff } from "./matchSummaryEvents";
import Substitution from "./Substitution";

interface CommentaryFeedProps {
  items: MatchEvent[];
  match: MatchSummary;
}

export default function CommentaryFeed({ items, match }: CommentaryFeedProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const everything = buildFeed(items, match, "all");
  // Rows there when the tab opened do not animate; only ones that arrive later do.
  const [initialKeys] = useState(() => new Set(everything.map((i) => i.key)));

  const events = everything.flatMap((i) => (i.kind === "event" ? [i.event] : []));
  const feed = filter === "all" ? everything : buildFeed(items, match, filter);

  return (
    <section className="mc-section">
      <h3 className="mc-band">Live commentary</h3>
      <p className="mc-note mc-note--plain">
        This is an automated match-event feed, not written commentary. Every entry is generated directly from
        timestamped match data. There is no commentator and no editorial narration.
      </p>
      {events.length === 0 ? (
        <p className="mc-status">No match events yet.</p>
      ) : (
        <>
          <div className="mc-chips" role="group" aria-label="Filter events">
            {availableFilters(events).map((f) => (
              <button
                key={f.key}
                type="button"
                className="mc-chip"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          {!feed.some((i) => i.kind === "event") && <p className="mc-status">No events of this type yet.</p>}
          <ul className="mc-card mc-feed">
            {feed.map((item) =>
              item.kind === "band" ? (
                <li key={item.key} className="mc-feed__band">
                  {item.label}
                </li>
              ) : (
                <li
                  key={item.key}
                  className={[
                    "mc-feed__row",
                    item.tone === "goal" && "mc-feed__row--goal",
                    !initialKeys.has(item.key) && "mc-feed__row--new",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className="mc-feed__minute">{item.event.displayMinute}</span>
                  <span className={`mc-badge mc-badge--${item.tone}`}>
                    {(item.tone === "yellow" || item.tone === "red") && (
                      <span className={`mc-card-glyph mc-card-glyph--${item.tone}`} aria-hidden="true" />
                    )}
                    {item.badge}
                  </span>
                  <span className="mc-feed__body">
                    {item.event.side && (
                      <span className={`mc-feed__dot mc-swatch--${item.event.side}`} aria-hidden="true" />
                    )}
                    <strong>
                      {item.badge === "Substitution" && item.event.player ? (
                        <Substitution on={item.event.player} off={playerOff(item.event)} />
                      ) : (
                        item.title
                      )}
                    </strong>
                    {item.subtitle && <span className="mc-feed__subtitle">{item.subtitle}</span>}
                  </span>
                </li>
              ),
            )}
          </ul>
        </>
      )}
    </section>
  );
}
