# Figma: Round D close-out (Prompt 2)

Decision Log #699, register Section 276. Branch: the harness branch `claude/exciting-galileo-px9ha7` (the brief named `figma/round-d-closeout`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no code, schema, route, colour or consent wording changed. PR opened, not merged.

## 0. What this PR does and does not do

**Prompt 1 (the Dev half) was not on `main` when I started and was still not on `main` or in any open PR when I finished** (`main` at `8f189f9a`; no `docs/screens/web-round-d-closeout/` folder anywhere; no open pull request). So I worked from the code on `main`, the round D screenshots in `docs/screens/web-round-d/`, and the wording of the brief. I re-checked at the end; nothing had landed.

| Brief item | Result |
| --- | --- |
| 1. Frame 12 as a real page | Done in Figma, **not compared with its code screenshot** (does not exist yet). Section 2. |
| 2. Copy sync | Done against the code strings. Section 4. |
| 3. Club Picker header and logo tile | Done, compared with the 390 and 1280 screenshots. Section 2. |
| 4. Signup shell rings and headline | **Not done.** Needs Prompt 1's screenshots. Section 7. |
| 5. Guardian approval checkbox | Done from the written spec, **not compared with a Prompt 1 screenshot**. Section 2. |
| 6. Change Guardian Email states | **Not done.** No screenshots exist for approved, closed, load error or sending. Nothing was invented. Section 7. |
| 7. Frames to leave alone | Left alone. |

To finish 1, 4, 5 and 6: after Prompt 1 merges, rerun this brief's items 1, 4, 5 and 6 against `docs/screens/web-round-d-closeout/`.

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 2868 | **2896** |
| Text audit (46 frames I touched) | n/a | no text under 12px, none outside its frame, no overlapping text |

**The count went up by 28 and none of those nodes are mine.** I added no top-level frame. The 28 are `Email — ...` frames and their `Label — Email — ...` texts (ids `7710:147831` to `7710:148132`, at y about 268,000), which belong to another session writing to the same file. I know this from the names, positions and the fact that none of my scripts created page-level nodes; I cannot prove it from inside Figma. The id hash is unchanged, so no existing top-level node was added, removed or reordered within the first 2027. The text audit is scripted and ignores hidden layers, anything under an `ARCHIVED` ancestor and the contents of component instances; it does not catch text that is merely close or faint.

## 2. Frames restyled (ids kept)

**Frame 12 (item 1)** — `5533:7264` (desktop), `5533:7306` (mobile). Renamed to "Guardian Consent — 12 Approval Link Can’t Be Used" (and "— Mobile"). The existing "What happens next" card became the single page card: radius 16, padding 24 desktop / 20 mobile, gap 24, the same shadow style, border and fill as the reinstatement "Link expired" card (`7588:124001`), with the title and body moved inside it and the three "What to do next" rows kept below. The icon circle and the Done button are archived. "Ade" is now "the account holder" in all four places (section 4). I compared the layout with `guardian-reinstatement-expired-1280/390` only. **The wording and the choice to keep the three rows are mine from the existing frame; Prompt 1's page may word or lay it out differently.** The frame carried no `[COPY PENDING LEGAL REVIEW]` tag and I added none.

**Club Picker (item 3)**
- Grey placeholder tile (fill bound to `color/icon/inactive`, navy 15%, which is `iconInactive` in `clubPickerThemeVars.ts`; no letter; 48px desktop, 44px mobile; radius kept at 8 / 10) on every club card in: `5146:6635`, `5146:6648`, `5146:6661`, `5146:6687`, `5645:8023`, `5645:8082`, `5645:8141`, `5646:8044`, and the 7699 frames `7699:146826`, `7699:146894`, `7699:147086`, `7699:147155`, `7699:147217`, `7699:147283`, `7699:147342`, `7699:147411`. 64 tiles (16 frames, 4 cards each). `5146:6674`, `5646:8023`, `7699:146955`, `7699:147024` have no cards. No screenshot shows a club logo image, so none was kept. One desktop card per frame (Peckham Town Youth) had no letter; its tile fill was replaced the same way.
- Mobile top bar: the green circle is replaced with the real lockup (a clone of the desktop lockup `5146:6637`, 130.7 x 29.2, at x 40, y 30), and the bar is 90px tall as in the 390 screenshots (it was 64). Each frame is 26px taller. Frames: `5645:8023`, `5645:8082`, `5645:8141`, `5646:8023`, `5646:8044`, `7699:146894`, `7699:147024`, `7699:147155`, `7699:147283`, `7699:147411`. New lockup ids: `7710:147341`, `147351`, `147361`, `147371`, `147381`, `147391`, `147401`, `147411`, `147421`, `147431`.
- The desktop frames already had the lockup; not changed.

