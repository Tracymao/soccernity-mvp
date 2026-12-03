# Figma: core auth frames follow the premium round

Decision Log #683, register Section 259, branch `figma/auth-premium-round`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changes.

Source of truth: `apps/web` on `main` (`6d66de5`, #680) and `docs/screens/auth-premium/`. Existing frames restyled in place; nothing deleted.

The brief referred to "Prompt 1" sections 1, 2, 1c and 1d, which were not supplied. The shipped code, `docs/web-auth-premium-report.md` and the screenshots were used for them.

## Variable

`color/border/field` (`VariableID:7601:131678`, collection Soccernity Theme, scope stroke): brand/navy 60% mixed with white, as `--auth-border` in code. Light and Dark are the same because the code has one value. The variable count of the collection is now 18.

## Changes

- **Field borders:** 1px `color/border/field` on 80 field, select and cover-preview boxes, across the core frames and the twenty Username Review frames. Checkbox 24 with the same border. Flagged Bio and Preferred Club: 2px `semantic/alert` and a navy alert icon in the message line.
- **Links:** navy Inter 600, 2px green underline, offset 4: Login, Register, age pages, Guardian "Back" and the Forgot, Reset, Link Sent and Success footers.
- **Buttons:** `elevation/card` added to 28 buttons that had no shadow.
- **Card** (Forgot, Link Sent, Reset, Success): radius 16, `elevation/card`; mobile content padding 24 (278 wide). Replaces the radius 12 and 58px shadow recorded in #681.
- **Copy:** Forgot form: "Forgot your password?", "Enter the email address for your account and we'll send you a link to reset your password.", "Send reset link". Reset button "Reset password". All four card footers "Back to log in". Link Sent keeps its heading and subtitle, as the code does.
- **Login subtitle:** now "Enter your email address and password to log in to Soccernity." (an older mismatch found while comparing).
- **Titles:** 8 under the title and 32 under the subtitle on Login, Register, the card pages and Create Profile desktop. Login and Register mobile titles are left-aligned.
- **Create Profile:** choose buttons 48 with a 20 add-image icon, 600 16; cover preview 440x106 (desktop), 350x86 (mobile); mobile avatar 96 and full-width buttons. Desktop frame 1463 to 1571 high; mobile 1629 to 1593.
- **Inactive and delete confirm (desktop):** the two buttons are 184 wide, 12 apart.
- **"Auth form primitives" `7578:115694`:** fields (rest, hover, focus with halo, invalid, disabled), links (rest, hover, focus), buttons (rest, hover, pressed, loading, disabled), checkbox (rest, checked, disabled), card, picture and cover controls (empty; Replace with Remove at rest, hover, focus). Frame is now 2732 high and moved up to stay clear of Login.

## Judgement calls (veto-able)

- Field hover has no variable of its own: `brand/navy` at 80% stroke opacity.
- Hover elevation uses `elevation/menu`, which has the same values as code elevation 2.
- Remove appears only on the primitives frame: the Create Profile frames show the empty state.

## Checks

- Standing hash 1857274486 and top-level count 2620 before and after. Queue content `5794:8710` 1100x620. No top-level frame added.
- 47 frames: no visible text under 12px (logo lockup excepted), no overlapping text, no text outside its frame.
- Top-level overlaps, both older than this pass: `NOTE — B-006 mobile` over Create Profile mobile (the frame got shorter), and rectangle `1870:2741` behind the primitives frame.

## Screenshot comparison

Compared by eye with these captures in `docs/screens/auth-premium/`: `login-1280`, `login-390`, `register-390`, `forgot-password-1280` and `-390`, `reset-password-390`, `link-sent-390`, `reset-success-390`, `create-profile-390`, `create-profile-flagged-1280` and `-390`, `create-profile-images-chosen-1280`, `guardian-details-1280`, `delete-confirm-1280`, `username-review-form-390`. The other frames were screenshotted in Figma and looked over, without opening their capture.

## Not matched or not checked

- **Username Review:** field borders and button shadows only. The frames keep the off-white background and do not show the picture, cover and other form sections. Three of the twenty were looked at. The desktop flagged frame `6672:29251` was not screenshotted.
- **Mobile spacing** on Login and Register: the footer link sits much lower than in the app, and the Login button a little lower. Register mobile terms text and footer are centred; the app left-aligns them.
- Age pages and Guardian Details title spacing under the eyebrow was left as drawn.
- No frame for `continue-error-*.png` or for Create Profile with images chosen.
- `[COPY PENDING LEGAL REVIEW]` tags kept as they were.
