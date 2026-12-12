# Figma: Competition finish (A20-D)

Branch `figma/competition-finish`. Decision Log #908, register Section 449 (`main` held #907 / 448 from A20-C; other open branches may renumber). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-11. Figma and docs only.

**Target met in the sense asked: `rule only 0`, `not reached 0`.** 29 of 31 states are `opened both`; 2 are `no screenshot` (Carousel hover, Carousel single page): the code has them but `docs/screens/web-states-sweep-3/INDEX.md` has no row for either. That is an INDEX omission and I say so (the brief calls a code state the INDEX does not show a failure of the task; it is A20-A's gap, not something I can close in Figma). Forfeit pop-up, Carousel hollow dots and Predict Rows were opened against the one shot the INDEX has (see Not matched).

Counts: `states in scope 31; opened both 29; measured 0; rule only 0; no screenshot 2; not reached 0; frames changed 14; frames drawn 0; layers archived 2`.

**Which Dev numbers I saw.** `main` at `1af430c` (A20-A merged: Decision Log #903, register 444; `docs/screens/web-states-sweep-3/` with 407 files). Dev screenshots were on `main` at the start, so all comparisons are against them.

**How.** One script read the frame ids and sizes; each state was then opened as a montage (Dev 1280 | Figma desktop | Dev 390 | Figma mobile, via the Figma screenshot URL fetched with curl and PIL), so every `opened both` below was looked at, desktop and mobile. Montages are downscaled (desktop 420 px wide, mobile 230 px), so they show layout, copy and structure well and fine type detail poorly.

## Standing check

| | before | after |
|---|---|---|
| hash (7230:71662 filtered, first 2027 ids, djb2-xor) | 3527024778 | 3527024778 |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 4453 | 4453 |

No frame was drawn, so the count did not move. Moved frames are nested in the `Competition (web)` section, not top-level. The archived-on-purpose frames `6697:26234`, `6697:27448`, `2130:3389` are hidden and present (named `ARCHIVED — not built yet`); I left them. (The brief calls `6697:26234` / `6697:27448` the live carousel; A19-C had already archived them as older drawings. The live carousel states `6836:*` / `6838:*` / `7750:*` are not archived.)

## Ledger (state | Dev shots 1280 / 390 | Figma id desktop / mobile | how checked | result)

| state | Dev shots | Figma D / M | how checked | result |
|---|---|---|---|---|
| Results: Placed (own-result panel) | competition-results-placed | `7544:107082` / `7544:107293` | opened both | matches (rank 4 plain numeral vs medal for top 3 follows the same Medal rule); Figma sample is a Prediction competition, Dev's is Commentary |
| Results: Did not place | -did-not-place | `7544:107423` / `7544:107623` | opened both | matches, copy "You entered but didn’t place." |
| Results: Not entered | -not-entered | `7544:107742` / `7544:107941` | opened both | matches |
| Results: Show more | -show-more | `7544:108400` / `7544:108643` | opened both | matches |
| Results: No placings | -no-placings | `7544:108811` / `7544:108935` | opened both | matches |
| Results: Private leaderboard | -private-leaderboard | `7544:108970` / `7544:109104` | opened both | matches; the Figma frame also draws the own-result panel (code shows it when the caller entered; the Dev shot has no entry). Kept |
| Results: Commentary | competition-detail-published-results | `7544:108059` / `7544:108270` | opened both | matches |
| Notification rows (competition) | notifications-competition-rows | `7560:112185` / `7560:112494` | opened both | matches; frames moved down (see layout) |
| Detail: Prediction not entered | competition-detail-prediction-not-entered | `7553:108597` / `7553:108745` | opened both | matches |
| Predict: Rows | competition-predict-rows | `7557:109818` / `7557:110054` | opened both | matches (Saved, Saving, Failed, Locked, Void rows all present) |
| Predict: Loading | -predict-loading | `7557:110354` / `7557:110481` | opened both | matches |
| Predict: Error | -predict-error | `7557:110519` / `7557:110637` | opened both | matches |
| Predict: Not eligible | -predict-not-eligible | `7557:110666` / `7557:110785` | opened both | copy fixed (below) |
| Enter: Confirm | competition-enter-confirm | `7558:110758` / `7558:110887` | opened both | matches |
| Enter: You’re in | -youre-in | `7558:110927` / `7558:111056` | opened both | matches |
| Enter: Empty | -enter-empty | `7558:111096` / `7558:111221` | opened both | matches |
| Enter: Refused | -enter-refused | `7574:114950` / `7574:115830` | opened both | matches |
| Enter: Loading | -enter-loading | `7574:114780` / `7574:115749` | opened both | fixed: eyebrow, title and lead added above the skeletons |
| Enter: Error | -enter-error | `7574:114942` / `7574:115822` | opened both | fixed: header added, copy changed |
| Enter: Closed | -enter-closed | `7574:115079` / `7574:115870` | opened both | matches |
| Enter: Limit reached | -enter-limit | `7574:115210` / `7574:115912` | opened both | matches |
| Enter: Not eligible | -enter-not-eligible | `7574:115341` / `7574:115954` | opened both | copy fixed |
| Vote: Sensitive media | -vote-sensitive | `7560:111312` / `7560:111446` | opened both | matches (blur is approximated by the cover on a tint) |
| Vote: Still being checked | -vote-still-checked | `7560:111491` / `7560:111620` | opened both | fixed: the owner’s media block added above the note |
| Vote: Move vote offer | -vote-move-offer | `7560:111660` / `7560:111820` | opened both | matches; frames moved down |
| Vote: Error | -vote-error | `7560:112038` / `7560:112156` | opened both | rebuilt to the Dev state (see below) |
| Vote: Loading | -vote-loading | `7574:115472` / `7574:115996` | opened both | fixed: header added |
| Forfeit pop-up | contest-forfeit-popup | `6671:28756` / `6671:28764` | opened both | dialog size, bar, OK button match; page behind the scrim not drawn (Not matched) |
| Carousel: hollow dots | final-week-carousel | `7750:147975` (desktop) | opened both (desktop, against the carousel shot) | matches |
| Carousel: tile hover | none | `6836:29561` | no screenshot | INDEX has no hover shot (interaction, "code only"); frame looked at beside the carousel shot, styling matches; untouched |
| Carousel: single page (mobile) | none | `6838:29502` | no screenshot | INDEX has no single-page shot; same |

## Frames restyled / changed (14)

`7574:114780`, `7574:115749` (Enter Loading: header added), `7574:114942`, `7574:115822` (Enter Error: header, copy), `7574:115341`, `7574:115954` (Enter Not eligible: copy), `7557:110666`, `7557:110785` (Predict Not eligible: copy), `7574:115472`, `7574:115996` (Vote Loading: header), `7560:111491`, `7560:111620` (Vote Still checked: media block), `7560:112038`, `7560:112156` (Vote Error rebuilt from the Vote tiles body: header, one tile, "Couldn’t update your vote. Please try again." line cloned from the Enter Refused error line). Header clones come from the matching Closed / Vote tiles frames, with bottom padding set so the gap matches.

## Archived (2 layers, none deleted)

The old page-load error bodies inside `7560:112038` and `7560:112156`, renamed `ARCHIVED — Vote page load error (no Dev screenshot; open: is this a feature?)` and hidden.

## Layout moves (positions only, inside `Competition (web)`)

The taller frames ran into neighbours, so I pushed frames down: `7560:111660`, `7560:111820` (+250), `7560:112185`, `7560:112494` (+160), then a cascade for the remaining overlaps: `7560:111891` (+125), `7560:112038` (+135), `7560:112185` (+69 more), `7574:114390` (+67, a Detail Loading frame outside my list), `7574:115626` (+130). After that there are no overlaps among visible frames in the section. No new frames, so the hash and count are unchanged.

## Copy fixes (frame, old, new)

| frame | old | new |
|---|---|---|
| `7574:114942`, `7574:115822` | Couldn’t load this page. Please try again. | Couldn’t load your posts. Please try again. |
| `7574:115341`, `7574:115954` | Finish setting up your profile to enter. | This competition isn’t open to your age group. |
| `7557:110666`, `7557:110785` | You can enter once your parent or guardian has given consent. | This competition isn’t open to your age group. |
| `7560:112038`, `7560:112156` | (page load error) | Couldn’t update your vote. Please try again. |

The consent and "finish your profile" variants are real code states too (Detail consent has its own frame; the Dev shot for these two pages is the age variant), so the Predict and Enter Not eligible frames now follow the shot.

## New frames, older-name pairs

No frames drawn. No older-name pairs in this list.

## Figma only (open: is this a feature?)

- Vote page load error (Couldn’t load this page + Retry), `7560:112038` / `7560:112156`, now an archived hidden layer; the INDEX shows no such Vote state.
- Results frames draw a Prediction sample with the Matches block and "Your pick" chip where the Dev shots are Commentary; the code renders them for predictions, so they stay.
- Carousel hover `6836:29561`, single page `6838:29502`: no Dev shot (see ledger).

## Code only (not drawn)

Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`): the thin green progress line at the top of the Predict, Enter and Vote loading shots; Carousel hover/focus on tiles and arrows. Not drawn. Dev screenshots of the Forfeit two-week pop-up, Predict locked/voided rows and results hand-scored / prediction accuracy / show-more error / show-more loading exist but were not given frames in this list.

## Checks

- Script over the 59 frames in the ledger (desktop and mobile): 0 text under 12 px, 0 text outside its frame, 0 overlapping text (hidden layers and `ARCHIVED` layers ignored).
- Premium rail check: no rail in any frame in this list; 0 stale.
- Tablet: no frame between 700 and 999 wide in this family.
- Text compared with the Dev shot for every state above; fixes are in the copy table.

## Not matched or not checked

- Vote Error: the failed-vote line sits on the already-voted tile; Dev shows it under an unvoted tile (kemi_gk). The frame has one tile where Dev has two (a second tile would push it into the next frame).
- Forfeit pop-up: Figma draws only the dialog on a scrim; Dev shows the Contest page behind it. Dialog reason text is data (Dev: "Fewer than three entries were sent in.").
- Vote Still checked: the media block is a navy 12% rectangle (the Dev media is the test fixture picture); Vote Sensitive blur is approximated.
- Vote Move offer and tiles: Figma tiles carry video blocks, Dev tiles in these shots have none (data). Names differ for the same reason.
- Predict Rows opened against `competition-predict-rows`; `competition-predict-rows-locked-voided` was not opened separately.
- Carousel: desktop panel widths (796 / 552) differ from Dev at 1280 (648), as in A19-C; widths not changed. 7750 mobile `7750:148015` not re-opened.
- Mobile montages are downscaled, so type size and weight were judged by layout, not pixel-diffed. Dark mode not checked.
- `competition-detail-prediction-fixtures`, `competition-results-hand-scored`, `-prediction-accuracy`, `-show-more-error`, `-show-more-loading` were out of this list and not opened.
