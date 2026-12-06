# Figma web Settings pass S1-B: shell, Account, Deactivate and Delete account (Decision Log #726, register Section 299)

Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed.
Figma only, no merge. The branch the harness gave this session is `claude/vigilant-heisenberg-xxu614`; the brief names `figma/web-settings-account`. The harness rule won and the PR is from the harness branch (see section 8).

## 0. How this was done, and what was compared

- The work was done in two passes. **First pass:** the Dev half (the code restyle, Decision Log #725, `docs/web-settings-account-report.md`) had not landed on `origin/main` (`7566412`), so the frames were drawn from the code as it was and the values in the brief. **Second pass:** while the PR was open, the Dev half merged to `main` with `docs/screens/web-settings-account/` (400 screenshots). I merged `origin/main` into this branch, opened the Dev screenshots and redrew the frames where they differed. Screenshots win over frames, so every difference I could see was changed to the screenshot.
- Method: old content of a frame is moved into a hidden layer named `ARCHIVED — …` at y + height + 400, and the new content is built beside it in the same frame, so frame ids stay. Nothing was deleted (the only things removed were two scratch test frames I made myself and removed in the same session). Every colour and radius is a bound `Soccernity Theme` / `Soccernity Spacing & Radius` variable. No new hue or hex. Strokes that rendered black (see section 8) carry the variable's own colour and opacity on the paint as well as the binding.
- Code read for strings and structure: `apps/web/src/pages/settings/` (`SettingsLayout`, `settingsSections`, `SettingsMenuPage`, `SettingsLandingPage`, `AccountOverviewPage`, `DeactivateAccountPage`, `DeleteAccountPage`, `ChangePasswordPage` + css, `AccountInformationPage`, `ChangeEmailPage`, `EmailChange.css`, `ClubRepresentationPage` + css), `pages/account/accountActions.css`, `pages/email-change/EmailChangeConfirmPage.tsx`, `pages/profile/EditProfileModal.tsx` (Manage Account panel).

### Dev screenshots opened and compared (all in `docs/screens/web-settings-account/`)

| Dev screenshot | Compared with |
|---|---|
| `deactivate-busy-after-1280` | `7762:168469` Deactivate Saving |
| `deactivate-success-after-1280` | `7762:168879` Deactivate Done (content) |
| `deactivate-error-after-390` | `7762:169705` Empty, `7769:158626` Wrong password (mobile) |
| `account-overview-after-1280` | `2905:4798` Account overview |
| `info-default-after-1280`, `info-default-after-390` | `6989:49962`, `6989:50344` Account Information |
| `pw-mismatch-after-1280` | `2924:6870` family (layout and fields; not state by state) |
| `email-password-after-1280` | `6989:50158` Email change — Confirm password |
| `landing-after-1280` | `6295:15068` Settings Overview |
| `hub-after-390` | `6289:15068` Settings Menu mobile |
| `club-list-after-1280`, `club-saved-after-1280`, `club-saved-after-390`, `club-error-after-1280`, `club-empty-after-1280`, `club-loaderror-after-1280` | the Club Representation frames `5570:7813`, `7763:155621`–`7763:158261` |

Every other Dev screenshot (hover, focus, forced-colours, progress start/end, switch, the remaining email, password and info states, the 820 widths) was **not opened**; frames for those states are drawn from the code strings and the nearest compared frame, and no match is claimed for them.

## 1. Frames restyled (ids)

Shell and navigation
- Settings rail row component set `2906:7170` (56 tall, radius 12, 1px decorative border on a white fill, active row navy 600 on green-tint-12 with a 3px green bar on the left).
- "Settings Shell" component set `6339:16094`, variants `6324:15401`, `6326:138`, `6326:256`, `6326:374`, `6326:492`, `6326:19`: rail moved to x 220, 300 wide, rows 8 apart, "Settings" title in secondary colour, vertical divider archived (the Dev half removed it too).
- "Settings Back Bar — Mobile" `6348:16292`, "Settings — Menu — Mobile" `6289:15068` (rows are now bordered 12px-radius cards 8 apart, "Settings" title in secondary colour, 32px side padding), "Settings — Overview" `6295:15068` (now a rail + a 660 wide white panel, radius 16, with row cards) and mobile `6297:15173`.

Account
- "Settings — Account" `2905:4798` (panel card, rows as 64px bordered cards, title and lead secondary) and mobile `5607:7813`.
- "Settings — Account Information" `6989:49962`, mobile `6989:50344` ("Change email" is a navy 600 link with a 2px green underline, as in the Dev screenshot).
- Email change, desktop: `6989:50158`, `6990:50244`, `6990:50433`, `6990:50619`, `6990:50805`, `6990:50994`, `6990:51182`, `6990:51373`, `6990:51556`. Mobile: `6989:50394`, `6990:51740`, `6990:51783`, `6990:51823`, `6990:51863`, `6990:51906`, `6990:51948`, `6990:51993`, `6990:52030`.
- Change Password, desktop: `2924:6870`, `6990:53716`, `6990:53912`, `6990:54110`. Mobile: `5695:8234`, `6990:55679`, `6990:55729`, `6990:55781`.
- Club Representation: `5570:7813`, `5570:7887` and the 8 state frames of section 3. In the Dev screenshots this page is **not** in the Settings shell (no rail, no panel, a 760 wide column with "← Settings"); the first pass had drawn it inside the shell, so it was rebuilt standalone (old content archived).
- Every desktop frame that uses the panel (Account, Account Information, email change, Change Password, Deactivate, Delete and their new states) got a "Panel card" (660 wide at x 560, radius 16, decorative border, 32 padding) behind its content.

Deactivate and Delete account
- Desktop: `2924:7358` (Deactivate intro), `6213:15640` (Deactivate confirm), `6225:14789` (Delete confirm). Mobile: `5695:8262`, `6213:15617`, `6225:15024`. Mobile: 32px side padding, the primary button above Cancel (as in the Dev screenshot), no underline on the back link, lead in primary navy. The Saving frames show Cancel with the grey disabled fill (Dev: Cancel looks disabled while busy).
- Edit Profile "Manage Account" panel, G5 set (560 wide): `7127:70207` (collapsed), `7127:70241` (Change Password open), `7127:70284` (mismatch), `7127:70330` (success), `7132:70207` (too short), `7127:70375` (Deactivate confirm, G5-7), `7127:70414` (Delete confirm, G5-8), `7127:70453` (password required error). The Dev half did not restyle `EditProfileModal`, so there is **no Dev screenshot for these**: drawn to the brief's values and the code strings only.

Drawn to: 560px column for the Deactivate/Delete pages (back link, title, lead, panel, form, buttons side by side from 560 and stacked below), page buttons 48 tall radius 8, inline buttons 40, fields 48 radius 8 with the navy-60% border, notes and success panels radius 12 on green-tint-12 with a 3px green bar, success with a 24px green disc and navy check and a 4px progress line, errors navy text with a 3px alert-red bar and a 16px red icon, no red on Delete or Deactivate buttons (navy), Montserrat 600 titles, Inter elsewhere, nothing under 12px, a disabled control navy text on the grey inactive fill.

## 2. Archived layers and frames (ids)

- Whole frames (hidden, name starts `ARCHIVED —`): `2922:6396` "Settings — Account Info (Confirm Password)" and `5695:8213` "… — Mobile". Both draw the same state as the Account Information Confirm Password frames.
- In every frame in section 1, the replaced content is inside a hidden `ARCHIVED — …` layer in that same frame (86 frames checked, section 7). The shell's vertical divider line is archived in each of the 6 shell variants. The Club Representation frames carry two archive layers each (the original, and the first-pass in-shell version).
- No node of the file was deleted.

## 3. New frames (all top-level, 35)

Each is a clone of a restyled frame, redrawn from the code branch (and, in the second pass, the Dev screenshot) named.

- Deactivate (`DeactivateAccountPage`; Dev: `deactivate-busy`, `deactivate-success`, `deactivate-error`): `7762:168469` Confirm — Saving (spinner, Cancel disabled), `7762:168672` Confirm — Empty (the code's "Enter your password to confirm."), `7762:168879` Done (success panel with check and progress line), **`7769:158294` Confirm — Wrong password** (typed dots, "That password is incorrect." as in the Dev screenshot); mobile `7762:169646`, `7762:169705`, `7762:169768`, **`7769:158626`**.
- Delete (`DeleteAccountPage`): `7762:169072` Saving, `7762:169264` Empty, `7762:169460` Done, **`7769:158462` Wrong password**; mobile `7762:169817`, `7762:169865`, `7762:169917`, **`7769:158658`**. (Frames `7762:168672`, `7762:169264`, `7762:169705`, `7762:169865` were named "… — Error" in the first pass and are renamed "… — Empty".)
- Change Password (`ChangePasswordPage`): `7762:174268` Saving, `7762:174487` Could not change; mobile `7762:174710`, `7762:174782`.
- Club Representation (`ClubRepresentationPage`; Dev: `club-list`, `club-selected`, `club-saved`, `club-error`, `club-empty`, `club-loaderror`, `club-saving`): `7763:155621` Changed selection, `7763:156039` Saved, `7763:156458` Save failed, `7763:156883` No clubs joined, `7763:157269` Load failed, **`7769:158003` Saving**; mobile `7763:157697`, `7763:157844`, `7763:157992`, `7763:158146`, `7763:158261`, **`7769:158202`**.
- Edit Profile Manage Account (`EditProfileModal`; no Dev screenshot): `7763:158882` Change Password — Saving, `7763:158974` Deactivate Account — Saving, `7763:159054` Delete Account — Saving.

(Bold = added in the second pass.)

## 4. Older-name pairs ("Edit Profile — …" next to "Settings — …")

- "Settings — Account Info (Confirm Password)" (+ Mobile) vs the Account Information Confirm Password frames: same state, so the older pair was archived (`2922:6396`, `5695:8213`), the newer kept and restyled.
- "Edit Profile — Deactivate Account — Confirm (G5-7)" `7127:70375` and "Edit Profile — Delete Account — Confirm (G5-8)" `7127:70414` vs "Settings — Deactivate Account (Confirm)" `6213:15640` and "Settings — Delete Account (Confirm)" `6225:14789`: **different surfaces** (an inline panel inside the Edit Profile dialog versus the standalone Settings pages). Both are in the code, so **both are kept** and both restyled.
- "Edit Profile — Change Password — Open / Mismatch / Success / Too short (G5-4, G5-5, G5-6, G5-10)" vs the "Settings — Change Password" set: same reasoning. Both kept.

## 5. "Figma only" (drawn, but the code does not render it)

- The "(no backend field yet)" suffix and any wording with a `[COPY PENDING LEGAL REVIEW]` tag the code does not carry: removed from the frames and not re-added (old text is in the ARCHIVED layers). A copy fix, not a frame, so no frame id.
- The first-pass Club Representation layout inside the Settings shell (rail and panel around the club cards) is **Figma only**: the code draws the page standalone. It is archived in each Club Representation frame (the "first pass" archive layer).
- No whole frame in my family was found to draw a state the code never renders, so nothing was archived under this heading except the two frames in section 2.

## 6. Copy fixes

Every text in the restyled frames was compared against the string constants in the files in section 0 and set to the code string. The per-text "old → new" list was **not kept as a list** during the work (context was reset mid-pass); the old texts are in the hidden `ARCHIVED —` layers of each frame. Known classes of change:
- Deactivate / Delete pages, Change Password, Account Information, email change and Club Representation: lead, helper, error, success and button labels set to the code's strings ("Saving…", "Deactivating…", "Submitting…", "Enter your password to confirm.", "Couldn't save your represented club. Try again.", "Saved. You now represent Riverside United.", "Couldn't load your clubs.", "Try again", "Browse clubs", "← Settings", and so on).
- "That password is incorrect." on the Wrong password frames comes from the Dev screenshot (the server's message, which the code shows as is); it is not a string constant in the code.
- Edit Profile Manage Account: rows "Password / Deactivate account / Delete account", inline buttons "Change Password / Deactivate / Delete", panel buttons "Save new password", "Confirm deactivation", "Confirm account deletion request", placeholders "Current Password", "New Password", "Confirm New Password", "Enter your password to confirm".
- `[COPY PENDING LEGAL REVIEW]` tags: left as the code has them; tags the code does not have were removed.

## 7. Standing check (Decision Log #404, item 14)

| Check | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids (with `7230:71662` filtered out, joined with no separator, djb2-xor, start 5381) | 1857274486 | **1857274486** |
| Queue `5794:8710` | 1100×620 | **1100×620** |
| Top-level count | 3174 | **3311** |

The count rose by 137. **35 of those are mine** (section 3). The rest were added by other sessions while this pass ran (for example "Guardian Consent — 4 Web Consent Confirmation", "Guardian Clip Approval"); I did not create or touch them. The hash did not move, so none of the first 2027 ids changed or were reordered.

Scripted check on 86 frames and component sets touched (hidden layers and anything under an ARCHIVED layer ignored): **no text under 12px, no text outside its frame, no overlapping text.**

## 8. Not matched or not checked

- **Most Dev screenshots were not opened** (section 0): only the ones in the table were compared. Hover, focus, forced-colours, progress and switch screenshots were not drawn (the brief says focus is drawn only where a frame shows a focus state). The password, Account Information (saved/error/saving), email (sent, waiting, two-factor, error) and 820 wide screenshots were not compared state by state.
- The Edit Profile Manage Account frames (G5) have no Dev screenshot; their values are from the brief and the code strings.
- The mobile top bar (`Settings Top Bar — Mobile`, logo only) was not changed; the Dev mobile screenshots show search, chat and avatar icons there. The desktop navbar is a shared instance and was not touched.
- On the desktop pages that sit in the panel, the Dev screenshots put the page back arrow only (no label) for Change Password, Account Information and the email steps; I kept the arrow-only back control the frames already had, and did not confirm each one against its screenshot.
- Rows in the rail and hub grow past 56 when a description wraps; the Overview rows were set to 64 from the Dev landing screenshot.
- A rendering quirk found and worked around: fifteen row frames (Account overview, Settings menu, Account mobile) whose bottom-only border I converted to a full 1px border rendered black in the Figma screenshots when the border was bound to `color/icon/inactive` alone. Giving the paint the variable's own colour and 15% opacity as well as the binding rendered it light. Other nodes with the same binding rendered fine, so the cause is not understood; the 15 affected paints were fixed and the rest were left.
- I used the existing `color/icon/inactive` variable for the brief's "color/border/inactive" grey fill; the name in the brief does not exist in the file.
- The shell changes (rail at x 220, 300 wide, bordered row cards, divider archived) also move the Privacy / Security / Notifications / Display frames (pairs S2 and S3), which use the same shell variants. I did not check those frames; whoever does S2/S3 should.
- States the code renders that are **not drawn**: Account Information saved / error / saving / loading, email change "could not confirm" and "working", Club Representation loading, the no-session prompts, Edit Profile busy states other than the three Saving frames.
- The email change Verified / Expired pages are a public route in the code but are drawn in the Settings shell frame; left as they were.
- Tablet frames (700–999 wide): none found in my family, so none drawn. The Dev 820 screenshots were not used.
- "Label — …" annotation frames near my family are chat-room labels, not mine. The `NOTE — B-014 Account Info …` frames quote sample values and decisions, not the sizes or colours I changed; I did not edit them and did not open every note in the file.
- The per-text copy-fix list was not kept (section 6).
- Branch name: the brief says `figma/web-settings-account`; the session was told to push `claude/vigilant-heisenberg-xxu614`. I used the latter.
