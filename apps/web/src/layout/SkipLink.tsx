// "Skip to main content" (Decision Log #772): the first focusable thing on every page, shown only when it takes
// keyboard focus (AppShell.css, .sn-skip-link). Used by AppShell and AuthChrome, whose <main> carries id="main"
// and tabIndex={-1} so focus really lands there.
//
// The click is handled here instead of leaving the browser to follow href="#main": a hash navigation would put
// "#main" in the address bar and send react-router a location change (the header would re-run its unread-count
// fetch and close its menus). The href stays so the link still works with no script.
import type { MouseEvent } from "react";

export const SKIP_LINK_TARGET_ID = "main";

export default function SkipLink() {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById(SKIP_LINK_TARGET_ID);
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }

  return (
    <a href={`#${SKIP_LINK_TARGET_ID}`} className="sn-skip-link" onClick={handleClick}>
      Skip to main content
    </a>
  );
}
