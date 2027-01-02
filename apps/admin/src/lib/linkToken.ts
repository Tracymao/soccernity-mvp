// An emailed link carries its one-time token after "#" (the URL fragment), which is never sent to a server. Links already
// sent carry it as ?token=. Both are read; the fragment wins when both are present. "" when there is neither.
export function readLinkToken(location: { search: string; hash: string }): string {
  const fromFragment = new URLSearchParams(location.hash.replace(/^#/, "")).get("token");
  // TODO(2027-02-15): ?token= is read only for links already sent.
  const fromQuery = new URLSearchParams(location.search).get("token");
  return (fromFragment ?? fromQuery ?? "").trim();
}
