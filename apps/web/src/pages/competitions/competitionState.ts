// Which status pill and which ONE primary action the detail page shows. Pure; every input comes from
// GET /competitions/:id.
import type { CompetitionDetail } from "../../api/competitions";
import { COMPETITION_COPY as copy, NOT_ELIGIBLE_COPY } from "./competitionCopy";

// R119b built the enter, predict and vote screens; the results screen is R119c and its action stays
// disabled until its route exists. A Prediction competition's /enter redirects to /predict.
export const LIVE_ACTIONS: Record<CompetitionActionKind, boolean> = {
  enter: true,
  predict: true,
  vote: true,
  results: false,
};

export type CompetitionActionKind = "enter" | "predict" | "vote" | "results";

export interface CompetitionAction {
  kind: CompetitionActionKind;
  label: string;
  /** The route this action opens. */
  to: string;
  /** Set when the server says the person cannot do this: the plain sentence shown under the button. */
  reason: string | null;
}

export type CompetitionPill = "open" | "voting" | "closed" | "results";

export function pillFor(c: Pick<CompetitionDetail, "status" | "votingOpen">): CompetitionPill {
  if (c.status === "published") return "results";
  if (c.votingOpen) return "voting";
  return c.status === "open" ? "open" : "closed";
}

export const PILL_LABEL: Record<CompetitionPill, string> = {
  open: copy.statusOpen,
  voting: copy.statusVoting,
  closed: copy.statusClosed,
  results: copy.statusResults,
};

function reasonFor(c: CompetitionDetail): string | null {
  switch (c.cannotEnterReason) {
    case "not_eligible":
      return NOT_ELIGIBLE_COPY[c.notEligibleBecause ?? "account_restricted"];
    case "not_open_yet":
      return copy.reasonNotOpenYet;
    case "closed":
      return copy.reasonClosed;
    case "limit_reached":
      return copy.reasonLimit;
    default:
      return null;
  }
}

export function primaryAction(c: CompetitionDetail): CompetitionAction {
  const base = `/competitions/${c.id}`;
  const action = (kind: CompetitionActionKind, label: string, path: string, reason: string | null = null) => ({
    kind,
    label,
    to: `${base}/${path}`,
    reason,
  });

  if (c.status === "published") return action("results", copy.actionResults, "results");

  if (c.votingOpen) {
    // Voting needs consent and a verified email, not a complete profile (the API's own guards).
    const blocked =
      c.notEligibleBecause === "account_restricted" ||
      c.notEligibleBecause === "guardian_consent_pending" ||
      c.notEligibleBecause === "email_not_verified";
    return action("vote", copy.actionVote, "vote", blocked ? NOT_ELIGIBLE_COPY[c.notEligibleBecause!] : null);
  }

  // Picks can change until each kickoff, even after entries close (R116, ASSUMED 1).
  const picksStillOpen =
    c.type === "prediction" &&
    !c.notEligibleBecause &&
    c.myEntries.some((e) => !e.removed) &&
    c.fixtures.some((f) => !f.locked);
  if (picksStillOpen) return action("predict", copy.actionPredict, "predict");

  return action("enter", copy.actionEnter, "enter", c.canEnter ? null : (reasonFor(c) ?? copy.reasonClosed));
}
