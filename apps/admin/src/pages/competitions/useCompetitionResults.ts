// GET /admin/competitions/:id/results. "page" reads one page and then more on request (the preview);
// "all" follows the cursor to the end, because custom score entry counts every entry.
import { useCallback, useEffect, useRef, useState } from "react";
import { getCompetitionResults, type CompetitionMetric, type CompetitionResultItem } from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";

export type ResultsMode = "page" | "all" | null;

interface Data {
  key: string;
  metric: CompetitionMetric;
  items: CompetitionResultItem[];
  nextCursor: string | null;
}

const messageOf = (err: unknown) => (err instanceof AdminApiError ? err.message : "Couldn’t load the entries.");

export function useCompetitionResults(id: string, status: string, mode: ResultsMode) {
  const key = `${id}:${status}:${mode}`;
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the latest request may write.
  const latest = useRef(0);

  const load = useCallback(
    async (after?: Data) => {
      if (!mode) return;
      const request = ++latest.current;
      setLoading(true);
      setError(null);
      try {
        let page = await getCompetitionResults(id, { cursor: after?.nextCursor ?? undefined });
        const items = [...(after?.items ?? []), ...page.items];
        while (mode === "all" && page.nextCursor && request === latest.current) {
          page = await getCompetitionResults(id, { cursor: page.nextCursor });
          items.push(...page.items);
        }
        if (request === latest.current) setData({ key, metric: page.metric, items, nextCursor: page.nextCursor });
      } catch (err) {
        if (request === latest.current) setError(messageOf(err));
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [id, key, mode],
  );

  useEffect(() => {
    void load();
    return () => {
      latest.current += 1;
    };
  }, [load]);

  const current = data?.key === key ? data : null;
  return {
    data: current,
    loading: loading || (mode !== null && !current && !error),
    error,
    refresh: () => void load(),
    loadMore: () => {
      if (current) void load(current);
    },
    /** Records scores the server has just accepted, without reading everything again. */
    applyScores: (saved: ReadonlyMap<string, number>) =>
      setData(
        (d) => d && { ...d, items: d.items.map((i) => ({ ...i, score: saved.get(i.entryId) ?? i.score })) },
      ),
  };
}

export type ResultsState = ReturnType<typeof useCompetitionResults>;
