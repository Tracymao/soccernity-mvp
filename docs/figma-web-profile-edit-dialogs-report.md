# Figma: Edit profile, Cover photo, Profile picture, Username review, Create profile (A12-D3)

Branch `figma/web-profile-edit-dialogs`. Decision Log #851, register row B-438, Section 380 (the brief said #830 and Section 367; `main` had already given those to R134 and took #831, #832, #833, B-429 to B-431 and Sections 368 to 370 while this ran, so this pass uses the next free numbers (re-numbered again after a later merge of `main`, which had reached #840, B-437 and Section 379)). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The pull request is not merged.

## Counts and what was not reached

`states in scope 75; opened both 0; measured 18; rule only 57; not reached 0; frames changed 57; frames drawn 4; layers archived 108`

**The Dev screenshots were not on `main`** (`docs/screens/web-pages-sweep-account/` did not exist when I started, and still did not when I re-checked at the end), so I worked from the code: `EditProfileModal.tsx/.css`, `ProfileImageControl.tsx/.css`, `CoverCropDialog.tsx/.css`, `UsernameReviewCard.tsx/.css`, `rephrase.css`, plus the values in the brief. That is why `opened both` is 0 and no row is called compared: nothing was opened next to a code screenshot. Every restyled row is `rule only` (I did look at the Figma result by eye for at least one frame per pattern, listed below). `rule only 0` was not reachable without the screenshots. The shipped CSS is also not yet the premium look (36px buttons, 52px fields, Montserrat in the crop dialog, 10px radii); the Dev half will change it. Where the brief and the current CSS differ I followed the brief and the structure and copy of the TSX. **Re-check needed when the Dev half merges**: step 3 of the method (open each state next to its screenshot) was not done.

No tablet (700 to 999 wide) frame exists in these families, so none was restyled or added.

## Standing check

| | Before | After |
|---|---|---|
| Hash (first 2027 top-level ids after removing `7230:71662`, djb2-xor) | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3631 (at the first read; other builders added frames while this ran) | 3717 (4 are mine, the idle frames) |

Text checks over the 51 touched frames (script, hidden layers and `ARCHIVED` holders skipped), before then after:

| Check | Before | After |
|---|---|---|
| Text under 12px | 67 (first survey, 48 frames; 52 of them in the legacy 1440 frame) | 0 |
| Montserrat text (first survey, 48 frames; after: only titles remain) | 439 | titles only (0 non-title) |
| Radius 2 / radius 10 (first survey counts every shape; after counts shapes 6px or larger, the 4px zoom track keeps radius 2) | 7 / 26 | 0 / 0 |
| Green or red text fill | 1 (success line) | 0 |
| Text outside its frame | not measured | 0 |
| Overlapping text | not measured | 0 (the legacy modal is skipped for this one: it is a dialog on a dimmed page) |
| Solid black fills (a paint-cache fault I hit and fixed) | not measured | 0 |

## What I did

1. **Profile Picture and Cover Photo (24 frames).** The card is now the dialog pattern: radius 16, padding 24, `elevation/overlay`. Label Inter 600 16 and it reads "Profile Picture" / "Cover Photo" once an image exists (code `hasLabel`), "Add a ... (Optional)" only with nothing to show. Avatar is a 120px circle on the green 12% tint with Inter 600 32 initials (the old placeholder icon is archived). Cover is 240 x 58 (796:192) beside the text on desktop (card widened 440 to 640 so the row fits, as in the 640 modal) and full width at 83 tall stacked on mobile. Buttons 40 tall, radius 8, navy outline; the Remove button in the confirm state is navy filled; everything else outline (code: only "Choose a picture" and the confirm Remove are primary). Alert rows: 3px `semantic/alert` bar, text navy Inter 600 13. Progress track 180 x 6, green fill; Under review shows the 220 x 4 quiet bar with no text.
2. **Crop dialog (4 frames).** Dialog pattern (radius 16, mobile sheet 16 16 0 0, padding 24, elevation, white page fill as in the code). Title Montserrat 600 20/28, everything else Inter. The crop stage is rescaled to the new inner width (window 796:192, 10% dim bands, grid, handles, hint). Mobile preview slot 342 x 105 (390:120) holds the 796:192 crop scaled to cover, sides trimmed, as the code does. Buttons 40 tall radius 8 (Save and Choose another primary).
3. **Edit Profile modal (page frame `1466:15934`, modal `1466:18196`).** The legacy modal was 1035 wide, absolute, with a large banner and the Update Profile button in the header. The code is a 640 modal: header, cover control, picture control, Full Name (two fields), Username with hint, Email (read only, tint fill, "Change email" link navy with 2px green underline), Phone, Bio, Country (hint), Preferred Club, Date of Birth (read only), Update Profile (48 tall, right aligned), divider, Manage Account rows. Rebuilt in auto layout from those; the 36 legacy layers are in one hidden `ARCHIVED — legacy Edit Profile modal ...` frame. The page behind the modal (navbar, feed, rails) was not touched.
4. **Edit Profile small frames (Flagged, Username, Phone; 6 frames).** Dialog pattern; title Montserrat 600 20/28; labels Inter 600 13/20; fields 48 tall radius 8 with `color/border/field` (flagged keeps the 1.5px alert outline the code draws); hints Inter 12 secondary.
5. **Manage Account and Saving frames (11 frames)** were already on the premium pattern from the S1-B round. Changes: the "reset it if you've forgotten it" link is navy Inter 600 with a 2px green underline; the success line is navy 600 13 on the green 12% tint, radius 8 (its green-tick and bar archived); error lines Inter 600 13 navy.
6. **Username Review card** (inside the 10 Create Profile — Username Review frames that carry buttons): the two buttons are 40 tall, Inter 600 14 (Send request was 43 tall at Inter 16).
7. **Create Profile family (27 frames), check only.** Script over fonts, sizes, radii, controls, shadows, green or red text: all pass. The only change is item 6.
8. **Premium rail check:** none of my frames has a settings rail row (0 found, 0 fixed).

