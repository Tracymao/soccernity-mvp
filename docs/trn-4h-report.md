# TRN-4H: public tournament tab bar at narrow widths, and the Build Plan docx catch-up

Decision Log #817, register B-420, Section 354. Branch `claude/dazzling-cannon-qjanw3`, from `main` `9996542`, then `main` merged in (A10-A, #1166, took #816 and Section 353 meanwhile, so this pass was renumbered from #816 and Section 353). Web CSS, one component, specs and docs only: no API route, migration, copy string, colour or tournament behaviour changed. The pull request is not merged.

## Part 1: the tab bar

**Frames first.** No frame draws the public tab bar below 390px. TRN-4F2's narrow frames are the Admin Shell, and its report lists "the public Tables and Bracket tabs at tablet width" as not drawn. The TRN-4D mobile frame `7858:183550` (390 wide, read in Figma) draws four tabs (Fixtures, Results, Tables, Bracket) on one row and nothing about a narrower width or a fifth tab. So the smaller fix from the brief was used, and **the design side can add a frame**.

**What changed**

- `matches.css`: `.tm-tabs` is `flex-wrap: nowrap` with `overflow-x: auto` (scroll bar hidden, `overscroll-behavior-x: contain`); each tab is `flex: none` and `white-space: nowrap`. The tab's focus ring moved inside the tab (`outline-offset: -2px`) because a scrolling box clips a ring drawn outside it. At 380px and under the gap is 6px (it was 8px), which lets five tabs fit at 360 with no scroll. No new colour; only existing tokens.
- `TournamentTabs.tsx`: `scrollTabIntoView` and `scrollCurrentTabIntoView` scroll the bar (never the page, no animation) to the current tab on load and when the address changes, and to any tab the keyboard lands on. Chromium did not scroll the bar to a partly hidden tabbed-to link by itself at 320, so this is explicit. Labels, order, the `nav` landmark, the `aria-current` links and the keyboard order are as before; no tab roles were added.
- `PublicMatchPages.test.tsx`: 4 new specs (current tab past the right edge, past the left edge and already visible, a tab focused by keyboard, nothing current). jsdom has no layout, so the geometry is supplied.
- `apps/web/src/pages/grassroots/tournaments/README.md`: a short note.

**Widths checked** in headless Chromium, `vite` dev server, API mocked at the network layer, five tabs (a staged tournament), on Overview, Fixtures and Bracket:

| Width | Tabs row(s) | Tabs / bar | Page scrolls sideways | Current tab in view |
|---|---|---|---|---|
| 320 | 1 | 291 / 256 (bar scrolls 35px; Bracket opens scrolled to the end) | no | yes |
| 360 | 1 | 296 / 296 (fits, no scroll; was 299 / 296 with the 8px gap) | no | yes |
| 390 | 1 | 326 / 326 | no | yes |
| 768 | 1 | 704 / 704 | no | yes |
| 1280 | 1 | 760 / 760 | no | yes |

Keyboard: Tab from Overview through all five links at 320, 360 and 390: every tab was fully in view when focused (at 320 after the explicit scroll), the ring was 2px solid, the order unchanged, and the page never scrolled sideways. Screenshots of the bar at 320 were looked at (Bracket current, underline visible, no second line).

**Specs run:** web `pages/grassroots/tournaments` (160 tests, 4 new); `tsc --noEmit` for `apps/web`; `eslint` on the two changed TypeScript files. Not run: the whole suite, any end-to-end spec, a real phone, the real API.

## Part 2: the Build Plan docx

The Decision Log in `docs/` is the register's Section 7 table (and, for wording, the per-section bullets); the Word file's Section 9 table is the copy. Compared by number:

**Added** (28 rows, in order, same four columns; wording copied from the register by the rule the TRN-4G follow-up used for #810 to #814: the register text without the "Yes (date);" prefix, one line per numbered item; "Raised in" is the branch and date the register or status log names; Status says it was added by TRN-4H):

- #815 (A9-D), #816 (A10-A, which merged to `main` while this pull request was open and also had no Word row) and #817 (this pull request).
- 25 older numbers that Section 7 lists and the Word file did not: #647, #649, #651, #654, #682, #686, #690, #703, #711, #716, #717, #718, #719, #720, #721, #722, #726, #730, #737, #738, #739, #740, #741, #742, #743. Several are short coverage lines in the register (for example "#647 Talents weekly slate in Figma; see Section 216"), and are as short in the Word file. #717 to #720 take the branch of #716 (one Section, 293); #726's branch is not recorded.

No existing row was changed (checked: all 704 earlier rows identical; the only file of the package that changed is `word/document.xml`; the other nine tables and every paragraph are identical). The Word file now has 732 rows in order with no duplicate, and every Section 7 number has a row.

**Register rows and Section numbers.** The Word file has no register table; the tournament work's register rows (B-391 to B-420) and Section numbers (307 onward) appear only in the Status cells. Each Section 7 row from #738 to #817 (76 rows) now has a Word row and each B-391 to B-420 appears; the Section numbers checked match. Nothing to add beyond the rows above.

**For the founder (not changed):**

1. **Wording differs between the register and the Word file on 87 rows that were already there** (94 compared; 7 identical): the register text is a coverage note and the Word text was written in the Build Plan's own style, or an earlier catch-up trimmed a "stated in the task brief of" lead. One contains the other: #761, #762, #763, #764, #778, #787, #789, #790, #792, #797, #799, #806, #807. Different: #575, #576, #578, #581, #582, #583, #584, #585, #604, #606, #620, #623, #631, #635, #639, #641, #644, #645, #646, #648, #674, #677, #731, #732, #733, #734, #735, #744, #745, #746, #747, #748, #749, #750, #751, #752, #753, #754, #755, #756, #757, #758, #759, #760, #765, #766, #767, #768, #769, #770, #771, #772, #773, #774, #775, #777, #779, #780, #781, #782, #783, #784, #785, #786, #788, #791, #793, #794, #795, #796, #798, #803, #805, #808. The tournament-scope ones (#789 to #808) are among these.
2. **Five rows carry a sentence that is now stale, copied verbatim:** the register's #815 and #816 texts end "The Build Plan docx has no #815 row." and "... no #816 row.", and #703, #711 and #730 say the Word file has no row for them. The register rows have an appended 2026-12-07 pointer saying the row now exists; the Word file's copy of the sentence was left as the log words it.
3. **80 numbers are named as Decision Log entries in the register's Update sections or the status log but have no Section 7 row and no Word row**, so there was no log-table wording to copy and they were not added: #608, #609, #610, #611, #612, #613, #614, #615, #616, #617, #618, #619, #621, #622, #624, #625, #627, #628, #629, #630, #633, #634, #650, #652, #653, #655, #656, #657, #658, #659, #660, #663, #665, #666, #667, #668, #669, #671, #672, #673, #675, #676, #678, #680, #681, #683, #684, #685, #687, #688, #689, #691, #692, #693, #694, #695, #696, #697, #698, #699, #700, #701, #702, #704, #705, #706, #707, #708, #709, #710, #712, #713, #714, #715, #723, #724, #725, #727, #728, #729. Their text lives in the Update bullets and the reports; whether they belong in the Word file is a founder decision.
4. The Waves table in the register's Section 1 was not updated (as in the last passes); the register-size counter line was (395 to 396).

## Left over

- A frame for the public tab bar below 390px (design side), and a real-phone look.
- The founder's answer on the scroll treatment and the 6px gap at 380px and under (DEFAULTs, #817 lines 2 and 3).
- A Figma read was used only to look at the TRN-4D mobile frame; nothing was changed in Figma.
