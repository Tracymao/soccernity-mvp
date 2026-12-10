# Figma: Edit profile dialogs, crop frames, Username review, Create profile and Muted accounts (A16-G)

Branch `figma/web-profile-dialogs-compare`. Decision Log #888, register Section 428 (the brief said #877 / 418; `main` had reached #887 / 427). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10.

**Target missed, narrowly (first paragraph, as asked):** `rule only 0` and `not reached 0` were not reached. 3 states are `not reached` (the Create Profile illustration pane, and the two Notification Centre Username Review outcome frames, which belong to A16-E) and 6 are `rule only` (Create Profile flagged and images-chosen mobile, the two Edit Profile "saving" frames, Username Review 06 Reinstated desktop and mobile). The illustration pane is artwork (an image fill, scale and offset); changing it needs the founder's OK, so I left it.

Scope was recounted after the first draft: the Profile Picture and Cover Photo family is 32 frames (28 states and 4 crop dialogs), not 8, so the earlier 59 understated it. The earlier ledger (9 / 17 / 9 / 18) is replaced.

Counts line: `states in scope 82; opened both 69; measured 4; rule only 6; not reached 3; no screenshot 4; frames changed about 80; frames drawn 0; layers archived 1`

## Method

Dev shots used: `create-profile-after-1280/390` and `profile-edit-after-1280` (account folder). There are no Dev shots for the picture, cover, crop, Username Review or Muted accounts states. For those I made my own screenshots in a throwaway headless Chrome harness (Playwright, API mocked with `page.route`, local Vite dev server, never committed, server stopped afterwards): `/settings/notifications/muted-accounts` with all three options off (1280 and 390), and `/create-profile` with the review card in these states: entry, form, request sent, pending, declined, window passed, could-not-send error, already-asked error (1280 and 390). The comparison for those rows used my own shots and the shipped CSS and TSX, not Dev shots. Nothing from the harness is in the repo.

## Ledger

| State | Shots | Figma frame ids | How checked | Result |
|---|---|---|---|---|
| Create Profile default, desktop and mobile | Dev `create-profile-after-1280/390` | `1498:2303`, `1629:2449` | opened both | Fixture aligned: SO, Sam, Okafor, 02 / 04 / 1999, Nigeria, Lagos Lions |
| Create Profile flagged and images chosen, desktop | own harness | `6672:29251`, `7615:139906` | opened both | DOB set to 02 / 04 / 1999 in all four frames; layout matches (red bio and club, Please rephrase, Replace / Remove) |
| Create Profile flagged and images chosen, mobile | own harness 390 shots taken, not viewed | `6672:29235`, `7615:140169` | rule only | Same DOB fix |
| Create Profile illustration pane | none | `6956:44590` | not reached | Artwork; needs founder OK |
| Edit Profile modal and page, flagged bio, username, phone (d/m), collapsed manage | Dev `profile-edit-after-1280` plus own | `1466:15934` (`1466:18196`), `6800:29476`, `6807:29312`, `6800:29492`, `6807:29329`, `7126:70221`, `7126:70207`, `7127:70207` | opened both | Update Profile now right-aligned and hugging; fixtures aligned |
| Edit Profile manage: change password, mismatch, too short, deactivate, delete confirm, password required | own harness | `7127:70241`, `7127:70284`, `7132:70207`, `7127:70330`, `7127:70375`, `7127:70414`, `7127:70453`, `7763:158882` | opened both | Layout matches; code defects a to c below |
| Edit Profile deactivate saving, delete saving | none (harness did not reach the state) | `7763:158974`, `7763:159054` | rule only | |
| Profile Picture and Cover Photo states (idle, uploading, under review, rejected, error, approved, remove-confirm; desktop and mobile) | own harness in the Edit Profile modal | 28 frames named `Profile Picture —` / `Cover Photo —` | opened both | Initials AC / SO to S (14 texts); button weight Semi Bold to Medium (48 texts) |
| Cover crop and image-too-small, desktop and mobile | none | `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358` | measured | Against `CoverCropDialog.css`; no screenshot |
| Username Review 01 to 10 except 06, desktop and mobile | own harness | 18 frames `6956:*` | opened both | Cards matched after fixes (submitting card restyled) |
| Username Review 06 Reinstated, desktop and mobile | none | `6956:45602`, `6956:44271` | rule only | Figma only |
| Notification Centre Username Review outcomes | none | `6956:46618`, `6956:47034` | not reached | A16-E |
| Muted accounts, desktop and mobile | own harness | `6990:55319`, `6990:55997` | opened both | Mobile navbar replaced |

