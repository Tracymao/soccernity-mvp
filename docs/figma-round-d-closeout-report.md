# Figma: Round D close-out (Prompt 2)

Decision Log #701, register Section 278. Branch: the harness branch `claude/exciting-galileo-px9ha7` (the brief named `figma/round-d-closeout`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no code, schema, route, colour or consent wording changed. PR opened, not merged.

Prompt 1 (the Dev half) landed as #699 / Section 276 while this was in progress. The first pass of this PR was built without its screenshots; this version is the second pass, redone against `docs/screens/web-round-d-closeout/`. Frame 12 and the checkbox were corrected, items 4 and 6 were done. A third commit then brought five leftovers up to the code: the below-minimum-age frame, the Guardian Details footnote and Age Gate tag chip, the Approval On Hold checkbox, the "No clubs available yet" frames, and the navbar on the Change Guardian Email frames (section 2, "Follow-up").

## 0. Result by brief item

| Brief item | Result |
| --- | --- |
| 1. Frame 12 as a real page | Done and compared with `link-unusable-used-1280` and `-390`. Section 2. |
| 2. Copy sync | Done against the code strings. Section 5. |
| 3. Club Picker header and logo tile | Done, compared with the 390 and 1280 screenshots. Section 2. |
| 4. Signup shell rings and headline | Done on Age Gate and Guardian Details, compared with `age-gate-1440` and `guardian-details-1440`. Section 2. |
| 5. Guardian approval checkbox | Done, compared with `guardian-checkbox-ticked-1280` and `guardian-checkbox-unticked-390`. Section 2. |
| 6. Change Guardian Email states | 12 new frames (approved, closed, load error, sending, select focused, select chosen; desktop and mobile), each compared with its code screenshot. Section 4. |
| 7. Frames to leave alone | Left alone: PR #1068 frames `7626:154688` and `7626:154716`, Sports Hub, Match Centre, and every frame not named here. |

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| Hash of the first 2027 top-level ids after filtering `7230:71662` (concatenated ids, djb2 with xor, start 5381) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 2868 | **3024** |
| Text audit | n/a | 83 frames (every frame I touched or created, plus the same-named frames the name search picked up): no text under 12px, none outside its frame, no overlapping text |

**Where the 156 extra top-level nodes come from.** 12 are mine: the new Change Guardian Email frames in section 4 (the follow-up commit added no top-level node). The other 144 are not: `Email — ...` frames and their labels, written by another session to the same file (28 were there at the end of the first pass, ids `7710:147831` onward; 40 more appeared before the second pass, the count read 2936 just before my first new frame; 76 more appeared between the second pass and the follow-up, 2948 to 3024). I know this from names, positions and the fact that none of my scripts created page-level nodes before section 4; I cannot prove it from inside Figma. The id hash is unchanged, so nothing among the first 2027 was added, removed or reordered. The hash function was found by trying the variants until one reproduced 1857274486 on the unchanged baseline.

The text audit is scripted and ignores hidden layers, anything under an `ARCHIVED` ancestor and the contents of component instances (so the signed-in navbar is not audited). It does not catch text that is merely close or faint.

## 2. Frames restyled (ids kept)

**Frame 12 (item 1)** — `5533:7264` (desktop), `5533:7306` (mobile). Renamed to "Guardian Consent — 12 Approval Link Can’t Be Used" (and "— Mobile"). Structure now follows `link-unusable-used-1280/390`: the 88px neutral icon circle with a "!" (`5533:7277`, text `7717:147186`; mobile `5533:7308`, `7717:147188`), the header outside the card ("This approval link can’t be used" and "The link may already have been used, or it may have expired."), and one card "What to do next" holding the three rows (already done, link expired, not sure). No Done button and no tick, no `[COPY PENDING LEGAL REVIEW]` tag (the code ships the page untagged, at the founder's instruction). Desktop 1440 x 844, mobile 390 x 913 (heights unchanged).

**Signup shell (item 4)** — `5108:6626` Age Gate (right pane `5110:6624`) and `5108:6627` Guardian Details (right pane `5111:6624`).
- Old rings (1120 / 840 / 560 / 300 across the pane) are archived. New rings, same names "Arc Ring 1" to "Arc Ring 4", are centred on the pane's bottom-right corner, so they run off the bottom and right edges only: diameters 479 / 359 / 239 / 128 (the code's `DecorativeRings` radii 559 / 419 / 279 / 149 in a 1120 box, drawn at the 480px size the CSS gives a 720px pane). New ids: `7719:3` to `7719:6` (Age Gate), `7719:8` to `7719:11` (Guardian Details). Stroke is the same as before: 2px, `color/green-tint-28` bound, opacity 0.28.
- Headline is Montserrat SemiBold 30 / 38 (it was Inter Semi Bold 34 / 44), width 292, x 214 in the pane; body Inter Regular 17 / 28.9, `color/text/on-navy` at 70%, width 292. Block centred vertically in the pane. Texts unchanged: "Built for players of every age." and "A grown-up needs to say yes first."
- `5464:7077` (Age Gate below minimum age, not named in the brief): done in the follow-up below.

