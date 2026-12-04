# Figma: Round D (Verify Email, Club Picker, signup shell check, guardian leftovers)

Decision Log #698, register Section 275. Branch: the harness branch `claude/zealous-feynman-dwog09` (the brief named `figma/web-round-d`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, copy, legal text or colour was changed. Every `[COPY PENDING LEGAL REVIEW]` tag is left as it was. PR opened, not merged.

This is the Figma half of Round D. The code half is Decision Log #697 / register Section 274 / `docs/web-round-d-report.md` (PR #1081).

## 0. What was matched to what

I started before PR #1081 was on `main`, so I read its screenshots and report from the PR branch `claude/vigilant-planck-ruic74` (`git archive` of `docs/screens/web-round-d/` and `docs/web-round-d-report.md`) and used them as the source of truth. #1081 has since merged and this branch is merged up to `main` (`86011f38`); the same files are now in `docs/screens/web-round-d/`. I did not re-open the screenshots after the merge, and I did not check whether #1081 changed between my read and the merge. Anything I say matches a screenshot, I opened that screenshot (singly or on a contact sheet); section 6 names which. Where a frame and a screenshot differed, the screenshot won.

Brief-vs-code differences I followed from the code report:

- No "resend cooldown" state exists in code, so no frame for it. The prompt page has "sending" (link disabled while the request is in flight) and "resend error"; both got frames.
- The Club Picker confirmation view is unreachable in the app today (no caller passes `confirmationMessage`); its screenshot comes from a temporary harness with stand-in wording. I drew it from that screenshot and say so here.
- No code page renders "approval link unusable" (frame 12). Left alone (section 5).

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| Top-level count | 2830 | 2868 (38 new frames; nothing else added at top level) |
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |

Text audit over the 34 restyled frames and the 38 new frames (visible text only; hidden layers, anything under an `ARCHIVED` ancestor, and the contents of component instances such as the navigation bar ignored): no text under 12px, no text outside its frame, no overlapping text. Scripted, so it does not catch text that is merely too close or too faint.

## 2. Frames restyled in place (ids unchanged)

Method: the frames were already auto-layout, so the restyle is property edits on the existing nodes. Values follow `VerifyEmail.css` / `ClubPickerStep.css` from #697 (read from the PR branch): 440 column centred (342 on mobile), 28 gap, 88 icon circle (72 mobile), Montserrat 600 title 32/40 (26/32 mobile, -1% tracking), Inter 16/24 subtitle 8 under the title, cards radius 12 with 24 padding (20 mobile) and 16 gap, rows with a 24 badge and a 14 gap, row title 16/24 Inter 600, body 14/21, buttons 48 tall (52 stacked on mobile) radius 8 with the `color/border/field` variable (navy 60%) on the outline buttons, resend link Inter 600 14/20 with a 2px green underline.

Verify Email (desktop and mobile, signed-in header where the screenshots show one):

- Desktop: `5143:6635` (verifying, centred card with 40/24 padding), `5143:6648` (verified), `5143:6661` (link invalid or expired), `5143:6674` (missing token).
- Mobile: `5531:7264`, `5531:7284`, `5531:7356`, `5531:7412`.
- Prompt page, found by name "Verify Email — Prompt": desktop `6750:29378` (default), `6750:29429` (link resent), `6750:29480` (rate limited); mobile `6750:29531`, `6750:29582`, `6750:29633`. These keep the logo-only bar (the screenshots show a logo-only bar on the prompt).
- `5150:6633` (design notes) untouched, as asked.

Club Picker (heading Montserrat 600 32/40, search 48 with radius 8 and the field border variable, 16px placeholder bound to `color/text/secondary`, club name 16/24, secondary and members 14/21, Join 40 tall radius 8 and 112 wide (full width stacked on mobile), a 16px check beside "Joined", Load more 48, Continue/Skip 48 at 316 wide (52 full width on mobile), inline error 14/20 with a 3px bar bound to `semantic/alert`):

- Desktop: `5146:6635`, `5146:6648`, `5146:6661`, `5146:6674`, `5146:6687`.
- Mobile: `5645:8023`, `5645:8082`, `5645:8141`, `5646:8023`, `5646:8044`.
- The mobile join-failed error text had a different layer name and was missed on the first pass; fixed (wrapper `7699:146824`).

Signed-in navigation bar on the minor's own guardian frames and Change Guardian Email (header 4 and its mobile variant, as the Leaderboard frames draw it): "Guardian Consent — 5" `5108:6630` / `5531:7461`; "6" `5108:6631` / `5531:7544`; "9" `5491:8241` / `5501:8453`; "10" `5488:7248` / `5501:8342`; "11" Change Guardian Email `5498:7164` / `5501:8536`. Nothing else on those frames changed.

Note on "as Home and Leaderboard draw it": the two do not draw the same bar. Home uses the signed-out header (Login button); Leaderboard uses the signed-in one (chat icon and avatar). I used the signed-in one (header 4, avatar with photo). The Verify frames use the "initials" variant because the screenshots show initials.

## 3. Archived layers (hidden, never deleted)

