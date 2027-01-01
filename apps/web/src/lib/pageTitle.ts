// The browser tab title: "Page name | Soccernity", and plain "Soccernity" on the homepage.
//
// Each route names itself in app/router.tsx (`handle.title`); layout/TitledRootLayout.tsx reads it and RootLayout applies it. A page whose
// title comes from what it loads (an article's title, a match's two teams) adds it with usePageTitle.
// A title never carries a person's name, username, email address, token or code.
import { createContext, useContext, useEffect } from "react";

export const SITE_NAME = "Soccernity";

/** What a route puts in `handle`. `title: null` is the homepage (the site name alone). */
export interface PageRouteHandle {
  title: string | null;
}

export function formatPageTitle(name: string | null | undefined): string {
  return name ? `${name} | ${SITE_NAME}` : SITE_NAME;
}

// The current page's name, for layout/PageHeadingFallback.tsx. Null outside RootLayout (a page rendered on its own).
export const PageNameContext = createContext<string | null>(null);

// Provided by RootLayout. A no-op without it, so a page rendered on its own (tests) changes nothing.
export const PageTitleContext = createContext<(name: string | null) => void>(() => {});

/** Names the current page after what it loaded, until the page goes away or `name` is empty again. */
export function usePageTitle(name: string | null | undefined): void {
  const setName = useContext(PageTitleContext);
  useEffect(() => {
    if (!name) return;
    setName(name);
    return () => setName(null);
  }, [name, setName]);
}
