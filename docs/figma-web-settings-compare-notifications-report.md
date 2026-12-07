# Figma: Settings comparison, Notifications and Display family (A8-C)

Figma plus docs only. No application code, test, migration, route, app copy or colour changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log **#800**, register **Section 337**.

**Not reached: the 58 tablet (820) screenshots (no tablet frame exists in this family and none was drawn, so none was compared), the 14 interaction shots (focus and forced colours, names under "Code only"), and a script comparison of every text string (strings were compared by eye in the opened pairs only). Every page of the family (Notification preferences, Email, Push, Filters, Muted accounts, Display hub, Density, Language, Accessibility, Data usage) and every state with a 1280 and a 390 shot was reached: 26 of the 36 ledger rows by opening the Dev shot and the Figma frame side by side, 10 by numbers and pixel differences.** The pull request is not opened by this report and nothing is merged.

Branch: the brief names `figma/web-settings-compare-notifications`; this session's harness fixes the branch at `claude/exciting-wright-erfy3b`, so the work is on that branch. The Dev screenshots were already on `main` (`docs/screens/web-settings-notifications/`, 202 files; `docs/screens/web-settings-followups/`, 92 files); the pass worked from them and from the shipped CSS (`SettingsNotificationsPage.css`, `SettingToggle.css`, `SettingsLayout.css`, `SettingsDisplayPage.css`).

Counts: `states in scope 36; opened both 26; measured 10; rule only 0; not reached 0; frames changed 51; frames drawn 4; layers archived 0`.

## Standing check

| | Before | After |
|---|---|---|
| Top-level count | 3412 | 3424 (+4 frames drawn here, -1 net for the group below, +9 frames from other sessions during the pass) |
| djb2-xor hash (first 2027 ids, `7230:71662` filtered out) | 1857274486 | **3527024778, explained**: the brief asks for one group around two top-level nodes, so ids `2930:10457` and `2930:10458` leave the top level and the group `7880:201030` takes index 136. The order of every other id is unchanged: the hash over the whole id list with the group removed is 1223272769 before (with the two ids removed) and after. |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Text under 12px, outside its frame, overlapping | n/a | none, over 56 frames (396 visible texts in the Content blocks; hidden layers and `ARCHIVED` layers ignored) |

Overlap check of every changed or new frame against all other top-level nodes: one hit, not caused by this pass: another builder's frame `7879:190422` (Settings, Download my data, Requesting, Mobile) sits on the existing Push "Could not load" mobile frame `7762:172727` (it overlapped before this pass; this pass grew `7762:172727` from 352 to 362 tall). Neither was moved (the Push frames stay where A7 put them). The five Push frames are at their A7 positions.

## Ledger

