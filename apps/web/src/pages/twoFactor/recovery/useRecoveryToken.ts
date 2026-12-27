// Reads the single-use token a two-factor recovery email link carries, then removes it from the address bar.
//
// W1-B. The emailed link is `/two-factor-recovery/<page>#token=...`. A URL fragment is never sent to any server, so the
// token cannot land in the web host's or the API's request log, and the site-wide `Referrer-Policy: no-referrer`
// (render.yaml) keeps it out of any Referer. The page sends the token to the API in a POST body (api/twoFactorRecovery.ts).
//
// Once read it is held in component state only and the address is replaced with the bare path, so it is not left in the
// browser's history entry, a bookmark, or a screenshot of the address bar.
//
// TODO(2026-12-30): drop the `?token=` fallback below. Emails sent before the fragment links went live carry
// `?token=...`; the longest-lived of them (the 72-hour guardian link) has expired well before then. Remove together with
// the API's deprecated `GET /auth/two-factor/recovery/link/:token` redirect (two-factor-recovery.controller.ts).
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";

export function readRecoveryToken(location: { hash: string; search: string }): string {
  const fromFragment = new URLSearchParams(location.hash.replace(/^#/, "")).get("token");
  if (fromFragment && fromFragment.trim()) return fromFragment.trim();
  return (new URLSearchParams(location.search).get("token") ?? "").trim();
}

export function useRecoveryToken(): string {
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => readRecoveryToken(location));

  useEffect(() => {
    if (location.hash || location.search) {
      navigate({ pathname: location.pathname }, { replace: true, preventScrollReset: true });
    }
    // Runs once, on arrival: the token is already in state.
  }, []);

  return token;
}
