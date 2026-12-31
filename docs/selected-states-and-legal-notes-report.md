# Selected states in dark, and change notes off the Terms and Privacy pages

2026-12-31. Register Section 582, Decision Log #1054.

## 1. Selected states in dark (founder decision)

In dark, a selected toggle or tab that was filled navy (or filled white) is now filled green with navy text and icons, like a main button. It uses `--sn-button-primary-bg` and `--sn-button-primary-text`. In light those two tokens equal the colours used before, so light does not change.

**Changed, web:** Home league tabs; Banter filter chips and "add topics" chips; Blog category tabs; Community group type control; Grassroots segmented controls; Leaderboard segments; Search chip (phone) and the suggested "Following" button; Settings Light / Dark / System; the "Alert on" bell (its own navy bell icon in dark); contest "Voted" button; Match Centre commentary, stats and video chips, and the selected player toggle.

**Changed, admin:** Profile Light / Dark / System; the tournament segmented controls.

**Left as they are:** underline tabs; the admin side menu and its narrow "Menu" button; switches and Sports Hub pills (already green); radios, checkboxes and green-tint selected rows. The admin contest screen has two unused chip styles (`.ct-chip`, `.ct-phase-chip`); no screen uses them, so they were not touched.

**Figma (section "DARK MODE" only):** 20 layers on dark frames rebound to `color/button/primary-bg` and `color/button/primary-text`: home league tab, blog tab, search chip, group type and opponent type controls, leaderboard segments, admin "Per area / Overall", and the on bell. Nothing created or deleted; node counts and the top-level id hash match before and after. Light frames were not touched. There is no dark frame for the Light / Dark / System control, the Banter or Match Centre chips, "Voted", the player toggle or "Following" in its selected form, so there was nothing to change for those.

Screenshots (mocked data): `docs/screens/selected-states-dark/`.

## 2. Change notes on the Terms and Privacy pages

`apps/web/src/pages/legal/legalSlice.ts` now strips the notes when the pages are built. The source document is not edited. The "Draft, not approved" warning and the `[PROPOSAL]` and `[OPEN]` markers stay. The banner now shows the version number only.

Page text, before and after: Terms 31,956 to 31,277 characters; Privacy 48,825 to 47,349. Afterwards neither page contains `[v0.` or `**`.

**Wording kept from inside a note (one):** Privacy section 6 had a note "[v0.18 CHANGED — built state (B-246); OPEN: no engineering audit of what the web app stores is recorded, Part C row 15]". The open point stays on the page as "[OPEN: no engineering audit of what the web app stores is recorded, Part C row 15]".

**One note to check:** the #492 note (Terms 7.9) said: "the 'Appeal a suspension' category is on the Contact Us form and staff can record an appeal in the Admin Console". It was removed as an internal note; the policy sentences beside it already give the appeal route.

### Every removed passage

"Built" below means the note ends `"not yet built" marker removed`.

Terms:
1. Banner: "0.24 (draft, still NOT APPROVED). Earlier versions: v0.1 drafted 2026-09-05; v0.2 applied counsel's)." now reads "0.24)."
2. 3.2: [v0.18 CHANGED — #370: built]
3. 3.7: [v0.18 CHANGED — #368: built]
4. 4.3: [v0.18 CHANGED — #479]
5. 4.3: [v0.18 CHANGED — built state] (two-factor)
6. 4.4: [v0.18 CHANGED — #369: built]
7. 6.3: [v0.17 CHANGED — #525, #530]
8. 7.3: [v0.18 CHANGED — built state]
9. 7.6: [v0.17 CHANGED — #525, #530]
10. 7.9: [v0.18 CHANGED — #492, built state: the "Appeal a suspension" category is on the Contact Us form and staff can record an appeal in the Admin Console]
11. 8.3: [v0.17 CHANGED — #525, #530]
12. 9.1: [v0.18 CHANGED — #371: built]
13. Stray `**` around these notes, including "username**," and "adults**:".

Privacy:
1. Banner: the same version history as in the Terms.
2. 1.1: [v0.18 CHANGED — #369: built]; stray "hashed**:"
3. 1.3: [v0.18 CHANGED — #371: built]; [v0.17 CHANGED — #525, #530]
4. 1.8: [v0.18 CHANGED — #368: built] (the "[OPEN: counsel to confirm]" beside it stays)
5. 1.9: [v0.18 CHANGED — #479]; [v0.18 CHANGED — built state]
6. 3: [v0.18 CHANGED — #370: built]
7. 4.2: [v0.18 CHANGED — #372: built]
8. After "minor": [v0.18 CHANGED — #373: built]
9. Providers, Cloudflare: [v0.19 CHANGED, #536, #541]
10. Providers, Amazon: [v0.18 CHANGED — #371: built]; [v0.17 CHANGED — #524, #525]; [v0.22 CHANGED, accounts live, 2026-11-23]; [v0.23 CHANGED, Rekognition key configured and API deployed, 2026-11-23]
11. Providers, MaxMind: [v0.18 CHANGED — #368: built]
12. Providers, Sentry: [v0.19 CHANGED, #536, #541]; [v0.22 CHANGED, accounts live, 2026-11-23]; [v0.23 CHANGED, Rekognition key configured and API deployed, 2026-11-23]; [v0.24 CHANGED, Sentry DSN held by the deployed API, both environments deployed, 2026-11-23]
13. Providers, Render, Neon and Upstash: [v0.19 CHANGED, #536, #541] (twice)
14. End of section 5: [v0.18 CHANGED — #479]
15. 6: "v0.18 CHANGED — built state (B-246);" (the open point stays)
16. 7: [v0.18 CHANGED — #371: built]
17. Retention table: [v0.18 CHANGED — #368: built]; [v0.17 CHANGED — #525, #530]; [v0.18 CHANGED — #534: the figure is configuration and is not stated in the public text]
18. Stray `**` around these notes.

## Seen on the pages, not changed (not in this task)

- Other text that reads as internal is still shown: references such as "(Decision Log #…)" and "Build Plan Section …", and italic notes such as "Founder states counsel agrees…".
- Two bullets in Privacy section 7 break mid-sentence, because of how the page renderer reads continuation lines. They did so before this change.
- A later note numbered "[v1.…]" would not be stripped; the rule covers "[v0.", as asked.

## Checks

- `tsc --noEmit` and ESLint: web and admin pass.
- Targeted tests, one worker: web 21 files, 1,040 tests; admin 3 files, 19 tests. All pass. New tests: neither rendered page has `[v0.` or `**`, and each note shape is stripped.
- Not run: the full suites, end-to-end and integration tests, a release build.
- Not checked: real phones, Safari, Firefox, a screen reader, the live site, per-node counts for the whole Figma page (the dark section was counted).
