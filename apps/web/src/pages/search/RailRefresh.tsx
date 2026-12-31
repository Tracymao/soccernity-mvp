// Shared refresh behaviour for the four Search & Trending rail cards (Trends for you, Suggested, Fixtures,
// Trending news), so they cannot drift. Three pieces:
//   useRailFeed    -- the load / refresh state. Rows already on screen are NEVER wiped: a refresh keeps them
//                     while it runs, and a failed refresh keeps them and only raises an error line.
//   RefreshButton  -- the header icon. Spins while a refresh is in flight (at least MIN_SPIN_MS, so a fast
//                     response still reads as having worked), aria-busy, and ignores clicks while busy
//                     (aria-disabled, so it keeps focus).
//   RailUpdated    -- the small "Updated 14:32" line (24-hour local time of the last successful fetch) plus a
//                     visually hidden aria-live copy for screen readers.
import { useCallback, useEffect, useRef, useState } from "react";
import refreshIcon from "../../assets/icons/trends-refresh.svg";
import { prefersReducedMotionNow } from "../../lib/accessibilityPrefs";

export const MIN_SPIN_MS = 600;

export type RailStatus = "loading" | "loaded" | "error";

export interface RailFeed<T, A> {
  data: T | null;
  /** "loading" until the first answer; "error" only when there is nothing to show; otherwise "loaded". */
  status: RailStatus;
  /** The message to show. With rows on screen it sits above them; without, it replaces them. */
  error: string | null;
  refreshing: boolean;
  updatedAt: Date | null;
  /** The argument of the last successful fetch (e.g. the "See more" limit). */
  arg: A;
  /** Fetch with another argument ("See more"). Ignored while a fetch is in flight. */
  load: (nextArg: A) => void;
  /** Refetch with the current argument. Ignored while a fetch is in flight. */
  refresh: () => void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useRailFeed<T, A>(
  fetcher: (arg: A) => Promise<T>,
  initialArg: A,
  describeError: (err: unknown) => string,
): RailFeed<T, A> {
  const [data, setData] = useState<T | null>(null);
  const [arg, setArg] = useState<A>(initialArg);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Newest request wins: an older, slower answer never overwrites a newer one.
  const requestId = useRef(0);
  const inFlight = useRef(false);
  const hasData = useRef(false);
  const mounted = useRef(true);
  const describe = useRef(describeError);
  const initial = useRef(initialArg);
  useEffect(() => {
    describe.current = describeError;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (nextArg: A, spin: boolean) => {
      const id = ++requestId.current;
      inFlight.current = true;
      const started = Date.now();
      if (spin) setRefreshing(true);
      let result: { ok: true; value: T; at: Date } | { ok: false; err: unknown };
      try {
        const value = await fetcher(nextArg);
        result = { ok: true, value, at: new Date() };
      } catch (err) {
        result = { ok: false, err };
      }
      if (spin) {
        const left = MIN_SPIN_MS - (Date.now() - started);
        if (left > 0) await wait(left);
      }
      if (id !== requestId.current || !mounted.current) return;
      inFlight.current = false;
      if (result.ok) {
        hasData.current = true;
        setData(result.value);
        setArg(nextArg);
        setUpdatedAt(result.at);
        setError(null);
      } else {
        setError(describe.current(result.err));
      }
      setRefreshing(false);
    },
    [fetcher],
  );

  // First load, and a new one if the fetcher itself changes (e.g. a new access token).
  useEffect(() => {
    void run(initial.current, false);
  }, [run]);

  const load = useCallback(
    (nextArg: A) => {
      if (inFlight.current) return;
      void run(nextArg, false);
    },
    [run],
  );
  const refresh = useCallback(() => {
    if (inFlight.current) return;
    void run(arg, true);
  }, [run, arg]);

  const status: RailStatus = data !== null ? "loaded" : error !== null ? "error" : "loading";
  return { data, status, error, refreshing, updatedAt, arg, load, refresh };
}

/** "14:32", 24-hour, in the visitor's local time zone. */
export function formatUpdatedTime(at: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

export function RefreshButton({
  label,
  refreshing,
  onRefresh,
}: {
  label: string;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const spin = refreshing && !prefersReducedMotionNow();
  return (
    <button
      type="button"
      className="trends-card__refresh"
      aria-label={label}
      aria-busy={refreshing ? true : undefined}
      aria-disabled={refreshing ? true : undefined}
      onClick={() => {
        if (refreshing) return;
        onRefresh();
      }}
    >
      <img
        className={`${spin ? "trends-card__refresh-icon trends-card__refresh-icon--spin" : "trends-card__refresh-icon"} sn-ink-icon`}
        src={refreshIcon}
        alt=""
        width={24}
        height={24}
      />
    </button>
  );
}

export function RailUpdated({ updatedAt }: { updatedAt: Date | null }) {
  const text = updatedAt ? `Updated ${formatUpdatedTime(updatedAt)}` : "";
  return (
    <>
      {updatedAt && <p className="trends-card__updated">{text}</p>}
      <span className="sn-visually-hidden" aria-live="polite" data-testid="rail-updated-live">
        {text}
      </span>
    </>
  );
}

/** The card's error line. With rows on screen it sits above them; the refresh button in the header retries. */
export function RailError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="trends-card__status trends-card__status--error" role="alert">
      {message}
    </p>
  );
}
