# Figma: Blog article frames, H2H, Match Centre states and hero rows follow the shipped pages (CH-F4)

Date: 2026-11-29. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `figma-article-and-rows`. Figma and docs only: no application code changed, no tests run. Light mode only; tablet and dark frames untouched.

## Reference

The web app was built from `origin/main` (`70ba6db`), served with `vite preview`, API mocked by Playwright request routing, captured with installed Chrome (Windows) at 1440px and 390px: the article page with and without a cover (long title and author name), the logged-out hero card with and without a live match, the H2H tab, the match header loading, error, not-found and loaded states, every tab's loading, error and empty state, and the signed-in kickoff alert off, on and error. The first capture run hit another session's preview server on port 4173; those images were discarded and everything was recaptured from this branch's own build on port 4391.

## Backups

Named `ARCHIVED — <name> (before CH-F4)`. To revert a frame, use its backup.

| Group | Frame → backup |
|---|---|
| Article (y 395000) | `5997:10905` → `7478:81521`; `5997:11224` → `7478:81848`; `6000:11346` → `7478:82175`; `6000:11377` → `7478:82559` |
| Header component (y 402000) | `5819:8976` → `7481:81855` |
| G-1 to G-12 | `7481:82097`, `82124`, `82150`, `82176`, `82484`, `82789`, `83094`, `83389`, `83684`, `83977`, `84272`, `84567` (in G order) |
| H-1 to H-15 | `7481:84860`, `85155`, `85450`, `85743`, `86038`, `86333`, `86631`, `86914`, `87197`, `87478`, `87765`, `88052`, `88336`, `88619`, `88902` (in H order) |
| J-1 to J-4 | `7481:89183`, `89647`, `90111`, `90577` |
| H2H and alert sheet | `5824:9174` → `7481:91389`; `6992:61086` → `7481:91920` |
| Frames that use the header component | `5821:9009` → `7481:93170`; `5822:9075` → `7481:93547`; `5821:9068` → `7481:94359`; `6514:21296` → `7481:94945`; `5820:8976` → `7481:95364`; `5825:9207` → `7481:95725`; `6514:21081` → `7481:96312` |
| Home (y 420000) | `5543:7407` → `7481:105459`; `7173:458` → `7481:105791`; `7173:626` → `7481:105860` |

The CH-F4 backups' header instances were swapped to the archived component `7481:81855`, so they keep the old header. **Older `ARCHIVED … (before CH-F)` frames still use `5819:8976` and now show the new header.**

## Part 1: Blog article frames

| Item | Figma before | Shipped and Figma after |
|---|---|---|
| Back link | none | "← Blog", Inter Semi Bold 14, secondary |
| Title | 40 / 24, own position | Montserrat ExtraBold 44 (mobile 26), line height 120% |
| Byline | "Posted By:", "Admin", date, "09:28 am" in separate layers; "Admin" wrapped on mobile | one line, "Posted by Admin · 08/08/2022 · 09:28", Inter Medium 14; wraps naturally |
| Hero | carousel with arrows and dots (desktop), sideways strip (mobile) | one slot, 1040 x 526 / 326 x 165, radius 25. Logged-in frames show the cover, logged-out frames the placeholder |
| Body | Montserrat 18, primary colour | Inter 16, line height 170%, 18 between paragraphs, secondary |
| Column | 192 / 1031 wide, mobile 28 / 335 | 200 / 1040, mobile 32 / 326, gaps as the CSS |
| Related cards | text overlapping, Montserrat 24; mobile small side-by-side rows | cover 207 high radius 20, title 19, excerpt, date; three across on desktop, stacked on mobile; card height 374 as live |
| Related heading | 36 / 18 | Montserrat ExtraBold 32 / 22 |
| Mobile footer | second small wordmark, empty space below | `6158:1561`, `6158:1571` hidden; each frame ends at its footer |
| Join the discussion, share rows | done in CH-F3 | re-checked, unchanged in content; now 1040 / 326 wide |

**New components** (placed at about x -37407, y -22800):

- `Blog / Article hero` `7478:83183`: `Cover=With image` `7478:83181`, `Cover=Placeholder` `7478:83182`. The image is the one the old carousel used.
- `Blog / Related card` `7478:83202`: `Cover=With image` `7478:83184`, `Cover=Placeholder` `7478:83193`.

| Frame | New column | Hidden | Height |
|---|---|---|---|
| `5997:10905` | `7478:83203` | `5997:10915`, `10921`, `10944`, `10950`, `10960`, `10971` | 3844 → 3484 |
| `5997:11224` | `7478:83239` | `5997:11234`, `11240`, `11263`, `11269`, `11279`, `11290` | 3844 → 3484 |
| `6000:11346` | `7478:83275` | `6000:11078`, `11083`, `11090`, `6158:1561` | 6026 → 6121 |
| `6000:11377` | `7478:83311` | `6000:11379`, `11384`, `11391`, `6158:1571` | 6026 → 6121 |

Moved into each new column (same node ids): title, body, "More Trending News" heading, both share rows, the Join card. The body text lost its blank lines (paragraph spacing replaces them). Footers moved to 24 below the column (an approximate match of the live gap).

**Left as they are:** the body is the frames' own sample text, longer than the captured article. The frames keep their logged-in or logged-out navbar. The date icon is the existing vector; live uses an emoji clock. The title and author in the frames are shorter than the long ones captured.

## Part 2: H2H, match header and states

