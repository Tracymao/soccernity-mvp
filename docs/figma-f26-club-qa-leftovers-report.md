# CH-F26: Figma frames for the clubs QA leftovers (2026-12-18)

Branch `figma-f26-club-qa-leftovers` from `origin/main` (`791b460d`, which contains CH-H58, PR #1336). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #941, register B-478, Section 482. Figma and docs only: no application code, test, route or colour changed. Source of truth is the merged code (founder direction, Option C): `ClubFanPage.tsx`, `ClubsPage.css`, `ClubJoinButton.tsx`, `VerifyEmailPage.tsx`, `settings/ClubRepresentationPage.tsx`, `GuardianConsentPage.tsx`, `guardian-consent/guardianShared.css`.

## 1. Standing hashes

Same scripts as CH-F25 (FNV-1a over comma-joined ids for the first two; `h = (h*33) ^ c`, seed 5381, ids joined with no separator, for Admin).

| Hash | Before | After |
|---|---|---|
| Sports Hub, first 2057 ids | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Admin, first 2028 ids without `7230:71662` | 241387497 | 241387497 |
| Top-level count | 4526 | 4538 (+12 new frames, 0 backups) |

My before-readings equal CH-F25's after-readings. Each clone was moved to the end of the child order, so the hashed prefixes did not move.

## 2. The twelve new frames (all clones; no existing frame edited, so no backups)

Placed below every existing node: desktop row at y 786200 (x 0, 1560, 3120, 4680, 6240, 7800), mobile row at y 788877 under each desktop frame. 120px between frames, 160px between rows.

| Task | Desktop | Mobile | Cloned from (desktop / mobile) |
|---|---|---|---|
| 1 Club page, disabled club, non-member | `8265:260662` | `8265:260939` | `5841:9365` / `5841:9431` (Club — Fan Page) |
| 2 Club page, disabled club, member | `8265:260801` | `8265:261093` | same |
| 3 Sign-up confirmed, club unavailable | `8265:261464` | `8265:261619` | `5143:6648` / `5531:7284` (Verify Email — 2 Verified) |
| 4 Settings, Club representation, one club | `8265:261685` | `8265:261942` | `5570:7813` / `5570:7887` (Selector) |
| 5a Guardian pending, resend over the limit | `8265:262102` | `8265:262288` | `5108:6630` / `5531:7461` (5 Restricted Pending State) |
| 5b Guardian, resend succeeded ("New request sent") | `8265:262385` | `8265:262429` | `5488:7248` / `5501:8342` (10 Approval Request Resent) |

Names follow the neighbours with a `— clubs QA` suffix. Invented content only: Riverside FC, Sunday League Division 1, England; Riverside United, Premier Division, England; members Alex Kim and Jo Marsh; guardian address `sarah.bello@example.com`.

What changed in each clone, all from the shipped code:
- **1:** "This club isn’t available right now." (Inter Regular 15 on 24 line height, `color/text/secondary`) where Join was. Join hidden as `8265:260674` (desktop) and `8265:260952` (mobile).
- **2:** the Join frame became the Leave button as `ClubsPage.css` has it (`color/background/surface` fill, 1px `color/icon/inactive` border, `color/text/primary`, 600). No unavailable line. Same club and member count as frame 1 so the two compare.
- **3:** heading "Your email is confirmed", subheading "Sign in to continue.", the extra line "The club you picked isn’t available any more, so your account was made without one. You can choose a club in Settings." (same style as the subheading, 8px below it), single button "Sign in". The "What happens next" card is hidden (`8265:261472`, `8265:261627`) because the code has no card on this screen. Frame height cut to the content.
- **4:** lead "You’ve joined one club page. Pick it to make it the club you represent. Its leaderboard is the one you appear on and earn points for. You can change this any time from Settings.", one club (Riverside United, not selected, no "Represented", Save disabled, as the one-club spec has it: no represented club). Hidden: `8265:261800`, `8265:261818`, `8265:262051`, `8265:262069`.
- **5a:** the pending screen unchanged plus "Too many emails have been sent to your guardian. Please try again later." below the two buttons (Inter Semi Bold 16 on 24, `color/text/primary`), 24px gap as the column has it. Frame height grown to fit.
- **5b:** clone only; the existing frame already matches the code (see below).

## 3. Wording and behaviour differences from the brief

1. **Typographic apostrophes.** The code writes `isn&rsquo;t`, `You’ve`, `We’ve` (U+2019). The frames use that character, not the straight one in the brief.
2. **Task 5, success.** The page shows no success line on the pending screen. After a successful resend it swaps to a different screen: "New request sent" with "We’ve emailed a fresh approval request to <guardian email>." under it, the "What happens next" card and "Back to my account". Existing frames `5488:7248` and `5501:8342` already say exactly that, so 5b clones those, not the pending frame.
3. **Task 5, limit.** Shown as the brief says, but as a plain bold line under the buttons (not a card or banner), with Resend still enabled. Only the pending screen uses the server sentence; the declined screen uses the generic "Couldn’t send that just now. Please try again shortly." (not drawn, not asked).
4. **Brief's Join/Leave pattern frames.** `5841:9240` is "Clubs — Browse — Desktop"; no frame in the file draws Leave. The Leave button was built from the CSS.
5. **No `[COPY PENDING ...]` tag** is on any of these pages' strings; none drawn.

## 4. Could not be matched, or left as found

- **No existing sign-up-confirmed frame.** Frame 3 is the "Verify Email — 2 Verified" scaffold re-worded to the code. The navbar stays "signed in" as on its source; the real page has no session after sign-up, so a visitor navbar would be nearer. Not changed.
- **Club page mobile navbar** is a 428-wide instance in a 390 frame, so the avatar is clipped (inherited from `5841:9431`).
- Not drawn: in-flight states ("Joining…", "Sending…"), tablet, dark mode, the declined-screen limit message. Frame heights on 1 and 3 and 5a were left to hug content or grown to fit; the Settings frames keep the shell's fixed height.
- Not checked in a browser. Clones also carry their sources' hidden ARCHIVED layers.

## 5. Checks on the twelve frames

Text under 12px: 0 (visible text, outside instances). Solid fills or strokes not bound to a variable, outside instances: frames 1 and 2 have 3 each (source 5); frames 3 to 5 have 0. Every paint I added is bound (`color/text/secondary`, `color/background/surface`, `color/icon/inactive`, `color/text/primary`). No new colour. Frames within 80px of another top-level node: 0. Screenshots viewed: 1 desktop and mobile, 2 desktop, 3 desktop, 4 mobile, 5a desktop and mobile, 5b mobile. Structure only, not viewed: 2 mobile, 3 mobile, 4 desktop, 5b desktop.
