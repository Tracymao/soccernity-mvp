# Figma: Search, Notification Centre, Clubs and fan club page compared with the Dev shots (A16-E)

Branch `figma/web-search-notifications-clubs`. Decision Log #885, register Section 425 (the brief said #875 / 416; renumbered after A16-D merged as #881 / 421 and main reached #884 / 424). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10.

**Not reached (first paragraph, as asked):** two states. **Which Club Do I Represent** and **Club Picker** were not opened or restyled (they have no Dev shot and I ran out of budget after the three page families that do). The brief also says the Notification Centre has 12 frames and names ten ids plus "two the A13-C table counts"; I found and changed the ten named ones and could not locate the other two from the ledger, so they are not covered. Everything else in the list was reached.

Counts line: `states in scope 32; opened both 12; measured 4; rule only 0; not reached 2; no screenshot 14; frames changed 28; frames drawn 0; layers archived 170 (in 26 hidden ARCHIVED A16-E frames)`

## 1. Standing check

| | before | after |
|---|---|---|
| hash (first 2027 ids after `7230:71662`) | 3527024778 | 3527024778 |
| queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 4388 | 4388 (nothing drawn at top level) |

Text check over all 28 touched frames (hidden layers and `ARCHIVED` layers ignored): nothing under 12px, nothing outside its frame, no overlapping text. Premium rail check: none of these frames has a rail (zero found, zero fixed).

## 2. Ledger

Dev shots are `docs/screens/web-pages-sweep-public/<state>-after-1280.png` and `-390.png` (the notification shots are in that folder too, not in the account folder).

