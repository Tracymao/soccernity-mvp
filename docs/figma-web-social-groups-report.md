# Figma: Community Groups, and the guardian email link boxes

Decision Log #710, build register Section 287. Branch: the harness branch `claude/admiring-bardeen-nlknoz` (the brief named `figma/web-social-groups`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, legal text or colour was changed. No `[COPY PENDING LEGAL REVIEW]` tag was added or removed. PR opened, not merged.

## 0. What was matched to what (read this first)

**Neither Dev half had landed on `main` when I worked, and I re-checked at the end (`origin/main` is still `124e1b25`).**

- `docs/screens/web-social-groups/` does not exist on `main`, and no open PR carries it. Part A was therefore built from the shipped code on `main` (`CommunityGroupsPage.tsx`, `CommunityGroupPage.tsx`, `CreateCommunityGroupPage.tsx`, `GroupJoinButton.tsx`, `GroupMemberRow.tsx`, `CommunityGroupsPage.css`, `LoadingState`) plus the look values in the brief. **No frame in Part A was compared with a code screenshot, and none is claimed to match one.** The code on `main` still has the pre-restyle CSS (for example 52px search, 10px radius filter fields, 6px radius load-more), so the brief's values were applied where they differ from that CSS.
- Part B: the Dev half (link inside the tinted box) is also not on `main`. The four `docs/screens/emails-premium/guardian-*-desktop.png` files that exist show the OLD presentation (the URL as plain text after "here:"). I opened four of them (section 8). They could not confirm the box.
- **My reading of "the template's own sentence as the lead-in" (needs your check, one-line change if wrong).** For declined, withdrawn and expired I kept "Your guardian can reinstate the account within 30 days of it being closed." as a normal paragraph and put the clause that ended in "here:" ("They can ask for a link here:") in the box, then the URL. For reinstatement-confirmed the whole sentence is the clause, so the box carries "You can withdraw your consent at any time here:". If the Dev half puts the full two-sentence text in the box instead, these three frames need the paragraph folded into the box.

Other differences between the brief and what exists:

- The brief says 14 frames. The file has **12** Community Groups frames (6 states, desktop and mobile) plus the Design Notes frame. There is no tablet frame in this family, so nothing at 820 or 1024.
- Frame 3 was named "No Groups Yet for This City"; the brief names it "No Groups Yet for the Filter", and the code copy is "Nobody has started a Community Group for this yet". Renamed to the brief's name (ids unchanged).

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| djb2-xor hash of the first 2027 top-level ids (without `7230:71662`) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3036 | 3053 |
| Text audit (scripted: visible text only, not under `ARCHIVED`, not inside component instances) over the 12 restyled, 16 new and 4 email frames (32 frames, 573 text layers) | n/a | 0 under 12px, 0 outside its frame, 0 overlapping |
| New frames overlapping any existing top-level node | n/a | 0 |

3036 to 3053 is +16 (my new frames) +1. The +1 is a top-level frame named `__SN_LIB__` (`7733:147959`, 100 x 100 at 90000, 90000, one text layer "src"). Its id block (7733) is not mine (mine are 7734 and 7735), so I believe another builder in this round made it; I did not touch or delete it. The hash covers the first 2027 ids, which did not move.

## 2. Frames restyled in place (ids unchanged)

Desktop: `6450:18580` (1 Browse), `6452:18580` (2 No Groups Match Filter), `6452:18692` (3 No Groups Yet for the Filter), `6453:18580` (4 Not Joined), `6454:18580` (5 Joined), `6454:18709` (6 Create a Group).
Mobile: `6455:18580`, `6456:18580`, `6456:18667`, `6457:18580`, `6458:18580`, `6458:18701`.
`6459:18580` (Design Notes) untouched, as asked.

Values applied (variables from `Soccernity Theme` and `Soccernity Spacing & Radius`; no new hue or hex):

