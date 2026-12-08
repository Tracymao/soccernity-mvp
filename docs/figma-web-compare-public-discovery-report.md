# Figma: compare the public, content and discovery frames with the Dev screenshots — A13-C

Branch `figma/web-compare-public-discovery`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #844, register Section 383, row B-441 (the prompt gave #844 and Section 383; no B number was pre-assigned, so this uses the next free one on `main` after B-439; renumber if another A13 pass took B-440/B-441). Figma and docs only; no app code changed. Pull request not merged.

**Counts:** `states in scope 87; opened both 10; measured 7; rule only 15; not reached 29; frames changed 34; frames drawn 0; layers archived 44` (plus 26 states with no Dev screenshot, checked against the code only; see below, they are inside the 87).

## Read this first: what was and was not reached

The Dev screenshots were on `main` (`docs/screens/web-pages-sweep-public/`, 138 files) and I used them. **This round did not finish.** I stopped at a page boundary because of budget. Result by family:

- **Done and compared:** Contact Us (22 frames and the 2 dropdown components), Not found (4), Coming soon (8). Every frame was rebuilt or restyled to the Dev screenshot, not to the earlier brief.
- **Opened both, differences found, NOT fixed:** Terms of Service (desktop logged out `6114:14352` against `terms-after-1280.png`), Blog (`5953:11364` against `blog-results-after-1280.png`) and Article detail (`5997:11224` against `article-after-1280.png`). The differences are structural (listed in section 4); each needs a rebuild, not a restyle.
- **`rule only` and untouched this round (15 states):** the other 7 Terms and Privacy frames, the other 3 Blog and 3 Article frames, and the 2 Blog components.
- **Not reached (29 states):** Search (`2876:4628`), Notification Centre (12 frames), Clubs and the fan club page (16 frames). I opened the Dev shots for these and dumped the structure of 3 Figma frames (`5640:7815`, `5642:7898`, `5841:9240`), but opened no Figma screenshot beside a Dev shot and changed nothing. `Which Club Do I Represent` and `Club Picker` have no Dev screenshot and were not touched.
- The 4 removed-content frames and the logged-in and no-screenshot states are in the "no screenshot" bucket; they were not changed.

The target of `rule only 0` and `not reached 0` was **not** met.

## 1. Standing check (page `0:1`, top-level id `7230:71662` filtered out)

| | Before | After |
|---|---|---|
| djb2-xor hash, first 2027 remaining ids | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3756 | 3983 (none mine; other builders add frames) |

Family style script over the 34 frames and 2 components (hidden, `ARCHIVED`, navbar and footer layers ignored): text under 12px 0; text outside its frame 0; overlapping text 0 (the open category menu is excluded as a menu on top of a form); Montserrat on non-titles 0; radius 2 or 10 surfaces 0 (two mobile focus rings were 10 and are now 12); green or red text 0 (red is the 2px error border and the 3px error bar only). Premium rail check: none of these frames has a rail; 0 selected rows, 0 fixed.

## 2. Ledger

`how checked` uses only: `opened both`, `measured`, `rule only`, `not reached`; plus `no screenshot` for states the Dev folder has no PNG for (checked against the shipped CSS and TSX only, never called `opened both`).

