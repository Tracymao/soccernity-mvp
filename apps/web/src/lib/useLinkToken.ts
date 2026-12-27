import { useEffect, useState } from "react";
import { useLocation } from "react-router";

// W1-C: a guardian's emailed link carries a one-time token. New emails put it after "#" (the URL fragment), which is
// never sent to a server, written to an access log or passed in a Referer header. Links already sent carry it as
// ?token=. Both still work.
//
// The page reads the token ONCE, when it first renders, and keeps it in state. An effect then removes it from the
// address bar with history.replaceState, so it does not stay in the browser's history entry, a copied URL or a
// screenshot. Everything after that uses the value held in state.
//
// replaceState (not a router navigation) on purpose: it changes only the address bar and the history entry, and
// triggers no re-render, so the page the guardian is on does not flash or remount.
const PARAM = "token";

export function readLinkToken(location: { search: string; hash: string }): string {
  const fromFragment = new URLSearchParams(location.hash.replace(/^#/, "")).get(PARAM);
  const fromQuery = new URLSearchParams(location.search).get(PARAM);
  return (fromFragment ?? fromQuery ?? "").trim();
}

// Takes `token` out of both the query string and the fragment of the CURRENT address, keeping every other part.
export function scrubLinkTokenFromAddressBar(): void {
  const url = new URL(window.location.href);
  let changed = false;
  if (url.searchParams.has(PARAM)) {
    url.searchParams.delete(PARAM);
    changed = true;
  }
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
  if (fragment.has(PARAM)) {
    fragment.delete(PARAM);
    url.hash = fragment.toString();
    changed = true;
  }
  if (changed) window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

// "" when the address carries no token.
export function useLinkToken(): string {
  const location = useLocation();
  const [token] = useState(() => readLinkToken(location));
  useEffect(() => {
    scrubLinkTokenFromAddressBar();
  }, []);
  return token;
}
