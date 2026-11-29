# Figma: mobile match row, article share rows and comment area follow the shipped pages (CH-F3)

Date: 2026-11-29. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `figma-mobile-row-share-login`. Figma and docs only: no application code changed, no tests run. Light mode only; tablet and dark frames untouched.

The reference was the web app built from `origin/main` (`48564f0`), served with `vite preview`, API mocked, captured with Playwright and installed Chrome: the Sports Hub list at 390px (logged out and in, with "Wolverhampton Wanderers" and "Brighton and Hove Albion") and the article page at 1440px and 390px.

## Backups

Cloned before any edit, named `ARCHIVED — <name> (before CH-F3)`, at y 388100. To revert a frame, use its backup, or undo the changes listed below.

| Frame | Backup |
|---|---|
| `5647:8023` | `7473:81236` |
| `5647:8169` | `7473:81633` |
| `6992:59734` | `7473:82054` |
| `5997:10905` | `7473:83273` |
| `5997:11224` | `7473:83523` |
| `6000:11346` | `7473:83773` |
| `6000:11377` | `7473:84080` |

## Part 1: the mobile match row stacks

**15 rows changed**, in three frames. CH-F did not make a row component, so each row frame was rebuilt in place.

| Frame | Rows | Frame height |
|---|---|---|
| `5647:8023` (logged out) | `7451:90266`, `90505`, `90518`, `90531`, `90544` | 1544 to 1803 |
| `5647:8169` (logged in) | `7451:89901`, `90145`, `90163`, `90181`, `90199` | 1558 to 1803 |
| `6992:59734` (alert sheet) | `7466:81330`, `81576`, `81822`, `82068`, `82314` | 694 to 937 |

Before: one line (pill, crest, stacked names, stacked scores, crest, bell). After, as live:

- Status pill on its own line, then a `Home line` and an `Away line` (crest 24, team name filling and wrapping at word boundaries, score right aligned). Padding 16, gaps 8 and 12.
- Row height 121, or 123 with the outlined time pill: the same as the live card.
- Logged in and on the sheet: right padding 66; the bell is 36px at x 274, vertically centred.
- Type: pill Inter Semi Bold 12 (was Bold 11) and hugging its text; names Inter Medium 13 (was Regular 13); scores Inter Bold 16 (was 14).

Node changes:

- New line frames: `7473:84672` to `7473:84701`, two per row, in the row order above.
- Hidden, now empty (not deleted): each row's old `Teams` and `Score` frames. Logged out: `7451:90403`, `90406`, `90510`, `90513`, `90523`, `90526`, `90536`, `90539`, `90549`, `90552`. Logged in: `7451:90038`, `90041`, `90150`, `90153`, `90168`, `90171`, `90186`, `90189`, `90204`, `90207`. Sheet: `7466:81467`, `81470`, `81713`, `81716`, `81959`, `81962`, `82205`, `82208`, `82451`, `82454`.
- Crests moved into the line frames and rescaled 22 to 24. Name and score text nodes moved and renamed `Home team`, `Away team`, `Home score`, `Away score`.
- List bells (`7451:90140`, `90158`, `90176`, `90194`, `90212`): 34 to 36, absolute at x 274.
- Sheet alert instances `6992:59752`, `59773`, `59794`, `59814`, `59838` moved to the new vertical centre; the five preview frames resized to the row height.

**Second sweep:** outside `ARCHIVED` frames, mobile rows named `Match row ·`: 15 stacked, **0 single-line**. The 10 desktop rows (`205:2`, `1009:673`) were not changed.

**How rows were found:** by structure across the page (a status or time text with two team names and a score in a small container), then by layer name.

### Mobile rows left as they are (separate components, not changed by CH-H24)

CH-H24 changed only `.sh-match`, which only `SportsHubPage.tsx` uses.

- Home hero card rows (`Match Row`, 310 x 67): `5543:7407`, `7173:458`, `7173:626`. These are single-line.
- H2H tab rows: `5824:9174` (`mc-h2h-row` in code).
- Match details header alert sheet `6992:61086` and the Match Centre state frames (G-1 to G-12, H-1 to H-15, J-1 to J-4): they draw a match header, not a list row.

These components were not screenshotted in this pass, so nothing is claimed about whether their Figma frames match live.

## Part 2: the article share rows

| Item | Figma before | Shipped | Figma after |
|---|---|---|---|
| Order | Facebook, X, WhatsApp, scattered | Facebook, X, WhatsApp | same as live |
| Facebook icon | bare "f" | rounded square with "f" | shipped path |
| Colour | navy | navy | navy |
| Label | "Share via:" | "Share via:", Montserrat Medium 14, secondary | same |
| Link target | none (icons about 24) | 44 x 44, gap 2, label gap 8 | same |
| Row size | irregular | 212 x 44 | 212 x 44 |
| Desktop top | right of the byline | right end of the byline | x 1011, y 293 |
| Mobile top | beside the byline, overlapping | below the byline, left | x 28, y 268 |
| Bottom | broken apart | after the last paragraph, left | 16 below the body |