**Header component `5819:8976`** (220 live): 205 → 219. Gap 12, 12 above and below the status pill (spacer `7481:105379` plus bottom padding), teams row without its 8px padding, competition line Semi Bold. The seven canonical mobile frames that use it grew by 14.

**State frames (G, H, J) and H2H:** "← Sports Hub" is 44 high; level-1 tabs 44 (row 45); sub tabs 44.

| Frame | Difference | Fix |
|---|---|---|
| G-1 `7144:70445` | loading area 96 high | 422, spinner centred |
| G-2 `7144:70553` | message in a card | plain left-aligned text |
| G-3 `7144:70661` | card, "Couldn't load this match." | plain text, "Couldn't load that (500)." |
| G-5 `7144:70877`, G-6 `7144:70985` | status line centred or tight | left aligned, 41 high |
| G-9 `7144:71314` | statistics message only | the two "No data for this match yet" cards below it (`7481:105409`, `105412`), which the code still renders |
| H-9 `7149:71388` | message in a card | plain left-aligned text |
| H-11 `7149:71534` | "Couldn't load standings.", "Couldn't load top scorers." | "Couldn't load that (500)." twice |
| H-12 `7149:71612` | top scorers line centred | left aligned |

The other states' copy matched. No state frame draws a state the code does not have. G-3 shows the code's usual HTTP-error text; "Couldn't load this match." exists only as a fallback the API client does not normally reach, and a network failure reads "Couldn't reach the Soccernity server." (not drawn).

**For the founder:** on a failed match load or standings load the shipped page shows a status code to the visitor ("Couldn't load that (500)."). Figma now records it. Whether to change the copy is a code decision, not made here.

**H2H `5824:9174`** (frame 2508 → 2864)

| Item | Before | After |
|---|---|---|
| Row | 87 high, padding 10/12 | 105, padding 12, as live |
| Date and competition | 11 | 12 |
| Team names, crest | Regular 12, 20 | Medium 13, 24 |
| Score | 12, off the team lines | 13, centred on the two team lines |
| Result pill | 20, 11 | 24, 12, in a slot (`7481:105432` to `105446`) that also keeps scores aligned in rows without a pill |
| Tally and figures | Inter Bold 24 / 15 | Montserrat SemiBold 32 / 18 |
| See more | 36 high | 44 |
| Gap between the four cards | 20 | 24 (new wrapper `7481:105447`) |

Labels, form pill letters and record labels already matched.

**Alert sheet `6992:61086`:** the bell button, its labels and colours match the shipped header bell. The five header cards had the old spacing (252 high; live 274): now 272, error state 294 (live 295). The error line moved inside the card under the button (`7481:105458`) and is Montserrat SemiBold 12. Spacers `7481:105448` to `105457`.

**Not matched or not changed:**

- The seven canonical mobile frames (Match Details, Statistics, Lineups, Momentum, Commentary, Standing, Video) were not in the brief: only the header component changed in them; their back link and tab heights are as before.
- Match frames draw club crest art; the mock had no logos, so live showed initials.
- J-4: the "Expected goals (xG)" label wraps to two lines in Figma and three live.
- Desktop Match Centre frames were not compared.

## Part 3: home hero card rows

**Not design ahead of the code.** Decision Log #556 and #570 and the status log show the card was redrawn in Figma on 2026-11-25 (`docs/figma-home-hero-card-report.md`) and built from it the same day (#570). No later row says the card was redesigned in Figma with code to follow. The code is the newer of the two, so the frames follow it. **Design ahead of code list: empty.**

The row layout (name, crest, score and pill, crest, name on one line) already matched. Changed in `5543:7427` (in `5543:7407`) and `7173:403` (in `7173:458`):

| Item | Before | After |
|---|---|---|
| Card padding | 18 / 20 / 14 | 20 / 22 / 20 |
| Title | Inter Medium 15 | Montserrat Bold 18 |
| Live pill | Medium 12 | Semi Bold 12, dot 8 |
| Tabs | Medium 13, grey fill | Semi Bold 12, 30 high; inactive white with a border |
| Team names | Medium 14 | Semi Bold 13, one line with ellipsis |
| Crest monogram | three letters, Inter 11 | one letter, Montserrat Bold 12 |
| Score, status pill | Inter 17, Medium 11 | Montserrat Medium 17, Semi Bold 12 |
| Row lines | above every row | between rows, none after the last |
| Footer | 13 and 14 | caption 12, link Semi Bold 13 underlined |

**HC-8 `7173:626`** is named "no card" but drew one. Live hides the card when nothing is live or finished, so its card cluster `7173:570` is now hidden (frame 902 → 496).

**Left:** the card is 350 wide in Figma and 335 live. The desktop card `5206:6805` and the other desktop hero frames have the same type differences and were not named in the brief. The mobile Home frame `5543:7407` still draws content removed from the live page (invented fixtures, talent clips, top stories; Decision Log #556).

## Page check

- The 2,057 original top-level ids of `0:1` are unchanged and in order (FNV-1a hash `a33a8789` before and after). 50 nodes added: 48 backups and 2 component sets.
- Nodes per edited frame, against its backup (not descending into instances): none lost nodes. Article frames +12 each, H2H +16, alert sheet +11, G-9 +6, header component +1, the rest unchanged.
- A whole-page node count was attempted before editing and failed in the plugin; the per-frame comparison replaces it.
- No visible text under 11px in the new article columns, the edited hero cards or H2H.
- Nothing was deleted.
