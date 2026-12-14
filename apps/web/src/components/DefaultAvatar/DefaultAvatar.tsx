// The one default avatar (Decision Log #932): a generic head-and-shoulders person silhouette, shown
// wherever a person has no picture to show -- no picture at all, a picture that is not approved
// (including a pending one the viewer is not meant to see), or one that failed to load. It replaces the
// initials the web app used to draw in those circles, which disagreed from place to place (the header
// said "OB" while the profile page said "B").
//
// It fills whatever circle the caller already draws (width / height 100%), so each place keeps its own
// size, shape, border and spacing; the colours are the two existing tokens (navy figure on the green
// tint), the same everywhere. Decorative on purpose (aria-hidden): every place already carries the
// person's name or an accessible label, so nothing is added for a screen reader to read.
import "./DefaultAvatar.css";

export default function DefaultAvatar({ className }: { className?: string }) {
  return (
    <svg
      className={className ? `sn-default-avatar ${className}` : "sn-default-avatar"}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="9" r="4.2" fill="currentColor" />
      <path d="M3.5 20.5C4.5 16.5 8 14.5 12 14.5S19.5 16.5 20.5 20.5A12 12 0 0 1 3.5 20.5Z" fill="currentColor" />
    </svg>
  );
}
