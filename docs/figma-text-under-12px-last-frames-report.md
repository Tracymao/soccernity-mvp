# A30-A: Figma text under 12px, the last 25 frames, report

**All four groups were reached. 21 of the 25 frames now have 0 visible text under 12px. The other 4 were left untouched on purpose and are listed under "Figma only (open: is this a feature?)": the three Flagged Images frames and the Components sheet.** The whole-page scan also found 137 other visible frames with small text that are not in this prompt's list (most are `NOTE` frames); they are named below and were not touched. This does not match the brief's "only three documentation frames are left", so it needs the founder's eye.

Continues A27-B (`docs/figma-web-sports-hub-premium-cleanup-2-report.md`), same method. No code changed. Decision Log #931, register Section 472. Branch `figma/text-under-12px-last-frames`.

- **Dev numbers seen on `main`** (fetched at the start, and again before writing): `main` was at `36e1d5f` (PR #1309, A29-B merged). The highest Decision Log number was **#930** and the highest register section **471**, so this round takes **#931 / Section 472**. Nothing newer had landed when I finished.
- **Screenshots:** all were on `main` (`docs/screens/web-states-sweep-3/` and `docs/screens/premium-cleanup/`, `docs/screens/web-pages-sweep-account/`). I opened them and compared against the Figma frames.

## Ledger

`frames in scope 25; opened both 17; measured 0; rule only 0; not reached 0; no screenshot 8; frames changed 21; frames left as Figma only 4`

"Changed" is the count of text nodes raised to 12px (it equals the count in the brief for every frame).

| # | Frame | Name | Dev shot (1280 / 390) | How checked | Nodes changed | Result |
|---|---|---|---|---|---|---|
| 1 | `5821:9009` | Video, Mobile | `mc-video-populated` (390) | opened both | 11 | 0 under 12px |
| 2 | `5821:9068` | Standing, Mobile | `mc-standings-zones` (390) | opened both | 200 | 0 under 12px; frame 1478 to 1531 high |
| 3 | `5822:9075` | Match Statistics, Mobile | `mc-stats-populated` (390) | opened both | 206 | 0 under 12px; columns widened (below); frame 2692 to 2704 high |
| 4 | `5824:9174` | H2H, Mobile | `mc-h2h-populated` (390) | opened both | 30 | 0 under 12px |
| 5 | `5825:9207` | Lineups, Mobile | `mc-lineups-populated` (390) | opened both | 44 | 0 under 12px |
| 6 | `6514:21296` | Live Commentary, Mobile | `mc-commentary-populated` (390) | opened both | 1 | 0 under 12px |
| 7 | `640:3737` | Match Statistics | `mc-stats-populated` (1280) | opened both | 76 | 0 under 12px; frame +4 high |
| 8 | `667:1952` | Lineups | `mc-lineups-populated` (1280) | opened both | 44 | 0 under 12px |
| 9 | `756:11` | H2H | `mc-h2h-populated` (1280) | opened both | 30 | 0 under 12px |
| 10 | `756:6433` | Standing | `mc-standings-zones` (1280) | opened both | 20 | 0 under 12px |
| 11 | `760:11533` | Video | `mc-video-populated` (1280) | opened both | 11 | 0 under 12px |
| 12 | `6508:21321` | Live Commentary | `mc-commentary-populated` (1280) | opened both | 1 | 0 under 12px |
| 13 | `205:2` | Sports Page, logged out | `sports-hub-list-after-1280` | opened both | 10 | 0 under 12px; +3 high |
| 14 | `1009:673` | Sports Page, logged in | same | opened both | 10 | 0 under 12px; +3 high |
| 15 | `5647:8023` | Livescores, logged out, mobile | `sports-hub-list-after-390` | opened both | 5 | 0 under 12px; +3 high |
| 16 | `5647:8169` | Livescores, logged in, mobile | same | opened both | 5 | 0 under 12px; +3 high |
| 17 | `7490:104835` | Sports Hub, List, Empty, Desktop | none | no screenshot (code read: shared footer) | 5 | 0 under 12px; +3 high |
| 18 | `7490:105347` | Sports Hub, List, Loading, Mobile | none | no screenshot (code read) | 5 | 0 under 12px; +3 high |
| 19 | `7490:105790` | Sports Hub, List, Error, Mobile | none | no screenshot (code read) | 5 | 0 under 12px; +3 high |
| 20 | `7490:106210` | Sports Hub, List, Empty, Mobile | none | no screenshot (code read) | 5 | 0 under 12px; +3 high |
| 21 | `5702:8317` | Community, Edit Profile, Mobile | `web-pages-sweep-account/profile-edit-after-390` | opened both | 2 | 0 under 12px; frame 855 to 882 high |
| 22 | `6647:24318` | Admin, Flagged Images | none (no such screen) | no screenshot (not built as drawn) | 0 | left, still 3 under 12px |
| 23 | `6647:24566` | Flagged Images, Reject Dialog | none | no screenshot (not built as drawn) | 0 | left, still 3 |
| 24 | `6647:24833` | Flagged Images, Reject Dialog, Validation | none | no screenshot (not built as drawn) | 0 | left, still 3 |
| 25 | `6671:27364` | Components, Admin and Shared (Pass F2) | none (component sheet) | no screenshot (checked by hand) | 0 | left, still 2 |

How I opened the pairs: the Dev PNG cropped with PIL to the panel (390 wide, or the 900-wide content column at 1280), and the Figma card or content block at `maxDimension` 900 to 1500 (never the whole 1440 x 2500 page). For the Sports Hub list, the Dev shot is one state (logged out, 4 matches); the Figma frames show 5 matches, so I compared the parts that both show.

Rows 17 to 20 have no Dev screenshot of their own state. Their only small text is the footer, which is the same footer the Sports Hub list shot shows, so I read the code instead: `apps/web/src/layout/Footer.css` sets the social labels to `600 12px` and the copyright line to `400 12px/1.6` in the display font. That agrees with what I set.

## What was changed

One size-only pass per frame (no colour, fill, font family, case or letter-spacing change). Every visible text node under 12px was set to 12px. The line height was set to 16 only where it was a pixel value under 16: **0 nodes needed it** (the Match Centre text had automatic line height, the footer copyright line is 18 px and stays 18, the Edit Profile hints are 140%).

**Uppercase labels.** The prompt says "leave every uppercase label alone" and also asks for 0 under 12px. A27-B reached 0 including uppercase labels, so I read it as: raise the size, leave the text case, letter-spacing and copy as they are. This touched 44 uppercase nodes, all counted inside the totals above: the Video "Highlights"/"Verified" chips (11 in each of the two Video frames) and the Match Statistics table headers and "Substitutes" (11 in each of the two Match Statistics frames). If you meant "do not touch them at all", they are the only thing to undo.

**The big tables** (one pass per table: header, row, cell and badge text together):

- **Standing, Mobile `5821:9068`** (200 nodes: 8 at 10px, 192 at 11px: team, number, points and zone-letter crest text). Rows grow with auto layout. **Six team names now wrap to two lines** in the 78px team cell: Manchester City, Newcastle United, Tottenham Hotspur, Manchester United, Crystal Palace, Nottingham Forest. The Dev shot only has short names (Man City, Spurs), so the wrap is not confirmed by a shot.
- **Match Statistics, Mobile `5822:9075`** (206 nodes: 13 at 8px position badges, 193 at 10px, the rest "Substitutes"). The larger text touched its neighbour ("Konate90", "SHOTSON TARG"), so I widened columns, as A27 did: **Player cell 96 to 128** (the name box 76 to 98, so there is always a 10px gap before Min) in the header and 13 rows (14 cells), and **Shots 42 to 52** in the header and 13 rows (14 cells). Long player names wrap: "Trent Alexander-Arnold" takes three lines, and "Ryan Gravenberch", "Alexis Mac Allister", "Dominik Szoboszlai" two. The table is a clipped scroll strip, like the shot (its right side, from "On target", is cut off in both).
- **Match Statistics `640:3737`** (76 nodes), **Lineups** `667:1952` and `5825:9207` (44 each), **H2H** `756:11` and `5824:9174` (30 each), **Standing** `756:6433` (20): no column needed widening; the larger text fits. Lineups mobile names that are already shortened with an ellipsis in the design ("Alexande…") stay as drawn.

## Final checks

- **Visible-text scan over the 25 frames** (every ancestor visible, `ARCHIVED` ignored, the scan sets the page first so instance text is included): **0 under 12px in all 21 frames I changed.** 0 text outside its frame, apart from texts inside clipped scroll strips, named as A27 did: the sub-tab pill row (Sub tabs) in `5822:9075`, `5825:9207`, `6514:21296`, the filter chip row in `6514:21296`, and the Player statistics table in `5822:9075` (72 + 2 + 5 nodes), all inside a container with `clipsContent` that ends inside the frame, as the code does. **0 overlaps**, with one exception that was already there before and is unchanged: in the 8 Sports Hub frames the icon glyph "f" overlaps its "facebook" label (the Facebook icon box, same before and after). **0 touching** (a gap under 3px between two texts on the same line); the Match Statistics mobile table was re-checked with a 6px threshold.
- **Frames that grew** (frame height hugs its content): checked each against every other top-level node on the canvas: **no collision**.
- **Whole-page scan in chunks of 400 top-level frames** (4516 nodes, 11 chunks; hidden frames and `ARCHIVED` frames skipped): see the next section. A page-wide `findAll` was not used.
- **Standing check** (all three readings, before the first change and after the last): **count 4516, hash 3527024778, queue content `5794:8710` 1100 x 620.** Unchanged; nothing was drawn, so the count did not move, and no other session had moved frames.
- **String check** (visible strings of 12 or more characters in the 21 frames I changed, 123 unique, against `apps/web/src`, ’ and ' normalised, case ignored): **32 match the code verbatim; 91 do not.** Reason for the 91: **21 are built from a template** in the code (`Last matches: {team}`, `{team} wins`, `Full time{scoreline}`, `{player} scores{score}`, `{player} booked`, `sent off`, `assist: {name}`, `({player})`, `No live matches{inLeague} right now.`, kickoff date and round line); **1 is a literal that differs only by an HTML entity** (the footer copyright line, `&copy;` in the code); **67 are API or sample data** (team, player, league and country names, dates, video and article titles, the provider's stat labels such as "Shots off Goal", the zone legend "UEFA Champions League", the username and bio); **2 are real differences**, listed below, **not fixed** because this round changes size only. Counts add up: 32 + 21 + 1 + 67 + 2 + 0 = 123.

## Whole-page scan: other frames with text under 12px (not in this prompt's list, not touched)

The prompt expects that only the three documentation frames and my Figma-only frames remain. The scan finds more. In total, **141 visible top-level frames still have text under 12px**: 4 mine (below), 3 documentation frames named in the brief (`6278:16383`, `6459:18580`, `6962:45997`), and **134 others**:

- **93 `NOTE — …` frames** (W0 pass A/B/F1, Pass H, J, N and similar; one 11px label each, Inter or Montserrat 600). These are documentation notes, the same kind of frame as the three named in the brief, so I read them as "leave alone".
- **5 `Create Post overlay context (sprint-2/blog-s…)` frames** `5933:10771`, `5933:10772`, `5933:10773`, `5982:10959`, `5982:10960` (the 11px text is the NOTE label inside).
- **22 `Contact Us` frames** (desktop and mobile; 1 node each, a mixed-size run in the footer tagline "Feel The Passion, Enjoy the Game."): first six `6113:14053`, `6113:14199`, `6115:14611`, `6115:14684`, `6884:31883`, `6885:31869`; and 16 more (including `7050:63460` to `7050:64123`).
- **10 `Which Club Do I Represent — Selector` frames** (1 node each, a mixed-size run in "Northgate Rovers · Represented"): `5570:7813`, `5570:7887`, `7763:155621`, `7763:156039`, `7763:156458`, `7763:157697`, `7763:157844`, `7763:157992`, `7769:158003`, `7769:158202`.
- **4 single frames:** `2074:5914` Video Thumbnail Hover State (2 mixed-size nodes), `2365:2033` Calendar for scheduled task (28 nodes, for example the Sun to Sat week labels at 10px), `6563:23341` Group 403, Room Row (10 nodes, 10px dates, replies and views), `6647:24060` Admin, Held Investigations, Load Error (1 mixed-size node).

Most of the "mixed" ones are text runs where only part of the string is under 12px, so they are easy to miss. None is in the A30 list, so under "If another prompt lists a frame, that prompt owns it" I left them. **The brief's premise (25 frames + 3 doc frames) is incomplete;** if you want these done, it needs another round (the `Contact Us`, `Which Club` and `Room Row` groups are UI screens).

## Figma only (open: is this a feature?)

Left untouched, small-text count unchanged:

1. **`6647:24318` Admin, Flagged Images (3 under 12px: the "Preview" labels, 11px).** The code has no such screen. The shipped admin screen for the same job is **"Media review"** (`apps/admin/src/pages/media-review/MediaReviewQueuePage.tsx`, route `/moderation/media`, plus `MediaReviewItemPage.tsx`): different title ("Media review"), different columns (Source, Uploader, Type, Age, Review), filters "Show"/"Source", a stats card, and a "Reject this {noun}?" dialog with "Reason (required)". The frame draws a table "Flagged images" with columns IMAGE, KIND, UPLOADED BY, FLAGGED AT, STATUS, REVIEW, "Preview" thumbnails, and a "Reject image" dialog with "Rejection reason (required)". Open: redraw these three frames to the shipped Media review screens (a separate round, with Dev shots), or archive them? I did not guess.
2. **`6647:24566`, `6647:24833`** Flagged Images with the "Reject image" dialog and its validation state: same as above.
3. **`6671:27364` Components, Admin and Shared (Pass F2) (2 under 12px).** Both are specimens of text styles, not UI text: `6671:27623` "Community/Caption — The quick brown fox…" shows the text style `Community/Caption` (Montserrat Regular **8**, line height 10) and `6671:27625` "Community/Meta — …" shows `Community/Meta` (Montserrat SemiBold **10**, line height 12). Raising the specimen would make it stop matching its style; raising the styles changes every frame that uses them: `Community/Meta` is used in about 55 frames and `Community/Caption` in at least 10 other frames (the Caption count covers only part of the page; many are Grassroots and Tournament frames this round may not touch). This is a type-scale decision: raise both styles to 12 (and re-check those frames) in a separate round, or leave.

Frames that show things the screenshot does not (not changed, listed for the founder):

- **Sports Hub list `205:2`, `1009:673`, `5647:8023`, `5647:8169`:** a "Most recent stories" card, a longer league rail (Top competitions, England, Ghana, Nigeria), a "Load more" button, five matches (the shot has four), and a "Half time" pill and "67'" row; the shot shows "Second half" and a green pill. In the logged-out frames, a "Login" button.
- **Video** (`760:11533`, `5821:9009`): the Figma chips are "All, Highlights, Goals, Post-match" and the clip titles differ; the shot has "All, Goal, Card, Other". The shot's highlight card has "GOAL"; Figma "HIGHLIGHTS". (Sample data and chip labels.)
- **Standing** (`756:6433`, `5821:9068`): 20 teams and the legend "UEFA Champions League, UEFA Europa League, Relegation"; the shot has 12 teams and "Champions League, Europa League, Relegation". The shot's "Top scorers" card exists in Figma as well.
- **Match Statistics:** the team stat rows in Figma (Ball Possession, Shots on Target, Shots off Goal, Blocked Shots, Corner Kicks, Goalkeeper Saves, Yellow Cards, Total Passes, Successful Passes) differ from the shot's (Ball possession, Total shots, Shots on target, Corner kicks, Offsides, Fouls, Yellow cards, Total passes); the shot's position badges read "FW/MF", Figma "G/D/M/F".
- **H2H:** five matches per list in Figma, three in the shot. The Figma card titled "Previous meetings" is "Head to head" in the shot and code.
- **Live Commentary:** the Figma filter chips include "VAR" and "Penalties"; the shot shows four. The code has both (`commentary.ts`) and shows them when the match data has such events, so this is not Figma only.
- **Edit Profile `5702:8317`:** the shot is the code's modal (cover photo, picture, Full Name, Username…), the frame is a full-screen page with a header "Edit Profile / SAVE". Fields match the code (First and last name, Username, Bio, Country, Preferred Club, Date of Birth); I compared the fields, not the layout.

## Code only (not drawn)

Not drawn in this round: every interaction shot (`focus-`, `hover-`, `forced-`, `progress-`). I did not look for code states without a frame; this round only raises text size.

## Copy differences (listed, not fixed)

This round changes size only, and these frames were not redrawn.

| Frame | Figma | Code or shot |
|---|---|---|
| `5702:8317` username hint | "…3–30 letters, numbers or underscores…" | "…3 to 30 letters, numbers or underscores…" (`EditProfileModal.tsx` line 375) |
| `5702:8317` country hint | ends with "[COPY PENDING LEGAL REVIEW]" | the code string has no tag in the component (the tag is the design's marker); left as drawn, no tag added |

## Archived layers, new frames, older-name pairs

None. No layer or frame was archived, none was drawn, no older-name pair was resolved. No new colour, hue or hex; no `[COPY PENDING LEGAL REVIEW]` tag added or changed. Premium rail check: not applicable (no selected rail row in these frames; Sports Hub's selected league row is a green tint, not navy).

## Figma versions saved

After each group: "A30 group 1" (Match Centre mobile), "A30 group 2" (Match Centre desktop), "A30 group 3" (Sports Hub), "A30 group 4" (Edit Profile, Figma only list), and "A30 final" (Match Statistics mobile column widths settled).

## Not matched or not checked

1. The Standing mobile name wrap is not confirmed by a shot (the shot has short names).
2. The Match Statistics mobile frame's second table (Player ratings) was not widened: the touch scan found no tight gap in it; I did not compare it with a shot (the shot crop I opened ends at the first rows of the player table).
3. The 4 Sports Hub list states (Empty, Loading, Error on mobile and desktop) have no Dev screenshot; checked by reading the footer code only.
4. The standing rule "do not touch the page footers" conflicts with this prompt's counts (the footer is all of the small text in 6 of the Sports Hub frames and half of it in the other 2). I followed the prompt's list and raised the footer inside these 8 frames only (plain frames in each, not instances); I did not change any other footer. Footers in the Contact Us and other frames are out of scope.
5. Sample content and labels in the Figma frames differ from the shots in many places (list above); none was changed.
6. Not checked: whether the frames above would look right at tablet width (none of the 25 is a tablet frame).