**Consent checkbox (item 5)** — `5108:6629`, `5531:7626`, `7701:146824`, `7701:146962`, `7701:147100`, `7701:147234`, `7701:147368`, `7701:147502`, `7701:147636`, `7701:147770`. The 22px rectangle is now 24px, 1.5px `color/border/field` stroke, radius `radius/sm` (6), white fill. Ticked (green `brand/green` fill and a navy tick, a new vector named "Checkbox tick" placed absolutely in the panel) on the four frames whose screenshots show a ticked box: link expired on submit (`7701:147368`, `7701:147502`) and link declined on submit (`7701:147636`, `7701:147770`); unticked on the rest, which matches `guardian-card-verification`, `guardian-card-verified` and the default frames. **The brief gave size, border colour and fill but not radius, border width or tick colour; 6, 1.5 and navy are my choices, not read from Prompt 1.** The screenshots I compared show the old blue native box.

**Copy edits (item 2)** touched the frames in section 4; no layout changed.

## 3. Archived layers (hidden, nothing deleted)

- Club tile letters, one `ARCHIVED Club tile letters (before round D close-out)` frame inside each frame, at y = frame height + 400: `5146:6635` → `7710:147215`; `5146:6648` → `7710:147216`; `5146:6661` → `7710:147217`; `5146:6687` → `7710:147218`; `5645:8023` → `7710:147219`; `5645:8082` → `7710:147220`; `5645:8141` → `7710:147221`; `5646:8044` → `7710:147222`; `7699:146826` → `7710:147223`; `7699:146894` → `7710:147224`; `7699:147086` → `7710:147225`; `7699:147155` → `7710:147226`; `7699:147217` → `7710:147227`; `7699:147283` → `7710:147228`; `7699:147342` → `7710:147229`; `7699:147411` → `7710:147230`.
- Green-dot logo, `ARCHIVED Logo — green dot placeholder (before round D close-out)` inside each mobile top bar: `5645:8023` → `7710:147231`; `5645:8082` → `7710:147242`; `5645:8141` → `7710:147253`; `5646:8023` → `7710:147264`; `5646:8044` → `7710:147275`; `7699:146894` → `7710:147286`; `7699:147024` → `7710:147297`; `7699:147155` → `7710:147308`; `7699:147283` → `7710:147319`; `7699:147411` → `7710:147330`.
- Frame 12 icon circle and Done button (`ARCHIVED Frame 12 icon circle and Done button (before round D close-out)`): desktop `7710:147609`, mobile `7710:147610`.
- Not archived because they were my own work in this session: ten logo clones that came out stretched (a parent resize scaled them) and were removed and re-added; see `docs/figma-notes.md`.

## 4. New frames

None. Items 4 and 6 would have added top-level frames; they are not done.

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
| Frame 12, desktop `5533:7264` / mobile `5533:7306` | subtitle | …expired. Ade’s account status has not changed. | …expired. The account holder’s account status has not changed. |
| same | row 1 | …declined, Ade has been told… | …declined, the account holder has been told… |
| same | row 2 | Ade can send a fresh approval request… | The account holder can send a fresh approval request… |
| same | row 3 | Ade can check their approval status… | The account holder can check their approval status… |

Each layer was edited in place, so styling is unchanged. Verify Email 1 and 2 (`5143:6635`, `5143:6648`) and all Club Picker frames not listed above had no copy difference.

Differences I saw and left:
- The "Too many requests…" line on the rate-limited prompt frames keeps its `[COPY PENDING LEGAL REVIEW]` tag. The code has no tag there either, but the brief names only the Resend link as gone.
- The "OPEN DECISION" and "COPY GAP INHERITED" annotation cards, and the "Only the failed card shows an error" note, are design annotations, not page copy.
- The mobile Verify twins `5531:7356` and `5531:7412` have the same two differences as their desktop frames (subtitle and the em dash). They are outside the brief's list, so I did not touch them. One-line fix when you say so.
- Club sample data differs from the screenshot harness ("Ijebu Ode Rovers FC" against "QA Club 01 Rovers FC"; mobile league names are shorter than desktop). Not code copy; left.
- The confirmation view text ("Account created", "We have sent an approval request…") matches `club-confirmation-1280`; it is stand-in wording from a harness, as the round D report says.