| State | Dev shots | Figma frame (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Search, trending | `search-trending` | `2876:4628` / `5780:8581` | opened both | desktop rebuilt (three columns, four panels); mobile restyled |
| Search, people | `search-people` | same two frames | opened both | the Dev shot is identical to `search-trending` (empty query: "Search for players, clubs, or posts above."), so there is no people-results layout to draw; see section 6 |
| Notifications, feed | `notifications` | `5640:7815` / `5643:8003` | opened both | rebuilt to the Dev rows |
| Notifications, empty | `notifications-empty` | `5642:7898` / `5642:7997` | desktop opened both; mobile measured (Dev 390 shot not opened) | header and tabs added above the card |
| Notifications, error | `notifications-error` | `7966:202584` / `7966:202964` | measured (Dev opened, Figma not screenshotted) | page and button restyled |
| Notifications, loading | none | `7966:203256` / `7966:203638` | no screenshot | same page restyle |
| Notifications, no unread | none | `7966:203932` / `7966:204313` | no screenshot | same page restyle |
| Clubs, browse | `clubs-list` | `5841:9240` / `5841:9306` | opened both | rebuilt to the Dev rows |
| Clubs, empty | `clubs-empty` | `7966:213670` / `7966:214973` | desktop opened both; mobile measured | restyled |
| Clubs, loading, error, filter empty | none | `7966:213413`, `7966:213541`, `7966:213796` / `7966:214846`, `7966:214909`, `7966:215034` | no screenshot | same layout as the opened siblings |
| Club fan page | `clubs-fan` | `5841:9365` / `5841:9431` | opened both | rebuilt (empty feed, two members) |
| Fan page, not found, error | none | `7966:213922`, `7966:214184` / `7966:215095`, `7966:215225` | no screenshot | navbar and offsets only |
| Which Club Do I Represent | none | not touched | not reached | |
| Club Picker | none | not touched | not reached | |

"no screenshot" rows were restyled with the same values as the opened sibling of the same page (navbar, column offset, search field); I did not read the shipped CSS and TSX for each one separately.

## 3. What changed

**Navbar (Clubs, fan page).** The browse and fan frames carried a bare "Top Bar — Soccernity" logo bar. The Dev shots show the full logged-in navbar, so each frame now has an instance of the existing logged-in navbar component (desktop `2838:3502`, mobile `5386:6576`) and the old bar is archived. The Dev shot highlights the Clubs icon on these pages; the instance shows its default (no highlight), which I did not change.

**Clubs browse.** Content column moved up to 122px below the navbar (title at 32px below it), search field 52 tall with the card-border colour, rows 105 tall with 12px gaps, avatar 48, name Inter 600 16, meta Inter 14, members Inter 13, Join button 112 x 44 green fill with navy 600 text, Leave button white with the card border and no check mark. Mobile: side padding 32, title 32, lead 16/26, cards 326 wide with a full-width 44 button under the info row. The five Dev clubs replace the sample four (see copy fixes). Empty, loading, error and filter-empty frames share the same header, search field and offsets.

**Fan page.** Avatar 88, title Montserrat 32 (26 on mobile), Join 200 x 48 green with navy text (full width on mobile), Club feed shows "No posts in this club’s feed yet.", Members shows "120 members" and two rows (initials circle, name, Follow 75 x 36 with the card border). Section titles are Montserrat 20.

**Notification Centre.** Page white (it was grey), content 32px below the navbar, Mark all as read 150 x 46 (white with border; the disabled grey variant on the empty, error, loading and no-unread frames), Unread badge "2", sections NEW and EARLIER, two unread rows (green tint, white avatar, green dot) and one read row (white, border, tint avatar), all reading "You have a new notification" with the Dev times. The empty frames gained the title, lead, button and tabs that the Dev shot shows above the card.

**Search.** The old desktop frame was a pasted copy of the home page (profile card, feed, news with photos). It is rebuilt as the Dev page: Trending News panel with three items, Suggested, search field, tabs (For you, Trending, News, Sport), "Videos from Leaderboard", the prompt line, Trends for you (three rows) and Fixtures, in a 1180px shell centred at x 130 (the Dev shot is 1280 wide with 50px margins; I assumed the shell stays centred at 1440). Mobile: search field 326 x 44, three chips (For you, Trending, News), the prompt line; the Sport chip and the two posts are archived.

## 4. Copy fixes (code wins, Dev fixture text)

| frame | old | new |
|---|---|---|
| Clubs browse (2), fan (2) | Ijebu Ode Rovers FC, Old Trafford Sunday League, Peckham Town Youth, Surulere United | Riverside FC, Northgate Rovers, Harbour Town, Eastfield United, St Mary's Athletic (Sunday League Division 1 to 5 • England; 120, 157, 194, 231, 268 members) |
| Fan page (2) | Surulere United, Lagos Island Amateur • Nigeria, 2,106 members, Marcus Obi etc. | Riverside FC, Sunday League Division 1 • England, 120 members, Alex Kim, Jo Marsh |
| Notifications feed (2) | 29 sample sentences ("Emeka John started following you" and others) | "You have a new notification" with 8 Dec 17:29, 8 Dec 16:44, 7 Dec 11:34 |
| Search desktop | profile card, Kane / Ronaldo samples | Dev fixture: three Trending News items, "128 / 94 / 61 Posts", "No fixtures today." |

## 5. Archived (hidden `ARCHIVED A16-E …` frames at y + height + 400)

26 holders, 170 layers: old top bars on the 16 Clubs frames and the two fan mobile frames; superseded club cards (`5841:9240`, `5841:9306`); the sample feed posts and member rows on the two fan pages; all sample notification rows and the Load more buttons on `5640:7815` and `5643:8003`; the whole old Search desktop content (79 top-level layers, one holder); the Sport chip and sample posts on `5780:8581`; the handle line on member rows, the check icon on Leave, and the mobile "Load more members" button (renamed and hidden in place).

## 6. Figma only, code only

- **Figma only:** the sample feed posts on the fan pages, the "@handle" lines on member rows, the 29 sample notifications and the Load more button on the notification feed, the Search page's profile card and feed (a pasted home page), the Sport chip on Search mobile, the "Load more members" button on the fan page (mobile). All archived.
- **Code only:** the Search people-results layout (the Dev shots show only the empty-query prompt), Clubs below the first five rows, the club list Load more state, all `focus-` and `hover-` shots, the 820 (tablet) shots (no tablet frames exist for these pages).

## 7. Not matched or not checked

1. Two states not reached (Which Club Do I Represent, Club Picker) and two Notification Centre frames not found.
2. The Dev notification shots were opened at 1280 for feed, empty and error and at 390 for the feed only; the 390 shots of empty and error, and the Clubs and fan 390 error and empty shots, were not opened.
3. Search desktop: the shell offset (x 130) is assumed from the 1280 shot. The Trends refresh icons and "..." buttons are plain rings and discs, not the shipped icons; the date clock is a ring. The excerpt text wraps to four lines where the Dev shot shows five.
4. The navbar component does not highlight the Clubs or Notifications icon the way the Dev shot does.
5. Mark all as read is drawn disabled on the loading and no-unread frames from the empty and error shots; no Dev shot confirms it.
6. The Clubs Load more button below the five rows, and the rows past the fifth, are unchanged from the old frames; the Dev shots stop at 900px.
7. The brief's "Try again" on load errors: the Dev error shot (notifications) shows only the sentence, so none was added.
