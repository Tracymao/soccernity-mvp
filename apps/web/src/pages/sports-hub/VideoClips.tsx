// Match Centre Video tab (Figma 760:11533): a hero clip, category chips and the clip
// grid. Clips open in a new tab: the site's CSP does not allow the embed host.
import { useState } from "react";
import type { Highlight } from "../../api/sports";
import { safeImageUrl } from "../../lib/safeImageUrl";
import { categoriesIn, categoryLabel } from "./video";

function Thumb({ clip, className }: { clip: Highlight; className: string }) {
  const src = safeImageUrl(clip.thumbnailUrl);
  return (
    <span className={className}>
      {src && <img src={src} alt="" />}
      <span className="mc-video-play" aria-hidden="true">
        ▶
      </span>
    </span>
  );
}

function Tags({ clip }: { clip: Highlight }) {
  return (
    <>
      {clip.category && <span className="mc-badge">{categoryLabel(clip.category)}</span>}
      {clip.type === "VERIFIED" && <span className="mc-badge mc-badge--goal">Verified</span>}
    </>
  );
}

export default function VideoClips({ items }: { items: Highlight[] }) {
  const [category, setCategory] = useState<string | null>(null);
  const categories = categoriesIn(items);
  const shown = category === null ? items : items.filter((h) => h.category === category);
  // A selected category can vanish if the clips are re-read.
  const clips = shown.length > 0 ? shown : items;
  const hero = clips[0];
  const link = (clip: Highlight) => ({ href: clip.embedUrl ?? clip.url, target: "_blank", rel: "noreferrer" });

  return (
    <section className="mc-section">
      <h3 className="mc-band">Match highlights</h3>
      <div className="mc-card mc-video-hero">
        <a {...link(hero)} className="mc-video-hero__link" aria-label={`Play ${hero.title} (opens in a new tab)`}>
          <Thumb clip={hero} className="mc-video-hero__surface" />
        </a>
        <div className="mc-video-hero__caption">
          <Tags clip={hero} />
          <strong>{hero.title}</strong>
          {hero.source && <span className="mc-video-source">{hero.source}</span>}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="mc-chips" role="group" aria-label="Filter clips">
          {[null, ...categories].map((c) => (
            <button
              key={c ?? ""}
              type="button"
              className="mc-chip"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c === null ? "All" : categoryLabel(c)}
            </button>
          ))}
        </div>
      )}

      <h3 className="mc-band">All clips</h3>
      <ul className="mc-video-grid">
        {clips.map((h) => (
          <li key={h.id}>
            <a {...link(h)} className="mc-card mc-video-card">
              <Thumb clip={h} className="mc-video-card__thumb" />
              <span className="mc-video-card__body">
                <span className="mc-video-card__tags">
                  <Tags clip={h} />
                </span>
                <span className="mc-video-card__title">{h.title}</span>
                {h.source && <span className="mc-video-source">{h.source}</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
