# Figma: sign-in and setup flows, round A (auth form primitives)

Decision Log #669, register Section 243, branch `figma/auth-round-a`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Values follow `apps/web/src/styles/authForm.css` (code PR #1040, Decision Log #667).

## Frames restyled in place (ids unchanged)

- Login `407:844`, `1625:2303`
- Register `407:1051`, `1625:2333`
- Forgot Password `409:1264`, `1625:2375`; Link Sent `5474:7077`, `5474:8375`
- Reset Password `409:1463`, `1625:2404`; Success `5776:8405`, `5777:8479`
- Create Profile `1498:2303`, `1629:2449`; Flagged `6672:29235`, `6672:29251`
- Username Review 01 to 10, both sizes (the twenty `6956:*` frames `6956:44130` to `6956:46409`)
- Age Gate `5108:6626`, `5539:7264`; Below Minimum Age `5464:7077`, `5539:7314`; Guardian Details `5108:6627`, `5539:7354`
- Inactive Account `1662:2782`, `5780:8679`; Delete (Confirm) `6217:14677`, `6215:14657`
- Illustration Pane `6956:44590`: not touched.

## New frame

- "Auth form primitives" `7578:115694`, above Login desktop, with NOTE `7578:115754`.

## What changed

- Fields 48 high, radius 8, surface fill, 1px `color/icon/inactive`; text areas keep their height; flagged fields keep the alert border.
- Primary buttons 48, radius 8, navy, `color/text/on-navy`, `elevation/card` (the code uses elevation 1). The green Continue, Send approval request and Activate buttons are now navy. Outline buttons are transparent with the token border.
- Titles Montserrat 600, 32 desktop and 26 mobile; subtitles Inter 16/24; field labels 600 14.
- "Forgot Password?", footer links, "Back to log in" and the Terms and Privacy links are green. The Login checkbox is 20px; on mobile its row is 44 and the box is left of the label.
- Mobile text links are 44-high text boxes.
- The two 11px "[COPY PENDING LEGAL REVIEW]" tags are 12px, wording unchanged. On mobile Age Gate the tag moved above the eyebrow, where it was clipped.
- Several mobile titles and the Inactive Account desktop buttons were repositioned after resizing.
- Frames that changed height are mostly mobile. Desktop two-column frames kept their size.

## Checks (46 screen frames plus the new one)

No visible text under 12px outside the top-bar logo, no field or button other than 48, no tint-filled field, no raw indigo fill, no overlapping text, no text outside its frame, and no grown frame overlapping another frame.

Standing check: hash 1857274486 before and after. Top-level nodes 2347 before, 2348 after (the new frame). Queue content `5794:8710` is 1100x620. Nothing archived or deleted.

## Not matched or not done

- The roughly 6.7px "Soccernity" text in the top-bar logo is the logo lockup and was left.
- The 10.7px calendar weekday letters are in a calendar that is already hidden and archived (`5379:6190`), so nothing visible needed changing.
- Register has no checkbox; the only checkbox drawn is on Login.
- No stale Design Note or W0 note quoting 65px fields, filled inputs, indigo or a green hover was found by text search. No note was edited.
- The guardian-flow "Back" link and footer links are green, as in code; hover underlines are not drawn.
- Hover, focus and disabled input states are drawn only on the primitives frame. The focus ring there is faint, as the 12% tint is.
- Panel width, side padding, field gap and vertical centring were not re-laid out to the code; existing positions were kept and shifted.
- Desktop frames now have more empty space below the shorter forms.
- Screenshots were checked for a sample of frames, not all twenty Username Review frames.
