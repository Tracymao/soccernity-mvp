# Figma: Contest, Competition and Final Week frames (A12-D5)

Branch `figma/web-contest-competition`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only; no application code. Decision Log #841, register Section 379 (the brief pre-assigned #832 and Section 369; `main` had already used both, and #834 and 371 were taken while this was open, see Numbering).

**Which source I worked from.** The Dev half (A12-C2) had not landed on `main` when I started or when I finished (`git ls-tree origin/main` found nothing under `docs/screens/web-pages-sweep-account/` while I worked; the folder appeared on `main` after the PR was opened and I have NOT compared against it). I worked from the shipped code (`ContestPage.tsx`, `ContestVotingPage.tsx`, `contest/*.css`, `ForfeitPopups.tsx`, `VoteToggle.tsx`, `ContestRulesModal.tsx`, `community/FinalWeekCarousel.tsx` and `.css`, `competitions/*`) and the values in the brief. The shipped contest CSS still has the pre-Dev look (Inter titles, a 34px hero title, green footnote links, a button-style vote toggle, 12px forfeit dialog). Where the brief and the code at `main` differ I followed the brief (it describes what the Dev half ships) and list each case under "Not matched or not checked". **No Dev PNG was opened, so no row below is `opened both`.**

**Counts (first paragraph, as asked):** `states in scope 45; opened both 0; measured 1; rule only 41; not reached 0; frames changed 41; frames drawn 0; layers archived 76`. Of the 45, 2 are archived whole as Figma-only (the Contest-page Final week modules), 1 is a label left unchanged, 1 is the `Competition (web)` section (checked by script, 22 nodes fixed). "rule only" here means: restyled or rebuilt from the code and the brief, and the Figma result looked at afterwards (for 12 of the 41; the other 29 were checked by script only), with no Dev PNG to compare. Not a pass on the target (`rule only 0`): the Dev screenshots do not exist yet. Re-run the comparison when they land.

## 1. Ledger (frame ids; Dev shots column is "none on main" for every row)

| state | Figma id (desktop / mobile) | how checked | result |
|---|---|---|---|
| Contest page, task week (Join Contest) | `2155:1062` / `5801:8635` | rule only (Figma viewed after) | rebuilt to the 720px column, code copy, 48px CTA, footnote links |
| Contest page, between weeks | `5802:9183` / `5815:8948` | rule only (Figma viewed after) | rebuilt; result card without points; footnotes added |
| Contest page, Week 1 opens at 08:00 | `6716:27347` / `6716:27491` | rule only | title and body replaced with the code's `upcoming` copy |
| Contest rules modal | `6241:14657` / `6241:14677` | rule only (Figma viewed after) | dialog pattern: radius 16, `elevation/overlay`, Montserrat title |
| Forfeit pop-up | `6671:28756` / `6671:28764` | rule only | 340 wide, padding 24, Montserrat 20 title, 48px OK, radius 16, elevation |
| Voting | `2094:994` / `5802:8726` | rule only (Figma viewed after) | rebuilt to the code's layout; Figma-only blocks archived |
| Vote toggle (component set) | `6670:28355` | rule only | both variants are now the shared 44x24 switch |
| Entries and ranking | `2072:5584` / `5802:8655` | rule only | generic pass only; code ships no such page (Figma only) |
| Weekly results (Top 3) | `5528:7260` / `5545:7394` | rule only | generic pass only; code ships no such page (Figma only) |
| Competition detail, Results: Placed | `7544:107082` / `7544:107293` | rule only (desktop viewed) | generic pass, elevation styles on the podium |
| Did not place | `7544:107423` / `7544:107623` | rule only | same |
| Not entered | `7544:107742` / `7544:107941` | rule only | same |
| Commentary | `7544:108059` / `7544:108270` | rule only | same |
| Show more | `7544:108400` / `7544:108643` | rule only | same |
| No placings | `7544:108811` / `7544:108935` | rule only | same |
| Private leaderboard | `7544:108970` / `7544:109104` | rule only | same |
| Label `COMPETITION DETAIL — …` | `7544:109158` | not touched | label still true |
| `Competition (web)` section (79 frames) | `7550:108053` | measured | 22 nodes fixed, listed in section 4 |
| Final week carousel, hover or focus | `6836:29561` / `6838:29460` (mobile is "tile pressed") | rule only (both viewed after) | matched to the code and to the Community reference `7750:147975` |
| Final week carousel, single page | `6836:29600` / `6838:29502` | rule only | same |
| Final week carousel, last page of 5 | `6836:29637` / none | rule only | same |
| Final Week Showcase, feed carousel, 2 pages | `6697:26234` / `6697:27448` | rule only | variants restyled like the carousel |
| Final Week Showcase, feed carousel, 3 pages | `6841:29675` / `6843:29675` | rule only | same |
| Final Week Showcase, Contest page, 9 finalists | `6661:26837` / `6661:26928` | archived | code renders no module on the Contest page (Figma only) |
| Promo/Contest Carousel Banner | `2130:3389` | rule only | text to Inter; the code ships no banner (Figma only) |