- Page title, group name, "Members" heading, create-form title, empty-state title: Montserrat SemiBold, size and line height as the frame had them. Everything else Inter.
- Filter bar card radius 16 (`radius/xl`); search 48 tall, radius 8, border `color/border/field`; the three filter fields 48 tall, radius 8, `color/border/field` border (they were 44 / 41 tall, radius 10, card border); filter labels 12 (they were 11 and 10).
- Chips and badges 32 tall, radius full (`radius/full`), padding 12 (14 on the group page badges); they were 21 to 28 tall, radius 20. The Joined pill is a chip too.
- Group cards: radius 12 unchanged, monogram 52 x 52 with radius 8 (it was 10; on mobile it was 46 x 46), letter 20.
- Load more 48, radius 8, field border. Create-a-group button 48 (was 46 and 46), single space after the plus.
- Group page: Join button 48 (mobile was 46), Leave group outline button 48 with the field border, roster Follow button 40 tall (was 30), radius 8, field border, "Load more members" 48 full width (replaces "View all members →").
- Create form: card radius 16 (was 12), fields 48 with the green tint fill and field border, callout radius 12, actions 48 on desktop and 52 stacked on mobile, with Cancel above Create on mobile as in the code (the frame had Create first).
- Empty states: disc 56 with a 24 glyph (code), buttons 48, reset button with the field border.

## 3. Archived layers (hidden, never deleted)

Each restyled frame has one hidden, absolutely positioned layer `ARCHIVED — web-social-groups restyle` at y = frame height + 400. Contents:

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

No top-level frame was archived. No frame is the only one for its state and got archived.

## 4. New frames (16, all top level, desktop row y 40000, mobile row y 42000)

All are clones of the restyled frames, and all are drawn from the **code**, not from a screenshot (none exists yet).

| State | Desktop | Mobile | Code behind it |
| --- | --- | --- | --- |
| 7 Browse (No Groups Yet): plain empty state | `7735:147875` | `7735:148701` | `groups-status` "No groups yet." (no filter active, catalogue empty) |
| 8 Browse (Loading More) | `7735:148082` | `7735:148801` | Load more button reads "Loading…" and is disabled (drawn at 60%) |
| 9 Browse (Load More Error) | `7735:148287` | `7735:148899` | `loadMoreError`, fallback "Couldn't load more groups." |
| 10 Browse (Load Error) | `7735:148494` | `7735:148999` | "Couldn’t load groups. Please try again shortly." |
| 11 Group Page (Joining) | `7735:149801` | `7735:150570` | `GroupJoinButton` pending: "Joining…", disabled |
| 12 Group Page (Members Loading) | `7735:150030` | `7735:150709` | `LoadingState` section: a 32px spinner (3px tint ring, green quarter arc) in a 96px block; the "Loading members…" label is visually hidden in the code, so none is drawn |
| 13 Create a Group (Saving) | `7735:150262` | `7735:150851` | "Creating…", disabled, fields filled |
| 14 Create a Group (Error) | `7735:150415` | `7735:150915` | `groups-form__error`, fallback "Couldn't create that group." |

Code states **not** drawn: "Leaving…", the members-error line, "No members to show yet.", "Group not found", the group load error, the guardian-consent and write-refusal notices, "Loading…" on Load more members, and the three log-in prompts. They render in the code; I drew only the states the brief named plus load-more error.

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

All code strings are the ones in `apps/web` on `main`.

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

Checked and already equal to the code: page title, search placeholder, the three field placeholders, the three labels (the code uppercases them in CSS), card names, chip texts, "Load more", empty titles, "Join group", "Leave group", "Members", member counts, "Follow", form labels, "Create group", "Cancel".

## 8. Code screenshots opened and compared

