# Figma: core auth frames, previous colours restored and polish kept

Decision Log #678, register Section 252, branch `figma/auth-core-restore`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Source of truth: the code on `main` after PR #1049 (`docs/web-auth-core-restore-report.md`), its stylesheets and `docs/screens/auth-core/`. The brief points to "the Step 2 list of Prompt 1". That list was not in the brief as received, so the colour summary in the Figma brief and the shipped stylesheets were used.

All frames were edited in place, so their ids are unchanged. Nothing was archived or deleted. The empty "Spacing" rectangles in the Login, Forgot, Reset, Register and Create Profile columns are now hidden.

## Colour restored

| Frames | Restored |
|---|---|
| Login `407:844`, `1625:2303` | Fields filled with `brand/green-tint`, no border. Checkbox 25. Button navy, links green (already so). |
| Forgot `409:1264`, `1625:2375`; Reset `409:1463`, `1625:2404` | Fields filled with navy at 5%, no visible border. |
| Link Sent `5474:7077`, `5474:8375`; Success `5776:8405`, `5777:8479` | No colour change needed. |
| Age Gate `5108:6626`, `5539:7264` | Continue button green with `color/text/on-green`, no shadow. Footer text primary, "Log in." navy and underlined. |
| Guardian Details `5108:6627`, `5539:7354` | Send approval request button green, no shadow. "Back" navy and underlined. |
| Below Minimum Age `5464:7077`, `5539:7314` | Button stays navy; token border, no shadow. Footer navy and underlined. |
| Register `407:1051`, `1625:2333` | Terms, Privacy Policy and "Log in" navy and underlined. White bordered fields and navy button already so. |
| Create Profile `1498:2303`, `1629:2449`; Flagged `6672:29235`, `6672:29251` | No colour change needed. |
| Username Review `6956:44130` to `6956:46409` (twenty frames) | Message box filled with `brand/green-tint`, no border. Buttons have no shadow. |
| Inactive Account `1662:2782`, `5780:8679` | Activate button green. Delete button on a surface fill with the token border. |
| Delete (Confirm) `6217:14677`, `6215:14657` | Cancel on a surface fill; no button shadows. |

No new colour. The one unbound paint is navy at 5% opacity, following the standing note on bound paints with fractional opacity.

## Layout and polish

- Desktop Login, Forgot, Link Sent, Reset and Success: 440 column, centred vertically beside the right-hand panel. Title to subtitle 12 (Login) or 16, then 32 to the form and 32 to the footer.
- Desktop Register, Create Profile and the ten Username Review frames: the column starts 64 below the top bar. **This differs from the brief's "vertically centred": the shipped signup pages are top-aligned.**
- Age Gate, Below Minimum Age and Guardian Details: headings narrowed to 440; the footer link now follows the form by 32. These frames have a logo in the panel instead of a top bar, so their top position was left.
- Inactive Account and Delete (Confirm) desktop: 440 column, centred below the top bar.
- Field gap 20 and label gap 8 on the desktop forms; labels that were 16 are now 600 14.
- Username Review buttons that were 45 or 51 high are now 48 with radius 8.
- Reset Success desktop: the button sat 273 below its own form frame; it is back under the text.
- Inactive Account desktop: hard line breaks inside the body sentence were removed so it wraps at 440. The words are unchanged.
- Right-hand panels were not changed.

## "Auth form primitives" `7578:115694`

Shows the three field styles (Login, Forgot and Reset, signup) with their focus states, error and disabled; navy, Login hover, green, secondary and disabled buttons; green and navy links; the 25 checkbox; both error banners. Seven rows were added inside the frame. Fields have no hover change in code, so no field hover is drawn. The frame grew to 1440x1677 and moved up to y -32699 to stay clear of the Login frame; it still sits over the background band `1870:2741`, as before.

## Checks

- 47 frames: no visible text under 12px (top-bar logo excluded), no overlapping text, no text outside its frame.
- Standing hash 1857274486 before and after. Queue content `5794:8710` is 1100x620.
- Top-level count: 2497 at the start, 2536 at the end. **This pass added no top-level node.** The 39 extra nodes all have the `7590:` id prefix and are Grassroots frames made at the same time by another session (PR #1050).
- Screenshots were looked at for a sample of frames, not all twenty Username Review frames.

## Not matched

- Copy differs from the code and was not changed. Examples: Forgot Password reads "Forgot your password?", "Send reset link" and "Back to log in" in Figma, and "Forgot Password", "Verify!" and "Return to Login!" in the app.
- Frame backgrounds are still `brand/off-white` on the two-column frames; the screenshots of the app are white.
- The app draws Forgot and Reset as an inset card with a soft shadow; the frames are full bleed.
- Create Profile frames have no cover photo row and no "Choose a picture" button.
- Login mobile keeps "Forgot Password?" beside the checkbox; the app puts it on the password label row.
- Mobile frames were not re-laid out.
- Figma has no hover or pressed state on the screen frames; states are on the primitives frame only.
