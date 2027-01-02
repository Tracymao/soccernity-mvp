// The browser tab's title, for every admin page: "Entries | Tournaments | Soccernity Admin". The page header names the section
// and, where a page has a heading of its own below it, SectionTitle puts that first. Pages with no heading of either kind
// (sign in, reset password) call useAdminTitle themselves.
import { useEffect } from "react";

export const ADMIN_SITE_NAME = "Soccernity Admin";

type Level = "section" | "page";

const named: { level: Level; title: string }[] = [];

function last(level: Level): string | undefined {
  return named.filter((n) => n.level === level).at(-1)?.title;
}

function apply(): void {
  const parts = [last("page"), last("section")].filter((part): part is string => Boolean(part));
  document.title = [...new Set(parts), ADMIN_SITE_NAME].join(" | ");
}

/** Names the browser tab while the component is on screen. */
export function useAdminTitle(title: string, level: Level = "section"): void {
  useEffect(() => {
    const entry = { level, title };
    named.push(entry);
    apply();
    return () => {
      named.splice(named.indexOf(entry), 1);
      apply();
    };
  }, [title, level]);
}
