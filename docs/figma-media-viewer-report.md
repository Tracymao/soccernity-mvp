# Media viewer: Figma design (2027-01-02)

Design only; no application code. Register Section 597, Decision Log #1068. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. **Approved by the founder on 2027-01-02; built on the web the same day (register Section 599).**

Link pattern for a frame id `A:B`: `https://www.figma.com/design/weZWWqggy9j13eX8bhFgs6/?node-id=A-B`

## Where to look

| What | Node |
| --- | --- |
| Viewer frames (light, desktop 1440 and phone 390) and build note | [8798:489387](https://www.figma.com/design/weZWWqggy9j13eX8bhFgs6/?node-id=8798-489387) |
| Build note | [8798:490095](https://www.figma.com/design/weZWWqggy9j13eX8bhFgs6/?node-id=8798-490095) |
| Viewer frames, dark (label in DARK MODE section `8727:430028`) | [8798:489741](https://www.figma.com/design/weZWWqggy9j13eX8bhFgs6/?node-id=8798-489741) |
| Screens with media posts that were not drawn before | [8798:475040](https://www.figma.com/design/weZWWqggy9j13eX8bhFgs6/?node-id=8798-475040) |

## Founder decisions drawn

- Tapping a picture or video opens it on its own, with a Back button that returns to the same place on the page.
- Added later on 2027-01-02: a tap on a video keeps playing and pausing it, as now. This replaces "tap to open" for videos that have a player.
- Added later on 2027-01-02: those videos open the viewer from an "Open video" button beside the mute button.
- The viewer shows the media only: no name, caption, likes or comments. Back, plus Report where that screen already offers Report for that file.
- Swiping stays inside the same post or article.
- It applies to post media everywhere, talent and contest clips, pictures inside a blog article and search videos.
- Profile pictures, cover photos, crests, logos and Sports Hub highlight clips do not open.

## Viewer frames

| State | Desktop light | Desktop dark | Phone light | Phone dark |
| --- | --- | --- | --- | --- |
| One picture | 8798:489388 | 8798:489742 | 8798:489557 | 8798:489911 |
| Several files, first | 8798:489394 | 8798:489748 | 8798:489563 | 8798:489917 |
| Several files, middle ("2 of 4") | 8798:489404 | 8798:489758 | 8798:489571 | 8798:489925 |
| Several files, mid swipe | n/a | n/a | 8798:489579 | 8798:489933 |
| Several files, last | 8798:489416 | 8798:489770 | 8798:489588 | 8798:489942 |
| Video playing | 8798:489426 | 8798:489780 | 8798:489596 | 8798:489950 |
| Video paused | 8798:489438 | 8798:489792 | 8798:489608 | 8798:489962 |
| Sensitive, blurred | 8798:489453 | 8798:489807 | 8798:489623 | 8798:489977 |
| Sensitive, revealed | 8798:489468 | 8798:489822 | 8798:489638 | 8798:489992 |
| Report, reason panel | 8798:489481 | 8798:489835 | 8798:489651 | 8798:490005 |
| Report, reported | 8798:489497 | 8798:489851 | 8798:489668 | 8798:490022 |
| Report, daily limit | 8798:489503 | 8798:489857 | 8798:489674 | 8798:490028 |
| Loading | 8798:489517 | 8798:489871 | 8798:489689 | 8798:490043 |
| Failed to load, "Try again" | 8798:489523 | 8798:489877 | 8798:489695 | 8798:490049 |
| Your own post (no Report) | 8798:489531 | 8798:489885 | 8798:489703 | 8798:490057 |
| Talent or contest clip (no Report, no count) | 8798:489539 | 8798:489893 | 8798:489709 | 8798:490063 |
| Article picture (no Report) | 8798:489549 | 8798:489903 | 8798:489719 | 8798:490073 |
| Back over a light picture | n/a | n/a | 8798:489725 | 8798:490079 |
| Back over a dark picture | n/a | n/a | 8798:489733 | 8798:490087 |
| Video in the feed with the "Open video" button | 8804:477831 | 8804:478032 | 8804:477922 | 8804:478123 |
| Home clip tile with the "Open video" button | n/a | n/a | 8804:478013 | 8804:478214 |

## Step 1: differences between Figma and the code, and what was done

Replaced layers are hidden and renamed `ARCHIVED`; nothing was deleted.

| # | Difference | What was done |
| --- | --- | --- |
| 1 | Video play, mute and progress controls were solid; the code uses navy at 65% and a white track at 35% | Fixed on the video player sheets (`7761:*`, `7799:*`, `7814:169636`), vote tiles (`7560:*`) and report frames `6849:29912`, `6849:30071` (also their play circle to 56px and mute button to 44px) |
| 2 | Homepage talent clips had a white play circle, a sound mark without the cross and a short inset progress line | Fixed in `5210:6804`, `5543:7558`, `7500:101727`, `7500:102039`, dark `8736:1442`, `8736:2049` |
| 3 | Weekly contest voting showed a flat picture or empty box | Video player added in `2094:994`, `5802:8726`, dark `8748:1233`, `8748:1561` |
| 4 | Competition vote "still being checked" showed a grey box; the code shows the owner the player and the note | Player added in `7560:111491`, `7560:111620` |
| 5 | Search video dialog had only a small sound mark | Mute button and progress bar added in `8678:384030`, dark `8750:494837` |
| 6 | Final-entry post page showed a placeholder | Video player and "Report this video" added in `6836:29397`, `6836:29312` |
| 7 | Pinned final entry showed no video (hidden by an earlier pass whose reference shot used a post without media) | Video added in `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056` |
| 8 | Two older desktop feed frames had no Follow or Report, no report link under media and an outline play mark | Brought in line: `2496:4462`, `2565:3951` |
| 9 | Posts not liked showed a filled heart | Outline heart (77 text layers in the screens listed here) |
| 10 | Feed, Bants room, club fan page and Saved had no state with a picture post | 8 light frames added in `8798:475040` |
| 11 | Many of these screens had no dark version | 62 dark copies added in `8727:430028` (pairs are in `docs/figma-dark-ledger.tsv`), including those of the 8 frames above; in them, navy text and icons use theme variables and the dark navbar is used |

## Opened and matching the code (after the fixes above where they apply)

`8649:396918`, `8649:397906` (community feed), `7736:148181` (Bants room, text post), `7002:55068`, `6998:54688` (empty room), `5841:9365`, `5841:9431` (club, empty), `8659:362217`, `8659:362312`, `8664:361293`, `8664:361504` (profile), `7586:118806`, `119001`, `121786`, `121957` (profile Media), `6747:29445`, `5778:8567` (Saved), `2256:11081`, `5651:8253` (single post page, text posts), `5818:9031`, `5956:12797` (older phone feed, text posts), `5997:10905`, `6000:11346`, `8047:247529`, `8047:248032` (article), `8678:383824` (search video tiles), `7560:111089`, `111245`, `111312`, `111446` (vote tiles), `6849:29675`, `29719`, `29769`, `29813` (author post card), `6849:29863`, `29966`, `30010`, `30022`, `30125`, `30169` and `6858:30609`, `30622`, `30635`, `30658`, `30671`, `30685`, `30698`, `30711`, `30734`, `30747` (report on media), `6983:49485`, `49621`, `49759`, `49895`, `50019`, `50150`, `50197`, `50246`, `50293`, `50328` (sensitive media), `7748:148063`, `148129` (failed to load).

## Not compared

- The existing dark copies of text-only screens (competition vote, posts page, Bants room, club page, article and search in the `8736:*` range).
- The parts of the home page outside the talent clips.
- The video player sheets beyond their control colours.
- Profile tab states other than the ones listed above.

## Code observations (nothing changed)

1. The video surface is the play/pause button (`VideoPlayer.tsx`). Decided: a tap keeps doing that, and an "Open video" button (new icon `icon/expand`) opens the viewer. A covered sensitive file and a file still being checked get none. Search video tiles are not players, so a tap on a tile still opens the video.
2. The competition vote page shows the owner their own file while it is still being checked (through a signed link). The viewer rule says a file being checked does not open, so that tile must stay closed.
3. The weekly contest voting page and the competition vote page treat sensitive entries differently.
4. Contest voting, competition vote, home talent clips, articles and search videos offer no report of the file itself, so the viewer offers none there.
5. The search video carousel is desktop only, so there is no phone viewer for search.
6. The existing failed-cover wording is "Tap to try again"; the brief asks for "Try again".

## Choices made while drawing, approved with the design (2027-01-02)

1. The article's top picture is treated as a cover photo, so it does not open.
2. The video keeps the session's sound setting (muted if it came from a muted feed).
3. A sensitive file already revealed in the feed stays revealed; the other files stay blurred.
4. The backdrop is `brand/navy` in both themes, not the see-through scrim.
5. Back is top left, the count top centre, Report bottom centre.
6. At the first and last file the arrow that cannot be used is hidden, not greyed.
7. The failed state uses a "Try again" button.
8. The search dialog's name, view count and caption are not in the viewer; opening a search video should still count the view as it does now.
9. Report panel buttons and the "Hide" chip are 44px high in the viewer; on the existing screens they are smaller.
10. A post with several files stays stacked in the feed; opening one shows the viewer at that file.

## Checks

- Page `0:1` top level: 8,768 nodes before, and the same ids in the same order after (hash 246495372); two sections added (`8798:475040`, `8798:489387`).
- No text under 12px in the viewer frames. Buttons in the viewer are at least 44px.
- No new colour: `brand/navy`, `color/text/on-navy`, `color/overlay/scrim`, `brand/green` and the player's existing translucent navy and white.
- No tests or builds were run (no code changed).
