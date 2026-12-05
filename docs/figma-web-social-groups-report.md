# Figma: Community Groups, and the guardian email link boxes

Decision Log #710, build register Section 287. Branch: the harness branch `claude/admiring-bardeen-nlknoz` (the brief named `figma/web-social-groups`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, legal text or colour was changed. No `[COPY PENDING LEGAL REVIEW]` tag was added or removed. PR opened, not merged.

## 0. What was matched to what (read this first)

**The Dev half landed on `main` after my first pass. This report describes the second pass, done against the Dev screenshots.**

- First pass (before the Dev half existed): built from the shipped code and the brief's look values, no screenshot compared. That pass is superseded; sections 2 and 4 below describe what is in Figma now.
- Second pass: I re-checked `origin/main` and found `docs/screens/web-social-groups/` (`<state>-before|after-{1280,820,390}.png`) and the re-taken `docs/screens/emails-premium/`. Every frame in Part A was compared with the matching `*-after-*` screenshot, desktop against the 1280 image and mobile against the 390 image, and changed wherever they differed. **Where a frame and a screenshot differ, the screenshot won.** The screenshots (and `docs/web-social-groups-report.md`, the Dev report) are therefore the reference, not the brief's values, wherever the two disagree. Section 8 lists what I opened.
- Part B: the four email frames were compared with `guardian-consent-declined-desktop.png` (opened) and the HTML of all four templates. The lead-in sentences I had inferred are exactly what the templates carry (section 9). One mismatch was found and fixed (the link host).

Other differences between the brief and what exists:

- The brief says 14 frames. The file has **12** Community Groups frames (6 states, desktop and mobile) plus the Design Notes frame. There is no tablet frame in this family, so nothing at 820 or 1024 (the 820 screenshots were not used).
- Frame 3 was named "No Groups Yet for This City"; the brief names it "No Groups Yet for the Filter", and the code copy is "Nobody has started a Community Group for this yet". Renamed to the brief's name (ids unchanged).

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| djb2-xor hash of the first 2027 top-level ids (without `7230:71662`) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3036 | 3119 |
| Text audit (scripted: visible text only, not under `ARCHIVED`, not inside component instances) over the 12 restyled, 26 new and 4 email frames (42 frames, 744 text layers) | n/a | 0 under 12px, 0 outside its frame |
| New frames overlapping any existing top-level node, or each other | n/a | 0 |

3036 to 3119 is +83. +26 is mine (the new frames, section 4). The other +57 are other builders' work in the same round: during my first pass I saw one such frame, `__SN_LIB__` (`7733:147959`), which no longer exists, so the file moved under me. I did not touch or delete any of it. The hash covers the first 2027 ids, which did not move (my frames are appended at the end of the page). I did not script an "overlapping text" test beyond frame bounds; I looked at every restyled and new frame in a screenshot of at most 1000px.

## 2. Frames restyled in place (ids unchanged)

Desktop: `6450:18580` (1 Browse), `6452:18580` (2 No Groups Match Filter), `6452:18692` (3 No Groups Yet for the Filter), `6453:18580` (4 Not Joined), `6454:18580` (5 Joined), `6454:18709` (6 Create a Group).
Mobile: `6455:18580`, `6456:18580`, `6456:18667`, `6457:18580`, `6458:18580`, `6458:18701`.
`6459:18580` (Design Notes) untouched, as asked.

Values applied, from the Dev screenshots and the Dev report (variables from `Soccernity Theme` and `Soccernity Spacing & Radius`; no new hue or hex):

