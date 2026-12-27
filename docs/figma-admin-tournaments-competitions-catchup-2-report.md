# A26-A: Figma Admin Tournaments and Competitions catch-up 2, report (PARTIAL)

Counts: states in scope 78; opened both 17; measured 30; rule only 0; not reached 28; no screenshot 3; frames changed 29; frames drawn 18; layers archived 29.

**This pass stopped at a group boundary. Group 3 (Enter and correct a result: 19 desktop and 9 narrow frames) was NOT reached.** Nothing in it was touched. Groups 1 (Stage settings), 4 (Matches list), 5 (Emergency contact) and 7 (Competition manage new states) are finished, apart from the items under "Not matched or not checked". The PR is therefore not a full close of A26-A. Group 3 needs its own pass.

Code wins. No code was changed. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Continues A24-A (`docs/figma-admin-tournaments-competitions-catchup-report.md`); Tournament settings, Create, Schedule and Clubs were not redone.

## Sources
- `main` at `ce2fe0a` (Decision Log highest seen #921, register highest Section 462). This entry is Decision Log #922, register Section 463.
- Dev screenshots: `docs/screens/web-states-sweep-3/` (`INDEX.md`, `<state>-after-1280.png` and `-after-640.png`). INDEX has no Figma frame ids for these states, so the frame-to-shot pairing below was made by state name.
- Code: `apps/admin/src/pages/tournaments/matches/` (`StageSettingsPanel.tsx`, `MatchesPage.tsx`, `MatchPage.tsx`, `EmergencyContactReveal.tsx`, `matchShared.tsx`) and `apps/admin/src/pages/competitions/` (`CompetitionManagePage.tsx`, `ExtendDatesCard.tsx`).

## Standing check
- Hash (first 2027 ids, `7230:71662` excluded): 3527024778 before and after.
- Queue `5794:8710`: 1100 x 620 before and after.
- Top-level count on page `0:1`: 4505 before, 4516 after (+11 = 8 Stage settings frames and 3 Emergency contact frames; the 7 Competition frames sit inside section `7562:112042`, so they do not change the count).
- **Mistake found and fixed during the pass:** the 11 new top-level frames were first created on the Cover page (`1860:2500`). They were moved to page `0:1` (version "A26 fix"). The three Emergency contact code-only frames were first on top of other frames and now sit on free canvas at y 781600 (far below the content, because the page's lowest node is at y 781114). The Cover page now holds 19 children (it held 30 with the stray frames).
- Text scan on every touched, visible frame (hidden and `ARCHIVED` layers ignored): 0 text under 12px, 0 text outside its frame. Overlaps: 0 in groups 4 and 5; group 1 has one (the Seeding popover over the hint text in `8196:4479`, which is how a popover sits); group 7 has the dialog-on-dimmed-page overlaps and nothing else. A pre-existing overlap of the shell hint "Email lookups need…" and the "← Competitions" back link in the sibling Competition frames was cleared in the seven new frames by moving content down 24px; the older Competition frames still have it (shell-owned, not touched).
- Premium rail check: no new colour, no new hue. Fills, strokes and text are bound to `Soccernity Theme` variables (`brand/green`, `brand/navy`, `brand/green-tint`, `color/background/surface`, `color/text/primary`, `color/text/secondary`, `color/text/on-navy`, `color/icon/inactive`, `color/border/field`, `semantic/alert`, `color/overlay/scrim`) and the effect styles `elevation/menu`, `elevation/overlay`. Fixes needed: 0. Red is a bar or border only, never text; error text is navy; disabled is navy on grey; uppercase labels left as they were.

## Ledger
Words: `opened both` (the Figma frame and the Dev screenshot were both opened and looked at), `measured` (code read, frame read by script, and dimensions or colours measured; the Dev shot not opened at full size), `no screenshot`, `not reached`. `rule only` count: 0.

### Group 1, Stage settings
| Frame | State | Result | Ledger |
|---|---|---|---|
| 7853:180293 | Group stage and Knockout cards, values set | redrawn to the Details-tab layout | opened both |
| 7853:180577 | Area knockout | redrawn | opened both |
| 7853:180804 | Locked | redrawn (note and callout) | opened both |
| 7899:191252 | Narrow, two columns | redrawn | opened both |
| 8196:1694 | Editable | drawn | measured |
| 8196:2249 | Field error | drawn | opened both |
| 8196:2810 | Saving | drawn | measured |
| 8196:3365 | Saved | drawn | measured |
| 8196:3921 | Refused by the API | drawn | measured |
| 8196:4479 | Seeding options open | drawn | opened both |
| 8196:5043 | Tie-break, all six options | drawn | measured |
| 8196:5645 | Tie-break, default off | drawn | measured |

### Group 3, Enter and correct a result: not reached
`7845:179213`, `7845:179306`, `7846:179274`, `7846:179425`, `7846:179498`, `7846:179594`, `7846:179776`, `7846:179894`, `7846:180050`, `7846:180103`, `7848:179551`, `7848:179630`, `7848:179807`, `7848:179895`, `7848:180274`, `7848:180375`, `7848:180489`, `7848:180712`, `7848:180890`; narrow `7846:180164`, `7846:180246`, `7846:180394`, `7846:180492`, `7846:180667`, `7848:179971`, `7848:180039`, `7848:180209`, `7897:886`. 28 frames, all `not reached`.

What is already known for the next pass (from the code, not applied to Figma): the code form (`ResultForm.tsx`) has no "Team sheets (optional)" block, no "Goals named: x of y" counter and no "Check this against the paper sheet" line, so those must go; the scorers hint, the refusal prefixes and the validation messages are in `resultRules.ts`; `7848:180890` (reopen, a later match depends on it) has no separate code state, so it is Figma only; `7897:886` is a Standings narrow frame and may belong to another group.

### Group 4, Matches list
| Frame | State | Result | Ledger |
|---|---|---|---|
| 7843:181083 | Populated, 8 rows, Load more | rebuilt | opened both |
| 7843:181382 | Disputed filter | rebuilt | opened both |
| 7843:181510 | Empty "No matches yet" | rebuilt | opened both |
| 7843:181574 | Loading | rebuilt | opened both |
| 7843:181723 | Error | rebuilt | opened both |
| 7843:181784 | Narrow populated (cards) | rebuilt | opened both |
| 7843:181901 | Narrow disputed | rebuilt | measured |
| 7897:512 | Narrow empty | rebuilt | measured |
| 7897:645 | Narrow loading or error | rebuilt | measured |
| 7896:433 | Squeezed-rail diagram | left; no 640 shot shows it | no screenshot |
| 8016:241831 | Left untouched (not a state the code draws) | left | no screenshot |

### Group 5, Emergency contact (inline form, no scrim, no dialog)
| Frame | State | Ledger |
|---|---|---|
| 7880:196769 | Link only | measured |
| 7880:197981 | Empty form | measured |
| 7880:198102 | Reason too short, button disabled | measured |
| 7880:198225 | Valid reason | measured |
| 7880:198345 | Asking | measured |
| 7880:198466 | Shown (name, relationship, phone) | measured |
| 7880:198578 | All "Not recorded" | measured |
| 7880:198680 | Refused, super admin only | opened both |
| 7880:198782 | Not found | measured |
| 7880:198986 | Server error "Request failed (500)" | measured |
| 7880:199088 | Hidden again (drawn as the link state) | measured |
| 7880:200435, 7880:200541, 7880:200673, 7880:200798, 7880:200911 | Narrow: link, valid reason, shown, no contact held, refused | measured (5 rows) |
| 8203:3604, 8203:3922, 8203:4240 | New, code only: refused with the API message, network error, phone not recorded | measured (3 rows) |
| 7880:198884 | Tournament closed | left untouched; no shot in INDEX; no screenshot |

### Group 7, Competition manage
| Frame | State | Ledger |
|---|---|---|
| 8199:2127 | Loading | measured |
| 8199:2365 | Load error | opened both |
| 8199:2603 | Not found | opened both |
| 8199:2840 | Closed, community vote, voting open (extra "Voting closes" row, Extend dates card) | opened both |
| 8199:3234 | Dialog: Open this competition | opened both |
| 8199:3542 | Dialog: Close entries | measured |
| 8199:3803 | Dialog: Mark results ready | measured |

## Frames restyled
`7853:180293`, `7853:180577`, `7853:180804`, `7899:191252` (group 1); `7843:181083`, `7843:181382`, `7843:181510`, `7843:181574`, `7843:181723`, `7843:181784`, `7843:181901`, `7897:512`, `7897:645` (group 4); the eleven desktop and five narrow Emergency frames listed above (group 5). 29 frames. Shell parts (Admin Shell, narrow header, nav) were kept.

## Frames drawn (18)
- Stage settings: `8196:1694`, `8196:2249`, `8196:2810`, `8196:3365`, `8196:3921`, `8196:4479`, `8196:5043`, `8196:5645`, at x -13170 to -8250, y 76131 and 78131 on page `0:1`.
- Emergency contact: `8203:3604`, `8203:3922`, `8203:4240`.
- Competition manage: `8199:2127`, `8199:2365`, `8199:2603`, `8199:2840`, `8199:3234`, `8199:3542`, `8199:3803`, in section `7562:112042` (section height now 46366). The three dialogs were cloned from the Publish dialog's scrim and "Confirm dialog" instance, with the copy from `CompetitionManagePage.tsx`.

## Layers archived (29)
One hidden layer per rebuilt frame, named `ARCHIVED A26 — <what it held>`, inside the same top frame at y = height + 400, `visible=false`, holding the old Content (and, in the Emergency frames, the old Scrim and Dialog). Old Content ids for group 1: `7853:180418`, `7853:180702`, `7853:180929`, `7899:191352`. Nothing was deleted. The old frame ids are unchanged.

## Older-name pairs resolved
- Old "Stages" tab layout (Qualifiers per group, Save changes, Unsaved changes, three tie-breaks) -> the Details-tab cards the code renders ("{stage name}: match settings", "Save stage settings", six tie-breaks).
- Old Emergency contact dialog frames (scrim plus dialog) -> inline form states.
- Old Matches list table frames -> table with the columns No., Home, Away, When, Status and "Open ›"; narrow frames -> match cards.

## Figma only (open: is this a feature?)
- `7896:433` Matches list squeezed-rail diagram: no 640 or 1280 shot shows it.
- `7880:198884` Emergency contact, tournament closed: the code omits the control for a finished tournament, so the state exists, but INDEX lists no shot. Kept as it was.
- `8016:241831`: left as it was.
- Group 3 items not reached: see above (`7848:180890` is the one known to have no code state).

## Code only, not drawn
Competition dialog `-busy` and `-error` variants (the shots exist, "Working…" and the error line); the `focus-`, `hover-`, `forced-` and `progress-` shots; the `admin-result-error-*` states that have no shot (group 3).

## Copy fixes
- Stage settings: card titles "{stage name}: match settings"; labels "Number of groups", "Teams per group", "Go through from each group", "Best runners-up who also go through", "Go through from each area", "Legs per tie", "Points for a win / draw / loss", "Walkover counts as (goals to none)", "Match length (minutes)", "Seeding" with "Default (…)", "Random draw", "Order of entry", "Set by hand"; tie-break legend "When teams are level on points", checkbox "Use the default order", six options, hint "Points always come first. If teams are still level, staff set the order by hand."; locked note; button "Save stage settings" / "Saving…"; "Saved."; field error "Enter a whole number from {min} to {max}, or leave it empty for the default."
- Matches list: three selects (Stage, area word, Status with "All statuses" and "Disputed (n)"), "Loading matches…", "Try again", "No matches yet" / "No matches match", empty notes, "Times are in the tournament’s time zone ({tz})."
- Emergency contact: form note, "5 to 300 characters.", Cancel / "Show contact" / "Asking…", "Not recorded", "This is hidden again in 60 seconds. Your reason was recorded in the action log.", "Hide".
- Competition manage dialogs: "Open this competition?", "Close entries?", "Mark results ready?" with the bodies and buttons "Go back" / confirm label.

## Where the prompt and the code differ (code wins)
- The shots' refusal and error texts ("Qualifiers can’t be more than the teams in a group.", "Your role can’t view emergency contacts.", "This player has no emergency contact on file.", "Couldn’t load the matches.", "Couldn’t load the competition.", "Matches already exist for this stage, so the number of groups can’t change.") are the mocked API messages from the shots. The code gives no fixed text for them; it shows what the API sends. The only code-owned texts are `SUPERADMIN_ONLY_MESSAGE` and the fallback "Something went wrong. Please try again.".
- Group 1 draws the stage form cards only. The Start date, Stages list and tournament Match settings parts of the Details page are not redrawn in these frames.
- The coordinator shell in the desktop Emergency frames differs from the super admin shell in the shots. Shell-owned, not changed.

## String check against `apps/admin/src`
Method: visible text of the 47 frames drawn or restyled (hidden and `ARCHIVED` layers ignored); about 190 distinct strings of 12 or more characters; team names, dates, times and fixture data set aside (94 were copy); each looked up in `apps/admin/src` with ’ and ' normalised and numbers treated as wildcards. **17 of the 94 do not match literally**, with reasons:
- Template parts, matched by reading the code (7): "(Consent withdrawn)" (`({CLEARANCE_LABELS[...]})`), "Group stage / Knockout / Area knockout: match settings" (`{stage.name}: match settings`, three strings), "Default (Random draw)" (`Default{ (…)}`), "Times are in the tournament’s time zone (Europe/London)." (`({t.timezone})`), "Not scheduled · Riverside Park" (`formatWhen` returns "Not scheduled").
- Mocked API text from the shots (6): the six messages named in "Where the prompt and the code differ".
- Competition data, not UI copy (3): "Call the final score of the cup final. The closest call takes the top place.", "Judges score each entry out of 100 for skill and style. The highest score wins.", and the "Created: …" line (template `Created: {date}`).
- Not explained (1): "Matches are listed from the provider. Attach 1 to 10; they lock when the competition opens." came with the cloned sibling Competition frame and is not in `apps/admin/src`. It was not changed here. Open.

## Not matched or not checked
1. **Group 3 not reached** (28 frames).
2. Only 17 of the 78 states were opened against their Dev screenshot; 30 were measured only. No pixel diff was run beyond one field-fill colour check. The narrow Emergency frames and the three new Emergency frames were not compared with a 640 shot.
3. The ledger's frame-to-shot pairing is by state name, because INDEX has no ids for these states.
4. The "Saved." state of Stage settings may vanish when the server's read-back differs from what was sent (A25-A open item, not tested). The Saved frame shows the happy path.
5. Dialog `-busy` and `-error` variants are not drawn.
6. The Emergency frames' desktop shell and the old pre-existing overlap in the sibling Competition frames are shell-owned.
7. The three Emergency code-only frames sit far from the others (y 781600) because page `0:1` has an outlier node at y 781114; move them next to `7880:*` when someone tidies the canvas.
8. Figma versions saved: groups 1, 7, 4, 5 and the page-move fix.
