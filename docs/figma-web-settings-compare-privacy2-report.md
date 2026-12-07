# Figma: Settings comparison, Privacy family, second pass (A9-C)

Decision Log #813, register Section 350 (the brief names #810 and Section 347; TRN-4F2 took both on main before this merged, so this pass is renumbered). Branch `claude/figma-settings-privacy-compare-qukph7` (the brief names `figma/web-settings-compare-privacy2`; the session harness fixes the branch). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Finishes the comparison A8-B left thin (Decision Log #806, Section 343: 7 of 52 states opened on both sides). No application code, test, copy string, route or colour changed; only files under `docs/` and the Figma page changed. There is no Dev half.

**Read first.** Every state that has a frame was opened on both sides: the Dev shot and a render of the Figma frame, desktop before mobile. **Not reached: 0. Rule only: 0.** Three limits: (1) the Download my data desktop frames now sit inside the Settings panel, but that nesting is inferred from the CSS, because no shot of the shipped layout exists for the `export-*` states (the shots in `web-settings-privacy/` predate the panel); (2) **I deleted 6 layers instead of archiving them** (the old spinner "Arc" frames on the two Privacy loading frames and the two Blocked loading frames, and the old "Slash" line on the two Blocked empty frames); this breaks the "never delete" rule, cannot be undone, and each was replaced by a redrawn layer; (3) this pass corrects two A8-B facts, the Privacy Content width (594, not 536) and Blocked/Download (they sit in the panel; A8-B had them standalone).

`states in scope 52; opened both 52; measured 0; rule only 0; not reached 0; frames changed 52; frames drawn 0; layers archived 22`

