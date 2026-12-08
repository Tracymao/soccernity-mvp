# Media report panel: Cancel border (A14-A)

Decision Log #846, register Section 385, branch `sprint-6/web-media-report-cancel-border`. Dev, CSS and one class name. Pull request not merged.

## What changed
- `PostMedia.tsx`: the Cancel button of the "Report this picture/video" panel gets a second class, `media-report__cancel` (class name only; copy, order and handlers untouched).
- `MediaUpload.css`: `.media-report__buttons .media-report__cancel { border-color: var(--sn-brand-navy) }`. Hover border is also navy (the 12% green tint fill is unchanged). The disabled look (grey fill, grey border) is restated so the new rule does not override it.

## What did not change
`.media-item__action` (Remove, Cancel upload, Retry keep the 60% `--social-border`), the 40px height, 16px padding, focus ring, pressed state, reduced-motion rules, Submit report, every string, button order, and every report rule. The Report dialog's own Cancel is untouched (48px).

## Values and contrast
- Border: 1px `var(--sn-brand-navy)` (#282E65) on white: 12.58:1 (computed from the WCAG luminance formula).
- Computed style in headless Chromium (script run once, Chrome killed after): panel Cancel before `color(srgb 0.494 0.508 0.638)` 1px, 40px; after `rgb(40, 46, 101)` 1px, 40px. Report dialog Cancel `rgb(40, 46, 101)` 1px, 48px, at 1280 and 390. The two now draw the same border.

## States
The panel's Cancel exists only in the confirm panel (picture and video share it). The daily-limit sheet has Close and "Report the post or person", no Cancel, so it is identical before and after (still shot as asked). The "urgent" stage shows the Report dialog, whose Cancel was already navy.

## Screenshots (`docs/screens/web-media-report-cancel-border/`)
`panel-picture-{before,after}-{1280,390}.png`, `panel-video-…`, `limit-sheet-…`, `dialog-with-panel-…` (16 files). Read at full size: 4 (panel-picture-after-1280, panel-picture-before-390, limit-sheet-after-390, dialog-with-panel-after-1280). The other 12 were not opened; their computed styles came from the same run.
Taken in a throwaway Vite harness (not committed) mounting `PostMedia` and `ReportAction` with every API call mocked; the picture is a placeholder, the video file 404s (the panel does not depend on it), so these are not full feed-card screenshots.

## Tests and checks
Two assertions added to `communityPremium.test.ts` (Cancel navy and equal to the dialog's; `.media-item__action` unchanged). That file alone, one worker: 117 passed. `tsc --noEmit` and eslint on the touched files: clean. No full suites, build or e2e.

## Code only (for the Figma builder, A14-D)
Panel Cancel with full navy border: `panel-picture-after-1280.png`, `panel-video-after-390.png`.

## Not checked
Real phone, Safari, Firefox, a screen reader, keyboard-only, forced colours, real API responses, the whole feed card, hover and pressed states (only the CSS was read, not screenshotted), the other 12 screenshots at full size.

## Noted but left out
Panel buttons are 40px and the dialog's 48px by decision. `npm ci` was needed to run the checks; no lockfile change.
