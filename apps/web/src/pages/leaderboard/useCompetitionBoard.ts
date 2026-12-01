// Data for the Leaderboard's Competition tab: the published competitions (GET /leaderboard/competitions,
// every page, so a type's competitions are all in the picker) and the chosen one's places. Nothing is asked
// for until the tab is open. An answer for an earlier competition, club or region is never shown for a later one.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getLeaderboardCompetitionResults,
  listLeaderboardCompetitions,
  type CompetitionResultRow,
  type CompetitionType,
  type LeaderboardCompetition,
} from "../../api/competitions";
import type { Continent } from "@soccernity/shared";

export type BoardStatus = "loading" | "ready" | "error";

// A stop for a server that never ends its cursor: 20 pages of 50.
const MAX_LIST_PAGES = 20;

async function allCompetitions(token: string): Promise<LeaderboardCompetition[]> {
  const items: LeaderboardCompetition[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const result = await listLeaderboardCompetitions(token, cursor);
    items.push(...result.items);
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return items;
}

interface Rows {
  key: string;
  status: BoardStatus;
  items: CompetitionResultRow[];
  nextCursor: string | null;
  loadingMore: boolean;
  moreFailed: boolean;
}

const emptyRows = (key: string, status: BoardStatus = "loading"): Rows => ({
  key,
  status,
  items: [],
  nextCursor: null,
  loadingMore: false,
  moreFailed: false,
});

export function useCompetitionBoard(
  token: string | null,
  active: boolean,
  type: CompetitionType,
  clubId: string | undefined,
  region: Continent | undefined,
) {
  const [list, setList] = useState<{ status: BoardStatus; items: LeaderboardCompetition[] }>({
    status: "loading",
    items: [],
  });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [rows, setRows] = useState<Rows>(() => emptyRows(""));
  const [attempt, setAttempt] = useState(0);

  // Read again each time the tab is opened, so a competition published meanwhile is there.
  useEffect(() => {
    if (!token || !active) return;
    let cancelled = false;
    setList((prev) => (prev.status === "ready" ? prev : { status: "loading", items: [] }));
    allCompetitions(token)
      .then((items) => {
        if (!cancelled) setList({ status: "ready", items });
      })
      .catch(() => {
        if (!cancelled) setList({ status: "error", items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [token, active, attempt]);

  const options = list.items.filter((c) => c.type === type);
  // The list is newest first, so the first of the type is the latest published.
  const selected = options.find((c) => c.id === pickedId) ?? options[0] ?? null;
  const selectedId = selected?.id;
  const key = selectedId ? `${selectedId}|${clubId ?? ""}|${region ?? ""}` : "";
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    if (!token || !active || !selectedId) return;
    let cancelled = false;
    setRows(emptyRows(key));
    getLeaderboardCompetitionResults(token, { competitionId: selectedId, clubId, region })
      .then((page) => {
        if (!cancelled) setRows({ ...emptyRows(key, "ready"), items: page.items, nextCursor: page.nextCursor });
      })
      .catch(() => {
        if (!cancelled) setRows(emptyRows(key, "error"));
      });
    return () => {
      cancelled = true;
    };
  }, [token, active, selectedId, clubId, region, key, attempt]);

  const current = rows.key === key ? rows : emptyRows(key);

  const loadMore = useCallback(async () => {
    if (!token || !selectedId || !current.nextCursor || current.loadingMore) return;
    const requested = key;
    const update = (change: (prev: Rows) => Rows) => {
      if (keyRef.current === requested) setRows(change);
    };
    update((prev) => ({ ...prev, loadingMore: true, moreFailed: false }));
    try {
      const page = await getLeaderboardCompetitionResults(token, {
        competitionId: selectedId,
        clubId,
        region,
        cursor: current.nextCursor,
      });
      update((prev) => ({
        ...prev,
        items: [...prev.items, ...page.items],
        nextCursor: page.nextCursor,
        loadingMore: false,
      }));
    } catch {
      update((prev) => ({ ...prev, loadingMore: false, moreFailed: true }));
    }
  }, [token, selectedId, clubId, region, key, current.nextCursor, current.loadingMore]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    status: list.status === "ready" && selected ? current.status : list.status,
    options,
    selected,
    pick: setPickedId,
    rows: current.items,
    nextCursor: current.nextCursor,
    loadingMore: current.loadingMore,
    moreFailed: current.moreFailed,
    loadMore,
    retry,
  };
}
