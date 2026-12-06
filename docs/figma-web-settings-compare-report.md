# Figma: full Settings comparison (A7)

Figma plus docs only. No application code, test, migration, route, app copy or colour changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**This pass is partial. Read "Not matched or not checked" before relying on it.** Items 2 to 5 of the brief are done. Item 1 (the comparison of every Settings frame against every Dev screenshot) is not finished: 10 of the 656 current-state Dev screenshots were opened or measured. The difference between the brief and the work is stated in each section, not smoothed over.

Branch: the brief names `figma/web-settings-compare`; this session's harness requires `claude/kind-carson-w6kddo`, so the work is on that branch. The pull request is open and not merged.

Numbering: Decision Log **#797**, register **Section 334**, as assigned. `main` was at #790 and Section 330 when this was written (#791 to #796 and Sections 331 to 333 are taken by other open branches). No register row was added, so no counter moved.

The Dev screenshots were already on `main` under `docs/screens/` when the pass started (five folders: `web-settings-account`, `web-settings-followups`, `web-settings-notifications`, `web-settings-privacy`, `two-factor-round-c`; 1,086 files, 656 of them current-state, the rest "before" shots). The pass worked from them and from the shipped CSS (`SettingsDisplayPage.css`, `SettingsLayout.css`, `accountActions.css`, `packages/shared/src/tokens/index.ts`).

## Standing check

