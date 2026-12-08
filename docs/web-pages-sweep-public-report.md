# Pages sweep: public, content and discovery pages (A12-C1, Decision Log #836)

Branch `sprint-6/web-pages-sweep-public`, from `origin/main` `c0112d4`. Register Section 374, row B-433. The pull request is not merged.

**Numbering.** The brief said Decision Log #826 and register Section 363. Both were already taken on `main` (CH-F16: #826, Section 363, B-425), so I first used #832, Section 369 and B-431, then renumbered to the next free set, #836, Section 374 and B-433, when CH-F18 and the motion pair merged first.

Scope: CSS only, twelve sheets. No `.tsx`, copy, route, API call, validation, field order or primary button changed. No `[COPY PENDING LEGAL REVIEW]` string touched (the legal sheet is CSS, the copy lives elsewhere). Safeguarding behaviour (block and report, sensitive-media blur, under-review and rejected labels, under-16 message, "removed by Soccernity", who-can-message, private-profile gating) is untouched: no component file was edited, only stylesheets.

## 1. Audit counts checked against `main`

The audit script (postcss, throwaway, not committed) reproduced the brief's table. Every file in it had stragglers as described. Two differences worth knowing:

- `ContactPage.css` also had an opacity-based disabled state on the field and the button, and a 1px border change as its only focus cue (no ring). Both fixed.
- `ShareLinks.css` had a green focus outline as well as the green hover text (the brief named only the hover).

## 2. What changed, file by file

Common to all twelve: `"Inter"` and `"Montserrat"` quoted names are gone (titles `var(--sn-font-display)`, the rest `var(--sn-font-ui)`), sizes sit on the type-scale tokens, radii on the scale, hex and `white` replaced by tokens, `:hover` inside `@media (hover: hover)`, `opacity` disabled states replaced by navy text on `--sn-icon-inactive`.

