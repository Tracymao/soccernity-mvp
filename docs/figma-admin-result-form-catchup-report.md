# Figma: Enter and correct a result (A28), report

states in scope 32; opened both 30; measured 0; rule only 0; not reached 0 (no screenshot 2); frames changed 31; frames drawn 12; layers archived 26

Branch `figma/admin-result-form-catchup`, pull request into `main`, not merged. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Code was not changed.

## What was and was not reached

Group 3 of A26 (Enter and correct a result) is done: 18 desktop frames and 8 narrow frames were redrawn in place to the shipped code, 12 frames were drawn for states that had no frame, and the stale "Team sheets (optional)", "Add a cleared player", "Goals named: x of y" and "Check this against the paper sheet" blocks are gone (they sit in the hidden archive layers). The three leftovers are done too (FT text at 12px, one stale dialog line, three Emergency-contact frames moved).

Not reached: nothing in the list. Not touched on purpose: `7848:180890` (Figma only, no code state) and `7897:886` (it is a Standings narrow frame, "Admin Tournaments / Standings — Group, Narrow shell"; confirmed by its text, left alone).

## Sources

- `main` at `4ffbdc4`. Dev numbers seen: Decision Log highest #925, build register highest Section 466. This pass takes **Decision Log #926 / register Section 467** (A26 took #922 / Section 463). Others may renumber.
- Dev screenshots: `docs/screens/web-states-sweep-3/` (`admin-result-*`, `admin-match-team-sheets-*`), both `-after-1280.png` and `-after-640.png`. The narrow shots are 640 wide, not 390.
- Code read: `apps/admin/src/pages/tournaments/matches/ResultForm.tsx`, `resultRules.ts`, `MatchPage.tsx`; `CompetitionFixtures.tsx` and `CompetitionManagePage.tsx` for the leftover copy; `services/api/.../tournament-match-result.ts` for the real 400 wording.

## Standing check (before and after)

| Reading | Before | After |
|---|---|---|
| Hash (page `0:1`, minus `7230:71662`, first 2027 ids, djb2-xor) | 3527024778 | 3527024778 |
| Top-level count | 4516 | 4516 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |

The count read 4519 for a short while mid-run (three clones landed at page level); they were moved into section `7843:177126` and the count went back to 4516. The hash was not read between those points, so only the start and end readings are claimed.

## Frames restyled (ids, redrawn in place; shell instance and page title kept; ids unchanged)

Desktop (18): `7845:179213` enter-empty, `7845:179306` enter-scorers, `7846:179274` enter-penalties, `7846:179425` enter-walkover, `7846:179498` error-scores-empty, `7846:179594` error-goals-home, `7846:179776` error-drawn-needs-penalties, `7846:179894` refused-conflict, `7846:180050` refused-no-access, `7846:180103` saved, `7848:179551` entered-view, `7848:179630` correct-form, `7848:179807` confirm-dialog, `7848:179895` confirmed, `7848:180274` disputed-view, `7848:180375` resolve-correct, `7848:180489` dispute-resolved, `7848:180712` reopen-dialog-confirmed.

Narrow (8): `7846:180164` enter-empty, `7846:180246` enter-scorers, `7846:180394` enter-penalties, `7846:180492` error-goals-home, `7846:180667` saved, `7848:179971` entered-view, `7848:180039` correct-form, `7848:180209` confirmed.

Renamed (stale words): `7845:179306` (drop "and check"), `7848:180274` ("Result — Disputed, view"), `7848:180375` ("Result — Disputed, correct the result").

Leftovers (3): `I7490:102336;7452:81579` ("FT" in `7490:102332`) 11 to 12px as an instance override (the main component `5819:8976` is untouched, 71 instances, still open from A27-B); `8199:3366` in `8199:3234`; `8203:3604`, `8203:3922`, `8203:4240` moved to page level beside the Emergency-contact column (absolute 134560 / 136100 / 137640, y 98290; checked, no overlap).

## Archived layers (nothing deleted)

One hidden frame `ARCHIVED A28 — result form (before)` per redrawn frame, at y + height + 400, holding the replaced content. Desktop: `8222:259538`, `8225:259774`, `8225:259910`, `8225:260033`, `8225:260163`, `8225:260336`, `8225:260473`, `8225:260726`, `8225:260856`, `8225:260980`, `8225:261093`, `8225:261226`, `8225:261339`, `8225:261589`, `8225:261703`, `8225:261841`, `8225:262085`, `8225:262197` (18). Narrow: `8228:260110`, `8228:260357`, `8228:260493`, `8228:260668`, `8228:260792`, `8228:260905`, `8228:261038`, `8228:261150` (8). Total 26.

My own scratch frame (the helper library) was deleted at the end; it held only three text layers I created in this pass.

## New frames (12, section `7843:177126`, column at x -16450 from y 37677, each follows the named Dev shot)

