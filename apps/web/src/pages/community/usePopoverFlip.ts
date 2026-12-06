// Placement only (Decision Log #721): the Report and Post options popovers hang from the bottom edge of the post
// header (CommunityPage.css, .post__report). When one would run off the bottom of the window and there is room
// above the header, this says so and PostCard adds .post__report--flip, which opens it upward from the header's
// top edge instead. It never changes which items the popover has, their order or what they do, and it never
// moves the popover over the header: both directions start outside it.
import { useLayoutEffect, useState, type RefObject } from "react";

const GAP = 4; // the CSS offset between the header edge and the popover
const MARGIN = 8; // the space kept between the popover and the window edge

/** True while the popover inside `anchorRef` should open upward. `anchorRef` is the .post__report wrapper. */
export function usePopoverFlip(anchorRef: RefObject<HTMLElement | null>): boolean {
  const [flip, setFlip] = useState(false);

  useLayoutEffect(() => {
    const wrap = anchorRef.current;
    const header = wrap?.parentElement;
    if (!wrap || !header) return undefined;

    const measure = () => {
      const popover = wrap.querySelector<HTMLElement>(".report-action");
      if (!popover) {
        setFlip(false);
        return;
      }
      const box = header.getBoundingClientRect();
      const height = popover.offsetHeight;
      const fitsBelow = box.bottom + GAP + height + MARGIN <= window.innerHeight;
      const fitsAbove = box.top - GAP - height - MARGIN >= 0;
      setFlip(!fitsBelow && fitsAbove);
    };

    measure();
    // The popover is rendered by OwnPostMenu and ReportAction as their stage changes; watch for it.
    const observer = new MutationObserver(measure);
    observer.observe(wrap, { childList: true, subtree: true });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [anchorRef]);

  return flip;
}
