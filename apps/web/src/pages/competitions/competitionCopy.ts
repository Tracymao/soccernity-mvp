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
  sectionClosed: "Waiting for results",
  closedNote: "Entries are closed. Results will be published soon.",
  sectionPast: "Past",
  emptyList: "No competitions right now. Check back soon.",
  loadingList: "Loading competitions…",
  listError: "Couldn’t load competitions. Please try again.",
  retry: "Try again",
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

  // Why the action is not available
  reasonNotOpenYet: "This competition hasn’t opened yet.",
  reasonClosed: "Entries are closed.",
  reasonLimit: "You’ve used all your entries.",

  // Leaderboard entry point
  browseLink: "Browse competitions",
} as const;

// DRAFT COPY (R119b). The predict, enter and vote screens.
export const COMPETITION_PLAY_COPY = {
  // Shared
  backToCompetition: "Back to the competition",
  loading: "Loading…",
  loadError: "Couldn’t load this page. Please try again.",
  rateLimited: "Too many changes at once. Wait a moment, then try again.",
  actionError: "That didn’t work. Please try again.",
  notOpenYet: "This competition hasn’t opened yet.",

  // Predict
  predictTitle: "Your picks",
  predictScoring: "You get 3 points for the exact score, 1 for the right result and 0 for a match you don’t pick.",
  predictClosed: "Picks are closed for this competition.",
  startTitle: "You haven’t entered yet.",
  startAction: "Start your picks",
  addEntry: "Add another entry",
  adding: "Adding…",
  allEntriesUsed: "You’ve used all your entries.",
  switcherLabel: "Your entries",
  previousEntry: "Previous entry",
  nextEntry: "Next entry",
  entryUnavailable: "That entry isn’t available.",
  saved: "Saved",
  saving: "Saving…",
  failed: "Not saved.",
  retry: "Try again",
  lockedAtKickoff: "Locked at kickoff",
  locked: "Locked",
  voided: "Void",
  voidedNote: "This match doesn’t count for anyone.",
  needBoth: "Add both scores to save.",
  noPick: "No pick",

  // Enter Commentary
  enterTitle: "Enter Commentary",
  chooseLegend: "Choose one of your posts",
  writeNew: "Write a new post",
  noPosts: "You have no posts to enter yet.",
  olderPosts: "Show older posts",
  loadingPosts: "Loading your posts…",
  postsError: "Couldn’t load your posts. Please try again.",
  postsErrorMore: "Couldn’t load more posts. Please try again.",
  checking: "Checking",
  notApproved: "Not approved",
  inCompetition: "Already in a competition", // DRAFT COPY (R121)
  continueAction: "Continue",
  confirmTitle: "Enter this post",
  confirmAction: "Enter this post",
  entering: "Entering…",
  chooseAnother: "Choose a different post",
  youreIn: "You’re in",
  youreInBody: "Your post is entered. It stays out of the Community feed until the results are out.",
  viewEntry: "View your entry",
  enterAnother: "Enter another post",
  videoLabel: "Video attached to this post",
  imageAlt: "Picture attached to this post",

  // Community page, while writing a post for a competition
  composeBanner: "Writing a post for a competition. Post it, then choose it to enter.",
  composeBack: "Back without posting",

  // Vote
  voteTitle: "Entries",
  voteIntro: "You have 1 vote. You can change it until voting closes.",
  yourVote: "Your vote",
  noEntries: "No entries to vote on",
  votingNotOpen: "Voting hasn’t opened yet.",
  votingClosed: "Voting isn’t open.",
  alreadyVoted: "You’ve already voted for another entry.",
  moveVote: "Move my vote here",
  keepVote: "Keep my vote",
  voteMovedHalf: "Your old vote was removed, but this one wasn’t saved. Vote again.",
  notVotable: "That entry can no longer be voted on.",
  voteError: "Couldn’t update your vote. Please try again.",
  mediaUnavailable: "This file can’t be shown yet.",
  entryChecking: "This file is still being checked.", // DRAFT COPY (R121)
  viewPost: "View post",
  showMore: "Show more",
  showMoreError: "Couldn’t load more. Please try again.",
} as const;

// Refusals of POST /competitions/:id/entries, by code.
export const ENTER_ERROR_COPY: Record<string, string> = {
  competition_post_already_entered: "That post is already in a competition.",
  competition_post_not_eligible: "That post can’t be entered.",
  competition_post_not_found: "That post is no longer available.",
  competition_post_not_yours: "You can only enter your own post.",
  competition_entry_limit_reached: "You’ve used all your entries.",
  competition_entries_closed: "Entries are closed.",
  competition_not_open_yet: "This competition hasn’t opened yet.",
};

export function picksHeaderText(made: number, total: number): string {
  return `${made} of ${total} ${total === 1 ? "pick" : "picks"} made`;
}

export function entryPositionText(position: number, count: number): string {
  return `Entry ${position} of ${count}`;
}

export function entriesLeftText(left: number): string {
  return left === 1
    ? "This is your last entry for this competition."
    : `You have ${left} entries left, including this one.`;
}

export function savedAnnouncement(home: string, away: string, homeGoals: number, awayGoals: number): string {
  return `Saved: ${home} ${homeGoals}, ${away} ${awayGoals}`;
}

export function stepperLabel(direction: "increase" | "decrease", team: string): string {
  return `${direction === "increase" ? "Increase" : "Decrease"} ${team} goals`;
}

export function goalsLabel(team: string): string {
  return `${team} goals`;
}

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

// DRAFT COPY (R119c). Published results: the detail page and the Leaderboard's Competition tab.
export const COMPETITION_RESULTS_COPY = {
  // Table
  rank: "Rank",
  player: "Player",
  club: "Club",
  score: "Score",
  accuracy: "Accuracy",
  votes: "Votes",
  you: "You",

  // Detail page
  title: "Results",
  podium: "Top three",
  placed: "You placed",
  notPlaced: "You entered but didn’t place.",
  noPlacings: "No placings in this competition.",
  privatePlacings: "Placings for this competition aren’t public.",
  points: "points",
  showMore: "Show more",
  showMoreError: "Couldn’t load more. Please try again.",
  loadingMore: "Loading…",

  // Leaderboard tab
  pickerLabel: "COMPETITION",
  pickerName: "Competition",
  loading: "Loading the results…",
  error: "Couldn’t load competition results. Please try again.",
  retry: "Try again",
  nonePublished: {
    prediction: "No published Prediction competitions yet.",
    commentary: "No published Commentary competitions yet.",
  },
  clubEmpty: "No placings from this club in this competition.",
  regionEmpty: "No entries from this region yet.",
  filtersEmpty: "Nobody matches these filters yet.",
  meta: "Competition board, published results",
} as const;

/** The fixed points for places 1 to 3 (services/api points.constants.ts, COMPETITION_PLACEMENT_POINTS). */
export const PLACEMENT_POINTS = [500, 300, 150] as const;
