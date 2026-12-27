# A29-B report: the Reopen frames follow the shipped dialog, the old Draft hint line, the FT label at 12px

Branch `figma/admin-reopen-and-leftovers-2`, Decision Log #930, register Section 471. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One pull request into `main`, not merged.

**Counts:** states in scope 2; opened both 2; measured 0; rule only 0; not reached 0; frames changed 2 (`7848:180890`, and `7564:112958` for one text) plus 1 main component (`5819:8976`, 71 instances); frames drawn 1 (`8235:260358`, plus its label `8235:260649`); layers archived 1 (a hidden `ARCHIVED A29 — reopen dependent (before)` layer holding the 3 old nodes).

Rows 3 and 4 below are a copy fix and a component change, not states; they are not counted in "states in scope".

## 1. The ledger

| # | State / item | Code shot or source | Word | Figma node |
|---|---|---|---|---|
| 1 | Reopen dialog, a later match holds the winner and has no result | `admin-result-reopen-dialog-dependent-set-after-1280.png` | opened both | `7848:180890` (redrawn) |
| 2 | Reopen dialog, a later match already has a result (Reopen disabled) | `admin-result-reopen-dialog-dependent-has-result-after-1280.png` | opened both | `8235:260358` (new) |
| 3 | Draft hint line | `apps/admin/src/pages/competitions/CompetitionFixtures.tsx:118` | copy fix, checked in the frame | `7564:113208` in `7564:112958` |
| 4 | FT label, 71 instances | main component `5819:8976` | component change, checked in 71 frames | `7452:81579` |

"Opened both" for rows 1 and 2: the Dev PNG was opened full size, then the Figma dialog nodes (`8235:260052`, `8235:260510`) and the full frames (`7848:180890`, `8235:260358`) were screenshotted and compared. Header, note, callout, bar, wording, button fills and text all agree. Not a pixel diff.

## 2. Frames restyled, archived, drawn

**`7848:180890`** "Admin Tournaments / Result — Reopen, later match depends (superadmin)" (section `7843:177126`, 1440 x 1184, size kept).
- Old `Content` `7848:181015`, `Scrim` `7848:181070` and `Dialog` `7848:181058` moved into hidden layer `ARCHIVED A29 — reopen dependent (before)` (`8235:259954`) at y + height + 400. Nothing deleted.
- New content cloned from the neighbour's visible page and edited to the shot: Stage "Knockout", Round "Quarter-final". Dialog `8235:260052` at x 440, y 320, 560 x 289, radius 16 (from the shot): header 68 plus 1px divider, note 12/16 (two lines), callout 504 x 64 (padding 12/14, navy bar 3 wide on `brand/navy`, `radius/2`, green tint fill, text 13/20 navy `color/text/primary`), buttons 40 high ("Keep as it is" outline, "Reopen" navy), bottom padding 24.
- Callout text: "Match 36, Semi-final already has Northgate Rovers in it. Reopening takes them out of that match until this result is confirmed again."

**`8235:260358`** (new) "Admin Tournaments / Result — Reopen, later match has a result (superadmin)", at x −13250, y 63399, beside the first (neighbour `7848:180712` stays between the older frames, untouched). Same page and dialog; callout "Match 36, Semi-final already has a result of its own. Reopen that match first."; dialog Reopen button named "Button — Reopen (disabled)": fill `color/icon/inactive` (navy 15%, the grey), no stroke, text `color/text/primary` (navy). Label `8235:260649` "8h · Reopen: a later match already has a result, Reopen is disabled", cloned from the neighbour's label.

