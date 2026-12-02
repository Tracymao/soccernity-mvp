# R122a report: Figma sync, Competition (web), phase 1 of 3

Branch `figma/competition-sync`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Docs only in the repo: no code, tests or Decision Log docx changed.
Phase 2 (admin) is R122b, phase 3 (verification of the existing Leaderboard and Results frames) is R122c, each its own branch and PR.

## 1. Baseline (page 0:1)

| Check | Before | After |
|---|---|---|
| Top-level nodes | 2,345 | 2,346 (the one new section `Competition (web)`, `7550:108053`) |
| djb2-xor, first 2,027 ids excluding `7230:71662` | 1857274486 | 1857274486 (unchanged) |

No frame outside the new section was moved, edited, archived or deleted. The "about 2,050" in the brief was out of date.

## 2. What was drawn: section `Competition (web)` (`7550:108053`, 2030 x 29923, at x -45310, y 493900)

58 frames plus one components frame. Desktop 1440 wide at x 0, mobile 390 wide at x 1540, one pair per row. Checked in the file: no overlaps, every frame 1440 or 390 wide, the components frame ends at y 420 and the first row starts at y 440, no hidden layers, no generic layer names (`Frame 12`, `Rectangle 3`) in my own layers.

**Components** (`7550:108082`, frame): `Competition / Button` `7550:108083` (Default/Primary x Default/Disabled x Regular, Default Small), `Competition / Chip` `7550:108084` (Prediction, Neutral, Entered, Active, Results, Closed), `Competition / Medal` `7550:108085` (rank 1 to 3), `Competition / Score stepper` `7556:109832` (Minus=On/Off), `Competition / Lock icon` `7556:109833`.

| Screen / state | Desktop | Mobile |
|---|---|---|
| Competitions list / Populated (all four sections) | 7551:108053 | 7551:108244 |
| Competitions list / Loading | 7552:108208 | 7552:108339 |
| Competitions list / Empty | 7552:108381 | 7552:108498 |
| Competitions list / Error | 7552:108526 | 7552:108645 |
| Detail / Prediction Open, not entered | 7553:108597 | 7553:108745 |
| Detail / Prediction Open, entered | 7553:108804 | 7553:108958 |
| Detail / Commentary Open | 7553:109023 | 7553:109156 |
| Detail / Voting | 7553:109200 | 7553:109333 |
| Detail / Waiting for results (also the "closed" reason) | 7554:109137 | 7554:109298 |
| Detail / Disabled, not eligible | 7554:109370 | 7554:109516 |
| Detail / Disabled, limit reached | 7554:109573 | 7554:109711 |
| Detail / Disabled, not open yet | 7554:109760 | 7554:109894 |
| Rules modal | 7555:109683 | 7555:109774 |
| Predict / Rows, all states (Saved, Saving, Failed + Retry, Locked, Void; entry switcher) | 7557:109818 | 7557:110054 |
| Predict / Start, no entry yet | 7557:110201 | 7557:110322 |
| Predict / Loading | 7557:110354 | 7557:110481 |
| Predict / Error | 7557:110519 | 7557:110637 |
| Predict / Not eligible | 7557:110666 | 7557:110785 |
| Enter / Picker (ready, selected, Checking, already in a competition) | 7558:110551 | 7558:110699 |
| Enter / Confirm | 7558:110758 | 7558:110887 |
| Enter / You're in | 7558:110927 | 7558:111056 |
| Enter / Empty, no posts | 7558:111096 | 7558:111221 |
| Vote / Tiles with VideoPlayer and Your vote | 7560:111089 | 7560:111245 |
| Vote / Sensitive media, blurred | 7560:111312 | 7560:111446 |
| Vote / Still being checked | 7560:111491 | 7560:111620 |
| Vote / Move vote offer | 7560:111660 | 7560:111820 |
| Vote / Empty | 7560:111891 | 7560:112009 |
| Vote / Error | 7560:112038 | 7560:112156 |
| Notification centre / three competition rows | 7560:112185 | 7560:112494 |

