// Autosave for the predict screen: one pick per entry and match, saved a short moment after the last
// change. Saves of one pick never overlap (the latest value is sent when the one in flight returns), and
// anything still waiting is sent when the page is left.
import { useCallback, useEffect, useRef, useState } from "react";
import { CompetitionApiError, setPrediction } from "../../api/competitions";
import { refusalText } from "./competitionRefusal";

export const PICK_DEBOUNCE_MS = 700;

export interface Goals {
  homeGoals: number;
  awayGoals: number;
}

export interface Draft {
  home: number | null;
  away: number | null;
}

export type SaveStatus = "incomplete" | "saving" | "saved" | "failed";

export interface PickState {
  /** What the steppers show. Absent until the person changes something. */
  draft?: Draft;
  /** What the server last accepted in this visit. */
  saved?: Goals;
  status?: SaveStatus;
  error?: string;
}

// Codes that mean this match takes no more picks.
const LOCK_CODES = ["competition_prediction_locked", "competition_predictions_closed", "competition_fixture_voided"];

export const pickKey = (entryId: string, matchId: string) => `${entryId}:${matchId}`;

const same = (a: Goals | undefined, b: Goals) => a?.homeGoals === b.homeGoals && a?.awayGoals === b.awayGoals;

interface Options {
  token: string | null;
  competitionId: string;
  onSaved: (matchId: string, goals: Goals) => void;
  /** The server refused because the match (or the competition) takes no more picks. */
  onLocked: () => void;
}

interface Job {
  entryId: string;
  matchId: string;
  /** What should be saved; null while a score is missing. */
  goals: Goals | null;
  /** What the server holds, as far as this page knows. */
  server?: Goals;
  timer?: ReturnType<typeof setTimeout>;
  inFlight: boolean;
}

export function usePredictionAutosave({ token, competitionId, onSaved, onLocked }: Options) {
  const [picks, setPicks] = useState<Record<string, PickState>>({});
  const jobs = useRef(new Map<string, Job>());
  const callbacks = useRef({ onSaved, onLocked });
  callbacks.current = { onSaved, onLocked };

  const patch = useCallback((key: string, next: PickState) => {
    setPicks((all) => ({ ...all, [key]: { ...all[key], ...next } }));
  }, []);

  const run = useCallback(
    async (key: string): Promise<void> => {
      const job = jobs.current.get(key);
      if (!token || !job || job.inFlight || !job.goals) return;
      const sent = job.goals;
      job.inFlight = true;
      patch(key, { status: "saving", error: undefined });
      try {
        await setPrediction(token, competitionId, job.entryId, job.matchId, sent);
      } catch (error) {
        job.inFlight = false;
        const code = error instanceof CompetitionApiError ? error.code : undefined;
        if (code && LOCK_CODES.includes(code)) {
          job.goals = null;
          clearTimeout(job.timer);
          job.timer = undefined;
          patch(key, { draft: undefined, status: undefined, error: undefined });
          callbacks.current.onLocked();
          return;
        }
        patch(key, { status: "failed", error: refusalText(error, "") || undefined });
        return;
      }
      job.inFlight = false;
      job.server = sent;
      if (!job.goals) {
        patch(key, { saved: sent, status: "incomplete" });
      } else if (same(sent, job.goals)) {
        patch(key, { saved: sent, status: "saved" });
        callbacks.current.onSaved(job.matchId, sent);
      } else {
        patch(key, { saved: sent, status: "saving" });
        // The value moved on while this one was in flight. If its own wait is over, send it now.
        if (job.timer === undefined) void run(key);
      }
    },
    [token, competitionId, patch],
  );

  const change = useCallback(
    (entryId: string, matchId: string, draft: Draft, server: Goals | undefined) => {
      const key = pickKey(entryId, matchId);
      let job = jobs.current.get(key);
      if (!job) {
        job = { entryId, matchId, goals: null, server, inFlight: false };
        jobs.current.set(key, job);
      }
      clearTimeout(job.timer);
      job.timer = undefined;
      if (draft.home === null || draft.away === null) {
        job.goals = null;
        patch(key, { draft, status: "incomplete", error: undefined });
        return;
      }
      job.goals = { homeGoals: draft.home, awayGoals: draft.away };
      if (!job.inFlight && same(job.server, job.goals)) {
        patch(key, { draft, status: "saved", error: undefined });
        return;
      }
      patch(key, { draft, status: "saving", error: undefined });
      const scheduled = job;
      job.timer = setTimeout(() => {
        scheduled.timer = undefined;
        void run(key);
      }, PICK_DEBOUNCE_MS);
    },
    [patch, run],
  );

  const retry = useCallback((key: string) => void run(key), [run]);

  // Leaving the page sends whatever is still waiting for its debounce.
  useEffect(() => {
    const live = jobs.current;
    return () => {
      for (const [key, job] of live) {
        if (job.timer === undefined) continue;
        clearTimeout(job.timer);
        job.timer = undefined;
        void run(key);
      }
    };
  }, [run]);

  return { picks, change, retry };
}
