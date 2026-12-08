# Figma: public pages (Contact Us, Terms and Privacy, Coming soon, Not found, Blog and Articles, removed content) — A12-D1

Branch `figma/web-public-pages`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #839, register Section 377, row B-436. The prompt said #828 and Section 365; `main` already held those (R131), and #834 / Section 371 / B-432 were taken while this PR was open, so this pass uses the next free numbers. Pull request not merged.

## Read this first: what was and was not compared

- **The Dev half (A12-C1) had not landed while I worked.** `docs/screens/web-pages-sweep-public/` did not exist on `origin/main` when I started or when I opened the PR; it arrived (138 files) while the PR was open, in the merge of `main` that fixed this PR's register conflict. **No frame was compared with a code screenshot during the Figma work.** Every state below is `rule only`: restyled from the values in the brief, with copy and layout read from the shipped code on `main` at the time.
- **One spot check after the screenshots landed, and it found a mismatch.** In `contact-empty-after-1280.png` (1280 wide) the white field bands measure about 78px tall with 30px gaps, and the message box about 420px or more. The shipped Contact page therefore **still has 78px fields**, while my Contact frames use 48px fields and a 200px / 160px message box (the brief's values). The screenshot wins, so the Contact frames (all 24) do not match the shipped page on field height, message box height and the frame heights that follow from them (1804 vs about 2296 at desktop). **Not reverted here; needs a decision**: either the Dev half moves the page to 48px, or the Contact frames go back to 78. No other page was spot-checked; the other families' sizes (buttons, Blog search, legal measure) may differ the same way.
- The code on `main` is **still the old look** (Contact fields 78 tall, Montserrat everywhere, 12px mobile type). The 48 / 12 / elevation-2 values in the brief describe what the Dev half will ship, so the frames now run ahead of `main` by design. When the Dev screenshots land, a re-check pass is needed; it was not possible here.
- Counts line (also the first line of the PR description): `states in scope 58; opened both 0; measured 0; rule only 58; not reached 0; frames changed 56; frames drawn 4; layers archived 0`.
- Page-boundary rule: every page in scope was reached. Nothing stopped mid-page.

## 1. Standing check (page `0:1`, top-level id `7230:71662` filtered out)

| | Before | After |
|---|---|---|
| djb2-xor hash of the first 2027 remaining ids | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3631 | 3715 (4 are mine, the Academy frames; the other 80 came from other sessions working in the file at the same time) |

## 2. Ledger (frame ids; how checked is `rule only` for every row, see above)

Dev shots: none available, so the column is "not landed" for every row.

| State | Figma frame id (desktop / mobile) | Result |
|---|---|---|
| Contact — logged in, empty | `6113:14053` / `6115:14611` | restyled |
| Contact — logged out, empty | `6113:14199` / `6115:14684` | restyled |
| Contact — logged out, validation errors | `6884:31883` / `6886:32370` | restyled |
| Contact — logged in, validation errors (prefilled) | `6885:31869` / `6886:32485` | restyled |
| Contact — submitting | `6885:32076` / `6886:32603` | restyled; disabled button is the grey fill with navy text, no opacity |
| Contact — rate limited | `6885:32263` / `6886:32703` | restyled; alert line 14/20 |
| Contact — server error | `6885:32453` / `6886:32806` | restyled |
| Contact — success | `6885:32643` / `6886:32909` | restyled; button 48 tall |
| Contact — category open | `7050:63460` / `7050:63933` | restyled; menu moved under the category field |
| Contact — Appeal a suspension, logged out | `7050:63556` / `7050:64028` | restyled |
| Contact — Appeal a suspension, logged in | `7050:63739` / `7050:64123` | restyled |
| Contact Category Dropdown (component) | `6130:14653` / `6130:14664` | rows 48 tall, elevation-menu effect style |
| Terms of Service — logged in / out | `6114:14222`, `6114:14352` / `6116:14627`, `6116:14685` | restyled |
| Privacy Policy — logged in / out | `6114:14471`, `6114:14601` / `6116:14734`, `6116:14792` | restyled |
| Coming soon (Scouting) — logged in / out | `6477:20050`, `6477:20402` / `6477:20677`, `6477:20764` | restyled; copy "Scouting" |
| Coming soon (Academy) — logged in / out | `7974:207126`, `7974:207303` / `7974:207469`, `7974:207557` | **new**, clones with "Academy" |
| Not found — logged in / out | `7141:70207`, `7141:70383` / `7141:70548`, `7141:70635` | restyled (no tablet frame exists) |
| Blog page — logged in / out | `5953:10771`, `5953:11364` / `5956:10960`, `5956:11331` | restyled |
| Article detail — logged in / out | `5997:10905`, `5997:11224` / `6000:11346`, `6000:11377` | restyled |
| Blog / Article hero, Blog / Related card (components) | `7478:83183`, `7478:83202` | restyled |
| Removed content: post notice | `7035:59699` / `7035:59686` | restyled |
| Removed content: comment | `7035:59818` / `7035:59629` | restyled |
| Removed content: media | none | the code has no media variant (`removedContent.ts` has message, comment, post); not drawn |

Notes next to a frame, fixed with it: `6477:20865` (Coming Soon design notes), `7142:70445` (404 notes).

Not touched on purpose: `Blog` `5942:12066` (a 1738 x 939 grey tile with the word "Blog"; not a page), `Articles` `123:56` (the **Admin Console** Articles list, out of scope), the Back to top frames `7761:154599` / `7761:154941`, every navbar and footer instance, the Messages removed-message frames (`7034:*`, `6978:*`; Messages is out of scope), and the admin report frames.

## 3. What was done, by pattern (content only; navbar and footer chrome left alone)

1. **Fonts and sizes** (all frames): Montserrat only on titles, SemiBold; everything else Inter (Regular, Medium, Semi Bold). Sizes snapped to the type scale in the file's `Web/*` text styles (12/16, 13/20, 14/22, 16/24, 18/28, 20/28, 24/32, 32/40) with line heights set to match. Titles at 36 to 48 became Headline 32/40; 20 to 30 became 20 or 24.
2. **Radii**: 2 to 6 became 6, 7 to 9 became 8, 10 to 15 became 12, 16 and above became 16 (the 25-radius hero and image corners became 16), bound to the `Soccernity Spacing & Radius` variables. Circles, pills and bars thinner than 6px untouched.
3. **Fields** (Contact, Blog search, disabled comment form): 48 tall, 1px `color/border/field` border, radius 12 on Contact (as the brief says) and 8 elsewhere. Contact textarea is 200 tall on desktop and 160 on mobile: **the brief gave no value; this is my choice**. Error fields keep the 2px alert border and the 3px alert accent bar (accent only, text stays navy).
4. **Buttons**: Contact Submit 202 x 48 radius 8 with the outline kept (2px, was 3px); success button 48; Coming soon and 404 buttons 48; Blog "See More" 202 x 48 radius 8; disabled buttons grey fill (`color/icon/inactive`), navy text, opacity 1.
5. **Shadows**: none at rest; the category menu uses the `elevation/menu` effect style.
6. **Layout follow-through**: on the flat Contact frames everything under the fields moved up (frame 2199 to 1804 desktop, 1511 to 1493 mobile for the empty frames); on the Blog mobile frames the footer moved down (5944 to 6501) because larger type grew the cards.
7. **Terms and Privacy bodies**: headings Montserrat 600 20/28, body Inter 400 16/24, bold run-ins Inter 600, left aligned (was justified), measure 576px on desktop (about 72 characters) and the full 335px on mobile, 12px between paragraphs, 28px above and 8px below headings. **Every word was kept**; only fonts, sizes, spacing and width changed. Sub-headings like "1.1 Account and identity data" are Inter 600 16/24.
8. **Blog mobile cards**: the compact cards keep their 105px height, so title is Inter 600 14/22 (2 lines, ellipsis) and the excerpt is clamped to one line (ellipsis). A wider restack is listed below.
9. **Colour**: green and red text found in the touched frames: 0 before and 0 after (the red is only the accent bar and the error border). No colour was changed except the disabled-button fills above, which use an existing token.

## 4. Counts before and after (content only, hidden and `ARCHIVED` layers ignored)

Before figures come from a first survey of whole frames, so they include the navbar and footer chrome (footer legal text is 10 to 11px); after figures exclude that chrome, which this task may not touch.

| Family | Frames | Text under 12px before / after | Montserrat on non-titles after | Radius 2 or 10 after | Green or red text after | Text outside its frame after | Overlapping text after |
|---|---|---|---|---|---|---|---|
| Contact | 24 | 133 / 0 | 0 | 0 | 0 | 0 | 2 (see below) |
| Terms and Privacy | 8 | 40 / 0 | 0 | 0 | 0 | 8 (see below) | 0 |
| Coming soon (incl. 4 new, 1 note) | 9 | 22 / 0 | 0 | 0 | 0 | 0 | 0 |
| Not found (incl. note) | 5 | 20 / 0 | 0 | 0 | 0 | 0 | 0 |
| Blog and Articles (incl. 2 components) | 10 | 140 / 0 | 0 | 0 | 0 | 0 after the footer fix | 0 |
| Removed content | 4 | 0 / 0 | 0 | 0 | 0 | 0 | 0 |

- Overlap 2 (Contact): the open category menu sits over the Subject field text in `7050:63460` and `7050:63933`. That is the menu on top of the form, the same kind of overlap as a dialog on a dimmed page.
- Outside 8 (Terms and Privacy): the long body text is taller than its `Body — scrollable` frame, which clips it by design (the frame is the scroll window). Not a defect.
- The first Blog mobile run pushed content past the frame bottom into the footer (8 texts outside); fixed by moving the footer and extending the frames (section 3, item 6).
- Premium rail check: none of these frames has a rail. Zero selected rail rows, zero fixed.

## 5. Copy

Every string in the Contact, Not found, Coming soon, removed-content and Blog frames was compared with the code. They match, with these fixes:

| Frame(s) | Old | New |
|---|---|---|
| `6477:20050`, `6477:20402`, `6477:20677`, `6477:20764` | "Feature name" | "Scouting" |
| four new frames | n/a | "Academy" |

The Terms and Privacy **body text is an older revision than the code renders** and was not reconciled (section 6). `[COPY PENDING LEGAL REVIEW]` tags were neither added nor removed anywhere.

## 6. Not matched or not checked (honest list)

1. **No full Dev screenshot comparison** (section 0): one Contact spot check only, and it found the 48 vs 78 mismatch. A full re-check against `docs/screens/web-pages-sweep-public/` (now on `main`) is still owed. The 48 / 12 / textarea sizes and the 576px legal measure are my reading of the brief, not measured values.
2. **Legal text version.** The Terms frames carry 20,947 characters and the Privacy frames 32,390; the code renders the current draft (v0.24, `docs/legal-copy-draft-tos-privacy-policy.md`, Terms about 32,000 characters between Part A and Part B). The numbered headings I checked line up (13 Terms sections, 15 Privacy sections), but the paragraphs were not diffed word for word and several may have changed since the frames were poured. Re-pouring needs the document pasted through the Figma tool in pieces; not done.
3. **Terms and Privacy layout vs code.** The code page has no navy hero and no big title; it shows a "Draft, not approved" banner at the top and a "See also" link at the bottom, in an 800px column. The frames keep the hero and title and draw neither the banner nor the link. Nothing archived (the brief said to restyle these in place and keep every word); founder to say whether the hero stays.
4. **Tags the code does not ship.** The Contact notice (`Copy Tag` frame under the form, in every Contact frame that shows the notice), the "Appeal a suspension" helper chip, and the two removed-content notices still show `[COPY PENDING LEGAL REVIEW]`. The code on `main` ships none of these (`ContactPage.test.tsx` asserts the tag is absent; the release check requires no tag text in a build). Left as they are, because the brief says not to add or remove a tag the code does not have; listed for the founder.
5. **Blog mobile cards.** The code stacks every blog card (image on top, then title, excerpt, date) at all widths; the mobile frames draw compact horizontal cards. Not restacked. The compact-card title is Inter, not Montserrat, because it does not fit at 20/28.
6. **Blog content states the code ships and no frame draws** (code only, not drawn; no Dev report to list them): loading, load error ("Couldn't load articles. Please try again shortly."), empty search ("No articles match that search."), search results heading, a single-category view, "Show less". Contact: focus ring states. Not found: hover and focus. Interaction shots are code only by the brief.
7. **Tablet.** No tablet frame exists for any of these families, so none was restyled or drawn.
8. **Chrome inside frames** (not mine to change) still has text under 12px: the footer's "Copyright © 2026 …" line is 11px and the footer social labels are 10px, in every page frame.
9. The Academy frames sit at y 59504 (desktop) and 60653 (mobile), not 100px under the family: the area under `6477:*` is occupied by other frames, and the first free block was far lower.
10. Legal body in the logged-in and logged-out frames was restyled independently; the two copies were not compared with each other.

## 7. Frames opened by eye (my own Figma screenshots, not paired with a code PNG)

`6113:14199` (twice, before and after), `7050:63460`, `6884:31883`, `7141:70383`, `6477:20764`, `6114:14601`, `5953:11383` (Trending section), `5956:11347` and `5956:11398` (mobile cards), `7478:83239` (article content). Pre-existing quirk seen: the hero banner's `Intersect` vector shows a small notch on the left edge; it sits under the opaque rectangle and is unchanged.

## 8. Older-name pairs and Figma-only layers

- Older-name pairs resolved: none in this family (the `ARCHIVED — … (before CH-F5)` frames are earlier passes and were left).
- Figma only, archived: none. Figma only, **left in place and listed** (section 6, items 3 and 4): the Terms and Privacy hero and title; the Contact and removed-content tags.

## 9. Record

- Decision Log #839 (forward pointer: supersedes no earlier entry), build register Section 377, row B-436, status-log bullet.
