# TRN-4O3: staff password recovery, admin screens (report)

Agent: figma-to-code. Admin app only. Branch `claude/elegant-curie-v29s1r`, from `origin/main` `71393f7` (TRN-4O1 and TRN-4O2 both merged). Decision Log #875, register B-465, Section 416. Built from `docs/trn-4o1-report.md`, `docs/trn-4o2-report.md` and the frames (Roles `8058:248186`, `8058:248291`, `8058:248509`, `8058:248728`; sign-in style `8061:248744` to `8061:248859`; narrow ids in the register).

## What changed

- `api/adminStaff.ts`: `sendPasswordReset?` on `StaffActionsAllowed`; `sendStaffPasswordReset(id)` (POST); `staffErrorCode(err)`.
- `api/adminAuth.ts`: `resetAdminPassword(token, newPassword)`: `POST /admin/auth/reset-password` with `auth: false` (no bearer, no 401 refresh-replay) and `credentials: "omit"`.
- `pages/settings/SettingsRolesPage.tsx`, `SendResetLinkDialog.tsx`, `passwordReset.css`: the row action, the confirm dialog, the result line, and narrow cards at 640px and below.
- `pages/ResetPasswordPage.tsx` and `.css`; route `/reset-password` in `app/routes.tsx`, beside `/login`, outside `RequireAdminAuth`.
- No change to `render.yaml`, two-factor, or the sign-in page (no Forgot password link).

## Behaviour

- Row action: shown only when `row.actionsAllowed.sendPasswordReset === true` (an absent hint hides it; the caller's own row and removed rows never show it). Send, Cancel, close and Escape are all inert while sending, and a ref stops a second call, so a double click sends once (spec: three clicks, one request). The page reads only the status code; no link, token or password is shown, stored or logged.
- Results (above the table, the Roles list's own line style): sent; could not send (503, or no answer); refused (409 `staff_account_not_active`, the frame's "suspended" line). Any other refusal (403, 404, 409 own account, 429) shows the API's own message in the same alert style, because the frames draw only three results.
- `/reset-password`: the token is read once into memory and the address is replaced at once (`replace: true`, query and hash cleared), so it is not in history. Checked in a real browser: after load the URL is `/reset-password` and history length is 2 (blank page plus the one replaced entry). Rules and wording are Change Password's (8 characters, "don’t match"). Errors sit under the field (the frame's style). Submitting shows "Updating…" and disables the fields. Success shows the sentence and a Sign in link to `/login`.
- Link not valid is one state, identical in markup (spec compares the HTML) for: no token, 401, 403, 404, 410. A 400 (password rejected, token not used up), a 429, and a network or server fault keep the form.
- Signed out: the route is outside the guard. Specs run it through the real route tree and real auth provider with the start-up refresh answering 401, and a signed-out deep link (`/moderation`) still goes to `/login`.
- Referrer: both admin static sites already send `Referrer-Policy: no-referrer` on `/*` (`render.yaml`, staging and production), so the page is covered by the site-wide policy; a per-path rule is not needed and none was added.
- CSP: no change needed. The page uses no inline style attributes, no new origin and no new asset (the logo is the sign-in page's bundled SVG); the reset call goes to the API origin that `connect-src` already allows. `render.yaml` is untouched.
- Nothing stored: no localStorage or sessionStorage write by this code. In jsdom the Console's own start-up refresh may leave its cross-tab key `sn_admin_refresh_lock` on any page, so that spec checks that nothing the reset handles (token, password, the word "reset") is in any stored key or value. In the real browser run both stores were empty on the reset page.

## Frame against API (the API wins; nothing chosen silently)

1. **Suspended or deactivated.** The refused frame says "suspended"; the API refuses a deactivated account (409 `staff_account_not_active`); the list calls that state Removed. The frame's words are used. (Already open in the TRN-4O2 report, item 1.)
2. **Who may send.** An admin sees the action on editor, moderator and coordinator rows, as frame 2 draws and the API hint says. The brief names only the superadmin. Open as in TRN-4O2 item 2.
3. **Results beyond the three drawn.** 403, 404, 409 (own account) and 429 on the send route have no frame; they show the API's message in the alert style.
4. **429 on the reset route.** The brief says any refusal is Link not valid. A 429 is per IP and says nothing about the token, so the form stays with "Too many attempts. Please wait a few minutes and try again." Change if the founder wants it on Link not valid.
5. **Row layout.** The frames put columns at 230/420/500/590. The code keeps the list's grid, widens the Role column to 160 so "Tournament coordinator" does not wrap, and lets the Actions cell wrap; at 1280 the second button drops to a second line under Remove account. The frames fit one line at 1440.
6. **Narrow Roles frames** are cards (not measured against the TRN-4L3 cards, as TRN-4O2 says). Built as: name, then role, status and two-factor pills on one line, then Edit · Delete, then each button full width at 44px.
7. **Success page.** No heading, as drawn. Invalid link text: heading, the two lines, then Back to sign in, as drawn. Straight apostrophes in the three Roles lines and the invalid heading, as in the frames.

## Specs

All pass: `settings/sendResetLink.test.tsx` (11), `pages/resetPassword.test.tsx` (17), plus the existing `app/routes.test.tsx`, the whole `pages/settings` folder and `api/actionLogKinds.test.ts` (209 tests in the 11 files run together). `tsc --noEmit` for `apps/admin` is clean. ESLint on the touched files is clean. No database, API or e2e run.

## Screenshots (outside the repository)

Real Chromium via Playwright against the Vite dev server with the API stubbed at the network layer, at 320, 360, 390, 820 and 1280 wide. Directory `/tmp/claude-0/s/690215440778/scratchpad/shots/` (this session's scratchpad; not in the repository). Files: `reset-default|error|invalid|success-<w>.png`, `roles-list|dialog|sending|sent|fail|refused-<w>.png`. Document width equals viewport width (no horizontal scroll) on the reset page and the Roles list at all five widths. The dev server has no response headers, so the Referrer-Policy and CSP are checked from `render.yaml`, not in the browser.

## Looks wrong, not fixed

- At 320 the shell's top bar overlaps: "Log Out" sits over the wordmark. Existing shell, not touched.
- The narrow Roles list has no "Name / Role / Status" labels once the header row is dropped; the pills carry the words, as in the frames.
