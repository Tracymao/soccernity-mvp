# Figma: Account states the code ships and Figma never drew (A10-B)

Counts line: states in scope 13; opened both 13; measured 0; rule only 0; not reached 0; frames changed 0; frames drawn 13; layers archived 0.

Branch `claude/keen-cerf-n6n3i9` (the brief names `figma/web-account-code-only-states`; the session harness fixes the branch, as it did for A9-B). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #820, build-register Section 357. Figma and docs only: no application code, test, migration, route, app copy or colour change. There is no Dev half; the Dev screenshots (`docs/screens/web-settings-account/`, `-after-1280`, `-after-390`, `-after-820`) were already on main when the pass started, so every frame was drawn from the screenshots and the code, not from the code alone.

**Nothing in the list was left unreached.** All 13 frames exist, and each was opened next to its Dev screenshot (see "How each pair was checked"). No existing frame was changed: the 13 frames are new top-level frames cloned from live frames.

## Pair table

D = desktop (frame 1440, compared against the 1280 shot, Figma x = Dev x + 80), M = mobile (390). The Dev shots are `<name>-after-1280.png` and `<name>-after-390.png`. Frame ids are in Figma file `weZWWqggy9j13eX8bhFgs6`.

| State | Dev shots (1280 / 390) | Figma id (D / M) | Cloned from (D / M) | How checked | Result |
|---|---|---|---|---|---|
| Deactivate, signed out | `deactivate-signedout` | `7925:190219` / `7925:190403` | `6213:15640` / `6213:15617` | opened both | matches; only the status line "Log in to manage your account. Log in" in a 56 high panel; card 122 high (content + 66, as Dev 186 to 308) |
| Deactivate, confirmation typed | `deactivate-typed` | `7924:190297` / `7924:190386` | `6213:15640` / `6213:15617` | opened both | matches; 14 dots, focus ring, 80% navy border |
| Delete, signed out | `delete-signedout` | `7925:190443` / `7925:190453` | the two Deactivate signed-out frames | opened both | matches (the Dev PNG is pixel-identical to `deactivate-signedout` at 1280 and at 390: the page renders the same markup) |
| Delete, confirmation typed | `delete-typed` | `7924:190345` / `7924:190427` | `6225:14789` / `6225:15024` | opened both | matches; same three changes as Deactivate typed |
| Email change, waiting for the link | `email-waiting` | `7925:190641` / `7925:190717` | `6990:50619` / `6990:51823` | opened both | matches; disabled field and "Sending…" button on the grey fill, Cancel stays enabled |
| Email change, password typed | `email-password-typed` | `7925:190601` / `7925:190680` | `6989:50158` / `6989:50394` | opened both | matches; 14 dots, focus ring, 80% navy border |
| Email "link sent again", mobile twin | `email-sent-again` (390) | none / `7925:190753` | none / `6990:51948` | opened both | matches; the "We sent the link again." row between the panels and the buttons |

Positions (none is directly below its family: the slot below was occupied, so each row is the first free slot, 100 px apart, checked with a 40 px margin): desktop Deactivate and Delete row at y 9,014 (x -17,021, -15,481, -13,941, -12,401, in the order Deactivate signed out, Deactivate typed, Delete signed out, Delete typed); mobile Deactivate and Delete row at y -2,512 (x -751, -261, 229, 719, same order); email desktop frames at y 224,000 to the right of the existing email row (x 21,220 and 22,760); email mobile frames at y 237,962 (x 590, 1,080, 1,570).

Names follow each family's own pattern, which has no "Desktop" suffix and has " — Mobile" for the twins: `Settings — Deactivate Account — Signed out`, `Settings — Deactivate Account (Confirm) — Typed`, `Settings — Delete Account — Signed out`, `Settings — Delete Account (Confirm) — Typed`, `Settings — Email change — Waiting for the link`, `Settings — Email change — Password typed`, each with a `— Mobile` twin, and `Settings — Email change — Check your inbox (under 18) — Link sent again — Mobile`. The brief's example ends in "— Desktop"; I followed the family instead, as the brief says to.

## How each pair was checked