- **Page.** White page (`color/background/page`; they were off-white). Content column 780 wide on desktop (330 side padding at 1440) and 326 on mobile (32 side padding). The frames drew the browse page 1240 wide and the group and create pages 760 wide; the screenshots show one 780 column for all three, so that is what is drawn.
- **Type.** Page and create titles Montserrat SemiBold 32/40 (mobile create title 26/34), group name 32/40 (24/32 on mobile), "Members" 22/28 (20/28 mobile), subtitles Inter 16/26 (15/24 on the mobile create form). Everything else Inter. Nothing under 12px.
- **Back link.** Inter SemiBold 15 (14 mobile), navy, with a 2px green underline (`brand/green`) as in the screenshots, not plain text. The "Reset filters" link uses the same style.
- **Browse.** Filter card radius 16; search 48 tall radius 8; the three filter fields 48 tall, radius 8, `color/border/field` border; labels 12; chips 32 tall, radius full, Inter 13/20; card badges 24 tall (not 32), radius full, Inter 12/16; "Load more" 240 x 48 and centred on desktop, full width on mobile; empty panel radius 16 with the 56px icon disc.
- **Group page.** Monogram 88 x 88, radius 16, letter Montserrat 32; on mobile the monogram sits beside the name block (name wraps, badge row wraps), not above it. Dimension badge 32, Joined pill 28 (with the check), member count Inter 14. Join / Leave button 200 x 48 on desktop and full width on mobile, text 16. Roster rows 56 tall, Follow 88 x 40, radius 8, field border. "Load more members" 240 x 48 centred on desktop, full width on mobile.
- **Create form.** Card radius 16, padding 28 (20 on mobile); fields 48 with the green tint fill and field border, text 16; labels Inter SemiBold 13; the group type is a three-option segmented control, 48 tall, radius 8, where the selected option is navy with `color/text/on-navy` text and a 2px green inset line along the bottom (no check glyph); callout radius 12; actions 48 on desktop, 52 stacked on mobile (Cancel above Create); button text 16.

## 3. Archived layers (hidden, never deleted)

Each restyled frame has one hidden, absolutely positioned layer `ARCHIVED — web-social-groups restyle` at y = frame height + 400 (re-positioned in the second pass because the frame heights changed). Contents:

| Frame | Archive layer | Archived (id) |
| --- | --- | --- |
| `6450:18580` | `7734:148147` | three filter chevrons `6450:18610`, `6450:18615`, `6450:18620`; "Active Filter Summary" `6450:18621` |
| `6452:18580` | `7734:148148` | chevrons `6452:18610`, `6452:18615`, `6452:18620`; "Showing" `6452:18623`; "· 0 groups" `6452:18630`; chip "All career tracks" `6452:18628` |
| `6452:18692` | `7734:148149` | chevrons `6452:18722`, `6452:18727`, `6452:18732`; "Showing" `6452:18735`; "· 0 groups" `6452:18742`; chips "All positions" `6452:18738` and "All career tracks" `6452:18740` |
| `6453:18580` | `7734:149815` | "Group feed" section `6453:18606`; its trailing divider `6453:18668`; "View all members →" `6453:18710` |
| `6454:18580` | `7734:149818` | `6454:18606`, `6454:18668`, `6454:18706` |
| `6454:18709` | `7735:146305` | "Short description (optional)" field `6454:18743`; chevron `6454:18741`; helper `6454:18742`; the Group type dropdown `6454:18733` (replaced by a segmented control) |
| `6455:18580` | `7734:148150` | chevrons `6455:18602`, `6455:18607`, `6455:18612`; "Active Filter Summary" `6455:18613` |
| `6456:18580` | `7734:148151` | chevrons `6456:18602`, `6456:18607`, `6456:18612`; "Showing" `6456:18615`; "0 groups" `6456:18623`; chip `6456:18620` |
| `6456:18667` | `7734:148152` | chevrons `6456:18689`, `6456:18694`, `6456:18699`; "Showing" `6456:18702`; "0 groups" `6456:18710`; chips `6456:18705`, `6456:18707` |
| `6457:18580` | `7734:149821` | `6457:18598`, `6457:18660`, `6457:18698` |
| `6458:18580` | `7734:149824` | `6458:18598`, `6458:18660`, `6458:18698` |
| `6458:18701` | `7735:146313` | `6458:18728`, `6458:18726`, `6458:18727`, `6458:18718` |
| `7710:147903` (email, guardian-reinstatement-confirmed) | `7734:147967` | the old plain-text paragraph `7710:147920` |

No top-level frame was archived. No frame is the only one for its state and got archived. The sixteen first-pass new frames (ids `7735:147875` to `7735:150915`) were my own work from before the screenshots existed, replaced in the second pass; they were removed rather than archived because they were never a design anyone had, and every one of their states is redrawn in section 4.

## 4. New frames (26, all top level, desktop row y 40000, mobile row y 42000)

These are the states the code has that the original 12 frames did not. Each is a clone of the corrected restyled frame, changed to the state shown in the matching Dev screenshot (`<state>-after-1280.png` for desktop, `-390` for mobile). Where a screenshot shows a 3px green bar along the top edge of the navbar (route busy indicator), the frame has it too (layer `Busy bar — top edge`).

