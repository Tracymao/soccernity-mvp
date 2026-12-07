# A9-D: one Settings switch (Figma, web Settings family)

Date 2026-12-07. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `claude/figma-settings-switch-unify-z3di5b` (the brief names `figma/web-settings-switch-unify`; the session harness fixes the branch). Decision Log **#815**, register **Section 352**. The brief names #811 and Section 348; both were already taken on main by A9-A (#811, 348), A9-B (#812, 349), A9-C (#813, 350) and TRN-4F3 (#814, 351), so this pass is renumbered. No application code, test, copy string, route or colour changed; the only repo files changed are under `docs/`. The pull request is not merged.

## 0. Result in one paragraph

Every live switch in the Settings family is now an instance of one of the four Settings Toggle variants with no look override: **117 switches** (112 outside the specimen) in **78 touched frames**: 35 Off, 46 On, 33 Disabled off, 3 Disabled on. Before: 64 live instances of the set (44 with fill and stroke overrides, 20 clean instances still drawing the older looks), 48 plain-frame switches, and the 5 specimen switches. The set's two older masters (`State=Off`, `State=On`) were restyled in place to the shipped look and nothing was deleted. All 117 render the same as the specimen switch of their state (compared by script, see 5). Nothing else in these frames was restyled.

## 1. Gate and sources

