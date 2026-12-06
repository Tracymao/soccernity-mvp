# Figma: web Settings, Notification Preferences and Display, Language & Region (premium restyle)

Decision Log #730, register Section 303. Branch: the harness branch `claude/youthful-hamilton-0rezxf` (the brief named `figma/web-settings-notifications`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, copy source, route, schema or colour was changed. No new hue or hex: every fill, stroke and text colour in the new layers is bound to a `Soccernity Theme` variable; radius and spacing are bound to `Soccernity Spacing & Radius` wherever a variable with that value exists (spacing 0 has none).

## 0. What was matched to what (read this first)

- **No Dev screenshots exist.** `docs/screens/web-settings-notifications/` is not on `origin/main` (checked at the start and again just before writing this report: 0 files). So every frame was built from the code files and the brief values, and **no frame was compared with a code screenshot. I do not claim any frame matches a render.**
- Code files read: `NotificationPreferencesPage.tsx`, `NotificationFiltersPage.tsx`, `MutedAccountsPage.tsx`, `EmailNotificationsPage.tsx`, `PushNotificationsPage.tsx`, `NotificationToggleRows.tsx`, `useNotificationSettings.ts`, `DisplaySettingsPage.tsx`, `AccessibilityPage.tsx`, `DisplayDensityPage.tsx`, `LanguagePage.tsx`, `DataUsagePage.tsx`, `SettingToggle.tsx`, `settingsSections.ts`, and the CSS `SettingsNotificationsPage.css`, `SettingsDisplayPage.css`, `SettingToggle.css`, `SettingsLayout.css`, `components/loading/loading.css`. That CSS is the **pre-Dev** CSS (the Dev half had not landed). It still sets body text in Montserrat, draws rows without a card, and uses a 10px retry radius. Where it differs from the brief, the brief's look values were used (section 8 lists the choices).
- Look values drawn (from the brief): rows 56 tall minimum, radius 12, 1px border `color/icon/inactive` on a `color/background/surface` fill; switch 44 x 24 with a 20px knob and a check on the knob when on; radio rows with a 20px ring and a 10px dot, selected row with a 2px navy border; panels radius 12; inline buttons 40 tall, radius 8, border `color/border/field`; page title Montserrat 600 (`Web/Title small`, 20); row titles Montserrat 600 16; everything else Inter from the file's `Web/*` text styles (14, 13, 12); nothing under 12px; errors are navy text with a 3px `semantic/alert` bar and no red text; green is used only for the switch track, the radio ring and dot and the spinner arc, never for text. No shadow (no menu, popover or dialog in these frames).
- `color/border/inactive` (named in the brief) does not exist in this file. The grey used is `color/icon/inactive` (`VariableID:5097:2`), which is what the existing frames and the code (`--sn-icon-inactive`) use.
- The family has **no tablet frames** (no Settings frame between 700 and 999 wide in these families), so none was restyled or drawn.

## 1. Frames restyled in place (ids kept), 30

Method for every frame: the old content wrapper (desktop `Panel` / `Account` / `Content Panel` / the Display hub wrapper; mobile `Content`) was moved into a new hidden child `ARCHIVED — pre-premium layers (2026-12-05)` at `y = frame height + 400` (not deleted), and a new content wrapper was built at the same z-order slot. Desktop: `Panel`, 536 wide, at x 688, y 125 (the old widths were 533 to 552, and the Display hub wrapper sat at y 188). Mobile: `Content`, 390 wide, padding 20, with the existing `Settings Back Bar — Mobile` instance kept (moved into the new wrapper) and the `Settings Top Bar — Mobile` instance untouched. The `Settings Shell` instance (title, 5-row rail, navbar) on every desktop frame is untouched.

