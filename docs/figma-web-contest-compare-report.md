# Figma: Contest family compared with the Dev shots (A16-H)

Branch `figma/web-contest-compare`. Decision Log #890, register Section 430 (the brief said #878 / 419; `main` had reached #889 / 429). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10.

**Target missed (first paragraph, as asked):** `rule only 0` was reached, `not reached 0` was not. 31 states are `not reached`: the 14 Competition detail frames (`7544:107082` to `7544:109104`), the Competition (web) section `7550:108053`, the Final week carousel and Final Entry frames (`6836:29312`, `6836:29397`, `6836:29561`, `6836:29600`, `6836:29637`, `6838:29460`, `6838:29502`), the showcase sets (`6697:26234`, `6697:27448`, `6841:29675`, `6843:29675`, `6661:26929`, `6661:29200`, `7750:147975`, `7750:148015`) and the Promo / Contest Carousel Banner `2130:3389`. I stopped at the page boundary of the Contest page itself (details, rules, voting, between weeks, entries, forfeit pop-ups, no contest) and did not start the other pages. Weekly results `5528:7260` and `5545:7394` are already named `ARCHIVED —` (replaced by the Leaderboard Contest tab frames), so nothing was done to them.

Counts line: `states in scope 54; opened both 9; measured 0; rule only 0; not reached 31; no screenshot 14; frames changed 17; frames drawn 2; layers archived 0`

## Method

Dev shots used (account folder, `docs/screens/web-pages-sweep-account/`): `contest-live`, `contest-empty`, `contest-rules`, `contest-voting` at 1280 and 390. Shipped code read: `ContestPage.tsx`, `ContestPage.css`, `ContestRulesModal.css`, `ContestVotingPage.tsx`/`.css`, `ForfeitPopups.css`, `VoteToggle.css`. Figma values were read with scripts, then each `opened both` state was looked at beside its Dev shot. The Dev shots predate the "Past contests ›" link (the code has it); the code wins. The voting Dev shot has sample names and no video, so only layout was compared. No tablet frames are drawn (founder rule); the 820 Dev shots were not opened.

## Ledger

| State | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | How checked | Result |
|---|---|---|---|---|
| Contest, live | `contest-live` | `2155:1062` / `5801:8635` | opened both | Type, offsets and copy match. Mobile page fill was off-white; Dev is white; bound to `color/background/page` |
| Rules modal | `contest-rules` | `6241:14657` / `6241:14677` | opened both | Mobile title 18 to 16; placeholder box padding 16 / 18 to 19.5 (18 plus the 1.5 border), so the lead line now wraps to 3 lines on mobile, as Dev; dialogs recentred |
| Voting | `contest-voting` | `2094:994` / `5802:8726` | opened both | Layout matches (main column plus 260 rail). Mobile "Winners so far" panel had no border; the code has one (`--sn-icon-inactive`); copied from the desktop board |
| Vote toggle | in `contest-voting` | `6670:28355` | opened both | 84 x 40, r8, 14 / 600; Vote and Voted match |
| No contest right now | `contest-empty` | `8116:252542` / `8116:252576` (new) | opened both | Drawn by cloning the details frames; copy from `ContestPage.tsx` |
| Between weeks (3 variants) | none | `5802:9183`, `6716:27347`, `8025:244155`, `8025:244200` / `5815:8948`, `6716:27491`, `8025:244245`, `8025:244301` | no screenshot | Texts and buttons compared with the TSX; Past contests link added where missing |
| Entries so far (populated and empty) | none | `2072:5584`, `8025:243967` / `5802:8655`, `8025:244110` | no screenshot | Past contests link added; rows not measured against `ContestEntries.css` |
| Forfeit pop-ups | none | `6671:28756` / `6671:28764` | no screenshot | Dialog radius 16 to 12, OK button 48 to 44, r8 to r6, text 16 to 14 (CSS) |
| Competition detail, Competition (web) | none | `7544:*`, `7550:108053` | not reached | |
| Final week carousel and Final Entry | none | `6836:*`, `6838:29460`, `6838:29502` | not reached | |
| Showcase sets, Promo banner | none | `6697:*`, `6841:29675`, `6843:29675`, `6661:26929`, `6661:29200`, `7750:*`, `2130:3389` | not reached | |

## Frames restyled

Mobile page fill: `5801:8635`, `5815:8948`, `6716:27491`, `5802:8726`, `5802:8655`, `8025:244110`. Rules: `6241:14657`, `6241:14677`. Forfeit: `6671:28756`, `6671:28764`. "Past contests ›" link added (it was missing; the code renders it): `6716:27347`, `8025:244155`, `8025:244200`, `8025:243967`, `2072:5584`, `8025:244245`, `8025:244301`.

## New frames

`8116:252542` (desktop) and `8116:252576` (mobile), "Contest — No contest right now", following `contest-empty`.

## Archived, older-name pairs, Figma only

None this round (nothing archived). No older-name pairs resolved.

## Copy fixes

None; every checked string already equalled the code.

## Code only (not drawn)

Interaction shots (focus, hover, progress). Tablet (820) variants (no tablet frames are drawn).

## Standing check

Hash `3527024778` before and after. Queue frame `5794:8710` 1100 x 620. Top-level count 4417 before, 4419 after (the two frames drawn). Text script over 22 touched frames: no text under 12px, none outside its frame, no green or red text. 7 text overlaps are the dialogs over the dimmed page (rules and forfeit frames), as known. Premium rail: none of these frames has a settings rail.

## Not matched or not checked

The 31 `not reached` states above. The Dev shots are single-state mock data, so voting entries beyond the first were compared on layout only. Entries rows and the between-weeks result card were checked against code text, not measured against the CSS. The "Before the first week" frames (`8085:251924` and siblings) belong to the same page but are not in this round's list.
