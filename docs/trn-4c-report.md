# TRN-4C: tournament coordinator, fixtures, results, tables and bracket frames (Figma and docs only)

Branch `trn-4c-tournament-matches-figma`, from `origin/main` `fc69ce4` (TRN-3D1). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, new section `TOURNAMENT (phase 4)` (`7843:177126`, x 133000, y 0, 5940 x 81052). Decision Log #790, register rows B-411 (this pass, built) and B-412 (TRN-4D, the code follow-up, planned), Section 330. First numbered #789, B-409, B-410 and Section 329; renumbered after TRN-3D2 merged first.

No application code, test, migration, route or copy in the app was changed. Only files under `docs/` changed. The frames use the shipped tokens (every fill and stroke is bound to a "Soccernity Theme" variable; the palette is still green `#7BB929` and navy `#282E65` and nothing derived is new) and the shipped components. The API of TRN-4A and TRN-4B does not exist yet; the frames draw the vocabulary of the brief and TRN-4D lists every place the API differs.

## 1. What was drawn

124 frames, 122 text labels and one component, 247 top-level children of the section. Admin frames are 1440 wide (narrow admin 640), manager and public web frames are 1440 (mobile 390). Every group has a label 34px above it in the style of the TRN-3B labels ("Label — 6a · Enter a result: ..."); the two coordinator landing frames sit at the top of their columns without one.

The feature is general. No frame says Lagos, Nigeria or "Under-18", and no frame hard-codes a number of teams, a number of groups or a points system. Sample data: the Riverside Community Cup (Europe/London, area label "Area", starts 14 March 2027) with North (20 teams in 6 groups, sizes 4, 4, 3, 3, 3, 3), Central (3 teams, round robin) and East (5 teams, 5 rounds, one rest each round); the Highland Grassroots Cup (area label "County", Europe/Paris, a stage called League with two rounds). Knockouts are drawn for 4, 8, 16 and an uneven field of 6 with two byes. Players are shown by username only (kai_9, mia_keeper, jonah_10, lena_wing, sol_forward, tariq_8, omar_cb, ruby_no5, ben_goal, dani_wing); no frame shows a real name, an age or a date of birth.

Vocabulary on screen: public status Scheduled, Postponed, Cancelled, Result in, Final; staff status Scheduled, Postponed, Cancelled, Result entered, Confirmed, Disputed; result types Played and Walkover; an undecided side is a waiting slot written as text ("Winner of match 29", "Group A, 1st"). Times carry the tournament's own zone name. There are no legal-review marks anywhere.

Status chips reuse the shipped Pill component: Scheduled neutral, Postponed and Cancelled outline, Result entered positive (green tint), Confirmed strong (navy), Disputed alert (red dot, dark text). Public web chips use the web chip look of the shipped Players frames: Scheduled grey, Postponed and Cancelled outline, Result in green, Final navy.

## 2. Node ids

Labels run 1a to 18g. Frames of one label are desktop and mobile (or narrow) twins unless the table says otherwise.

### Item 1: Coordinator shell and the Staff pages (superadmin) (5 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7843:177373` | 1a | Admin Tournaments / Coordinator — Landing, Desktop | 1440 x 1184 |
| `7843:177478` | 1a | Admin Tournaments / Coordinator — Landing, Narrow | 640 x 921 |
| `7843:180141` | 1b | Admin Tournaments / Staff — Roles list, Tournament coordinator chip | 1440 x 1184 |
| `7843:180402` | 1c | Admin Tournaments / Staff — Add role, role picker open | 1440 x 1184 |
| `7843:180579` | 1d | Admin Tournaments / Staff — Edit role, role picker open | 1440 x 1184 |