| Frame id | Frame name | New wrapper | Archive frame | Old wrapper (archived) |
|---|---|---|---|---|
| `2926:9721` | Settings — Notification Preferences | `7761:168021` | `7761:168050` | `2926:9826` |
| `5696:8340` | Settings — Notification Preferences — Mobile | `7761:168051` | `7761:168080` | `5696:8345` |
| `2927:10205` | Settings — Email Notifications | `7761:168141` | `7761:168173` | `2927:10310` |
| `5696:8384` | Settings — Email Notifications — Mobile | `7761:168174` | `7761:168206` | `5696:8389` |
| `6990:54293` | Settings — Push Notifications — On | `7761:163282` | `7761:163303` | `6990:54449` |
| `6990:55818` | Settings — Push Notifications — On — Mobile | `7761:163304` | `7761:163325` | `6990:55820` |
| `6990:54466` | Settings — Push Notifications — Off | `7761:166445` | `7761:166464` | `6990:54622` |
| `6990:55850` | Settings — Push Notifications — Off — Mobile | `7761:166465` | `7761:166484` | `6990:55852` |
| `6990:54639` | Settings — Push Notifications — Blocked by browser | `7761:166485` | `7761:166505` | `6990:54795` |
| `6990:55882` | Settings — Push Notifications — Blocked by browser — Mobile | `7761:166506` | `7761:166526` | `6990:55884` |
| `6990:54814` | Settings — Push Notifications — Not supported on this device | `7761:166527` | `7761:166538` | `6990:54970` |
| `6990:55915` | Settings — Push Notifications — Not supported on this device — Mobile | `7761:166539` | `7761:166550` | `6990:55917` |
| `6990:54979` | Settings — Filters — Quality filter off | `7761:166551` | `7761:166564` | `6990:55135` |
| `6990:55149` | Settings — Filters — Quality filter on | `7761:166565` | `7761:166580` | `6990:55305` |
| `6990:55939` | Settings — Filters — Quality filter off — Mobile | `7761:166581` | `7761:166594` | `6990:55941` |
| `6990:55968` | Settings — Filters — Quality filter on — Mobile | `7761:166595` | `7761:166610` | `6990:55970` |
| `6990:55319` | Settings — Muted accounts — Three rows (all off) | `7761:166611` | `7761:166634` | `6990:55475` |
| `6990:55499` | Settings — Muted accounts — Three rows (two on) | `7761:166635` | `7761:166662` | `6990:55655` |
| `6990:55997` | Settings — Muted accounts — Three rows (all off) — Mobile | `7761:166663` | `7761:166686` | `6990:55999` |
| `6990:56036` | Settings — Muted accounts — Three rows (two on) — Mobile | `7761:166687` | `7761:166714` | `6990:56038` |
| `2922:5832` | Settings — Display, Language & Region | `7761:168081` | `7761:168110` | `2910:7422` |
| `5649:8140` | Settings — Display, Language & Region — Mobile | `7761:168111` | `7761:168140` | `5649:8145` |
| `6304:15181` | Settings — Accessibility | `7761:168207` | `7761:168237` | `6304:15299` |
| `6303:15173` | Settings — Accessibility — Mobile | `7761:168238` | `7761:168268` | `6303:15178` |
| `6304:15329` | Settings — Display | `7761:168269` | `7761:168285` | `6304:15447` |
| `6303:15221` | Settings — Display — Mobile | `7761:168286` | `7761:168302` | `6303:15226` |
| `6304:15471` | Settings — Language | `7761:168303` | `7761:168327` | `6304:15589` |
| `6303:15262` | Settings — Language — Mobile | `7761:168328` | `7761:168352` | `6303:15267` |
| `6304:15615` | Settings — Data Usage | `7761:168353` | `7761:168385` | `6304:15733` |
| `6303:15307` | Settings — Data Usage — Mobile | `7761:168386` | `7761:168418` | `6303:15312` |

Mobile frame heights changed because the root is a hugging auto-layout (for example Push On 453 to 592, Notification hub 533 to 622, Data Usage 458 to 662). Desktop roots are fixed 1440 x 2517 and unchanged.

### 1a. Shared component edited: `Settings Toggle` (set `5694:8219`)

Both variants were restyled in place (ids kept): track 44 x 24, knob 20 x 20 at x 2 (Off) and x 22 (On), and the On variant gained a 12px `Check` glyph (`7761:156115`) on the knob, bound to `color/text/on-navy`. This is the one switch component the code mirrors (`SettingToggle`), and **it is used by 172 instances across the file, including Privacy and Security frames owned by other pairs in this round**, so those frames now show the 20px knob and the check as well. No frame size changed (the change is inside the component). If another builder edits the same component, the later edit wins; re-check it when the pairs merge.

## 2. New frames, 22 (code states that no frame drew)

Each is a clone of a rebuilt frame, with its content rebuilt from the code strings. Placed in a clear band at the page's lower edge (desktop row y 608500, mobile row y 611417) because the family's own rows are full; move them next to their siblings if wanted. No Dev screenshot existed, so each follows the code, not a screenshot.

