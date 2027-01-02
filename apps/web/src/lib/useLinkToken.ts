import { useEffect, useState } from "react";
import { useLocation } from "react-router";

// W1-C: an emailed link carries a one-time token. New emails put it after "#" (the URL fragment), which is
// never sent to a server, written to an access log or passed in a Referer header. Links already sent carry it as
// ?token=. Both still work. The key is `token` unless the caller asks for another one (`invite` on sign-up).
//
// The page reads the token ONCE, when it first renders, and keeps it in state. An effect then removes it from the
// address bar with history.replaceState, so it does not stay in the browser's history entry, a copied URL or a
// screenshot. Everything after that uses the value held in state.
//
// replaceState (not a router navigation) on purpose: it changes only the address bar and the history entry, and
// triggers no re-render, so the page the guardian is on does not flash or remount.
const DEFAULT_PARAM = "token";

export function readLinkToken(location: { search: string; hash: string }, param = DEFAULT_PARAM): string {
  const fromFragment = new URLSearchParams(location.hash.replace(/^#/, "")).get(param);
  // TODO(2027-02-15): the ? read is for links already sent. Every page that uses this hook shares it.
  const fromQuery = new URLSearchParams(location.search).get(param);
  return (fromFragment ?? fromQuery ?? "").trim();
}

// Takes the key out of both the query string and the fragment of the CURRENT address, keeping every other part.
export function scrubLinkTokenFromAddressBar(param = DEFAULT_PARAM): void {
  const url = new URL(window.location.href);
  let changed = false;
  if (url.searchParams.has(param)) {
    url.searchParams.delete(param);
    changed = true;
  }
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
  if (fragment.has(param)) {
    fragment.delete(param);
    url.hash = fragment.toString();
    changed = true;
  }
  if (changed) window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

// "" when the address carries no token.
export function useLinkToken(param = DEFAULT_PARAM): string {
  const location = useLocation();
  const [token] = useState(() => readLinkToken(location, param));
  useEffect(() => {
    scrubLinkTokenFromAddressBar(param);
  }, [param]);
  return token;
}