- `docs/screens/web-social-groups/`: none (folder not on `main`).
- `docs/screens/emails-premium/`: opened `guardian-consent-declined-desktop.png`, `guardian-consent-withdrawn-desktop.png`, `guardian-consent-expired-desktop.png`, `guardian-reinstatement-confirmed-desktop.png`. All four show the pre-change plain-text URL, so they confirm paragraph order, copy and spacing but not the box. Sample data differs (screenshots use "Sam Obi" and `app.soccernity.com`; the frames keep their "Ade" and `soccernity.com` samples).

## 9. Part B: email frames

For each frame the link paragraph was changed to a box cloned from the existing "Fallback link box" in the guardian reinstatement-link frame (`7710:147898`): tint fill `#EFF7E5`, radius 8, padding 14 x 18, one Inter 13/20 text centred, lead-in in Inter Regular, URL on the next line in Inter Semi Bold navy. Card and frame height recomputed (frame = 32 + card + 40).

| Frame | Id | Box | Frame height |
| --- | --- | --- | --- |
| guardian-consent-declined | `5501:8607` | `7734:147959` | 719 to 781 |
| guardian-consent-withdrawn | `7710:147945` | `7734:147961` | 705 to 767 |
| guardian-consent-expired | `7710:148007` | `7734:147963` | 693 to 755 |
| guardian-reinstatement-confirmed | `7710:147903` | `7734:147965` | 549 to 565 |

Paragraph edits: on the first three, the paragraph now reads "Your guardian can reinstate the account within 30 days of it being closed." (the "They can ask for a link here: URL" tail moved into the box). On confirmed, the whole old paragraph is archived (section 3) and the box reads "You can withdraw your consent at any time here:" then the URL. Surrounding paragraphs and their 20px spacing untouched.

**No change needed, checked:** the three "(not reinstatable)" frames (`7726:148016`, `7726:148054`, `7726:148074`) and "(no withdrawal link)" (`7726:148758`) contain no link at all (the code leaves the paragraph out), so there was nothing to put in a box. The logo `alt` change is invisible in Figma. No other email frame was touched.

## 10. Not matched or not checked

- **Part A matches no code screenshot.** The Dev screenshots were not on `main`. Re-open the 12 restyled and 16 new frames against `docs/screens/web-social-groups/` when that folder lands; the screenshot wins.
- **Page width.** The frames draw the browse page 1240 wide with three columns and the group and create pages 760 wide, as before. The shipped CSS caps all three pages at 780px centred (auto-fill cards of 220px minimum). I kept the frame widths because I had no screenshot to decide it; a Dev screenshot at 1440 may show a narrower column.
- **Mobile type sizes** follow the existing mobile frames (title 24/32, name 22/30, 14px buttons on the browse frames), not the CSS, which only sets 24, 26 and the 560px stacking rules. The only mobile size change was raising text under 12px to 12, plus the 15px create-form buttons.
- **"Join button 48 with a check on 'Joined'".** On `main` the Joined state is a "Leave group" outline button with a separate green "✓ Joined" pill; I drew that. If the Dev half moved the check onto the button, frame 5 needs updating.
- Radius and border binding: radii use the `Soccernity Spacing & Radius` variables; control borders use `color/border/field`. The segmented control's selected fill uses `brand/navy` with `color/text/on-navy`.
- Empty-state title stays 20/28 (the frame's size); the shipped CSS is 18 bold.
- The reset-filters line on mobile (frames 2 and 3) now sits under the chips on its own line; the code wraps it only if the chips leave no room.
- Hover, focus and disabled styles other than the 60% disabled look on "Loading…", "Joining…" and "Creating…" are not drawn; no frame in this family shows a focus state.
- Not scripted: that no text is merely too close or too faint; contrast of the 60% disabled buttons.
- The `__SN_LIB__` frame (section 1) is not mine and was left alone.
- The Build Plan docx has no #710 row; the Decision Log entry is in `docs/build-register.md` Section 287 and `docs/project-status-log.md`, as for #698 to #702.

## 11. Decision Log and register numbers

Decision Log #710, build register Section 287 (pre-assigned). No earlier Decision Log entry is resolved or superseded, so no forward pointer is added.