### Item 2: Tournament, Matches tab (7 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7843:181083` | 2a | Admin Tournaments / Matches — Populated | 1440 x 1393 |
| `7843:181382` | 2b | Admin Tournaments / Matches — Disputed filter | 1440 x 1184 |
| `7843:181510` | 2c | Admin Tournaments / Matches — Empty | 1440 x 1184 |
| `7843:181574` | 2d | Admin Tournaments / Matches — Loading | 1440 x 1184 |
| `7843:181723` | 2e | Admin Tournaments / Matches — Error | 1440 x 1184 |
| `7843:181784` | 2a | Admin Tournaments / Matches — Populated, Narrow | 640 x 1240 |
| `7843:181901` | 2c | Admin Tournaments / Matches — Empty, Narrow | 640 x 648 |

### Item 3: Generate fixtures (9 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7843:181947` | 3a | Admin Tournaments / Generate fixtures — Ready | 1440 x 1184 |
| `7843:182056` | 3b | Admin Tournaments / Generate fixtures — Preview, 20 teams in 6 groups | 1440 x 1551 |
| `7843:182238` | 3c | Admin Tournaments / Generate fixtures — Preview, 5 teams with byes, 5 rounds | 1440 x 1444 |
| `7843:182368` | 3d | Admin Tournaments / Generate fixtures — Success | 1440 x 1184 |
| `7843:182478` | 3e | Admin Tournaments / Generate fixtures — Replace confirmation | 1440 x 1184 |
| `7843:182603` | 3f | Admin Tournaments / Generate fixtures — Refused, fewer than 2 teams | 1440 x 1184 |
| `7843:182699` | 3f | Admin Tournaments / Generate fixtures — Refused, results exist | 1440 x 1184 |
| `7843:182807` | 3f | Admin Tournaments / Generate fixtures — Refused, settings invalid | 1440 x 1184 |
| `7843:182915` | 3a | Admin Tournaments / Generate fixtures — Ready, Narrow | 640 x 930 |

### Item 4: Schedule (3 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7844:178957` | 4a | Admin Tournaments / Schedule — Preview | 1440 x 1261 |
| `7844:179123` | 4b | Admin Tournaments / Schedule — Some matches could not be placed | 1440 x 1329 |
| `7844:179292` | 4c | Admin Tournaments / Schedule — Applied | 1440 x 1184 |

### Item 5: Add or edit a match (5 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7844:179386` | 5a | Admin Tournaments / Match — Add a match | 1440 x 1184 |
| `7844:179509` | 5b | Admin Tournaments / Match — Edit a match, waiting slots | 1440 x 1199 |
| `7844:179644` | 5c | Admin Tournaments / Match — Postpone dialog | 1440 x 1199 |
| `7844:179798` | 5d | Admin Tournaments / Match — Cancel dialog | 1440 x 1199 |
| `7844:179952` | 5e | Admin Tournaments / Match — Reschedule dialog | 1440 x 1199 |

### Item 6: Enter a result (15 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7845:179213` | 6a | Admin Tournaments / Result — Enter, empty | 1440 x 1184 |
| `7845:179306` | 6b | Admin Tournaments / Result — Enter, filled with scorers and check | 1440 x 1615 |
| `7846:179274` | 6c | Admin Tournaments / Result — Enter, knockout level, penalties | 1440 x 1469 |
| `7846:179425` | 6d | Admin Tournaments / Result — Enter, walkover | 1440 x 1184 |
| `7846:180103` | 6e | Admin Tournaments / Result — Saved | 1440 x 1184 |
| `7846:179498` | 6f | Admin Tournaments / Result — Error, invalid score | 1440 x 1195 |
| `7846:179594` | 6g | Admin Tournaments / Result — Error, goals above the score | 1440 x 1459 |
| `7846:179776` | 6h | Admin Tournaments / Result — Error, penalties missing | 1440 x 1353 |
| `7846:179894` | 6i | Admin Tournaments / Result — Error, match changed (409) | 1440 x 1468 |
| `7846:180050` | 6j | Admin Tournaments / Result — Error, no access | 1440 x 1184 |
| `7846:180164` | 6a | Admin Tournaments / Result — Enter, empty, Narrow | 640 x 1158 |
| `7846:180246` | 6b | Admin Tournaments / Result — Enter, filled, Narrow | 640 x 1902 |
| `7846:180394` | 6c | Admin Tournaments / Result — Enter, knockout penalties, Narrow | 640 x 1344 |
| `7846:180667` | 6e | Admin Tournaments / Result — Saved, Narrow | 640 x 935 |
| `7846:180492` | 6g | Admin Tournaments / Result — Error, goals above the score, Narrow | 640 x 2178 |