1. **Numbers first.** Each Dev PNG and each Figma frame screenshot (1x) was cropped at the panel's top-left (desktop: Dev panel at 480,186, Figma card at 560,185) or at the frame origin (mobile) and scanned for colour edges along two columns each. Desktop: along the right edge of the content (x + 590) every edge of the panel, notes, input, ring and buttons agrees with Dev to 1 px in all six frames; the left column differs only where it crosses glyphs. Mobile: every edge position agrees with Dev to 1 px; the remaining differences are anti-aliasing at the rounded corners (the column sits 8 px from the edge, inside the 12 px radius), for example Dev (213,220,212) against Figma (210,218,212) at the note's bottom border. The values read from Figma per frame: panel card 660 x 528 (Deactivate typed), 422 (Delete typed), 122 (signed out), 394 (email); input 48 high; buttons 48 high; ring 568 x 56 around a 560 x 48 input (2 px, 2 px offset, radius 12); status panel 560 x 56 (326 x 56 on mobile).
2. **Then the pair was opened.** For each of the 13 states a composite of the Dev crop and the Figma crop was built and looked at (desktop: Dev panel left, Figma card right; mobile: Dev frame left, Figma frame right; signed out: Dev, then the Deactivate and Delete frames). For Delete signed out the Dev PNG is bit-identical to Deactivate signed out, so the one Dev shot stands for both.
3. Both sizes were opened; desktop first, then mobile.

## What was drawn, state by state