| State | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Contact, logged out, empty | `contact-empty` | `6113:14199` / `6115:14684` | desktop `opened both`; mobile `measured` (390 numbers equal: band 390 to 1047, frame 1609) | rebuilt |
| Contact, logged out, errors | `contact-error` | `6884:31883` / `6886:32370` | desktop `opened both` (band ends 1945 = Dev footer start); mobile `opened both` | rebuilt |
| Contact, category open | `contact-dropdown` | `7050:63460` / `7050:63933` | desktop `opened both`; mobile `measured` | rebuilt; renamed (no longer "Appeal a suspension") |
| Contact, success | `contact-sent` | `6885:32643` / `6886:32909` | desktop `opened both`; mobile `measured` (Dev numbers: disc, title, line, button, band end 770) | rebuilt |
| Contact, logged in, empty | none | `6113:14053` / `6115:14611` | no screenshot | rebuilt to the same geometry; values from the old frame |
| Contact, logged in, errors (prefilled) | none | `6885:31869` / `6886:32485` | no screenshot | rebuilt |
| Contact, submitting | none | `6885:32076` / `6886:32603` | no screenshot | rebuilt; all fields and the button on the disabled grey |
| Contact, rate limited, server error | none | `6885:32263`, `6885:32453` / `6886:32703`, `6886:32806` | no screenshot (rate frame desktop opened in Figma only) | rebuilt; alert line from `ContactPage.tsx` |
| Contact, Appeal selected (4) | none | `7050:63556`, `7050:63739` / `7050:64028`, `7050:64123` | no screenshot | rebuilt; helper line without the tag |
| Contact Category Dropdown (components) | seen through the menu in `contact-dropdown` | `6130:14653` / `6130:14664` | no screenshot | rows 66 / 36, first row active (green tint and 3px bar), elevation menu style |
| Coming soon, Scouting, logged out | `coming-soon-scouting` | `6477:20402` / `6477:20764` | desktop `opened both`; mobile `measured` | restyled |
| Coming soon, Academy, logged out | `coming-soon-academy` | `7974:207303` / `7974:207557` | `measured` (Dev numbers; Figma not opened) | restyled |
| Coming soon, logged in (4) | none (Dev is logged out only) | `6477:20050`, `7974:207126` / `6477:20677`, `7974:207469` | no screenshot | restyled with the logged-out frames |
| Not found, logged out | `notfound` | `7141:70383` / `7141:70635` | desktop `opened both`; mobile `measured` | restyled |
| Not found, logged in (2) | none | `7141:70207` / `7141:70548` | no screenshot | restyled |
| Terms of Service, desktop logged out | `terms` | `6114:14352` | `opened both` | differences, not fixed (section 4) |
| Terms (3 other frames), Privacy (4 frames) | `terms`, `privacy` | `6114:14222`, `6116:14627`, `6116:14685`, `6114:14471`, `6114:14601`, `6116:14734`, `6116:14792` | rule only | not touched |
| Blog desktop logged out | `blog-results` | `5953:11364` | `opened both` | differences, not fixed |
| Blog (3 other frames) | `blog-results` | `5953:10771`, `5956:10960`, `5956:11331` | rule only | not touched |
| Article desktop logged out | `article` | `5997:11224` | `opened both` | differences, not fixed |
| Article (3 other frames), Blog hero and Related card components | `article` | `5997:10905`, `6000:11346`, `6000:11377`; `7478:83183`, `7478:83202` | rule only | not touched |
| Removed content (4) | none | `7035:59699`, `7035:59818` / `7035:59686`, `7035:59629` | no screenshot | not touched |
| Search, trending | `search-trending`, `search-people` | `2876:4628` | not reached | |
| Notification Centre, feed, empty, loading, error, no unread (12) | `notifications`, `-empty`, `-error` | `5640:7815`, `5642:7898`, `7966:203256`, `7966:202584`, `7966:203932` / `5643:8003`, `5642:7997`, `7966:203638`, `7966:202964`, `7966:204313` | not reached | |
| Clubs browse, its 4 extra states, fan page, fan not found and error (16) | `clubs-list`, `clubs-empty`, `clubs-fan` | `5841:9240`, `7966:213413`, `213541`, `213670`, `213796`, `5841:9365`, `7966:213922`, `214184` / `5841:9306`, `7966:214846`, `214909`, `214973`, `215034`, `5841:9431`, `7966:215095`, `215225` | not reached | |

## 3. Contact: what the screenshots showed and what changed

