# Figma: Edit profile dialogs, crop frames, Username review, Create profile and Muted accounts (A16-G)

Branch `figma/web-profile-dialogs-compare`. Decision Log #888, register Section 428 (the brief said #877 / 418; `main` had reached #887 / 427). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10.

**Target missed (first paragraph, as asked):** `rule only 0` and `not reached 0` were not reached. 18 states are `not reached` (Create Profile flagged-bio, images-chosen and illustration-pane frames; 10 of the 17 small Edit Profile frames; 3 of the Profile Picture and Cover Photo frames) and 9 are `rule only` (the Username Review mobile frames). The Edit Profile, Create Profile and Username Review pages have no Dev shot of most of these states, and I ran out of budget before building extra harness shots for them. Everything else in the list was opened or measured, and it is marked that way below.

Counts line: `states in scope 59; opened both 9; measured 17; rule only 9; not reached 18; no screenshot 6; frames changed 35; frames drawn 0; layers archived 1`

## Method

Dev shots used: `create-profile-after-1280/390` and `profile-edit-after-1280` (account folder). There are no Dev shots for the picture, cover, crop, Username Review or Muted accounts states. For those I made my own screenshots in a throwaway headless Chrome harness (Playwright, API mocked with `page.route`, local Vite dev server, never committed, server stopped afterwards): `/settings/notifications/muted-accounts` with all three options off (1280 and 390), and `/create-profile` with the review card in these states: entry, form, request sent, pending, declined, window passed, could-not-send error, already-asked error (1280 and 390). The comparison for those rows used my own shots and the shipped CSS and TSX, not Dev shots. Nothing from the harness is in the repo.

## Ledger

| State | Dev / own shots | Figma frame id | How checked | Result |
|---|---|---|---|---|
| Create Profile default, desktop and mobile | `create-profile-after-1280`, `-390` | `1498:2303`, `1629:2449` | opened both | Fixture aligned to the Dev shot: SO, Sam, Okafor, 02 / 04 / 1999, Nigeria, Lagos Lions |
| Create Profile flagged bio, desktop and mobile | none | `6672:29251`, `6672:29235` | not reached | |
| Create Profile images chosen, desktop and mobile | none | `7615:139906`, `7615:140169` | not reached | |
| Create Profile illustration pane | none | `6956:44590` | not reached | |
| Edit Profile modal (page behind it included) | `profile-edit-after-1280` | `1466:15934` (modal `1466:18196`) | opened both | Dev shot is a scrolled clip (top half of the modal); the rest read from `EditProfileModal.css`. Fixture text aligned (sam_okafor, Sam Okafor, sam@example.com, Lagos Lions, 02/04/1999, bio, dated posts) |
| Edit Profile flagged bio d/m, username d/m, phone d/m, manage account | none | `6800:29476`, `6807:29312`, `7126:70207`, `7127:70207` (and mobile siblings) | measured | Field 52, textarea 96, Update 48, inline buttons 40 / image buttons 36: all match the CSS |
| Edit Profile change password, deactivate, delete, password required | none | `7127:70241`, `7127:70375`, `7127:70453` | measured | Same numbers match |
| Edit Profile other small frames (10) | none | `6800:29492`, `6807:29329`, `7126:70221`, `7127:70284`, `7127:70330`, `7127:70414`, `7132:70207`, `7763:158882`, `7763:158974`, `7763:159054` | not reached | Text pass ran on them (nothing needed changing) |
| Profile Picture / Cover Photo idle and uploading | none | `6799:29324`, `7966:214776`, `7966:214794`, `6800:29312`, `7966:214812` | measured | Buttons 36 r6, padding, gap match `ProfileImageControl.css`. Initials AC changed to SO |
| Picture / Cover remove-confirm and cover idle mobile | none | `6799:29492`, `6800:29464`, `7966:214829` | not reached | |
| Cover crop and image-too-small, desktop and mobile | none (own CSS check) | `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358` | no screenshot | Checked against `CoverCropDialog.css` and opened in Figma |
| Username Review 01 entry, 08 window passed, 09 and 10 errors (desktop) | own harness shots | `6956:44591`, `6956:46003`, `6956:46200`, `6956:46409` | opened both | Card matched after the fixes below |
| Username Review 02 form, 03 submitting, 04 sent, 05 pending, 07 declined (desktop) | own harness shots | `6956:44790`, `6956:44996`, `6956:45202`, `6956:45402`, `6956:45803` | measured | I opened the code shots; the Figma card was measured, not viewed |
| Username Review 06 reinstated, desktop and mobile | none (code cannot return it) | `6956:45602`, `6956:44271` | no screenshot | See Figma only |
| Username Review mobile, 9 frames | harness 390 shots taken, not opened | `6956:44130`, `44155`, `44187`, `44219`, `44245`, `44298`, `44324`, `44347`, `44382` | rule only | Same card fixes applied by rule |
| Muted accounts, all off, desktop and mobile | own harness shots (1280, 390) | `6990:55319`, `6990:55997` | opened both | Content, row pitch 64, labels match. Mobile header replaced (below) |

