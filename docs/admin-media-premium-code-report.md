# Admin Media library, upload and preview: premium design in code, and the lists' "Load more" (S-MEDIA-CODE, Decision Log #634)

Values only. No copy, structure, behaviour, API or schema change. Source: Figma `361:553`, `916:2362`, `917:24`, `396:442`
(read live), `docs/figma-admin-media-premium-report.md` (#629) and `docs/figma-admin-media-lists-followup-report.md` (#633).

## Changed
- `media.css`: width 1098; card, table, drop zone and preview radius 12; header 40, sentence case; rows 52 with a hairline,
  14/22, name 500; tabs 36 high, 500; pill 24 high; buttons 40 high, radius 8; small button 32 high, 5/12, 13/500; error is
  the alert-bar callout (margin 0, 13/20, 400).
- `content.css`: `.ac-list-page .ac-btn--sm` (Load more) 32 high, 5/12, 13/500. `.ac-create` untouched.
- No `.tsx` file changed. `.med-*` is used only by `pages/media`; Media review uses `.media-*`.

## Judgment calls and where the frames differ from the brief
- The Type pill is lowercase in the frames ("image", "video"), not sentence case. `text-transform: lowercase` is kept and
  no display map was added.
- Tabs take `line-height: 20px` and padding 7/4 to reach the frame's 36 height.
- "Add Media" is centred on the tabs line (frame: button 258, tabs 260).
- The alert bar is a positioned `::before`, so the message and "Retry" stay inline.

## Measured (headless Chrome, content 1098 wide, real CSS, hand-copied markup)
| Item | Before | After | Figma |
| --- | --- | --- | --- |
| Card, table radius | 10 | 12 | 12 |
| Details card padding / height | 20 / 140 | 20 / 140 | 20 / 140 |
| Header height / case | 43 / uppercase | 40 / sentence | 40 / sentence |
| Row height / text | 49 / 13, 400 | 52 / 14/22 | 52 / 14 |
| Column x (from table edge) | 20, 646, 842, 968 | same | same |
| Name weight | 600 | 500 | 500 |
| Tab | 26x35, 600 | 25x36, 500 | 25x36, 500 |
| Pill height | 21 | 24 | 24 |
| Add Media | 115x39, r6 | 115x40, r8 | 113x40, r8 |
| Upload (disabled 55%) | 90x39, r6 | 90x40, r8 | 89x40, r8 |
| Media "Load more" | 29, 12/600 | 32, 13/500 | no frame |
| List "Load more" | 87x29, 12/500 | 92x32, 13/500 | 92x32, 13 Medium |
| Drop zone | 480x115, r10 | 480x115, r12 | 480x116, r12 |
| File row | 480x32, r6 | 480x32, r6 | 480x33, r6 |
| Preview box | 480x300, r10 | 480x300, r12 | 480x300, r12 |
| Error | 39, navy border, r4 | 44, alert bar, r6 | no frame |

16 probes of other pages (Media review head and row, Dashboard card and title, Create article buttons, Articles list page
button, `ac` small button outside the list pages, Users, Activity, Settings card and button, Contest, Search card and retry,
page header title): none changed in any measured property. The harness ran twice: the second run confirmed the small
button's weight after a fix. It was not committed.

## Checks run locally
- Vitest, one worker: `media.test.tsx` and `articlesCategories.test.tsx`, 41/41. No test was edited. `--poolOptions` is not
  accepted by this Vitest version; `--pool=forks --maxWorkers=1 --no-file-parallelism` was used.
- `tsc --noEmit -p apps/admin`: clean.

## Skipped
- **Left to CI:** the full admin and web suites, API tests, `npm run build`, ESLint (no `.ts` or `.tsx` file changed, so it
  was not run).
- Not checked in a running app; the content's x position and the shared header and search bar were not measured or changed.
- Inter 400, 500 and 600 only were loaded in the harness.

## Open items (noted, not fixed)
- The old frame offered download and delete per file; the code has neither (frames follow the code).
- No frames for: library loading, error, empty, Images and Videos tabs, Load more; upload over-5-files note, uploading, all
  done, failed row; preview video, loading, "File not found".
- No field sets `aria-invalid`.
- #634 is not in the Build Plan docx Section 9 or the register's Section 7 coverage table.