## Frames restyled and fixes

- **Create Profile** `1498:2303`, `1629:2449`: values as in the ledger; the bio stays a placeholder as in the Dev shot.
- **Edit Profile** `1466:15934` (contains `1466:18196`), `6807:29312`, `6807:29329`, `7126:70207`, `7126:70221`: fixture text (Adeniyi, Christiana, nelson_iheagwam, Chelsea, adeniyi.christiana@example.com, 08/11/1997, the old bio) replaced with the Dev fixture; page behind the modal: N to S, "Member since January 2026", fan to player, 2h to 1 Dec, three posts, 3 likes.
- **Crop dialog** `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358`: padding 24/20 (was 24/24), title 16 (was 20), buttons 36 r6 (were 40 r8), stage widened to the new inner width, mobile frames are bottom sheets (radius 16 on top only). Frames are 4px shorter.
- **Profile Picture / Cover Photo family** (28 frames): initials to S, button text weight Medium; **Username Review submitting** (`6956:45185`, `6956:44202`): buttons and spinner use the declined-pill fill; **Edit Profile** `1466:15934`, `7126:70207`, `7126:70221`: Update Profile right-aligned.
- **Username Review cards** (all 20 `6956:*` page frames; the card is the node with the stroke): title Montserrat 600 16 (was Inter), body and note lines 140% line height (code 1.4), buttons 48 high (were 40). Each page frame grew 5 to 21px.
- **Muted accounts mobile** `6990:55997`: the "Settings Top Bar" instance (green dot and wordmark only) replaced by the standard mobile navbar component `5386:6576`.

## Archived

- `6990:55998` "Settings Top Bar — Mobile", hidden inside `ARCHIVED A16-G — Settings Top Bar — Mobile` (`8102:629`, inside `6990:55997`, absolute at y + height + 400).

## Figma only (not shipped)

- Username Review 06 Reinstated (`6956:45602`, `6956:44271`): the server declares `reinstated` but cannot return it today, so no code state draws it. Kept, not archived.

## Code defects found (not fixed; Figma-only round)

- (a) Manage Account password inputs (change password, deactivate, delete confirm) render as native unstyled inputs about 24 px high; Figma draws 52 px styled fields.
- (b) "Confirm deactivation" and "Confirm delete" buttons: the later `--danger` rule sets navy text on the navy fill, so the label is invisible.
- (c) The empty-password error exists in code but without the red icon and bar Figma draws; not verified in the harness.
- Known difference: cover Replace / Remove sit side by side in Figma but wrap in the code modal (576 px inner width).

## Code only (not drawn)

- The username-bad validation line (`Username must be 3-30 characters: letters, numbers and underscores only.`) is not drawn.

- Interaction shots (focus, hover, forced colours, progress) are not drawn. The Username Review notification outcome frames (`6956:46618`, `6956:47034`) belong to the A16-E round and were skipped.

## Differences left

- The Create Profile illustration is cropped tighter in the Dev shot than in the Figma pane (an image fill; not changed).
- Navbar avatar is a photo in the Figma navbar component and initials in code (A13-A).
- The Muted accounts titles look faded in my harness shot (a page-enter animation caught mid-fade); the frame is solid navy and I left it.
- Username Review Ask button is 151 wide in Figma, 143 in code.

## Standing check

Hash `3527024778` before and after. Queue frame `5794:8710` 1100 x 620. Top-level count 4417 (no frame drawn). Text script over 43 touched frames after the last edit: no text under 12 px and none outside its frame.

## Not matched or not checked

The 3 `not reached` and 6 `rule only` rows above. No 820 shot was opened, so tablet widths were not checked. All comparisons other than Create Profile default and Edit Profile modal used my own harness shots, not Dev shots.
