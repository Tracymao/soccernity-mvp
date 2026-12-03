# Figma: guardian frames follow round B, part 2

Decision Log #692, register Section 269, branch `figma-guardian-round-b-2`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changes. Light mode only.

Source of truth: `apps/web` on `main` and `docs/screens/guardian-round-b/`. Rules and checks follow `docs/figma-guardian-round-b-1-report.md`.

## Frames restyled in place (44)

| Group | Frames | Count |
|---|---|---|
| Change Guardian Email | `5498:7164`, `5501:8536` | 2 |
| Guardian reinstatement, desktop and mobile | `7588:123751` to `7588:124124` | 20 |
| Guardian team approval, desktop and mobile | `7588:123545` to `7588:123736`, `7607:138418` to `7607:138502` | 16 |
| Guardian team approval, network failure | `7626:154688`, `7626:154716` | 2 |
| Guardian, Feature on Home | `7502:102811`, `7502:102833`, `7502:102844`, `7502:102862` | 4 |

Two differences from the brief:

- The brief said thirteen reinstatement pairs. The range holds **ten pairs**. The consent screen with reinstatement notice (`7588:124141`, `7588:124261`) was done in part 1. No other reinstatement frames were found by name.
- The **network failure pair** is outside the listed ranges. It was included because the brief asked for all team approval pairs and part 1 reported it still had the old look.

Not touched: the email block `7502:102880`, and the roster, profile and admin frames.

## What changed

- **Type:** titles Montserrat 600 32/40 (26/32 mobile); lead and body 16/24; card titles 18/24; field labels 14/20; error lines Inter 600 16/24.
- **Controls:** buttons and fields 48 (52 stacked), radius 8, field border `color/border/field`, outline buttons navy 1.5, `elevation/card`.
- **Links:** navy Inter 600 with a 2px green underline, 44 high.
- **Cards:** reinstatement card radius 16, padding 24 (20 mobile), gap 24, `elevation/card`. Team card radius 12, gap 16.
- **Spacing:** column gap 24; 8 between title and lead; 32 under a team or clip page header.
- **Loading:** the reinstatement "Checking the link" card is as tall as the captured one (435 desktop, 407 mobile loading area).
- **Mobile:** the ten reinstatement headers went from 64 to 90, as the app and the other guardian frames show. A header was added to the clip approval mobile frame, which had none.
- **Change Guardian Email:** already close. Only the card gap (20), one label gap (8), the notice line height (20) and the mobile top offset changed.

## Copy brought to the code

- `[COPY PENDING LEGAL REVIEW]` added where the page prints it: reinstatement and team approval screens. The frames did not carry it.
- Clip frames: curly apostrophes, no quotation marks round Talents, "Nothing else changes on the account."

## Archived (hidden, not deleted)

The "Done" button rows on the clip "Allowed" and "Not allowed" frames (`ARCHIVED — Actions`). The page has no such button.

## Layers added

- A "Heading" wrapper (title and lead, gap 8) on 18 reinstatement frames and 4 clip frames.
- The mobile header on `7502:102833` (11 layers).

## Judgement calls (veto-able)

- **Button shadow:** `elevation/card` at rest, as in part 1. The code shows it on hover only, so the captures show flat buttons. This is still the one open choice across both parts.
- **Sample names** in the frames were kept (Ade, ayo_7, Ring Road Rovers, sarah.bello@example.com). The captures use others.
- **Error text on "Could not check the link"** stays "Something went wrong. Please try again." The capture shows a server message for a 500.

## Not matched

- **Change Guardian Email is signed in.** The frames keep the simple logo header; the app shows the full navigation bar.
- **No frames for states the captures show:** change email (approved, closed, field error, load error, sending) and clip (already approved, link error). None were added.
- **Video player:** the clip approval frames draw no video. The page shows one when the request has a video; the captures show none.
- **Top loading bar** on the loading captures is not drawn.
- **Server error texts** ("This request can’t be approved right now.", "Couldn't reach the Soccernity server.") were not checked against the API.

## Comparison with the captures

Compared by eye for the same page state: change email (desktop and mobile), reinstatement request, missing email, sent, checking, check error, link expired, window closed, reinstated and not given, team ask, loading, approved, cancelled, dead link and load error, clip ask, allowed and not allowed. Not every state was compared at both widths. "Too many attempts" and the three team action error states have no capture and were looked over only.

## Checks

- Top-level count 2815 before and after; hash of all top-level ids, in order, unchanged. Queue content `5794:8710` 1100x620.
- 44 frames: no visible text under 12px (logo lockup excepted), no overlapping text, nothing outside its frame, no unbound paint outside the logo vectors, no top-level frame overlap. One text weight was fixed after this audit (the "Could not check the link" error line).
- Every frame was screenshotted.
- **Removal check, all 2815 top-level nodes:** layers were counted per block of 100 without descending into instances (a layer inside an instance cannot be deleted on its own). Every block matched except the two holding the added layers: +15 (clip frames) and +18 (reinstatement frames), which is the 33 layers listed above. This covers nodes 0 to 599, which part 1 could not compare.
- Part 1's two recorded hash values were not reproduced, because their formula is not recorded. The comparison here is before and after within this pass.