No tablet (700 to 999) frames exist in this family, so none was touched and none was drawn.

## 2. Every frame restyled (ids)

Contest: `2155:1062`, `5801:8635`, `5802:9183`, `5815:8948`, `6716:27347`, `6716:27491`, `6241:14657`, `6241:14677`, `6671:28756`, `6671:28764`, `2094:994`, `5802:8726`, `6670:28355`, `2072:5584`, `5802:8655`, `5528:7260`, `5545:7394`.
Competition detail: `7544:107082`, `7544:107293`, `7544:107423`, `7544:107623`, `7544:107742`, `7544:107941`, `7544:108059`, `7544:108270`, `7544:108400`, `7544:108643`, `7544:108811`, `7544:108935`, `7544:108970`, `7544:109104`.
Final week: `6836:29561`, `6836:29600`, `6836:29637`, `6838:29460`, `6838:29502`, component sets `6697:26234`, `6697:27448`, `6841:29675`, `6843:29675` (their 12 variants), `2130:3389`.

What changed, by pattern:
- **Fonts.** Titles Montserrat SemiBold; everything else Inter. Run over every frame above (navbar instances left alone). 16px figures such as "81%" and "15" on the Competition frames went back to Inter Semi Bold after the first pass wrongly made them Montserrat.
- **Sizes.** Snapped to the foundations scale (12, 13, 14, 15, 16, 18, 20, 24, 32, 44, 62): the 10 and 11px text in Entries and ranking, Weekly results and the Rules mobile modal became 12; 17 became 18; 22 became 20; 28 became 32; 34 became 32.
- **Radii.** 10 became 8 (controls) or 12 (cards), 2 became 6 where the shape is at least 6px thick; circles stay full. Bound to `radius/*` on every node I touched.
- **Shadows.** Dialogs use the `elevation/overlay` style; the podium uses `elevation/card` (places 2 and 3) and `elevation/menu` (place 1, the code's elevation 2).
- **Green or red text.** None found in the Contest, Competition detail and Final week frames; two green "✓" glyphs in `Competition (web)` went navy.
- **Rail check.** None of these frames has a left rail, so there was no selected navy rail row to fix (zero).

### Contest page (`2155:1062` family)
Rebuilt as `Contest page content`: 720px column at x 360, y 138, gap 28; hero (13px Inter 600 eyebrow, Montserrat 600 32/40 title); section titles Montserrat 600 16/24; body Inter 15/25.5 secondary; CTA 48 tall, radius 8, navy, Inter 600 16; footnote links navy Inter 600 14 with a 2px green rectangle under the text. The old `Frame 358` and `Content` containers are archived, not deleted.

### Final week carousel and showcase variants
Card radius 16, padding 20, border unchanged; title Montserrat SemiBold 20; arrows 40x40 round with the `‹` `›` glyph as text (Inter Bold 20), disabled arrows navy 15% fill at full opacity (the code uses no opacity); tile thumbnails 16:10, radius 12; names Inter 600 15; play badge 36; dots are 44px hit wrappers (8px dot, solid navy active, hollow 1.5px ring inactive), as in the Community reference `7750:147975`. Component sets were refitted to their taller variants.

## 3. Archived layers and frames
Nothing is deleted. Archived layers are renamed `ARCHIVED — …` and hidden; whole-frame or large-layer archives are also moved to y + height + 400.
- Page photo and ball layers on the Contest page frames `2155:1062`, `5802:9183`, `6716:27347`, `6241:14657` (4 layers each, 16): the shipped page has no background photo.
- `Frame 358` in those four frames (`2220:1206`, `5802:9190`, `6716:27354`, `6241:14658`), `Content` in the four mobile frames (`5801:8657`, `5815:8950`, `6716:27493`, `6241:14679`).
- "+500 pts" style texts on the between-weeks result card (3 per frame; `6671:27454`, `6671:27458`, `6671:27462`, `6671:27469`, `6671:27473`, `6671:27477`): the code shows rank and name only.
- Voting desktop: avatar, club line, "Your fans right now", the "Last week on" pill, the table header and 3 sample rows. Voting mobile: the author row and the badge.
- Vote toggle: the old button layers in both variants (4).
- Carousel and showcase: 30 chevron vectors (replaced by glyph text).
- Whole components: `6661:26837` and `6661:26928` (moved to y 45076 and 46670, hidden). Their only instances sit in frames that were already archived.

## 4. Competition (web) section: what failed and was fixed
The section is token-clean (no non-title Montserrat, no radius 2 on a shape of 6px or more). Fixed: 2 green "✓" glyphs to navy (`7557:109971`, `7557:110118`); 4 text layers at 11px to 12 (`7560:111437`, `7573:114435`, `7560:111482`, `7573:114442`) and "NEW" `7560:112507`, "EARLIER" `7560:112583`; 2 "Unread Count Badge" nodes (`7560:112200`, `7560:112503`) and 12 switch knobs set to full radius (first changed to 8 by mistake, reverted to circles). Left alone: 6 notification text layers with mixed styles (`7560:112347` and similar), which are bold-run text, not a font fault.

## 5. Copy fixes (code wins)
- Contest "How Contest works": "weeks 1–3" to "weeks 1 to 3"; "top 3 — nine weekly winners" to "top 3: nine weekly winners" (all 8 Contest frames).
- Task section: "Week 3 is live: record a short clip …, Voting closes at 20:00:00 on day 7 …" to "Week 3 is live. Show your best first touch." plus "Entries close Sunday 21 June at 20:00. You can enter once per week." (the task text is the code fixture's; the date is a sample).
- Between weeks: "Voting for this week's challenge closed at 20:00. This week's result is below. The next week opens at 08:00." to "Voting for this week’s challenge closed. This week’s result is below. The next week opens at 08:00."
- Week 1 opens: title "Between weeks" to "Week 1 opens at 08:00"; body to "The first weekly challenge opens on Monday 1 June at 08:00. Check back then to join." (sample date).
- Eyebrow "THIS MONTH'S" to "This month’s" (mobile). Footnote order on mobile: Contest rules first, then View leaderboard. "Contest rules ›" added to the between-weeks and upcoming frames (the code shows both footnotes in every state); "View leaderboard ›" added to the upcoming frames and the rules modal.
- Rules modal: "[PLACEHOLDER — founder …]" to "[PLACEHOLDER: founder to supply …]"; "directly — there is no legal-counsel" to "directly. There is no legal-counsel".
- Forfeit: "Fewer than 3 entries were submitted for Week 2, so no winners were chosen and no placement points were awarded." to "… for Week 2. No winners were chosen, and no placement points were awarded."
- Voting heading text: "Vote for your preferred video entry. You have one vote: click Voted again to remove it, then vote for another entry. Voting closes at 20:00 on Sunday 21 June." (mobile and desktop; mobile said "to qualify for this week's contest prizes").
- Voting board: "Last Week on Contest" with username and points to "Winners so far" with "Week 1 · 1st" rows.
- Final week carousel: "Showing 1–3 of 6 finalists" to "Showing 1 to 3 of 6 finalists" (and every variant); the `[COPY PENDING LEGAL REVIEW]` tag removed from the transparency note because the code string has none (the Community reference frame has none either).

## 6. Figma only (the code does not ship it)
- Contest "Entries and ranking" desktop `2072:5584` and mobile `5802:8655` (entries carousel with a ranking table): no route in the code. Restyled, not archived (they are the only frames for that idea).
- Contest "Weekly results (Top 3)" `5528:7260` / `5545:7394`: the code sends "View this week's results ›" to the Leaderboard Contest tab. Restyled by rule only.
- Final Week Showcase on the Contest page `6661:26837` / `6661:26928` (archived).
- Promo/Contest Carousel Banner `2130:3389`: no route, no component.
- "Your fans right now" cards and the points on the result card (archived layers, section 3).

## 7. Code only (not drawn)
No Dev report exists yet, so this is my own list from `ContestPage.tsx` and `ContestVotingPage.tsx`. I drew none of them (the brief allows drawing only the Dev report's list):
- Contest page states with no frame: `week_voting` ("Voting is open", Vote now), `week_forfeited`, `final_upload` (and "Your final entry is in"), `final_live`, `no_final`, `completed`, "No contest right now", "Weekly winners so far", "Monthly winners", the log-in, loading and error blocks, and the "Your entry for week N is in" note.
- Voting page: "Voting isn’t open right now" with "Back to the Contest", "There are no entries to vote on yet", the inline vote error, "Load more", the second and later forfeit pop-ups.
- Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) are code only by the brief.

## 8. Standing check
| | before | after |
|---|---|---|
| djb2-xor hash (first 2027 ids minus `7230:71662`) | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3631 | 3711 (other sessions added frames; I added none) |

Text checks over every frame I touched (visible layers only, navbar instances and archived layers excluded): text under 12px 0; non-title Montserrat 0; green or red text 0; radius 10 shapes 0; text outside its frame 0 (one text in the legacy promo banner `2130:3389` sits 1px outside, left as is); overlapping texts 0 except the dialog-on-dimmed-page overlaps in the two Rules modal frames (3 and 7) and 1 in the legacy `2072:5584`. The radius-2 hits left (3 per desktop frame, 1 per mobile) are icon vectors inside the navbar instance, which is off limits. Before (first audit): in the Contest, Competition detail and Final week frames 20 texts under 12px and 16 radius-10 shapes, no green or red text; in `Competition (web)` 6 texts under 12px, 2 green texts and 14 radius-10 shapes.

## 9. Not matched or not checked
- **No Dev PNG was opened.** Every `rule only` row needs a pass against `docs/screens/web-pages-sweep-account/` when it lands. In particular the title size on the Contest page (I used 32, the nearest scale step to the CSS 34), body size 15 (the CSS value), CTA text 16 (the CSS has 14), and the position of the 720px column (x 360, y 138, my guess from the app shell) are unverified.
- **The vote toggle.** I drew the shared 44x24 switch as the brief says. `VoteToggle.tsx` on `main` is still a "Vote" / "Voted" button with `aria-pressed`. If the Dev half does not change it, the Figma toggle is ahead of the code.
- The shipped forfeit dialog is 340 wide with radius 12 and a 44px button; I drew radius 16 and 48 as the brief's dialog pattern says. The dialog pattern's "buttons side by side" has no meaning here (one OK button).
- Competition detail frames: only the Placed desktop frame was looked at; the other 13 were restyled by script. Podium elevation styles follow the CSS (`elevation-1` on all, `elevation-2` on first place) but I did not compare them pixel by pixel. Tile heights on the Competition frames were not re-measured.
- The Final week carousel: the code has the arrows at 40x40 with a 2px focus ring; the hover or focus frame keeps the 2px navy tile border it already had (a real focus ring is an outline with a 2px offset, which the frame does not draw).
- NOTE and Design Notes frames next to these frames (`6664:27328`, `6664:27284`, `6664:27273`, `6698:26187`, `6838:30460` and the others) were not edited; some still describe the old layout.
- The Community feed frames `6661:26929` and `6661:29200` hold instances of the showcase sets and follow them automatically; I did not open them.
- `Contest — Weekly Results` and `Entries and ranking` look old (legacy navy cards, a big "Contest Leaderboard." title). They are restyled by rule only, not redesigned.

## 10. Numbering
The brief pre-assigned Decision Log #832 and register Section 369. `main` already holds #832 (A12-A, Section 369) and #833 (CH-F18, Section 370, B-431). I first used #834 and Section 371, then renumbered to #841 and Section 379 when A12-M1 and others took those on `main`; no counter change (no B-ID added).
