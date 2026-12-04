# Web social round, pair 1: Community feed and Post page

Decision Log #703, register Section 280. Developed on `claude/youthful-brown-n2goq1` (the branch this session was given; the brief named `sprint-6/web-social-community`).

**No schema, API, route, copy, behaviour, safeguarding or colour change.** Visual and layout only. No new hex, no new token value, no new dependency. Every `[COPY PENDING LEGAL REVIEW]` string is untouched. Colours stay exactly as they were, green text included (see section 3 for what that costs). Light mode only.

Small code additions beyond class names and the import line are listed in section 6 so nobody finds them by surprise: a first-load intro flag, an own-post and own-comment "entered" marker, a like "pop" counter, a tab-measure effect for the sliding underline, and a decorative comment avatar with wrapper divs.

Not touched: `messages/*`, the Bants and Groups pages' own files, and the Report forms and dialog (the `.report-dialog*` block in `ReportAction.css` is unchanged; the Report trigger and menu, which sit on every post, are restyled).

## How it was checked

- Throwaway Playwright harness (Chromium, headless), never committed, against the Vite dev server with every API call mocked. Session restored through a mocked `POST /auth/refresh`. Reduced motion **on** for the screenshots; motion on only for the behaviour probes. Chrome and the dev server were stopped afterwards.
- BEFORE screenshots were taken from `main` first, then AFTER from this branch. 300 files in `docs/screens/web-social-community/`: 52 feed, composer and post states plus 5 shared places, at 1280 (57), 390 (55), 820 (33) and 1024 (5, feed only), each as `<state>-before-<w>.png` and `<state>-after-<w>.png`. Device scale factor 1. The PNGs were re-encoded losslessly (pixel-identical, checked on a sample with `compare`), 27M down to 21M.
- Light checks only: `tsc --noEmit` and eslint on apps/web (both clean), and the touched tests in one process (`community/`, `CommunityPage`, `PostPage`, `BanterRoomPage`, `ClubFanPage`, `profile/`, `removedContent`): **31 files, 495 tests, all pass**. No full suite, no build, no e2e, no API tests.
- Layout overflow was probed at 1280, 1024, 820, 768, 390 and 360 over all 150 state and width combinations after the last edit. The only thing reported is the author name's ellipsis (intended, B-064); no horizontal page overflow.

## 1. Values set

Shared variables are in the new `apps/web/src/styles/socialControls.css` (content from the brief), imported from the TSX files, never by CSS `@import`.

| Area | Value |
|---|---|
| Post card | radius 16, padding 20 (16 at 560px and under), border and shadow as before, tokens only |
| Composer | radius 16; textarea min-height 96, radius 8, border `--social-border`, 16/24; submit 40 tall, 44 hit area; disabled submit is the `--sn-icon-inactive` fill with secondary text (not opacity alone) |
| Composer tabs | 40 tall, 44 hit area; active tab has a 1px bar that slides between tabs (`translateX` plus `scaleX` only, measured width written to `--tab-x` and `--tab-w`) |
| Follow pill | 32 visible, 44 hit area, 1px `--social-border` outline, hover tint and border, press 1px |
| Like, comment, save | 40 tall, radius 6, 44 hit area, hover tint, press 1px, `nowrap`; heart is outlined when not liked and solid when liked (same glyph, `-webkit-text-stroke`) |
| Comments | row with a decorative 32px avatar, input 48 tall, Reply 40 tall (44 hit area), "Load more comments" 40 tall (44 hit area; 48 and full width at 560px and under on the feed), outline in `--social-border`, green text kept |
| Report trigger and menu | trigger 32 visible, 44 hit area; menu radius 12, `--sn-elevation-2`, items 44 tall, 150ms rise-in |
| Own-post menu, delete confirm, comment settings | same classes as the Report menu and form, so the same popover values; the form's Submit and Cancel are 40 tall |
| Media attach buttons | 40 tall, 44 hit area |
| Upload tray tiles | radius 12, thumbnail radius 8; Remove, Cancel and Try again 32 visible, 44 hit area, 12px gap between stacked ones; at 600px and under the buttons drop to their own row so the file name and status keep the full width; status chips break at spaces only |
| Media report panel | radius 12, `--sn-elevation-2`, entrance animation; reason textarea min-height 96, 16/24; Submit and Cancel 40 tall |
| Sensitive-media cover | min-height 44, hover tint, press keeps the centring transform; Hide chip 32 visible, 44 hit area; hints raised from 11px to 12px |
| Final Week carousel | panel radius 16, Montserrat title; arrows 40 with 44 hit area, 12px apart; dots are 44px buttons with an 8px dot: hollow ring in `--social-border` when inactive, solid navy when active; tile hover is a border mix plus `--sn-elevation-1`, press 1px |
| Post page | back button 44 with hover and press; title Montserrat 18/28; first paint fades in over 150ms |
| Pinned entry | label moved to the caption tokens; the card inside takes the standard card values |
| Focus | one navy 2px ring, offset 2px, on every control above (one exception: the failed sensitive-media tile uses offset -4px because its overflow clips an outside ring) |
| Hover and press | 150ms (`--social-fast`), colour and border only, 1px press; nothing lifts except the carousel tiles |
| Motion | 240ms enter (`--social-enter`), 40ms stagger, transform and opacity only, nothing loops; every animated or transitioned selector is listed in a `prefers-reduced-motion` block, and the three motion variables are 0ms under reduced motion |
| Type | nothing under 12px on these pages: tokens caption 12/16, body-sm 13/20, body 14/22, body-lg 16/24 |

