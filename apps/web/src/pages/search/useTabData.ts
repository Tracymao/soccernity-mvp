// One request for a search tab. A new `load` (a new query) starts again; a late answer to an older one is
// ignored. `retry` repeats the request and leaves the error on screen until it succeeds.
import { useCallback, useEffect, useRef, useState } from "react";

export interface TabData<T> {
  status: "loading" | "loaded" | "error";
  data: T | null;
  error: string | null;
  retrying: boolean;
  retry: () => void;
}

export function useTabData<T>(load: () => Promise<T>, describeError: (err: unknown) => string): TabData<T> {
  const [state, setState] = useState<Omit<TabData<T>, "retry" | "retrying">>({ status: "loading", data: null, error: null });
  const [retrying, setRetrying] = useState(false);
  const latest = useRef(0);

  const run = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const data = await load();
      if (mine === latest.current) setState({ status: "loaded", data, error: null });
    } catch (err) {
      if (mine === latest.current) setState({ status: "error", data: null, error: describeError(err) });
    }
  }, [load, describeError]);

  useEffect(() => {
    setState({ status: "loading", data: null, error: null });
    void run();
    return () => {
      latest.current += 1;
    };
  }, [run]);

  const retry = useCallback(() => {
    setRetrying(true);
    void run().finally(() => setRetrying(false));
  }, [run]);

  return { ...state, retrying, retry };
}
