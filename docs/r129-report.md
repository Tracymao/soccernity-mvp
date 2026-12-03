# R129: Figma sync, the admin search helper line in the Admin Shell

Follow-up to R125 (its "Code observations" item 5) and R127. Branch `figma/shell-search-helper`, from `origin/main` `de2b99e`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The repo change is docs only; no code or tests changed and no tests were run.

The code stays as it is: every admin page shows a helper line under the search bar (`AdminSearchBar.tsx`, `AdminSearchBar.css`, `AdminPageHeader.css`). The Figma Admin Shell now draws it. R127 (PR #1072) and R128 (PR #1073) were already merged and no other pull request was open.

## Result

**Δ = 40px**, measured by setting the helper text box to the bar's width (740) and reading its height: 32px (two lines at 12px / 16px), plus the 8px gap. The code's header block then has 32px below it, so the content starts 40px lower than before in every frame.

- **288 live admin frames** now show the helper exactly once. 284 had their content moved down 40px; the other 4 are dialog frames that draw only a page title behind the scrim (Talents publish, pull and discard dialogs, and End week).
- **104 frames were extended**: 95 by exactly 40px, and 9 floor frames (1184 high) by less, only as far as their moved content needed (list below). The Admin Shell instance in each frame was extended to the same height.
- **14 frames drew their own helper copy** (the Search family). The copy is hidden, not deleted.
- **2 annotation groups moved** on the canvas because an extended frame ran into them (see Checks 4).
- No frame was moved, renamed or resized apart from the height changes above. No new styles, variables or hardcoded colours.

### By family

| Family | Live frames | Extended |
| --- | --- | --- |
| Dashboard | 4 | 0 |
| Articles | 9 | 2 |
| Users | 39 | 15 |
| Moderation (reports, queue, media review, illegal imagery, enquiries) | 107 | 54 |
| Categories | 2 | 0 |
| Contest | 17 | 9 |
| Competitions | 0 | 0 |
| Media | 4 | 0 |
| Settings | 28 | 9 |
| Activity | 8 | 0 |
| Username reviews | 15 | 0 |
| Talents | 19 | 9 |
| Search | 14 | 1 |
| Profile | 22 | 5 |
| **Total** | **288** | **104** |

Search and Profile both use the `Active=None` variant; they are split by frame name. Competitions has the shell variant but no live frame (its instances are in ARCHIVED frames).

The 9 floor frames that grew by less than 40px: `6644:22559` (1184 to 1220), `6921:36281` (1217), `7073:63765`, `7073:63941`, `7073:64117`, `7073:64293` (1219 each), `7099:67843` (1203), `7101:68108` (1207), `7122:70459` (1185, one pixel).

## Shell

The helper is a text layer named `Admin Search Helper`, added to all 13 variants of the `Admin Shell` set (`6014:12948`) at x 302, y 234, width 740, auto height (32). It is a clone of the existing Search-family helper, so it uses the `Admin/Helper` text style (Inter Regular 12 / 16) and the `color/text/secondary` variable (`VariableID:5096:9`) with the same bound fill. Text left aligned. The text equals `SEARCH_HELPER` in the code, character for character, in all 13 variants.

- The `Admin Search Bar` component (`6926:35951`), its four states and "Frame 5768" were not touched.
- The layer sits at the top level of each variant, next to "Frame 5768", not inside it. In 57 live frames the shell's search row is deleted or emptied and a loose `Admin Search Bar` instance is drawn instead (the Search frames and the Report Detail family); a helper inside the row would not appear there. **If a frame ever hides the search row, the `Admin Search Helper` layer has to be hidden too.** No live frame does: all 288 draw a bar.
- The component set did not change size (19,920 by 1,224).
- The helper layer also shows in the shell instances inside ARCHIVED frames, because it is on the component. Those frames were not edited.

## Frames that already drew their own helper

Found by searching every text layer on the page for the sentence (89,099 text layers). 16 hits: 14 in live frames, 2 in ARCHIVED frames (`6938:38451`, `6938:38813`, left alone).

| Frames | What was there | What was done |
| --- | --- | --- |
| `6927:35930`, `6927:36077`, `6927:36374`, `6927:36526`, `6927:36648` (Search 1, 2, 4, 5, 6) | Own "Helper" text, 776 wide, one line, y 234 | Own copy hidden; the shell's copy shows |
| `6928:36566`, `6928:36772`, `6928:37148`, `6928:37372`, `6928:37497`, `6928:37621` (Search 7 to 12) | Same | Same |
| `6947:41433`, `6947:41607` (B-284 results) | Same | Same |
| `6927:36225` (Search 3, With text) | Own copy with " Press Enter to search." (153 characters) | Own copy hidden; the shell's copy in this instance has its text overridden to the same 153 characters. Still two lines (32). |

The old copies were 776 wide and fitted on one line; at the code's 740 the sentence wraps to two, so the new line is 16px taller than the old one.

### The "With text" suffix

Only `6927:36225` (Search 3) draws a typed, unsubmitted state, so it is the only frame with the suffix. The results frames show the query that was searched, so the typed text equals the query and the code adds nothing. Idle, Focused and Submitting do not have it. No other frame needed it.

## Content shift

Direct children below the search row (top at or below y 226, visible, not the shell, not a loose bar, not a scrim or dialog) moved down 40px. Every shifted child moved by exactly 40 (checked in the script for each frame). Frames at the 1184 floor were extended only when the moved content plus the 45px bottom margin that most content-driven frames carry no longer fitted; frames above 1184 are content-driven and grew by 40.

- **Search frames:** content moved the full 40 (258 to 298), the same as every other frame, which gives the code's 32px gap under the header block. Before, the frame's own helper sat inside that 32px gap with 8px to the content. If you want the old 8px under the helper instead, those 14 frames would sit 16px higher; say so and it is a one-line change.
- **Dialog and scrim frames:** the scrim and dialog stayed where they are. In the 15 frames that were extended, the scrim was made 40px taller so it still covers the frame (`6672:27278`, `6672:27349`, `6672:27420`, `6908:34407`, `6921:34878`, `6921:35065`, `6921:35655`, `6921:35894`, `7042:61845`, `7044:62187`, `7044:62269`, `7044:62352`, `7045:63231`, `7045:63341`, `7045:63452`). No dialog collides with the moved background.
- **8 frames whose content sits in one container that starts above the search row** (`5794:8635`, `6947:40930`, `6647:24318`, `6647:24566`, `6647:24833`, `6647:25103`, `6647:25320`, `7051:63458`): a plain shift would have moved nothing. In the 6 that use a "Spacer — clears Admin search bar" frame, the spacer went from 117 to 157, which pushes the rest down 40 (in `7051:63458` the open filter menu moved 40 as well). In the 2 queue frames with absolute children, the tabs inside "Top Row" and everything below moved 40 and "Top Row" grew 40. These frames stay at 1184.

## Checks

1. **Count of frames changed:** 288 frames carry the helper; 284 shifted; 104 extended; 15 scrims extended; 14 own helpers hidden; 5 annotation nodes moved. Families are in the table above.
2. **Screenshots, 34 frames, none committed, compared with the code strings and layout:** Dashboard `6990:56075`; Articles `123:56`, `7122:69271` (form); Categories `128:488` (list), `138:93`; Users `917:218`, `6921:35255`, `7045:63231` (dialog); Moderation `5794:8635`, `6647:24318`, `5796:8635`, `7045:62777`, `7051:63458`, `6851:29675`, `7092:67168` (dialog), `7115:68271`, `7080:65854`; Contest `6644:22559`, `6646:22745`, `6643:21602`; Media `361:553`; Activity `6939:39109`; Settings `6902:33532`, `7405:70213`; Username reviews `6955:42228`, `6955:44021` (dialog); Talents `7501:101776`, `7501:103519` (dialog); Profile `7408:70980`, `7073:63765`; Search `6928:36566`, `6927:36225` (With text), `6947:41433`, `6928:36772`. In each the helper appears once, below the bar, two lines, and the content starts 40px lower. Competitions has no live frame. Nothing was checked in a running browser.
3. **Fingerprints.** For each frame a hash of every layer outside the shell (id, type, name, position, size, visibility, opacity, text, fills, strokes), leaving out the direct children's y, the frame height, the loose bars and the frame's own helper. It was taken immediately before and after each frame's edit, in the same call, not as a separate pass over all frames first.
   - Identical before and after in 265 frames.
   - Different in the 15 scrim frames, because the scrim height changed with the frame (checked afterwards: each scrim is 0,0 and as tall as its frame).
   - The 8 container frames were not hashed; their before and after positions were listed instead (as described under Content shift).
   - The shell instance height equals the frame height in all 288.
4. **Overlaps.**
   - Between direct children (shell excluded): 0 new. Two legacy frames, `123:56` and `917:218`, already stack a card rectangle behind its table rows (17 and 15 pairs); the pairs are the same before and after.
   - The helper's box (302 to 1042, 234 to 266) against every visible child: 0 in all 288.
   - Changed frames overlapping other top-level nodes: 22 frames overlapped other nodes before this pass and still do, 0 new pairs (list under "Found but not changed"). Two extended frames ran into annotation nodes: `6644:22559` into `6650:25187` (NOTE — Overview — running) and `7045:62777` into the two labels `7046:63426` and `7046:63440`. Handled by moving the note down 36 and the label and frame group (`7046:63413`, `7046:63426`, `7046:63427`, `7046:63440`) down 40, which keeps their original gaps (24 and 6). There was free space below both.
5. **Baseline.** See below.
6. **Sidebar.** All 13 variants have the same nav list in the same order: Dashboard, Articles, Users, Moderation, Username reviews, Categories, Contest, Talents, Competitions, Media, Activity, with the icons R127 left (Talents `carbon:star-filled`, Media `carbon:image`), and Settings below. I did not take a before snapshot of the sidebar; the only change to the variants was the added layer and "Frame 5745" was not touched, so the evidence is that structure plus the R127 report. In extended frames the sidebar stretches as it did in the earlier content-driven frames (Settings stays at the bottom).

## Baseline

| Reading | Before | After |
| --- | --- | --- |
| Top-level nodes | 2,815 | 2,815 |
| djb2-xor, first 2,027 ids excluding `7230:71662` (ids joined with no separator) | 1857274486 | 1857274486 |
| djb2-xor, first 2,620 ids | 772336350 | 772336350 |
| djb2-xor, first 2,694 ids | 3045821661 | 3045821661 |

No top-level node was added, removed or reordered.

## Found but not changed

1. **22 live frames already overlap other top-level nodes**, unchanged by this pass: `917:218` (Ellipse `917:377`), `361:553`, `5403:7205`, `5403:7327`, `5794:8635` (ARCHIVED frames), the Contest frames `6643:21602`, `6643:21973`, `6644:21820`, `6644:22188`, `6644:22852`, `6646:22745`, `6646:23419`, `6838:29547` (NOTE frames), `6940:38937` and `6940:39127` (ARCHIVED Search frames), `7011:57551`, `7011:57728`, `7027:59180` (Settings and notes frames). Also `6672:28898` sits on top of `6870:30620`, and `6672:29059` on top of `6870:30808`: two pairs of Report Detail and Appeal Review frames at the same position (Legal Hold Active against Bad Faith Hold Active). Extending them made the overlap 40px taller.
2. The flagged-images frames and the Contact Enquiries filter frame (the container frames built with a spacer) draw the page title at y 45; the other admin pages use y 129.
3. Eight Media review "Set aside" frames (`7092:67168` to `7101:68108`) hold a hidden `ARCHIVED Admin Shell` instance ahead of the live one. Not an issue on the canvas, but a script that takes the first shell instance finds the wrong one.
4. `7122:70459` is now 1185 high. That is the 45px margin rule applied to content that ended at 1140; 1184 would also hold the content.
5. The old Search-family helper copies were 776 wide, wider than the code's 740, so they fitted on one line. At 740 the line wraps to two, 16px taller.
6. The Create button ("Show Action Button") still has to be hidden by hand per instance, as R125 noted. Unchanged.
7. In the Search frames the shell's own search row stays empty and a loose bar is drawn on top. Unchanged.
8. The screenshot download host is blocked from this environment, so screenshots were read inline and none are committed.
