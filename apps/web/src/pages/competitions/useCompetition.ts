// GET /competitions/:id for the play screens: loading, loaded, not found, error with a retry. `refresh`
// reads it again without going back to the skeleton (after a write).
import { useCallback, useEffect, useState } from "react";
import { CompetitionApiError, getCompetition, type CompetitionDetail } from "../../api/competitions";

export type CompetitionLoadState = "loading" | "loaded" | "error" | "not-found";

export function useCompetition(token: string | null, id: string) {
  const [state, setState] = useState<CompetitionLoadState>("loading");
  const [data, setData] = useState<CompetitionDetail | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setState("loading");
    setData(null);
    getCompetition(token, id)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setState("loaded");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState(error instanceof CompetitionApiError && error.status === 404 ? "not-found" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, id, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const refresh = useCallback(async () => {
    if (!token) return;
    setData(await getCompetition(token, id));
  }, [token, id]);

  return { state, data, retry, refresh };
}
