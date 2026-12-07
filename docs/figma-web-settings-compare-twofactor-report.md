# Figma: Settings comparison, Two-Factor (A9-A)

Date 2026-12-07. Branch `claude/settings-comparison-round-4-ifmbue` (the brief names `figma/web-settings-compare-twofactor`; the session harness fixes the branch). Decision Log #811, build-register Section 348. The pull request is not merged.

**States not reached: none.** The twelve states in scope were all compared or ruled. Two were not compared against a Dev picture at both widths: **Loading** has no Dev screenshot at either width (rule only, taken from the code), and **Load error** at 1280 was measured from the pixel bands of the Dev picture but not opened as an image (the 390 one was opened). The tablet shots (`two-factor-status-*-820`) have no frame in Figma by the brief and were not drawn. No interaction shot (focus-, hover-, forced-, progress-) exists in the Two-Factor folders, so none is listed as a state; the focus, hover and busy looks of the buttons, the code boxes and the switch are **code only**.

States in scope 12; opened both 10; measured 1; rule only 1; not reached 0; frames changed 22; frames drawn 2; layers archived 91.

## What was compared

For each state: the Dev screenshot at 1280 and 390 (`docs/screens/two-factor-round-c/web-settings-*`), the shipped code (`apps/web/src/pages/settings/TwoFactorAuthPage.tsx`, `twoFactor/twoFactor.css`, `SettingsLayout.css`, `SettingToggle.css`) and the Figma frame at 1440 and 390. The Dev shots predate the premium rail and the shared panel (navy rail, no panel), so **layout came from the CSS and from the current Account frames (`6989:49962`, `6989:50344`); content, order and copy came from the shots and the page file**. Dev pictures were measured with a band script (rows and columns of ink) and the Figma frames with the Plugin API; the numbers agree within 1 px for every state after the setup-key box fix.

### Ledger

How checked uses only: opened both, measured, rule only, not reached. Dev shots are named by their folder file (`web-settings-<name>-1280.png` / `-390.png`, all in `docs/screens/two-factor-round-c/`).

| State | Dev shots 1280 / 390 | Figma ids desktop / mobile | How checked | Result |
|---|---|---|---|---|
| Off (status, Authenticator not set up) | `off-1280` / `off-390` | `2926:8294` / `5696:8213` | opened both | restyled to the shared panel; SMS row archived; the switch is left as drawn |
| Step 1, QR code | `step1-qr-1280` / `step1-qr-390` | `6655:2` / `6655:27159` | opened both | restyled; Copy Tag archived; back arrow archived |
| Step 1, manual setup key | `step1-key-1280` / `step1-key-390` | `6711:26922` / `6712:27330` | opened both | restyled; key placeholder text replaced by the sample key; the key box is 56 high (78 on mobile) |
| Step 2, enter the code | `step2-code-1280` / `step2-code-390` | `6655:41` / `6655:27196` | opened both | restyled; Copy Tag archived |
| Step 2, wrong code | `step2-wrong-1280` / `step2-wrong-390` | `6655:85` / `6655:27238` | opened both | restyled; the missing lead line added; the old six digit boxes and alert bar archived |
| Backup codes (shown once) | `backup-codes-1280` / `backup-codes-390` | `6711:27117` / `6712:27387` | opened both | restyled; the five empty mobile rows archived |
| Success | `success-1280` / `success-390` | `6655:137` / `6655:27288` | opened both | restyled; the done icon wrapper archived |
| On, with count | `on-1280` / `on-390` | `7673:145161` / `7673:145277` | opened both | restyled; "8 backup codes left." corrected to "7 backup codes left." to match the shot |
| Loading | none | `7673:145200` / `7673:145332` | rule only | restyled to the shared panel; content from `TwoFactorAuthPage.tsx` (loading view) |
| Load error | `load-error-1280` / `load-error-390` | `7673:145238` / `7673:145386` | measured (1280 bands only; the 390 shot was also opened) | restyled; copy already matched |
| Turn off (password re-entry) | `turn-off-1280` / `turn-off-390` | `6711:27333` / `6712:27465` | opened both | restyled; the old alert bar archived |
| Get new backup codes (password re-entry) | `regenerate-1280` / `regenerate-390` | `7899:193641` / `7903:879` (new) | opened both | **drawn**: no frame existed; built from the turn-off frame and the code's regenerate view |

Older-name pair resolved: the two names "Settings — Two-Factor Auth (Authenticator App)" and "Settings — Two-Factor Auth" are the same screens in two naming rounds. Where both existed for one state the older frame was archived whole (`6655:173` desktop, `6655:27322` mobile, hidden, renamed "ARCHIVED — …", kept in place) and the newer one restyled. Frames whose older name carries the state (`2926:8294`, `5696:8213`, `6655:2` and so on) were kept as they were the only copy.

## Frames restyled (22)

- Desktop (11): `2926:8294`, `6655:2`, `6711:26922`, `6655:41`, `6655:85`, `6711:27117`, `6655:137`, `7673:145161`, `7673:145200`, `7673:145238`, `6711:27333`.
- Mobile (11): `5696:8213`, `6655:27159`, `6712:27330`, `6655:27196`, `6655:27238`, `6712:27387`, `6655:27288`, `7673:145277`, `7673:145332`, `7673:145386`, `6712:27465`.