## 3. Checked before drawing (nothing duplicated)

Searched the page by name for competition, predict, commentary, contest, vote and notification frames. Not drawn here because they already exist, and left for phase 3 to verify: the 15 + 15 "Leaderboard — Competition (real data)" frames (`7542:105614` to `7543:109510`), the 14 "Competition detail — Results" frames (`7544:107082` to `7544:109104`), the Overall and Contest tab frames. The brief's `5564:7561` and `5565:7623` were already archived and hidden. No frame existed for the list, the non-Results detail states, Predict, Enter, Vote, the rules modal or the competition notification rows.

## 4. Where the code and the brief or the library disagreed (the code won)

1. **Buttons, pills and medals.** The library `Button` (37 to 40 px high, radius 6), `Pill` (padding 10/3) and `Leaderboard Rank Medal` (30 px) do not match the shipped competition CSS (button 44 px, radius 8, padding 8/24; chip padding 4/12 with a 1 px border; medal 24 px). Drew local components that follow the CSS and instanced those. The library components were not changed.
2. **No footer.** The router says the competition pages have no site footer, so no Footer instance is used.
3. **"Waiting for results" and the "closed" disabled reason** are the same screen in code (closed status gives a disabled Enter with "Entries are closed."), so one frame covers both.
4. **Notification subtitle.** Drawn as the code has it ("... Contest wins and competitions.", DRAFT COPY from R121), not as the older existing frames have it.
5. **Notification rows** are clones of the existing Contest rows (trophy avatar, the file's real row pattern) with the three competition strings. There is no notification row component in the file.

## 5. Differences I could not reconcile, and simplifications

- **Committed screenshot vs drawing, detail Prediction Open.** `docs/r119a-screens/detail-prediction-open-desktop.png` shows the Enter button grey. The code renders a green primary link when `canEnter` is true and gives a disabled button only with a reason line, so I drew green. Not run in a browser to confirm.
- **Navbar.** Used the existing `header 4` instance (avatar) like the other frames; the code screenshots show the "?" initials variant. A variant swap is one click if wanted.
- **Spacing variables.** The file has `space/*` up to 28. Values 32, 44 and 48 (page gap, button height, status padding) are literal numbers; everything with a variable is bound. Radii, fills and strokes are all variable-bound (0 unbound in my layers).
- **Text styles.** Web/* styles exist only at regular and display weights. Where the CSS is semibold or bold (nearly all labels, titles) I applied the Web style and then the weight, which detaches the style: 276 text layers are unlinked, all exactly on the type scale (none off scale), 290 are linked. A follow-up could add strong-weight Web styles; I did not add styles without a decision.
- **Icons simplified:** lock (outline, as the SVG), mute speaker, sensitive-media eye. The VideoPlayer's bottom 24 px control strip and the video length chip on the blurred cover are not drawn. The cover hint is 11 px in the CSS; drawn at 12 (Web/Caption) to stay on the scale.
- **Rows without a pick** in the detail fixtures carry the 4 px extra bottom space the code's empty span adds (as padding).
- Competition `.competition-chip--entered` has no CSS I read; drawn as the green tint chip used for "✓ 1 of 3 entries".

## 6. Compared against committed screenshots

Side by side, looked at: list populated desktop (`r119a-screens/list-desktop.png`), detail Prediction Open desktop, notifications desktop. Looked at only in Figma and checked against the CSS and JSX, not against a screenshot: every other frame, including all Predict, Enter, Vote and rules-modal frames (the screenshots are in `r119b-screens`; I did not open them). Treat those as built from code, not screenshot-verified.

## 7. States not drawn

Detail loading, error and not-found; Enter loading, error, refused, closed, limit-reached, not-eligible; the compose banner (a Community page); Vote loading skeleton. The brief did not list them. All have committed screenshots if wanted.

## 8. For the project doc

Section `Competition (web)` = `7550:108053`. Components frame `7550:108082`.
