# Figma: Settings comparison, Privacy family (A8-B)

Decision Log #806, register Section 343 (the brief names #799 and Section 336; A8-A merged first and took both, so this pass was renumbered). Branch `claude/compassionate-ramanujan-nfj6qh` (the brief names `figma/web-settings-compare-privacy`; the session harness fixes the branch). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No application code, test, copy string, route or colour changed; only files under `docs/` and the Figma page.

**Pages not reached and limits (read first).** All five pages (Download my data, Blocked Users, Direct Messages, Your Posts, Privacy with its Public profile row) were restyled to the shipped CSS and every state with a Dev shot and no frame was drawn. But the comparison with the Dev pictures is thin: only **7 of 52 states were opened on both sides** (a Dev shot and a render of the Figma frame, side by side), 26 were measured (Dev numbers read with PIL or taken from the CSS, Figma values read in script) and 19 were restyled by the CSS rule only (their Dev shots were at most seen in a contact sheet). The 390 shots were opened for 5 states only (Direct Messages default, saving, failed, loading, and the shared back-bar crop of Blocked, Posts, Download); every other mobile frame follows the same rule as its desktop twin and the CSS. No tablet (`-820`) shot was opened and no tablet frame exists. The Privacy page has two known mismatches left (icons, one row height), listed under "Not matched or not checked". The standing hash **does not equal 1857274486** any more; the cause is outside this branch (see the standing check).

`states in scope 52; opened both 7; measured 26; rule only 19; not reached 0; frames changed 78; frames drawn 18; layers archived 139`

