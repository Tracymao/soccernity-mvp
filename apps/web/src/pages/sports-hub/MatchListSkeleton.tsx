// Match-card-shaped placeholders. Each uses the real .sh-match classes, so the
// desktop grid and the stacked phone layout give the height of a real card.
import "../../components/loading/loading.css";

const COUNT = 6;

export default function MatchListSkeleton({ signedIn }: { signedIn: boolean }) {
  return (
    <div role="status" className="sh-match-list sh-match-list--skeleton">
      <span className="sn-visually-hidden">Loading matches…</span>
      {Array.from({ length: COUNT }, (_, i) => (
        <div
          key={i}
          className={`sh-match sh-match--skeleton${signedIn ? " sh-match--with-alert" : ""}`}
          aria-hidden="true"
        >
          <span className="sn-skeleton sh-status sh-skel-status">{" "}</span>
          <span className="sn-skeleton sh-match__crest sh-match__crest--home sh-skel-crest" />
          <span className="sh-match__team sh-match__team--home">
            <span className="sn-skeleton sh-skel-bar sh-skel-bar--team" />
          </span>
          <span className="sh-match__score sh-match__score--home">
            <span className="sn-skeleton sh-skel-bar sh-skel-bar--score" />
          </span>
          <span className="sh-match__score sh-match__score--away">
            <span className="sn-skeleton sh-skel-bar sh-skel-bar--score" />
          </span>
          <span className="sh-match__team sh-match__team--away">
            <span className="sn-skeleton sh-skel-bar sh-skel-bar--team" />
          </span>
          <span className="sn-skeleton sh-match__crest sh-match__crest--away sh-skel-crest" />
        </div>
      ))}
    </div>
  );
}