What changed in each: the premium rail and the shared panel (a "Panel card" rectangle cloned from `7768:157754`, 660 wide, padding 32, radius 16 on desktop); the header (title and lead, gap 4 as in the code's 4 px lead margin; lead font Montserrat changed to Inter); the content block (gap 20, max width 533); buttons at 48 high on desktop and 52 stacked on mobile; the setup key box and callout text offsets; the focus ring of the code boxes no longer clipped. Colours are only the existing Soccernity Theme variables; no new hue or hex.

## Frames drawn (2)

- `7899:193641` desktop at (3280, 71400) and `7903:879` mobile at (1000, 74800), both "Get new backup codes (password re-entry, A9-A)". They follow `web-settings-regenerate-1280.png` and `-390.png` and the code's regenerate view (password field, "Get new backup codes", the warning that the old codes stop working). Placed in free slots with at least 200 px clearance.
- The mobile frame was first created on the cover page (`1860:2500`) by mistake and was moved to page `0:1` at the end of the pass; nothing else on the cover page was touched. The page has 9 children; I did not record the count before, so I cannot show it is unchanged.

## Archived frames and layers

- Whole frames archived (2): `6655:173`, `6655:27322` (older duplicates; see above).
- Layers archived (91 in the 24 live frames at the end of the pass: 84 in the 22 restyled frames and 7 carried into the two new frames, which were cloned from the turn-off frames). Every one is a hidden layer named "ARCHIVED — …" inside its frame, kept in place; nothing deleted. Groups: the SMS row wrappers and the empty row wrappers (status frames), the back arrows ("Figma only; the shipped page draws none", desktop), the mobile Settings Top Bar instances, the old six digit boxes and alert bars (wrong-code and turn-off), the empty mobile backup rows, the done-icon wrappers, the old "Back to the QR code" button on the key frame, and the **Copy Tag** chips (see below). Some of the SMS row wrappers were archived in earlier rounds, so I cannot say how many of the 91 are new in this pass; 91 is the count of top-level archived layers at the end.
- **Copy Tag**: the shipped page renders no tag, so the chip is archived on 8 desktop frames (`6655:2`, `6655:41`, `6655:85`, `6655:137`, `6711:26922`, `6711:27117`, `6711:27333`, `7673:145161`) and 8 mobile frames (`6655:27159`, `6655:27196`, `6655:27238`, `6655:27288`, `6712:27330`, `6712:27387`, `6712:27465`, `7673:145277`); the two new frames carry the same archived layer from their clone source. `docs/counsel-review-pack.md` S55 still mentions the "Copy Tag" chip on these frames. I did not edit it; follow-up for whoever owns that pack.

## Figma only (kept, not in the code)

Marked in the frame names or layer names: the archived Settings Top Bar instances on mobile; the SMS row (the page has no SMS option); the back arrow; the Copy Tag chip. The page has no "Text message" option, so that row has no code behind it.

## Copy fixes

1. Setup key placeholder replaced by the sample key from the Dev shot.
2. "8 backup codes left." changed to "7 backup codes left." on the On frames (the code also shows "1 backup code left." for one; no frame draws that case).
3. Lead font changed from Montserrat to Inter in all restyled frames.
4. Lead line added to both wrong-code frames (it was missing).

## The switch

Only recorded, not changed (A9-D unifies it). How each frame draws it: the Off and On status frames draw the Figma switch with its check on the On variant; the Dev page's `.tf-toggle` differs from `SettingToggle.css` and from the Figma On variant. Nothing was rebuilt.

## Standing check

| | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 3527024778 | 3527024778 |
| Queue frame `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level nodes on `0:1` | 3435 | 3438 |

Two of the three added top-level nodes are mine (`7899:193641`, `7903:879`). The third is not traced: another builder's work in parallel is the likely cause, and it sits after index 2027 so the hash does not move. Premium rail check on the 24 frames: clean (every frame has the premium rail, none has the old navy rail). Text check on the 24 frames: clean (no stale copy and no Montserrat lead left).

## Screenshots opened

`web-settings-off-1280`, `-390`; `web-settings-step1-qr-1280`, `-390`; `web-settings-step1-key-1280`, `-390`; `web-settings-step2-code-1280`, `-390`; `web-settings-step2-wrong-1280`, `-390`; `web-settings-backup-codes-1280`, `-390`; `web-settings-success-1280`, `-390`; `web-settings-on-1280`, `-390`; `web-settings-turn-off-1280`, `-390`; `web-settings-regenerate-1280`, `-390`; `web-settings-load-error-390` (all in `docs/screens/two-factor-round-c/`).

## Not matched or not checked

- **Loading** has no Dev screenshot at either width; compared with the code only.
- **Load error at 1280** was measured from pixel bands, not opened as an image.
- `docs/screens/web-settings-privacy/two-factor-status-before-*` and `-after-*` (1280, 390, 820) were not compared one by one; they show the status screen and match the Off and On states above. The 820 shots have no frame by the brief.
- Focus, hover, forced-colours and progress looks are code only; no shot exists.
- The Dev shots predate the premium rail and the panel, so spacing around the panel is from the CSS and the Account frames, not from a picture.
- The switch differs between Dev, `SettingToggle.css` and Figma; left for A9-D.
- Dark mode was not checked in any of the 24 frames.
- Nothing was compared in a live browser.
- `docs/counsel-review-pack.md` S55 still names the Copy Tag chip; not edited here.
- The Build Plan Section 9 row for #811 is not added (the `.docx` is not editable here).