Entrances: on first load of the feed, the first 6 posts fade and rise 8px, 40ms apart. The flag is kept in `sessionStorage` (`sn-community-feed-intro`), so it plays once per browser tab and is not replayed on a second visit, on Load more, or by posts that arrive later. A post you have just published enters on its own. A new comment you add fades in. Liking a post gives the heart one 1 to 1.15 to 1 pop.

## 2. States restyled (screenshot name in brackets; every one captured at 1280 and 390, except `composer-focus`, which is 1280 only, and `shared-chat-tray`, which is hidden at 390 by design)

- **Feed**: loading (`feed-loading`), loaded (`feed-loaded`), empty (`feed-empty`), error (`feed-error`), Load more idle, loading and error (`loadmore-*`), pinned entry normal and contest-locked (`pinned-*`).
- **Composer**: empty, focus, typed, over the limit, submit error, tabs on Create a Post, Contest tab, contest done (`composer-*`), Final Week panel open and closed (`final-week-panel*`), Final Week carousel (`final-week-carousel`), uploading, uploaded, upload error (`composer-upload*`).
- **Post card**: default, liked, saved and following, follow clicked, like clicked (`post-default`, `post-liked`, `post-saved-following`, `post-follow-click`, `post-like-click`).
- **Comments**: open, empty, more, sending, error, removed, own with Hide (`post-comments-*`, `post-comment-*`).
- **Menus**: Report menu, own-post menu, delete confirm, comment settings (`post-report-menu`, `post-own-menu*`).
- **Media**: image, failed, rejected, in review, sensitive covered, revealed and failed, media report panel open (`post-media-*`).
- **Post page**: loading, loaded, not found, removed, error (`postpage-*`).
- **Shared places** (no state of their own, see section 5): `shared-bants-room`, `shared-club-fan`, `shared-profile-posts`, `shared-profile-saved`, `shared-chat-tray`.

820 was captured for 33 states and 1024 for the feed (5 states). 820 and 1024 were measured for overflow but not opened (section 8).

## 3. Contrast (computed from the real token values, not measured on screen)

Same arithmetic as `authContrast.test.ts`. Alpha tokens are composited over white (or over their own fill where noted).

| Pair | Ratio | Needed |
|---|---|---|
| Control border, navy 60% on white | 3.76:1 | 3:1 |
| Hover border, navy 80% on white | 6.80:1 | 3:1 |
| Border on the green-tint-12 hover fill | 3.41:1 | 3:1 |
| Hover border on the green-tint-12 fill | 6.17:1 | 3:1 |
| Navy text on white; focus ring and sliding tab bar on white | 12.58:1 | 4.5:1 (3:1 for the ring and bar) |
| Secondary text (navy 70%) on white | 5.01:1 | 4.5:1 |
| Navy on green-tint-12 | 11.42:1 | 4.5:1 |
| Secondary text on green-tint-12 | 4.55:1 | 4.5:1 |
| White on navy (chips, primary buttons, `--sn-text-on-navy`) | 12.58:1 | 4.5:1 |
| Navy on green (Follow when filled; primary button text where used) | 5.28:1 | 4.5:1 |
| **Disabled submit text, secondary text composited over the `--sn-icon-inactive` fill** | **4.35:1** | 4.5:1 (disabled controls are exempt from WCAG 1.4.3, same precedent as the report dialog) |
| **Green text on white** (active like and save, "Load more", "Load more comments", links, "Saved") | **2.38:1** | 4.5:1 |
| **Green text on green-tint-12** (liked button hover) | **2.16:1** | 4.5:1 |
| **Inactive carousel dot ring, the old solid `--sn-icon-inactive` dot** | 1.32:1 | 3:1 (so the dot is now a hollow ring in `--social-border`, 3.76:1) |

