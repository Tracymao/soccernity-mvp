# Figma web Settings pass S1-B: shell, Account, Deactivate and Delete account (Decision Log #726, register Section 299)

Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed.
Figma only, no merge. The branch the harness gave this session is `claude/vigilant-heisenberg-xxu614`; the brief names `figma/web-settings-account`. The harness rule won and the PR is from the harness branch (see "Not matched or not checked").

## 0. How this was done, and the main limit

- The Dev half (the code restyle that goes with this pass) had **not landed on `origin/main`** when I started or when I re-checked at the end (`git ls-tree origin/main docs/screens/web-settings-account` returns nothing; `main` was `7566412`). So every frame was drawn from the **code as it is on `main`** plus the **values given in the brief**. The brief's values are not yet in the code CSS. No Dev screenshot was opened, so **no frame is claimed to match a code screenshot**. The claim is: "drawn to the brief's values, with the strings of the shipped code".
- Method: old content of a frame is moved into a hidden layer named `ARCHIVED — …` at y + height + 400, and the new content is built beside it in the same frame, so frame ids stay. Nothing was deleted. Every colour and radius is a bound `Soccernity Theme` / `Soccernity Spacing & Radius` variable. No new hue or hex.
- Code read for strings and structure: `apps/web/src/pages/settings/` (`SettingsLayout`, `settingsSections`, `SettingsMenuPage`, `SettingsLandingPage`, `AccountOverviewPage`, `DeactivateAccountPage`, `DeleteAccountPage`, `ChangePasswordPage` + css, `AccountInformationPage`, `ChangeEmailPage`, `EmailChange.css`, `ClubRepresentationPage` + css), `pages/account/accountActions.css`, `pages/email-change/EmailChangeConfirmPage.tsx`, `pages/profile/EditProfileModal.tsx` (Manage Account panel).

## 1. Frames restyled (ids)

Shell and navigation
- Settings rail row component set `2906:7170` (rows 56 tall, radius 12, active row navy 600 on green-tint-12 with a 3px green bar on the left, hover/inactive variants without the bar). Instances were resized to 56 and re-fitted.
- "Settings Shell" component set `6339:16094`, variants `6324:15401`, `6326:138`, `6326:256`, `6326:374`, `6326:492`, `6326:19`.
- "Settings Back Bar — Mobile" `6348:16292`, "Settings — Menu — Mobile" `6289:15068`, "Settings — Overview" `6295:15068` and mobile `6297:15173`.