**Club Picker (item 3)**
- Grey placeholder tile (fill bound to `color/icon/inactive`, navy 15%, which is `iconInactive` in `clubPickerThemeVars.ts`; no letter; 48px desktop, 44px mobile; radius kept at 8 / 10) on every club card in: `5146:6635`, `5146:6648`, `5146:6661`, `5146:6687`, `5645:8023`, `5645:8082`, `5645:8141`, `5646:8044`, and the 7699 frames `7699:146826`, `7699:146894`, `7699:147086`, `7699:147155`, `7699:147217`, `7699:147283`, `7699:147342`, `7699:147411`. 64 tiles (16 frames, 4 cards each). `5146:6674`, `5646:8023`, `7699:146955`, `7699:147024` have no cards. No screenshot shows a club logo image, so none was kept.
- Mobile top bar: the green circle is replaced with the real lockup (a clone of the desktop lockup `5146:6637`, 130.7 x 29.2, at x 40, y 30), and the bar is 90px tall as in the 390 screenshots (it was 64). Each frame is 26px taller. Frames: `5645:8023`, `5645:8082`, `5645:8141`, `5646:8023`, `5646:8044`, `7699:146894`, `7699:147024`, `7699:147155`, `7699:147283`, `7699:147411`. New lockup ids: `7710:147341`, `147351`, `147361`, `147371`, `147381`, `147391`, `147401`, `147411`, `147421`, `147431`.
- The desktop frames already had the lockup; not changed.

