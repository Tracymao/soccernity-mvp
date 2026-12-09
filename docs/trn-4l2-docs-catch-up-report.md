# TRN-4L2: docs catch-up after TRN-4H and TRN-4J2

Docs only. Decision Log #860, register Section 398. Branch `claude/trn-4l2-docs-catch-up`, from `main` `f58b05a`. No application code, migration or CSS. The pull request is not merged. Numbers: first numbered #855 and Section 393; `main` took #854 to #858 and Sections 392 to 396 while this was open and the paired TRN-4L1 pass takes #859 and Section 397, so this pass uses #860 and Section 398.

## Part 1: the founder's approvals (2026-12-09)

Each item moved from a default awaiting approval to "founder approved 2026-12-09":

1. TRN-4H, #817 lines 2 and 3 (one scrolling row of tabs with no wrapping; the 6px gap at 380px and under). Changed in the register's Section 7 row for #817, the B-420 row and the Word row for #817 (the text now reads "(2) founder approved 2026-12-09 (was a DEFAULT): ..." and the same for line 3).
2. TRN-4J2, #827 Part C (reworded verify-email pages, no admin verify action, no resend button on the "link invalid" page, which sends the person to sign in).
3. The two TRN-4J2 left-as-built points (a result can be confirmed before kick-off; an emergency contact is reachable only for a cleared player on that match's team sheet).

Items 2 and 3 were never a row of their own: the register has no Section 7 row for #827 (only the B-426 row and Section 364) and the Word file has no #827 row. They are recorded in the B-426 row, in a dated line in Section 364, and in the #860 row (register and Word). I did not add a #827 row to the Word file: that is the "numbers with no row" question for #821 onward, which this pass was not asked to open.

## Part 2: the five stale sentences (Word file only)

| Row | What was removed |
|---|---|
| #815 | " The Build Plan docx has no #815 row." (the sentence sat before "Forward pointer: item (6) is closed by #816", which stays) |
| #816 | " The Build Plan docx has no #816 row." (last sentence of the cell) |
| #703 | the appended pointer " **2026-12-05 pointer (append only, the Build Plan docx has no #703 row and is not edited):** its open item ... answered by #737 ..." (the whole pointer, the last sentence of the cell) |
| #711 | the same kind of appended pointer, for #711 and its two open items closed by #737 |
| #730 | the clause "the Build Plan docx has no #730 row (open follow-up); " (the rest of the sentence stays) |

For #703 and #711 the sentence that said the Word file has no row was the whole pointer, so removing it also removes the pointer's other content (what #737 answered). The register rows keep that pointer, as asked. If the founder wants the #737 answer kept in the Word rows, say so and it can go back without the stale clause. Nothing else in these five rows changed; the register rows were not touched.

## Part 3: 80 numbers added

Each number was checked to have no Section 7 row and no Word row, then its meaning was taken only from the places that name it: the register Update section that owns it (the first bullet "Decision Log #N, branch ..."), the matching `docs/project-status-log.md` line, and, where those named no branch, the report header. Code comments, READMEs and other reports that cite a number were read to look for a rival meaning; none was found. Numbers that look like Decision Log numbers but are pull request numbers (for example "PRs #624 to #628" in the B-139 text, "BUILT by #621" in Section 76) were not counted as meanings.

One row was added to the register's Section 7 table and one to the Word table for each, in order, with "added retrospectively by this pass" in the Status column (Word) and in the Build work column (register). Word columns: number; decision (the headline, then the source's own detail, then "See Section N"); raised in (branch and date, or "Recorded from register Section N; it names no branch" for #611, #613 and #614, whose sources name none; for #608 to #610, #612, #615 to #619, #621, #622 and #633 the branch comes from the status log line or the report header, since the register section does not give it); status (register B-ID or none, section, "added retrospectively", and that the sources do not say whether the pull request merged). Section numbers and dates are the owning Update section's. B-IDs are only those the section itself names (#668 B-367, #671 B-369, #672 B-370 and B-371, #673 B-372, #675 B-374, #680 B-377, #684 B-379, #688 B-381, #693 B-383, #712 B-384, #713 B-385, #714 B-386, #715 B-387).

| # | Section | Date | Kind | Headline |
|---|---|---|---|---|
| #608 | 180 | 2026-11-28 | Code | Admin Moderation family restyled in code to the premium design |
| #609 | 181 | 2026-11-28 | Figma and docs | Admin Username reviews list and detail frames restyled in Figma to the premium design |
| #610 | 182 | 2026-11-28 | Figma and docs | Admin Username reviews decide dialog frames restyled in Figma to the premium design |
| #611 | 183 | 2026-11-28 | Figma and docs | Admin Audit log and My activity frames restyled in Figma to the premium design |
| #612 | 184 | 2026-11-28 | Code | Admin Username reviews and Activity aligned to the premium design in code |
| #613 | 185 | 2026-11-28 | Figma and docs | Admin Roles (Settings) frames restyled in Figma to the premium design |
| #614 | 186 | 2026-11-28 | Figma and docs | Admin Profile frames restyled in Figma to the premium design |
| #615 | 187 | 2026-11-28 | Code | Admin Settings/Roles and Profile aligned to the premium design in code |
| #616 | 188 | 2026-11-28 | Figma and docs | Admin User detail frames restyled in Figma to the premium design |
| #617 | 189 | 2026-11-28 | Figma and docs | Admin Incorrect-details reports and Correct date of birth frames restyled in Figma to the premium design |
| #618 | 190 | 2026-11-28 | Code | Admin User detail, Incorrect-details reports and Correct date of birth aligned to the premium design in code |
| #619 | 191 | 2026-11-28 | Figma and docs | Admin Search family restyled in Figma to the premium design |
| #621 | 193 | 2026-11-28 | Code | Admin Search page follows the premium design in code |
| #622 | 194 | 2026-11-28 | Figma and docs | Figma: Search follow-up and admin Contest family restyle |
| #624 | 196 | 2026-11-28 | Code | Admin Contest pages follow the premium design in code |
| #625 | 197 | 2026-11-28 | Figma and docs | Figma: admin Create Article family premium restyle |
| #627 | 199 | 2026-11-29 | Code | Admin Create Article follows the premium design in code, and Contest status labels |
| #628 | 200 | 2026-11-29 | Figma and docs | Figma: admin Dashboard, Articles and Categories premium restyle |
| #629 | 201 | 2026-11-29 | Figma and docs | Figma: admin Media library, upload and preview premium restyle |
| #630 | 202 | 2026-11-29 | Code | Admin Dashboard, Articles, Categories and Add Category follow the premium design in code |
| #633 | 205 | 2026-11-29 | Figma and docs | Figma: Media radius 12 and list "Load more" buttons |
| #634 | 206 | 2026-11-29 | Code | Admin Media library, upload and preview follow the premium design in code, and the lists' "Load more" |
| #650 | 219 | 2026-11-29 | Figma and docs | Figma: bordered fixture cards on Home |
| #652 | 221 | 2026-11-30 | Figma and docs | Figma: Leaderboard polish |
| #653 | 222 | 2026-11-30 | Code | Leaderboard polish in code, following #652 |
| #655 | 224 | 2026-11-30 | Code | Admin Dashboard borders in code |
| #656 | 225 | 2026-11-30 | Figma and docs | Figma: card and table borders on Leaderboard and Admin Dashboard |
| #657 | 226 | 2026-11-30 | Figma and docs | Figma: 7-day change markers on the Overall Leaderboard |
| #658 | 227 | 2026-11-30 | Code | Leaderboard follow-ups: final-task border, club filter fix, no "0" rank change |
| #659 | 228 | 2026-11-30 | Figma and docs | Figma: Leaderboard club filter on Contest and Competition; "New" marker removed |
| #660 | 229 | 2026-11-30 | Code | Leaderboard: "New" removed, CLUB filter works on Contest and Competition |
| #663 | 232 | 2026-12-01 | Figma and docs | Figma: Leaderboard open club search and By region |
| #665 | 234 | 2026-12-01 | Figma and docs | Figma: Leaderboard sync to the shipped code |
| #666 | 236 | 2026-12-01 | Code | Leaderboard: Contest lists show active accounts only; mobile club sheet hardened |
| #667 | 241 | 2026-12-02 | Code | Sign-in and setup flows, round A: auth form primitives, in code |
| #668 | 242 | 2026-12-02 | Code | CH-H32: guardian contact on a minor's own profile; register-a-team link |
| #669 | 243 | 2026-12-02 | Figma and docs | Figma: sign-in and setup flows, round A |
| #671 | 245 | 2026-12-02 | Code | CH-H34: guardian reinstatement within the 30-day window |
| #672 | 246 | 2026-12-02 | Code | CH-H35: grassroots team rosters |
| #673 | 247 | 2026-12-02 | Code | CH-H33: profile Posts and Media tabs |
| #675 | 249 | 2026-12-02 | Code | CH-H36: Grassroots text at least 12px |
| #676 | 250 | 2026-12-02 | Code | Round A reversed for the core auth pages; previous colour combination kept; polish values |
| #678 | 252 | 2026-12-03 | Figma and docs | Figma: core auth frames restored to the previous colour combination |
| #680 | 255 | 2026-12-03 | Code | Core auth premium round: borders 3:1, navy links with a green underline, Forgot wording, Create Profile controls |
| #681 | 256 | 2026-12-03 | Figma and docs | Figma: core auth frames follow the shipped copy and layout |
| #683 | 259 | 2026-12-03 | Figma and docs | Figma: core auth frames follow the premium round |
| #684 | 263 | 2026-12-03 | Code | CH-H38: confirmation when an organiser cancels an invitation |
| #685 | 261 | 2026-12-03 | Code | Core auth close-out: Link Sent wording and styled selects |
| #687 | 264 | 2026-12-03 | Figma and docs | Figma: core auth close-out |
| #688 | 265 | 2026-12-03 | Code | CH-H39: mobile tap targets, opponent name wrapping and a guardian error fallback |
| #689 | 266 | 2026-12-03 | Code | Guardian-consent pages, round B |
| #691 | 268 | 2026-12-03 | Figma and docs | Figma: guardian consent frames follow round B, part 1 |
| #692 | 269 | 2026-12-03 | Figma and docs | Figma: guardian frames follow round B, part 2 |
| #693 | 270 | 2026-12-03 | Code | CH-H40: the pending-copy tag cleared from the CH-H34 and CH-H35 strings |
| #694 | 271 | 2026-12-03 | Code | Round C: the two-factor family gets the premium pass |
| #695 | 272 | 2026-12-03 | Figma and docs | Round C Figma: the two-factor frames follow the shipped pages |
| #696 | 273 | 2026-12-03 | Code | Round C follow-up: Download codes on the admin backup-code panel |
| #697 | 274 | 2026-12-04 | Code | Round D: Verify Email and Club Picker get the premium pass; signup shell check |
| #698 | 275 | 2026-12-04 | Figma and docs | Round D Figma: Verify Email, Club Picker and guardian frames follow the shipped pages |
| #699 | 276 | 2026-12-04 | Code | Round D close-out: the guardian "approval link can't be used" page, and leftovers |
| #700 | 277 | 2026-12-04 | Code | Emails premium layout: every outgoing HTML email, code half |
| #701 | 278 | 2026-12-04 | Figma and docs | Round D close-out, Figma half: frame 12, signup shell, checkbox, Change Guardian Email states |
| #702 | 279 | 2026-12-04 | Figma and docs | Emails premium layout, Figma half |
| #704 | 281 | 2026-12-04 | Figma and docs | Web social round, pair 1, Figma half: Community and Post states that were code only |
| #705 | 282 | 2026-12-04 | Figma and docs | Community and Posts, Figma half: frames restyled in place |
| #706 | 283 | 2026-12-04 | Code | Bants premium layout, Dev half |
| #707 | 284 | 2026-12-04 | Figma and docs | Bants Figma restyle: list and room frames |
| #708 | 285 | 2026-12-04 | Figma and docs | Messages and the Community chat tray, Figma half |
| #709 | 286 | 2026-12-04 | Code | Community Groups premium pass, web, plus the email leftovers |
| #710 | 287 | 2026-12-04 | Figma and docs | Community Groups Figma restyle, and the guardian email link boxes |
| #712 | 289 | 2026-12-05 | Code | CH-H41: "Other" as the guardian's relationship reveals a text box |
| #713 | 290 | 2026-12-05 | Code | CH-H42: own profile Followers and Following as links |
| #714 | 291 | 2026-12-05 | Code | CH-H43: "Back to top" arrow in the app shell |
| #715 | 292 | 2026-12-05 | Code | CH-H44: the video player behaves like Instagram's |
| #723 | 296 | 2026-12-05 | Figma and docs | Figma fix round 3B: Community, Posts, Messages and the chat tray |
| #724 | 297 | 2026-12-05 | Figma and docs | Figma: web social fixes, Bants and Groups |
| #725 | 298 | 2026-12-05 | Code | Settings round S1, Dev half: Settings shell, Account pages, Deactivate and Delete account, shared switch |
| #727 | 300 | 2026-12-05 | Code | Settings Security and Privacy premium pass, Dev half |
| #728 | 301 | 2026-12-05 | Figma and docs | Settings Security and Privacy Figma restyle |
| #729 | 302 | 2026-12-05 | Code | Settings premium pass S3-A: Notification preferences and Display, Language and Region |

**Numbers left out and why: none.** No number was named in two places with different meanings, and every one had a clear owner. Two had no bullet starting "Decision Log #N" (#707 and #708: their Update sections open with a paragraph "Decision Log #707." and "Decision Log #708."); both were read from that paragraph, the section heading and the status log line.

Also added: the row for this pass, #860 (register Section 7 and Word, at the end of each table).

## Part 4

Decision recorded in the #860 row (register and Word), Section 398 and the status log: the 87 rows whose wording differs between the register and the Word file stay as they are; the Word file keeps its own style and the register is the source for numbers and facts. No row was changed for this.

## Checks

- **Word file:** only `word/document.xml` differs from `main`'s copy (every other zip part is byte-identical; `testzip` is clean; the other nine tables and every paragraph are identical). The Decision Log table went from 735 to 816 rows (81 added: 80 plus #860). Of the 735 earlier rows (header included), 729 are identical; the six that changed are #703, #711, #730, #815, #816 (the stale sentence) and #817 (lines 2 and 3). Rows are in numeric order with no duplicate, all with the same four columns.
- **Register:** compared with `main` line by line: 4 lines changed (the #817 Section 7 row, the B-420 row, the B-426 row, the Section 7 heading), everything else is additions: 81 Section 7 rows, one dated line each in Sections 354 and 364, and the new Section 398. Section 7 has 464 rows and no duplicate number.
- **Section 7 heading** now says which numbers in #367 to #817 still have no row there (#638, #661, #662, #664, #670, #679, #736, #776, #800 to #802); it used to claim a contiguous range.
- Not run: any code test (docs only). The docx was not opened in Word.

## Found, not changed

- Word rows exist for #661, #662, #664, #679, #776 and #800 to #802, but the register has no Section 7 row for them.
- #638, #670 and #736 have no row anywhere and no record names them as Decision Log entries; they look like real gaps in the numbering.
- #819 has a Section 7 row but no Word row; the Word file stops at #820 (plus #860), so #821 onward (including #827) is not in it.
- The Waves table in the register's Section 1 is still not updated (as in the last passes).
