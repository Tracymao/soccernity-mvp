// Shared helpers for the Users admin screen (Build Plan Section 4.8,
// backed by sprint-5/admin-users-dashboard-backend). Mirrors
// pages/content/adminContentShared.tsx's / pages/moderation/
// moderationShared.tsx's own per-page-family-copy convention (see those
// files' own header comments) rather than importing across page
// families — this file has only one consumer (UsersPage.tsx) today, but
// the convention is kept for consistency with every other admin section.
import { useCallback, useEffect, useState } from "react";
import { AdminApiError } from "../../api/adminClient";

// Built by hand, not toLocaleDateString: newer ICU data renders September as
// "Sept" in en-GB, and the frames write "03 Sep 2026".
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getDate()).padStart(2, "0")} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// A33-A: "19 January 2027", for the deletion-wait line on the user page. Built by hand like formatDate above.
export function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()} ${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

// A33-A: the status in people's words. The raw value stays in the filter and the API; unknown values are shown as they are.
const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  active: "Active",
  deactivated: "Deactivated",
  pending_deletion: "Waiting for deletion",
  suspended: "Suspended",
};

export function accountStatusLabel(status: string): string {
  return ACCOUNT_STATUS_LABELS[status] ?? status;
}

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useAsyncData<T>(fetcher: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetcher()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof AdminApiError ? err.message : "Something went wrong. Please try again.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [...deps, nonce]);

  return { data, loading, error, reload };
}

// B-103: the correction reason is stored verbatim in the audit log, which never
// holds a date of birth, and the server does not enforce that -- so the form
// refuses anything shaped like a full date (see CorrectDobPage.tsx).
const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december";
const DATE_SHAPES: RegExp[] = [
  /\b\d{4}-\d{1,2}-\d{1,2}\b/, // 2005-09-04
  /\b\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}\b/, // 04/09/2005, 4 - 9 - 05
  new RegExp(`\\b\\d{1,2}(st|nd|rd|th)?\\s+(${MONTHS})\\.?,?\\s+\\d{2,4}\\b`, "i"), // 4 Sep 2005
  new RegExp(`\\b(${MONTHS})\\.?\\s+\\d{1,2}(st|nd|rd|th)?,?\\s+\\d{2,4}\\b`, "i"), // Sep 4, 2005
];

/** True when the reason contains something shaped like a full date. */
export function reasonHasDate(reason: string): boolean {
  return DATE_SHAPES.some((shape) => shape.test(reason));
}