Three rows fail on purpose and need a decision, not a code fix: green text on white at 2.38:1 (kept, because the brief says colours stay exactly as they are, but it is a real accessibility failure on liked, saved, Load more and links), green text on its tint, and the 4.35:1 disabled text. If the brand wants these fixed, the answer is a derived darker green for text, which is a Decision Log item, not something to do silently.

## 4. Sizes measured in the browser (computed boxes, 1280 and 390)

| Element | Visible height | Hit area (`::before` box) |
|---|---|---|
| Composer submit, comment Reply | 40 | 44 |
| Like, comment, save | 40 | 44 |
| Follow pill | 32 | 44 |
| Report trigger | 32 | 44 |
| Composer tab | 40 | 44 |
| Media attach buttons | 40 | 44 |
| Carousel arrows | 40 | 44 |
| Carousel dots | 44 (8px dot inside) | 44 |
| "Load more comments" | 40 | 44 |
| Media report trigger, Hide chip | 32 | 44 |
| Back button (post page) | 44 | 44 |
| Comment input | 48 | 48 |

Found and fixed while measuring: `::before` insets run from the padding box, so every control with a 1px border had a 42px hit area, not 44 (Follow, "Load more comments", the tray's Remove and Cancel and Try again, the media-report buttons, the Report form's Cancel). Their insets are 1px larger now and the table above is the re-measured result for Follow, "Load more comments", composer submit and the like row. The tray and Report-form buttons were corrected the same way and not re-measured in the browser; that is in section 8.

## 5. Shared-sheet impact notes (one line each)

`CommunityPage.css` is shared. Feed-only behaviour hangs off modifier classes that only `CommunityPage.tsx` sets (`.post--enter-first`, `.post--enter-own`, `.comments__more--posts`), so nothing below plays an entrance.

- **Bants room page**: post cards pick up the new radius, 40px actions, Follow pill and comment styling; the page's own header, "In My Bants" button and its own composer are unchanged (its disabled Post button is still the old pale green, see section 9).
- **Club fan page**: post cards and the comment form take the new values; the header and Leave button are unchanged.
- **Profile Posts tab**: post cards and the pinned entry take the new values; the profile header, About card and tab strip are unchanged.
- **Profile Saved tab**: same post cards; "Saved" stays green (text 2.38:1, section 3); the tab strip is unchanged.
- **Community chat tray**: unchanged. It does not use these classes. At 1280 it still overlaps the feed's right edge exactly as before; it is hidden at 820 and below by design (`shared-chat-tray` has no 390 pair for that reason).

BEFORE and AFTER of all five were opened as side-by-side pairs at 1280 and look right. The 390 pairs for the four that have one were not opened.

## 6. Deviations from the brief, and code that is not just classes

1. **Intro per browser tab.** The brief says first load, not on refresh. "Refresh" is read as an in-app refresh as well as a browser reload, so the intro is claimed once per tab through `sessionStorage`. A reload in the same tab does not replay it. Say if you want it per page load.
2. **Small TSX motion hooks** beyond class names and the import line: `CommunityPage.tsx` (the intro claim, the entering marker, an `enter` and `enterIndex` prop on `PostCard`, the Load more class), `PostCard.tsx` (props, a like "pop" counter, own-comment tracking, icon spans, the comment avatar and wrapper divs), `PostComposer.tsx` (a tab-measure effect). Accessible names are unchanged. `CommunityPage.test.tsx` has a new `entrance motion` block of 5 tests (first-6 intro and stagger, no replay on a second visit, none on Load more, own post enters, like pop).
3. **Comment avatar**: a decorative 32px avatar was added, per the brief. It is not in Figma (section 7).
4. **Disabled submit** uses the `--sn-icon-inactive` fill and secondary text (4.35:1), the same precedent as the report dialog.
5. **Trend rows** are sample content and not links, but got the hover tint the brief asked for.
6. **No card hover** on posts and the pinned entry: they are not clickable. Only the carousel tiles lift.
7. **Feed error** has no "Try again" button in the code, so none was added (no new copy or behaviour).
8. **Header spacing at 390**: Follow and Report get a little less horizontal padding at 560px and under so the author's name keeps its room. First pass, the larger buttons made names truncate earlier than before ("Jordan R…" against "Jordan Rey…"); after the change the names show at least as much as before ("Jordan Reyes" in full). Hit areas are unchanged because they come from `::before`.
9. **Contest post chip**: one line (`nowrap`); at 390 it drops under the name as a whole pill. It used to wrap into a two-line pill.
10. **Upload tray at 600px and under**: buttons on their own row, file name and status given the full width, status chips break at spaces only. On the first pass the failed-upload chip was stacking one letter per line; it did the same BEFORE, my wider buttons made it a little worse, and it is fixed now.

## 7. Code only (shipped, but never drawn in Figma)

