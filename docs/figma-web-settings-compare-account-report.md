# Figma: Settings comparison, Account family (A8-A)

Counts line: states in scope 92; opened both 12; measured 24; rule only 0; not reached 56; frames changed 36; frames drawn 2; layers archived 18.

Branch `claude/admiring-turing-kv7htc` (the brief names `figma/web-settings-compare-account`; the session harness fixes the branch, as it did for A7). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #799, build-register Section 336. Figma and docs only: no application code, test, migration, route, app copy or colour change.

**This is a partial pass.** The email family, Account Information, Change Password, Deactivate, Delete, Account, Overview and their mobile twins are compared and fixed. Every Two-Factor frame (12 desktop, 12 mobile), both Security desktop frames, the mobile Account, Menu and Security frames and the mobile Deactivate and Delete twins were not reached.

## What the counts mean

"States in scope" is the number of Settings frames in the family that existed when the pass started: 92 (93 now, with the frame drawn below). The wording of the ledger follows the brief.

- **opened both (12):** the Figma frame and the Dev screenshot were both opened and compared side by side.
- **measured (24):** the Dev screenshot was measured with a band script (`bands(path, x0, x1, y0, y1, thr)`: row and column bands of ink against the page) and the Figma frame was set to the same numbers (panel height, content top, every row height, text sizes, button heights), with no side-by-side view.
- **rule only (0):** no frame was changed on a rule alone.
- **not reached (56):** not compared in this pass. The ledger was kept per group of frames, not per frame, so the split between "opened both" and "measured" inside the 36 compared frames is the session's own tally, not a stored per-frame list.

The 36 compared frames are 22 desktop and 14 mobile (listed below). Frames "drawn" are two new items (not part of the 92): the under-18 "link sent again" state and the switch specimen.

## Frames compared and changed (36)

Desktop:
- Change email steps `6989:50158`, `6990:50244`, `6990:50433`, `6990:50619`, `6990:50805`, `6990:50994`, `6990:51182`.
- Account Information `6989:49962`.
- Verified `6990:51373` and Link expired `6990:51556`: restructured into the standalone confirm page the code ships (`EmailChangeConfirmPage.tsx`: no Settings shell, no panel card, a header line, a centred card). The panel card is archived in each.
- Change Password `2924:6870`, `6990:53716`, `6990:53912`, `6990:54110`, `7762:174268`, `7762:174487`.
- Deactivate and Delete: the four error and Done frames.
- Account `2905:4798`; Overview `6295:15068`.

Mobile twins: the email steps, Account Information, Change Password, Check your inbox, Verified and Link expired. Account Mobile `5607:7813` was inspected: its title and lead already carry the secondary paint (navy at 70%, variable-bound), so no change was needed there.

What was matched to the shipped CSS and the Dev screenshots, in short: the 24px content gap; back arrow 20 in a 28px slot; header gap 8 with title Montserrat 600 20/28 (Security 18/28) and lead 14/22 painted with the title's secondary paint (the copy of the Title paint avoids the black fallback paint); field gap 8; label 600 14/22; input 48 high, radius 8, value 16/24; error row (3px alert bar plus 14/22 text, 26px on Deactivate and Delete); hint 13/20; notes 13/20; links 600 with a 2px green underline at offset 4 (now the text's own underline); buttons 48 high at 16/24; panel height = content + 66; hub rows 64 and 84 (padding 10 because the stroke is counted; Security 8); mobile column 326 with a 28px back bar and 40px top padding; the Deactivate and Delete success panel (border `color/icon/inactive`, 24px disc, 14/22 text, a transparent progress track).

## Frames drawn (2)