A mistake caught and fixed during the work: my first pass greyed the page's own "Reopen" action button (a name match inside Content) instead of the dialog's. Found on the screenshot; the page button was restored to its original variable bindings (fill `color/background/surface`, stroke `color/border/field`, text `color/text/primary`, identical to `7848:180890`'s visible content) and the dialog's button greyed instead.

**`7848:180712`** untouched (see section 7 for the difference it still has).

## 3. Copy fix

Text `7564:113208` in `7564:112958` (Inter Regular 12, `color/text/secondary`):
- Old: "Matches are listed from the provider. Attach 1 to 10; they lock when the competition opens."
- New: "The match date is the UTC date. Kickoff times below are UK time. The team box filters the matches loaded so far."

This matches the code line and the A28 frame `8199:3366`. A page-wide query by layer name and by text found no other copy of the old line. Draft card `7564:113151` screenshotted after the change: the line fits and does not collide.

## 4. The FT label

Main component `5819:8976`, text `7452:81579` (in pill `7452:81578` "Phase pill · FT"; the pill hugs its text, padding 8, fixed height 22): 11px to 12px (Inter Bold).
- 71 instances: all 12px (39 inherited, 32 already carried a 12px override, 0 carry an 11px override). Pill 32 x 22 in every instance; label 16 x 15.
- Scan of the 71 frames that contain an instance (31 are `ARCHIVED —` frames, 40 live), visible text only: overlapping text 0; inside every header instance 426 texts, 0 under 12px, 0 outside the frame; the pill sits inside its card in all 71.
- Before and after screenshots of three instance frames (`7451:94128`, `7451:93773`, `7451:93209`): both opened; the pill grows by about 1px each way and stays inside its card. Three full screens (`5820:8976`, `5821:9009`, `5821:9068`) were opened before the change only: too small to judge a 1px change, so the instance-level scan is the evidence there.

## 5. Other frames I scanned

| Frame | Texts | under 12px | outside frame | overlaps |
|---|---|---|---|---|
| `7848:180890` | 73 | 0 | 0 | 6 |
| `8235:260358` | 73 | 0 | 0 | 6 |
| `7564:112958` | 104 | 0 | 0 | 1 |

The 6 overlaps in each Reopen frame are dialog text over the dimmed page text behind the scrim (checked: 6 dialog-over-page, 0 other). The 1 in `7564:112958` is "Email lookups need the full address…" over "← Competitions" in the Admin Shell; it was there before and is not touched.

## 6. Standing checks

| | Before | After |
|---|---|---|
| Top-level node count (minus `7230:71662`) | 4516 | 4516 |
| djb2-xor hash of the first 2027 ids | 3527024778 | 3527024778 |
| Queue frame `5794:8710` | 1100 x 620 | 1100 x 620 |

Identical, as expected: the new frame and label are inside the section. Figma versions saved after each group: `2432967263747334926` (Reopen frames), `2432969519679438572` (Draft line), `2432969536358597327` (FT label).

String check: visible strings of 12 or more characters in the two Reopen frames (30) and the Draft frame (38), against `apps/admin/src` (’ and ' normalised, templates as wildcards). Unmatched strings were all data or templates (team and player names, dates, `Created: {date}`, `Fixtures ({n})`, `{home} v {away}`, the clearance label template, the shirt number template, the API round label "Quarter-final", the callout template in `impactText` in `MatchPage.tsx`). Real differences: 0.

Colour rules: no new hue or hex; every fill and text bound to `Soccernity Theme` or `Soccernity Spacing & Radius`. Green and red are not used as text; the callout text is navy; the disabled button is navy on grey; no text under 12px in the frames I drew. Contrast measured on the Dev shot: disabled Reopen 9.57:1, callout text 11.37:1, enabled Reopen 12.58:1. Uppercase labels kept as they were. No `[COPY PENDING LEGAL REVIEW]` tag added or changed.

## 7. Not matched or not checked

- **Neighbour `7848:180712`** (left untouched on purpose) has a dialog header of 76 and note text 13/20, where the shipped shot has header 68 and note 12/16. It is the A28 "dependent, confirmed" frame; a later pass should decide whether to restyle it too.
- **No 640 frames.** The Dev shots exist at 640 (opened in A29-A); the Figma file has only 1440 frames for these states, and none was drawn.
- **Interaction shots** (`focus-`, `hover-`, `forced-`, `progress-`) are code only; not drawn.
- **FT label, other Match Centre content.** Older text under 12px (Video, Standing, Match Statistics, H2H, Lineups, Live Commentary: `5821:9009`, `5821:9068`, `5822:9075`, `5824:9174`, `5825:9207`, `6514:21296`, and many archived frames) and a few text boxes past a frame edge (about 2 per Sports Hub frame, 58 in the large Statistics frames) exist. They are not the FT label and Sports Hub / Match Centre frames were out of scope, so they are not changed. They need their own pass.
- **A27 frame list** was not in this brief, so the split "about 40 outside A27" was not made; all 71 instances were covered through the main component.
- **"Figma only" list:** none from this scope. `7848:180890` is no longer Figma only (the feature shipped in A29-A). No older-name pairs resolved.
- **Premium rail check:** not applicable, no selected rail rows in these frames.
- **Not checked:** Safari and real phones (Figma work only); the legacy banner group `7880:201030`, page footers and Grassroots/Tournament frames outside the list were not touched.
- Whole-page text scans time out on this 139,000-node page, so the checks above were done with `page.query` selectors and per-frame scans, not one page-wide scan.