## Every frame restyled (id)

Profile Picture `6799:29324 29340 29356 29371 29386 29402 29418 29433 29448 29463 29478 29492`; Cover Photo `6800:29312 29327 29342 29355 29368 29383 29398 29412 29426 29439 29452 29464`; crop `6812:29354 6812:29396 6826:29317 6826:29358`; Edit Profile `1466:18196` (inside `1466:15934`), `6800:29476 6800:29492 6807:29312 6807:29329 7126:70207 7126:70221 7127:70207 7127:70241 7127:70284 7127:70330 7127:70375 7127:70414 7127:70453 7132:70207 7763:158882 7763:158974 7763:159054`, notes `7128:70207`; Username Review card buttons in `6956:44130 44155 44187 44347 44382 44591 44790 44996 46200 46409`.

## New frames (code only, drawn)

Below the family at y 97030, 100px under the lowest frame, named in the family pattern, each cloned from the "Uploading" frame and changed to the code's idle state (label "Add a ... (Optional)", primary "Choose a picture" / "Choose a cover photo"): `7966:214776` Profile Picture idle desktop, `7966:214794` mobile, `7966:214812` Cover Photo idle desktop, `7966:214829` mobile. No Dev screenshot exists to follow, so they follow `ProfileImageControl.tsx` (`phase === "idle" && !current`).

## Archived

108 layers in 32 hidden `ARCHIVED — web-profile-edit-dialogs restyle` holders (and the legacy modal holder), moved to y + height + 400, nothing deleted. By kind: the closing sentence on every Profile Picture, Cover Photo and crop frame; the placeholder image icons; the "Uploading… 40%" line; the "Under review" / "Approved" pills and their notes; the success bar and tick on `7127:70330`; the 36 legacy modal layers.

## Older-name pairs resolved

None. The families have no older-name duplicates.

## Figma only (archived, for the founder to decide whether to build)

- "Pictures are checked automatically before they appear on your profile. [COPY PENDING LEGAL REVIEW]" (and the cover wording) closing each Profile Picture / Cover Photo / crop frame. The code no longer shows it anywhere (`CoverCropDialog.tsx` header comment, CH-H13: passing checks are silent). Archived with its tag; no tag added.
- "Under review" pill and "Only you can see this picture until it has been checked. [COPY PENDING LEGAL REVIEW]" (Under review), "Approved" pill and "This picture is visible on your profile." (Approved). The code shows only the quiet bar (pending) and Replace / Remove (approved). All frames: avatar and cover, desktop and mobile.
- "Uploading… 40%" under the progress bar. The code shows the file name, the bar and Cancel only.
- The image-add icon inside empty avatar and cover placeholders.
- The green tick and 3px bar on the password success line (code: text only).
- The legacy modal's large banner, 227px avatar circle, and Update Profile button in the header, and the "[COPY PENDING LEGAL REVIEW]" tags on the Country and Date of Birth hints (the code strings carry none).

## Copy fixes