1. `7880:194848` "Settings — Email change — Check your inbox (under 18)": the "sent again" state the code shows for a guardian-held account. It sits at x 19,680 (the first slot that overlapped nothing).
2. `7882:186711` "Settings — Switch states (specimen)": a 660 x 420 frame 200px from `Account` (`2905:4798`) with the five switch states, built from instances. Four variants were added to the existing component set `Settings Toggle` (`5694:8219`); `State=Off` and `State=On` were not touched:
   - `State=Off (shipped)`: white track, 1px `color/border/field` border, knob in `color/border/field`.
   - `State=On (shipped, check on the knob)`: green track, navy knob, white check on the knob (the existing `State=On` puts the check in the track).
   - `State=Disabled, off (shipped)` and `State=Disabled, on (shipped)`: track and border `color/icon/inactive`, navy knob, check on the knob when on. No opacity, as in `SettingToggle.css`.
   - Busy has no variant of its own: the code keeps the base look and only changes the cursor (a row note in the specimen says so).
   Every colour is a Soccernity Theme variable; no new hue.

## Layers archived (18)

All inside frames, hidden, named `ARCHIVED — …`, none deleted: 10 error icons (the code ships a 3px bar, no icon); 2 link underline rects (replaced by text underline); 2 Settings panel cards (the confirm pages are standalone); 4 empty success rows (their children moved into the panel).

## Premium rail check

Passed on every compared frame: the active rail row is green tint at 12% with a 3px green bar, as in `SettingsLayout.css`. The Dev screenshots of Two-Factor (`docs/screens/two-factor-round-c/web-settings-*`) and Security (`web-settings-privacy/security-overview-*`, `two-factor-status-*`) are stale (navy rail, no panel card): they pre-date the premium rail. Where this pass followed them it followed the shipped CSS instead, per the brief's rail note.

## Figma only, and known mismatches

- The Two-Factor frames carry a Figma-only "Copy Tag" layer. It was not archived because those frames were not reached.
- The logo inside the Settings Shell and Settings Top Bar instances sits at x 32 and 20 where Dev has x 40: an instance child's x cannot be overridden. Accepted until the main component is moved.
- The progress track on the Deactivate and Delete success panel is drawn transparent because the code names `--sn-green-tint-28`, a token that is not defined anywhere. A follow-up (below) was suggested.

## Checks

- **Text checks:** 59 frames of the family (798 visible texts, hidden and ARCHIVED layers ignored): none under 12px, none outside its frame, no overlapping texts.
- **Specimen overlap:** nothing within 200px of `7882:186711`.
- **Queue** `5794:8710`: 1100 x 620.
- **Top-level count:** 3,412 at the start of the session's checks, 3,425 at the end. This pass added two frames (`7880:194848`, `7882:186711`); the rest came from other builders (the Blocked Users frames and the grouped legacy heading).
- **Hash** (first 2,027 ids after removing `7230:71662`, joined with no separator, `h = ((h << 5) + h ^ code) >>> 0` from 5381): **not equal to 1857274486** at the end of this pass (3527024778). I did not take a reading at the start, so I cannot say it matched before. The cause found: a new top-level GROUP `Settings — legacy title banner` (`7880:201030`, made by another builder, the A8-C grouping of the legacy Settings heading) sits at index 136, inside the 2,027, which shifts every later id. This pass created no top-level node in that range (its two new frames are at indexes 3,417 and 3,424) and deleted none. Removing that group from the list does not restore the number either (the grouping took more than one node out of the range), so the standing value needs re-baselining by the founder or the next builder.

## Not matched, not reached, open

- Two-Factor (12 desktop, 12 mobile, including the Authenticator App steps), Security desktop (2), Security mobile (2), Account mobile, Menu mobile, Overview mobile, Deactivate and Delete mobile twins and the remaining desktop Account-family states: **not reached**.
- No tablet frames drawn; tablet states with a Dev shot would be listed "no frame".
- Interaction-only screenshots (hover, focus) are "code only" and were not drawn except the switch states above.
- `--sn-green-tint-28` is used in `apps/web/src/pages/account/accountActions.css` and is undefined, so the success-panel progress track never shows in Dev. Not fixed here (no code change in this pass).
- Hash baseline (see Checks).
- The pull request is not merged.
