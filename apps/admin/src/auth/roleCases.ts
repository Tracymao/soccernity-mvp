// What each role is shown, in one table the specs share (TRN-4D). Every line follows the API gate behind the row; see adminRoles.ts.
const ESTABLISHED = ["dashboard", "articles", "users", "moderation", "categories", "contest", "talents", "competitions", "tournaments", "clubs", "media", "activity", "settings"];

export const ROLE_CASES: Array<[string, { nav: string[] }]> = [
  ["editor", { nav: ESTABLISHED }],
  ["moderator", { nav: [...ESTABLISHED, "username-reviews"] }],
  ["superadmin", { nav: [...ESTABLISHED, "username-reviews"] }],
  ["admin", { nav: [...ESTABLISHED, "username-reviews"] }],
  ["tournament_coordinator", { nav: ["tournaments", "clubs"] }],
];