Each has a screenshot to compare against the Figma frames. **Update (Decision Log #704, register Section 281): every state in the first ten bullets below now has a Figma frame, desktop and mobile, on page `0:1` in a new band at x=12000 (desktop) and x=12776 (mobile), y=60600 to 72900. Ids, measured heights and what was approximated are in `docs/figma-community-code-only-report.md`.** The last bullet (motion) cannot be drawn and has no frame.

- 32px comment avatar (`post-comments-open`)
- Outlined heart when not liked and solid when liked (`post-default` against `post-liked`)
- Hollow inactive carousel dots (`final-week-carousel`)
- Own-post popovers for comment settings and delete (`post-own-menu-settings`, `post-own-menu-delete`)
- Media report panel (`post-media-report-open`)
- Upload tray states (`composer-uploading`, `composer-uploaded`, `composer-upload-error`)
- Sensitive-media failed state (`post-media-sensitive-failed`)
- Plain media failed state (`post-media-failed`)
- Own comment with Hide and Unhide (`post-comment-own-hide`)
- The sliding tab underline, the like pop and the entrance motion (no screenshot can show these)

## 8. Not checked

- A real phone. Everything at 390 and 360 is a desktop Chromium window at that width.
- Firefox and Safari, including `color-mix`, `::before` hit areas and the heart's `-webkit-text-stroke` outline.
- Any screen reader (VoiceOver, NVDA, TalkBack). Accessible names are unchanged in the code and the tests pass, which is not the same thing.
- A keyboard-only walkthrough. The focus ring is in the CSS and shows on the composer in `composer-focus`; I did not tab through every control.
- Forced-colours mode.
- Real API responses and real data volumes. All data is mocked: short names, up to 6 posts, 4 comments.
- Video media. There was no video fixture, so video posts, the sensitive-video blur and the duration chip were not captured.
- Hover, press and focus on each control were not screenshotted; they are asserted by CSS tests and by reading, and the contrast numbers in section 3 are arithmetic.
- Motion timing in a real browser: captured with reduced motion on; the animation classes are covered by the five new jsdom tests and the CSS test that checks every animated selector is in the reduced-motion block.
- 820 and 1024 screenshots (38 pairs) were measured for overflow but **not opened**.
- The 390 side of the four shared-place pairs, and the BEFORE side of nearly every state, was not opened (BEFORE was opened for about 8 states: feed loaded, post comments open at 390, the five shared places, and the upload and rejected tiles at 390).
- Tablet frames against Figma: nothing was compared against Figma at all; the brief's values were applied and checked on screen only.
- The hit areas of the tray buttons and the Report form buttons after the 1px inset correction (the CSS was changed; the browser was re-measured for Follow, "Load more comments", composer submit and the like row only).
- No full test suite, build or e2e (by instruction). CI does the rest.

## 9. Noted but left out

- Live-arrival fade, comments-section close animation and the carousel-tile intro. The feed has no live push and a close animation needs a delayed unmount, which is behaviour.
- Bants room composer's own Post button (disabled state is still the old pale green; it is that page's own control, a later round).
- Green text contrast (section 3).
- The feed-loading skeleton is not animated here (it already used the shared quiet progress pattern; nothing new added).
- The own-post popovers are placed by the existing absolute positioning and overlap the post header text at narrow widths. Placement is behaviour, left alone.
- The `.report-dialog*` block and the Report forms (a later round).
- The Build Plan docx has no #703 row; this entry resolves and supersedes no earlier Decision Log entry, so there is no forward pointer to add.

## 10. Screenshots read

I opened **10 single files at their own size** (feed loaded before and after at 1280, post comments open before and after at 390, composer contest, post own menu and Final Week carousel after at 1280, and the profile Saved and chat tray BEFORE at 1280). The remaining reads were **contact sheets**: 9 sheets of 6 AFTER states at 1280 (reduced to 520px wide, small text is hard to read), 7 sheets of 8 AFTER states at 390 (native size, 4 across), 5 BEFORE/AFTER pair sheets of the shared places at 1280 (760px wide), and 9 extra pair and detail sheets while fixing the upload tray and header. Every one of the 52 restyled AFTER states was seen at least once at 1280 and every one of the 51 that have a 390 shot was seen at 390, on a sheet. Timing matters: the 1280 sheets and the first five 390 sheets were read before the last two edits (the header padding and the Contest chip at 390, then the upload-tray layout). After those I re-read only the upload and rejected tiles, `post-like-click`, `post-default` and `feed-loaded` at 390, and the last two 390 sheets, all from the final captures. The final AFTER set was re-captured in full, and the overflow probe and the tests were re-run on it, but I did not re-read every sheet. The 820, 1024 and BEFORE shots were not read, apart from the BEFORE shots named above. Read this as: layout and clipping were checked by eye, but sub-pixel details, small text and colour differences were not.