| File | Changed | Kept on purpose |
|---|---|---|
| `pages/ContactPage.css` | Page font to UI; hero, title and success title to display 600; field and option text `title` step (24/32, was raw 24); error `body-sm`, alert `body`, helper, notice, button `body-lg`, success line `title-sm`, tag `caption`; mobile 10/11/12px all to `caption` with the caption line height; hero radius 25 to `xl`, field 12 to `lg`, mobile 6 to `sm`; `#fff` to `--sn-text-on-navy`; dropdown shadow to `--sn-elevation-2` (same value); input ring (2px navy, offset 2) on `:focus-visible` next to the old border change; ring added for the button, notice link and options; active and chosen option gain a 3px green inset bar (a cue beyond the tint); disabled input and button no longer use opacity. | Hero 48 and 40px and the page title 48px (display sizes above 32). Submit button `border-radius: 0` (the Figma square button). Mobile submit stays 28px tall (not made taller, so it stays under 44px; see section 8). |
| `pages/NotFoundPage.css` | All text to UI font; title 40/48 display font; code `body`; body `body-lg`; links `nav` (15px is a real token, exact match); button radius `lg`, `--sn-text-on-navy` without the `#fff` fallback; mobile title to `title` step, mobile 15px body override removed (equals desktop); rings added for button and links. | Title 40/48px (display above 32). |
| `pages/legal/LegalPage.css` | Page UI font, headings display 600; h2 `title`, h3 `title-sm`, h4/h5 `body-lg`, table `body`; the `#282e65` and rgba fallbacks inside `var()` removed; banner radius `md`; hr hairline is `--sn-icon-inactive` (its value is exactly 15% navy); ring for links. | Table cell border `rgba(40, 46, 101, 0.2)`: no token has that value (listed in section 4). |
| `pages/coming-soon/ComingSoonPage.css` | Badge `caption` UI, title display, body and CTA `body-lg`; `#fff` to `--sn-text-on-navy` (comment about the "disclosed exception" removed); radii `full` and `md`; hover inside `@media (hover: hover)`; ring for CTA. | Title 40px (display above 32). |
| `components/removed/RemovedPlaceholder.css` | UI font; text `body`; the 9px tag and 11px meta move to `caption`; bubble radius 14 to `xl`; heading line display 600 at `title-sm` (22px sat between 20 and 24; 20 kept, see section 6). | No ring: the sheet holds no interactive element (it is a text notice; the test asserts no `cursor: pointer`). |
| `pages/blog/BlogPage.css` | Titles display 600 (clamp ranges kept), badge `body` 600, tabs, search, see-more, empty `nav`, excerpts and dates on tokens; radii 20 and 25 to `xl`, 10 to `lg`, 12 to `lg`, 8 to `md`; `#fff` to token; search box shows a 2px navy `:focus-within` ring (the input keeps `outline: none`); rings for tabs, see-more, featured and card links. | Three `clamp()` titles (24 to 34px, 22 to 32, 22 to 34): fluid titles, all at or above 22px. |
| `pages/blog/ArticleDetailPage.css` | Titles display 600; meta and back on tokens; hero 25, related media 20 and comments card 16 to `xl`; form radii to `md`; submit `#fff` to token; disabled inputs and submit navy on grey; rings for back, related cards, inputs, submit. | Article title `clamp(26px, 3.4vw, 44px)` and related title `clamp(22px, 2.4vw, 32px)`; body paragraph keeps its 1.7 line height (size is the `body-lg` token). |
| `pages/blog/ShareLinks.css` | Label `body` UI. Hover no longer turns the icon green: it keeps the navy icon, lifts 2px (as before) and gains a 2px green underline; the whole rule is inside `@media (hover: hover)`, and the reduced-motion reset follows the same nesting. Focus ring green to navy. | The existing transition (transform and opacity on `--sn-duration-fast`) and its reduced-motion block. |
| `pages/clubs/ClubsPage.css` | Every `"Inter"` to UI; titles (page, club name, section) display 600; 34 and 30px to `headline`; radii 8, 12, 16, 6 to scale; search box `:focus-within` ring; rings for card link, Join/Leave, Load more, back link, Follow; three opacity disabled states to navy on grey. Mobile fan-page title to the `title` token. | Fan badge initial 36px (display above 32); the search glyph's `font-size: 16px` (an icon, not text). Join button keeps its green fill with `--sn-text-on-green`: a fill, not green text. |
| `pages/notifications/NotificationCentrePage.css` | UI font, page and empty titles display 600 (34 to `headline`, 26 to `title`); `color: white` to token (twice); radii 10, 22 and 44 to `full`, 12 to `lg`, 6 to `sm`, 16 to `xl`; opacity disabled states to navy on grey; rings for Mark all, tabs, rows, Load more, empty CTA. | Unread cue is the tint plus the green dot (see section 8). Tab underline stays green (a border, not text). |
| `pages/search/SearchTrendingPage.css` | All Montserrat and Inter to tokens; group and card titles display; the 8, 9 and 10px text (news blurb and date, trends count, See more, follow pill, row error, crest initials) moved to `caption`; radii 10, 12, 13, 8, 6 and 999px to scale; `#fff` to token (twice); search field `:focus-within` ring; rings for chips, load more, status link, club row, refresh, See more, news and fixture rows, Follow; disabled "more" icon and Follow pill and Load more use navy on grey. | Search glyph. |
| `pages/search/VideosCarousel.css` | Card, tile and modal radii to scale (2px views pill to `sm`); 10px subtitle and 7px views pill to `caption`; title display; rings for tile, retry and close. | `rgba(255, 255, 255, 0.38)` on the views pill (no token, section 4); the close button's `font-size: 24px` glyph. |

## 3. Values set

