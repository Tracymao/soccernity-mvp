# FA-3 run 8 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**First web run.** Sign-in, two-factor, two-factor recovery, sign-up, verify email and most of forgot password are done (web ledger file rows 2 to 78).

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 77 |
| exists | 0 | 10 |
| drawn | 0 | 30 |
| fixed | 0 | 37 |
| **Rows left "to check"** | **0** of 1,068 | **1,508** of 1,594 |

- New frames: **60** (the cap for one run), 30 desktop and 30 at 390px, each with a label 48px above, named `Web — ... (FA)`.
- The 37 "fixed" rows cover 74 frames that already existed. Two more without a ledger row (`7694:146975`, `7694:146924`) had the same stale wording and were corrected. `409:1264` and `1625:2375` had one raw fill bound to its variable.

## Families covered

| Family | Rows | New frames |
|---|---|---|
| Skip link and deletion-cancelled banner | 2 | 2 |
| Sign in | 7 | 12 |
| Two-factor code and backup code | 8 | 6 |
| Two-factor recovery | 32 | 20 |
| Sign-up | 12 | 12 |
| Verify email | 13 | 6 |
| Forgot password | 3 | 2 |

## What changed in existing frames

- **Verify email wording was out of date.** The prompt frames still said "Contact support and we will confirm your account for you." and "We sent a verification link to". Both now match the code.
- **Link no longer valid** (`5143:6661`, `5531:7356`): step 3 and the message now match the code. A design note reading "OPEN DECISION ..." was inside the screen; it is hidden and renamed `ARCHIVED — ...`.
- **Signed-out header:** the verify email frames showed the signed-in header, the shots show "Login". The signed-out header was copied in and the old one is hidden as `ARCHIVED — ...`.
- **"[COPY PENDING LEGAL REVIEW]" tags** on the two-factor and recovery frames are hidden, because no screen shows that tag. The wording itself is not approved by this.
- **Buttons the code disables** were drawn enabled on several two-factor frames. They are now drawn disabled, and the reverse on the recovery request frames.
- **Recovery pending banner** moved above the heading, where the code puts it.
- **Approval still pending** (`7114:68249`, `7114:68291`): the desktop column was too wide and the 390px button ran past the bottom of the frame.
- Smaller items: missing spam-folder line, loading bars, sample usernames and date format on the recovery pages, an empty password box on Register.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 77 |
| no shot, worked from code | 0 |
| measured | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and addresses. That was not treated as a difference unless the format itself differed.
- The 60 new frames were script-checked: no text under 12px, no text outside its frame, no frame overlapping another, labels present.

## Colour binding

- No new variable or colour.
- Raw white fills and a raw 5% navy fill carried over from source frames were bound to `color/background/surface` and `brand/navy`, in the new frames and in the source frames touched.
- The footballer illustration on the sign-in, sign-up and forgot password frames is artwork with its own colours and is not bound.
- Disabled and busy buttons are the normal button at 50% or 60% opacity.

## Standing check

- Top-level nodes: 5,992 before, 6,112 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 5,992 top-level ids, in order: `3559457448` before and after.
- Node count, not looking inside component instances: 566,292 before, 571,872 after.

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 4,999 |
| Signed-out header copied into the verify email frames (old header kept, hidden) | 575 |
| Spam-folder line on `6913:35054` and `6913:35081` | 2 |
| Loading bars on `7694:146824`, `7694:146874`, `7674:145639`, `7674:145690` | 4 |

## For the founder

1. The recovery screens' wording is still listed as pending legal review (see `docs/pending-copy-manifest.md`). Hiding the tags in Figma does not change that.
2. `7111:68249` and `7111:68291` are older "guardian approval pending" frames with older wording; the current ones are `7114:68249` and `7114:68291`. The old pair was not touched.
3. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- `forgot-password-error` needs drawing; the frame cap was reached.

## Next run

Start at `forgot-password-error` in `docs/figma-full-ledger-web.tsv`, then reset password.
