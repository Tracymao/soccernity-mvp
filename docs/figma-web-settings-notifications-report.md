# Figma: web Settings, Notification Preferences and Display, Language & Region (premium restyle)

Decision Log #730, register Section 303. Branch: the harness branch `claude/youthful-hamilton-0rezxf` (the brief named `figma/web-settings-notifications`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, copy source, route, schema or colour was changed. No new hue or hex: every fill, stroke and text colour in the new layers is bound to a `Soccernity Theme` variable; radius and spacing are bound to `Soccernity Spacing & Radius` wherever a variable with that value exists (spacing 0 has none).

## 0. What was matched to what (read this first)

- **Two passes.** The first pass (the first commit of this PR) was built from the code files and the brief, because the Dev screenshots were not on `main`. They landed while the PR was open (`docs/screens/web-settings-notifications/`, 202 files, with the Dev report `docs/web-settings-notifications-report.md`). I then opened them and **rebuilt every frame in a second pass** (below). The first-pass wrappers were my own layers and were replaced; the archives of the original layers were not touched.
- Screenshots opened and compared (all "after" at 1280 unless noted): `push-on`, `push-blocked`, `push-unsupported`, `push-save-error`, `language`, `accessibility`, `density`, `data-usage`, `prefs-default`, `display-hub`, `email-default`, `filters-saving`, `muted-saving`; at 390: `push-blocked`, `accessibility`, `filters-save-error`. **Not opened:** the 820 and 1024 captures, the "before" shots, the focus, forced-colours and 320/768 captures, `filters-*` (other states), `muted-*` (other states), `push-loading`, `push-load-error`, `push-saving`, `push-dismissed`, `push-allowed-off`, `push-not-asked`, `switches-*`. Frames for those states follow the code strings and the same component values, not their screenshots. I compared by eye; I did not measure pixels.
- Code files read: `NotificationPreferencesPage.tsx`, `NotificationFiltersPage.tsx`, `MutedAccountsPage.tsx`, `EmailNotificationsPage.tsx`, `PushNotificationsPage.tsx`, `NotificationToggleRows.tsx`, `useNotificationSettings.ts`, `DisplaySettingsPage.tsx`, `AccessibilityPage.tsx`, `DisplayDensityPage.tsx`, `LanguagePage.tsx`, `DataUsagePage.tsx`, `SettingToggle.tsx`, `settingsSections.ts` and the pre-Dev CSS. I did not re-read the merged CSS; the values below come from the Dev report's table (section 2 there) and the screenshots.
- Values drawn (second pass, from the Dev report and screenshots):
  - **Panel card** behind the content on desktop, drawn as the Account pair drew it: 660 wide at x 560, y 185, radius 16, 1px `color/icon/inactive` at 15%, fill `color/background/surface`, height content + 64. Content at x 592, y 217, 596 wide, gap 24. The 536-wide, card-less wrapper of the first pass was wrong.
  - Mobile has no card: 390 wide, side padding 32, top 20, the existing `Settings Back Bar — Mobile` kept.
  - Toggle rows: min height 56, padding 8 / 16, radius 12, 1px border `color/icon/inactive`, title Montserrat 600 15, description and note Inter 13 (the `Web/Body small` style, secondary text, not italic). Rows 8 apart.
  - Hub link rows (Notification Preferences and Display, `Web/*` Inter 13 description): padding 12 / 16, min 56 (about 64 with two lines), 16px chevron, rows 8 apart.
  - Disabled value rows (Text size, Display density, Image quality) and Language radio rows: fill `color/icon/inactive` (grey), navy text, no opacity. Radio ring 20px, 2px navy at 80%, dot 10px green; selected row 2px navy border.
  - Static (disabled) switches: the shared `Settings Toggle` with a 1px `color/border/field` edge on the track, no opacity; live switches are the component as is.
  - Callouts (Push): radius 12, padding 16, a 3px bar (navy; `semantic/alert` for Blocked), a 20px icon (info; bell-off; warning in alert red for Blocked), Inter 13 navy text. Display notes (Text size lives under Accessibility; the Language note): green tint, 1px border, no bar, no icon, navy text.
  - Buttons Try again and Check again: 48 tall, padding 0 / 24, radius 8, 1px `color/border/field`, Inter 600 15 (`Web/Nav label active`).
  - Error lines: navy Inter 14 text, 3px `semantic/alert` bar, 12px gap.
  - No shadow (no menu, popover or dialog); no focus ring (no frame shows one).