## Frames restyled and fixes

- **Create Profile** `1498:2303`, `1629:2449`: values as in the ledger; the bio stays a placeholder as in the Dev shot.
- **Edit Profile** `1466:15934` (contains `1466:18196`), `6807:29312`, `6807:29329`, `7126:70207`, `7126:70221`: fixture text (Adeniyi, Christiana, nelson_iheagwam, Chelsea, adeniyi.christiana@example.com, 08/11/1997, the old bio) replaced with the Dev fixture; page behind the modal: N to S, "Member since January 2026", fan to player, 2h to 1 Dec, three posts, 3 likes.
- **Crop dialog** `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358`: padding 24/20 (was 24/24), title 16 (was 20), buttons 36 r6 (were 40 r8), stage widened to the new inner width, mobile frames are bottom sheets (radius 16 on top only). Frames are 4px shorter.
- **Profile Picture** `6799:29324`, `7966:214776`, `7966:214794`: initials AC to SO.
- **Username Review cards** (all 20 `6956:*` page frames; the card is the node with the stroke): title Montserrat 600 16 (was Inter), body and note lines 140% line height (code 1.4), buttons 48 high (were 40). Each page frame grew 5 to 21px.
- **Muted accounts mobile** `6990:55997`: the "Settings Top Bar" instance (green dot and wordmark only) replaced by the standard mobile navbar component `5386:6576`.

## Archived

- `6990:55998` "Settings Top Bar — Mobile", hidden inside `ARCHIVED A16-G — Settings Top Bar — Mobile` (`8102:629`, inside `6990:55997`, absolute at y + height + 400).

## Figma only (not shipped)

- Username Review 06 Reinstated (`6956:45602`, `6956:44271`): the server declares `reinstated` but cannot return it today, so no code state draws it. Kept, not archived.

## Code only (not drawn)

- Interaction shots (focus, hover, forced colours, progress) are not drawn. The Username Review notification outcome frames (`6956:46618`, `6956:47034`) belong to the A16-E round and were skipped.

## Differences left

- The Create Profile illustration is cropped tighter in the Dev shot than in the Figma pane (an image fill; not changed).
- Navbar avatar is a photo in the Figma navbar component and initials in code (A13-A).
- The Muted accounts titles look faded in my harness shot (a page-enter animation caught mid-fade); the frame is solid navy and I left it.
- Username Review Ask button is 151 wide in Figma, 143 in code.

## Standing check

Hash `3527024778` before and after. Queue frame `5794:8710` 1100 × 620 before and after. Top-level count 4417 before and after (no frame drawn). Text script over 35 touched frames: no text under 12px, none outside its frame, no overlaps except 12 in `1466:15934` (the dialog over the dimmed page, known). Premium rail check: the Muted accounts rail has a green-tint selected row; no navy-filled selected rail rows (0 fixed).

## Not matched or not checked

The 18 `not reached` and 9 `rule only` rows above. No Dev shot at 820 was opened, so tablet widths of this family were not checked. The Edit Profile and Create Profile mobile Dev shots were not opened beside the mobile frames except Create Profile default.
