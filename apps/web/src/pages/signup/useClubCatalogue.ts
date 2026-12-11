// The club catalogue list behind both club pickers: sign-up's "Join a club" step and Edit Profile's
// Preferred Club picker (Decision Log #902). Extracted from ClubPickerStep unchanged: a server search over
// the WHOLE catalogue (GET /clubs?q=, Decision Log #662), debounced, the previous request aborted on every
// change, each term restarting from the first page, "Load more" carrying the same term, and a failed
// search keeping the list on screen with a retry.
import { useEffect, useRef, useState } from "react";
import { listClubs, ClubsApiError } from "../../api/clubs";
import type { ClubSummary } from "../../api/clubs";
import { CLUB_SEARCH_DEBOUNCE_MS } from "../leaderboard/ClubSearch";

export function useClubCatalogue(accessToken: string) {
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [searching, setSearching] = useState(false);
  // The q the list on screen (and its cursor) belongs to; "Load more" carries the same one.
  const listQ = useRef<string | undefined>(undefined);
  const loadMoreController = useRef<AbortController | null>(null);

  const search = filter.trim();

  useEffect(() => {
    // Aborting on every change is what keeps an older answer from replacing a newer one.
    const controller = new AbortController();
    loadMoreController.current?.abort();
    setLoadingMore(false);
    setLoadError(null);
    setSearching(true);
    const q = search || undefined;
    const timer = setTimeout(
      () => {
        listClubs(accessToken, undefined, { q, signal: controller.signal })
          .then((result) => {
            if (controller.signal.aborted) return;
            listQ.current = q;
            setClubs(result.items);
            setNextCursor(result.nextCursor);
            setLoading(false);
            setSearching(false);
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            // The list already on screen stays; only the error line is added.
            setLoadError(err instanceof ClubsApiError ? err.message : "Couldn't load clubs.");
            setLoading(false);
            setSearching(false);
          });
      },
      q ? CLUB_SEARCH_DEBOUNCE_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [accessToken, search, attempt]);

  async function loadMore() {
    if (!nextCursor) return;
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    try {
      const result = await listClubs(accessToken, nextCursor, { q: listQ.current, signal: controller.signal });
      if (controller.signal.aborted) return;
      setClubs((prev) => [...prev, ...result.items]);
      setNextCursor(result.nextCursor);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadError(err instanceof ClubsApiError ? err.message : "Couldn't load more clubs.");
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  return {
    clubs,
    nextCursor,
    loading,
    loadingMore,
    loadError,
    filter,
    setFilter,
    search,
    searching,
    retry: () => setAttempt((n) => n + 1),
    loadMore,
  };
}