| Desktop | Mobile | State | Code source |
|---|---|---|---|
| `7762:170917` | `7762:171091` | Filters — Loading (32px spinner: tint ring, green arc) | `NotificationToggleRows` `load === "loading"`, `LoadingState` |
| `7762:171128` | `7762:171304` | Filters — Could not load ("Couldn’t load your settings." + Try again) | `load === "error"` |
| `7762:171343` | `7762:171526` | Filters — Saving (toggle on and disabled, "Saving…") | `saving.size > 0`; the hook flips the value at once |
| `7762:171572` | `7762:171755` | Filters — Could not save (toggle back off, error line) | `saveFailed` |
| `7762:171801` | `7762:171989` | Muted accounts — Could not load | same component |
| `7762:172040` | `7762:172245` | Muted accounts — Could not save | same component |
| `7762:172313` | `7762:172496` | Push Notifications — Loading | `view === "loading"` |
| `7762:172542` | `7762:172727` | Push Notifications — Could not load | `view === "load-error"` |
| `7762:172775` | `7762:172971` | Push Notifications — Turning on ("Turning on…") | `busy` |
| `7762:173030` | `7762:173228` | Push Notifications — Could not turn on | `message`, "Couldn’t turn on push notifications. Check your connection and try again." |
| `7762:173289` | `7762:173487` | Push Notifications — Not allowed | `message`, "Notifications weren’t allowed, so push is still off. You can try again." |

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

| | Before | After |
|---|---|---|
| Hash of first 2027 top-level ids (without `7230:71662`), djb2-xor | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3190 | 3266 (22 are mine; the other 54 were added by other builders during the session) |
| Frames touched | | 30 restyled + 22 new = 52 |
| Text under 12px (visible, outside `ARCHIVED` layers) | | 0 |
| Text outside its frame | | 0 |
| Overlapping text inside the new wrappers | | 0 |

The brief's own figures (3119 and 3036) were already out of date when I started (3190); the count rises with other builders' frames.

## 8. Choices the brief left open

- Row titles and page titles are Montserrat 600; descriptions, notes, values, footnotes and buttons are Inter. Page title uses `Web/Title small` (20), where the pre-Dev code is 18 / 700.
- Title and lead colours stay `color/text/secondary` and row titles `color/text/primary`, as the code and the old frames have them.
- Disabled switches (Email, Accessibility, Data usage) keep the code's 0.6 opacity on the whole switch; the track is the grey `color/icon/inactive` when off. Their "Not adjustable yet." notes are navy, not secondary. The disabled Language radios keep the code's 0.85 row opacity. Value rows (Text size, Display density, Image quality) have no opacity (the code has none); the value is navy.
- Push permission states are panels with a 20px icon (info for the content note, ban for Blocked, bell-off for Not supported), drawn as 2px strokes in navy. The code draws no icon here; the brief asked for one. Blocked also carries the 3px `semantic/alert` bar (a non-text mark, as the code's alert callout does).
- Errors (Could not load, Could not save, push messages) are navy Inter 14 text beside a 3px alert-red bar. The pre-Dev code uses a navy bar for the save error; the brief says alert red. "Try again" and "Check again" are 40px inline buttons with a `color/border/field` border.
- Hub and Display rows are cards: label (Montserrat 600 16), description (Inter 14, secondary), a 16px chevron.
- The Email sub-rows keep a 2px `color/icon/inactive` rule on the left with 24px indent, as the code does.

## 9. Not matched or not checked

- No code screenshot was opened (none exists on `main`). Nothing here is compared with a render. When the Dev screenshots land, compare at least: Push On, Blocked and Not supported; Filters; Language; Data Usage; and the hub, at 1280, 820 and 390.
- The Dev CSS may change the look values (title size, row padding, retry radius, switch opacity). The frames follow the brief, not that CSS.
- The 820 and 1024 layouts were not drawn (no tablet frames exist and no Dev screenshot at 820).
- The `Settings Shell` component (`6339:16094`: "Settings" title, 5-row rail with radius 6 and 14px text) and the mobile hub `Settings — Menu — Mobile` (`6289:15068`) were not restyled; the shell is shared with Account, Privacy and Security frames owned by the other pair.
- Not drawn: Push "Turning off…" and "Couldn’t turn off push notifications…"; Muted accounts Loading and Saving; the "Log in to manage …" status line each page shows without a session; any focus ring (no frame shows a focus state).
- Prototype links (hub row to leaf, back arrow) lived on the archived layers; the new rows carry none. The `NOTES — W8 Settings` frame (`6992:54626`, left untouched; it quotes no size, colour or radius) says those links were re-pointed in #472; re-wire them if prototypes are used.
- New frames sit at the page's lower edge, far from the family.
- The disabled "on" switch (Autoplay videos) at 0.6 opacity reads washed out; the brief's "grey fill" rule was applied to the off track only.
- The Build Plan docx has no #730 row (it was not edited); the row is in `docs/build-register.md` Section 7.
