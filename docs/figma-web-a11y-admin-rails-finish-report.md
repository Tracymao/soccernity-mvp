# Figma: Accessibility, admin dialogs, opt-out, Bants, Create article images (A20-B)

Branch `figma/a11y-admin-rails-finish`. Decision Log #902, register Section 443 (`main` held #901 / Section 442 when I fetched it, at merge `ab0e5a1`, PR 1273; the Dev numbers I saw on `main` were #899, #900 and #901). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-11. Not merged; PR into `main` only.

**Target not fully met (first paragraph, as asked).** `rule only 0`, but `not reached 1`: `8094:255026` (Community narrow) could not be compared, because the only Dev shot (`community-narrow-820`) is the 820 wide layout, and the code's own breakpoints (`CommunityPage.css`: 1279 / 1079 / 820) make 820 a different layout (single column, no rails, collapsed navbar) from the frame's 1080 to 1279 range. No Dev shot exists at 1080 to 1279, so the frame is untouched. This is a failure of the Dev shot list, not of the frame: the code has the 1080 to 1279 state and the INDEX does not show it. The same kind of gap is listed below for 3 Create article Images states, the Bants mobile filter panel and the 390 Accessibility frame; those 5 are `measured` (copy against the code, nothing restyled from a shot).

Counts line: `states in scope 20; opened both 13; measured 6; rule only 0; not reached 1; frames changed 15; frames drawn 0; layers archived 1`

(The prompt said 19 states; the list has 20 frame ids. The 20 are counted.)