Each archived layer sits in a frame named `ARCHIVED Top Bar — logo-only header (before Round D)` inside its own frame, hidden, moved to y + height + 400. New navigation instance → archive frame:

| Frame | New bar | Archive |
| --- | --- | --- |
| `5108:6630` | `7688:145655` | `7688:145765` |
| `5108:6631` | `7688:145766` | `7688:145876` |
| `5491:8241` | `7688:145877` | `7688:145987` |
| `5488:7248` | `7688:145988` | `7688:146098` |
| `5498:7164` | `7688:146099` | `7688:146209` |
| `5531:7461` | `7688:146210` | `7688:146231` |
| `5531:7544` | `7688:146232` | `7688:146253` |
| `5501:8453` | `7688:146254` | `7688:146275` |
| `5501:8342` | `7688:146276` | `7688:146297` |
| `5501:8536` | `7688:146298` | `7688:146319` |
| `5143:6648` | `7692:146300` | `7692:146411` |
| `5143:6661` | `7692:146412` | `7692:146523` |
| `5143:6635` | `7693:146520` | `7693:146631` |
| `5143:6674` | `7693:146632` | `7693:146743` |
| `5531:7264` | `7693:146744` | `7693:146766` |
| `5531:7284` | `7693:146767` | `7693:146789` |
| `5531:7356` | `7693:146790` | `7693:146812` |
| `5531:7412` | `7693:146813` | `7693:146835` |

No top-level frame was archived or deleted.

## 4. New frames (38, all top level)

Each follows the screenshot named. Clones were taken from the restyled frames so the look matches.

Verify Email prompt (clones of the restyled prompt frames):
- Sending, desktop `7694:146824`, mobile `7694:146874` — `verify-prompt-sending-1280/390` (link in the secondary colour with a quiet underline, no status line).
- Resend error, desktop `7694:146975`, mobile `7694:146924` — `verify-prompt-resend-error-1280/390` ("Couldn't send that just now. Please try again shortly.").

Club Picker (clones of the restyled frames):
- Search focused `7699:146826` / mobile `7699:146894` — `club-search-focused-*` (navy 2px ring at offset 2 plus a green-tint halo).
- Load error `7699:146955` / `7699:147024` — `club-load-error-*`.
- Verify email needed `7699:147086` / `7699:147155` — `club-verify-needed-*` ("What to do" takes the link style).
- Joining `7699:147217` / `7699:147283` — `club-joining-*`.
- Confirmation view `7699:147342` / `7699:147411` — `club-confirmation-*` (stand-in wording from the harness; the screenshot shows no top bar, the frame keeps the bar).

Guardian consent confirm page (clones of "Guardian Consent — 4 Web Consent Confirmation"):
- Card verification `7701:146824` / `7701:146962` — `guardian-card-verification-1280/390`.
- Card verified `7701:147100` / `7701:147234` — `guardian-card-verified-1280/390`.
- Link expired on submit `7701:147368` / `7701:147502` — `guardian-confirm-link-expired-*`.
- Link declined on submit `7701:147636` / `7701:147770` — `guardian-confirm-link-declined-*`.

Guardian clip page (built from scratch, logo-only bar, 760 column, buttons 48 / 52 stacked):
- Ask `7703:146824` / `7703:146847`; Allowed `7703:146870` / `7703:146886`; Already approved `7703:146902` / `7703:146924`; Link not valid `7703:146946` / `7703:146960`; Request expired `7703:146974` / `7703:146996` — `guardian-clip-ask|allowed|already-approved|link-error|expired-1280`.

Minor's guardian status page (signed-in header):
- Loading `7703:147018` / `7703:147133`; Load error `7703:147159` / `7703:147273` — `guardian-consent-loading-1280`, `guardian-consent-load-error-1280`.

Change Guardian Email:
- Relationship not chosen (field error) `7703:147298` / `7703:147454` — `change-email-select-error-1280/390`.

## 5. Round B leftovers

- **Signed-in navigation bar:** done (section 2).
- **Change Guardian Email select:** the existing frames already draw the select with a chevron, 48 tall, radius 8, like the signup select. Compared against `change-email-select-error-390` and `change-email-select-closed-1280` (the second crop was poor); no change needed. Focused, chosen and disabled variants, and the open list, are not drawn.
- **Capture-only states.** Had no frame, now do: confirm-page loading → the status page (see section 4 note below), load error, card verification, card verified, clip pages (ask, allowed, already approved, link not valid, expired), confirm-link expired and declined. Already had frames, so nothing added: the team approval set (ask, loading, approved, declined = `team-cancelled`, expired/used = `team-link-dead`, could not load) and the reinstatement set (reinstated, link expired, window closed). Not built because no screenshot exists: Change Guardian Email approved, closed, load error and sending (the code report lists only the select states). Not built, screenshot exists: `guardian-confirm-link-malformed` (a differently worded page, not just an error line).
- **Frame 12 (`5533:7264`, mobile `5533:7306`):** "no matching page". Per the Dev report (section 6, D.3) no code page renders it; a bad or used link shows the full consent form with one inline line only after the guardian presses a button. Not archived. The closest whole-page state is the reinstatement "This link can't be used" page, which is a different link. I added the two inline-error confirm frames above instead. Your call on frame 12.
- **PR #1068 network-failure frames** `7626:154688`, `7626:154716`: untouched.