- **Typed (Deactivate, Delete, email password):** the placeholder or dots text became the field's value (14 `•`, Inter Regular 16/24, the Label's text paint); the field border is navy at 80% (Dev measures (83,88,132) on white at the border row and the ring at (40,46,101), 2 px wide, a 2 px gap outside the border); the ring is a frame named `Focus ring`, 2 px navy inside stroke, radius 12, absolute inside the Field frame (clipping off on Content, Field and Input so the ring is not cut). The Dev shots show a focused field, so the focus is drawn here, as the brief allows where a code shot shows it. The buttons keep the live look (Deactivate/Delete/Continue navy, Cancel white on its 60% border).
- **Signed out:** the Settings shell and rail stay; the panel card shrinks to 660 x 122; the content is one `Status` panel (green tint 12% fill from the note panel, 1 px `color/icon/inactive` border, radius 12, 16 padding, which Figma counts with the stroke so the panel is 56 high as in Dev) holding "Log in to manage your account. Log in" in Inter 14/22, text paint `color/text/primary`, "Log in" Semi Bold with a 2 px green underline at offset 4 (the text's own underline, set with the range decoration APIs). On mobile the frame keeps the Back bar instance and the 40 px top padding and is 244 high (Dev's `.acct-status` box is 156 to 212; the Dev page is longer only because the viewport is 900 high).
- **Waiting for the link:** the New email frame with the value `new.address@example.com` (the screenshot's), the input fill and border from the disabled paint of the Deactivate Saving frame (`color/icon/inactive` at the variable's own alpha), the primary button on the same grey fill and border with "Sending…" in the primary text paint (127 wide on desktop against Dev's 128), Cancel unchanged.
- **Link sent again, mobile:** the live under-18 mobile frame plus the "We sent the link again." row copied from the desktop twin `7880:194848`, inserted before the buttons (24 px gaps, the frame grows from 762 to 808, the buttons now start at 668 as in Dev). The check mark was resized to 9 x 6 and centred in the 16 px dot, because the copy from the desktop twin was 9 x 8 and off-centre; Dev's check is about 9 x 6.5.

## Frames restyled, archived

None of the existing frames was changed, restyled or archived: frames restyled 0, layers archived 0. The clones carried hidden `ARCHIVED …` layers copied from their sources (nine, listed below); they were removed from the new frames, because a copied archive holds nothing the new frame replaced. They are not archives of this pass and the source frames still have theirs. Removed: the hidden `ARCHIVED — Deactivate confirm — replaced` and `ARCHIVED — Delete confirm — replaced content (S1-B)` frames in the two desktop typed frames, `ARCHIVED — Deactivate confirm mobile — replaced` and `ARCHIVED — Delete confirm mobile — replaced content (S1-B)` in the two mobile typed frames, and the `ARCHIVED — content of Settings — Email change …` frames in the five email frames (two top-level, three inside Content). The signed-out frames were built by removing the other layers of the clone, so they never carried them.

## New frames (13)

`7925:190219`, `7925:190403` (follow `deactivate-signedout`), `7924:190297`, `7924:190386` (`deactivate-typed`), `7925:190443`, `7925:190453` (`delete-signedout`), `7924:190345`, `7924:190427` (`delete-typed`), `7925:190641`, `7925:190717` (`email-waiting`), `7925:190601`, `7925:190680` (`email-password-typed`), `7925:190753` (`email-sent-again`, 390 only).

## Older-name pairs resolved

None needed; the new frames carry the family's names.

## Figma only

None found in the 13 frames. The sources carry no extra layer the code does not ship.

## Existing frames that disagree with their screenshot (listed, not fixed)

- `6989:50158` and `6989:50394` (Email change, Confirm password, desktop and mobile) draw a password field with 10 dots, while the Dev `email-password` shot shows an empty field. The typed state is now drawn separately by `7925:190601` and `7925:190680`; the older frames could be set to an empty field.
- `7880:194848` (under-18, link sent again, desktop): the check mark in the dot is 9 x 8 and about 1.5 px low against Dev's 9 x 6.5 centred (the same glyph this pass shrank in the mobile twin; the desktop frame was not measured against the 1280 shot). Its lead names `adeniyi.new@example.com`; the shot names `new.address@example.com` (sample data).
- All Settings frames: the header and the Back bar are shared instances. The Dev header differs from them (90 px bar with search, chat and avatar on desktop; the mobile frames use the 64 px Top Bar with a solid green disc for the logo), and the Dev "‹ Settings" back link is semibold and about 4 px lower than the Back bar instance. Out of scope (header, shared instances).
- The Dev signed-out shots show a **Login** button in the header where the signed-in shots show the chat icon and the avatar (desktop) and a menu icon (mobile). The new signed-out frames keep the signed-in header, because the header is a shared instance and the brief says not to touch it. This is the one visible difference in the four signed-out frames.
- Dev `email-waiting` at 390 shows a thin green loading bar along the top edge of the app header; the app header is out of scope and no frame draws it (the Club saving shot has the same bar).

## Copy fixes

None against the code. Strings new to the file, each taken from the code and the shot: "Log in to manage your account. Log in" (`DeactivateAccountPage.tsx` and `DeleteAccountPage.tsx`, `.acct-status`), "Sending…" (`ChangeEmailPage.tsx`, `busy ? "Sending…" : …`), "We sent the link again." (already in the desktop twin; `MESSAGES.sentAgain`). Sample data: the waiting field shows `new.address@example.com` and the mobile sent-again lead shows `new.address@example.com`, both as in the screenshots (the clone had `adeniyi.new@example.com`; changed in the new mobile frame, see the desktop twin above). Every `[COPY PENDING LEGAL REVIEW]` tag is as the code has it (none appears in these 13 frames).

## Premium rail check

Zero selected rail rows with a solid navy fill: a script over the Settings Shell instance of each of the 13 frames (visible frames, rectangles and instances with an opaque navy fill and a rail-like name) found none, and the selected "Account" row was seen in the six desktop screenshots as navy 600 text on the green tint with the 3 px green bar, other rows white with a border. The name-based script is a weak test on its own; the screenshots are the check.

## Text checks

Script over the 13 frames, hidden layers and anything under an `ARCHIVED` layer ignored (146 visible texts): none under 12 px, none outside its frame, no overlapping texts, and no known dialog overlaps in these frames.

## Standing check

| | Start | End |
|---|---|---|
| Top-level count (page `0:1`) | 3437 | 3450 |
| Hash (id `7230:71662` removed, first 2027 ids joined, djb2-xor from 5381) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |

The count rose by exactly 13. The new frames sit at the end of the page order, so the hash of the first 2,027 ids did not change.

## Slips, all repaired before the final checks

- The first build script stopped on the Delete frames (their field is named "Field — Enter your password to confirm", not "Field — Password"). Nothing persisted (the count was still 3437); the script was changed to match any "Field —" frame.
- The 80% navy border on the typed fields was first set on a paint bound to `brand/navy` and read back as opacity 1 (the same bound-paint-plus-fractional-opacity reset the Figma notes record, here on a stroke set through a copied array). The border is now a literal navy paint at 80%. The notes gained a line.
- On the two mobile typed frames the border was set on the hidden archived copy of the input (it comes first in tree order), so the visible input kept the full-navy border; the pixel scan found it, the real input was fixed and the two screenshots were retaken. The hidden copies were then removed (see above).

## Not matched or not checked

- The header and Back bar of the signed-out and all other frames (above).
- **Tablet (820):** the Dev set has `-after-820` shots for every state here, and the family has no tablet frame for any of them. The brief asks for desktop and mobile only, so no tablet frame was drawn and the 820 shots were not opened.
- Dark mode; hover (the typed shots show the 80% border, which the code draws on hover and focus; no separate hover frame is drawn); the interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) stay code only.
- The 6 desktop frames keep the family's page height of 2,517 (mostly blank); the Dev page is 900 high at the shot. Content and panel heights are the ones compared.
- The pull request is not merged.
