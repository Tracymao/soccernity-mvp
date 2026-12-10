# Figma: Accessibility settings, side rails, A18 admin changes and opt-out fixes (A16-I)

Branch `figma/web-a11y-and-rails`. Decision Log #891, register Section 431 (the brief said #879 / 420; `main` had reached #890 / 430, which is what I saw at the start). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10. Prerequisites: A16-A, A16-B and A18-A are on `main` (A18-A is commit `c4e3a4fd`).

**Target missed (first paragraph, as asked):** `rule only 0` and `not reached 0` were not reached. 32 states are `not reached`: the 21 Bants frames that show the three side-rail cards (every `Bants` frame listed by script, including the error frames `7761:163326` and `7761:165617`), the 5 Community frames that show the Trends rail (`1306:354`, `6661:26929`, `7761:157320`, `8094:252327`, `8094:255026`), and the 6 Create article Images frames (`8042:247357`, `8042:247715`, `8042:248074`, `8042:248462`, `8042:248896`, `8042:249275`: Move up / Move down and "Image N of M" not drawn). The three Bants cards are legacy absolute-layout shapes (rectangles, lines, loose text), so restyling them to the Dev shots means redrawing each card, and I stopped at the page boundary instead of doing 26 frames by half. Of what was reached, 10 states are `rule only` and 3 are `measured`.

Counts line: `states in scope 51; opened both 6; measured 3; rule only 10; not reached 32; frames changed 12; frames drawn 6; layers archived 6`

## Method

Dev shots opened: `settings-accessibility-both-off-after-390`, `settings-accessibility-motion-on-after-390`, `settings-accessibility-contrast-on-after-390`, `settings-accessibility-device-locked-after-390`, `settings-accessibility-device-locked-after-1280`, `deactivate-dialog-idle-1280`, `roles-list-1280`, `before-roles-list-1280`, `web-opt-out-390`, `web-opt-out-1280`, `bants-data-after-1280` (rails not compared). Dev shots that exist but I did not open: the `-busy` and `-error` deactivate dialogs, `web-opt-out-done-*`, the Bants empty and error shots, all Community left-rail shots, the images move shots. Colour values for contrast mode were read from the Dev PNG with PIL (borders and Text size panel at 40% navy, description and note text full navy, the off knob full navy).

## Ledger

| State | Dev shots | Figma frame id | How checked | Result |
|---|---|---|---|---|
| Accessibility, both off | `both-off` 390 | `6303:15173` (mobile), `6304:15181` (desktop) | opened both (mobile), rule only (desktop) | Notes now "Saved on this device."; toggles are the shipped Off variant; mobile top bar replaced by the standard mobile navbar; desktop panel card resized to hug the rows |
| Accessibility, Reduce motion on | `motion-on` 390 | `8117:252676` / `8117:252868` (new) | rule only | Reduce motion toggle is the shipped On variant |
| Accessibility, Increase contrast on | `contrast-on` 390 | `8117:252736` / `8117:252934` (new) | measured | Toggle On; borders and Text size panel 40% navy, description and note text full navy, off knob full navy, from PNG values |
| Accessibility, device asks, locked | `device-locked` 390, 1280 | `8117:252798` / `8117:253002` (new) | opened both | Disabled-on toggles; "Your device already asks for reduced motion, so this stays on." and "...for more contrast, so this stays on." |
| Roles dialog and list: Remove account to Deactivate account | `deactivate-dialog-idle` 1280, `roles-list` 1280 | `6991:56553` | opened both | Row buttons, dialog title and dialog button renamed |
| Same, Removing, Could not remove, Blocked (own), Blocked (last super admin), Done | busy and error shots not opened | `6991:56752`, `6991:56951`, `6991:57150`, `6991:57349`, `6991:57548` | rule only | Texts set to the strings in `DeactivateAccountDialog.tsx` and `SettingsRolesPage.tsx` |
| Opt-out, Stop invitations? | `web-opt-out` 1280, 390 | `8046:247311` / `8046:247517` | opened both | Paragraph set to `color/text/secondary`; mobile navbar is the "header 7 — mobile — menu" variant (menu icon) |
| Opt-out, Done | `web-opt-out-done` not opened | `8046:247415` / `8046:247535` | rule only | Same two fixes |
| Article page Comments section | none | `123:56` and the article frames | measured | Script: no visible "Comments" text outside an `ARCHIVED` layer |
| Bants, 21 frames (rails: Trending News, Fixtures, Suggested) | `bants-*` | `2256:6802` and the rest of the list | not reached | |
| Community left rail, 5 frames | `community-left-rail-*` | `1306:354`, `6661:26929`, `7761:157320`, `8094:252327`, `8094:255026` | not reached | |
| Create article Images, 6 frames | `images-*` | `8042:*` | not reached | |

## Frames restyled, new, archived

Restyled: `6303:15173`, `6304:15181`, `6991:56553`, `6991:56752`, `6991:56951`, `6991:57150`, `6991:57349`, `6991:57548`, `8046:247311`, `8046:247415`, `8046:247517`, `8046:247535`.
New (clones of the two Accessibility frames, all state frames at the end of the page): `8117:252676`, `8117:252736`, `8117:252798`, `8117:252868`, `8117:252934`, `8117:253002`.
Archived (hidden `ARCHIVED …` frames, inside the frame, y + height + 400): the two "Not adjustable yet" notes of Reduce motion and Increase contrast, in `6304:15181` and `6303:15173` (and inherited by the clones); the old "Settings Top Bar — Mobile" in `6303:15173`, `8117:252868`, `8117:252934`, `8117:253002`.

## Copy fixes

Accessibility notes: "Not adjustable yet. Motion preferences aren’t available yet. …" and the contrast equivalent, to "Saved on this device." (locked: the two device lines above). Roles: "Remove account" to "Deactivate account"; "Remove this account?" to "Deactivate this account?"; "Removing…" to "Deactivating…"; "Couldn’t remove the account" to "Couldn’t deactivate the account"; "You can’t remove your own account" to "You can’t deactivate your own account"; "Ask another super admin to remove it." to "Ask another super admin to deactivate it."; "…then remove this one" to "…then deactivate this one"; callout "Account removed" to "Account deactivated"; name pill "Removed" to "Deactivated". "Delete" is unchanged.

## Code only (not drawn)

Contrast mode and reduced motion as separate frames (a colour and a motion mode): `community-contrast-*`, `contest-contrast-*`, `home-contrast-*` (on and off, 1280 and 390). Interaction shots (`images-move-focus-1280`).

## Figma only

None found. Differences noticed in the Roles frames and left alone (outside this prompt's list): the Figma pills say "Superadmin" where the Dev shot says "Super admin", the Figma note starts "Reassigning a role takes effect…" where the code says "A role change applies at the person’s next sign-in…", and the Figma table has extra rows.

## Standing check

Hash `3527024778` before and after. Queue frame `5794:8710` 1100 x 620. Top-level count 4419 before, 4425 after (six frames drawn). Text script over the 18 touched frames: no text under 12px, none outside its frame; the overlaps it reports are the Roles dialogs over the dimmed page. No settings rail row with a solid navy fill in these frames (the Accessibility rail already has the green-tint selected row).

## Not matched or not checked

The 32 `not reached` states. Tablet frames (no 820 Dev shot opened). The Accessibility desktop frames other than locked were not opened. The Roles list frames other than Confirm were not opened. "No new hue" holds: the contrast values are the existing navy at higher opacity.
