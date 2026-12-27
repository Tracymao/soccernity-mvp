# A29-A Dev: the Reopen dialog says what happens to the next match

Branch `sprint-6/reopen-dependent-warning`. Decision Log #929, register Section 470. Not merged; the PR is into `main`.

**Numbers seen.** I fetched `main` first: it is at `8e53271` (PR #1307), and `9fc9780b` from the brief is an ancestor of it. The highest Dev numbers on `main` were Decision Log #928 and register Section 469, so I took #929 / Section 470. I saw no other Dev numbers.

## What was built

Before, reopening a confirmed knockout result whose winner was already placed in a later match gave no warning. If the later match had a result, the API refused only after Reopen was pressed. If it had none, the winner was silently taken out of it. Now the dialog says which, before the press.

| Layer | File | Change |
|---|---|---|
| API, shared lookup | `services/api/src/modules/tournaments/tournament-bracket-progress.ts` | New `decidedTieDependents(tx, match, walkoverScore)`: the tie's legs, `tieOutcome`, the next-round matches that hold the winner, and the first of them that has a result. `beforeReopen` now calls it. Same refusals, same writes, same error codes and messages. New `reopenImpactOf(tx, match)` calls the same lookup, so the warning and the guard cannot disagree. Read-only. |
| API, detail | `services/api/src/modules/admin-tournaments/admin-tournament-matches.service.ts` | `detail()` returns `reopenImpact`: `null`, or `{ matchNumber, roundLabel, winnerName, hasResult }`. |
| Admin type | `apps/admin/src/api/tournamentMatches.ts` | `ReopenImpact`, and `MatchDetail.reopenImpact`. |
| Dialog | `apps/admin/src/pages/tournaments/matches/MatchPage.tsx` | The callout and the disabled state (below). |
| Style | `apps/admin/src/pages/tournaments/matches/matches.css` | One rule: `.tf-dialog .tf-btn.tm-reopen-blocked:disabled`. |

`reopenImpact` is `null` unless the match is `confirmed`, is a knockout tie, the tie is decided, and its winner is already in a later match. When more than one later match holds the winner (not seen in a generated bracket), the one that blocks is used, as in the guard. Only the match number, the round label, the winner's entry name and `hasResult` are sent. No new endpoint, no migration, no schema change.

## The exact copy

All of it sits in a `ct-callout` (the page's existing note with a navy bar, navy text, 13px) under the existing sentence. The existing sentence, "The result goes back to “Result in” and stops counting until it is confirmed again. If a later match already depends on it, the API says so and nothing changes.", is untouched.

- `reopenImpact` null: nothing added. The dialog is as before.
- `hasResult` false: "Match 36, Semi-final already has Northgate Rovers in it. Reopening takes them out of that match until this result is confirmed again." Reopen enabled.
- `hasResult` true: "Match 36, Semi-final already has a result of its own. Reopen that match first." Reopen disabled.
- A null match number reads "The next match"; a null round label is left out ("Match 36").
- The refusal when a result is entered after the dialog opened is unchanged (the API's "…already has a result of its own. Reopen that match first.", shown on the page).

## Disabled look: a choice to confirm

You asked for "navy text on grey". The dialog's existing disabled primary button (`.tf-btn--primary:disabled`) is white text on a lighter navy, so reusing it would not have met the brief. I added one scoped rule for this single button, using the project's existing disabled treatment (grey fill `--sn-icon-inactive`, navy text `--sn-text-primary`, as on the Groups and Bants controls). Other dialogs' disabled buttons are not changed.

## Contrast (measured from the pixels of the new shots)

| Pair | Ratio |
|---|---|
| Disabled Reopen: navy (40, 46, 101) on grey (223, 224, 232) | 9.57:1 |
| Callout text on its tint (239, 246, 229) | 11.37:1 |
| Enabled Reopen: white on navy | 12.58:1 |

No red or green text; no new colour, radius or font size. Callout text is 13px, existing notes in the dialog are 12px.

## Tests run (one process, single worker)

| File | Result |
|---|---|
| `services/api/src/modules/tournaments/tournament-reopen-impact.spec.ts` (new, 9 tests) | pass |
| `services/api/src/modules/tournaments/tournament-bracket-progress.spec.ts` (existing, unchanged) | pass |
| `services/api/src/modules/admin-tournaments/admin-tournament-matches.knockout.spec.ts` (existing, unchanged) | pass (24 tests in these three files together) |
| `apps/admin/src/pages/tournaments/matches/MatchPage.test.tsx` (+5 tests: null, hasResult false, hasResult true with Reopen disabled and no call made, the null-number and null-round wording, and the race case) | pass |
| `apps/admin/src/pages/tournaments/matches/reopenWarning.css.test.ts` (new, 5 tests: the one rule is tokens only, navy on grey, no text under 12px, no transition or animation, the reused callout and the dialog's `:focus-visible` rule exist) | pass (39 tests in these two files together) |

The new API spec covers: a decided tie with the winner placed and no result (and the exact object); the same with a result, where `beforeReopen` refuses on the very match the warning names; the warning's `hasResult` always agreeing with whether the guard refuses; a tie not yet decided (none, then level); a match that is not confirmed; a final with no next match; a group match; a two-legged tie (nothing after leg 1, the final named after leg 2, from either leg); and `detail()` sending exactly the four fields.

Lint and typecheck (`tsc --noEmit`) of `services/api` and `apps/admin`: clean. No full suites, no build, no e2e. I ran `npm ci --ignore-scripts` and `prisma generate` in this container to be able to run the above; nothing was added to the repo's dependencies.

## Screenshots (in `docs/screens/web-states-sweep-3/`, INDEX.md and index.json updated)

Taken with the committed runner (`SWEEP_STATES=1`, `SWEEP_ONLY` for just these states, admin dev server on 5198, every API call mocked). I opened **all 4 new shots at full size** and nothing only on a contact sheet.

| INDEX row id | Files | What it shows |
|---|---|---|
| `admin-result-reopen-dialog-dependent-set` | `-after-1280.png`, `-after-640.png` | Match 31, Quarter-final, confirmed; match 36 holds Northgate Rovers, no result. The callout; Reopen enabled. |
| `admin-result-reopen-dialog-dependent-has-result` | `-after-1280.png`, `-after-640.png` | The same, match 36 has a result. The callout; Reopen disabled, navy on grey. |

`admin-result-reopen-dialog-confirmed` (no dependents) I retook as a check: both PNGs came out byte-identical to the committed ones, so the dialog for a match with no dependents did not change, and I left them as they were.

Fixture detail for the Figma builder: the match page behind the dialog is the runner's shared match fixture overlaid with the Quarter-final knockout values (match 31). The page behind the dialog still shows the shared fixture's teams (Northgate Rovers v Millside United).

## Code only (for the Figma builder to draw)

Nothing beyond the two states above. The disabled Reopen button is the only new look, and it is on `-has-result`.

## Not checked

- Nothing was run against a real Postgres (the specs use the in-memory tournament world used by the neighbouring specs); no e2e.
- Real phone, Safari, Firefox, a screen reader, keyboard-only and forced colours were not tried. The button's `aria-describedby` points at the callout; I did not hear it read.
- Real API responses: the shots use mocked ones.
- A real, generated bracket with several areas: tested on one area of 4 teams, single- and two-legged.

## Noted but left out

- `progression_applied`: when the final's winner has already been passed on, `beforeReopen` refuses with that code; `reopenImpact` is `null` for a final (there is no next match), so the dialog does not warn of it before the press. The brief scoped the warning to the next-round match, so I left this to the existing refusal.
- When a result is entered after the dialog opened (the race), the dialog closes and the refusal shows on the page, as before.
- The two-factor step-up dialog still opens the same way; I did not touch it.

## Docs

- Decision Log #929 and register Section 470 (`docs/build-register.md`); a forward pointer added to the Section 467 / #926 line that listed frame `7848:180890` as "no code state".
- One bullet in `docs/project-status-log.md`. CLAUDE.md's "Where things stand" is a pointer to that log, so it needed no edit.
- The Decision Log table in the Build Plan docx is not edited here, matching #860 onward.