`how checked` uses only: opened both, measured, rule only, not reached. A row with two words gives the 1280 word then the 390 word. Dev shots are `<state>-after-1280.png` and `-after-390.png`; tablet (820) shots were not compared (no tablet frames).

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| prefs-default | notifications / both | `2926:9721` / `5696:8340` | opened both | matches after fixes (hub label, chevron, mobile shell) |
| email-default | both | `2927:10205` / `5696:8384` | opened both | matches after fixes (master row 114, sub-list margin) |
| push-on | both | `6990:54293` / `6990:55818` | opened both | matches after fixes |
| push-allowed-off | both | `6990:54466` / `6990:55850` | opened both | matches after the Off switch fix |
| push-not-asked | both | same as push-allowed-off | measured | content pixel-identical to push-allowed-off (only the app bar differs at 1280, nothing at 390) |
| push-blocked | both | `6990:54639` / `6990:55882` | opened both | matches (disabled switch already drawn) |
| push-unsupported | both | `6990:54814` / `6990:55915` | opened both | matches (desktop frame needed no change) |
| push-loading | both | `7762:172313` / `7762:172496` | opened both | matches after the loading area fix |
| push-load-error | both | `7762:172542` / `7762:172727` | opened both | matches after the error line fixes |
| push-saving | both | `7762:172775` / `7762:172971` | opened both | matches (this frame already draws the busy switch; no new frame needed) |
| push-save-error | both | `7762:173030` / `7762:173228` | opened both (1280), measured (390) | desktop matches; 390 has the same structure as `7762:173487`, not opened |
| push-dismissed | both | `7762:173289` / `7762:173487` | opened both | matches after the Off switch and error line fixes |
| filters-default | both | `6990:54979` / `6990:55939` | opened both | matches after row 90 / 130 |
| filters-on | both | `6990:55149` / `6990:55968` | opened both | matches |
| filters-saved | both | same as filters-on | opened both (1280), measured (390) | Dev shot opened: same content as filters-on; pixel difference limited to the switch column and app bar |
| filters-loading | both | `7762:170917` / `7762:171091` | opened both | matches after the 96px loading area |
| filters-load-error | both | `7762:171128` / `7762:171304` | opened both | matches after State wrapper |
| filters-saving | both | `7762:171343` / `7762:171526` | opened both | matches after the disabled-on switch |
| filters-save-error | both | `7762:171572` / `7762:171755` | opened both | matches |
| muted-default | both | `6990:55499` / `6990:56036` | opened both | matches (on, off, on) |
| muted-loading | both | **new** `7879:188581` / `7879:188791` | opened both | drawn from the Filters loading frame; matches |
| muted-load-error | both | `7762:171801` / `7762:171989` | opened both | matches |
| muted-saving | both | **new** `7879:188386` / `7879:188733` | opened both | drawn; matches (middle row disabled-on, "Saving…") |
| muted-save-error | both | `7762:172040` / `7762:172245` | opened both | matches after rows set to on, off, on |
| display-hub | both | `2922:5832` / `5649:8140` | opened both | matches after the hub fixes |
| density | both | `6304:15329` / `6303:15221` | opened both | matches after the value row offsets |
| language | both | `6304:15471` / `6303:15262` | opened both | matches after the ring fix |
| accessibility | both | `6304:15181` / `6303:15173` | opened both | matches after value row offsets and the mobile shell |
| data-usage | both | `6304:15615` / `6303:15307` | opened both | matches after the Autoplay switch (see "Not matched") |
| switches-on-off-muted | 1280 only | `6990:55499` | measured | pixel-identical to muted-default |
| switches-on-off-data-usage | 1280 only | `6304:15615` | measured | pixel-identical to data-usage |
| followups accessibility | both | `6304:15181` / `6303:15173` | measured | differs from the notifications shot only in the switch column and the app bar |
| followups data-usage | both | `6304:15615` / `6303:15307` | opened both (1280), measured (390) | the settled shot (Autoplay grey with a check); decides the Autoplay switch |
| followups email-notifications | both | `2927:10205` / `5696:8384` | measured | differs from email-default only in the switch column and the app bar |
| followups notif-rows | both | `6990:55499` / `6990:56036` | opened both (1280), measured (390) | same page as muted-default with the values flipped (off, on, off); the frame draws on, off, on |
| followups notif-rows-saving | both | `7879:188386` / `7879:188733` | opened both (1280), measured (390) | same state as muted-saving; the shot was taken mid-transition (switches still enabled colours) |

Rows with two words (push-save-error, filters-saved, followups data-usage, notif-rows, notif-rows-saving) count at their weakest width; the counts line is the tally of the rows as written in this table.

## Frames restyled in place (ids kept)

Desktop (25): `2927:10205`, `6990:54293`, `6990:54466`, `6990:54639`, `6990:54979`, `6990:55149`, `6990:55319`, `6990:55499`, `7762:170917`, `7762:171128`, `7762:171343`, `7762:171572`, `7762:171801`, `7762:172040`, `7762:172313`, `7762:172542`, `7762:172775`, `7762:173030`, `7762:173289`, hubs `2926:9721`, `2922:5832`, and the Display leaves `6304:15181`, `6304:15329`, `6304:15471`, `6304:15615`. Only `6990:54814` (Push, Not supported) needed no change.

Mobile (26): `5696:8340`, `5696:8384`, `5649:8140`, `6303:15173`, `6303:15221`, `6303:15262`, `6303:15307`, `6990:55818`, `6990:55850`, `6990:55882`, `6990:55915`, `6990:55939`, `6990:55968`, `6990:55997`, `6990:56036`, `7762:171091`, `7762:171304`, `7762:171526`, `7762:171755`, `7762:171989`, `7762:172245`, `7762:172496`, `7762:172727`, `7762:172971`, `7762:173228`, `7762:173487`.