| Frame | Old | New |
|---|---|---|
| `6807:29312`, `6807:29329`, `7126:70207`, `7126:70221` | "... 3–30 letters, numbers or underscores. You can change it once every 30 days (one free correction)." | "... 3 to 30 letters, numbers or underscores. You can change it once every 30 days (one free correction). It can’t be removed." |
| All Profile Picture / Cover Photo frames with an image (Under review, Rejected, Approved, Remove confirm) | label "Add a Profile Picture (Optional)" / "Add a Cover Photo (Optional)" | "Profile Picture" / "Cover Photo" (code `hasLabel`) |
| Under review and Approved frames | pill, note and "Under review" / "Approved" text | removed (quiet bar only; Replace / Remove) |
| Modal `1466:18196` | Update Profile in the header, no Email or Phone fields | per code: Email (read only) with "Change email", Phone with "Optional.", Update Profile at the bottom |
| Modal hints | tags on Country and Date of Birth hints | tags removed (the code has none) |

All other strings in the 51 frames matched the code: the status and error strings, Replace / Remove / Keep, the crop title, lead, zoom ("1.4x", "1x", "3x"), preview captions, the too-small sentence, the Manage Account rows and panels.

## Code screenshots opened and compared

None (not on `main`). Frames I looked at by eye after restyling, pattern by pattern: `6799:29386`, `6799:29492`, `6800:29342`, `6800:29368`, `6800:29383`, `6812:29354`, `6812:29396`, `6800:29476`, `7127:70330`, `1466:18196`, `6956:44170` (card).

## Not matched or not checked

- No state was opened next to a Dev screenshot (see the top). 75 states are `rule only` or `measured`.
- **Code only, not drawn** (listed, as the brief says): uploads-off alert ("Uploads aren’t available right now.", control and disabled Choose / Replace); "Removing…"; the crop "We couldn’t open that image" state and the "We couldn’t crop that image. Try another one." error line; Saving states of Save cover photo; the Edit Profile save error and "Profile updated." success lines, username error lines, "Updating…" on Update Profile; hover, focus, forced and progress shots (listed by name as code only, never drawn).
- Rejected frames show a placeholder tint where the code shows the rejected picture itself (`current.url`); no picture asset in the file to stand in.
- The alert bar on Manage Account error lines is kept; the code's `.edit-profile-error` is text only. The Dev half will decide.
- Titles: the brief says Montserrat 600 20/28; the current CSS title is Inter 600 22 (modal) and Montserrat 600 16 (crop). I followed the brief.
- The 40px inline buttons and 48px fields follow the brief; the current CSS has 36 and 52.
- The page behind the Edit Profile modal (`1466:15934`) still has Montserrat and small text; it belongs to other families.
- Prototype links to the legacy modal layers were not scanned.

## Ledger

