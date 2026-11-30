# Figma: Leaderboard polish (Decision Log #652, register section 221)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Copy and behaviour taken from `LeaderboardPage.tsx`, `ContestBoard.tsx`, `LeaderboardPage.css`. Sports Hub not touched. No code changed.

## Frames restyled (desktop / mobile)

| State | Desktop | Mobile |
|---|---|---|
| Overall, all-time | 5171:6633 | 5540:7264 |
| Overall, weekly (rounded points) | 6838:29800 | 6838:30234 |
| Empty, By club (Reset filters) | 5542:7344 | 5542:7695 |
| Contest, vacant | 5524:7188 | 5541:7304 |
| Contest, week 1 / 1-2 / 1-3 | 5556:7426 / 7529 / 7632 | 5561:7483 / 7608 / 7733 |
| Contest, week 2 forfeited | 6659:25987 | 6659:26981 |
| Contest, final uploading | 6659:26310 | 6659:27163 |
| Contest, final live | 5524:7512 | 5541:7527 |
| Contest, crowned | 5524:7836 | 5541:7750 |
| Contest, no winner | 6659:26636 | 6659:27348 |
| Competition, Prediction | 5564:7561 | 5565:7623 |
| Competition, Commentary | 5564:7832 | 5565:7864 |

## New frames

| State | Desktop | Mobile |
|---|---|---|
| No represented club ("Choose a club to represent") | 7510:105446 | 7510:105980 |
| Empty, default filters (no Reset button) | 7510:106377 | 7510:106560 |
| Contest, club load failed ("Browse clubs") | 7510:106654 | 7510:106845 |
| Contest, no clubs joined ("Browse clubs") | 7510:106947 | 7510:107138 |

## Shared components
- Board Tabs `5563:7573`: each tab is now 44 high.
- Rank Medal `5551:7420`, rank 3: 12/28 green tint with navy border, as in code.

## Archive
Replaced blocks (filter bars, tables, cards, DATA RULE notes) were moved, not deleted, into the hidden frame `7510:102761` "ARCHIVED Leaderboard polish — replaced blocks". Each is prefixed with its source frame id.

## Not restyled (documentation)
`5534:7264` design notes, `5543:7383` filter matrix, `5570:7951` and `5570:7952` canvas labels, `6838:30464` quarter-unit note (#383), and the annotation zone under the page in `5171:6633`. In that zone only, 5 texts were raised to 12px and 2 radii normalised.

The filter matrix and annotations still describe the old design (numbered filters, "This month / Past months", "your rank" pinned row, competition selector study).

## Where code overrode the brief or the old frames
- Rank change: code draws `▲ 2`, `▼ 2`, `—`, not `+2` / `−2`. Drawn as code.
- Contest tab: Club, Weekly round and handle columns removed; time period is Weekly / All-time; weekly table is "Weekly round, Winner"; final uploading is a finalists list.
- Active segment is navy, not green.
- The DATA RULE note is replaced by the footnote code renders. The rounded-points note and the Competition sample-data note are drawn as code has them.
- Club dropdown shows the represented club (code has no "All clubs" option).
- Footer "Showing 1–10 of …" removed; "Load more" stands alone.

## Still different from code (code follow-up, not done here)
- Code still prints "1 · SCOPE" to "4 · TIME PERIOD"; filter labels and table headers are 11px with uppercase headers.
- Code cards and tables still have 1px borders; filter card padding is 16; segments, dropdown and buttons are not 40 / 44.
- Premium values remove the finalist row borders that code has.

## Checks
- All 36 page frames: no visible text under 12px (navbar excluded), no child past its auto-layout parent's right edge, no text outside its frame, no canvas overlap, all hug height. The only exceptions found were the annotation zone of `5171:6633`, fixed as above. The sweep ran before the finalist-border and dropdown-label edits, which do not change size or position.
- 18 mobile frames: tabs, segments, dropdowns, buttons and links all at least 44 high. Navbar not checked.
- Hash of the first 2027 top-level ids excluding `7230:71662`: 1857274486 (unchanged). Top-level count 2237 to 2246 (8 new frames, 1 archive).
- Screenshots were looked at for a sample of frames, not all 36. Dark mode not checked.

## To look at
Cards and tables are white surface with no stroke, on a white page, so their edges do not show (most visible on the filter card and the empty state). This follows the standing premium values; a tinted page background or a border would change that.
