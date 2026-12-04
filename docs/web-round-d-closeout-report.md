# Web Round D close-out: the guardian "approval link can't be used" page and the open Round D items

Decision Log #699, register Section 276. Branch `sprint-6/round-d-closeout` (the harness assigned `claude/serene-wright-nrab0p`; work was done on the named branch). Web only. No schema, API, route or consent wording change; one new page. No new colour, no new dependency. PR opened, not merged.

The new page's wording is the Figma frame's, shipped without the pending-copy tag at the founder's instruction (it has not been seen by counsel).

## What I built

### A. "This approval link can't be used" (Figma frame 12, `5533:7264`)

- New file `apps/web/src/pages/guardian-consent/GuardianConsentLinkUnusable.tsx`, rendered by `GuardianConsentConfirmPage.tsx` in place of the form when the request-summary lookup is refused.
- "Refused" means exactly one thing: an `AuthApiError` with status 400. The server answers every dead token (unknown, expired, used, replaced, declined, withdrawn, over-long, missing) with a 400 from `GuardianConsentSummaryService.reject()`. A network failure (no status), a 429 and a 5xx are not treated as a dead link, so the form still shows for them. New helper `guardianLinkUnusable(error)` in `apps/web/src/api/auth.ts`; `guardianConsentRejection` itself is unchanged.
- If the server's 400 carries its own sentence (anything other than the generic text) it is the first body line, above the page's own lead. Note: the summary endpoint only ever sends the generic text today, so this branch is exercised by the unit test and one mocked screenshot, not by the real server (the declined and withdrawn sentences come from the POST routes, which still show them inline).
- Wording is the frame's, with the name written as "the account holder": title "This approval link can’t be used"; lead; "What to do next"; three blocks. Curly apostrophes, as the sibling pages use in titles and `&rsquo;` in body text. No "Done" button, no form, no controls, no links.
- Same shell as the page's own "Thank you" state: it renders the children of `.consent-page__column`, so it reuses `consent-icon-circle`, `consent-page__header`, `consent-card`, `consent-row` and the shared title and card rules in `guardianShared.css`. No style was copied. The only CSS change is the focus rule in `guardianShared.css`: `.gw__heading:focus` became `:is(.gw__heading, .consent-page__heading[tabindex="-1"]):focus` (no outline on a heading that takes focus programmatically).
- Accessibility: the `h1` takes focus on load (`tabIndex={-1}` plus an effect); it is the only `h1` (measured: 1); "What to do next" is an `h2`; zero buttons, forms, links and checkboxes (measured).
- The inline error after submit is unchanged, and still shows if a token dies between load and press (tested).
- **Tripwire: `consent-screen-version.spec.ts` passes unchanged** (7 of 7), run after Part A and again after Part C (which edits the same file). `CONSENT_SCREEN_VERSION` is still `v8` and the recorded hash is untouched. The new component's text is in a separate file, and the only additions to `GuardianConsentConfirmPage.tsx` are an import, a state variable, a catch handler and a conditional that renders a tag with no text. Part C adds an `svg` and a `span` with no text.
- Pending-copy: the first commit tagged the four sentences (lead and three block bodies) with `[COPY PENDING LEGAL REVIEW]` and added four manifest rows, as the convention says. The founder then asked for the tags to come off, so a follow-up commit removed the tags and the four rows. No string in the new file is tagged, the manifest is empty again, and `npm run check:pending-copy` is not blocked by this PR. The sentences have not been reviewed by counsel.
- Tests added to `GuardianConsentConfirmPage.test.tsx` (new describe, 8 cases): dead link shows the page and not the form (one `h1`, no checkbox, no button, no link, no form, no consent text); focus moves to the heading; server sentence is the first body line; no tag; network failure, 429 and 500 still show the form; inline error after submit still appears and the page does not. No existing test expected the form on a dead link (the default mock there rejects with a plain `Error`, which still shows the form), so none needed updating.

### B. Signup shell (`SignupSplitScreen.css`)