### Item 7: Correct a result and confirm (7 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7848:179551` | 7a | Admin Tournaments / Result — Saved, Correct or Confirm | 1440 x 1184 |
| `7848:179630` | 7b | Admin Tournaments / Result — Correct | 1440 x 1491 |
| `7848:179807` | 7c | Admin Tournaments / Result — Confirm dialog | 1440 x 1184 |
| `7848:179895` | 7d | Admin Tournaments / Result — Confirmed | 1440 x 1184 |
| `7848:179971` | 7e | Admin Tournaments / Result — Saved, Correct or Confirm, Narrow | 640 x 948 |
| `7848:180039` | 7f | Admin Tournaments / Result — Correct, Narrow | 640 x 2210 |
| `7848:180209` | 7g | Admin Tournaments / Result — Confirmed, Narrow | 640 x 953 |

### Item 8: Disputed, resolve, reopen (7 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7848:180274` | 8a | Admin Tournaments / Result — Disputed, keep | 1440 x 1553 |
| `7848:180375` | 8b | Admin Tournaments / Result — Disputed, correct | 1440 x 1663 |
| `7848:180489` | 8c | Admin Tournaments / Result — Dispute resolved | 1440 x 1184 |
| `7848:180561` | 8d | Admin Tournaments / Result — Disputed, Narrow | 640 x 1596 |
| `7848:180651` | 8e | Admin Tournaments / Result — Dispute resolved, Narrow | 640 x 941 |
| `7848:180712` | 8f | Admin Tournaments / Result — Reopen (superadmin) | 1440 x 1184 |
| `7848:180890` | 8g | Admin Tournaments / Result — Reopen, later match depends (superadmin) | 1440 x 1184 |

### Item 9: Standings (staff) (5 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7851:180030` | 9a | Admin Tournaments / Standings — Area with 3 teams | 1440 x 1184 |
| `7851:180211` | 9b | Admin Tournaments / Standings — Six groups | 1440 x 1959 |
| `7851:181031` | 9c | Admin Tournaments / Standings — Tie unresolved | 1440 x 1341 |
| `7851:181520` | 9d | Admin Tournaments / Standings — Set order dialog | 1440 x 1184 |
| `7851:181852` | 9e | Admin Tournaments / Standings — Group, Narrow | 640 x 788 |

### Item 10: Progression (6 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7852:180153` | 10a | Admin Tournaments / Progression — Preview | 1440 x 1388 |
| `7852:180504` | 10b | Admin Tournaments / Progression — Blocked | 1440 x 1224 |
| `7852:180383` | 10c | Admin Tournaments / Progression — Apply confirmation | 1440 x 1184 |
| `7852:180624` | 10d | Admin Tournaments / Progression — Applied | 1440 x 1184 |
| `7852:180736` | 10e | Admin Tournaments / Progression — Preview, Narrow | 640 x 1242 |
| `7852:180877` | 10f | Admin Tournaments / Progression — Blocked, Narrow | 640 x 740 |

### Item 11: Stage settings (superadmin) (3 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7853:180293` | 11a | Admin Tournaments / Stage settings — Group stage (editable) | 1440 x 1828 |
| `7853:180577` | 11b | Admin Tournaments / Stage settings — Knockout (editable) | 1440 x 1184 |
| `7853:180804` | 11c | Admin Tournaments / Stage settings — Locked, fixtures exist | 1440 x 1789 |

