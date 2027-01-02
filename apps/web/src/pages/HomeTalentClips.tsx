// "Talents" on the logged-out Home page: the week's published slate (Decision Log
// #649; Figma 5210:6804, 5543:7558 and "Home — Talents — Contest week"). An editor
// picks and publishes every clip; the API decides who may still appear. No slate,
// or a failed request, renders nothing at all. A video is not requested until its
// tile is near the viewport; once it is on screen it plays muted and loops like a short-video
// feed, unless the visitor prefers reduced motion or data saving (then the first tap plays).
//
// Username only: no name, age, club or location is received or shown.
import { useEffect, useRef, useState } from "react";
import { getWeekendSlate, type WeekendClip, type WeekendSlate } from "../api/talents";
import VideoPlayer, { formatClock } from "../components/VideoPlayer/VideoPlayer";
import ViewerLauncher from "../components/MediaViewer/ViewerLauncher";

const TITLES = { community: "Clips from this weekend", contest: "Clips from past contests" };

function Clip({ clip }: { clip: WeekendClip }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const tile = ref.current;
    if (near || !tile) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(tile);
    return () => observer.disconnect();
  }, [near]);

  return (
    <article className="home-clip">
      <div ref={ref} className="home-clip__media">
        {near ? (
          // #t=0.1 makes the browser paint a first frame (no poster is stored).
          <ViewerLauncher item={{ kind: "video", src: `${clip.mediaUrl}#t=0.1`, label: clip.headline }}>
            {(open) => (
              <VideoPlayer fill feed src={`${clip.mediaUrl}#t=0.1`} videoLabel={clip.headline} onOpen={open} />
            )}
          </ViewerLauncher>
        ) : null}
        {clip.durationSeconds ? <span className="home-clip__duration">{formatClock(clip.durationSeconds)}</span> : null}
      </div>
      <div className="home-clip__body">
        {clip.slotType === "sponsored" ? (
          <p className="home-clip__sponsored">
            Sponsored{clip.sponsorName ? ` · ${clip.sponsorName}` : ""}
          </p>
        ) : null}
        <h3 className="home-clip__name">{clip.headline}</h3>
        <p className="home-clip__caption">@{clip.username}</p>
        {clip.sourceLabel ? <p className="home-clip__source">From the {clip.sourceLabel}</p> : null}
      </div>
    </article>
  );
}

export default function HomeTalentClips() {
  const [slate, setSlate] = useState<WeekendSlate>({ source: null, items: [] });

  useEffect(() => {
    let active = true;
    getWeekendSlate()
      .then((next) => {
        if (active) setSlate(next);
      })
      .catch(() => {
        // The section is optional: on any failure it stays absent.
      });
    return () => {
      active = false;
    };
  }, []);

  if (slate.items.length === 0) return null;

  return (
    <section className="home-section" aria-labelledby="home-talents-title">
      <div className="home-section__head">
        <div>
          <p className="home-eyebrow">TALENTS</p>
          <h2 id="home-talents-title" className="home-section__title">
            {TITLES[slate.source ?? "community"]}
          </h2>
        </div>
      </div>
      <div className="home-clip-grid">
        {slate.items.slice(0, 10).map((clip) => (
          <Clip key={clip.position} clip={clip} />
        ))}
      </div>
    </section>
  );
}