(139 = 133 layers + 6 whole frames. 133 counts the layers in the `ARCHIVED — web-settings-compare-privacy` groups that this branch created (123 in Direct Messages, Your Posts and Privacy frames, 10 in the `7764:*` Blocked frames). The Blocked and Download frames that already had an `ARCHIVED — web-settings-privacy restyle` group from the Dev round got this branch's layers moved into that group; those 55 layers cannot be separated from the earlier ones and are listed in section 6, not counted.)

## 1. Standing check

| | Before | After |
|---|---|---|
| Top-level node count | 3412 | 3435 |
| Hash (remove `7230:71662`, first 2027 ids joined, djb2-xor, start 5381) | 1857274486 (A7 report; not re-taken at the start of this branch, the file was clean then) | **3527024778, does not equal 1857274486** |
| Queue frame `5794:8710` | 1100 x 620 | 1100 x 620 |

Why the hash moved. This branch appended 18 frames at the end of the page (indexes 3411 to 3434) and moved, hid or resized frames without changing their z-order, so none of its changes sits inside the first 2027 ids. The count rose by 23: 18 are this branch's frames, 6 are frames from other sessions (`7879:188386`, `7879:188581`, `7879:188733`, `7879:188791` Muted accounts, `7880:194848` Email change, `7882:186711` Switch states specimen), and one pair was merged into a group by someone else: `7880:201030` "Settings — legacy title banner" (a Group of `2930:10457` and `2930:10458`, the open item of Section 334) now sits at index 136, which is inside the 2027 window. 3412 + 18 + 6 - 1 = 3435. I tried to prove the group is the whole cause by putting its two children back in the list; two orders at the group's index gave 90045558 and 472047606, not the expected value, and the wider search timed out. So the cause is **likely, not proved**; the hash is reported as not equal.

## 2. How the comparison was done and what the Dev shots are

- Dev geometry came from the CSS (`SettingsLayout.css`, `DataExportPage.css`, `BlockedUsersPage.css`, `PrivacyLeaves.css`, `PrivacySettingsPage.css`, `SettingToggle.css`) and from PIL measurements of the shots (colour runs along a column or row). Figma frames were read in script (size, padding, radius, fonts, bound variables) and rendered through clipped scratch frames (one temporary frame at x -90000, removed each time; none is left).
- **Two generations of Dev shots.** The shots in `web-settings-privacy/` (2026-12-05) predate the shared panel, the premium rail and the shared switch (`SettingToggle`); they show a navy-filled rail, no panel card, and a plain switch. The shots in `web-settings-followups/` (2026-12-06) show the shipped layout. Where both exist the followups shot wins (shipped code is the source of truth). For states that exist only in the older folder (for example `dm-failed-radio`, `posts-failed`, `privacy-adult`) the layout follows the CSS and the newer shots, and only the content was taken from the older shot. The account-folder `download-data` shot is also older than the CSS (no card) and was treated as stale.
- Standard applied to desktop Direct Messages, Your Posts and Privacy: a panel card (`560,185`, 660 wide, radius 16, 1px `icon/inactive`, height = content + 66) and Content at `593,218`, 536 wide, which is what the shipped layout draws and what the A7 frames already do. Blocked Users and Download my data are standalone pages in the code (no panel).
- Shared mobile shell, found in this pass (see "Mobile shell" below).

## 3. Frames restyled (78, all frames in scope that existed)

Every id below keeps its id (restyled in place).

- **Download my data desktop (9):** `6991:53920`, `6991:54165`, `6991:54412`, `6991:54653`, `6991:54900`, `6991:55141`, `7764:159311`, `7764:159498`, `7764:159689`. Card 536 wide (padding 24, radius 12, 1px `icon/inactive`), title 18/28, inputs 48 tall radius 8, buttons 48, progress track 8, callout 12/16 with a 3px bar, spinner 16. The form frame follows the Dev empty form with a disabled button.
- **Download my data mobile (9):** `6991:55566`, `6991:55665`, `6991:55766`, `6991:55861`, `6991:55962`, `6991:56057`, `7764:159882`, `7764:159927`, `7764:159973` (card 326 wide, padding 20; icon discs added to `55861`, `55962`, `56057`).
- **Blocked Users desktop (6):** `6705:26172`, `6705:26427`, `6705:26659`, `7764:158280`, `7764:158502`, `7764:158938`. **Mobile (6):** `6706:26580`, `6706:26650`, `6706:26697`, `7764:158748`, `7764:158831`, `7764:159194`. Header gap 8 to 4, rows 56 min with 8/16, Unblock 40, empty state on the green tint (slash icon drawn as a "/" line), load error as a 3px alert bar plus a 48 tall Try again, dialog 340 wide, padding 24, buttons 48.
- **Direct Messages desktop (10):** `6981:48879`, `6981:49060`, `6981:49242`, `6981:49426`, `7012:57260`, `7012:57309`, `7012:57356`, `7012:57459`, `7012:58176`, `7764:157752`. **Mobile (10):** `6981:49593`, `6981:49633`, `6981:49674`, `6981:49717`, `7013:57948`, `7013:57992`, `7013:58038`, `7013:58083`, `7013:58132`, `7764:157980`. Numbers now equal the Dev ones: back arrow 28, title Montserrat 600 18/28 secondary, row 118 (142 with "Saving…", 158 on mobile), switch 44 x 24, group legend 24, lead -4 (the CSS margin), options 60 (80, 80, 60 on mobile), note 20, banner a 3px alert bar plus 13/20 text with no fill, load-skeleton row 86, Try again 48. The opacity 0.6 on the saving frames (switch, row body, options) was removed: the code does not dim a busy control.
- **Your Posts desktop (5):** `6983:48741`, `6983:48904`, `6983:49067`, `6983:49228`, `7764:158062`. **Mobile (5):** `6983:49391`, `6983:49415`, `6983:49439`, `6983:49461`, `7764:158244`. Row 118 (158 mobile), title Inter 600 16/24 secondary (was Montserrat primary), banner below the row, the dim on the saving switch removed.
- **Privacy desktop (9):** `6991:53454`, `6991:53687`, `7014:58155`, `7014:58249`, `7014:58345`, `7014:58440`, `7764:156057`, `7764:156439`, `7764:156814`. **Mobile (9):** `6991:55384`, `6991:55475`, `7014:58537`, `7014:58625`, `7014:58715`, `7014:58804`, `7764:157119`, `7764:157358`, `7764:157590`. Header 18/28 and 14/22 with gap 4, rows gap 12 with 12/16 padding, title Inter 600 16/24, description 13/20, links as underlined text (green 2px underline, offset 4), switch rebuilt, pills 12/16 with 2/10 padding (the approved pill solid green with navy text and no dot; the coming-soon and pending pills on the green tint), the Change guardian email chip 0/8 padding with primary text, the Marketing emails switch drawn as a disabled switch (grey track, navy knob). Row heights now equal Dev: 94, 74, 74, 102, 102 (Public profile, Your Post, Direct Message, Blocked users, Account status). The two load-error frames hold a centred 16/24 navy sentence with 48 padding (CSS `.privacy-status--error`).

**Switch.** The shared switch (`SettingToggle`) was drawn once and used everywhere in scope: 44 x 24, full radius, 1px `color/border/field`; off: white track, knob 20 in the field colour at 2,2; on: `brand/green` track, navy knob at 22,2 with a white check (`color/text/on-navy`); disabled: `icon/inactive` track and border, navy knob. A busy switch looks like the same switch (the CSS only changes the cursor).

**Mobile shell (all 48 mobile frames in scope).** The Dev back bar is a 44 tall hit area (text 14/22 600 navy), 32 below the 64 header, and the page starts 16 below it (text centre y 118, page top y 156 in the 390 shots); the Figma bar instance was 24 tall with an 18px chevron and Medium text, with the page at y 130. Each frame's Content now has padding 32 on three sides (40 bottom), gap 16, the bar instance 44 tall with Inter 600 14/22 navy texts and gap 4, and the frame height = 64 + Content (frames that carry a dialog and scrim stay 844). Heights grew by 26 or 27 for Download my data, Blocked and the others.

## 4. Frames drawn (18)

Positions are the nearest free spot with a 200px gap to every other top-level node (the nearest the family has; the area around several families is full, so some are 1,700 to 8,500px from their family).

| New frame | Follows Dev shot | Position | Family frame |
|---|---|---|---|
| `7879:185484` Download my data, Requesting (desktop) | `export-requesting` | 9880, 235434 | `6991:53920` |
| `7879:190422` Download my data, Requesting (mobile) | `export-requesting` (390) | 580, 237092 | `6991:55566` |
| `7880:197168` Blocked Users, loading (desktop) | `blocked-loading` | -1800, 64480 | `6705:26172` |
| `7880:197334` Blocked Users, unblock dialog busy (desktop) | `unblock-dialog-busy` | -3000, 67360 | `6705:26659` |
| `7880:197557` Blocked Users, dialog focused Cancel (desktop) | `unblock-dialog-focused-cancel` | -1800, 63520 | `6705:26659` |
| `7880:197781` Blocked Users, loading (mobile) | `blocked-loading` (390) | -1200, 68960 | `6706:26580` |
| `7880:197812` Blocked Users, dialog busy (mobile) | `unblock-dialog-busy` (390) | -1800, 68744 | `6706:26697` |
| `7880:197894` Blocked Users, dialog focused Cancel (mobile) | `unblock-dialog-focused-cancel` (390) | -600, 69788 | `6706:26697` |
| `7883:186732` Direct Messages, People I follow (desktop) | `dm-following`, `dm-default` | -1800, 275500 | `7012:57260` |
| `7883:186958` Direct Messages, No one (desktop) | `dm-none` | -1800, 272783 | `7012:57260` |
| `7883:187184` Direct Messages, People I follow (mobile) | `dm-following` (390) | -600, 278500 | `7013:57948` |
| `7883:187263` Direct Messages, No one (mobile) | `dm-none` (390) | -600, 279478 | `7013:57948` |
| `7883:187388` Your Posts, off (desktop) | `posts-off` | 9560, 217217 | `6983:48741` |
| `7883:187569` Your Posts, off (mobile) | `posts-off` (390) | -600, 217300 | `6983:49391` |
| `7886:186814` Privacy, Under 18, guardian pending (desktop) | `privacy-under18` | 18040, 230000 | `6991:53687` |
| `7886:187127` Privacy, Under 18, guardian pending (mobile) | `privacy-under18` (390) | 5910, 235400 | `6991:55475` |
| `7886:187296` Privacy, loading (desktop) | `privacy-loading` | 9840, 238151 | `7764:156814` |
| `7886:187448` Privacy, loading (mobile) | `privacy-loading` (390) | 5240, 237512 | `7764:157590` |

Overlap check: none of the 18 overlaps any top-level node; the smallest gap is 200. Dev states with no frame that I did not draw: none from the draw list. `dm-everyone-receipts-on` and `dm-receipts-saving` already had frames (`7012:57260`, `7012:57356`), as did `dm-saving-switch`. The existing "Privacy — Under 18" frames (`6991:53687`, `6991:55475`) show the guardian as **approved**, so they stand for `privacy-under18-approved`; the new pending frames stand for `privacy-under18` (copy from the code: "We're waiting for parent@example.com to approve your account. This section is only shown for accounts under 18."; the address is the Dev fixture, not code copy). Not drawn: the profile "Load more" states (`profile-posts-load-more`, `profile-load-more-focus`), which are code only, profile page.

## 5. Older-name pairs resolved

These pairs draw the same state; the older frame was restyled, then archived whole (renamed `ARCHIVED — …`, hidden, moved to y + height + 400); the newer frame is the live one.

| Archived (older) | Live (newer) | State |
|---|---|---|
| `6981:48879` DM default (desktop) | `7012:57260` | Everyone, read receipts on |
| `6981:49593` DM default (mobile) | `7013:57948` | same |
| `6981:49426` DM initial load (desktop) | `7012:57459` | loading |
| `6981:49717` DM initial load (mobile) | `7013:58132` | loading |
| `6991:53454` Privacy Adult (desktop) | `7014:58155` | adult, Public profile on |
| `6991:55384` Privacy Adult (mobile) | `7014:58537` | same |

Not pairs (different states with similar names): `6981:49060` (radio saving) and `6981:49242` (radio failed) against `7012:57356` (switch saving) and `7012:58176` (switch failed).

## 6. Layers archived (hidden inside each frame's ARCHIVED group)

Old Back arrows (replaced by the 24 x 28 back frame), old Switch instances (replaced by the new switch), link underline rectangles, pill marks, "Underline mark" in Blocked back links, the old load-error and dialog-error texts (replaced by the bar-and-text banner), the old "Panel", "Header" and form pieces of the Download frames. Ids by frame:

`6981:48879` 7762:169960 7762:169969; `6981:49060` 7762:169998 7762:170007; `6981:49242` 7762:170036 7762:170045; `6981:49426` 7762:170077; `6981:49593` 7762:170102; `6981:49633` 7762:170139; `6981:49674` 7762:170176; `6983:48741` 7762:170569 7762:170578; `6983:48904` 7762:170585 7762:170594; `6983:49067` 7762:170601 7762:170610; `6983:49228` 7762:170618; `6983:49391` 7762:170636; `6983:49415` 7762:170649; `6983:49439` 7762:170662; `6991:53454` 7761:166740 7761:166780 7761:166790 7761:166793 7761:166803; `6991:53687` 7761:166847 7761:166857 7761:166860 7761:166874 7761:166886 7761:166868; `6991:55384` 7761:167230 7761:167270 7761:167280 7761:167283 7761:167293; `6991:55475` 7761:167337 7761:167347 7761:167350 7761:167364 7761:167376 7761:167358; `7012:57260` 7762:170226 7762:170235; `7012:57309` 7762:170266 7762:170275; `7012:57356` 7762:170304 7762:170314; `7012:57459` 7762:170345; `7012:58176` 7762:170364 7762:170376; `7013:57948` 7762:170411; `7013:57992` 7762:170448; `7013:58038` 7762:170484; `7013:58083` 7762:170524; `7014:58155` 7761:166904 7761:166944 7761:166954 7761:166957 7761:166967; `7014:58249` 7761:166985 7761:167023 7761:167033 7761:167036 7761:167046; `7014:58345` 7761:167065 7761:167105 7761:167115 7761:167118 7761:167128; `7014:58440` 7761:167149 7761:167189 7761:167199 7761:167202 7761:167212; `7014:58537` 7761:167394 7761:167434 7761:167444 7761:167447 7761:167457; `7014:58625` 7761:167475 7761:167513 7761:167523 7761:167526 7761:167536; `7014:58715` 7761:167555 7761:167595 7761:167605 7761:167608 7761:167618; `7014:58804` 7761:167639 7761:167679 7761:167689 7761:167692 7761:167702; `7764:156057` 7764:156413 7764:156423 7764:156426 7764:156436; `7764:156439` 7764:156788 7764:156798 7764:156801 7764:156811; `7764:157119` 7764:157332 7764:157342 7764:157345 7764:157355; `7764:157358` 7764:157564 7764:157574 7764:157577 7764:157587; `7764:157752` 7764:157970; `7764:158062` 7764:158234.

Blocked (new group `ARCHIVED — web-settings-compare-privacy`): `7764:158280` 7764:158497 7764:158501; `7764:158502` 7764:158719; `7764:158748` 7764:158826 7764:158830; `7764:158831` 7764:158909; `7764:158938` 7764:159166 7764:159193; `7764:159194` 7764:159283 7764:159310.

Groups named `ARCHIVED — web-settings-privacy restyle` (layers moved there by this branch are mixed with the Dev round's; not counted in the counts line): Blocked `6705:26172` 6705:26392 7762:173553; `6705:26427` 6705:26647 7762:173586; `6705:26659` 6705:26666 6705:26703 7762:173599; `6706:26580` 6706:26584 6706:26622 6706:26624 7762:173632; `6706:26650` 6706:26654 6706:26692 6706:26694 7762:173665; `6706:26697` 6706:26701 6706:26704 6706:26706 6706:26734 7762:173678. Download desktop `6991:53920` 6991:54149; `6991:54165` 6991:54394; `6991:54412` 6991:54641; `6991:54653` 6991:54882; `6991:54900` 6991:55129; `6991:55141` 6991:55370. Download mobile `6991:55566` 6991:55653 6991:55656 6991:55660 6991:55661 6991:55663; `6991:55665` 6991:55752 6991:55755 6991:55762 6991:55764; `6991:55766` 6991:55853 6991:55856 6991:55858 6991:55859; `6991:55861` 6991:55948 6991:55951 6991:55954 6991:55957 6991:55958 6991:55960; `6991:55962` 6991:56049 6991:56052 6991:56055; `6991:56057` 6991:56144 6991:56147 6991:56150 6991:56152.

## 7. Figma only (not in the code; archived, not deleted)

- The underline marks under the Blocked back links (a rectangle; the code draws a text underline).
- Old error texts with curly apostrophes in the Blocked frames (the code's strings use a straight one).
- The link underline rectangles under the Privacy "Manage blocked users", "Deactivate account", "Delete account" and "View consent status" links, and the dot mark inside the Approved pill (the code draws neither).
- The old 40 x 40 Back frames in Direct Messages, Your Posts (the code's arrow is a 28 tall text target) and the old switch instances (the code uses `SettingToggle`).
- The 44 px high error banner with a tint and radius (the code draws a bare 3px bar and text).

## 8. Copy fixes

| Frame | Old text | New text |
|---|---|---|
| `7764:158280`, `7764:158748` | Couldn’t load your blocked users. | Couldn't load your blocked users. |
| `7764:158938`, `7764:159194` | Couldn’t unblock that user. | Couldn't unblock that user. |
| `6991:54653`, `6991:55861` (Ready) | The download only works for a limited time. | The download only works for a limited time. Available until Dec 20, 2026, 12:00 PM. (the Dev sample date) |

The Direct Messages, Your Posts and Privacy strings were compared with the code's strings and match (curly apostrophes where the code has them). The `[COPY PENDING LEGAL REVIEW]` tags were left as the code has them. The new pending frame shows the Dev fixture address `parent@example.com`.

## 9. Premium rail check

The Settings Shell of all 48 desktop frames in scope draws the selected row (Privacy, third row) on the green tint (`brand/green-tint` at 12%) with a 3px green `Active bar` and navy text; none has a solid navy selected row. Fixes: **none needed**. The navy-filled rail in the older `web-settings-privacy/` Dev shots is the pre-premium rail and was not followed.

## 10. Text checks

Over the 96 frames in scope (78 existing and the 18 new; taken before the six older frames were archived): no text under 12px; no text outside its frame; text boxes that overlap: 22, all the same pair, the "Who can message me" legend and the "Choose who can start…" lead, whose line boxes overlap by 4px because the CSS gives the lead `margin: -8px 0 0` after a 4px legend margin (the glyphs do not touch). The known Blocked dialog-on-dimmed-page overlaps, listed per frame (count of dialog text against page text): `6705:26659` 5, `6706:26697` 10, `7764:158938` 8, `7764:159194` 11, `7880:197334` 5, `7880:197557` 5, `7880:197812` 11, `7880:197894` 10.

## 11. Dev screenshots opened and compared

Opened on both sides (Dev shot and Figma render): `dm-everyone-receipts-on`, `dm-receipts-saving`, `dm-saving-switch`, `dm-failed-switch`, `dm-loading` (desktop and the matching mobile frames, with the 390 shots of `dm-everyone-receipts-on`, `dm-receipts-saving`, `dm-failed-switch`, `dm-loading`), `privacy-adult`, `privacy-under18`.

Measured (numbers from the Dev shot or the CSS against the Figma values, no side-by-side render): `dm-default`, `dm-following`, `dm-none`, `dm-receipts-off`, `dm-failed-radio`, `dm-saving-radio`, `dm-loaderror`, `posts-on`, `posts-off`, `posts-saving`, `posts-failed`, `posts-loading`, `posts-loaderror`, `public-profile-on`, `export-form`, `download-data` (account folder, stale), `export-preparing`, `export-ready`, `blocked-list`, `blocked-empty`, `blocked-loading`, `blocked-loaderror`, `blocked-dialog`, `blocked-dialog-error`, `unblock-dialog-open`, `unblock-dialog-error`.

Rule only: `privacy-under18-approved`, `privacy-loading`, `privacy-loaderror`, `public-profile-off`, `public-profile-saving`, `privacy-public-off`, `privacy-public-saving`, `privacy-public-failed`, `privacy-public-loading`, `privacy-public-loaderror`, `export-requesting`, `export-wrongpw`, `export-toomany`, `export-failed`, `export-loaderror`, `export-expired`, `blocked-loadmore`, `unblock-dialog-busy`, `unblock-dialog-focused-cancel`. The ledger below is conservative: the per-state notes of the Download and Blocked work did not survive a compaction of the session, so those states are listed at the weaker level even if some were measured.

## 12. Ledger (pair list)

`dm-default` and `dm-following` are one state; so are `dm-saving-switch` and `dm-receipts-saving`, `privacy-public-off` and `public-profile-off`, `privacy-public-saving` and `public-profile-saving`, `unblock-dialog-open` and `blocked-dialog`, `unblock-dialog-error` and `blocked-dialog-error`. Dev shots are `<state>-after-1280` / `-390`; 390 shots exist for every state below.

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| dm-everyone-receipts-on | yes / yes | `7012:57260` / `7013:57948` | opened both | matched; geometry equal |
| dm-default, dm-following | yes / yes | `7883:186732` / `7883:187184` (new) | measured | matched by number |
| dm-none | yes / yes | `7883:186958` / `7883:187263` (new) | measured | matched by number |
| dm-receipts-off | yes / yes | `7012:57309` / `7013:57992` | measured | matched |
| dm-receipts-saving, dm-saving-switch | yes / yes | `7012:57356` / `7013:58038` | opened both | matched (the older shot shows a grey switch; the newer shot and the code do not) |
| dm-saving-radio | yes / yes | `6981:49060` / `6981:49633` | measured | matched; selected option differs (fixture) |
| dm-failed-switch | yes / yes | `7012:58176` / `7013:58083` | opened both | matched; switch value differs (fixture) |
| dm-failed-radio | yes / yes | `6981:49242` / `6981:49674` | measured | matched; selected option differs (fixture) |
| dm-loading | yes / yes | `7012:57459` / `7013:58132` | opened both | matched |
| dm-loaderror | yes / yes | `7764:157752` / `7764:157980` | measured | matched |
| posts-on | yes / yes | `6983:48741` / `6983:49391` | measured | matched by number |
| posts-off | yes / yes | `7883:187388` / `7883:187569` (new) | measured | drawn |
| posts-saving | yes / yes | `6983:48904` / `6983:49415` | measured | matched |
| posts-failed | yes / yes | `6983:49067` / `6983:49439` | measured | matched; Figma shows the switch Off, Dev shows On (fixture); the banner copy was not compared word by word |
| posts-loading | yes / yes | `6983:49228` / `6983:49461` | measured | matched |
| posts-loaderror | yes / yes | `7764:158062` / `7764:158244` | measured | matched |
| privacy-adult | yes / yes | `7014:58155` / `7014:58537` (older twins `6991:53454` / `6991:55384` archived) | opened both | matched except icons and the Download row (3 lines against 2) |
| privacy-under18 | yes / yes | `7886:186814` / `7886:187127` (new) | opened both | drawn; matched except icons |
| privacy-under18-approved | yes / yes | `6991:53687` / `6991:55475` | rule only | restyled; pill is now solid green |
| privacy-loading | yes / yes | `7886:187296` / `7886:187448` (new) | rule only | drawn; spinner size 24 estimated |
| privacy-loaderror | yes / yes | `7764:156814` / `7764:157590` | rule only | restyled |
| public-profile-on | yes / yes | `7014:58155` / `7014:58537` | measured | row 94 equals Dev |
| public-profile-off, privacy-public-off | yes / yes | `7014:58249` / `7014:58625` | rule only | restyled |
| public-profile-saving, privacy-public-saving | yes / yes | `7014:58345` / `7014:58715` | rule only | restyled |
| privacy-public-failed | yes / yes | `7014:58440` / `7014:58804` | rule only | restyled |
| privacy-public-loading | yes / yes | `7764:156439` / `7764:157358` | rule only | restyled |
| privacy-public-loaderror | yes / yes | `7764:156057` / `7764:157119` | rule only | restyled |
| export-form, download-data | yes / yes | `6991:53920` / `6991:55566` | measured | matched to the empty form |
| export-requesting | yes / yes | `7879:185484` / `7879:190422` (new) | rule only | drawn |
| export-wrongpw | yes / yes | `6991:54165` / `6991:55665` | rule only | restyled |
| export-preparing | yes / yes | `6991:54412` / `6991:55766` (also `7764:159498` / `7764:159927` still preparing) | measured | matched |
| export-ready | yes / yes | `6991:54653` / `6991:55861` | measured | matched; date copy added |
| export-toomany | yes / yes | `6991:54900` / `6991:55962` | rule only | restyled |
| export-failed | yes / yes | `6991:55141` / `6991:56057` | rule only | restyled |
| export-loaderror | yes / yes | `7764:159311` / `7764:159882` | rule only | restyled |
| export-expired | yes / yes | `7764:159689` / `7764:159973` | rule only | restyled |
| blocked-list | yes / yes | `6705:26172` / `6706:26580` | measured | matched |
| blocked-empty | yes / yes | `6705:26427` / `6706:26650` | measured | matched |
| blocked-loading | yes / yes | `7880:197168` / `7880:197781` (new) | measured | drawn |
| blocked-loaderror | yes / yes | `7764:158280` / `7764:158748` | measured | matched; copy fixed |
| blocked-loadmore | yes / yes | `7764:158502` / `7764:158831` | rule only | restyled |
| blocked-dialog, unblock-dialog-open | yes / yes | `6705:26659` / `6706:26697` | measured | matched |
| blocked-dialog-error, unblock-dialog-error | yes / yes | `7764:158938` / `7764:159194` | measured | matched; copy fixed |
| unblock-dialog-busy | yes / yes | `7880:197334` / `7880:197812` (new) | rule only | drawn from the CSS |
| unblock-dialog-focused-cancel | yes / yes | `7880:197557` / `7880:197894` (new) | rule only | drawn from the CSS (focus ring on Cancel) |

## 13. "Code only" interaction shots (not drawn; counted per page)

Direct Messages 4: `focus-radio`, `focus-switch`, `forced-dm-default`, `forced-dm-failed-switch`. Your Posts 1: `forced-posts-off` (`focus-switch` is shared). Privacy 3: `focus-privacy-row`, `forced-privacy-adult`, `forced-privacy-under18`. Blocked Users 4: `focus-unblock`, `forced-blocked-dialog`, `forced-blocked-empty`, `forced-blocked-list`. Download my data 3: `focus-download`, `forced-export-preparing`, `forced-export-ready`. Profile page (not in this family) 2: `profile-load-more-focus` and the content state `profile-posts-load-more`. Total 17 in scope; the Security overview shots (`focus-security-row`, `forced-security-overview`) are outside the brief. No hover or progress shot exists for these pages.

## 14. Not matched or not checked

- **Hash not equal** (section 1); cause likely a group made by another session, not proved.
- **Privacy icons.** Dev draws text glyphs (ⓘ, an envelope, a down arrow, ⊘, ⊗) at 18px in a 24 box; Figma draws solid icon vectors. Not changed.
- **Privacy Download my data row:** Figma 114 tall (the description wraps to 3 lines), Dev 94 (2 lines). The Figma chevron slot is 16 wide plus a 16 gap; the exact body width in Dev was not worked out. Not changed. The same difference shows on mobile (154).
- **Privacy under-18 frames:** Guardian approval row height was not measured against Dev (Figma 134 desktop).
- **Selected option and switch values** differ in some failed and saving frames from the Dev fixtures (Direct Messages radio failed, Your Posts failed); the state is the same, the fixture value differs. Not changed.
- **Spinner in the Privacy loading frames** is 24px, estimated from a contact sheet; Dev's size was not measured.
- **Mobile shell** was taken from the CSS and the 390 shots of Direct Messages, Blocked, Posts and Download; the back-bar chevron width and the exact text baseline were not measured.
- **Mobile `export-*` and Privacy states** (390 shots) were not opened; only their desktop twins were measured.
- No tablet shot was opened; no tablet frame exists. No hover, focus or forced-colours state was drawn except Cancel focus in the Blocked dialog.
- The Dev `-before` shots were not used.
- Safeguarding copy, fields and behaviour were not touched.

## 15. Lists for the register

- Frames restyled: 78. Frames drawn: 18 (section 4). Whole frames archived: 6 (section 5).
- Decision Log #806 supersedes nothing; it extends #797 (A7, the earlier Settings comparison). The Build Plan docx has no #806 row.
- Open: the hash cause; the Privacy icons and Download row; the weaker ledger entries; a pass that opens the rest of the 390 shots.