The shipped Contact page still has the old geometry; the A12-D1 frames had been built to the brief's new look. The screenshot wins, so the 22 frames now follow the shipped CSS (`ContactPage.css`) and the Dev PNGs:

| Difference found (type) | Old frame | Now (Dev) |
|---|---|---|
| Field height (size) | 48, 1px border | 78 desktop / 45 mobile, no border at rest, radius 12 / 6 |
| Field text (type) | Inter Medium 16 | Inter Medium 24/32 desktop (placeholder navy 70%), 12/16 mobile; padding 34 / 13 |
| Message box (size) | 200 / 160 | 475 / 190 |
| Field gap (spacing) | 30 | 30 desktop, 15 mobile (unchanged value, new positions) |
| Hero title (type) | one size, 32 | Montserrat 600 48 then 40 desktop, 24 then 20 mobile; radius 16; square Intersect shape hidden |
| Page title (type) | 32 | Montserrat 600 48 desktop, 24 mobile |
| Submit (shape) | 202 x 48, 2px, radius 8 | 202 x 56 desktop, 101 x 28 mobile; 3px / 1.5px border, radius 0 |
| Notice (state) | tag chip plus text | text only, centred, Inter 500 16/24 (12/16 mobile), "Privacy Policy" link run 600 navy underlined; no tag (the code ships none) |
| Error state (state) | only invalid fields, accent only | all five fields red 2px when empty and submitted, 3px bar plus 13/20 text (12/16 mobile) under each, focus ring (navy 2px, offset 2) on the first invalid field |
| Success (state) | 88 navy disc, 48 buttons | 66 disc on `color/icon/inactive` with a navy check, Montserrat 32 title, 20/28 line, 240 x 44 button (160 x 36 mobile) |
| Category menu (size, state) | rows 48 | rows 66 / 36, first row active (green tint, 3px green bar), elevation menu shadow, opened from the empty form |
| Frame heights | 1804 / 1493 | band edges match the Dev PNGs exactly (578 to 1805 empty, 578 to 1945 errors, 578 to 1074 success; mobile 390 to 1047, frame 1609 / 1729); total frame height differs from Dev only by the footer, which A13-A owns |

Mechanics: each frame keeps its id, navbar, hero group and A13-A footer. The old form layers (the whole form group, panel, fields, notice, tags, old dropdown instance) were moved into one hidden `ARCHIVED — A13-C Contact form (before compare)` frame per Contact frame at y + height + 400 (22 holders); the square-cornered `Intersect` hero shape was hidden and renamed `ARCHIVED —` in each (22 layers). Twelve of the frames were auto-layout stacks; they were switched to absolute layout so positions are exact. The new form is one `Form panel — A13-C` frame and a `Title — A13-C` text; the menu is an instance of the restyled component.

