// "Clips from this weekend" on the logged-out Home page. The API decides who may
// appear (services/api src/modules/public-talents). No clips, or a failed
// request, renders nothing at all. Nothing autoplays, and a video is not
// requested until its tile is near the viewport.
//
// No "See all talents" link: the app has no talents route to send it to.
import { useEffect, useRef, useState } from "react";
import { listWeekendClips, type WeekendClip } from "../api/talents";
import VideoPlayer, { formatClock } from "../components/VideoPlayer/VideoPlayer";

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
          <VideoPlayer
            fill
            src={`${clip.mediaUrl}#t=0.1`}
            videoLabel={clip.caption || `Video clip from ${clip.displayName}`}
          />
        ) : null}
        {clip.durationSeconds ? <span className="home-clip__duration">{formatClock(clip.durationSeconds)}</span> : null}
      </div>
      <div className="home-clip__body">
        <h3 className="home-clip__name">{clip.displayName}</h3>
        {clip.caption ? <p className="home-clip__caption">{clip.caption}</p> : null}
      </div>
    </article>
  );
}

export default function HomeTalentClips() {
  const [clips, setClips] = useState<WeekendClip[]>([]);

  useEffect(() => {
    let active = true;
    listWeekendClips()
      .then((items) => {
        if (active) setClips(items.slice(0, 3));
      })
      .catch(() => {
        // The section is optional: on any failure it stays absent.
      });
    return () => {
      active = false;
    };
  }, []);

  if (clips.length === 0) return null;

  return (
    <section className="home-section" aria-labelledby="home-talents-title">
      <div className="home-section__head">
        <div>
          <p className="home-eyebrow">TALENTS</p>
          <h2 id="home-talents-title" className="home-section__title">
            Clips from this weekend
          </h2>
        </div>
      </div>
      <div className="home-clip-grid">
        {clips.map((clip) => (
          <Clip key={clip.postId} clip={clip} />
        ))}
      </div>
    </section>
  );
}