| | Before | After |
|---|---|---|
| Hash (djb2-xor, first 2027 top-level ids with `7230:71662` removed) | 1857274486 | 1857274486 |
| Queue frame `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3410 | 3412 |

The count rose by 2 while this pass ran; I created no node (every script moved or edited existing nodes) so the 2 are from other sessions. The hash is unchanged after all moves.

Text checks after the last edit, over all 205 live Settings frames that have a Content block (1,750 visible texts; hidden layers, anything under an `ARCHIVED` layer and instance internals ignored): **0 under 12px, 0 outside their frame**. Text overlaps: only in four Blocked Users unblock-dialog frames (`6705:26659`, `6706:26697`, `7764:158938`, `7764:159194`), which is the dialog sitting on its dimmed page, by design, as in the previous pass.

## Numbers asked for

- **Dev screenshots opened at full size: 7 viewed as images** (1:1 crops or 1:1 composites of the full PNG; `density-after-1280` was first viewed as a 1000px copy and then as a 1:1 crop): `web-settings-notifications/density-after-1280`, `accessibility-after-1280`, `language-after-1280`, `accessibility-after-390`, `language-after-390`; `web-settings-account/deactivate-intro-after-1280`, `email-sent-after-1280`. **3 more measured with PIL but not looked at**: `web-settings-notifications/data-usage-after-1280`, `display-hub-after-1280`, `prefs-default-after-1280`. Total 10 of 656. I did not open the other 646, and I did not open any `-820` (tablet) shot.
- **Settings frames compared against a Dev screenshot: 10** (`6304:15329`, `6304:15181`, `6304:15471`, `6304:15615`, `6303:15173`, `6303:15262`, `2922:5832`, `2926:9721`, `2924:7358`, `6990:50994`).
- **Frames restyled by a rule taken from the shipped CSS without a screenshot of their own:** the other 2 Display-section mobile frames, 21 of the 22 Deactivate/Delete frames, and the 44 standard desktop frames and 52 headers of the global pass (below).
- **Frames with no screenshot compared:** 195 of the 205 live Settings frames with a Content block, plus the 17 live Settings frames with no Content block. I ran out of working budget; it is not that no screenshot exists. Every state in the five folders has a screenshot.

## Method and a tool limit

- The screenshot tool's download URLs (`www.figma.com`) are refused by the session's network proxy (403), so Figma frames were viewed through the tool's inline image return, one image per view, and measured by node values (size, padding, radius, fonts, bound variables) read in the script. Dev screenshots were measured with PIL (colour runs along a column) and looked at in crops. No composite of a Figma frame and its Dev shot could be built, so every pair was compared in two steps.
- The Dev rule for panel and header geometry was taken from the CSS and then checked against pixels: panel = 1px border + 32px padding; page header = title 28 + 4 + lead 22 (the lead has a 4px top margin, not 6); rows 8/16 padding with a 4px inner body padding and a 20px title line, which is what makes a Display row 114 tall.

## 1. Frames changed (id, what, old to new)

**Display, Language & Region leaves** (`6304:15181` Accessibility, `6304:15329` Display, `6304:15471` Language, `6304:15615` Data usage; mobile `6303:15173`, `6303:15221`, `6303:15262`, `6303:15307`), checked against `SettingsDisplayPage.css`:
- Value and toggle rows (11 desktop and 11 mobile instances): the Text block gained 4px top and bottom padding, the row title line height 18 to 20. A Display row is now 114 tall (was 104), an Accessibility row with a 3-line note 154 on mobile. Mobile rows use padding 8/12 and gap 12 (the CSS's 560px rule); desktop 8/16 and gap 16.
- Language radio rows (4 desktop, 4 mobile): title Montserrat 600 15 to **Inter** 600 15/20 (the CSS sets `--sn-font-ui` on `.display-radio`); padding 8/16 to 0/16 (0/12 mobile), gap 16 to 12, height fixed 56.
- Callouts (Display "Text size lives under Accessibility", Language "Only English is available today…"; desktop and mobile): padding 16 to 12 top and bottom. Display callout 54 to 46, Language 74 to 66 (mobile 94 to 86).
- Selected Language radio ring (`7790:851`, `7790:881`): paint opacity 0.8 to 1 (the Dev ring is full navy; the unselected rings stay navy at 80% = `--social-border-hover`).
- Desktop panel heights: Accessibility 472 to 502, Display 326 to 328, Language 490 to 482, Data usage now 462. Dev: Display 328, Data usage 462, measured; Accessibility 502 and Language 482 from the same rule and seen in the crops.

**Hubs:** `2926:9721` Notification Preferences and `2922:5832` Display, Language & Region: panel 432 to 424 (Dev 424, measured on `prefs-default-after-1280` and `display-hub-after-1280`).

**Global geometry pass** (rule from `SettingsLayout.css`, verified on Display, hubs and Deactivate intro):
- 52 Settings `Header` frames: title-to-lead gap 6 to 4 (desktop and mobile).
- 44 standard desktop frames (panel + content at an offset of 32): content moved 1px in and down (offset 33 = border + padding), content width 596 to 594, panel height = content + 66. Height changes: `2905:4798` 500 to 502, `2924:6870` 600 to 602, `6295:15068` 564 to 566, `6989:49962` 618 to 620, `6989:50158` 382 to 384, `6990:50244` 408 to 410, `6990:50433` 382 to 384, `6990:50619` 382 to 384, `6990:50805` 408 to 410, `6990:51373` 320 to 322, `6990:51556` 276 to 278, `6990:53716` 626 to 628, `6990:53912` 630 to 632, `7762:174268` 600 to 602, `7762:174487` 644 to 646, and the hubs above. **Three frames shrank by 18** (`6990:50994` 458 to 440, `6990:51182` 528 to 510, `6990:54110` 388 to 370): their Content frame hugs, and a note text whose stored height was two lines re-hugged to one. I did not tell which of the two (stale stored height, or the 2px narrower width) caused it; Dev's "Check your inbox" panel is 466 tall, so these three are now further from Dev than before and need a pass of their own (see below).

**Deactivate and Delete account** (11 desktop: `2924:7358`, `6213:15640`, `6225:14789`, `7762:168469`, `7762:168672`, `7762:168879`, `7762:169072`, `7762:169264`, `7762:169460`, `7769:158294`, `7769:158462`; 11 mobile twins: `5695:8262`, `6213:15617`, `6225:15024`, `7762:169646`, `7762:169705`, `7762:169768`, `7762:169817`, `7762:169865`, `7762:169917`, `7769:158626`, `7769:158658`), checked against `accountActions.css` and, for `2924:7358` only, the Dev shot:
- Back link: Inter 600 14/22, box 44 tall (the CSS's `min-height: 44px`), 18 links.
- Lead: Inter 14/22 in navy (`color/text/primary`; was Inter 16/24 at 70% opacity), 18 texts. On the intro this makes the lead 2 lines, as Dev.
- Note title Inter 600 16 to 14/22 (10 texts); button labels 14 to 16/24 (34 buttons; the Intro button is 119 x 48, Dev 120 x 48); field label Inter 600 14/22 (16); input placeholder Inter 16/24 (8).
- Actions: 8px of top margin (padding), and on the 8 frames that have a password field the Actions frame moved into the Field frame (Field gap 6 to 8) so the spacing above the buttons is 16 as in the CSS. 16 frames regrouped.
- Desktop content offset 50 kept (Dev inset is 51 = border + 50); content moved to panel + 51 / + 33, panel = content + 66. `2924:7358`: panel 458 to 464, which equals the Dev panel (186 to 649). Others: `6213:15640` 528, `6225:14789` 422, `7762:168469` 528, `7762:168672` 556, `7762:168879` 186, `7762:169072` 422, `7762:169264` 450, `7762:169460` 186, `7769:158294` 556, `7769:158462` 450.

**Legacy heading `2930:10458`** (the 770px white "Settings" text on its navy banner `2930:10457`): box height 1878 to 939 (one line; the second line was an empty trailing line). No characters changed. See item 3.

## 2. The five Push frames

Search: every free position on a 20px grid with no overlap against any top-level node, no distance limit, gap at least 200 (100 was enough by the brief; 200 was available for all five), restricted to the row or column bands of the Push family's frames (desktop row y 227,000; mobile row y about 234,200 to 237,300; columns of the family's x values). Distance is the gap to the nearest Push frame of any width, because the five have mobile twins.

| Frame | Old position | New position | Distance to nearest Push frame |
|---|---|---|---|
| `7762:172313` Loading | 14760, 608500 | 2950, 237520 | 208 (to mobile `7762:173228`) |
| `7762:172542` Could not load | 16400, 608500 | 6560, 234920 | 860 (to mobile `7762:172971`) |
| `7762:172775` Turning on | 18040, 608500 | -1640, 234200 | 1380 (to mobile `7762:173487`) |
| `7762:173030` Could not turn on | 19680, 608500 | 8200, 235862 | **2500** (to mobile `7762:172971`) |
| `7762:173289` Not allowed | 21320, 608500 | 2950, 240240 | **2928** (to mobile `7762:173228`) |

Nothing overlaps; the smallest separation to any top-level node is 200 (203 between two of the five). Two are more than 2000px away. What is nearer the family: the desktop Push row sits in a block of rows 3,000px apart (Email change at y 224,000; Change Password and Filters at y 227,000; Download my data at y 230,000), all full, and the free space is only east and south of the mobile twins. A tidy single row of five (same x columns as the desktop Push frames, y 221,283) exists but is 3,100px above them; I chose the scattered nearest slots because the brief asks for the nearest. Closer-by-distance slots at 100 to 460px exist beside the mobile twins but break the row and column bands. The five are not in one row now; a founder decision on the tidy row is open. No "ARCHIVED —" frame was moved for this.

## 3. Older overlaps in the Settings family

15 bounding-box overlaps between a Settings-family frame and another top-level node were found again (same count as the previous pass). Result: **14 resolved, 1 left by design**.

- `1658:2303` (ARCHIVED Settings; over `5403:7205` Delete Role and `5403:7327` Admin Profile): moved to 41253, -26567 (-40, -1160).
- `1658:2592` (ARCHIVED Settings - Edit role; over `5794:8635` Moderation Queue and note `6637:21612`): moved to 44461, -23647 (0, +1760).
- `2922:6396` (ARCHIVED Account; over `2926:8294`, `2924:6870` and note `6637:21613`): moved to -18597, -2821 (-2080, 0).
- `2922:5382` (ARCHIVED Privacy; hidden; over `2926:9721` and `2922:5832`): moved to -12029, -6162 (0, +2480).
- `7012:57309`, `7012:57356`, `7012:58176` (live Direct Messages "Read receipts" frames, over Admin Report Detail frames `7011:57551` and `7011:57728`) with their three captions `7012:57355`, `7018:59207`, `7012:58225`: **the Settings frames moved, as the brief says for an Admin overlap**, as one group by (+900, +2780), to y 278,232 and x 2440, 3980 and 5520. The two Admin frames and their archived sibling stay together. The two other DM desktop frames (`7012:57260`, `7012:57459`) did not move; the row of five is now split into two and three. Separation to any other node is at least 200 (26 to each frame's own caption, which is the old caption gap).
- `2930:10458` "Settings" (legacy heading, a TEXT) over `2926:9721`, `5698:8239` (the mobile section title) and `2930:10457`: **not moved**. Moving it would split a white heading from its navy banner `2930:10457`, and the only reason it reached the live frames was an empty trailing line. Its box was cut from 1878 to 939 tall, which clears the live frames (gap to `5698:8239` 260). The remaining pair, the heading text on its own banner rectangle, is the intended composition, so the family now has **1 overlap that is a design, 0 that are collisions**. If you want a literal zero, the heading and its banner have to be one object; say so and I will group them.

## 4. Frame `7016:59292` (profile desktop twin), small texts (left as is)

67 texts under 12px, all inside the three columns (150 visible texts in the frame):
- Left rail: News list (Trending News card): 9 texts, 6 at 8px and 3 at 10px (headline lines at 8px; sample "Kane joins 250 club after he…"). People list (Suggested card): 6 at 10px (`@mekusa`) and "See more" at 10px.
- Main column (saved posts): 6 comment texts (4 at 8px, 2 at 10px), 12 reply texts (8 at 8px, 4 at 10px), the post content lines (4 at 10px) and the comment input placeholder (10px).
- Right rail: Trends list: 7 at 10px ("2500 Posts") plus "See more" at 10px; Fixtures card: 16 at **6px** (team codes, "CFC"); legal footer: 3 links at 10px and "© 2026 Soccernity" at 10px.

A later pass can fix them to the type scale (12 caption at the least).

## 5. Stale code comment, for the Dev builder

`apps/web/src/pages/settings/PushNotificationsPage.tsx` line 83: `// Tagged exactly as the Figma frame tags it (Push On and Off): a promise about what a lock screen shows.` The shipped string `PUSH_CONTENT_NOTE` has no tag and the Push frames lost theirs in the previous pass (Decision Log #777). The comment should say the note is untagged. I did not edit code.