### Item 12: Tournament settings (superadmin) (3 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7853:181086` | 12a | Admin Tournaments / Tournament settings — Values set | 1440 x 1217 |
| `7853:181274` | 12b | Admin Tournaments / Tournament settings — Off states | 1440 x 1217 |
| `7853:181462` | 12c | Admin Tournaments / Tournament settings — Error | 1440 x 1245 |

### Item 13: Manager: Fixtures (4 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7856:181036` | 13a | Tournaments / Manager — Fixtures / Desktop | 1440 x 785 |
| `7856:181350` | 13a | Tournaments / Manager — Fixtures / Mobile | 390 x 967 |
| `7856:181214` | 13b | Tournaments / Manager — Fixtures, empty / Desktop | 1440 x 566 |
| `7856:181430` | 13b | Tournaments / Manager — Fixtures, empty / Mobile | 390 x 582 |

### Item 14: Manager: Team sheet (8 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7856:181477` | 14a | Tournaments / Manager — Team sheet / Desktop | 1440 x 1006 |
| `7856:182274` | 14a | Tournaments / Manager — Team sheet / Mobile | 390 x 1022 |
| `7856:181674` | 14b | Tournaments / Manager — Team sheet, player withdrawn / Desktop | 1440 x 1005 |
| `7856:182382` | 14b | Tournaments / Manager — Team sheet, player withdrawn / Mobile | 390 x 1051 |
| `7856:181872` | 14c | Tournaments / Manager — Team sheet, over the limit / Desktop | 1440 x 1092 |
| `7856:182491` | 14c | Tournaments / Manager — Team sheet, over the limit / Mobile | 390 x 1108 |
| `7856:182081` | 14d | Tournaments / Manager — Team sheet, closed / Desktop | 1440 x 1002 |
| `7856:182611` | 14d | Tournaments / Manager — Team sheet, closed / Mobile | 390 x 1002 |

### Item 15: Manager: Result and dispute (10 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7857:181810` | 15a | Tournaments / Manager — Result / Desktop | 1440 x 519 |
| `7857:182484` | 15a | Tournaments / Manager — Result / Mobile | 390 x 554 |
| `7857:181942` | 15b | Tournaments / Manager — Report a problem / Desktop | 1440 x 667 |
| `7857:182529` | 15b | Tournaments / Manager — Report a problem / Mobile | 390 x 685 |
| `7857:182083` | 15c | Tournaments / Manager — Report a problem, note too long / Desktop | 1440 x 637 |
| `7857:182583` | 15c | Tournaments / Manager — Report a problem, note too long / Mobile | 390 x 706 |
| `7857:182225` | 15d | Tournaments / Manager — Report sent / Desktop | 1440 x 474 |
| `7857:182638` | 15d | Tournaments / Manager — Report sent / Mobile | 390 x 508 |
| `7857:182355` | 15e | Tournaments / Manager — Report window closed / Desktop | 1440 x 430 |
| `7857:182681` | 15e | Tournaments / Manager — Report window closed / Mobile | 390 x 457 |

