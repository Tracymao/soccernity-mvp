# Figma: core auth close-out

Decision Log #687, register Section 264, branch `figma/auth-closeout`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changes.

Source of truth: `apps/web` on `main` (`7972eb6`), `docs/screens/auth-premium/` and `docs/screens/auth-closeout/`. This closes the "Not matched or not checked" list of `docs/figma-auth-premium-report.md`.

## Changes

- **Link Sent** (`5474:7077`, `5474:8375`): "Check your email", gap closed. The subtitle is hidden and renamed ARCHIVED.
- **Selects** (`1565:2435`, `1629:2517`, `6626:22214`, `6626:22220`, `5111:6660`, `5539:7389`): 20px `brand/navy` chevron, 16 from the right. Height, border and placeholder were already right.
- **"Auth form primitives" `7578:115694`:** new row with the select at rest, focus and open with a value. The open list belongs to the browser and is drawn for reference only.
- **Username Review, twenty frames:** white surface root; heading left-aligned; the review card for each state; then picture, cover, name, username with hint, date of birth, country, bio, club and Continue.
- **Flagged frames `6672:29235`, `6672:29251`:** now full pages (390x1947, 1440x1935) as in `create-profile-flagged-*`. The existing Bio and Preferred Club groups are kept.
- **Login and Register mobile** (`1625:2303`, `1625:2333`): spacing, 16px side padding, 16px footers, left-aligned Register terms and footer. Heights 844 and 874.
- **Age Gate, Below Minimum Age, Guardian Details** (six frames): 12 from eyebrow to title, 8 to subtitle, 32 to the form. Mobile eyebrow 40 below the top bar; the three mobile frames now have 16px side padding (358 wide).
- **Create Profile** (`1498:2303`, `1629:2449`): the "Pictures are checked automatically…" note is hidden and renamed ARCHIVED (off the page since CH-H13), and the pending-copy tag is removed from the date of birth hint. Mobile now has 16px side padding (358 wide), the app's title and picture spacing and a 194 high Bio box; height 1547. "(Optional)" on Country, Bio and Preferred Club is secondary colour on both. The title and subtitle, and the picture label and control, are each wrapped in a new frame; the existing ids are unchanged.

## New frames (4)

| Frame | id |
|---|---|
| Create Profile — Images Chosen desktop | `7615:139906` |
| Create Profile — Images Chosen mobile | `7615:140169` |
| Continue — Error desktop | `7615:140257` |
| Continue — Error mobile | `7615:140270` |

There was no Continue column on the page, so all four are in the two Create Profile columns, below the existing frames.

## Differences from what the frames showed before

- `[COPY PENDING LEGAL REVIEW]` is removed from the twenty-two Create Profile review and flagged frames and from the Register mobile date of birth hint. The page does not print it; R108 (2026-11-22) cleared the tag from the reviewed strings.
- State 06 (Reinstated): the page shows no card, so the "Your username is back" card is hidden and renamed ARCHIVED (desktop and mobile).
- State 02: the message box is empty with the focus ring, as in `username-review-form-*`. States 03, 09 and 10 keep the typed message.
- Review states show a sample name and an empty username (the name was removed). State 06 and the flagged frames show `amara_10`.
- The flagged frames include the "Ask for a review" card because the capture does.

## Moved

- Overlaps from the premium report: "Auth form primitives" moved up, clear of rectangle `1870:2741`; `NOTE — B-006 mobile` moved down, below Create Profile mobile. No other frame was moved for them.
- Because the frames grew: the ten mobile review frames moved from y 196500 to 196100, and the two flagged frames moved right (x 68573 and 69043).

## Checks

- Standing hash 1857274486. Queue content `5794:8710` 1100x620.
- Top-level count 2694 before and 2698 after. The brief's 2620 was the count before later passes added frames.
- 40 touched or new frames: no visible text under 12px (logo lockup excepted), no overlapping text, no text outside its frame.
- No top-level frame overlap involving the review, flagged, new, primitives or restyled frames or the B-006 note. Rectangle `1870:2741` still sits under its own "Auth Pages" label, as intended.
- Colours are existing variables, apart from three literal navy paints and the existing illustration gradient (also used behind the taller illustration panes).
- All twenty review frames and the two flagged frames were screenshotted and compared. Light mode only.

## Not matched

- The pending-copy chips on the age and guardian frames are left in place.
- The pictures in Images Chosen are plain shapes standing in for the capture's sample image.
