// Every page has exactly one h1. A page that draws its own heading keeps it. Where a state shows none (a log-in
// prompt, loading, an error, a feed with no visible title) this names the page for screen readers and stays off
// the screen. Used by AppShell and AuthChrome, inside their <main id="main">.
import { useContext, useEffect, useState } from "react";
import { PageNameContext } from "../lib/pageTitle";
import { SKIP_LINK_TARGET_ID } from "./SkipLink";

const OWN = "data-fallback-heading";

// A heading kept out of the accessibility tree (a skeleton, a hidden panel) does not count.
function hasOwnHeading(main: HTMLElement): boolean {
  return Array.from(main.querySelectorAll("h1")).some((heading) => {
    if (heading.hasAttribute(OWN)) return false;
    const hidden = heading.closest('[aria-hidden="true"], [hidden]');
    return hidden === null || hidden === main || !main.contains(hidden);
  });
}

export default function PageHeadingFallback() {
  const name = useContext(PageNameContext);
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    const main = document.getElementById(SKIP_LINK_TARGET_ID);
    if (!main) return;
    const check = () => setNeeded(!hasOwnHeading(main));
    check();
    // Pages swap their states on their own (loading, then loaded), so watch the content.
    const observer = new MutationObserver(check);
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "aria-hidden"] });
    return () => observer.disconnect();
  }, []);

  return needed && name ? (
    <h1 className="sn-visually-hidden" data-fallback-heading="">
      {name}
    </h1>
  ) : null;
}