## 6. Screenshots opened and compared

Opened: `verify-link-invalid-1280`; `club-load-error-1280`; `club-confirmation-1280`; `club-loaded-390` (singly, against the Figma mobile frame before and after); a contact sheet of `club-loaded`, `club-joined`, `club-join-failed`, `club-joining`, `club-search-focused`, `club-verify-needed`, `club-load-more-loading` at 1280 and 390 plus `club-confirmation-390` (all show grey tiles, none a logo image; the 390 ones show the 90px bar with the lockup); `guardian-reinstatement-expired-1280` and `-390`; `guardian-confirm-link-expired-1280`; `guardian-team-link-dead-1280`; and the lower halves of `guardian-card-verification-1280`, `guardian-card-verified-1280`, `guardian-confirm-link-expired-1280`, `guardian-confirm-link-declined-1280` (checkbox state). Figma frames I looked at after editing: `5645:8023`, `5645:8141`, `5533:7264`, `5533:7306`, and the checkbox panels `7701:147481` and `5531:7730`.

Not opened: any `verify-prompt-*` or other `verify-*` screenshot. The prompt-frame and Verify copy sync was against the code strings, not screenshots (except `verify-link-invalid-1280`).

## 7. Not matched or not checked

- **Item 4 (signup shell rings and headline) is not done.** The 1280 screenshots on `main` still show the pre-Prompt-1 shell. Frames, from the name search: desktop `5108:6626` Age Gate (right-hand headline is Inter Semi Bold 34, ring layers `5110:6626` to `5110:6629`), `5108:6627` Guardian Details, `5464:7077` Age Gate below minimum age (same four rings; not named in the brief); mobile `5539:7264`, `5539:7314`, `5539:7354` have no ring layers.
- **Item 6 (Change Guardian Email approved, closed, load error, sending, and select focused or chosen) is not done.** `docs/screens/web-round-d/` has `change-email-select-*` shots but none for those four states. I did not compare the select states with `5498:7164` / `5501:8536`.
- Frame 12: not compared with its code screenshot; rows, wording and card contents may change. The `[COPY PENDING LEGAL REVIEW]` tag question is open. Frames `5533:7264` / `5533:7306` keep their 844 / 913px heights.
- Checkbox: radius, border width, tick colour and tick shape are my reading, not Prompt 1's. The checked frames use the old panel text and "I consent" state otherwise. The Approval On Hold confirm frames (`6748:29330`, `6748:29450`) were not in the list and still have the old box.
- Mobile Club Picker top bar: the 90px height and x 40 position are read from `club-loaded-390`, not measured. No 320 frames compared. The "No clubs available yet" frames (`5784:8818`, `5784:8848`) are outside the list and still show letter tiles and, on mobile, the green dot.
- The desktop Club Picker frames draw a header bar the 1280 screenshots do not show (the screenshots mostly crop it). Not changed.
- The other mobile Verify frames (`5531:7264`, `5531:7284`) had no copy difference but were not compared with a 390 screenshot.
- Team approval, withdrawal and reinstatement frames were used only as the visual reference for frame 12; not compared with their own screenshots.
- Nothing was run in a browser; no real device.

## 8. Decision Log and register

- Decision Log #699: recorded in the register and status log, as for #698; the Build Plan docx has no #699 row. **Prompt 1 may also claim #699 and Section 276; whichever merges second renumbers.**
- Register: `docs/build-register.md` Section 276. Status line added to `docs/project-status-log.md`.
- No earlier Decision Log entry is resolved or superseded, so no forward pointer. The round D report's open item "frame 12 left as no matching page" (#698) is addressed in Figma only, pending Prompt 1's screenshot.

## 9. Founder checks after the merge (on staging)

These need Prompt 1 on staging and are about the code, not this PR: an old approval link on a phone shows the "can't be used" page with no form; a fresh link shows the form with a green checkbox when ticked; Age Gate on a laptop keeps the rings in the corner. For this PR, open frames `5533:7264` and `5533:7306` and the mobile Club Picker frames, and say whether frame 12 should keep the three "What to do next" rows.
