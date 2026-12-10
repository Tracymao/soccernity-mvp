# Figma: Terms, Privacy, Blog, Article and removed-content frames (A16-D)

Branch `figma/web-terms-privacy-blog-article`. Decision Log #881, register Section 421. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10.

**Result: all 26 states in scope were reached; `rule only 0`, `not reached 0`.** Nine states are `opened both`, five are `measured` (numbers and text hashes, no Dev picture opened beside the frame) and twelve are `no screenshot` (logged-in twins of a logged-out frame, and the four removed-content frames). Counts line:

`states in scope 26; opened both 9; measured 5; rule only 0; not reached 0; no screenshot 12; frames changed 22; frames drawn 4; layers archived 70 (in 16 hidden ARCHIVED frames)`

Only desktop (1440) and mobile (390) frames exist for these pages. There are no tablet frames, so the 820 Dev shots are `code only` (listed below).

## 1. Standing check

| | before | after |
|---|---|---|
| hash (first 2027 ids after `7230:71662`) | 3527024778 | 3527024778 |
| queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 4396 | 4400 (the four drawn Blog frames) |

Text checks (script over every frame touched, hidden layers and `ARCHIVED` layers ignored): nothing under 12px, nothing outside its frame, no overlapping text, except one pair per frame that is not mine: the shared footer's social glyph "f" overlaps the "facebook" label by 9 x 3px (footer is A13-A's).

## 2. Ledger

