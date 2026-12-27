# A23-B: Figma Sports Hub / Match Centre frames, text under 12px and two footers (PARTIAL)

Counts: states in scope 40; opened both 2; measured 0; rule only 0; not reached 0; no screenshot 38; frames changed 2; frames drawn 0; layers archived 2 (one `ARCHIVED footer layers replaced by A23-B` group per footer).

**First paragraph, what was not done.** Only group 5 (the two footers) was done. Groups 1 to 4 (38 frames) were not restyled: `main` has no Dev screenshot of any of those states. `docs/screens/web-states-sweep-3/INDEX.md` has no Match Centre or Sports Hub row at all (no captured row and no "NOT CAPTURED" reason). `docs/screens/premium-cleanup/` has only four Match Centre / Sports Hub shots (`match-centre-summary`, `match-centre-lineups`, `match-centre-statistics-player-table`, `sports-hub-list`, each before/after at 1280 and 390). None of the 38 frames draws one of those four states (they are Loading / Error / Empty states, Momentum, Standings, xG, kickoff alert). The brief says to run nothing for a state with no shot, so they are listed `no screenshot`.

**Failure of this task, stated plainly.** The code has these states (`MatchCentrePage.tsx`, `MomentumChart.tsx`, `KickoffAlertButton.tsx`, tests in `MatchCentrePage.test.tsx` and `MatchCentrePage.kickoffAlert.test.tsx`), but the INDEX does not show them and gives no "not built" reason. So the `no screenshot (not built)` reason cannot be used; the true reason is "built, not captured". The Dev half must add them to `web-states-sweep-3` before groups 1 to 4 can be done as `opened both`. Nothing was archived for them.

## What the code says (from CSS, not a screenshot)
`MatchCentrePage.css` and `MatchCentreTabs.css` contain no `font-size` under 12px (smallest rules: 12px and `--sn-text-caption-size`, 12px). The `FT` label comes from `format.ts` (`"FT"`). So when the screenshots exist, the expected action for every listed frame is 11px/10px/8px to 12px and reflow. No frame is listed as "code still under 12px".

## Ledger
| State | Dev shots (1280 / 390) | Figma frame id | How checked | Result |
| --- | --- | --- | --- | --- |
| Sports Hub List, Loading, Desktop (footer only) | `sports-hub-list-after-1280.png` | 7490:103788 (footer 7490:104146) | opened both | Footer now 473 high, 4 socials at 12px, no text under 12px. |
| Sports Hub List, Error, Desktop (footer only) | `sports-hub-list-after-1280.png` | 7490:104323 (footer 7490:104681) | opened both | Same. |
| Group 1: 28 mobile Match Centre state frames (7144:70769 ... 7490:103406) | none | each id in the brief | no screenshot | One `FT` at 11px each (7149:71166 also one 10px `●`). Left. |
| Group 2: Match Momentum 6508:21059, 6514:21081 | none | same | no screenshot | Axis labels 11px / 10px. Left. |
| Group 3: Kickoff alert 6992:58498, 6992:59845, 6992:61086 | none | same | no screenshot | `20:00` 11px x5 each. Left. |
| Group 4: 7162:72437, 7490:100271, 7490:100999, 7490:101732, 7490:102332 | none | same | no screenshot | 207 / 18 / 20 / 181 / 201 texts under 12px. Left. |

Under-12 scan (visible text only) after the work: the two footer frames report 0. The 38 untouched frames still report the numbers above (unchanged from the start scan).

## Group 5: change (frame, old, new)
- 7490:103788 and 7490:104323: `Footer` (473 target). Old: 358 high, social labels `facebook`, `X`, `Tik Tok`, `YouTube` at 10px, copyright at 11px, legal links 18 high. New: the live layers of the Home footer (cloned from `5213:6816`; wordmark, social bar, legal links, rule, Report a concern, copyright) at 473 high, labels 12px, copyright 12px. Footer ids unchanged; frame height 1072 to 1187 (714 + 473).
- Archived: the old footer layers sit in a hidden group `ARCHIVED footer layers replaced by A23-B` inside each footer (moved to y 873 = 473 + 400): inside 7490:104146 and 7490:104681.
- Compared against `docs/screens/premium-cleanup/sports-hub-list-after-1280.png` (shipped footer: wordmark, four socials facebook / X / Tik Tok / YouTube, three legal links, rule, Report a concern, copyright). The Figma footer matches; Instagram and LinkedIn stay hidden as in the Home footer.
- Checks on both frames: no text under 12px, none outside the frame, one overlap (`f` glyph inside the facebook icon over its `facebook` label, same as the Home footer; an icon glyph, not text copy).

## Standing check
| | Before | After |
| --- | --- | --- |
| djb2-xor hash (first 2027 ids without `7230:71662`) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 4505 | 4505 |

No other session reordered frames during this run.

## Other lists
- Older-name pairs resolved: none.
- Figma only (open: is this a feature?): none found; groups 1 to 4 were not opened.
- Copy fixes: none.
- Premium rail check: not run on groups 1 to 4 (not reached by rule); no selected rail rows in the two footer frames.
- Interaction shots: none were in scope (`focus-`, `hover-` etc. are code only).

## Not matched or not checked
- Groups 1 to 4, all 38 frames (see above). The next run needs the Dev screenshots first: Match Centre Loading/Error/Empty for each tab, Momentum, Standings with and without zones, Ratings and xG, kickoff alert (card and header), Opened from another match (Back), at 1280 and 390 (and 820 for tablets).
- Group 5 was compared at 1280 only; there is no Loading/Error variant of the Sports Hub List screenshot (the footer is the same component), and 390 was not relevant (desktop frames).
