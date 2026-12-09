# TRN-4J1: reviewers can see the age-proof document, and Approve waits for it

Fixes finding 1 (Blocker) of `docs/trn-4i-staging-report.md`. Decision Log #825, register B-424, Section 362. Agent: backend-api. Pull request not merged.

## What was wrong

On the Admin site an age-proof image showed only its alt text and a PDF a broken frame, and Approve stayed enabled. Approving deletes the file, so a reviewer could approve an age they had not seen. Cause: the Admin Content-Security-Policy in `render.yaml` had no `blob:` in `img-src` and had `frame-src 'none'`, while `AgeProofReviewPage.tsx` shows the file from `URL.createObjectURL` in an `<img>` or `<iframe>`.

## What changed

- `render.yaml`, both Admin sites (staging and production): `img-src` gains `blob:`; `frame-src 'none'` becomes `frame-src blob:`. Nothing else in either policy changed; the web sites are untouched.
- `services/api/src/render-static-sites.spec.ts`: admin case now requires `frame-src` to equal `blob:` only and `img-src` to contain `blob:`; `default-src` and `object-src` stay `'none'`; the no-Stripe and no-service-worker checks stay. `docs/deployment.md` updated to match.
- `AgeProofReviewPage.tsx`: Approve is disabled until the image's `load` or the PDF frame's `load` has fired. If the file cannot be fetched or the image cannot display, the page says "We couldn’t show this document, so it can’t be approved. Try again, or reject it." with a Try again button, and Approve stays off. Reject and "Suspected illegal imagery" are never gated. The object URL is still revoked on Back and on retry; nothing goes to storage. This one message replaces the old "The file could not be loaded" lines.

## Other pages with the same cause

None. `URL.createObjectURL` is also used in `two-factor/downloadText.ts` (an anchor download, not an image or frame). The admin `<video>` elements play `https` media hosts that `media-src` already allows. There is no other `<iframe>`, `<object>` or `<embed>` in `apps/admin`. Nothing else was widened.

## Specs

- `render-static-sites.spec.ts`: 42 passed.
- `apps/admin/src/pages/tournaments`: 362 passed (19 files), 9 new in `ClearanceAdmin.test.tsx`: Approve disabled while loading and before `load`, enabled after; a press before `load` sends nothing; disabled again with the message on image `error`; disabled on a failed fetch; Try again refetches and revokes the failed copy; a PDF frame needs its `load`; Reject and the set-aside button enabled in every state; Reject works when the document could not be shown; nothing stored and the URL revoked on leaving. `tsc --noEmit` clean.
- Writing the error spec found a real bug in the first draft (an `error` after a `load` was ignored); failure now always wins.

## Seen in Chromium (local)

Built Admin site served locally with the staging Admin header read from the new `render.yaml`; API calls answered by the test.

- Valid 480x320 PNG: displayed (natural width 480), Approve enabled, a click sent the approve call (`docs/screens/trn-4j1/local-valid-image-shown.png`).
- Corrupt PNG: message and Try again, Approve disabled, Reject and set-aside enabled; Try again with a good file showed the image and enabled Approve (`docs/screens/trn-4j1/local-image-fails-message.png`).
- 500 on the file route: same message, Approve disabled.
- Control, same page under the old `main` header: the image was blocked (CSP console message) and the page showed the message with Approve disabled, so it fails safe even if the header is wrong.

## Not verified

- **A PDF in the frame.** Headless Chromium cannot show a PDF in a frame, so this was not checked here. The frame's `load` event is also a weaker signal than the image's: it says the frame finished loading, not that the PDF rendered. It has to be re-checked on staging after deploy.
- Staging and production were not opened. Production changes only when the founder merges and Render deploys.

## For the founder after deploy

Re-run steps 4 and 6 of the TRN-4I1 pass on staging, with an image proof and a PDF proof.