| Id | Name | Follows |
|---|---|---|
| `8226:259532` | Result — Saving | `admin-result-saving` |
| `8226:259931` | Result — Error, refused with the API’s words | `admin-result-refused-other` |
| `8226:260334` | Result — Error, goal minute | `admin-result-error-goal-minute` |
| `8226:260759` | Result — Error, walkover winner missing | `admin-result-error-walkover-no-winner` |
| `8226:260916` | Result — Error, penalties level | `admin-result-error-penalties-level` |
| `8226:261087` | Result — Error, penalties not a number | `admin-result-error-penalties-not-a-number` |
| `8226:261258` | Result — Error, goals above the score (away) | `admin-result-error-goals-away` |
| `8226:261485` | Result — Enter, played | `admin-result-enter-played` |
| `8226:261643` | Result — Disputed, keep decision | `admin-result-resolve-keep` |
| `8226:261792` | Result — Reopen, cancelled match (superadmin) | `admin-result-reopen-dialog-cancelled` |
| `8226:262036` | Match — Team sheets, none sent | `admin-match-team-sheets-none` |
| `8226:262179` | Match — Team sheets, one side sent | `admin-match-team-sheets-one-side` |

## Older-name pairs resolved

None found in this group: every frame in the list maps to one code state. Three frame names were refreshed (see Renamed). `admin-result-saved` and `admin-result-entered-view` look alike; they differ only by the Scorers card (the saved response carries the goals), and each has its own frame.

## Figma only (open: is this a feature?)

- `7848:180890` "reopen, later match depends": no code state. Left as it was, not archived.

## Code only (not drawn)