**Consent checkbox (item 5)** — the "Consent Checkbox" panel on `5108:6629`, `5531:7626`, `7701:146824`, `7701:146962`, `7701:147100`, `7701:147234`, `7701:147368`, `7701:147502`, `7701:147636`, `7701:147770`. Box 24px, 1px `color/border/field` (navy 60%) stroke, radius `radius/sm` (6), white fill, centred against the statement, statement Inter Semi Bold 15 (the code's weight and size). Ticked (green `brand/green` fill and a 16px navy tick, new frame "Checkbox tick", ids `7718:147185`, `7718:147187`, `7718:147189`, `7718:147191`) on the four frames whose screenshots show a ticked box: link expired on submit (`7701:147368`, `7701:147502`) and link declined on submit (`7701:147636`, `7701:147770`); unticked on the rest. The first pass used a 1.5px border, a 24px tick box and top alignment; corrected after reading the code and screenshots. The tick colour is navy because the code's tick svg is navy-on-green; I did not sample the pixel.

**Copy edits (item 2)** touched the frames in section 5; no layout changed.

**Follow-up (third commit): the items the second pass had listed as not changed**

- **Below-minimum-age frame `5464:7077`** (right pane `5464:7078`): same recipe as Age Gate. New rings `7726:148829` to `7726:148832` centred on the pane's bottom-right corner (479 / 359 / 239 / 128), old rings archived (`7726:148828`); headline Montserrat SemiBold 30 / 38, body 17 / 28.9 at 70%, 292 wide at x 214. Compared with `age-gate-denied-961` (the only screenshot of that state; it is at 961px, so the pane is narrower and the lines wrap differently, but the corner rings, the Montserrat headline and the body style are the same). The code's left column text matches the frame's.
- **Guardian Details footnote** (`5111:6669` inside `5108:6627`): "[COPY PENDING LEGAL REVIEW]" removed, so it reads "We only use this email address to request and record consent." as in `guardian-details-1440`. The tag was bracket text baked into the Figma frame that the code kept "as drawn"; the code screenshot shows it without. The text style is unchanged. **This goes beyond the brief, which names only the Resend link; I did it because you asked for the frames to match the code.** Counsel has not seen the sentence either way.
- **Age Gate tag chip** `6669:27179` (`[COPY PENDING LEGAL REVIEW]` beside the eyebrow on `5108:6626`): archived. The code comment says the founder cleared that tag (Decision Log #539) and `age-gate-1440` shows none. Archive `7726:148833`.
- **Approval On Hold confirm frames** `6748:29330` (desktop) and `6748:29450` (mobile): the consent checkbox panels `6748:29438` and `6748:29548` now match the already-checked panels (24px box, radius `radius/sm`, 1px `color/border/field`, centred, 22.5 line height, 24px side padding). Compared with the model panels in Figma, **not** with a code screenshot (none of an On Hold state exists); unticked, as they were.
- **"No clubs available yet" frames** `5784:8818` (desktop) and `5784:8848` (mobile). They had no letter tiles (the second pass's note was wrong about that); what was stale was the page itself. Restyled in place to the Round D Club Picker frames: Montserrat SemiBold 32 / 26 title, 16 / 24 subtitle at 70%, a 48px search box showing the placeholder "Filter loaded clubs by name" (it was empty), the empty card with "No clubs available yet." with the full stop as in `ClubPickerStep.tsx` (it had no stop), and the "Clubs are still being added for your area…" sub-line archived because the code does not have it (archive `7726:148815` desktop, `7726:148827` mobile). Mobile: the green dot logo is archived (`7726:148816`) and the real lockup (`7726:148817`) sits in a 90px bar. Frame heights are now 706 and 566. The "Note — DESIGN" annotation stays. Compared with `club-empty-catalogue-1280` and `-390`.
- **Navbar on the Change Guardian Email frames** (the signed-in instance on `5498:7164`, `5501:8536` and the 12 new frames, overridden per instance, the component untouched, so every other frame that uses it is unchanged): padding 32 desktop / 16 mobile, shadow under the bar (0 / 12 / 58 blur, `brand/navy` at 6%; the code uses grey 101 at 6%, which I did not copy because it is not a palette colour), wordmark 20px bold desktop / 18px mobile, avatar a plain `color/green-tint-12` circle in place of the photo, desktop only: search box 240 x 31, radius 6, text "Search Soccernity", logo-search-nav gap 24, nav icon chips without drop shadows and at 70% opacity. The search box width is made by hug plus right padding because the instance would not accept a resize. Compared with `change-email-approved-1280` and `-390` and the others of section 4.

## 3. Archived layers (hidden, nothing deleted)

- Club tile letters, one `ARCHIVED Club tile letters (before round D close-out)` frame inside each frame, at y = frame height + 400: `5146:6635` → `7710:147215`; `5146:6648` → `7710:147216`; `5146:6661` → `7710:147217`; `5146:6687` → `7710:147218`; `5645:8023` → `7710:147219`; `5645:8082` → `7710:147220`; `5645:8141` → `7710:147221`; `5646:8044` → `7710:147222`; `7699:146826` → `7710:147223`; `7699:146894` → `7710:147224`; `7699:147086` → `7710:147225`; `7699:147155` → `7710:147226`; `7699:147217` → `7710:147227`; `7699:147283` → `7710:147228`; `7699:147342` → `7710:147229`; `7699:147411` → `7710:147230`.
- Green-dot logo, `ARCHIVED Logo — green dot placeholder (before round D close-out)` inside each mobile top bar: `5645:8023` → `7710:147231`; `5645:8082` → `7710:147242`; `5645:8141` → `7710:147253`; `5646:8023` → `7710:147264`; `5646:8044` → `7710:147275`; `7699:146894` → `7710:147286`; `7699:147024` → `7710:147297`; `7699:147155` → `7710:147308`; `7699:147283` → `7710:147319`; `7699:147411` → `7710:147330`.
- Frame 12: icon circle and Done button `7710:147609` (desktop) and `7710:147610` (mobile); the first-pass tick mark `7717:147185` and `7717:147187`.
- Follow-up: below-minimum-age rings `7726:148828` (inside `5464:7078`, holding `5464:7079` to `5464:7082`); Age Gate tag chip `7726:148833` (inside `5108:6626`); "No clubs available yet" sub-line `7726:148815` (desktop) and `7726:148827` (mobile); the mobile green-dot logo `7726:148816`.
- Signup shell: `ARCHIVED Arc Ring 1-4 (before round D close-out, rings centred in pane)` inside each right pane, `7719:2` (Age Gate) and `7719:7` (Guardian Details), holding the old rings `5110:6626` to `5110:6629` and `5111:6625` to `5111:6628` (renamed "ARCHIVED Arc Ring N"); hidden, below the pane.
- Not archived because they were my own work in this session: ten logo clones that came out stretched (a parent resize scaled them) and were removed and re-added; see `docs/figma-notes.md`.

## 4. New frames (item 6)

All cloned from the existing Change Guardian Email frames (`5498:7164` desktop, `5501:8536` mobile), so the signed-in navbar and the form are the ones already in the file. Desktop at x 23440 + n x 1540, y -2900 (1440 wide); mobile at x 25000 + n x 490, y -1208 (390 wide); both rows were empty when placed.

| State | Desktop | Mobile | Code screenshot opened |
| --- | --- | --- | --- |
| 11a Already approved | `7721:147185` | `7721:148130` | `change-email-approved-1280`, `-390` |
| 11b Request closed | `7721:147345` | `7721:148181` | `change-email-closed-1280`, `-390` |
| 11c Load error | `7721:147505` | `7721:148236` | `change-email-load-error-1280`, `-390` |
| 11d Sending | `7721:147661` | `7721:148283` | `change-email-sending-1280`, `-390` |
| 11e Select focused | `7721:147819` | `7721:148332` | `change-email-select-focused-1280`, `-390` |
| 11f Select chosen | `7721:147975` | `7721:148379` | `change-email-select-chosen-1280`, `-390` |

- **Approved, closed, load error** are the signed-in header and one centred message line, no form: "Your guardian has already approved your account, so their email can no longer be changed here." and "This request is closed, so the guardian email can't be changed." each followed by the link "Back to my account status" (Inter Semi Bold, navy, green 2px underline); "Couldn’t load your guardian consent status. Please try again shortly." in Semi Bold navy. Message colour is `color/text/secondary` at 70% (the file's own placeholder encoding). Apostrophes follow the code: straight in "can't", curly in "Couldn’t". Line breaks on mobile were checked against the screenshots (approved wraps in three lines; closed wraps its link over two lines).
- **Sending** is the form with the values the screenshot shows (Sarah Bello, sarah.new@example.com, Parent) in the placeholder tone, the button reading "Sending…" with a 16px spinner at 60% opacity (measured in the screenshot: the button is `brand/green` at 60% over white, RGB 175, 212, 126), and a 3px `brand/green` line across the top edge (measured full width in both screenshots).
- **Select focused** has a 1px navy border, a 2px navy ring 2px outside it, and a 4px `color/green-tint-28` halo, which is the code's `outline: 2px; outline-offset: 2px; box-shadow: 0 0 0 4px` on the field. **Select chosen** differs from the form only by "Parent" in the primary text colour; I included it because it is visibly different, as asked.
- Heights: 11d, 11e, 11f keep the source frame's size (974 desktop, 1181 mobile); 11a to 11c are 420 tall because the code screenshots are blank below the message and the real page height depends on the browser window.
- Things that are mine, not read from the code: the underline under the link is a separate 2px green rectangle per line (a text node cannot colour its own underline), so editing the message needs the rectangle moved too; the focus ring is a rectangle drawn around the select; the clip is switched off on the select's field, list, card and column in 11e and 11f so the ring is not cut off.

## 5. Copy differences fixed (item 2)

Compared with the code strings in `VerifyEmailPage.tsx`, `VerifyEmailPromptPage.tsx`, `ClubPickerStep.tsx` and `api/clubs.ts` (a script listed every visible text layer not found in the code, then I judged each; sample data such as club names, counts and the example email was left).

| Frame | Layer | Old | New |
| --- | --- | --- | --- |
| Verify Email — 3 Link Invalid Or Expired `5143:6661` | `5145:6638` | The link may have expired, or it may already have been used. For security, Soccernity does not say which. | This verification link is invalid or has expired. (matches `verify-link-invalid-1280`) |
| Verify Email — 4 Missing Token `5143:6674` | `5145:6680` | …retype accurately — always open the link itself. | …retype accurately. Always open the link itself. |
| All six prompt frames `6750:29378`, `29429`, `29480`, `29531`, `29582`, `29633` and the four `7694:*` prompt frames `7694:146824`, `146874`, `146924`, `146975` | "I’ve verified" button | I’ve verified — continue | I’ve verified, continue |
| same ten frames | "Can’t see it?" row title | Can’t see it? | Can't see it? (the code string is a straight apostrophe) |
| same ten frames | Resend link | Resend verification email [COPY PENDING LEGAL REVIEW] | Resend verification email |
| Club Picker — 3 Join Failed `5146:6661` | `5148:6715` | Couldn't join. Try again… | Couldn’t join. Try again… (code uses a curly apostrophe) |
| Club Picker — 3 Join Failed — Mobile `5645:8141` | `5645:8176` | Couldn't join. Try again… | Couldn’t join. Try again… |
| Club Picker — Load Error `7699:146955` and Mobile `7699:147024` | `7699:147023`, `7699:147085` | Couldn’t load clubs (500). | Couldn't load clubs (500). (message built in `api/clubs.ts` line 104 with a straight apostrophe; `club-load-error-1280` agrees) |

Frame 12 had four "Ade" lines in the first pass; the page now follows the code's wording, see section 2. Each layer was edited in place, so styling is unchanged. Verify Email 1 and 2 (`5143:6635`, `5143:6648`) and all Club Picker frames not listed above had no copy difference.

Differences I saw and left:
- The "Too many requests…" line on the rate-limited prompt frames keeps its `[COPY PENDING LEGAL REVIEW]` tag. The code has no tag there either, but the brief names only the Resend link as gone.
- The "OPEN DECISION" and "COPY GAP INHERITED" annotation cards, and the "Only the failed card shows an error" note, are design annotations, not page copy.
- The mobile Verify twins `5531:7356` and `5531:7412` have the same two differences as their desktop frames (subtitle and the em dash). They are outside the brief's list, so I did not touch them. One-line fix when you say so.
- Club sample data differs from the screenshot harness ("Ijebu Ode Rovers FC" against "QA Club 01 Rovers FC"; mobile league names are shorter than desktop). Not code copy; left.
- The confirmation view text ("Account created", "We have sent an approval request…") matches `club-confirmation-1280`; it is stand-in wording from a harness, as the round D report says.

## 6. Screenshots opened and compared

Opened in full, one by one, from `docs/screens/web-round-d-closeout/`: `link-unusable-used-1280`, `link-unusable-used-390`, `age-gate-1280`, `age-gate-1440`, `guardian-details-1280`, `guardian-details-1440`, `guardian-checkbox-ticked-1280`, `guardian-checkbox-unticked-390`, and for Change Guardian Email `change-email-form-1280`, `change-email-approved-1280`, `change-email-closed-1280`, `change-email-load-error-1280`, `change-email-sending-1280`, `change-email-select-focused-1280`, `change-email-select-chosen-1280`, `change-email-approved-390`, `change-email-closed-390`, `change-email-load-error-390`, `change-email-sending-390`, `change-email-select-focused-390`, `change-email-select-chosen-390`. Pixel checks on the two `change-email-sending` shots (top line width, disabled button colour).

Opened from `docs/screens/web-round-d/` in the first pass: `verify-link-invalid-1280`; `club-load-error-1280`; `club-confirmation-1280`; `club-loaded-390`; a contact sheet of `club-loaded`, `club-joined`, `club-join-failed`, `club-joining`, `club-search-focused`, `club-verify-needed`, `club-load-more-loading` at 1280 and 390 plus `club-confirmation-390`; `guardian-reinstatement-expired-1280` and `-390`; `guardian-confirm-link-expired-1280`; `guardian-team-link-dead-1280`; and the lower halves of `guardian-card-verification-1280`, `guardian-card-verified-1280`, `guardian-confirm-link-expired-1280`, `guardian-confirm-link-declined-1280`.

Figma frames I looked at after editing: every frame in sections 2 and 4 listed with a screenshot (frame 12 both sizes, Age Gate, Guardian Details, the checkbox panels, and all 12 new frames; the focused ones twice, after the first render cut the ring off and after the fix; the mobile sending button twice, after the label was centred).

Opened in the follow-up: `age-gate-denied-961` (web-round-d-closeout), `club-empty-catalogue-1280` and `club-empty-catalogue-390` (web-round-d); Figma frames `5464:7077`, `5108:6626`, `5108:6627`, `5784:8818`, `5784:8848`, the two On Hold checkbox panels next to a model panel, and the Change Guardian Email frames `7721:147185` and `7721:148181` after the navbar change.

Not opened: any `verify-prompt-*` or other `verify-*` screenshot other than `verify-link-invalid-1280`; `change-email-form-390`, `change-email-field-error-*`, `change-email-select-disabled-*`; the other `link-unusable-*` states.

## 7. Not matched or not checked

- **Right-pane copy position.** The Figma panel is 784 / 969px tall, the code screenshot's pane is 830 / 976px, so the copy block sits a few pixels higher or lower; the x position, wrapping and sizes match. Figma rings look slightly fainter than the code's (the code draws a 2-unit stroke scaled down at 0.35 opacity; Figma keeps the file's 2px, 28% token).
- **Left columns of Age Gate and Guardian Details** were not part of the brief and still differ from the screenshots by a few pixels in y and in sample data (the Guardian Details sample date of birth is 4 September 2011, age 14, in Figma against 2014, age 12 in the screenshot; the Age Gate hint text wraps at a different word). Not changed.
- Navbar differences left: the code header's search placeholder colour is black at 35% and the shadow grey 101 at 6%, which are not palette colours; the Figma frames keep the file's placeholder tone and a navy-6% shadow. The navbar at 1440 is laid out with the same gaps as the code, but the code screenshots are 1280 wide, so x positions differ.
- The select focused and chosen frames were built from the existing form frame, which has an empty "Guardian’s full name" field as the `change-email-form` screenshot shows; the disabled select and field-error states were not built (no request for them, and no screenshot opened).
- Checkbox: the tick shape and colour are my reading of the code's svg. The Approval On Hold frames use the same box but have no code screenshot to compare with.
- Mobile Club Picker top bar: the 90px height and x 40 position are read from `club-loaded-390`, not measured. No 320 frames compared.
- The desktop Club Picker frames draw a header bar the 1280 screenshots do not show (the screenshots mostly crop it). Not changed.
- The other mobile Verify frames (`5531:7264`, `5531:7284`) had no copy difference but were not compared with a 390 screenshot.
- Nothing was run in a browser; no real device.

## 8. Decision Log and register

- Decision Log #701, register Section 278 (the first pass of this PR used #699 / Section 276 and the second #700 / Section 277; Prompt 1 and then the emails PR merged with those numbers first, so this PR renumbered twice). The Build Plan docx has no #699, #700 or #701 row.
- Forward pointers added in the same PR: Section 276's "Open" bullet (the Figma frames for the Change Guardian Email states are now built, Section 278 / #701) and Section 275's open item (same).
- No other earlier Decision Log entry is resolved or superseded.

## 9. Founder checks after the merge

Open the frames and say whether each looks right: frame 12 (`5533:7264`, `5533:7306`); Age Gate and Guardian Details (`5108:6626`, `5108:6627`); the 12 new frames in section 4, desktop row at x 23440 y -2900 and mobile row at x 25000 y -1208; one ticked consent frame (`7701:147368`); the mobile Club Picker frames. Check the follow-up frames: `5464:7077`, `5784:8818`, `5784:8848`, `6748:29330`, `6748:29450`, and the header on any Change Guardian Email frame. Say whether removing the Guardian Details footnote tag and archiving the Age Gate chip is right (it goes beyond the brief's Resend-only rule).
