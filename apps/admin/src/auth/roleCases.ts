// What each role is shown, in one table the specs share (TRN-4D). Every line follows the API gate behind the row; see adminRoles.ts.
const SHARED = ["dashboard", "contest", "talents", "competitions", "tournaments", "clubs", "activity"];
const EVERYTHING = [...SHARED, "articles", "categories", "media", "users", "moderation", "username-reviews", "settings"];

export const ROLE_CASES: Array<[string, { nav: string[] }]> = [
  ["editor", { nav: [...SHARED, "articles", "categories", "media"] }],
  ["moderator", { nav: [...SHARED, "users", "moderation", "username-reviews"] }],
  ["superadmin", { nav: EVERYTHING }],
  ["admin", { nav: EVERYTHING }],
  ["tournament_coordinator", { nav: ["tournaments", "clubs"] }],
];