Type tokens used: `caption` 12/16, `body-sm` 13/20, `body` 14/22, `nav` 15/20 (exact 15px match, a real foundation token, not in the brief's list), `body-lg` 16/24, `title-sm` 20/28, `title` 24/32, `headline` 32/40. Where the original had a unitless line height (1.4, 1.5, 1.6) it was kept, so text blocks keep their rhythm; where it had none (`normal`) the token line height now applies. Ring: `outline: 2px solid var(--sn-brand-navy); outline-offset: 2px` (inset `-2px` on the dropdown options, which sit inside a clipped list). Disabled: `--sn-icon-inactive` fill, navy text, no opacity.

Title weight: the brief's rule is "Montserrat 600". Titles that were 700 or 800 are now 600. This is the most visible change on Contact, Not found, Coming soon and the Blog.

## 4. Kept literals with no token

- `pages/legal/LegalPage.css`, table borders: `rgba(40, 46, 101, 0.2)` (the 15% hairline became `--sn-icon-inactive`; 20% has no token).
- `pages/search/VideosCarousel.css`, views pill: `rgba(255, 255, 255, 0.38)`.

## 5. Raw sizes and radii left (all listed in the test)

Display sizes above 32: Contact hero 48 and 40, title 48; Not found title 40; Coming soon title 40; Clubs fan badge 36. Fluid `clamp()` titles: Blog hero, Blog section, Blog featured, Article, Article related. Glyph sizes: Clubs search icon 16, videos close 24. No raw radius is left: the test allows only the five tokens, `50%` and `0`. A 2 to 4px line-end radius that could have stayed was moved to the scale (the 2px views pill became `sm`).

## 6. Between-step sizes (kept the nearest step, listed)

Contact mobile hero titles 25 and 21 became `title` 24 and `title-sm` 20; Blog and Article card titles 19 and 20 became `title-sm` 20; removed-placeholder heading 22 became `title-sm` 20 (equal distance to 24; the smaller was chosen so a narrow chat bubble does not wrap more); Notification empty title 26 became `title` 24; Notifications and Clubs page titles 34 and Clubs fan name 30 became `headline` 32; Not found mobile title 28 became `title` 24; Legal h2 28 became `title` 24. The 8, 9, 10 and 11px text all became `caption` 12; the Search news card grows visibly as a result (see the `search-trending` pair), and the Suggested Follow pill keeps its 21px height with 12px text (`min-width` unchanged, so a long label would widen it; not seen with the mock data).

## 7. Focus ring check, per sheet

| Sheet | Result |
|---|---|
| `ContactPage.css` | Had a border-only focus change on inputs (no ring): ring added. Button, notice link, options: added. |
| `NotFoundPage.css` | None before: added (button and links). |
| `LegalPage.css` | None before: added (`.legal-page a`). |
| `ComingSoonPage.css` | None before: added (CTA). |
| `RemovedPlaceholder.css` | No interactive element: none needed. |
| `BlogPage.css` | None before: added (tabs, See more, featured, card); search box `:focus-within`. |
| `ArticleDetailPage.css` | None before: added (back, related card, form inputs, submit). |
| `ShareLinks.css` | Own rule, colour corrected green to navy. |
| `ClubsPage.css` | None before: added (card link, Join/Leave, Load more, back, Follow); search box `:focus-within`. |
| `NotificationCentrePage.css` | None before: added (Mark all, tabs, rows, Load more, CTA). |
| `SearchTrendingPage.css` | None before: added (chips, load more, status link, club row, refresh, See more, news and fixture rows, Follow); search field `:focus-within`. |
| `VideosCarousel.css` | None before: added (tile, retry, close). |

`styles/global.css` and `styles/socialControls.css` carry no `:focus-visible` rule for these classes, so no sheet relies on a shared rule; each states its own. The sheets for the Search page also reuse `.sn-*` header controls that belong to the AppShell and were not touched.

## 8. Contrast (computed, WCAG relative luminance)

| Pair | Ratio |
|---|---|
| Navy `#282E65` on white `#FFFFFF` (page and surface) | 12.58:1 |
| Navy on the green 12% tint over white (`#EFF7E5`, the Contact panel and tinted rows) | 11.45:1 |
| Navy on `--sn-icon-inactive` over white (`#DFE0E8`, the new disabled fill) | 9.57:1 |
| Green `#7BB929` on white (the new 2px share-link underline, not text) | 2.38:1 |

The brief asked for the contrast of "navy text with a green underline" links. None of these twelve sheets had a green text link (only the share-link hover was green, and it is an icon), so no link was converted to the navy-plus-green-underline pattern. The share-link underline is a non-text hover cue; at 2.38:1 it is under the 3:1 non-text guideline, but it is a redundant extra on top of the 2px lift, and keyboard focus uses the navy ring. If you want it to meet 3:1 on its own, switch it to navy.

## 9. States restyled, and screenshots

Folder `docs/screens/web-pages-sweep-public/`, 138 files: 23 states, each `<state>-before-<w>.png` and `<state>-after-<w>.png` at 1280, 820 and 390 (reduced motion on, every API call mocked with `page.route`, Chromium headless, throwaway harness not committed, dev servers and browser stopped afterwards). Before is from `main` `c0112d4` served from a second checkout, taken before any CSS edit.

States: `notfound`, `terms`, `privacy`, `coming-soon-scouting`, `coming-soon-academy`, `contact-empty`, `contact-filled`, `contact-error`, `contact-dropdown`, `contact-sent`, `blog-results`, `blog-empty`, `blog-error`, `article` (hero, body, related, share links), `article-share-focus`, `clubs-list` (Join and Leave), `clubs-empty`, `clubs-fan`, `notifications` (unread and read), `notifications-empty`, `notifications-error`, `search-trending` (trending, news, suggested, fixtures), `search-people`. `terms` and `privacy` are cropped to the top 3200px so the folder stays at 17 MB.

**Screenshots I could not reach or did not take:** the removed-content placeholder (post, comment, media) and the username-review card on the Notification Centre (both need specific content shapes; code-only below); blog loading (no hold on the mock); clubs search with results and join in-flight and error states; Search news with real thumbnails, the videos carousel with tiles (the mock returned no videos, so only the empty line shows), and the people results with a Follow press. Blog "empty search" was shot as the empty list, not a typed query.

**What I opened:** 14 images. 12 were before and after pair sheets at 50 to 100% scale (contact-empty, contact-dropdown and contact-error at 390, blog-results, article, article-share-focus, notifications, clubs-list, search-trending, coming-soon-scouting at 390, terms at 390), 1 single full-size (`contact-sent-before-1280`), and 1 contact sheet of eight 390 pairs at 62% (notfound, clubs-fan, notifications-empty, notifications-error, search-people, blog-error, blog-empty, clubs-empty). The remaining images, including all 820px shots and `privacy` at every width, were not opened by me. Image differences were computed (every one of the 69 before and after pairs differs in pixels), but a difference is not a check that it looks right.

## 10. "Code only" list (states the code ships that no Figma frame draws; for the Figma builders)

With the screenshot that shows each where one exists:

- Contact field error with the navy focus ring on the first field: `contact-error-after-*`.
- Contact category dropdown with the new 3px green bar on the active row: `contact-dropdown-after-*`.
- Contact disabled field and submit (navy on grey, while sending): no screenshot (sending state not held).
- Blog tab keyboard focus, See more focus, featured and card focus rings: no screenshot.
- Article share links: hover (lift plus green underline) and focus (navy ring): `article-share-focus-after-*`; the hover itself needs a real pointer and was not shot.
- Article comment form disabled (grey fill, "sample" thread): `article-after-*`.
- Clubs Join in flight, Leave, error line, disabled Load more, Follow and Following: `clubs-list-after-*` and `clubs-fan-after-*` show Join and Leave and Follow only.
- Notification Centre unread tint with the green dot, read card with border, Mark all as read disabled (grey fill, shown on the empty page): `notifications-after-*`, `notifications-empty-after-*`, `notifications-error-after-*`.
- Notification Centre username-review card and the "no longer available" italic line: not reached.
- Search chips (desktop underline, mobile pill), the news, trends and suggested cards at the 12px floor, the disabled "more" icon, the Follow pill: `search-trending-after-*`.
- Removed-content placeholder (bubble, row, heading): not reached.
- Videos carousel tile and modal, retry link: not reached.

## 11. Checks run

- `pagesSweepPublic.test.ts` (new): 122 tests over the twelve sheets, run in one process (`--maxWorkers=1 --no-file-parallelism`); it fails 19 of them against the three original sheets I swapped back in, so it does catch regressions. It checks: parses; no hex or listed-only rgba literal; no family named, `font` ends in a font token; no size under 12px, raw sizes only from a listed set; radius only from the five tokens, `50%` or `0`; no green or alert red text colour; every `:hover` inside `@media (hover: hover)`; no `all` or layout-property transition; a reduced-motion rule where something transitions or animates; no opacity-based disabled state; a 2px navy ring for the listed interactive classes per sheet; each `outline: none` input is covered by a `:focus-within` or its own ring; the share link hover lifts and underlines and never colours the icon green.
- Page tests, one file at a time, single worker: Contact 31, NotFound 5, Blog 10, Clubs 13, ClubFan 11, ComingSoon 4, NotificationCentre 43, SearchTrending 18, removedContent 11: all passed. (No `.tsx` changed; these confirm nothing regressed.)
- `tsc --noEmit` for `apps/web`: clean. `eslint` over `apps/web/src`: clean.
- No full suite, no API tests, no build, no e2e.

## 12. Not checked

A real phone, Safari, Firefox, a screen reader, keyboard-only walkthrough (the rings are verified in CSS and one focus screenshot, not by tabbing every page), forced colours, real API responses (all mocked, with shapes I wrote from the client types, so empty-field and long-text cases are untested), real data volumes, hover (no pointer in the harness), the sending and in-flight states, and the Montserrat file loading in production (in my harness the `before` titles look like a heavy Inter, which suggests the old quoted `"Montserrat"` declaration did not resolve to the loaded font file there; I have not confirmed why, so part of the before and after type difference may come from that and not only from the sweep).

## 13. Noted but left out

- Unread notifications are marked by the green tint and a green dot that is `aria-hidden`; there is no text or accessible cue. Adding one needs copy or a visually hidden label that does not exist in the component yet (a `.tsx` change, out of scope here).
- Touch targets under 44px that were not made taller (the brief says not to): Contact mobile Submit (28px), Clubs roster Follow (about 34px), the Search Suggested Follow pill (21px), the Search "See more" and refresh buttons and the videos carousel close button. None of these was measured here.
- The `.blog-tab--active` navy fill and the Search chip fill are colour plus weight, not a separate text or icon cue.
- Legal pages: h2 dropped from 28px to 24px and h3 stayed at 20px; this was a size-scale decision, so check it against Figma.
- Contact submit keeps `border-radius: 0` (square, as in the Figma frame) although the scale has no zero step.
- `docs/figma-notes.md` and the Figma frames: not touched here (A12-D1 and A12-D4 cover Figma).