### Item 16: Public: tournament page and match page (16 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7858:182455` | 16a | Tournaments / Public — Fixtures / Desktop | 1440 x 999 |
| `7858:183550` | 16a | Tournaments / Public — Fixtures / Mobile | 390 x 1458 |
| `7858:182687` | 16b | Tournaments / Public — Results / Desktop | 1440 x 710 |
| `7858:183675` | 16b | Tournaments / Public — Results / Mobile | 390 x 985 |
| `7858:182877` | 16c | Tournaments / Public — Fixtures, knockout, waiting slots / Desktop | 1440 x 749 |
| `7858:183767` | 16c | Tournaments / Public — Fixtures, knockout, waiting slots / Mobile | 390 x 1024 |
| `7858:183063` | 16d | Tournaments / Public — Fixtures, empty / Desktop | 1440 x 548 |
| `7858:183855` | 16d | Tournaments / Public — Fixtures, empty / Mobile | 390 x 659 |
| `7858:183206` | 16e | Tournaments / Public — Fixtures, loading / Desktop | 1440 x 909 |
| `7858:183909` | 16e | Tournaments / Public — Fixtures, loading / Mobile | 390 x 1004 |
| `7858:183362` | 16f | Tournaments / Public — Fixtures, other label (County) / Desktop | 1440 x 751 |
| `7858:183976` | 16f | Tournaments / Public — Fixtures, other label (County) / Mobile | 390 x 1010 |
| `7858:184498` | 16g | Tournaments / Public — Match, names shown / Desktop | 1440 x 796 |
| `7858:185964` | 16g | Tournaments / Public — Match, names shown / Mobile | 390 x 935 |
| `7858:184656` | 16h | Tournaments / Public — Match, names off / Desktop | 1440 x 366 |
| `7858:186035` | 16h | Tournaments / Public — Match, names off / Mobile | 390 x 373 |

### Item 17: Public: Tables (4 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7859:183745` | 17a | Tournaments / Public — Tables, six groups / Desktop | 1440 x 2015 |
| `7859:184927` | 17a | Tournaments / Public — Tables, six groups / Mobile | 390 x 2372 |
| `7859:184667` | 17b | Tournaments / Public — Tables, one area of three teams / Desktop | 1440 x 696 |
| `7859:185508` | 17b | Tournaments / Public — Tables, one area of three teams / Mobile | 390 x 822 |

### Item 18: Public: Bracket (7 frames)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7859:185643` | 18a | Tournaments / Public — Bracket, 4 teams / Desktop | 1440 x 739 |
| `7859:185817` | 18b | Tournaments / Public — Bracket, 8 teams / Desktop | 1440 x 959 |
| `7859:186036` | 18c | Tournaments / Public — Bracket, 16 teams / Desktop | 1440 x 1399 |
| `7859:186338` | 18d | Tournaments / Public — Bracket, 6 teams with byes / Desktop | 1440 x 959 |
| `7859:186553` | 18e | Tournaments / Public — Bracket, 8 teams / Mobile | 390 x 1405 |
| `7859:186674` | 18f | Tournaments / Public — Bracket, 16 teams / Mobile | 390 x 2266 |
| `7859:186863` | 18g | Tournaments / Public — Bracket, 6 teams with byes / Mobile | 390 x 1417 |

The component is `7843:177372` "Admin Shell — Tournament coordinator", inside the section (x 4300, y 200).

## 3. What was reused, and what was built new

Reused as they are:

- The shipped Admin Shell (set `6014:12948`), by cloning its Tournaments variant and detaching the clone to make the coordinator shell. The shell keeps its **existing Tournaments nav icon**, so no icon was added and the duplicate-icon spec of TRN-2D3 stays green. The clone drops the other eleven rows, the Settings row, the search field and the Create button; it shows the name, the role chip "Tournament coordinator" and the Log Out button. The superadmin frames (Staff, Reopen, Stage settings, Tournament settings) use the shipped Tournaments shell unchanged.
- The shipped Pill, Button (primary, secondary, tertiary, disabled and loading) and Field components, the dialog and scrim pattern with the `elevation/overlay` effect style, the callout and card patterns of the TRN-2B and TRN-3B admin frames, and the table look of the Admin Entries frame (`7787:169658`).
- The shipped web navbar, desktop `2838:3502` and mobile `5386:6576`, and the look of the Manager Players frames (`7821:169849`, `7821:170090`): the title, "My entries" row, chips with the green APPROVED chip, avatar rows and the text sizes (Inter 34, 18, 15, 13, 12).
- The Sports Hub standings look (`7490:100999`): a card with a bold title, small uppercase column heads, a green-tint row for the places that go through, bold points and a team avatar. The columns are this tournament's own (P, W, D, L, GF, GA, GD, Pts, Form), not the league's. Sports Hub itself was not touched and no tournament frame shows a league widget.
- The Staff list `6909:34859`, Add role `7404:69304` and Edit role `7405:70050` as the model for items 1b to 1d.
- The shipped stage panel of `7806:170613` (Name, Scope, Format) as the first row of the Stage settings frames.