| State | Figma frame id | Dev shots (1280 / 390) | how checked | result |
|---|---|---|---|---|
| Profile Picture — Uploading — Desktop | `6799:29324` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Uploading — Mobile | `6799:29340` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Under review — Desktop | `6799:29356` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Under review — Mobile | `6799:29371` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Rejected (reason shown) — Desktop | `6799:29386` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Rejected (reason shown) — Mobile | `6799:29402` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Upload error — Desktop | `6799:29418` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Upload error — Mobile | `6799:29433` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Approved — Desktop | `6799:29448` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Approved — Mobile | `6799:29463` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Remove confirm — Desktop | `6799:29478` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Profile Picture — Remove confirm — Mobile | `6799:29492` | none on `main` | rule only | Restyled; copy fixed (label, closing sentence, pill/note removed per code) |
| Cover Photo — Uploading — Desktop | `6800:29312` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Uploading — Mobile | `6800:29327` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Under review — Desktop | `6800:29342` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Under review — Mobile | `6800:29355` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Rejected (reason shown) — Desktop | `6800:29368` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Rejected (reason shown) — Mobile | `6800:29383` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Upload error — Desktop | `6800:29398` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Upload error — Mobile | `6800:29412` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Approved — Desktop | `6800:29426` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Approved — Mobile | `6800:29439` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Remove confirm — Desktop | `6800:29452` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Remove confirm — Mobile | `6800:29464` | none on `main` | rule only | Restyled; row layout follows code (cover 240 x 58 beside the text on desktop, stacked on mobile) |
| Cover Photo — Crop — Desktop | `6812:29354` | none on `main` | rule only | Restyled |
| Cover Photo — Crop — Mobile | `6812:29396` | none on `main` | rule only | Restyled |
| Cover Photo — Crop — Image too small — Desktop | `6826:29317` | none on `main` | rule only | Restyled |
| Cover Photo — Crop — Image too small — Mobile | `6826:29358` | none on `main` | rule only | Restyled |
| Edit Profile (page frame; modal 1466:18196) | `1466:15934` | none on `main` | rule only | Modal rebuilt in auto layout from EditProfileModal.tsx; legacy layers archived; page behind untouched |
| Edit Profile — Flagged Bio / Preferred Club — Desktop | `6800:29476` | none on `main` | rule only | Restyled |
| Edit Profile — Flagged Bio / Preferred Club — Mobile | `6800:29492` | none on `main` | rule only | Restyled |
| Edit Profile — Username Field — Desktop | `6807:29312` | none on `main` | rule only | Restyled; hint copy fixed |
| Edit Profile — Username Field — Mobile | `6807:29329` | none on `main` | rule only | Restyled; hint copy fixed |
| Edit Profile — Phone Field — Desktop (G5-1) | `7126:70207` | none on `main` | rule only | Restyled; hint copy fixed |
| Edit Profile — Phone Field — Mobile (G5-2) | `7126:70221` | none on `main` | rule only | Restyled; hint copy fixed |
| Edit Profile — Manage Account — Collapsed (G5-3) | `7127:70207` | none on `main` | rule only | Link underline |
| Edit Profile — Change Password — Open (G5-4) | `7127:70241` | none on `main` | rule only | Link underline |
| Edit Profile — Change Password — Mismatch Error (G5-5) | `7127:70284` | none on `main` | rule only | Error line 600 13; link underline |
| Edit Profile — Change Password — Success (G5-6) | `7127:70330` | none on `main` | rule only | Success line: navy on green 12% tint; bar and tick archived; link underline |
| Edit Profile — Deactivate Account — Confirm (G5-7) | `7127:70375` | none on `main` | rule only | Link underline |
| Edit Profile — Delete Account — Confirm (G5-8) | `7127:70414` | none on `main` | rule only | Link underline |
| Edit Profile — Password Required — Error (G5-9) | `7127:70453` | none on `main` | rule only | Error line 600 13; link underline |
| Edit Profile — Change Password — Too short (G5-10) | `7132:70207` | none on `main` | rule only | Error line 600 13; link underline |
| Edit Profile — Change Password — Saving | `7763:158882` | none on `main` | rule only | Link underline |
| Edit Profile — Deactivate Account — Saving | `7763:158974` | none on `main` | rule only | Link underline |
| Edit Profile — Delete Account — Saving | `7763:159054` | none on `main` | rule only | Link underline |
| Edit Profile — Notes (G5) | `7128:70207` | none on `main` | rule only | Fonts Montserrat to Inter (note frame) |
| Username Review — Notes | `6956:47360` | none on `main` | measured | No change needed (Inter, no small text) |
| Create Profile desktop | `1498:2303` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile mobile | `1629:2449` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Flagged Bio / Preferred Club — Mobile | `6672:29235` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Flagged Bio / Preferred Club — Desktop | `6672:29251` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Images Chosen desktop | `7615:139906` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Images Chosen mobile | `7615:140169` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Illustration Pane | `6956:44590` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 05 Pending — Mobile | `6956:44245` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 04 Request Sent — Mobile | `6956:44219` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 06 Reinstated — Mobile | `6956:44271` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 07 Declined — Mobile | `6956:44298` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 08 Window Passed — Mobile | `6956:44324` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 04 Request Sent — Desktop | `6956:45202` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 05 Pending — Desktop | `6956:45402` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 06 Reinstated — Desktop | `6956:45602` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 07 Declined — Desktop | `6956:45803` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 08 Window Passed — Desktop | `6956:46003` | none on `main` | measured | Passes (fonts, sizes, radii, 48 controls, no green or red text); not restyled |
| Create Profile — Username Review — 01 Entry — Mobile | `6956:44130` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 02 Request Form — Mobile | `6956:44155` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 03 Submitting — Mobile | `6956:44187` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 09 Error Could Not Send — Mobile | `6956:44347` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 10 Error Already Asked — Mobile | `6956:44382` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 01 Entry — Desktop | `6956:44591` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 02 Request Form — Desktop | `6956:44790` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 03 Submitting — Desktop | `6956:44996` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 09 Error Could Not Send — Desktop | `6956:46200` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Create Profile — Username Review — 10 Error Already Asked — Desktop | `6956:46409` | none on `main` | rule only | Card buttons set to 40 tall, Inter 600 14 (were 43, Inter 16 on Send request); rest passes |
| Profile Picture — Idle (choose) — Desktop (new) | `7966:214776` | none on `main` | rule only | Drawn: code idle state, "Choose a picture" / "Choose a cover photo" primary button |
| Profile Picture — Idle (choose) — Mobile (new) | `7966:214794` | none on `main` | rule only | Drawn: code idle state, "Choose a picture" / "Choose a cover photo" primary button |
| Cover Photo — Idle (choose) — Desktop (new) | `7966:214812` | none on `main` | rule only | Drawn: code idle state, "Choose a picture" / "Choose a cover photo" primary button |
| Cover Photo — Idle (choose) — Mobile (new) | `7966:214829` | none on `main` | rule only | Drawn: code idle state, "Choose a picture" / "Choose a cover photo" primary button |