## Ledger

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| settings-accessibility-both-off | 1280 / none | `6304:15181` | opened both | no change (every string equals `AccessibilityPage.tsx`; panel 660 x 462 at the same offsets, rows 94 / 94 / 114, toggle 44 x 24) |
| settings-accessibility-reduce-motion-on | 1280 / none | `8117:252676` / `8117:252868` | desktop opened both; mobile measured | desktop no change (green track, navy knob with check, zoomed Dev toggle against the frame's toggle); mobile: INDEX has 1280 only, but the code has the 390 view (a Dev gap); strings and toggle state read by script, no change |
| admin-deactivate-removing | 1280 / none | `6991:56752` | opened both | changed (below) |
| admin-deactivate-error | 1280 / none | `6991:56951` | opened both | changed |
| admin-deactivate-blocked-own | 1280 / none | `6991:57150` | opened both | changed |
| admin-deactivate-blocked-last-super-admin | 1280 / none | `6991:57349` | opened both | changed |
| admin-deactivate-done | 1280 / none | `6991:57548` | opened both | changed |
| opt-out-done | 1280 / 390 | `8046:247415` / `8046:247535` | opened both | changed (below) |
| community-narrow-820 | 820 only | `8094:255026` (1200 wide, range 1080 to 1279) | not reached | different width and layout; untouched (see first paragraph) |
| bants-post-page | 1280 / 390 | `2256:11081` / `5651:8253` | opened both | changed, desktop restyled, mobile redrawn |
| bants (filter panel, mobile) | none | `5803:8876` | measured | no Dev shot: the code has it (`BanterFilterForm.tsx`) and the INDEX does not show it. Strings equal the code; untouched |
| admin-article-images-three-placed | 1280 / none | `8042:248074` | opened both | changed |
| admin-article-images-three-placed (five of five) | none (closest: three-placed) | `8042:248462` | measured | no Dev shot of five rows; changed by script |
| admin-article-images-uploading | 1280 / none | `8042:247357` | opened both | changed |
| admin-article-images-no-rows | 1280 / none | no frame draws it | code only | not drawn: the Dev no-rows state is the base of `8042:247357` without the upload row |
| Upload error (50 MB) | none | `8042:247715` | measured | code has it, INDEX does not show it; copy fixed from `ArticleImagesEditor.tsx` |
| Library picker | none | `8042:248896` | measured | code has it, INDEX does not show it; no change |
| Library load error | none | `8042:249275` | measured | code has it, INDEX does not show it; no change |

All states are 1280 or 390 shots from `docs/screens/web-states-sweep-3/`. Opened: `settings-accessibility-both-off-after-1280`, `settings-accessibility-reduce-motion-on-after-1280`, `admin-deactivate-removing/-error/-blocked-own/-blocked-last-super-admin/-done-after-1280`, `opt-out-done-after-1280` and `-390`, `community-narrow-820-after-820`, `bants-post-page-after-1280` and `-390`, `bants-room-after-390`, `bants-no-results-after-390`, `admin-article-images-three-placed/-uploading/-no-rows-after-1280`.

## Frames restyled (ids kept)

- **Roles dialogs** `6991:56752`, `6991:56951`, `6991:57150`, `6991:57349`, `6991:57548`. Matching: `-removing` = Deactivate confirm while the PATCH is held (title "Deactivate this account?", button "Deactivating…"); `-error` = Couldn't deactivate the account; `-blocked-own` = You can't deactivate your own account; `-blocked-last-super-admin` = This is the last active super admin; `-done` = the banner and dimmed row, no dialog. None is the permanent "Remove staff account" confirm (A17-D). The dialog wording already carried A18's rename. Changes: (a) frame names and 29 layer names "Remove account / Remove this account? / Couldn't remove / You can't remove" renamed to Deactivate (frame, button and dialog layer names); (b) the note under the heading "Reassigning a role takes effect the next time that admin signs in. An already-active session keeps its current permissions until it refreshes. Demoting the last active superadmin is rejected, since there would then be no way to promote anyone back." replaced by the code's "A role change applies at the person's next sign-in. An already-active session keeps its current permissions until it refreshes. Only a super admin can create, change or deactivate an admin or super admin account. Demoting the last active superadmin is rejected, since there would then be no way to promote anyone back." (ids `7403:69360`, `69478`, `69596`, `69712`, `69828`); (c) role pill and sidebar role text "Superadmin" to "Super admin" (`7403:69373`, `69491`, `69609`, `69725`, `69846` and the shell instance text in each frame).
- **Opt-out Done** `8046:247415` (card y 150 to 154, height 224 to 226, text at card + 25; the page is 90 + 64 down) and `8046:247535` (card padding 24 to 20, height 200 to 194, text at 21, width 300).
- **Bants post page** `2256:11081`: page 796 to 780 wide (x 330), y 116 to 122, back control 44 x 44, title row centre 134 to 144, card top 168 to 182; Room line gap 24 above and below; Actions top padding 10 to 12; Comments top padding 12 to 16 and spacing 12; comment Report row 40 to 32 and aligned with the user name (was indented 8); Follow text 12 to 13, padding 16; Reply padding 17; new "Report link" `8143:1124` beside Follow (the code shows Report on the post header); like glyph ♥ to ♡ (not-liked state, code). Navbar left as is. **`5651:8253`** (name "Post Page with Comments — Mobile"): its old content was a room thread with a "Join room" button the code does not ship; the post page at 390 is the Dev `bants-post-page-after-390`, so the layer holding the old design is hidden in `8145:1124` ("ARCHIVED — pre-post-page layers (thread with Join room)", moved to y 1244 = height + 400) and the post page is redrawn in place (`8145:1125`, 326 wide, x 32, y 96; card padding 16; text from the Dev fixture: ade_b, "Who is playing left back on Sunday?", 3 likes, 1 comment, kemi_gk "Tolu, as always."; new "Report link" `8145:1139`). Frame height 689 to 844, fill white. Card top 156 and bottom 548 against Dev 157 and 547.
- **Create article images** `8042:248074`, `8042:248462`, `8042:247357`, `8042:247715`, `8042:248896`, `8042:249275`: shell "Superadmin" to "Super admin" (6); "Uploading under-12s-shirts.jpg..." to "…" (`8042:247586`); upload error "That file is too large for the Media library." to the code's "That image is larger than 50 MB. Choose a smaller one." (`8042:247941`); the Article body of the two frames with a placed image 1 now holds `[[image:1]]` (`8042:248087`, `8042:248475`), as the code's Insert in text does.

## Archived

`8145:1124` (above). Nothing else. No frame was archived.

## New frames

None. Created layers: `8143:1124`, `8145:1139` (Report link), `8145:1125` (Post page clone in `5651:8253`).

## Older-name pairs resolved

None in this family.

## Figma only (open: is this a feature?)

- `5651:8253` old content, now archived in `8145:1124`: a Bants room thread with a green "Join room" button, "12k Replies · 30k Views", a reply box and a COMMENTS list. The code has no Join room and no view counts on a post. Archived instead of left, because the frame is the only one for the mobile post page and the founder's rule is to redraw it (founder, #902).
- `8042:248074` and `8042:248462`: sample alt text and caption texts, and flat numbered squares instead of image thumbnails. Placeholders, not features.

## Code only (not drawn)

- `admin-article-images-no-rows` (the plain Images block with 0 of 5 and two buttons; no frame draws exactly that).
- The 820 wide Community feed (`community-narrow-820`): single column, no rails, collapsed navbar with search, messages and "SO" initials; the Mobile Home Feed frames draw the same layout at 390.
- Interaction shots are not drawn: none in this family.

## Copy fixes (frame, old, new)

Listed above: 5 Roles note texts, 5 Roles role pills, 6 article-image shell role texts ("Superadmin" to "Super admin"), `8042:247586`, `8042:247941`, the 3 `2256:11081` / `5651:8253` strings (like glyph, fixture text); the opt-out strings already equal the code.

## Standing check

Before: hash 3527024778, queue `5794:8710` 1100 x 620, top-level count 4453. After (taken after the last family, Create article images, with every frame touched): hash 3527024778, queue 1100 x 620, top-level count 4453. The hash and the count did not move; no other session moved frames during this pass.

Scripted checks over the 19 frames touched: no text under 12 px; no text outside its frame (one, the comment line in `5651:8253`, was 714 wide from the clone and was set to fill; it now reads 0); overlaps: 0 except the 17 known dialog-on-dimmed-page overlaps in the four Roles dialog frames (page pills and rows under the dialog). Premium rail check: no selected rail row with a solid navy fill (the Accessibility rail row is green tint 12 % with the 3 px bar: ok); zero stale.

## Not matched or not checked

- `8094:255026` is untouched (no Dev shot at its width).
- Shared navbar instance (all frames): the Dev search field at 1280 is about 240 wide with the icons and "SO" initials, the frames' navbar has a 342 wide search and a photo avatar. The navbar is a shared component outside this list.
- Roles list behind the dialogs: the Dev list also shows a "Daily point caps" link left of Add Role and a "Send password reset link" button on rows that allow it (TRN-4O3). Neither is in the Roles frames; those belong to the Roles list family, listed code only here.
- The sample data differ from the Dev fixtures (names, counts); layout was matched, not the fixture data (except `5651:8253`, which follows the fixture).
- Create article: the Category select's chevron is a native select glyph in the code ("⌄" at the far right) and a small "v" in the frames; not changed.
- Dev shots missing for states the code has (a Dev gap, failure of the shot list): Accessibility at 390; Create article Images upload error, library picker, library load error; Bants mobile filter panel; Community 1080 to 1279.