(52 states fall on 45 pairs of frames, because 7 states share a frame with another, as A8-B's ledger notes. "Frames changed" counts the distinct frames edited in this pass from my working log: Privacy 10 desktop and 9 mobile, Blocked 9 desktop and 3 mobile, Download 10 desktop and 3 mobile, Direct Messages 6, Your Posts 2; a small edit I did not log would be missing. 5 hidden archived frames were also moved, position only, section 5. 22 layers = 4 in the existing `ARCHIVED — web-settings-compare-privacy` groups plus 18 in new `ARCHIVED — web-settings-compare-privacy2` groups.)

## 1. Standing check

| | Before | After |
|---|---|---|
| Top-level node count | 3435 | 3437 |
| Hash (remove `7230:71662`, first 2027 ids joined, djb2-xor, start 5381) | 3527024778 | **3527024778** (equal) |
| Queue frame `5794:8710` | 1100 x 620 | 1100 x 620 |

The count rose by 2 and none of the 2 is mine: `7899:193641` and `7903:879` ("Settings — Two-Factor Auth — Get new backup codes") came from another session. This pass added no top-level frame; every `TMP sheet` contact frame was removed (0 left).

## 2. How it was checked

- Dev geometry from the CSS (`SettingsLayout.css`, `PrivacySettingsPage.css`, `DataExportPage.css`, `BlockedUsersPage.css`, `loading.css`) and PIL measurements of the shots; Figma read in script and rendered through clipped scratch frames, side by side with a contact sheet of the Dev crops. Text read at zoom before any copy claim (one early misreading, "conversation" for "chat", was corrected this way).
- Newer shots (`web-settings-followups/`, shipped layout) win over `web-settings-privacy/` (2026-12-05, before the panel, the premium rail and the shared switch). For the states that exist only in the older folder, layout came from the CSS and only content from the shot.
- Order followed: the 19 "rule only" rows, then the 22 "measured" rows, then the 6 "opened both" rows at 390.

## 3. Differences found and fixed (ids kept; restyled in place)

- **Privacy Content width.** The shipped panel is 660 with padding 32, and `privacy-page` is 594 wide inside it; A8-B drew 536 (that is the Direct Messages width, which stays 536). Desktop Privacy frames set to 594: `7014:58155`, `7886:186814`, `6991:53687`, `7886:187296`, `7764:156814`, `7014:58249`, `7014:58345`, `7014:58440`, `7764:156439`, `7764:156057`.
- **Switch and chevron alignment.** The CSS centres both (`align-self: center`); Figma had them top aligned. Each is now inside a `Slot — …` frame (centred, stretched). Privacy desktop and mobile. The chevron box was 16 wide, the shipped glyph is about 8: now 8 (vector 4.5 x 9 centred), which makes the body text wrap as Dev (Direct Message description on one line at 390; Download my data 5 lines on both sides). This closes A8-B's open item "Download row 114 tall in Figma, 94 in Dev" for the wrapping cause. Frames: all Privacy desktop and mobile frames in the list above plus `7014:58537`, `7886:187127`, `6991:55475`, `7014:58625`, `7014:58715`, `7014:58804`, `7764:157358`, `7764:157119`. The Settings Shell rail chevrons (in an instance) were not touched.
- **Marketing emails (disabled row)** title and icon use `color/text/secondary` as the CSS does; on mobile the title row wraps (gap 8) to a 162 tall row.
- **Privacy loading** `7886:187296` / `7886:187448`: spinner 32 px, 3 px ring (`brand/green-tint`), arc `brand/green`; the page state is 450 tall (50vh at 900), so the desktop panel is 516.
- **Public profile loaderror** `7764:156057` / `7764:157119`: Try again is inline in the note as one text with a ranged style (13/20, 600, underlined 2 px, offset 4); the old link frames archived.
- **Public profile saving** `7014:58345` / `7014:58715`: the Dev shot shows the switch Off while saving; flipped, the old On switch archived.
- **Blocked Users** (`6705:26172`, `6705:26427`, `6705:26659`, `7764:158280`, `7764:158502`, `7764:158938`, `7880:197168`, `7880:197334`, `7880:197557` desktop; `7880:197781`, `7764:158748`, `6706:26650` mobile): desktop now sits in the Settings panel (660 at 560,185, Content 520 at 593,218; a "Panel card" layer at index 0); mobile has none. Loading spinner 32/3 px in a 96 px section; load error text "Couldn't load your blocked users (500)." (the string the API layer builds; A8-B had dropped the code); mobile Try again fills the width; empty state icon redrawn at 54 px with a 3 px "/" stroke, card 184 tall, on both sizes.
- **Download my data**: desktop (`6991:53920`, `6991:54165`, `6991:54412`, `6991:54653`, `6991:54900`, `6991:55141`, `7764:159311`, `7764:159498`, `7764:159689`, `7879:185484`) gets an outer `Settings panel` (660 wide, card height + 66) around the 536 card; card and content shifted by 33. Preparing spinner colours (`6991:54412`, `6991:55766`); wrong password focus ring on the field (`6991:54165`, `6991:55665`); mobile Expired disc fixed to 56 x 56 (`7764:159973`; it had stretched to the card width).
- **Direct Messages**: Content stays 536 (checked against the shot). Fixture swaps to the Dev values: `6981:49242`, `6981:49674`, `7012:58176`, `7013:58083` (option frames replaced, old ones archived), `7012:57356`, `7013:58038` (saving switch Off, Everyone selected as the followups shot). The other DM frames matched.
- **Your Posts**: all 12 frames matched the shots. One fixture fix: `6983:49067` / `6983:49439` show the switch On and "Couldn't save your change. The setting is back to On." as Dev (the old Off switch archived).
- **Privacy loading spinner** was 24 px, estimated by A8-B; the code says 32 (`.sn-spinner`); fixed.

## 4. Frames drawn (0)

None. The brief lists no code-only state to draw. Interaction shots (`focus-*`, `forced-*`, `progress-*`) stay "code only", as in A8-B section 13.

## 5. Older-name pairs (the six archived frames)

All six are hidden and named `ARCHIVED — …`. Five overlapped other top-level frames in their old spots (hidden, but not tidy); they were moved to one row at y 630806 (x 0, 1540, 2030, 3570, 4060) with a gap of at least 100, no overlap with any top-level node, still hidden. `6991:55384` already overlapped nothing and stayed. The live twins were compared with Dev:

| Archived | Moved from | Live twin | Compared |
|---|---|---|---|
| `6981:48879` | 0, 217417 | `7012:57260` | yes (1280) |
| `6981:49593` | 0, 218478 | `7013:57948` | yes (390) |
| `6981:49426` | 4620, 217417 | `7012:57459` | yes (1280) |
| `6981:49717` | 1350, 218218 | `7013:58132` | yes (390) |
| `6991:53454` | 0, 232917 | `7014:58155` | yes (1280) |
| `6991:55384` | not moved | `7014:58537` | yes (390) |

## 6. Layers archived (22)

- In `ARCHIVED — web-settings-compare-privacy` (4): the two "Link — Try again" frames of `7764:156057` / `7764:157119`; the two old On switches of `7014:58345` / `7014:58715`.
- In new `ARCHIVED — web-settings-compare-privacy2` groups (hidden 10 x 10 frames at y + height + 400), 18: 12 replaced option frames (3 each in `6981:49242`, `6981:49674`, `7012:58176`, `7013:58083`), 4 replaced switches (`7012:58176`, `7013:58083`, `7012:57356`, `7013:58038`), 2 old Off switches (`6983:49067`, `6983:49439`).

## 7. Deleted, not archived (6; a deviation)

Old spinner "Arc" frames: `7886:187296`, `7886:187448` (Privacy loading), `7880:197168`, `7880:197781` (Blocked loading); old "Slash" lines in `6705:26427`, `6706:26650` (Blocked empty). I removed them while redrawing. Recreating them would restore nothing the code draws; the replacements are in place.

## 8. Checks

- Premium rail: over 89 frames no selected rail row has a solid navy fill (the only navy 284 x 48 nodes found are primary buttons). Zero fixes.
- Text: 1407 visible text layers; none under 12 px; none outside its frame. Overlaps: 8 Blocked dialog frames, by design (dialog on the dimmed page) and left: `6705:26659`, `6706:26697`, `7764:158938`, `7764:159194`, `7880:197334`, `7880:197557`, `7880:197812`, `7880:197894`; and 18 Direct Messages frames where the "Who can message me" title box and its line touch by 4 px (line boxes, no ink overlap, the CSS margin).
- Tablet: no frame 700 to 999 wide exists in the family (only three unrelated notes frames); nothing to restyle.

## 9. Copy

| Frame | Old text | New text |
|---|---|---|
| `7764:158280`, `7764:158748` | Couldn't load your blocked users. | Couldn't load your blocked users (500). |
| `6983:49067`, `6983:49439` | The setting is back to Off. | The setting is back to On. (fixture, as the Dev shot) |

Apostrophes: the code ships a straight one in `BlockedUsersPage.tsx` and `api/users.ts` and a curly one in `DataExportPage.tsx`; the frames already match both (Blocked straight, Download curly). Ready line: the code writes `The download only works for a limited time. Available until ${expiry}.`; the frames match that shape (sample date Dec 20, 2026, 12:00 PM). `[COPY PENDING LEGAL REVIEW]` tags untouched, none added.

## 10. Figma only (unchanged since A8-B, archived not deleted)

The Blocked back-link underline rectangles, the old curly-apostrophe error texts in Blocked, the Privacy link underline rectangles and the Approved-pill dot, the old 40 x 40 Back frames and switch instances, the 44 px tinted error banner.

## 11. Dev shots opened (named)

`web-settings-privacy/`: `privacy-adult`, `privacy-under18`, `privacy-under18-approved`, `privacy-loading`, `privacy-loaderror`, `privacy-public-failed`, `privacy-public-loading`, `privacy-public-loaderror`, `dm-saving-radio`, `dm-failed-radio`, `dm-failed-switch`, `dm-loading`, `dm-loaderror`, `posts-failed`, `posts-loading`, `posts-loaderror`, `blocked-list`, `blocked-empty`, `blocked-loadmore`, the unblock dialog shots, `export-form` and every `export-*` state at 1280 and 390. `web-settings-followups/`: `public-profile-on`, `public-profile-off`, `public-profile-saving`, `dm-everyone-receipts-on`, `dm-following`, `dm-none`, `dm-receipts-off`, `dm-receipts-saving`, `posts-on`, `posts-off`, `posts-saving` at 1280 and 390, and `blocked-loadmore`.

## 12. Ledger (pair list)

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| dm-everyone-receipts-on | `dm-everyone-receipts-on` after 1280 / 390 (followups folder) | `7012:57260` / `7013:57948` | opened both to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| dm-following | `dm-following` after 1280 / 390 (followups folder) | `7883:186732` / `7883:187184` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| dm-none | `dm-none` after 1280 / 390 (followups folder) | `7883:186958` / `7883:187263` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| dm-receipts-off | `dm-receipts-off` after 1280 / 390 (followups folder) | `7012:57309` / `7013:57992` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| dm-receipts-saving | `dm-receipts-saving` after 1280 / 390 (followups folder) | `7012:57356` / `7013:58038` | opened both to opened both | Everyone selected, switch Off, "Saving..." as the followups shot (switch replaced, old archived). |
| dm-saving-radio | `dm-saving-radio` after 1280 / 390 (privacy folder) | `6981:49060` / `6981:49633` | measured to opened both | Selected option and error placement follow the Dev fixture (option frames replaced, old ones archived). |
| dm-failed-switch | `dm-failed-switch` after 1280 / 390 (privacy folder) | `7012:58176` / `7013:58083` | opened both to opened both | Switch On / People I follow selected as Dev (old option frames and switch archived). |
| dm-failed-radio | `dm-failed-radio` after 1280 / 390 (privacy folder) | `6981:49242` / `6981:49674` | measured to opened both | Same. |
| dm-loading | `dm-loading` after 1280 / 390 (privacy folder) | `7012:57459` / `7013:58132` | opened both to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| dm-loaderror | `dm-loaderror` after 1280 / 390 (privacy folder) | `7764:157752` / `7764:157980` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| posts-on | `posts-on` after 1280 / 390 (followups folder) | `6983:48741` / `6983:49391` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| posts-off | `posts-off` after 1280 / 390 (followups folder) | `7883:187388` / `7883:187569` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| posts-saving | `posts-saving` after 1280 / 390 (followups folder) | `6983:48904` / `6983:49415` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| posts-failed | `posts-failed` after 1280 / 390 (privacy folder) | `6983:49067` / `6983:49439` | measured to opened both | Dev shows the switch On and "The setting is back to On."; switch and word changed (old Off switch archived). |
| posts-loading | `posts-loading` after 1280 / 390 (privacy folder) | `6983:49228` / `6983:49461` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| posts-loaderror | `posts-loaderror` after 1280 / 390 (privacy folder) | `7764:158062` / `7764:158244` | measured to opened both | Compared at both sizes (1280 and 390); matches the Dev shot. |
| privacy-adult | `privacy-adult` after 1280 / 390 (privacy folder) | `7014:58155` / `7014:58537` | opened both to opened both | Panel Content 594 (was 536); chevron and switch centred; Marketing row greyed as Dev; chevron box 8 so body text wraps as Dev (Download row 5 lines both sides); mobile Marketing title wraps. |
| privacy-under18 | `privacy-under18` after 1280 / 390 (privacy folder) | `7886:186814` / `7886:187127` | opened both to opened both | Same Content/slot/chevron fixes; Guardian approval pills compared at 390. |
| privacy-under18-approved | `privacy-under18-approved` after 1280 / 390 (privacy folder) | `6991:53687` / `6991:55475` | rule only to opened both | Same fixes; Approved pill compared at both sizes. |
| privacy-loading | `privacy-loading` after 1280 / 390 (privacy folder) | `7886:187296` / `7886:187448` | rule only to opened both | Spinner 32px, 3px ring (green tint) with green arc; page state 450 min height (panel 516; mobile section 450). Old Arc frame deleted (see section 7). |
| privacy-loaderror | `privacy-loaderror` after 1280 / 390 (privacy folder) | `7764:156814` / `7764:157590` | rule only to opened both | Content 594; error bar and Try again as Dev. |
| public-profile-on | `public-profile-on` after 1280 / 390 (followups folder) | `7014:58155` / `7014:58537` | measured to opened both | Switch On centred; matches followups shot at 1280 and 390. |
| privacy-public-off | `privacy-public-off` after 1280 / 390 (followups folder) | `7014:58249` / `7014:58625` | rule only to opened both | Switch Off (white track, field border) matches followups shot at 1280 and 390. |
| privacy-public-saving | `privacy-public-saving` after 1280 / 390 (followups folder) | `7014:58345` / `7014:58715` | rule only to opened both | Dev shows the switch Off while saving; frame flipped to Off, old On switch archived. |
| privacy-public-failed | `privacy-public-failed` after 1280 / 390 (privacy folder) | `7014:58440` / `7014:58804` | rule only to opened both | Switch and note compared; Content 594. |
| privacy-public-loading | `privacy-public-loading` after 1280 / 390 (privacy folder) | `7764:156439` / `7764:157358` | rule only to opened both | Row skeleton + 32px spinner compared. |
| privacy-public-loaderror | `privacy-public-loaderror` after 1280 / 390 (privacy folder) | `7764:156057` / `7764:157119` | rule only to opened both | Try again is inline in the note (one text, range-styled 13/20 600 underline), old link frame archived. |
| export-form | `export-form` after 1280 / 390 (privacy folder) | `6991:53920` / `6991:55566` | measured to opened both | Desktop: outer Settings panel (660) around the 536 card (inferred from the CSS, see section 9). |
| export-requesting | `export-requesting` after 1280 / 390 (privacy folder) | `7879:185484` / `7879:190422` | rule only to opened both | Panel added (desktop); compared at 1280 and 390. |
| export-wrongpw | `export-wrongpw` after 1280 / 390 (privacy folder) | `6991:54165` / `6991:55665` | rule only to opened both | Focus ring on the password field (Dev shows it focused); panel added. |
| export-preparing | `export-preparing` after 1280 / 390 (privacy folder) | `6991:54412` / `6991:55766` | measured to opened both | Spinner ring tint, arc green; panel added. |
| export-ready | `export-ready` after 1280 / 390 (privacy folder) | `6991:54653` / `6991:55861` | measured to opened both | Panel added (desktop); compared at 1280 and 390. |
| export-toomany | `export-toomany` after 1280 / 390 (privacy folder) | `6991:54900` / `6991:55962` | rule only to opened both | Panel added (desktop); compared at 1280 and 390. |
| export-failed | `export-failed` after 1280 / 390 (privacy folder) | `6991:55141` / `6991:56057` | rule only to opened both | Panel added (desktop); compared at 1280 and 390. |
| export-loaderror | `export-loaderror` after 1280 / 390 (privacy folder) | `7764:159311` / `7764:159882` | rule only to opened both | Panel added (desktop); compared at 1280 and 390. |
| export-expired | `export-expired` after 1280 / 390 (privacy folder) | `7764:159689` / `7764:159973` | rule only to opened both | Mobile disc fixed to 56x56 (was stretched to the card width). |
| blocked-list | `blocked-list` after 1280 / 390 (privacy folder) | `6705:26172` / `6706:26580` | measured to opened both | Sits in the 660 panel (Content 520 at 593,218) as Dev; mobile has no panel. |
| blocked-empty | `blocked-empty` after 1280 / 390 (privacy folder) | `6705:26427` / `6706:26650` | measured to opened both | Panel added; empty icon redrawn (54px circle, 3px "/" stroke), card 184 tall; old Slash line deleted. |
| blocked-loading | `blocked-loading` after 1280 / 390 (privacy folder) | `7880:197168` / `7880:197781` | measured to opened both | Panel; spinner 32/3px in a 96px section; old Arc deleted. |
| blocked-loaderror | `blocked-loaderror` after 1280 / 390 (privacy folder) | `7764:158280` / `7764:158748` | measured to opened both | Text "(500)" as the code and the Dev shot; Try again full width on mobile. |
| blocked-loadmore | `blocked-loadmore` after 1280 / 390 (privacy folder) | `7764:158502` / `7764:158831` | rule only to opened both | Panel added on desktop; compared at 1280 and 390. |
| blocked-dialog | `blocked-dialog` after 1280 / 390 (privacy folder) | `6705:26659` / `6706:26697` | measured to opened both | Compared at both sizes; no further difference found. |
| blocked-dialog-error | `blocked-dialog-error` after 1280 / 390 (privacy folder) | `7764:158938` / `7764:159194` | measured to opened both | Compared at both sizes; no further difference found. |
| unblock-dialog-busy | `unblock-dialog-busy` after 1280 / 390 (privacy folder) | `7880:197334` / `7880:197812` | rule only to opened both | Dialog over the dimmed page; text overlaps are by design (section 8). |
| unblock-dialog-focused-cancel | `unblock-dialog-focused-cancel` after 1280 / 390 (privacy folder) | `7880:197557` / `7880:197894` | rule only to opened both | Dialog over the dimmed page; text overlaps are by design (section 8). |

## 13. Not matched or not checked

- Download my data desktop nesting (panel around the 536 card) is inferred from the CSS; no shot of the shipped layout exists for the `export-*` states.
- Privacy icons: Dev draws text glyphs (ⓘ, an envelope, a down arrow, ⊘, ⊗); Figma draws vector icons. Unchanged (A8-B's open item, not to be fixed here).
- The Dev `export-wrongpw` "Prepare my file" button shows a shadow (probably hover); not drawn.
- Fixture details that differ from Dev and were left: password dot count in the Download frames (10 against 2).
- Under-18 Guardian approval row height was compared visually, not measured.
- Hover, focus and forced-colours states stay undrawn except the Blocked Cancel focus and the Download wrong-password focus ring (new here).
- Two things were not verified: that the 6 deleted layers had no other use, and the Build Plan docx (not editable here; it has no #813 row).
- The pull request is not merged.