The note on the status-page frames: the `guardian-consent-loading|load-error` screenshots are the minor's own status page (signed-in header, nothing else), so the frames are named "Guardian Consent — Status Page — …".

## 6. Screenshots opened and compared

Opened (singly or on a contact sheet): `verify-verified-1280`, `verify-verifying-1280`, `verify-link-invalid-390`, `verify-link-invalid-1280`, `verify-missing-token-1280`, `verify-verified-pending-consent-1280`, `verify-prompt-default|sending|resent|resend-error|resend-limited-1280`; `club-loaded|joined|join-failed|no-match|load-more-loading|confirmation|search-focused|load-error|verify-needed|joining|empty-catalogue-1280`, and at 390 `club-loaded`, `club-join-failed`, `club-search-focused`, `club-confirmation`, `club-joining`, `club-verify-needed`; `guardian-consent-loading|consent-load-error|card-verification|card-verified-1280`; `guardian-clip-ask|allowed|already-approved|link-error|expired-1280`; `guardian-confirm-link-declined|expired|malformed-1280`; `change-email-select-closed-1280` (poor crop), `change-email-select-error-390`; `shell-register|age-gate|guardian-details-1280`. I also read `VerifyEmail.css` and the Dev report from the PR branch for exact values.

## 7. Signup shell check (no fixes in this PR)

Compared Register `407:1051`, Age Gate `5108:6626`, Guardian Details `5108:6627` with the 1280 screenshots:

- Decorative rings: the code draws full concentric circles centred low in the navy pane behind the paragraph; the frames draw arcs entering from the lower right. Position differs on Age Gate and Guardian Details.
- Right-pane heading wraps to two lines in code ("Built for players of / every age.") because its text column is narrower; the frame draws it on one line. Paragraph start differs by a few pixels.
- Register illustration is cropped differently (the code shows the goal and keeper at a different scale inside the pane).
- Frames carry a `[COPY PENDING LEGAL REVIEW]` chip and small-print tags that the screenshots do not show (expected; the tags are the Figma-side marker). Sample values differ (date of birth, password dots).
- Left panel controls, titles and the mobile layout were not compared at 390 or 320.

## 8. Not matched or not checked

- Mobile frames were mostly not compared against a screenshot. Only `verify-link-invalid-390` and the six Club Picker 390 shots were opened. The other mobile Verify, clip, confirm and status screenshots were not.
- No 320 frames exist or were compared.
- Verify icons: the check and "!" in the icon circles are the existing vector marks, re-centred, not the bold glyph the code draws. The signed-in header shows "AC" initials and a "Search" label (component content) where the code shows "TA" and "Search Soccernity"; the soft shadow under the bar in the code is not drawn.
- `verify-verified-pending-consent` has no restyled frame: the existing "Verify Email — Guardian approval pending" frames (`7111:68249`, `7114:68249` and mobile pairs) were outside the list and were not compared.
- Club Picker: the "No clubs available yet" frames (`5784:8818`, `5784:8848`) were outside the list and not restyled. The mobile top bar still draws the green dot placeholder, not the logo (pre-existing). Mobile club-name ellipsis follows the screenshot. The search focus ring is an approximation of "navy 2px, offset 2, green-tint halo". Entrance motion and hover states are not drawn.
- Confirm-page clones (card verification, verified, expired, declined) keep frame 4's checkbox and "I consent" state; the screenshots show different states in places (for example a checked box with an enabled button on the expired page). Card verification and verified use a lighter "I consent" to show disabled. Card body copy was typed from the screenshot, not copied from source.
- Clip page frames: paragraph size (14/21) and spacing are read off the screenshot, not measured in the browser. Mobile top padding is 20 under the bar; not compared with a 390 screenshot.
- Status-page loading omits the thin green route-progress line at the top of the screenshot (app chrome); the spinner is 32px, approximate.
- The "OPEN DECISION" note inside the invalid, missing-token and prompt cards, and the design-notes frames, are kept; the code does not show them.
- Team approval and reinstatement frames were not compared with their screenshots and were not restyled.
- The Change Guardian Email results (approved, closed, load error, sending) and the confirm-link malformed page have no frame (section 5). The select's open list, focused, chosen and disabled variants are not drawn.
- Contrast was not recomputed for new frames; they use the existing variables, and the Dev report holds the ratios.

## 9. Decision Log and register

Decision Log #698 and register Section 275 (this PR). Prompt 1 took #697 and Section 274 and has merged; #698 and Section 275 were free on `main` (`86011f38`) when this PR was written. A parallel PR could still take them. No earlier Decision Log entry is resolved or superseded by this one, so no forward pointer was added. The Build Plan docx has no #698 row.

Founder checks after the merge (staging) are unchanged from the brief; frames to look at first: `5146:6661` and `7699:146894` (Club Picker mobile), `5498:7164` (Change Guardian Email with the navigation bar), and `7701:146824` (card verification).