1. Rings: centred on the pane's bottom-right corner, `width: min(70%, 480px)`, `transform: translate(50%, 50%)`, `right: 0; bottom: 0`, so they bleed off the bottom and right edges only. Same stroke, colour and count (the component is unchanged). Smaller: the largest radius is 168px at a 961 viewport, up to 240px from 1440, against 372 to 928 before.
2. Right-panel `h2`: `600 30px/38px var(--sn-font-display)`. Measured on both steps at all five widths: Montserrat, 600, 30px, 38px.
3. Literal colour: both `rgba(123, 185, 41, …)` fallbacks (alpha 0.08 and 0.20, neither equal to `-12` or `-28`) became `color-mix(in srgb, var(--sn-brand-green) 8%, transparent)` and `… 20%, …`. Those fallbacks never apply in practice (`--signup-green-tint` is always set inline); the values are kept identical. `authForm.test.ts` now checks this file for literal colours.

### C. Guardian approval checkbox

- Uses the shared checkbox of `authForm.css`. That sheet had it as `.sn-login__check`; the selectors now also list `.auth-check` / `.auth-check__tick` (neutral name, same rules; Login is unchanged). Still a real `<input type="checkbox" id="consent-confirm-checkbox">` with the same label and handler; "I consent" stays disabled until it is ticked (measured: disabled unticked, enabled ticked).
- `GuardianConsent.css`: the old `.consent-checkbox-row input { 22px }` rule is gone (it would have fought the shared 24px); the row only places the box. The label is `min-height: 44px`, `display: flex`, `flex: 1`, so the whole text line is the tap target (measured 45px at 1280, 113px at 390 where it wraps).
- Measured in Chromium: box 24 x 24, `appearance: none`, border 1px navy-60% mix, radius 6px (`--sn-radius-sm`), checked fill `rgb(123, 185, 41)` with the tick visible, keyboard focus outline `solid 2px rgb(40, 46, 101)`.
- Other guardian pages with a native checkbox: none. Searched every `type="checkbox"` in `apps/web/src`: the withdrawal, reinstatement, team, clip, change-email and feature pages have none (the others are Login, Post composer, Own-post menu, Report, report context and Feature-on-home, none a guardian page). A test now asserts no `pages/guardian-consent` component draws a native checkbox.

### D. Club Picker search placeholder

- `text-overflow: ellipsis` on the input and its placeholder; at 360px and below the bar's side padding goes 16px to 12px and the icon-to-text gap 12px to 8px.
- Honest note: in this Chromium, with Inter loaded, "Filter loaded clubs by name" is 208px wide and **fitted at 320 even before the change** (input 212px). So the mid-word clip is not reproducible with Inter here; it is a font-fallback or other-browser symptom. I reproduced it with a wider face (DejaVu Sans, as on a device where Inter has not loaded): before, it cut to "by na"; after, it ends "by n…" with more room. Both are saved as `club-search-320-wide-font-before.png` and `-after.png`. After the change at 320 the input is 224px (12px more) and the full text fits with 16px spare.

### E. Change Guardian Email states

Captured (API mocked in the browser): approved, closed, load-error, sending, field-error, plus `form` (the loaded form), `select-focused`, `select-chosen` and `select-disabled` (the select is disabled while sending, opacity 0.6; it looks like the sending shot, saved separately as asked). "Closed" is mocked as consent status `expired`. The sending shots show the app's own top progress bar (`sn-route-progress`), which is real. Both widths for each.

## Screenshots

All in `docs/screens/web-round-d-closeout/`, real Chromium, reduced motion on, every API call mocked with `page.route`. Files: `link-unusable-expired|used|malformed|declined-sentence-{1280,390}`, `link-network-failure-form-{1280,390}`, `age-gate-` and `guardian-details-{961,1024,1280,1440,1920}`, `age-gate-denied-961`, `register-1280`, `guardian-checkbox-{unticked,ticked,focused}-{1280,390}`, `club-search-{320,360,390}`, the two wide-font club shots, and the Change Guardian Email set (`change-email-{approved,closed,load-error,sending,field-error,form,select-focused,select-chosen,select-disabled}-{1280,390}`).