| State | Dev shots | Figma frame (id) | how checked | result |
|---|---|---|---|---|
| Terms, desktop logged out | `terms` 1280 | `6114:14352` | opened both (top 1500px of the Dev shot beside a Figma crop) | rebuilt |
| Terms, desktop logged in | none (Dev is logged out only) | `6114:14222` | no screenshot | same column as the logged-out frame, own header kept |
| Terms, mobile logged out | `terms` 390 | `6116:14685` | opened both (top of the page) | rebuilt |
| Terms, mobile logged in | none | `6116:14627` | no screenshot | rebuilt |
| Privacy, desktop logged out | `privacy` 1280 (not opened) | `6114:14601` | measured (every block's text hash equals the source's; table opened in Figma only) | rebuilt |
| Privacy, desktop logged in | none | `6114:14471` | no screenshot | rebuilt |
| Privacy, mobile logged out | `privacy` 390 (not opened) | `6116:14792` | measured | rebuilt |
| Privacy, mobile logged in | none | `6116:14734` | no screenshot | rebuilt |
| Blog results, desktop logged out | `blog-results` 1280 | `5953:11364` | opened both | rebuilt |
| Blog results, desktop logged in | none | `5953:10771` | no screenshot | rebuilt |
| Blog results, mobile logged out | `blog-results` 390 | `5956:11331` | opened both | rebuilt |
| Blog results, mobile logged in | none | `5956:10960` | no screenshot | rebuilt |
| Blog empty, desktop / mobile | `blog-empty` 1280 (opened) / 390 (not opened) | `8073:248992` / `8073:250366` (new) | measured (desktop: content height 344 and footer at 490 equal the Dev shot; mobile from the error shot's numbers) | drawn |
| Blog load error, desktop / mobile | `blog-error` 1280 / 390 (both opened) | `8073:249678` / `8073:250830` (new) | desktop opened both; mobile measured (Figma not opened) | drawn |
| Article, desktop logged out | `article` 1280 | `5997:11224` | opened both | rebuilt |
| Article, desktop logged in | none | `5997:10905` | no screenshot | same edits |
| Article, mobile logged out | `article` 390 | `6000:11377` | opened both | same edits |
| Article, mobile logged in | none | `6000:11346` | no screenshot | same edits |
| Blog / Article hero (component set) | seen in `article` | `7478:83183` | opened both (Placeholder variant through the Article frames); "With image" variant `no screenshot` | already matched: 1040 x 526, radius 16, tint |
| Blog / Related card (component set) | seen in `article` | `7478:83202` | opened both (Placeholder variant); "With image" `no screenshot` | title font fixed |
| Removed content, post notice desktop / mobile | none | `7035:59699` / `7035:59686` | no screenshot (compared with `RemovedPlaceholder` and `PostPage` code) | restyled |
| Removed content, removed comment desktop / mobile | none | `7035:59818` / `7035:59629` | no screenshot | label weight fixed |

`article-share-focus`, and every `focus-` shot, are `code only` (not drawn).

## 3. What changed

**Terms and Privacy (8 frames).** The old frames had a navy hero, a title and an older text revision inside a 1059 x 1084 scroll window. Each frame now has the shipped page: a "Draft, not approved." banner (green tint 12%, 2px navy border, radius 8) and the whole v0.24 text in a column that runs the full page (800px desktop at x 320, 326px mobile at x 32, 130px / 104px below the top, header 90 / 64). The text is poured by one script that parses the source markdown exactly as `SimpleMarkdown.tsx` does (headings, bold, italic, lists, the retention table); Montserrat 600 headings (`###` is 16px, `#` is 24px), Inter 16px at 160%, margins as `LegalPage.css`. The Terms text is 70 blocks, the Privacy text 90 blocks and a 22-row table (3 columns, 14px, 1px navy 20% borders, header row bold). **Every block's text hash was compared with a hash computed separately from `docs/legal-copy-draft-tos-privacy-policy.md`: all 70 and all 90 match.** One mismatch showed up first (a list item the code renders as its own paragraph) and was fixed. Frames are now 11,127px (Terms desktop), 24,020px (Terms mobile), 17,751px and 41,698px (Privacy), with the footer moved under the text.

**Blog (4 frames rebuilt, 4 drawn).** Hero (navy, 200px high, title Montserrat 600 34 / 24px), search field (628 x 56, radius 12, 1px inactive border), tabs (All active, Tactics, Training, 40px high), "Trending Topics" section and the featured card (605 x 360 tint cover, "Tactics" badge, 34px title, 16px excerpt, date row), all in one auto-layout column of 1250px (326px on mobile). Offsets equal the Dev shot (hero 122 to 321, search 342, tabs 418, title 502, featured 560 at 1280). The nine photo-section groups per frame were archived. Drawn: empty (tabs only) and load error ("All" tab and "Couldn’t load articles. Please try again shortly.", error text left in the Dev colour, secondary) in desktop and mobile.

**Article (4 frames).** The Comments section was archived in all four (layers below); title 32 to 44px (26px mobile) and the Dev fixture title; byline text; the single "Lorem ipsum" text became the two body paragraphs of the Dev shot (16px, 170%, secondary colour, 18px apart); the three related cards carry the Dev titles, excerpts and dates; the Related card component's title is now Montserrat 600 20 / 28 (it was Inter 18); page heights re-flowed.

**Removed content (4 frames).** From `RemovedPlaceholder.css` and `PostPage.css`: post-notice heading 24 to 20px at 28px line height (desktop), icon 22 to 20px, row gap 10 to 8, row padding 16 / 8, column gap 12 to 8, "Back to home" is Inter 500 14 underlined and 44 tall (it was 16 semibold, full width); the removed-comment label is Inter 500. The mobile notice frame grew from 193 to 233px high.

## 4. Copy fixes (code wins)

| frame | old | new |
|---|---|---|
| Terms (4), Privacy (4) | older revision text, a hero and a title | v0.24 text from the source, plus the draft banner |
| Article (4), title | "Zaha double helps Crystal Palace ease past Villa for first P…" | "The 4-3-3 that changed Sunday league" |
| Article (4), byline | "Posted by Admin · 08/08/2022 · 09:28" | "Posted by Soccernity Team · 07/12/2026 · 17:34" |
| Article (4), body | "Lorem ipsum dolor sit amet…" (one text) | "First paragraph of the article body." and "Second paragraph keeps going so the reading column shows its line height and measure at every width." |
| Article (4), related cards | "Kane joins 250 club…" and two others | "How to run a better warm-up in ten minutes" (06/12/2026), "Why grassroots clubs need a real home online" (05/12/2026), "Five drills for tight spaces" (04/12/2026), excerpt as the Dev shot |
| Blog frames | five category sections with photos | hero, search, tabs, "Trending Topics", the Dev fixture card ("The 4-3-3 that changed Sunday league") |

The article title, byline, body and related texts are the Dev harness's fixture data; they are in the frames because the screenshot wins, not because the page ships that copy.

## 5. Archived (hidden `ARCHIVED A16-D …` frames, moved to y + height + 400)

- Terms: `6114:14361`, `6114:14379`, `6587:22213` (frame `6114:14352`); the same three layers by name in `6114:14222`, `6116:14627`, `6116:14685` (archive frames `8069:594`, `8069:1355`, `8069:1497`, `8069:1639`).
- Privacy: `6114:14610`, `6114:14628`, `6588:22213` in `6114:14601`; the same three per frame in `6114:14471`, `6116:14734`, `6116:14792` (archive frames `8071:792`, `8072:1470`, `8072:1820`, `8072:2160`).
- Blog: nine groups in each desktop frame and ten in each mobile frame (archive frames `8073:576`, `8073:711`, `8073:748`, `8073:795`).
- Article, **Comments section** (heading, note, disabled Name and Comment fields, Comment button, the three sample comments and the "Sample, not real comments" caption) in all four frames: `7478:83245` (`5997:11224`), `7478:83209` (`5997:10905`), `7478:83317` (`6000:11377`), `7478:83281` (`6000:11346`). The old single body text is archived next to it: `5997:11239`, `5997:10920`, `6000:11390`, `6000:11089`. The Dev article shots on `main` before A16-B merged still show the section.

## 6. Figma only, code only

- **Figma only:** the Article Comments section above (removed by founder decision, Decision Log #879); the Blog photo-section pages (five category groups with photos).
- **Code only (not drawn):** Blog grid cards, "See More" and the per-category sections below the first section (the Dev shots stop at 900px and show only the featured card), the Blog loading and search-results states, `article-share-focus` and every `focus-` shot, the 820 (tablet) shots for all of these pages, the article "not found" and "error" states.

## 7. Not matched or not checked

1. Terms mobile banner: the Dev shot breaks "2026-09-05" after "2026-" (the browser breaks at a hyphen); Figma does not, so the banner is 314px high against 310px.
2. Privacy retention table: the Dev shots end at 3200px, above the table, so column widths (230 / 360 / 210 desktop, 96 / 142 / 88 mobile) are estimates; the code's table uses browser auto widths.
3. The Privacy Dev shots were not opened beside the frames (text hashes and the table render only), so Privacy is `measured`, not `opened both`.
4. The removed-content frames still print `[COPY PENDING LEGAL REVIEW]` after the label ("Soccernity removed this post.", "This comment was removed by Soccernity"). The shipped components render the label without the tag. I left the tags in place (they mark pending legal copy); the founder should say whether the frames should drop them.
5. Blog results below the first section are code only; the real page may also show the grid and category sections.
6. Mobile logged-in twins and desktop logged-in twins were not compared with a screenshot (the Dev shots are logged out); their header is the shared navbar.
7. Premium rail check: none of these frames has a rail row (zero fixed).
8. A pre-existing overlap in the footer (see section 1) is not mine.