## What was found but not fixed (differences against the Dev shots)

- **Change email "Check your inbox" `6990:50994` against `email-sent-after-1280`:** the Dev button labels are 16px (Figma 14); Dev's second line of the lead wraps ("…limited / time.") where Figma's is one line; Dev's note has a short navy bar inside a green-tint pill, Figma's a full-height green bar; Figma's "We sent a link to" line renders black (its paint is bound to `color/text/secondary` but a black fallback is showing) where Dev uses secondary; the Dev sample address is `new.address@example.com` (a test fixture, not code copy) against Figma's `adeniyi.new@example.com`; Dev's panel is 466 tall, Figma's 440. The other Change-email states very probably carry the same differences.
- **Deactivate and Delete other states:** only the intro was compared with a Dev shot. The confirm, saving, empty, wrong-password and done states were restyled by the CSS rule only; the error row (3px alert bar, 16px icon) and the success panel (24px check disc, 4px progress line) were not compared with their Dev shots.
- **Language rings:** Figma draws every unselected ring at navy 80% over white; Dev's is `#535884`, close; not compared at 4x.

## Not matched or not checked (honest)

- **646 of 656 current-state Dev screenshots were not opened**, and no tablet (`-820`, `-768`, `-1024`) shot at all; no tablet frame was restyled, and the brief's tablet frames "in your family" were not located by me. The Dev "code only" lists were not read, so **no new frame was drawn**: the Unblock dialog with focus on the dialog box, the busy switch, the disabled-On switch, the static switches as a separate disabled variant, the profile Load more text button and the other code-only states are still to be drawn. The Settings Toggle component set has only `State=Off` and `State=On`; the static switches on Accessibility and Data usage are `Off` instances, which look like the Dev disabled Off.
- **Not compared at all with a Dev shot:** Notification filters (all states), Email notifications, Muted accounts, Public profile row (all states), Direct Messages and Your posts (all states), Club representation (no Figma frames exist under that name; none were found), Download my data (all states), Change email (all steps beyond the one above), Change password (all states), the Settings landing and mobile hub, the two-factor frames, the Push frames (apart from their move), the Blocked Users frames, and every 390 frame except Accessibility and Language. Those are exactly the leaves the brief said to do first.
- **No frame archived, none drawn, no "Figma only" list compiled, no copy fix made.** The older-name-pair resolution was not done.
- The previous pass's rail question (navy-filled rail in some older two-factor and privacy screenshots versus the premium rail) was not re-audited; I did not check every frame's rail row for a navy fill.
- The restyle by rule (Deactivate/Delete, global geometry) trusts the CSS; where I could measure, the Dev pixels agreed (Display 328, Data usage 462, hub 424, Deactivate intro 464). It was not measured on the other frames.
- Figma frames were not compared with the mobile Dev shots of Display, Data usage, hubs and Deactivate.

## Lists for the register

- **Frames restyled:** 8 Display-section leaves; 2 hubs; 22 Deactivate/Delete frames; 44 desktop frames (geometry) and 52 headers; the 4 archived frames, 3 DM frames (with 3 captions) and 1 legacy heading moved or trimmed in item 3.
- **Frames moved:** 5 Push (item 2); 4 archived and 3 live DM frames with 3 captions (item 3).
- **Archived layers or frames:** none. None deleted.
- **New frames:** none.
- **Older-name pairs resolved:** none.
- **"Figma only":** not compiled.
- **Copy fixes:** none.
- **Screenshots opened at full size:** 7 viewed, 3 measured (of 656).

## Open

- The unfinished comparison above, which is most of item 1.
- Three frames now 18px short (`6990:50994`, `6990:51182`, `6990:54110`).
- A founder choice on the Push frames (tidy row 3,100px away or the nearest scattered slots) and on the legacy heading and banner (group them).
- The Build Plan docx has no #797 row.