I opened every one of them. About half I read at full size (the expired and declined link pages, the network-failure form, age gate 961 and 1280, guardian details 961, the checkbox focused and ticked shots, club search 320, the wide-font pair, and several Change Guardian Email shots); the rest I checked on contact sheets at 300 to 640px wide, which is enough to judge layout, the rings and the checkbox state but not small text. The eight dead-link shots were retaken after the tags came off (the network-failure form shots never contained the new page). Two other sets were retaken after I looked: the rings shots (first taken viewport-only, which hid the corner) and the two "sending" shots (a full-page capture misplaced the app's fixed progress bar).

The expired, used and malformed shots are visually identical on purpose: the server sends the same 400 for all three, so the page cannot tell them apart; only the token in the URL differs.

## Measured sizes

- Dead-link page h1: Montserrat 600 32/40 at 1280, 26/32 at 390; row body Inter 14/21; no horizontal scroll at either width (scrollWidth equals the viewport).
- Signup right-panel h2: 30/38, all ten step/width pairs.
- Checkbox: 24 x 24; label 45px (1280) and 113px (390); focus outline 2px.
- Club search at 320 / 360 / 390: input 224 / 268 / 286px wide; placeholder 208px; padding 12/12/16; gap 8/8/12.
- No horizontal overflow (document scrollWidth equals the viewport) on the dead-link page at 1280 and 390, the signup steps at the five ring widths, and the Club Picker at 320, 360 and 390. Other pages and widths were not measured.

## Contrast (computed, not measured on screen)

From the real token values and the border mix in `authForm.css`, the same arithmetic as `authContrast.test.ts`, which now holds these:

| Pair | Ratio | Minimum |
|---|---|---|
| Checkbox border (navy 60% on white = rgb 126,130,163) on the green-tint row (239,247,229) | 3.41 | 3 |
| Checkbox border on white | 3.74 | 3 |
| Navy tick on the green fill | 5.28 | 3 |
| Navy focus ring on the green-tint row | 11.45 | 3 |
| Navy label on the green-tint row | 11.45 | 4.5 |
| New page lead and block bodies (secondary text on white) | 4.99 | 4.5 |
| Navy check on the green-tint-28 row icon | 9.98 | 3 |

## Rings: what I checked, per width

A script in the browser read every rendered line box of the right-pane copy (`Range.getClientRects` on the `h2` and `p`) and the real ring box, then took the distance from the ring centre to the nearest point of each line box and compared it with each of the four ring radii (a ring crosses a line when its radius falls between the nearest and the farthest corner distance). Before the change: crossings at every width (for example at 961 the 372, 279 and 186px rings crossed the paragraph). After: zero crossings.

| Viewport | Pane | Largest ring radius | Smallest gap, ring line to nearest text line (heights 600, 800, 1080, both steps) |
|---|---|---|---|
| 961 | 481 | 168px | 169px |
| 1024 | 512 | 179px | 164px |
| 1280 | 640 | 224px | 149px |
| 1440 | 720 | 240px | 155px |
| 1920 | 1200 | 240px | 332px |

A wider sweep (961 to 1920 in 60px steps, plus 1920, both steps, height 800: 34 cases) found zero crossings and a minimum gap of 146px. Ring stroke is 2px, so it is nowhere near touching. The below-minimum-age screen (Age Gate "Come back when you're older") shares the same rings; checked once at 961.

## Not checked

- A real phone, Firefox, Safari (the mid-word placeholder clip in particular may only show there), a screen reader, keyboard-only navigation beyond Tab and Space on the checkbox.
- Real API responses for each dead-link case (everything is mocked; the real server returns the same generic 400 for all of them, read from the service, not called).
- The native `select` open list (headless Chromium does not draw it).
- The Figma frame side by side at pixel level: I read its text and compared the screenshot by eye; no overlay was done.
- Full test suites, build, e2e (not asked for). `npm run build:release` and `check:pending-copy` were not run; with the tags removed they should no longer be blocked by this PR, but I did not run them.
- Reinstatement links: the page shows the new state if the summary rejects a reinstatement token; not exercised.

## Decisions for you

1. **Resolved: tags removed.** The first commit followed the convention (tagged, four manifest rows), which would have failed `npm run check:pending-copy` on a release build. The founder chose to ship untagged; the follow-up commit removed the tags and rows. The sentences are the Figma frame's and have not been seen by counsel.
2. **Wording on reinstatement links.** If a guardian opens a reinstatement link that the summary rejects, they will see "This approval link can’t be used" and "approval request" wording. Left as is; the reinstate page has its own earlier check, so this should be rare.

## Noted but left out

- The 5xx case keeps today's behaviour (form shows). A guardian on a dead link during a server outage still gets the old inline error after pressing a button.
- `/login` and `/forgot-password` title sizes at 390 in the dev server (from the Round D report) were not touched.
- The Build Plan docx has no #699 row (the repo's Decision Log lives there; this PR records #699 in the register and status log only).
- The Figma side of frame 12 and the Change Guardian Email state frames are the Figma builder's prompt, not done here.
- `GuardianConsent.css` still uses the older `--consent-*` variables and literal "Inter" font names in places; not touched.