| State | Desktop | Mobile | Screenshot |
| --- | --- | --- | --- |
| 1 Browse (Loading): 32px spinner (3px tint ring, green quarter arc) under the filter card | `7755:147975` | `7755:149233` | `browse-loading` |
| 1 Browse (Empty): plain "No groups yet." panel, 56 disc | `7755:148186` | `7755:149337` | `browse-empty` |
| 1 Browse (Name no match): "zzzz" in the search with a 2px navy focus border and a "×" clear mark, "No groups match that name." panel, **Load more still shown below** | `7755:148399` | `7755:149443` | `browse-name-no-match` |
| 1 Browse (Load more loading): button reads "Loading…", drawn at 70% | `7755:148613` | `7755:149550` | `browse-loadmore-loading` |
| 1 Browse (Load more error): "Couldn’t load groups (500)." under Load more | `7755:148819` | `7755:149649` | `browse-loadmore-error` |
| 1 Browse (Load error): "Couldn’t load groups. Please try again shortly." | `7755:149026` | `7755:149749` | `browse-load-error` |
| 4 Group Page (Joining): "Joining…", drawn at 60% | `7755:150320` | `7755:151492` | `group-joining` |
| 4 Group Page (Members loading): spinner in place of the roster | `7755:150553` | `7755:151635` | `group-members-loading` |
| 4 Group Page (Members load more loading): "Loading…" on Load more members | `7755:150791` | `7755:151783` | `group-members-loadmore-loading` |
| 4 Group Page (Members error): "Couldn’t load this group’s members." | `7755:151024` | `7755:151926` | `group-members-error` |
| 4 Group Page (Group load error): back link and "Couldn’t load this group. Please try again shortly." only | `7755:151258` | `7755:152070` | `group-load-error` |
| 6 Create a Group (Saving): fields filled, "Creating…" at 60% | `7755:152214` | `7755:152530` | `create-saving` |
| 6 Create a Group (Error): fields filled, 14/22 error line with a 3px navy bar: "A Community Group with this name already exists" | `7755:152371` | `7755:152598` | `create-error` |

Differences from the screenshots in these frames, all deliberate: the list states show the six cards the base frame has, where the screenshots show eight with different sample names; the roster states show four members, where the screenshots show twelve; the group page states are the not-joined version with the sample name and counts of the base frame (1,284 members, not 128). These are sample data, not design.

Code states still **not** drawn (a screenshot exists for them in the Dev folder but they are variations I did not redraw): `browse-filtered`, `browse-none-for-filter` (these are frames 2 and 3, already restyled), `group-members-loadmore` (the base frame), `create-callout`, and the `interaction-*` and `layout-*` screenshots, which show hover, focus and layout rules rather than states. Also not drawn: "Leaving…", "No members to show yet.", "Group not found", the guardian-consent and write-refusal notices and the three log-in prompts; I have no screenshot for them.

## 5. Older-name pairs resolved

None. A name search for "community groups" over the page's top-level nodes returned only the 12 frames, the Design Notes frame, the section title and subtitle texts and the section rectangle. No older-named duplicate exists in this family. The only rename is frame 3 (section 0).

## 6. Figma only (archived, not built in code): for the founder to decide

- **Group feed** (posts, comments and engagement icons) on both group-page states, desktop and mobile: `6453:18606`, `6454:18606`, `6457:18598`, `6458:18598`. The code has no group feed.
- **"View all members →" link** on the four group-page frames (`6453:18710`, `6454:18706`, `6457:18698`, `6458:18698`). The code shows a "Load more members" button when more pages exist; that is what is drawn now.
- **"· 248 groups" / "· 0 groups" counts** (`6452:18630`, `6452:18742`, and the mobile counts). The code's own header comment says the count is omitted because the list endpoint has no total.
- **"Showing" label and the "All cities / All positions / All career tracks" chips**, including the whole summary row on frame 1 (`6450:18621`, `6455:18613`). The code shows the summary only when a filter is active, and only chips for active filters.
- **Filter and type dropdowns with chevrons.** The code renders plain text inputs (and a segmented control for the group type), because no endpoint lists the values.
- **Short description (optional)** field on Create a Group (`6454:18743`, `6458:18728`), and the helper under the value field ("This field is driven by Group type. Position played would offer ..."). The code has neither.

## 7. Copy fixes (frame, old text, new text)

All code strings are the ones in `apps/web`.