Panel heights now equal the Dev panel (1280): prefs 424, display hub 424, Email 466, Push on/off 394, blocked 402, not supported 216, loading 240, load error 232, saving 438, save error 446, Filters 278 / 322 / 330, Muted 328 / 372 / 380, Display 328, Language 482, Accessibility 502, Data usage 462.

What differed and was fixed (found by numbers, then confirmed by looking):

- **Rows with a description (desktop and mobile)**: Dev row = 2 + 16 + 8 + title 20 + 4 + description lines of 20, so 90 with two lines and 114 for the Email master row (a note under the description); the frames drew 80 and 104. Title line height 18 (auto) to 20; text block padding 4 above and below. Every panel and the content below moved with it.
- **Error lines**: Dev is Inter 13/20 (the frames drew 14/22), 28 tall (30), with the 3px alert bar the full 28 (22). The line and the "Try again" button now sit in a 12px group (was a 24px content gap); the button label line height 24 to 20.
- **Loading**: the spinner sits centred in a 96px area (the frames drew it left, 32 tall).
- **Switches**: Dev's enabled Off switch is a white track with a 1px navy 60% border and a navy 60% knob (`color/border/field`); the frames drew the disabled look (grey track, navy knob) for every Off. 14 desktop and mobile frames now draw the Off switch as Dev does; the disabled-off look stays where Dev disables the switch (Blocked, Turning on, the four Email switches, the Accessibility and Data usage switches). Disabled-on (grey track, navy knob right, white check) is drawn for Filters, Saving, the new Muted, Saving frames and the Data usage Autoplay switch. Muted "Could not save" had all three rows off; Dev shows on, off, on.
- **Email sub-list**: 16px margin before a 2px rule (the frame drew no margin and a 1px rule), 12 and 8 on mobile.
- **Hubs (both Hub frames and both widths)**: row label Inter 600 14/22 (the frames drew Montserrat 15); label to description gap 0; row padding 10 vertically; chevron 4px further right; mobile "Manage push notifications on your devices" fits one line (row 64, was 84).
- **Display leaves**: the value-plus-chevron rows (Display density, Text size, Image quality) sit 4px further right; gap between value and chevron 6 to 2.
- **Mobile shell (every mobile frame of the family, 26)**: page top padding 32 (was 20), back bar 44 tall with the label Inter 600 (was 24 tall, Inter 500), 16px gap to a panel block that holds the header and content at gap 24 (was one 24px gap). Mobile rows and callouts have 12px padding (were 16); the Quality filter description is held to 230px so it wraps on four lines as in the Dev shot (browser text is slightly wider than Figma's, which wrapped it on three).
- **Language rings (item 2 of the brief)**: the ring strokes were bound to `brand/navy` but rendered black (`#333333` at 4x: the paint's stored colour was used, not the variable). Re-bound; the unselected ring now renders `#535884` (navy 80% on the white ring fill), the colour of the Dev pixel; the selected ring is navy. Desktop and mobile Language frames, 8 rings.

## New frames (4)

Placed next to the Muted family with a 200px gap, overlap check run (no hit):

| id | name | follows Dev shot | position |
|---|---|---|---|
| `7879:188386` | Settings — Muted accounts — Saving | `muted-saving-after-1280` | 19680, 227000 |
| `7879:188581` | Settings — Muted accounts — Loading | `muted-loading-after-1280` | 21320, 227000 |
| `7879:188733` | Settings — Muted accounts — Saving — Mobile | `muted-saving-after-390` | 7080, 234200 |
| `7879:188791` | Settings — Muted accounts — Loading — Mobile | `muted-loading-after-390` | 7670, 234200 |

The busy and disabled switch states the brief lists: push-saving (the existing "Turning on" frames `7762:172775`, `7762:172971` already draw it and now match), push-blocked (existing, matches), notif-rows-saving (the new Muted Saving frames), switches-on-off-* (pixel-identical to muted-default and data-usage, covered by the Muted default and Data usage frames). No further frame was needed.

## Legacy heading (item 1 of the brief)

Group `7880:201030`, named `Settings — legacy title banner`, at index 136 (where the banner was), holds the banner `2930:10457` and the text `2930:10458`. Neither moved (offsets identical before and after, relative position unchanged), no character, size or colour changed. Group box: x -17888, y -10634, 24608 x 1048 (bottom -9586). No live Settings frame intersects it (the nearest live frames start at y -8884), and nothing else on the page intersects it either.

## Rail check

Over the 28 desktop frames of the family (the 26 original and the two new desktop frames): every frame has the premium rail (selected row green tint at 12% with the 3px bar and a semibold label, the other four rows white with a medium label). **Frames fixed: none** (no solid navy selected row found).

## Archived layers, older-name pairs, copy fixes

- Archived: none. Nothing was replaced by a newer frame and no drawn state is absent from the code.
- Older-name pairs resolved: none in this family.
- Copy fixes: none found. Strings were compared by eye in every opened pair; no difference between the frame and the Dev screenshot was seen. A scripted string comparison was not run.

## Figma only

- `6990:55319` and `6990:55997` (Muted accounts, three rows, all off, desktop and mobile): no Dev screenshot. The state is reachable (the user can switch all three off), so the frames stay. Founder's call if they should be archived.

## Code only (interaction shots, names only, not compared)

focus-button, focus-display-hub-row, focus-link-density, focus-row, focus-switch (5, Notification and Display pages); forced-colors-density, forced-colors-email, forced-colors-filters, forced-colors-filters-off, forced-colors-filters-on, forced-colors-language, forced-colors-prefs, forced-colors-push-blocked, forced-colors-push-on (9). No `hover-` or `progress-` shot is in this family's folders. The 820 shots (58 files) are not compared and no tablet frame exists in the family.

## Not matched or not checked

- **Tablet**: the 58 `-after-820` shots were not compared; no tablet frame exists for these pages and none was drawn (not in the "Draw these" list).
- **Data usage Autoplay switch: the two shots disagree.** `web-settings-notifications/data-usage-after-1280.png` (and the 390 one) shows the Autoplay switch green with no check and the enabled border; `web-settings-followups/data-usage-after-1280.png` shows it grey with a navy knob and a check, which is what `SettingToggle.css` renders for a disabled, checked switch. The first looks like a capture mid-transition (a disabled switch with the enabled border colour). The frames follow the second and the CSS. If the first is the intended look, the two Autoplay switches (`6304:15615`, `6303:15307`) need the green track back.
- **The shared Settings Toggle main component was not changed.** Its Off variant still draws the disabled look; the enabled Off look is a per-instance override in this family's frames only. Other Settings frames (Privacy, Account) that show an enabled Off switch still draw the grey disabled look. A component-level fix (an enabled Off variant) is the clean one and belongs to whoever owns the toggle.
- **1px vertical offset against every Dev shot**: Dev's panel and rail start at y 186 and the frames at 185 (the Dev app bar is 91 tall, the Figma app bar 90). Not changed: the app bar and the Settings Shell belong to another builder.
- **Text wrapping**: browser text is a little wider than Figma's, so a few descriptions wrap one word differently at 390 (the Push row, the hub Filters and Muted rows, some lead lines). Line counts and heights match, apart from the Quality filter description, which was held to 230px to match.
- **Chevron**: the Dev chevron is an 18px "›" glyph (thinner, about 4 x 8 ink); the frames draw a 16px icon with a 2px stroke. Position matches; weight does not.
- The mobile back bar chevron glyph size was not compared.
- Dev's loading shots show a green progress line at the top of the page (the app's route bar); not drawn, not this family's.
- `push-save-error` at 390, the 390 followups shots, `filters-saved` at 390, `push-not-asked` and the two `switches-on-off-*` shots were measured, not looked at.
- Focus and forced-colours states: not compared (no frame draws them).
- The three 18px-short frames A7 left are the Account builder's, not touched.
- The screenshot tool's download host is refused by the session proxy; frames were viewed through inline images (cropped by a temporary frame that was deleted each time; the top-level count was checked after each) and measured by node values.
- The Build Plan docx has no #800 row; this entry lives in the register and the status log, like #797. #800 resolves or supersedes no earlier Decision Log entry, so no forward pointer was added; it extends #797 and closes two of its open items (the legacy heading group and the Language rings).
