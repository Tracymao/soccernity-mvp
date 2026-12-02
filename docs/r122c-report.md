# R122c report: Figma sync, verification of the existing Competition frames, phase 3 of 3

Branch `figma/competition-verify`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Docs only in the repo. Phases 1 and 2 were R122a (web, PR #1035) and R122b (admin, PR #1036), both merged. Rule used: the shipped code on current `main` wins; a frame was changed only where it disagreed.

## 1. Baseline (page 0:1)

| Check | Value |
|---|---|
| Top-level nodes | 2,347 before and after (nothing added, moved, archived or deleted at page level) |
| djb2-xor, first 2,027 ids excluding `7230:71662` | 1857274486 before and after |

I did not take a separate baseline reading at the very start of this phase; the last reading at the end of R122b (2,347; 1857274486) was identical to the reading at the end of this phase, so no other session changed the first 2,027 ids in between.

## 2. What was checked

**Leaderboard — Competition (real data), 15 desktop + 15 mobile frames (`7542:105614` to `7543:109510`).** Checked in the file, by script, the text of every frame against the strings in the code (`LeaderboardPage.tsx`, `CompetitionBoard.tsx`, `competitionCopy.ts`): title, subtitle, "Points update every 15 minutes", "Competition board, published results", tabs, SCOPE (Global / By region, region select), CLUB, COMPETITION TYPE, COMPETITION, "Browse competitions ›", column headings (Rank, Player, Club, Accuracy or Votes, Score; mobile "#", Player, Score with the club under the name and "92% accuracy" under the score), the "You" tag, medals 1 to 3, "Show more", the footnote "Accounts that aren’t active don’t appear on this board." and every empty, loading, error and none-published string. All present and worded as the code has them, in both widths. Looked at in Figma next to the committed screenshot: Prediction desktop, club search open desktop.

**Competition detail — Results, 14 frames (`7544:107082` to `7544:109104`).** Checked the Results section text, structure and order against `CompetitionResultsSection.tsx`, `CompetitionResultsTable.tsx` and `CompetitionResults.css`: own-place panel ("You placed 2nd", metric and score), "You entered but didn’t place.", podium order 2nd, 1st, 3rd across on desktop and 1, 2, 3 stacked on mobile, "+500 / +300 / +150 points", table with "You" and medals, "No placings in this competition.", "Placings for this competition aren’t public." (after the own-place panel), "Show more", Votes for Commentary. All agree. Looked at in Figma next to the committed screenshot: Placed desktop, Not entered mobile.

## 3. Differences found and what I did (code won)

| # | Frame(s) | Difference | Action |
|---|---|---|---|
| 1 | All 14 Results frames | The frames stopped after the Results section. The shipped page also shows the brief under the time line, then "How it works" with "Competition rules ›", "Matches" (Prediction only; each row shows "Your pick: 2–1" when entered and the "Locked" chip), and "Your entries" ("Entry 1", "Last changed Fri 27 Nov, 12:00 · 1 of 1 match picked", or "You haven’t entered yet."). | Added all of it to each frame, copied from my R122a detail frames and set to the committed screenshots' sample wording ("Call the scores for the derby weekend.", "Give your take.", Northside v Southside). Brief is part of the hero block; the rest sits in one new "Page tail" frame (32 px between blocks). Heights grew 352 to 610 px (Commentary frames have no Matches block); all still hug content. Entered or not follows each frame's own-place panel: not entered for "Not entered" and "No placings". |
| 2 | `7542:106426` (club search open, desktop) | The CLUB input showed "All clubs" while the popover was open. The code shows the typed query, so an empty field with the placeholder "Search clubs" while open. | Text changed to "Search clubs" (secondary colour variable) and the 2 px focus outline (primary text colour variable) added to the input (node `7542:106625`, parent `7542:106624`). The mobile frame was already right (the sheet has its own "Search clubs" field and the page behind keeps "All clubs"). |
| 3 | Note `7544:109154` and label `7544:109158` | They described only the Results section. | Added one sentence listing the full page; label now reads "COMPETITION DETAIL — PUBLISHED RESULTS, FULL PAGE (desktop and mobile)". The parent note frame grew 15 px; no overlap. |

Annotations already correct and left alone: the Filter Matrix (`5543:7383`) already says Competition has no TIME PERIOD, "Search clubs" as the placeholder, the footnote, the empty-state strings, and lists these frames by id; the Contest design notes (`5534:7264`) mention the Competition table's medals only. The label texts `7544:109155` and `7544:109156` are bare titles.

## 4. Where the committed screenshots and the code disagree (code won)

`docs/r119c-screens/leaderboard-*` were taken before later work and show text that is no longer in the code: "By region" greyed out with "By region isn’t available for competitions yet." (region now works on all three tabs), and the older footnote "Restricted-pending accounts … do not appear on this board, per Soccernity’s safeguarding rules." (now "Accounts that aren’t active don’t appear on this board."). The Figma frames follow the current code, not those screenshots.

## 5. Archive rule and hidden layers

No frame was archived: none of the 44 frames is redundant or superseded (each draws a distinct state). All 15 mobile Leaderboard Competition frames still contain a hidden layer named "ARCHIVED Filter TIME PERIOD" (Weekly / All-time) inside the filter bar, left by an earlier session. It is hidden, so nothing wrong shows. I left it because the rule is that nothing is deleted unless a brief names it; say if you want it removed.

## 6. Not verified, and sample data

- Pixel-level geometry (padding, font sizes, column widths) was not measured against the screenshots; the screenshot comparison was by eye on four frames. The other frames were checked by text and structure only.
- The loading skeleton shapes and the mobile club bottom sheet were checked for text only.
- `docs/r121-screens` was not opened; the one relevant state, a hidden club shown as "—" in the Results table, is already in the Figma frames (Chidi Eze) and matches `club?.name ?? "—"` in the code.
- Sample data in the existing frames (competition names, vote counts) differs from the committed screenshots in places (for example "Matchday commentary call" and 214 votes against "Best take of the week" and 42 votes). That is sample content, not code behaviour, and was not changed.
- The Navbar instance shows the avatar variant as in the other frames; the screenshots show the "BH" initials variant.
