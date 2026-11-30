# Figma: 7-day change markers on the Overall Leaderboard (Decision Log #657)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Design only; no code changed.

## Rule
Up ▲ n, down ▼ n, same rank —, new on the board "New". Never colour-coded.

## Frames with the column (non-archived)
| Frame | Id | Cell changed |
|---|---|---|
| Overall, desktop | 5171:6633 | 7510:102890 |
| Overall, mobile | 5540:7264 | 7510:103078 |
| Rounded points, desktop | 6838:29800 | 7510:103270 |
| Rounded points, mobile | 6838:30234 | 7510:103458 |
| No represented club, desktop | 7510:105446 | 7510:105906 |
| No represented club, mobile | 7510:105980 | 7510:106313 |

No other non-archived Leaderboard frame has the column. The archive frame 7510:102761 was not touched.

No frame had a "0" cell. Each had "—" on ranks 2 and 6, and no row showed an unchanged case under the new meaning. Rank 2 stays "—" (same rank); rank 6 is now "New". Ranks 2 and 6 are example data.

## Notes
- 7514:103421 (annotation zone under 5171:6633): rewritten.
- 5543:7388 (inside 5543:7383): one sentence added.
- 5534:7264: it is about the Contest tab and had no 7-day change text. Added one section (7523:112583, heading 7523:112584, body 7523:112585) that says the rule is for the Overall board only. Frame height 690 to 781; it overlaps no other top-level node.

## Checks
- Standing hash: 1857274486 after the edits (matched before). Top-level count 2246 before and after.
- Descendant counts of the eight frames: unchanged except 5534:7264 (19 to 22, the new section). The whole-page per-node count timed out in the plugin and was not run.
- Each "New" cell is one line (17 high) inside its column (120 desktop, 56 mobile at 390), 14px. Edited notes are 12px or larger.
- Nothing deleted. Screenshots viewed: 5171:6633 and 5540:7264, taken before the final rewording of the notes.

## Code follow-up (not done here)
- `apps/web/src/pages/leaderboard/rankChange.ts` still shows "0" for same rank and "—" for null. It needs "—" for 0 and "New" for null.
- The API's `rankChange7d` is also null when a row has no stored baseline yet (a new row before the next rollup pass, and rows from before B-053). Those would read "New" although the person may not be new. Decide this before or with the code change.
