// DRAFT COPY. Every string a person sees on the Competition screens (R119a, B-100 / B-052), for the
// maintenance session to replace. NOT approved wording. Points only: no money, no prizes.
// Change wording here only. The numbers in the rules (3, 1, 500, 300, 150) mirror
// services/api/src/modules/competition and must move with it.
import type { NotEligibleReason } from "../../api/competitions";

export const COMPETITION_COPY = {
  // List
  eyebrow: "Soccernity",
  listTitle: "Competitions",
  sectionOpen: "Open now",
  sectionVoting: "Voting",
  sectionPast: "Past",
  emptyList: "No competitions right now. Check back soon.",
  loadingList: "Loading competitions…",
  listError: "Couldn’t load competitions. Please try again.",
  retry: "Retry",
  showMore: "Show more",
  showMoreError: "Couldn’t load more. Please try again.",
  loggedOut: "Log in to see competitions.",
  logIn: "Log in",

  // Shared
  typePrediction: "Prediction",
  typeCommentary: "Commentary",
  opens: "Opens",
  closes: "Closes",
  closed: "Closed",
  votingEnds: "Voting ends",
  notEntered: "Not entered",
  topThree: "Top three",
  places: ["1st", "2nd", "3rd"],

  // Detail
  backToList: "All competitions",
  loadingDetail: "Loading the competition…",
  detailError: "Couldn’t load this competition. Please try again.",
  notFound: "This competition isn’t available.",
  statusOpen: "Open",
  statusVoting: "Voting",
  statusClosed: "Closed",
  statusResults: "Results",
  howItWorks: "How it works",
  howPrediction:
    "Pick the final score of each match. You get 3 points for the exact score and 1 for the right result. Picks lock at kickoff.",
  howCommentary: "Post your take, then the community votes.",
  howCustomMissing: "Entries are scored by Soccernity.",
  rulesLink: "Competition rules",
  fixtures: "Matches",
  noPick: "No pick",
  yourPick: "Your pick",
  locked: "Locked",
  voided: "Void",
  teamTbc: "To be confirmed",
  versus: "v",
  yourEntries: "Your entries",
  noEntries: "You haven’t entered yet.",
  entry: "Entry",
  submitted: "Last changed",
  removed: "Removed",
  viewPost: "View post",

  // Primary action
  actionEnter: "Enter",
  actionPredict: "Make your picks",
  actionVote: "Vote",
  actionResults: "View results",

  // Why the action is not available
  reasonNotOpenYet: "This competition hasn’t opened yet.",
  reasonClosed: "Entries are closed.",
  reasonLimit: "You’ve used all your entries.",

  // Leaderboard entry point
  browseLink: "Browse competitions",
} as const;

export const NOT_ELIGIBLE_COPY: Record<NotEligibleReason, string> = {
  account_restricted: "Your account can’t enter competitions right now.",
  guardian_consent_pending: "You can enter once your parent or guardian has given consent.",
  email_not_verified: "Verify your email address to enter.",
  profile_incomplete: "Finish setting up your profile to enter.",
  age: "This competition isn’t open to your age group.",
};

export const COMPETITION_RULES_COPY: { title: string; close: string; sections: { heading: string; items: string[] }[] } = {
  title: "Competition rules",
  close: "Close",
  sections: [
    {
      heading: "Entering",
      items: [
        "You need a verified email address and a completed profile to enter.",
        "If you are under 18, your parent or guardian must have given consent.",
        "Each competition shows when it closes and how many entries you can make.",
      ],
    },
    {
      heading: "Prediction",
      items: [
        "Pick the final score of each match. Picks lock at kickoff.",
        "3 points for the exact score, 1 point for the right result.",
        "A postponed, abandoned or cancelled match is not counted for anyone.",
        "Other players can’t see your picks.",
      ],
    },
    {
      heading: "Commentary",
      items: [
        "Enter one of your own posts. A video is optional.",
        "You have one vote in each competition. You can remove it until voting closes.",
      ],
    },
    {
      heading: "Results and points",
      items: [
        "Each player can take one place in a competition, with their best entry.",
        "When results are published, 1st place gets 500 points, 2nd gets 300 and 3rd gets 150.",
        "Points count on the leaderboard.",
        "An entry that breaks the community rules can be removed, along with its place and points.",
      ],
    },
  ],
};

// The notification centre's rows. {name} is the competition's name.
export const COMPETITION_NOTIFICATION_ROWS = {
  competition_opens: " is open.",
  competition_results: " results are out.",
  competition_placed: ": you placed in the top three.",
  fallbackName: "A competition",
} as const;

export function entriesCountText(count: number): string {
  return count === 1 ? "1 entry" : `${count} entries`;
}

export function myEntriesText(mine: number, max: number | undefined): string {
  if (mine === 0) return COMPETITION_COPY.notEntered;
  if (max === undefined) return `You: ${entriesCountText(mine)}`;
  return `${mine} of ${max} ${max === 1 ? "entry" : "entries"}`;
}

export function picksMadeText(made: number, total: number): string {
  return `${made} of ${total} ${total === 1 ? "match" : "matches"} picked`;
}