- `admin-result-error-no-winner-needed` and `admin-result-error-penalties-only-when-drawn` (named in the brief; no screenshot in the folder).
- Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`).
- `admin-match-scheduled-team-sheets` is covered by A26's `7880:196769`, not redrawn here.

## Copy fixes

Every string of the old design came out with the old content (it is in the archive layers): "Team sheets (optional)", "Add a cleared player", "Goals named: x of y", "Check this against the paper sheet". New text follows the code (headings "Enter the result" and "Correct the result" with "The old and the new score are both written to the action log.", the Played/Walkover control, "Scorers (optional)" rows, the hints and the refusal wording). Leftover 2: frame `8199:3234`, text `8199:3366`, old "Matches are listed from the provider. Attach 1 to 10; they lock when the competition opens." to new "The match date is the UTC date. Kickoff times below are UK time. The team box filters the matches loaded so far." (from `CompetitionFixtures.tsx`). Sibling `7564:113208` in `7564:112958` ("Competition / Admin / Manage / Draft") carries the same old line and was not in scope; it is listed here, not changed.

## Checks

- **Visible text scan** (every ancestor visible, `ARCHIVED` ignored) over the 26 redrawn frames, the 12 new frames and `7490:102332`: 0 under 12px, 0 outside the frame, 0 overlaps other than dialog-on-scrim (7848:179807, 7848:180712, 8226:261792: page text under the dialog box).
- **String check** (visible strings of 12 or more characters on the 38 frames, 74 distinct; ’ and ' normalised, numbers as wildcards, looked up in `apps/admin/src`, `services/api/src`, `packages/shared`): 52 match; 22 do not match as a whole, each with a reason:
  - Data, or templates filled with data (19): match title and names, stage and round, date and time lines, history dates, scorer lines such as "Northgate Rovers · 12'", "Wing_Back · 3", "Number_Ten · 10", "{homeName} penalties" and "{awayName} penalties", "(Consent withdrawn)" (the API's clearance label, shown by `MatchPage.tsx` after "Player withdrawn"), "Reported 14 Mar 2027, 14:20.", the dispute note, the decision lines and the box text ("Our second goal…", "The second goal…", "Decision: …", "We checked…").
  - API text from mocks (2): "This match changed since you opened it. The match was updated by someone else." and "Your role has no access to this action. Your role can’t enter results." (the code writes the first sentence itself; the second sentence is the mocked API message shown in the Dev shots).
  - Wrapped across JSX lines (1): the "Credit each goal…" hint (all three sentences match one by one).
  - Real difference: 0 on the text that the code owns.
- **Premium-rail check:** 30 desktop frames scanned; the only selected rail row with a solid navy fill is the shell's own "Nav — Tournaments" row (one per frame). The Dev rail has the same solid navy selected row (with the white bar), so it matches code; the shell is not mine to change here. No other solid navy row.
- No new hue or hex: fills, strokes and text are bound to `Soccernity Theme` variables (`brand/navy`, `brand/green`, `brand/green-tint`, `brand/off-white`, `color/background/surface`, `color/text/primary`, `color/text/secondary`, `color/text/on-navy`, `color/border/field`, `color/icon/inactive`, `semantic/alert`, `color/overlay/scrim`) and the effect style `elevation/overlay`. Red is a bar or border only, never text; error text is navy; disabled is navy on grey; uppercase labels untouched.

## Ledger

Dev shots are 1280 / 640 wide (the brief said 390; the files in the folder are `-after-640`). "Narrow" is the narrow Figma frame where one exists.

| State | Dev shots | Figma frame (desktop / narrow) | How checked | Result |
|---|---|---|---|---|
| enter-empty | 1280 / 640 | `7845:179213` / `7846:180164` | opened both | matches |
| enter-scorers | 1280 / 640 | `7845:179306` / `7846:180246` | opened both | matches |
| enter-penalties | 1280 / 640 | `7846:179274` / `7846:180394` | opened both | matches |
| enter-walkover | 1280 / 640 | `7846:179425` / none | opened both | matches |
| enter-played | 1280 / 640 | `8226:261485` / none | opened both | matches (new) |
| error-scores-empty | 1280 / 640 | `7846:179498` / none | opened both | matches |
| error-goals-home | 1280 / 640 | `7846:179594` / `7846:180492` | opened both | matches |
| error-goals-away | 1280 / 640 | `8226:261258` / none | opened both | matches (new) |
| error-goal-minute | 1280 / 640 | `8226:260334` / none | opened both | matches (new) |
| error-drawn-needs-penalties | 1280 / 640 | `7846:179776` / none | opened both | matches |
| error-penalties-level | 1280 / 640 | `8226:260916` / none | opened both | matches (new) |
| error-penalties-not-a-number | 1280 / 640 | `8226:261087` / none | opened both | matches (new) |
| error-walkover-no-winner | 1280 / 640 | `8226:260759` / none | opened both | matches (new) |
| refused-conflict | 1280 / 640 | `7846:179894` / none | opened both | matches |
| refused-no-access | 1280 / 640 | `7846:180050` / none | opened both | matches |
| refused-other | 1280 / 640 | `8226:259931` / none | opened both | differs on purpose, see below |
| saving | 1280 / 640 | `8226:259532` / none | opened both | matches (new) |
| saved | 1280 / 640 | `7846:180103` / `7846:180667` | opened both | matches |
| entered-view | 1280 / 640 | `7848:179551` / `7848:179971` | opened both | matches |
| correct-form | 1280 / 640 | `7848:179630` / `7848:180039` | opened both | matches |
| confirm-dialog | 1280 / 640 | `7848:179807` / none | opened both | matches |
| confirmed | 1280 / 640 | `7848:179895` / `7848:180209` | opened both | matches |
| disputed-view | 1280 / 640 | `7848:180274` / none | opened both | matches |
| resolve-keep | 1280 / 640 | `8226:261643` / none | opened both | matches (new) |
| resolve-correct | 1280 / 640 | `7848:180375` / none | opened both | matches |
| dispute-resolved | 1280 / 640 | `7848:180489` / none | opened both | matches |
| reopen-dialog-confirmed | 1280 / 640 | `7848:180712` / none | opened both | matches |
| reopen-dialog-cancelled | 1280 / 640 | `8226:261792` / none | opened both | matches (new); history rows below the shot not visible |
| team-sheets-none | 1280 / 640 | `8226:262036` / none | opened both | matches (new) |
| team-sheets-one-side | 1280 / 640 | `8226:262179` / none | opened both | matches (new) |
| error-no-winner-needed | no screenshot | none | no screenshot | code only, not drawn |
| error-penalties-only-when-drawn | no screenshot | none | no screenshot | code only, not drawn |

(30 rows with shots. The 640 shots of states with no narrow frame were not compared, because those states have no narrow frame in the list.)

## Not matched or not checked

- `refused-other`: the Dev shot shows the sweep harness's mock text ("A named scorer is not on this team's sheet."), which is not in the admin code or the API. The frame uses the real API 400 wording from `tournament-match-result.ts`: "More goals are named for a team than its score. Own goals count for the other team." Code wins; this is the one place the frame differs from its shot.
- Narrow frames: the narrow Top bar and Nav of the page frame were left as drawn (a "Tournaments" nav button, no "Menu" button), while the Dev 640 shot collapses the navigation behind a "Menu" button. That belongs to the shared narrow shell and was not changed here. The Who texts on the superadmin narrow frame `7848:180209` were changed to "KA / Kuponiyi Abraham / Superadmin".
- Desktop shell: the coordinator shell has no search bar, while the Dev shots (superadmin) show one and the full rail. Shell-owned, the same as in A26. Role mismatch kept on purpose: coordinator shell where the action row has no Reopen; superadmin shell where Reopen shows (`7848:179895`, `7848:180489`, `7848:180712`, `8226:261792`). On `7848:179895` and `7848:180489` the shell's "Create" button (which the Dev page does not have) is hidden.
- Cancelled-match history (reopen cancelled): only "Added" and "Published" are drawn; the rest of the history is below the fold of the Dev shot.
- Visual comparison was by eye at reduced size, side by side; spacing was matched to the shots but not measured to the pixel.
- `7897:886` Standings narrow: not touched. `7848:180890`: no code state. `[COPY PENDING LEGAL REVIEW]` tags: none in this group.
- The Decision Log table in the Build Plan (docx) is not edited; the register section is the record, as from #860 onward.