**Copy fixes** (frame, old, new): mobile message field placeholder "Email Subject" to "Enter your message here" (`6115:14611`, `6115:14684`, `7050:63933`, `7050:64028`, `7050:64123`; the code's mobile placeholders are Name / Email Address / Select Category / Email Subject / Enter your message here); logged-out error frame `6884:31883` and `6886:32370`: Email field showed the typed value "adeniyi@", now the empty placeholder as in the Dev shot; the category-open frames showed "Appeal a suspension" in the field, now the placeholder as in the Dev shot (frames renamed). `[COPY PENDING LEGAL REVIEW]` tags: none added; the Contact notice tag, the Appeal helper tag chip (code ships neither) are archived with the old forms.

## 4. Not found, Coming soon: changes

- **Not found (4):** title Montserrat 600 40/48 desktop (24/32 mobile), label "404" Inter 600 14/22 with 2px letter spacing, body Inter 500 16/24 secondary, primary button 56 tall (padding 16 / 32, radius 12, full width on mobile), links Inter 600 15/20 navy underlined with a 32 gap. Footer positions now equal the Dev PNG (692 desktop, 482 mobile).
- **Coming soon (8):** disc 96 on the green tint (was solid green) with a navy clock, badge with 1px letter spacing, title Montserrat 600 40 (was 32), body Inter 500 16/24 at 432 wide (270 on mobile, wraps as the Dev shot), button 210 x 56 radius 8. Content y 218 / 192, footer 711 / 709 as in the Dev PNG. Mobile uses the desktop type sizes, as the screenshot shows.

## 5. Opened both, differences not fixed (needs a rebuild)

- **Terms of Service** (`6114:14352` vs `terms-after-1280.png`): the frame has the navy hero, a title and a 576px column clipped inside a scroll window, an older text revision, and the footer; the code page has no hero or title, a "Draft, not approved" banner at the top (bordered, tinted), a bold "Soccernity Terms of Service" heading and the current v0.24 text in an 800px column that runs the full page. Needs: archive the hero and title, add the banner, widen the column, re-pour about 32,000 characters. Not started.
- **Blog** (`5953:11364` vs `blog-results-after-1280.png`): the frame is an 11,785px page of five photo-filled category sections; the code page is a hero, a search field ("Search Topics"), All / Tactics / Training chips, "Trending Topics" with a featured card (tint placeholder image, Tactics badge, title, excerpt, date) and a grid. The empty ("blog-empty") and error ("blog-error") states have no frame. Needs a rebuild of the Blog frames.
- **Article** (`5997:11224` vs `article-after-1280.png`): the frame has a photo, three comments and a related grid; the code shows a back link, the title, byline and share row, a tint image, two body paragraphs, a share row, and a "Join the discussion" card whose note says comments are not available yet (sample thread). Needs a rebuild; "article-share-focus" is a focus shot (code only).

## 6. Dev items, Figma only, code only

- **Dev items** (looks wrong in the code, left as the code draws it): Contact hero and page title are 48px and 40px (off the type scale; the code keeps them raw), Contact fields use 24px text on a 78px field (the brief says 48px controls), `contact-sent` shows the "Skip to main content" link focused at the top left, the Contact page has no tag where the Figma had one, the 404 and Coming soon titles are raw 40px. Every footer shows an 8px strip at its top edge in the Dev PNGs (A13-A's region).
- **Figma only (archived):** the Contact notice tag chip and the Appeal helper tag chip, the 1px field borders (`color/border/field`) on Contact fields, the square hero `Intersect` shape. Nothing deleted.
- **Code only (a screenshot shows it, no frame):** `contact-filled` (filled form, Send enabled, message box focused), the focused "Skip to main content" link in `contact-sent`; `blog-empty`, `blog-error`, `article-share-focus`, `search-people`; the interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) by name only. None drawn.
- **Older-name pairs resolved:** none.

## 7. Not matched or not checked (honest list)

1. 29 states not reached (Search, Notification Centre, Clubs, fan page) and 15 left `rule only` (Terms, Privacy, Blog, Article, components). The first paragraph lists them; this is the main open work.
2. Contact mobile frames were compared to the Dev PNGs by numbers (bands, heights) and by eye only for the errors and menu shots; the mobile sent and menu Dev PNGs were measured, not looked at.
3. Contact logged-in and submitting, rate limited, server error, Appeal frames have no Dev PNG; they follow the shipped CSS and TSX, with values (name, email, category, subject, message) kept from the old frames.
4. The disabled-field colour (navy 15% over the green wash) and the alert line placement come from the CSS, not a screenshot.
5. Contact frame heights differ from the Dev PNGs by the footer height (473 vs the Dev page footer at 1280); that is A13-A's.
6. The Build Plan docx has no #844 row.
7. Variable-bound paints on the 404 and Coming soon frames needed the resolved fallback colour written beside the binding (first pass rendered black); this is fixed and the frames re-opened.

## 8. Record

Decision Log #844 (supersedes no earlier entry), build register Section 383, row B-441, status-log bullet.
