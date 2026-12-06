# CH-F10: follow-ups from the guardian and Schedule Fixture frames (2026-12-03)

Branch `figma-f9-followups` from `54564eb` (the brief expected `7972eb6`; CH-H39, PR #1066, had merged since). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #690, register B-382, Section 267. Figma and docs only, no application code.

Source: the merged code and CSS, plus Playwright screenshots and measurements of a build of the same web source in local Chrome at 1440px and 390px with the API mocked.

## Added (4 frames)

| Frame | Id | Position |
|---|---|---|
| `Guardian team approval / Network failure / Desktop` | 7626:154688 | 19120, 11400 |
| `Guardian team approval / Network failure / Mobile` | 7626:154716 | 21520, 14378 |
| `Grassroots / Schedule fixture — Long opponent name / Desktop` | 7626:154319 | 21760, 87200 |
| `Grassroots / Schedule fixture — Long opponent name / Mobile` | 7626:154551 | 12310, 90600 |

- Network failure shows "Couldn't reach the Soccernity server." under the buttons. The "Could not save answer" frames are kept: that fallback is shown only when no message comes back.
- Long name is the invented "Ikorodu Waterside Community Football Academy". The normal name "Ikorodu Rangers" is on the other filled frames, now untruncated.

## Changed (113 frames), each copied first to `ARCHIVED — <name> (before CH-F10)` at y=592100 to 601756

- **80 roster frames** (every `Grassroots / Team roster — …`): background `brand/off-white` to `color/background/page` (white, as the page). Cards and borders unchanged.
- **40 of those, mobile:** "← Teams" is 17px high with a 62×44 tap area over it, and the column gap is 28px (was a 44px box and 24px), so the content sits where the page puts it.
- **30 Schedule Fixture frames with date and time** (15 desktop, 15 mobile, `6369:16675`, `6371:16908`, `6376:17631`, `6376:17711` and `7607:`): empty fields read `dd/mm/yyyy` and `--:--`, filled time `15:00`. The filled date `12/12/2026` is unchanged. Each frame, and the two long-name frames, has an annotation: the browser follows the user's locale.
- **15 mobile form frames:** card padding 24px 16px; segmented gap 8px and narrower option padding, so "Other team" and "Decide later" fit on one line and "Registered team" has two; team and opponent names wrap to two lines then clip; chip and result row padding as the CSS; 44px tap areas on Cancel and Change.
- **Inline links, mobile:** tap areas on "Check your consent status" (`7607:142272`, two boxes, one per line), "Back to all teams" (`7607:142544`), "Back to Surulere United" (`7607:142594`) and "Log in" (`7607:142619`).

Layers added: 70 empty, unfilled frames named `Tap area 44px — …` (absolute position, nothing moves). Nothing hidden or deleted.

## Backups (original>backup; originals `NNNN:` as shown, backups all `7626:`)

7587: 121048>138986 121209>139038 121281>139090 121443>139143 121516>139196 121679>139250 121753>139304 121917>139359 121992>139414 122156>139469 122231>139524 122397>139581 122474>139638 122609>139664 122655>139690 122796>139722 122848>139754 122982>139779 123027>139804 123190>139858 123264>139912 123490>140029 123627>140146 123851>140261 123986>140376 124209>140490 124343>140604 124568>140720 124704>140836 124869>140892 124945>140948 125172>141066 125310>141184 125537>141302 125675>141420 125902>141538

7590: 127430>141656 127592>141709 127756>141764 127979>141878 128202>141992 128441>142122 128603>142175 128770>142233 128935>142289 129008>142342 129083>142397 129217>142511 129351>142625 129501>142755 129574>142808 129652>142866

7597: 133907>142922 134082>142988 134520>143054 134682>143107 135107>143160 135269>143213 135342>143266 135505>143320 135579>143374 135817>143503 135966>143632 136193>143750 136331>143868 136558>143986 136696>144104 136858>144157 136931>144210 137094>144264 137168>144318 137395>144436 137533>144554 137760>144672 137898>144790 138065>144848 138143>144906 138308>144962

7607: 136590>145018 136758>145077 138765>145572 138926>145624 139092>145681 139273>145753 139436>145807 139596>145858 139756>145909 139923>145967 140091>146026 140259>146085 140427>146144 140595>146203 140767>146266 141500>146329 141572>146381 141649>146438 141741>146510 141815>146564 141886>146615 141957>146666 142035>146724 142114>146783 142193>146842 142272>146901 142351>146960 142434>147023 142544>147086 142594>147091 142619>147096

6369:16675>145136 · 6371:16908>145259 · 6376:17631>145359 · 6376:17711>145474

## What could not be matched or is worth knowing

- **Guardian frames show the look from before PR #1067** (guardian pages, round B), which merged after this work. This includes the two new network failure frames. The wording on the team approval page did not change; its spacing and styles did.
- **UK date and time are not screenshot-checked.** The test Chrome showed US format even when asked for en-GB, so `dd/mm/yyyy` and 24 hour are drawn as briefed. Calendar and clock icons remain approximations; the pickers are not drawn.
- Long name on mobile: the page shows "Ikorodu / Waterside..."; Figma cuts by letter and shows "Ikorodu / Waterside Com…".
- **"Log in" has a 43×47 hit area** as shipped, 1px under 44px wide. Closed in code by CH-H48 (Decision Log #772): the link now has a 44px wide tap area at 560px and under; the Figma frame `7607:142619` was corrected to 44px in CH-F14 (Decision Log #773).
- The shipped guardian page and roster still print "[COPY PENDING LEGAL REVIEW]" on screen.
- Not changed, though CH-H39 or the page affects them: the older Register Team, Log Result and other fixture-management mobile frames (same card, segmented, link and consent styles). Partly done in CH-F14 (Decision Log #773): Register Team, Log Result, Fixture Manage and Public Team Page; the rest had no CH-H39 item.
- Not changed, seen while measuring: roster desktop column gap is 24px (page 28px); desktop Schedule Fixture frames are a few pixels taller than the page (filled: 1063 against 1056).
- Still not drawn: "Invitation cancelled." (B-379, CH-H38), outside this brief. Drawn in CH-F14 (Decision Log #773): `7835:176419`, `7835:176646`.
- Navbars are the existing Figma components (photo avatar, not the live header).

## Standing checks

| Check | Result |
|---|---|
| Admin baseline (djb2-xor, first 2027 filtered ids without 7230:71662) | **1857274486** before and after |
| Sports Hub baseline (FNV-1a, first 2057 ids) | **a33a8789** before and after |
| Top-level count | 2698 → 2815 (113 backups, 4 new) |
| 117 touched frames: visible text under 12px (outside component instances) | none |
| 117 touched frames: unbound solid fills or strokes (outside component instances) | none |
| 117 touched frames and 113 backups: overlaps or gaps under 80px between top-level nodes | none |

No new colours, variables or styles. Sign-in badges, tablet, dark mode and admin frames not touched. All handles and team names are invented sample data.

## Copy shown that the code tags [COPY PENDING LEGAL REVIEW]

Drawn without the tag. In the two new guardian frames:

- "Can ayo_7 join Ring Road Rovers?"
- "ayo_7 has asked to play for Ring Road Rovers (Ibadan), a grassroots team run by coach_bayo. The organiser has said yes."
- "Their username, profile picture and playing position if they add one. Anyone signed in to Soccernity can see the list. It never shows their age, real name, email address or your details."
- "Nothing changes unless you approve. They can leave the team at any time."

The roster frames' existing tagged lines (for example "Anyone signed in to Soccernity can see this list.") were not reworded.

## Records

PR #1067 (merged first) holds Decision Log #689 and Section 266, so this uses #690, B-382 and Section 267. The register size line and wave totals are raised by one for B-382. The Build Plan docx was not edited, so #690 has a row only in the register's Section 7.