Account
- "Settings — Account" `2905:4798`, mobile `5607:7813`.
- "Settings — Account Information" `6989:49962`, mobile `6989:50344`.
- Email change, desktop: `6989:50158`, `6990:50244`, `6990:50433`, `6990:50619`, `6990:50805`, `6990:50994`, `6990:51182`, `6990:51373`, `6990:51556`. Mobile: `6989:50394`, `6990:51740`, `6990:51783`, `6990:51823`, `6990:51863`, `6990:51906`, `6990:51948`, `6990:51993`, `6990:52030`.
- Change Password, desktop: `2924:6870`, `6990:53716` (wrong current password), `6990:53912`, `6990:54110`. Mobile: `5695:8234`, `6990:55679`, `6990:55729`, `6990:55781` (these are the mobile Open / Mismatch / Too short / Success set).
- Club Representation: `5570:7813`, `5570:7887` (rebuilt inside the Settings shell, with the code's strings).

Deactivate and Delete account
- Desktop: `2924:7358` (Deactivate intro), `6213:15640` (Deactivate confirm), `6225:14789` (Delete confirm). Mobile: `5695:8262`, `6213:15617`, `6225:15024`.
- Edit Profile "Manage Account" panel, G5 set (560 wide): `7127:70207` (collapsed), `7127:70241` (Change Password open), `7127:70284` (mismatch), `7127:70330` (success), `7132:70207` (too short), `7127:70375` (Deactivate confirm, G5-7), `7127:70414` (Delete confirm, G5-8), `7127:70453` (password required error).

Drawn to: 560px column for the Deactivate/Delete pages (back link, title, lead, panel, form, buttons side by side from 560 and stacked below); page buttons 48 tall, radius 8; inline buttons 40; fields 48, radius 8, border `color/border/field`; notes and success panels radius 12 on green-tint fill with a 3px green bar; errors navy text with a 3px alert-red bar and a 16px red icon; no red on Delete or Deactivate buttons (navy); Montserrat 600 titles, Inter elsewhere, nothing under 12px; a disabled control is navy text on the grey inactive fill.

## 2. Archived layers and frames (ids)

- Whole frames (already carrying the `ARCHIVED —` name, hidden): `2922:6396` "Settings — Account Info (Confirm Password)" and `5695:8213` "… — Mobile". Both draw the same state as the Confirm Password frames in the Account Information set.
- In every frame in section 1, the replaced content is inside a hidden `ARCHIVED — …` layer in that same frame (one per frame, 87 frames checked, see section 7). The shell right-hand divider line is archived in each of the 6 shell variants listed above, because a 560 column crossed it.
- No node was deleted.

## 3. New frames (all top-level, 29, none under any other frame)

Each is a clone of the matching restyled frame with the state redrawn from the shipped code's branch for it. None follows a Dev screenshot (not available, section 0); each follows the code branch named.

- Deactivate (code: `DeactivateAccountPage`): `7762:168469` Confirm — Saving (disabled button + spinner), `7762:168672` Confirm — Error (red bar), `7762:168879` Done (success panel with check and progress line); mobile `7762:169646`, `7762:169705`, `7762:169768`.
- Delete (code: `DeleteAccountPage`): `7762:169072` Saving, `7762:169264` Error, `7762:169460` Done; mobile `7762:169817`, `7762:169865`, `7762:169917`.
- Change Password (code: `ChangePasswordPage`): `7762:174268` Saving, `7762:174487` Could not change; mobile `7762:174710`, `7762:174782`.
- Club Representation (code: `ClubRepresentationPage`): `7763:155621` Changed selection, `7763:156039` Saved, `7763:156458` Save failed, `7763:156883` No clubs joined, `7763:157269` Load failed; mobile `7763:157697`, `7763:157844`, `7763:157992`, `7763:158146`, `7763:158261`.
- Edit Profile Manage Account (code: `EditProfileModal`): `7763:158882` Change Password — Saving, `7763:158974` Deactivate Account — Saving, `7763:159054` Delete Account — Saving.

## 4. Older-name pairs ("Edit Profile — …" next to "Settings — …")

- "Settings — Account Info (Confirm Password)" (+ Mobile) vs the Account Information Confirm Password frames: same state, so the older pair was archived (`2922:6396`, `5695:8213`), the newer kept and restyled.
- "Edit Profile — Deactivate Account — Confirm (G5-7)" `7127:70375` and "Edit Profile — Delete Account — Confirm (G5-8)" `7127:70414` vs "Settings — Deactivate Account (Confirm)" `6213:15640` and "Settings — Delete Account (Confirm)" `6225:14789`: **different surfaces** (an inline panel inside the Edit Profile dialog, `EditProfileModal`, versus the standalone Settings pages). Both are in the code, so **both are kept** and both restyled. Not archived.
- "Edit Profile — Change Password — Open / Mismatch / Success / Too short (G5-4, G5-5, G5-6, G5-10)" vs "Settings — Change Password" set: same reasoning (modal panel vs Settings page). Both kept.

## 5. "Figma only" (drawn, but the code does not render it)

- The "(no backend field yet)" suffix and any wording with a `[COPY PENDING LEGAL REVIEW]` tag that the code does not carry: removed from the frames and not re-added (the old text sits in the ARCHIVED layers). This was a copy fix, not a frame, so there is no frame id.
- No whole frame in my family was found to draw a state the code never renders, so nothing was archived under this heading except the two frames in section 2.
- Mismatch to note: the Club Representation note is drawn with the green bar (the brief's note style); the shipped code draws it with a dot. Listed in section 8.

## 6. Copy fixes

Every text in the restyled frames was compared against the string constants in the files in section 0 and set to the code string. The per-text "old → new" list was **not kept as a list** during the work (context was reset mid-pass); the old texts are preserved in the hidden `ARCHIVED —` layers of each frame, so each fix can be read there. Known classes of change:
- Deactivate / Delete pages, Change Password, Account Information, email change and Club Representation: lead, helper, error, success and button labels set to the code's strings (for example "Saving…", "Deactivating…", "Submitting…", "Enter your password to confirm.", "New password and confirmation don't match.", "New password must be at least 8 characters.", "Your password has been changed.").
- Edit Profile Manage Account: rows "Password / Deactivate account / Delete account", inline buttons "Change Password / Deactivate / Delete", panel buttons "Save new password", "Confirm deactivation", "Confirm account deletion request", placeholders "Current Password", "New Password", "Confirm New Password", "Enter your password to confirm".
- `[COPY PENDING LEGAL REVIEW]` tags: left as the code has them; tags the code does not have were removed.

## 7. Standing check (Decision Log #404, item 14)

| Check | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids (with `7230:71662` filtered out, joined with no separator, djb2-xor, start 5381) | 1857274486 | **1857274486** |
| Queue `5794:8710` | 1100×620 | **1100×620** |
| Top-level count | 3174 | **3293** |

The count rose by 119. **29 of those are mine** (section 3, all found by id). The other 90 are frames other sessions added to the page while this pass ran (id prefixes 7701, 7703, 7710, 7726, 7761 and others, for example "Guardian Consent — 4 Web Consent Confirmation", "Guardian Clip Approval"). I did not create or touch them. The hash did not move, so none of the first 2027 ids changed or were reordered.

Scripted check on 87 frames/component sets touched (hidden layers and anything under an ARCHIVED layer ignored): **no text under 12px, no text outside its frame, no overlapping text.** (One real defect was found by eye and fixed: the mismatch and too-short Edit Profile frames showed the typed password as plain digits; they now show dots like the other fields.)

## 8. Not matched or not checked

- **No Dev screenshot was available** (`docs/screens/web-settings-account/` is not on `main`, checked again at the end). Nothing was compared against a code screenshot. The values come from the brief, and the strings from the code on `main`. The Dev half will need a pass against its screenshots once they land.
- The active rail row's green bar is drawn on the **left**; the brief does not say which side.
- On mobile the stacked Deactivate/Delete buttons are drawn **primary first**; the brief does not give the order. The mobile frames carry both the "‹ Settings" back bar and the page's own back link; the code's mobile behaviour was not confirmed.
- Title and lead type sizes on the Deactivate/Delete pages were chosen from the type scale; the brief gives no sizes.
- I used the existing `color/icon/inactive` variable for the brief's "color/border/inactive" grey fill; the name in the brief does not exist in the file.
- Archiving the shell's right divider also affects the Privacy / Security / Notifications / Display frames (pairs S2 and S3) that use the same shell variants. I did not check those frames visually; whoever does S2/S3 should.
- Rows in the rail and hub grow past 56 when a description wraps.
- States the code renders that are **not drawn**: Account Information saved / error / saving / loading, email change "could not confirm" and "working", Club Representation loading, Edit Profile busy states other than the three Saving frames above, the no-session prompts.
- The email change Verified / Expired pages are a public route in the code but are drawn in the Settings shell frame; left as they were.
- Tablet frames (700–999 wide): none found in my family, so none drawn.
- "Label — …" annotation frames near my family: the ones found by name (for example "Label — M6 · Deactivate, confirm") are chat-room labels, not mine. The `NOTE — B-014 Account Info …` frames quote sample values and decisions, not the sizes or colours I changed; I did not edit them. I did not open every note in the file.
- Branch name: the brief says `figma/web-settings-account`; the session was told to push `claude/vigilant-heisenberg-xxu614`. I used the latter.
- Screenshots opened to check my work: `7127:70284` (mismatch) and `7763:159054` (Delete Saving) in the last batch, plus one-by-one checks of the other families during the pass. Not every one of the 87 frames was viewed after its last edit.