Built new, from tokens only:

- The coordinator shell component (above), the four-tab row on the tournament page (Entries, Stages, Areas, Matches) plus a fifth tab, **Standings**. The brief asked for Matches beside Entries, Stages and Areas; Standings and Progression needed a home, so Standings is a fifth tab and Progression opens from its button. The tab row was drawn to the look of `TournamentTabs` in `apps/admin/src/pages/tournaments/tournamentShared.tsx`; the Figma file had no tab row to reuse.
- Form chips (W navy, D grey, L outline), radio options, drag-order rows (a "≡" handle and a position number), the narrow admin top bar, bracket match cards with connector lines, the skeleton cards for loading, and the public and manager match rows.
- The manager and public screens for fixtures, team sheets, a result with its report form, a match page and a bracket have no earlier Figma pattern, so they follow the Players frames and the Sports Hub standings card.

## 4. Checks

- **Standing hash checks** (Decision Log #404, item 14), run on page `0:1` after the last frame was drawn and the section was resized and renamed: top-level count 3409 before, 3410 after (the one new section; nothing else was added at top level). Admin id hash 1857274486, Sports Hub id hash `a33a8789`, FNV-1a over the first 3119 ids `4935abe4` and over the first 3311 ids `92b10762`: all unchanged. Phase 2 section (`7775:161943`) still 4260 x 53975 with 166 children. The three variable collections still hold 18, 22 and 7 variables (Soccernity Theme 18, so no variable was added).
- **Existing frames did not move.** No existing node was edited, moved, renamed or deleted by this pass, so there are no `ARCHIVED` backups; the only nodes touched were created in this pass. The phase 3 section (`7820:169720`) is now 4840 x 68700 with 226 children (it was 53831 high with 175 children when this pass started). Another session (TRN-3D2, branch `trn-3d2-tournament-player-followups-figma`) added 51 children to it while this pass ran; none of them is from this pass.
- **Per-100-block counts** were not compared: a `findAll` over the whole page (about 139,000 nodes) failed in the tool ("Unknown error in async plugin code"), and the per-block baseline was not recorded before the pass either (the same gap earlier reports name). The id hashes above are the comparison.
- **Contrast**: every text node in the 124 frames was checked against its effective background (alpha-composited). Nothing is below 4.5:1 (3:1 at 18px and up) except the labels of **disabled** buttons: 4.35:1 on "Preview" (Generate fixtures, refused states) and "Save result" (invalid score), and 4.17:1 on "Apply progression" (Progression, blocked). Those are the shipped disabled variant of the button (WCAG exempts disabled controls) and were left as shipped. No white text sits on the alert red; the alert red is used only for the dot, the bar and the error underline.
- **Overflow and clipping**: every text node was compared with its frame and with each clipping ancestor. Clipped or overflowing texts found during the pass were fixed (the penalties helper on the narrow frames, empty-state lines on mobile, the over-long note box, the withdrawn-player row on mobile, the mobile page titles and match meta lines); the final scan finds none.
- **Names and duplicates**: every frame and layer carries a proper name ("Admin Tournaments / Result — Disputed, keep", "Tournaments / Public — Bracket, 6 teams with byes / Mobile"); no two frames in a column share a name; the temporary builder text nodes `_lib`, `_lib2` and `_lib3` were deleted before finishing.
- **Looked at**: about 35 of the 124 frames were opened as screenshots (coordinator landing, Staff, Matches, Generate fixtures, Schedule, Match, Enter a result, Disputed and Reopen, Standings, Progression, Stage settings, Tournament settings, manager Fixtures, Team sheet and Report, public Fixtures, Tables and Bracket). The rest were checked by the scans above only.
- The section is named `TOURNAMENT (phase 4)` (the suffix "IN PROGRESS" it carried while open was removed when the last frame was finished). "Ready for dev" cannot be set through the plugin API, so no frame is marked in Figma's dev mode.

## 5. What could not be matched, and choices to check

1. **No narrow Admin Shell exists** in the file. The narrow frames (640 wide) are content only under a drawn top bar (logo, Log Out, name, role chip, one Tournaments button); this is the same gap TRN-3D2 names. The superadmin pages (Staff, Reopen, Stage settings, Tournament settings) have no narrow frame for the same reason.
2. **The role descriptions** in the Staff pickers were all written by this pass, because the shipped Add role and Edit role frames show none. The coordinator line is "Can enter results and manage fixtures. No other access."; the other three were written from the role names and are **not checked against what those roles can do in code**. TRN-4D must check all four against the permissions before they ship.
3. **Tabs.** A fifth tab (Standings) was added beyond the brief, and Progression has no tab (see section 3). If TRN-4D prefers a sixth tab or a sub-page, only the tab row changes.
4. **Dispute and the public vocabulary.** "Disputed" is a staff status only. The manager sees "Result in" while a dispute is open and, after reporting, the line "Your report has been sent. The result stays as it is until the organisers have looked at it."
5. **Sample data is not one story.** Central is drawn with Park End FC, Red Lane Athletic and Eastfield Wanderers in the admin and manager frames; the shipped Manager Players frame (TRN-3B) says "Millside United · Area: Central", which is a North team here. The staff standings group B (9b) and the public group B (17a) use different numbers (17a has a shared third place and matches the progression frame 10a). Names, scores and dates are samples.
6. **The coordinator landing** shows the one line "You can enter results and manage fixtures." and the Tournaments button; nothing else. A coordinator opening a tournament sees the same tournament page as the superadmin, with the tabs above; whether Entries and Areas are read-only for a coordinator was not stated and is not drawn.
7. **Not drawn**, because the brief did not list them: an empty Standings state, a narrow tie-unresolved state, a postponed or cancelled public match page, the public match page for a scheduled match with no result, a tablet width, and Dark mode. Fills and strokes are variable-bound, so Dark should follow, but no frame was checked in Dark.
8. **Seed field.** "Use a previous seed" is drawn as a text button beside the seed field; the brief did not say whether it opens a list. TRN-4D can choose.
9. **Tie-break names.** The tie-break list shows plain names (Head-to-head points, Goal difference, Goals scored, Fewest goals conceded) and says points always come first and that staff set the order by hand if teams are still level. The API's codes are not yet known; TRN-4D maps them.
10. **Dispute window and sheet off states.** The three off states are drawn as radio options: "No limit" (largest sheet), "Until a result is entered" (team sheet closes) and "Managers cannot dispute" or "No limit" (dispute window). Which off state belongs to which setting is this pass's reading of the brief.
11. **Time zone.** The sample zone is Europe/London; the Highland sample uses Europe/Paris to show that the zone name is the tournament's own.

## 6. For TRN-4D

Build from these frames after TRN-4A, TRN-4B, TRN-3D3 and this pull request are merged. Where the API differs from a frame the API wins and the difference goes in the TRN-4D report. Things the frames assume that the API must supply: the staff and public status lists above; `result type`, penalties and scorers on a result; a history of "entered, corrected, confirmed, disputed, resolved" events with times but no coordinator names; the tournament time zone name; the dispute window in hours and the time left; the largest team sheet and the closing minutes; the best-runners-up count and qualifiers per group or area; the tie-break order; and waiting-slot text for undecided sides.