- Gate: A9-A (PR #1159), A9-B (#1161) and A9-C (#1160) are all merged on `origin/main` (`72d3ccd` at the start, unchanged at the end). The brief's "stop if not on main" did not trigger.
- Shipped code read: `apps/web/src/pages/settings/SettingToggle.tsx` and `.css` (the brief names `components/`; the files live in `pages/settings/`), and how each page passes `checked`, `busy` and `disabled`: `PushNotificationsPage.tsx`, `NotificationToggleRows.tsx` with `useNotificationSettings.ts` (Filters and Muted), `EmailNotificationsPage.tsx`, `AccessibilityPage.tsx`, `DataUsagePage.tsx`, `DirectMessagesSettingsPage.tsx`, `YourPostsSettingsPage.tsx`, `PublicProfileRow.tsx`, `PrivacySettingsPage.tsx`, `TwoFactorAuthPage.tsx` with `twoFactor.css`.
- **Dev screenshots: none opened.** The Dev half is not on main (checked at the start and again at the end: no new commit, no screenshot folder). I worked from the code and the brief's values. In their place I rendered `SettingToggle.css` itself in Chromium at 8x (Off, On, Disabled off, Disabled on) and compared the Figma switch with that render by eye. That is my own render of the shipped CSS, not a Dev screenshot. Re-check when the Dev half lands.

The shipped switch, from the CSS: 44 x 24, border 1px `color/border/field`, radius full. Off: white track (`color/background/surface`), 20 knob in the field colour at (2, 2). On: green track (`brand/green`), field-colour border kept, `brand/navy` knob at (22, 2) carrying a white check. Disabled: track and border both `color/icon/inactive` (navy 15%), navy knob, check when on, no opacity. Busy: the base look unchanged.

## 2. Inventory (script, no pictures)

Scope: the 237 top-level frames named `Settings — …`, `Settings Shell / Back Bar / Top Bar` and `Privacy Settings`, not named `ARCHIVED …`. A switch is live when it and every ancestor is visible and none is an `ARCHIVED …` layer. The scan found three kinds: instances of the set (checked layer by layer against their master and against their override list), instances of other toggle components (none found), plain frames (a 44 x 24 pill with a 20 circle).

Before, live, by page:

| Page | Set instance, clean | Set instance, with look overrides | Plain frame | Loading skeleton (not a switch) |
|---|---|---|---|---|
| Email Notifications (d 4, m 4) | 0 | 8 | 0 | 0 |
| Two-Factor Auth (4 frames) | 0 | 4 | 0 | 0 |
| Accessibility | 0 | 4 | 0 | 0 |
| Data Usage | 0 | 4 | 0 | 0 |
| Direct Messages | 0 | 0 | 16 | 2 |
| Your Posts | 0 | 0 | 8 | 2 |
| Push Notifications | 6 | 6 | 0 | 0 |
| Filters | 2 | 6 | 0 | 0 |
| Muted accounts | 12 | 12 | 0 | 0 |
| Privacy | 0 | 0 | 24 | 2 |
| Specimen `7882:186711` | 5 (all clean, on the "(shipped)" variants) | 0 | 0 | 0 |
| **Total** | **25** | **44** | **48** | **6** |

(25 clean = 20 on the older masters + the 5 specimen. 64 live instances outside the specimen = 44 + 20.) Overrides found on the 44 (by field): `Track` strokes 38 (24 of them with `Track` fills as well), `Track` fills alone 2, `Knob` fills 22; plus 2 `name` and 2 `layoutPositioning` overrides on the instance itself, which are not look and were kept.

Whole file, for context: the set has 279 instances under 107 distinct top-level frame names. Beyond the live ones above they sit in hidden or `ARCHIVED …` layers inside live frames, in `ARCHIVED — Settings …` frames, in four hidden `Admin — Contest …` frames and in `TMP sheet` (hidden, another builder's). Those were not swept. The family's hidden and archived instances that carry overrides (112) keep them; the ones without overrides change look only because their master changed.

After, live, by page (instances of the four variants; zero plain frames; zero look overrides):

| Page | Off | On | Disabled off | Disabled on |
|---|---|---|---|---|
| Email Notifications | 0 | 0 | 8 | 0 |
| Two-Factor Auth | 2 | 2 | 0 | 0 |
| Accessibility | 0 | 0 | 4 | 0 |
| Data Usage | 0 | 0 | 2 | 2 |
| Direct Messages | 4 | 12 | 0 | 0 |
| Your Posts | 2 | 6 | 0 | 0 |
| Push Notifications | 8 | 2 | 2 | 0 |
| Filters | 4 | 4 | 0 | 0 |
| Muted accounts | 10 | 14 | 0 | 0 |
| Privacy | 4 | 4 | 16 | 0 |
| Specimen | 1 | 2 | 1 | 1 |
| **Total (117)** | **35** | **46** | **33** | **3** |

The 6 loading-skeleton rectangles (`Skeleton`, 44 x 24, `pvl-skeleton--switch` in the code) are placeholders, not switches, and were left as they are.

## 3. The component (set `5694:8219`, Settings Toggle)

Final variants, matching the code:

| Variant | Id | What it draws | How it got there |
|---|---|---|---|
| State=Off | `5694:8213` | Off | restyled in place (was the disabled look) |
| State=On | `5694:8216` | On, check on the knob | restyled in place (the check was a loose frame in the track area) |
| State=Off (shipped) | `7882:186681` | Off | kept |
| State=On (shipped, check on the knob) | `7882:186688` | On | kept |
| State=Disabled, off (shipped) | `7882:186696` | Disabled off | kept; the only Disabled off master |
| State=Disabled, on (shipped) | `7882:186703` | Disabled on | kept; the only Disabled on master |

Two pairs are now identical in look: **State=Off = State=Off (shipped)** and **State=On = State=On (shipped, …)**. Both of each pair were kept, as the brief says, and nothing was deleted or renamed. Removing the "(shipped)" pair would have changed the 3 specimen instances that use it. The sweep uses State=Off and State=On for every enabled switch; the specimen keeps the "(shipped)" ones.

Edits (all in place, ids unchanged):

- `State=Off`: Track fill `color/background/surface`, stroke `color/border/field` 1px inside, radius 12; Knob fill `color/border/field` at (2, 2).
- `State=On`: Track fill `brand/green`, same stroke; Knob `brand/navy` at (22, 2); the existing `Check` frame `7761:156115` (was 12 x 12, clipped, in the track) resized to the knob's 20 x 20 at (22, 2), no clip, and its vector `7761:156116` redrawn.
- Check geometry, all four checks: **I did not copy the specimen's check.** A8-A and A9-B drew it at (5.5, 10), 8.5 x 6.5, round caps, which sits about 4px low in the knob and is larger than the shipped one. The CSS check is a 4 x 8 box with a 2px right and bottom border, left 7, top 3 on the knob, rotated 45 degrees (the `::after` is content-box because the global `box-sizing` rule does not reach pseudo-elements). Worked out from that: the centre line runs (5.05, 8.707) to (8.586, 12.243) to (14.95, 5.879), 2px, butt caps, mitre join. Read off the 8x Chromium render, the check spans x 4.4 to 15.5 and y 5.3 to 13.5 of the knob; the Figma check, read off its own 8x render, spans the same to within the reading. This changes the specimen's own check too, because the specimen is made of instances. If the founder prefers the earlier check, the vector is `7882:186695` / `7882:186710` / `7761:156116`.
- Knob colour: the four "(shipped)" knobs were bound to `color/text/primary`, which turns white in Dark mode (a white check on a white knob). The CSS uses `brand/navy`, so the On and Disabled knobs are now bound to `brand/navy` (same value in Light, correct in Dark). No new colour.
- The set's description now states the four states and the no-override rule.

## 4. Sweep

- **64 live set instances** (outside the specimen): 45 changed, 19 already right. For each, the final variant came from the code, not from the look it had: Email Notifications, Accessibility and Data Usage are `disabled` in the code (Email and Accessibility off, Data saver off, Autoplay on), and Push "Blocked by browser" is `disabled`; everything else is enabled and takes On or Off from the knob. Frames that read differently from what they showed: Push "Turning on" (busy, base look, so Off) had drawn the grey disabled look; Filters "Saving" and the second Muted "Saving" row (busy keeps the base look, optimistic value On) had drawn a grey disabled On; Data Usage Autoplay (the stale Dev shot) had drawn grey with a field border; Email Notifications had drawn grey with a field border. Each was switched to the variant by `swapComponent`, then `resetOverrides()` on the instance, then name and `layoutPositioning` restored. No detach.
- **48 plain-frame switches** replaced by an instance of the right variant at the same index, position and layout settings, named as the old frame (`Switch — On`, `Switch — Off`, `Switch — Off (disabled)`). The plain frame, with its layers, was moved into a hidden `ARCHIVED — web-settings-switch-unify` frame placed at y + height + 400 in the same top frame (40 archive frames, ids in 9).
- Positions: both Two-Factor desktop frames `2926:8294` and `7673:145161` drew the switch absolutely at x 493 in a 533-wide clipped row, so its right 4px were cut off (the export came out 40 wide). Moved to x 489 (the row's right edge). This is the only position change; the mobile Two-Factor frames were already flush.

## 5. How "identical to the specimen" was checked

1. Layer values: for each of the 117, the resolved fills (colour, opacity, bound variable), strokes (weight, align, cap), radius, geometry, visibility and the check path of the instance, compared with its master: **0 differences**. Overrides other than the instance's own name and `layoutPositioning`: **0**.
2. Render: the SVG export of each instance, normalised (circle and 20 x 20 radius-10 rectangle treated as equal), compared with the specimen switch of the same state, numbers within 0.02: **0 differences** over 117. A switch cut by a clip would show as a width other than 44, so this also covers clipping. The six masters render the same as the specimen state.
3. A PNG byte comparison was tried first and discarded: instances at canvas y around 215,000 to 276,000 rasterise a fraction differently from the specimen at y -8,700 (float precision) although their SVG is identical.
4. A first pass of this check found that my master edits had stored placeholder literal colours under the right variable bindings (the master drew a navy On track in its own render while instances resolved green). Re-bound with each variable's real Light value; 1 and 2 above were re-run after that and are the numbers given.

## 6. Instance fingerprint (set `5694:8219`, id, width, height)

- Before: 279 instances, all 44 x 24, hash 1127859798 over the sorted `id,w,h` rows joined with `;` (djb2-xor as in the standing check). The full list is in `docs/figma-web-settings-switch-unify-fingerprint.txt`.
- After: the same 279 ids, all 44 x 24, **hash 1127859798, identical**; plus 48 new instances (the plain-frame replacements, ids `7916:189841` to `7916:190065`), all 44 x 24. Total 327. Per variant after: State=Off 163, State=On 125, Off (shipped) 1, On (shipped) 2, Disabled off 33, Disabled on 3.

## 7. Standing check

| | Before | After |
|---|---|---|
| Hash (djb2-xor, first 2027 ids without `7230:71662`) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3437 | 3437 |

No frame was added at top level (the archive frames are inside their frames).

Text checks, scripted, over the 78 touched frames (visible layers, nothing under an `ARCHIVED …` layer): 1,243 texts; none under 12px; none outside its frame; 16 overlapping pairs, all one per frame in the 16 Direct Messages frames: the 16px "Who can message me" title against its 13px lead, 4px of line box over 536px. That is the known pair A9-C recorded (18 four-pixel DM title touches); no text was touched here.

## 8. Looked at by eye

Cropped to the panel holding the switch, one frame per page at desktop (1440) and at 390, from the live frames, with the 8x render of the specimen On switch and the component set set against my Chromium render of the CSS:

| Page | Desktop | 390 | Switches seen |
|---|---|---|---|
| Push Notifications | On `6990:54293`, Off `6990:54466` | Blocked `6990:55882` | on, off, disabled |
| Filters | On `6990:55149` | Saving `7762:171526` | on (green) |
| Muted accounts | Two on `6990:55499` | Two on `6990:56036` | on, off, on |
| Data Usage | `6304:15615` | `6303:15307` | disabled off, disabled on |
| Accessibility | `6304:15181` | `6303:15173` | disabled off x2 |
| Privacy | Public profile On `7014:58155` | Public profile Off `7014:58625` | on, off, disabled (Marketing emails) |
| Direct Messages | Read receipts On `7012:57260` | Off `7013:57992` | on, off |
| Your Posts | On `6983:48741` | Off `7883:187569` | on, off |
| Email Notifications (the Notification Preferences leaf) | `2927:10205` | not viewed (same switch, checked by script) | disabled off x4 |
| Two-Factor | On `7673:145161` (the moved switch) | Off `5696:8213` | on, off |

Not viewed: Notification Preferences landing and Download my data: neither has a switch in any live frame.

## 9. Ids

Frames touched (78): the 38 swept frames `2927:10205 2926:8294 5696:8213 5696:8384 6303:15173 6303:15307 6304:15181 6304:15615 6990:54293 6990:54466 6990:54639 6990:54979 6990:55149 6990:55319 6990:55499 6990:55818 6990:55850 6990:55882 6990:55939 6990:55968 6990:55997 6990:56036 7673:145161 7673:145277 7762:171343 7762:171526 7762:171572 7762:171755 7762:172040 7762:172245 7762:172775 7762:172971 7762:173030 7762:173228 7762:173289 7762:173487 7879:188386 7879:188733` (7879:188386 and 7879:188733 are the two Muted "Saving" frames) and the 40 plain-replacement frames below. The set, its masters and the specimen's instances changed by their master.

Archive frames (top frame > `ARCHIVED — web-settings-switch-unify`, hidden, y + height + 400): `6981:49060>7916:189846`, `6981:49242>7916:189852`, `6981:49633>7916:189858`, `6981:49674>7916:189864`, `6983:48741>7916:189870`, `6983:48904>7916:189876`, `6983:49067>7916:189882`, `6983:49391>7916:189888`, `6983:49415>7916:189894`, `6983:49439>7916:189900`, `6991:53687>7916:189904`, `6991:55475>7916:189908`, `7012:57260>7916:189914`, `7012:57309>7916:189918`, `7012:57356>7916:189922`, `7012:58176>7916:189928`, `7013:57948>7916:189934`, `7013:57992>7916:189938`, `7013:58038>7916:189942`, `7013:58083>7916:189948`, `7014:58155>7916:189954`, `7014:58249>7916:189961`, `7014:58345>7916:189968`, `7014:58440>7916:189977`, `7014:58537>7916:189986`, `7014:58625>7916:189993`, `7014:58715>7916:190000`, `7014:58804>7916:190009`, `7764:156057>7916:190016`, `7764:156439>7916:190020`, `7764:157119>7916:190024`, `7764:157358>7916:190028`, `7883:186732>7916:190034`, `7883:186958>7916:190040`, `7883:187184>7916:190046`, `7883:187263>7916:190052`, `7883:187388>7916:190056`, `7883:187569>7916:190060`, `7886:186814>7916:190064`, `7886:187127>7916:190068`.

Archived plain frames and their replacements (old frame id > new instance id : variant): `7882:186944>7916:189841:on`, `7882:186952>7916:189847:on`, `7883:186502>7916:189853:on`, `7883:186506>7916:189859:on`, `7883:187346>7916:189865:on`, `7883:187354>7916:189871:on`, `7909:193635>7916:189877:on`, `7883:187376>7916:189883:on`, `7883:187380>7916:189889:on`, `7909:193639>7916:189895:on`, `7884:186887>7916:189901:disabled off`, `7884:186932>7916:189905:disabled off`, `7882:186965>7916:189909:on`, `7882:186973>7916:189915:off`, `7909:2035>7916:189919:off`, `7909:1750>7916:189923:on`, `7883:186511>7916:189929:on`, `7883:186515>7916:189935:off`, `7909:2048>7916:189939:off`, `7909:1758>7916:189943:on`, `7884:186891>7916:189949:on`, `7884:186894>7916:189955:disabled off`, `7884:186898>7916:189958:off`, `7884:186900>7916:189962:disabled off`, `7899:193826>7916:189965:off`, `7884:186907>7916:189969:disabled off`, `7884:186911>7916:189972:on`, `7884:186914>7916:189978:disabled off`, `7884:186935>7916:189981:on`, `7884:186938>7916:189987:disabled off`, `7884:186941>7916:189990:off`, `7884:186943>7916:189994:disabled off`, `7899:193828>7916:189997:off`, `7884:186949>7916:190001:disabled off`, `7884:186952>7916:190004:on`, `7884:186955>7916:190010:disabled off`, `7884:186918>7916:190013:disabled off`, `7884:186922>7916:190017:disabled off`, `7884:186958>7916:190021:disabled off`, `7884:186961>7916:190025:disabled off`, `7883:186750>7916:190029:on`, `7883:186976>7916:190035:on`, `7883:187195>7916:190041:on`, `7883:187274>7916:190047:on`, `7883:187567>7916:190053:off`, `7883:187601>7916:190057:off`, `7886:186896>7916:190061:disabled off`, `7886:187205>7916:190065:disabled off`.

New frames: none. Older-name pairs resolved: none (this pass touched switches only; no frame was archived whole). Copy fixes: none (no text changed). Figma only: nothing archived as a Figma-only extra; see 10 for the Two-Factor switch.

## 10. Decisions, deviations and slips (read these)

1. **Two-Factor: the code ships a different control.** `TwoFactorAuthPage.tsx` draws the Authenticator app state with its own `tf-toggle` (`twoFactor.css`): a read-only `role="img"` indicator, 44 x 24, grey track (`--sn-icon-inactive`) or green, navy knob, **no border, no check**, not `SettingToggle`. The four live Two-Factor frames carried a switch in the Settings Toggle set, so the brief's "one switch" sweep gave them Off and On like every other page. That is the brief's reading, not what the code draws today. Open for the founder or the Dev half: either the code's indicator moves to `SettingToggle` (then the frames are right) or these four switches should go back to the `tf-toggle` look.
2. **The check geometry and the knob binding of the "(shipped)" variants were changed** (3). Both are visible in the specimen. The knob colour is the same in Light.
3. **Two switches moved 4px** (4), the only position change.
4. **A slip, repaired.** While testing the reset on one instance I swapped `7791:1802` (Push "Could not turn on") to On without first deriving its state; its frame needs Off. It was put back on State=Off with no override (the final state) in the next call. No other instance was touched out of rule.
5. **A second slip, repaired** (5.4): placeholder literal colours in my first master edit.
6. **Skeletons.** The six `Skeleton` rectangles look like switches by size only; left unchanged (the code draws a skeleton in the loading state).
7. The disabled or enabled choice for each swept switch comes from the code (4), not from the look the frame had, because several frames had drawn a look that matches no code state (grey with a field border on Email, Accessibility and Data Usage; grey On on the Filters and Muted "Saving" frames; grey Off on Push "Turning on"). On or Off came from the knob position the frame already drew; no frame's on or off value was changed.

## 11. Not matched or not checked

- **No Dev screenshot was opened or compared.** Not one frame is claimed to match a code screenshot; the comparison is against the CSS and my own Chromium render of it.
- Two-Factor (10.1) is a known mismatch with the code's `tf-toggle`.
- Dark mode: not rendered. The knob binding was fixed on the strength of the variable values only.
- Hover and the 2px focus ring: the specimen frame is named for focus but draws none of it; no frame in the family shows a focus state, so none was drawn. Not changed.
- Hidden and archived instances (`ARCHIVED …` frames and layers, the four hidden `Admin — Contest …` frames, `TMP sheet`, which is another builder's) were not opened or swept. Those without overrides change look through their master; those with overrides keep them.
- Tablet frames: the family has none, so none were restyled.
- "Notification Preferences" (the landing) and "Download my data" have no live switch; nothing to check there. The Email Notifications leaf stands in for the Notification Preferences check.
- The row label of each switch was read for the by-eye frames only, not for all 117.
- The Build Plan docx has no #815 row (the `.docx` is not editable here). The pull request is not merged.