| Frame | Hidden (old rows) | New top row | New bottom row |
|---|---|---|---|
| `5997:10905` | `5997:10929`, `10936` | `7475:81521` | `7475:81535` |
| `5997:11224` | `5997:11248`, `11255` | `7475:81598` | `7475:81612` |
| `6000:11346` | `6000:11146`, `11152` | `7475:81675` | `7475:81689` |
| `6000:11377` | `6000:11447`, `11453` | `7475:81752` | `7475:81766` |

The X glyph is a copy of the CH-F2 vector, and WhatsApp a copy of `5997:10935`. No Copy link control was added. Hover, press and focus states are not drawn.

## Part 3: the comment area

| Item | Figma before | Shipped and Figma after |
|---|---|---|
| Container | flat tint rectangle | white card, 1px inactive border, radius 16, padding 28 |
| Social sign-in | "Login via:" and three circles | none |
| Note | none | "Comments aren't available yet. The thread below is a sample." |
| Composer | placeholder text in boxes, active button | "Name" and "Comment" labels, disabled tinted fields, disabled "Comment" button at 50% |
| Comments | six (desktop) or nine (mobile), nested, photos | three, flat, tinted avatar circles: Alexis5, Jadend, Amadi3 |
| Caption | none | "Sample, not real comments" |

New `Join the discussion` cards: `7475:81549` and `81626` (1031 x 664; live 669 at 1040 wide), `7475:81703` and `81780` (335 x 906; live 915 at 326 wide). They use the Figma frames' own content column.

Hidden old layers:

- `5997:10905`: `5997:10996` to `11005`, `11006`, `11022`, `11038`, `11054`, `11070`, `11086`, `11102`.
- `5997:11224`: `5997:11315` to `11324`, `11325`, `11341`, `11357`, `11373`, `11389`, `11405`, `11421`.
- `6000:11346`: `6000:11158` to `11165`, `11168`, `11169`, `11185`, `11201`, `11217`, `11233`, `11249`, `11265`, `11281`, `11297`, `11323`, `11324`.
- `6000:11377`: `6000:11459` to `11466`, `11469`, `11470`, `11486`, `11502`, `11518`, `11534`, `11550`, `11566`, `11582`, `11598`, `11614`, `11615`.

The shorter block left a gap, so everything below it moved up and each frame was shortened with `resizeWithoutConstraints`.

| Frame | Moved up by | Layers (original y) | Height |
|---|---|---|---|
| `5997:10905` | 702 | `5997:10949` (3445); `10950`, `10960`, `10971` (3537); `6158:392` (4188) | 4546 to 3844 |
| `5997:11224` | 702 | `5997:11268` (3445); `11269`, `11279`, `11290` (3537); `6158:527` (4188) | 4546 to 3844 |
| `6000:11346` | 190 | `6000:11090` (5249); `6158:1891` (5659); `6158:1561` (5700) | 6216 to 6026 |
| `6000:11377` | 190 | `6000:11391` (5249); `6158:1958` (5659); `6158:1571` (5700) | 6216 to 6026 |

### Sweep for social sign-in (page `0:1`)

Searched visible text ("Login via", "Sign in with", "Sign up with", "Continue with") and layer names (google, facebook, twitter logo, apple logo), skipping `ARCHIVED` frames and footers.

**Finding for the founder: no other frame draws social sign-in.** Matches that are not social sign-in, left unchanged:

| Frame | Name | What it is |
|---|---|---|
| `2286:1277`, `2286:1315`, `2286:1366` | `Frame 393`, `394`, `397` | `fi:facebook` layer in the social-post graphics' social strip |
| `6896:32445`, `6896:32472` | Admin sign-in | the sentence "Sign in with your staff account." |

The first search pattern also matched ordinary sentences containing "sign in without" in the two-factor frames; these are not findings. A sign-in circle with a generic layer name and no label would not be found by this method. The "dump" page was not searched.

## Page check

- Top level of `0:1`: the 2050 existing ids are unchanged and in order (hash `ace1e04f`). Seven nodes added: the backups.
- Node count under the existing top-level nodes (not descending into instances): 181,276 before, 181,614 after, an increase of 338 from the new line frames, share rows and comment cards. Nothing was deleted.
- The whole-canvas `get_metadata` pull was not used (CLAUDE.md: it cannot return).

## Not matched, and other differences seen

- The article byline still reads "Posted By: Admin, date, time"; live reads "Posted by <author> · date · time". On mobile "Admin" breaks onto two lines. Not in this brief.
- The Figma article frames have no "← Blog" link and keep their own hero carousel, body text and related cards.
- `6000:11346` and `6000:11377`: a second small wordmark (`6158:1561`, `6158:1571`) sits on top of the footer wordmark, and there is empty space under the footer. Both were there before.
- Match row crests are drawn images or letters; the live mock had no logos.