- Subheading, frames `6450:18580`, `6452:18580`, `6452:18692`: "... beyond your club — by the city you play in ..." became "... beyond your club, by the city you play in ..." (code uses a comma).
- Subheading, mobile frames `6455:18580`, `6456:18580`, `6456:18667`: "Find people beyond your club — by city, position played, or career track." became the code's full sentence "Find people beyond your club, by the city you play in, the position you play, or the career you are building in the game."
- "+  Create a group" (two spaces) became "+ Create a group" on all six browse frames.
- Frame 2 body, `6452:18689`: "... at a time in practice — a group belongs to ..." became "... at a time in practice. A group belongs to ..." (and the mobile `6456:18664`: "A group belongs to one dimension only — City, Position played or Career track — never more than one. Try clearing a filter, or search by name." became the code's "Community Groups can only be filtered on one dimension at a time in practice. A group belongs to City, Position played or Career track, never more than one. Try clearing a filter, or search by name instead.").
- Frame 3 body, `6452:18801` and mobile `6456:18751`: "... for this city yet. Groups are created by players and fans, not by Soccernity — so this fills up as people arrive." (mobile: "... not by Soccernity.") became "Nobody has started a Community Group for this yet. Groups are created by players and fans, not by Soccernity, so this fills up as people arrive."
- "←  Community Groups" became "← Community Groups" on the four group-page and two create frames.
- "✓  Joined" became "✓ Joined" (`6454:18708`, `6458:18700`).
- Create subheading, `6454:18725` and mobile `6458:18710`: "... one dimension — a city, a position, or a career track." became "... one dimension: a city, a position, or a career track. Pick the one that describes who the group is for." (the mobile frame was also missing the second sentence).
- Create value field placeholder, `6454:18740` and `6458:18725`: "Select a city" became "e.g. Lagos".
- Create callout body, `6454:18749` and `6458:18734`: "Deliberately omitted, not overlooked. Soccernity has no image-upload endpoint ..." became "Groups don’t have a photo or logo yet. Club pages and Grassroots teams use a monogram tile, and so do Community Groups."
- Group type: dropdown showing "City" replaced by the three-option segmented control "City", "Position", "Career track" (the code's `DIMENSION_LABELS`). The hint "One dimension only. Choosing Position played or Career track swaps the field below." already matched.
- Group page "View all members →" became the button "Load more members".
- Email frames (Part B): see section 9.

Checked and already equal to the code and the screenshots: page title, search placeholder, the three field placeholders, the three labels (the code uppercases them in CSS), card names, chip texts, "Load more", empty titles, "Join group", "Leave group", "Members", "Follow", form labels, "Create group", "Cancel". Member counts and card names in the frames are sample data and differ from the screenshots' sample data (for example 1,284 vs 128 members); not changed.

## 8. Code screenshots opened and compared

From `docs/screens/web-social-groups/` (the `after` images; each compared with the frame named in brackets):

- `browse-list-after-1280` and `browse-filtered-after-1280` (frames 1 and 2 desktop), `browse-none-for-filter-after-1280` (frame 3 desktop), `browse-filtered-after-390` (frame 2 mobile).
- `group-joined-after-1280` (frame 5 desktop), `group-not-joined-after-390` (frame 4 mobile).
- `create-filled-after-1280` (frame 6 desktop), `create-error-after-390` (frame 6 mobile).
- For the new frames (section 4): `browse-loading`, `browse-empty`, `browse-name-no-match`, `browse-loadmore-loading`, `browse-loadmore-error`, `browse-load-error`, `group-joining`, `group-members-loading`, `group-members-loadmore-loading`, `group-members-error`, `group-load-error`, `create-saving`, `create-error`, all `-after-1280`. The mobile versions of the new frames were drawn from the 1280 image and the 390 images above, not from their own `-390` files, which I did not open.
- Not opened: the `-before-*` images, every `-820` image, `interaction-*`, `layout-*`, `browse-loadmore-idle`, `group-members-loadmore`, `create-empty`, `create-callout`.

From `docs/screens/emails-premium/`: opened `guardian-consent-declined-desktop.png`; read the HTML of `guardian-consent-declined`, `guardian-consent-withdrawn`, `guardian-consent-expired` and `guardian-reinstatement-confirmed`. Sample data differs (screenshots use "Sam Obi", the frames keep "Ade"); not changed.

## 9. Part B: email frames

For each frame the link paragraph was changed to a box cloned from the existing "Fallback link box" in the guardian reinstatement-link frame (`7710:147898`): tint fill, radius 8, padding 14 x 18, one Inter 13/20 text centred, lead-in in Inter Regular, URL on the next line in Inter Semi Bold navy. The box is 502 x 68 in all four, which matches the screenshot. Card and frame height recomputed (frame = 32 + card + 40).

| Frame | Id | Box | Frame height |
| --- | --- | --- | --- |
| guardian-consent-declined | `5501:8607` | `7734:147959` | 719 to 781 |
| guardian-consent-withdrawn | `7710:147945` | `7734:147961` | 705 to 767 |
| guardian-consent-expired | `7710:148007` | `7734:147963` | 693 to 755 |
| guardian-reinstatement-confirmed | `7710:147903` | `7734:147965` | 549 to 565 |

Paragraph edits: on the first three, the paragraph now reads "Your guardian can reinstate the account within 30 days of it being closed." and the box carries "They can ask for a link here:" then the URL. On confirmed, the whole old paragraph is archived (section 3) and the box reads "You can withdraw your consent at any time here:" then the URL. Surrounding paragraphs and their 20px spacing untouched.

**Second-pass check against the templates.** The HTML confirms the lead-ins exactly ("They can ask for a link here:" in all three declined/withdrawn/expired templates; "You can withdraw your consent at any time here:" in reinstatement-confirmed), so my earlier reading of "the template's own sentence" was right. **One fix:** the URLs read `https://soccernity.com/...` in the frames and `https://app.soccernity.com/...` in the templates and screenshot; all four boxes now read `https://app.soccernity.com/guardian-consent/reinstate` (declined, withdrawn, expired) and `https://app.soccernity.com/guardian-consent/withdraw` (confirmed). Box and frame sizes did not change. I did not change the same host elsewhere in those four frames.

**No change needed, checked:** the three "(not reinstatable)" frames (`7726:148016`, `7726:148054`, `7726:148074`) and "(no withdrawal link)" (`7726:148758`) contain no link at all (the code leaves the paragraph out), so there was nothing to put in a box. The logo `alt` change is invisible in Figma. No other email frame was touched.

## 10. Not matched or not checked

- **Two screenshots were opened for emails, not four.** Only the declined desktop screenshot was opened; for the other three I relied on the template HTML (same box markup, same lead-in) and on their frames having the same box. Re-open the withdrawn, expired and confirmed screenshots if the box is ever restyled.
- **Mobile frames of the new states** follow the 390 screenshots I opened (section 8) and the desktop screenshot for each state; the specific `-390` file for each new state was not opened.
- **The name-no-match state keeps "Load more" visible below the empty panel**, because the screenshot shows it. That looks like a code quirk (a name search with no results should not offer more); drawn as shipped, flagged here for Dev.
- **Focus ring on the search in that state** is a 2px navy border; the screenshot has an outer ring as well, which I did not draw (a shadow spread shows through the translucent tint fill).
- **Dev's "Joined" screenshot** shows the pill and the "Leave group" outline button, which is what is drawn.
- **Disabled and busy looks** ("Joining…", "Creating…", "Loading…") are drawn as 60 to 70% opacity of the normal button; contrast of those states was not scripted.
- **Hover, focus and layout screenshots** (`interaction-*`, `layout-*`) were not used; no frame in this family shows a hover or focus state other than the one above.
- **A 3px green top bar** is drawn in the busy states only where a screenshot shows it. In `group-members-loadmore-loading` the screenshot shows the bar mid-page (a scrolled capture); the frame has it at the top.
- Radius and border binding: radii use the `Soccernity Spacing & Radius` variables where the frame already had them (others are literal, matching the old values); control borders use `color/border/field`. One run of the restyle set the stored static colour of some variable-bound paints to a wrong literal (the bound variable renders but the stored value was stale); I re-set each affected paint to the variable's real value (links, selected option, underline) and checked them in screenshots. No exhaustive audit of other paints for this was done.
- The Build Plan docx has no #710 row; the Decision Log entry is in `docs/build-register.md` Section 287 and `docs/project-status-log.md`, as for #698 to #702.

## 11. Decision Log and register numbers

Decision Log #710, build register Section 287 (pre-assigned). No earlier Decision Log entry is resolved or superseded, so no forward pointer is added.