- Colours: every fill, stroke and text colour in the new layers is bound to a `Soccernity Theme` variable; radius and spacing are bound to `Soccernity Spacing & Radius` wherever a variable with that value exists. Green appears only in the switch track, the radio dot and the spinner arc, never in text.
- `color/border/inactive` (named in the brief) does not exist in this file. The grey used is `color/icon/inactive` (`VariableID:5097:2`), the same token the code (`--sn-icon-inactive`) uses.
- The family has **no tablet frames** (no Settings frame between 700 and 999 wide in these families), so none was restyled or drawn.

## 1. Frames restyled in place (ids kept), 30

Method for every frame: the old content wrapper (desktop `Panel` / `Account` / `Content Panel` / the Display hub wrapper; mobile `Content`) was moved into a new hidden child `ARCHIVED — pre-premium layers (2026-12-05)` at `y = frame height + 400` (not deleted). A new content wrapper was built, and then, after the Dev screenshots landed, rebuilt in place (the first-pass wrapper, my own layer, was removed). Desktop now has a `Panel card` and a 596-wide `Content` (section 0). Mobile has a 390-wide `Content` with 32px side padding and the existing `Settings Back Bar — Mobile` instance kept; the `Settings Top Bar — Mobile` instance is untouched. The `Settings Shell` instance (title, rail, navbar) on every desktop frame is untouched, and its current version (the Account pair's card rail) is what the frames show.

| Frame id | Frame name | Current content wrapper | Archive frame | Old wrapper (archived) |
|---|---|---|---|---|
| `2926:9721` | Settings — Notification Preferences | Content `7789:266` + Panel card `7789:295` | `7761:168050` | `2926:9826` |
| `5696:8340` | Settings — Notification Preferences — Mobile | Content `7789:301` | `7761:168080` | `5696:8345` |
| `2927:10205` | Settings — Email Notifications | Content `7789:467` + Panel card `7789:499` | `7761:168173` | `2927:10310` |
| `5696:8384` | Settings — Email Notifications — Mobile | Content `7789:505` | `7761:168206` | `5696:8389` |
| `6990:54293` | Settings — Push Notifications — On | Content `7789:674` + Panel card `7789:696` | `7761:163303` | `6990:54449` |
| `6990:55818` | Settings — Push Notifications — On — Mobile | Content `7789:702` | `7761:163325` | `6990:55820` |
| `6990:54466` | Settings — Push Notifications — Off | Content `7789:861` + Panel card `7789:881` | `7761:166464` | `6990:54622` |
| `6990:55850` | Settings — Push Notifications — Off — Mobile | Content `7789:887` | `7761:166484` | `6990:55852` |
| `6990:54639` | Settings — Push Notifications — Blocked by browser | Content `7789:1044` + Panel card `7789:1065` | `7761:166505` | `6990:54795` |
| `6990:55882` | Settings — Push Notifications — Blocked by browser — Mobile | Content `7789:1071` | `7761:166526` | `6990:55884` |
| `6990:54814` | Settings — Push Notifications — Not supported on this device | Content `7789:1229` + Panel card `7789:1241` | `7761:166538` | `6990:54970` |
| `6990:55915` | Settings — Push Notifications — Not supported on this device — Mobile | Content `7789:1247` | `7761:166550` | `6990:55917` |
| `6990:54979` | Settings — Filters — Quality filter off | Content `7789:1396` + Panel card `7789:1409` | `7761:166564` | `6990:55135` |
| `6990:55149` | Settings — Filters — Quality filter on | Content `7789:1547` + Panel card `7789:1562` | `7761:166580` | `6990:55305` |
| `6990:55939` | Settings — Filters — Quality filter off — Mobile | Content `7789:1568` | `7761:166594` | `6990:55941` |
| `6990:55968` | Settings — Filters — Quality filter on — Mobile | Content `7789:1586` | `7761:166610` | `6990:55970` |
| `6990:55319` | Settings — Muted accounts — Three rows (all off) | Content `7789:1738` + Panel card `7789:1761` | `7761:166634` | `6990:55475` |
| `6990:55499` | Settings — Muted accounts — Three rows (two on) | Content `7789:1899` + Panel card `7789:1926` | `7761:166662` | `6990:55655` |
| `6990:55997` | Settings — Muted accounts — Three rows (all off) — Mobile | Content `7789:1932` | `7761:166686` | `6990:55999` |
| `6990:56036` | Settings — Muted accounts — Three rows (two on) — Mobile | Content `7789:1960` | `7761:166714` | `6990:56038` |
| `2922:5832` | Settings — Display, Language & Region | Content `7790:266` + Panel card `7790:295` | `7761:168110` | `2910:7422` |
| `5649:8140` | Settings — Display, Language & Region — Mobile | Content `7790:301` | `7761:168140` | `5649:8145` |
| `6304:15181` | Settings — Accessibility | Content `7790:467` + Panel card `7790:497` | `7761:168237` | `6304:15299` |
| `6303:15173` | Settings — Accessibility — Mobile | Content `7790:503` | `7761:168268` | `6303:15178` |
| `6304:15329` | Settings — Display | Content `7790:670` + Panel card `7790:686` | `7761:168285` | `6304:15447` |
| `6303:15221` | Settings — Display — Mobile | Content `7790:692` | `7761:168302` | `6303:15226` |
| `6304:15471` | Settings — Language | Content `7790:845` + Panel card `7790:869` | `7761:168327` | `6304:15589` |
| `6303:15262` | Settings — Language — Mobile | Content `7790:875` | `7761:168352` | `6303:15267` |
| `6304:15615` | Settings — Data Usage | Content `7790:1036` + Panel card `7790:1068` | `7761:168385` | `6304:15733` |
| `6303:15307` | Settings — Data Usage — Mobile | Content `7790:1074` | `7761:168418` | `6303:15312` |

Mobile frame heights changed because the root is a hugging auto-layout (for example Push On 453 to 592, Notification hub 533 to 622, Data Usage 458 to 662). Desktop roots are fixed 1440 x 2517 and unchanged.

### 1a. Shared component edited: `Settings Toggle` (set `5694:8219`)

Both variants were restyled in place (ids kept): track 44 x 24, knob 20 x 20 at x 2 (Off) and x 22 (On), and the On variant gained a 12px `Check` glyph (`7761:156115`) on the knob, bound to `color/text/on-navy`. This is the one switch component the code mirrors (`SettingToggle`), and **it is used by 172 instances across the file, including Privacy and Security frames owned by other pairs in this round**, so those frames now show the 20px knob and the check as well. No frame size changed (the change is inside the component). Static switches add a 1px edge on their own instance only, not in the component. If another builder edits the same component, the later edit wins; re-check it when the pairs merge.

## 2. New frames, 26 (code states that no frame drew)

Each is a clone of a rebuilt frame with its content rebuilt from the code strings, then rebuilt again to the Dev look in the second pass. Placed in a clear band at the page's lower edge (desktop row y 608500, mobile row y 611417) because the family's own rows are full; move them next to their siblings if wanted. Frames marked * have a Dev screenshot that I did **not** open.

| Desktop | Mobile | State | Code source |
|---|---|---|---|
| `7762:170917` | `7762:171091` | Filters — Loading (32px spinner: tint ring, green arc) * | `NotificationToggleRows` `load === "loading"`, `LoadingState` |
| `7762:171128` | `7762:171304` | Filters — Could not load ("Couldn’t load your settings." + Try again) * | `load === "error"` |
| `7762:171343` | `7762:171526` | Filters — Saving (switch on, "Saving…") compared with `filters-saving` | `saving.size > 0`; the hook flips the value at once |
| `7762:171572` | `7762:171755` | Filters — Could not save (switch back off, error line) * | `saveFailed` |
| `7762:171801` | `7762:171989` | Muted accounts — Could not load * | same component |
| `7762:172040` | `7762:172245` | Muted accounts — Could not save * | same component |
| `7791:2034` | `7791:2195` | Muted accounts — Loading * | same component |
| `7791:2219` | `7791:2401` | Muted accounts — Saving (first and third on, "Saving…") compared with `muted-saving` | same component |
| `7762:172313` | `7762:172496` | Push Notifications — Loading * | `view === "loading"` |
| `7762:172542` | `7762:172727` | Push Notifications — Could not load * | `view === "load-error"` |
| `7762:172775` | `7762:172971` | Push Notifications — Turning on ("Turning on…") * | `busy` |
| `7762:173030` | `7762:173228` | Push Notifications — Could not turn on (compared with `push-save-error`) | `message`, "Couldn’t turn on push notifications. Check your connection and try again." |
| `7762:173289` | `7762:173487` | Push Notifications — Not allowed * | `message`, "Notifications weren’t allowed, so push is still off. You can try again." |

The Dev screenshots `push-allowed-off` and `push-not-asked` are the Off view, which `Push Notifications — Off` already draws (the Dev report says the same).

## 3. Archived layers and frames

- Archived layers: the 30 old content wrappers in section 1 (ids in the last column), each inside its frame's `ARCHIVED — pre-premium layers (2026-12-05)` child (ids in the Archive column). Nothing was deleted.
- Archived whole frames: none. Frames already archived by earlier passes (`ARCHIVED — Settings — Push Notifications`, `— Muted accounts`, `— Filters`, `— Notification Preferences (By Type)` and their mobile twins) were left as they are.

## 4. Older-name pairs resolved

None. The family has no live older-name duplicate pair (the competing hub and the pre-W8 Push, Filters and Muted frames were archived by Decision Log #472 before this pass). `Settings — Display` (the density leaf) and `Settings — Display, Language & Region` (the hub) are different pages, not a pair.

## 5. Figma only (archived, not deleted; the founder decides whether to build)

- The **back arrow** (a 24px `arrow-back` at the top of the desktop panel). The code does not draw it (`PushNotificationsPage.tsx` says the shell already carries navigation). Archived inside the old wrapper in 14 desktop frames: `2926:9721`, `2927:10205`, `6990:54293`, `6990:54466`, `6990:54639`, `6990:54814`, `6990:54979`, `6990:55149`, `6990:55319`, `6990:55499`, `6304:15181`, `6304:15329`, `6304:15471`, `6304:15615`.
- On the same 14 frames, any prototype link that lived on the old hub rows or back arrow went with the archived layers and was not recreated (section 9).

## 6. Copy fixes (code wins; frame, old text, new text)

Every other string already matched the code exactly (the script compared every visible old text with the new text).

| Frame id | Old text | New text |
|---|---|---|
| `5696:8340` | "Choose whose notifications you don't want to see." (straight apostrophe) | "Choose whose notifications you don’t want to see." |
| `2926:9721` | no lead and no row descriptions (the frame drew only the four labels) | lead "Choose how you’d like to hear from Soccernity." and the four row descriptions the code renders |
| `2922:5832`, `5649:8140` | "Display, Language and Region" | "Display, Language & Region" |
| `2927:10205` | "Email notification" (title) | "Email notifications"; lead "Manage the emails Soccernity sends you." and the "Not adjustable yet." note added |
| `6304:15471`, `6303:15262` | "Choose the language you'd like to use Soccernity in." (straight apostrophe) | "Choose the language you’d like to use Soccernity in." |
| `6304:15471`, `6303:15262` | "Only English is available today. The other options are illustrative — …" | "Only English is available today. The other languages are shown for reference; translations aren’t available yet." |
| `5696:8384`, `6304:15181`, `6303:15173`, `6304:15329`, `6303:15221`, `6304:15615`, `6303:15307` | "Not adjustable yet." notes absent or worded differently | the code's notes, for example "Not adjustable yet. Motion preferences aren’t available yet. This needs a client-side preference system first." |

Tag left as is: the Push frames carry "[COPY PENDING LEGAL REVIEW]" at the end of "Push notifications only say “You have a new notification”. Open Soccernity to see what it is." The code string (`PUSH_CONTENT_NOTE`) has no tag. I did not strip a legal-review marker and did not add any; the founder should decide whether the frame tag stays. Same text in the new Push state frames.

## 7. Standing check

| | Before | After (second pass) |
|---|---|---|
| Hash of first 2027 top-level ids (without `7230:71662`), djb2-xor | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3190 | 3313 (26 are mine; the rest were added by other builders during the session) |
| Frames touched | | 30 restyled + 26 new = 56 |
| Text under 12px (visible, outside `ARCHIVED` layers) | | 0 |
| Text outside its frame | | 0 |
| Overlapping text inside the new wrappers | | 0 |
| Content inside its Panel card (32px bottom padding) | | yes in all 28 desktop frames |

The brief's own figures (3119 and 3036) were already out of date when I started (3190); the count rises with other builders' frames. Two frames were resized temporarily to take a screenshot and restored; their child geometry was re-read afterwards and is unchanged.

## 8. Choices the brief left open

- Row titles and page titles are Montserrat 600; descriptions, notes, values, footnotes and buttons are Inter. Page title uses `Web/Title small` (20); the Dev screenshots show a similar size, but I did not measure it.
- Title and lead colours stay `color/text/secondary` and row titles `color/text/primary`, as the code and the old frames have them.
- Disabled rows follow the Dev report: grey `color/icon/inactive` fill with navy text, not secondary text and not opacity. Static switches keep their look through the track edge and knob position.
- The Display note and the Language note use a 1px border on the green tint (from the screenshots). The underline under "Accessibility" is navy; the screenshot has a green underline, which Figma text cannot colour separately.
- Push permission states carry an icon (info, bell-off, a red warning triangle for Blocked); the Dev report says the code added the same three icons.
- Errors are navy text beside a 3px alert-red bar.
- The Email sub-rows keep a 1px `color/icon/inactive` rule on the left with a 16px indent (the first pass used 2px and 24px).
- A page's bottom padding and a footnote size of 13 (not 12) follow the screenshots by eye.

## 9. Not matched or not checked

- Only the screenshots named in section 0 were opened. For every other state the frame follows the code strings and the Dev report's values; none of those was compared with its screenshot.
- Nothing was compared at 820 or 1024 (no tablet frames exist and none was drawn), and nothing was measured: all comparisons were by eye, so a few pixels of padding or a type size could still differ.
- Not drawn: Push "Turning off…" and "Couldn’t turn off push notifications…"; the "Log in to manage …" status line each page shows without a session; any focus ring, hover lift or forced-colours view (the Dev folder has captures of them; no frame shows those states).
- The static "on" switch (Autoplay videos) and the disabled-live switches (Push Blocked, saving) are the shared component without extra styling, so a disabled live switch is not visibly dimmed.
- The `Settings Shell` component (`6339:16094`) and the mobile hub `Settings — Menu — Mobile` (`6289:15068`) were not edited by me; they belong to the Account pair, who restyled them (the frames show their current rail).
- Prototype links (hub row to leaf, back arrow) lived on the archived layers; the new rows carry none. The `NOTES — W8 Settings` frame (`6992:54626`, untouched; it quotes no size, colour or radius) says those links were re-pointed in #472; re-wire them if prototypes are used.
- New frames sit at the page's lower edge, far from the family.
- The "[COPY PENDING LEGAL REVIEW]" tag on the Push content note is in the frames and not in the code (the Dev screenshot `push-on` shows the note without the tag); I left it for the founder.
- The Build Plan docx has no #730 row (it was not edited); the row is in `docs/build-register.md` Section 7.

