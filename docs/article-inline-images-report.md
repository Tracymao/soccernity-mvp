# Images inside the article text (A17-C)

Decision Log #866, build register Section 404, B-455. Branch `sprint-6/article-inline-images`. Founder decision 2026-12-09. Pull request not merged by the agent. Numbers 866 and 404 were free on `main` when checked; sections 402 and 403 are held by the two other open A17 pull requests.

## What changed

- **Design followed as given.** Marker is a line of its own, exactly `[[image:N]]` (1 to 5); inside a sentence it stays text. API refuses with 422 and a plain message: more than 5 images, missing or over-long alt (1 to 200), caption over 200, duplicate marker, unplaced image, marker with no image or out of range. No reason to change the design was found.
- **API (`admin-content`, `blog`):** table `ArticleImage` (articleId cascade, mediaAssetId restrict, alt, caption, position, width, height; unique on article and position). `POST` and `PATCH /admin/articles` take `images`. The PATCH re-checks text and images together, so a text edit cannot orphan an image. Replacement is one transaction. Public `GET /articles/:id` returns `images` and the unchanged body; list and excerpt ignore markers (also a marker typed into a curated excerpt). Share previews use that excerpt, so they are clean too. Migration `20261214110000_article_inline_images`, additive, not run against any database in this pass.
- **Admin:** the disabled "Upload Images" block is replaced by an **Images** area under the body: Upload image (through the Media library's own upload endpoint, no second path), Choose from library (the cover picker's panel, now exported), "N of 5", and one row per image with thumbnail, Alt text (required), Caption, Insert in text (marker on its own line at the cursor; disabled once placed), Remove (also removes its marker and renumbers later ones). Save and Publish stay off while any image is unplaced, lacks alt text, or a marker points at nothing; a line says why. Excerpt and cover image fields untouched. There is no article edit screen in the admin (only `articles/new`), so there was nothing to give the same editor; the PATCH accepts images for when one exists.
- **Web:** `ArticleBody` replaces the paragraph split: marker lines become `<figure>` with `<img>` (alt from data, lazy, async, width and height when known, max width of the column, radius 12, no shadow) and optional `<figcaption>`. Unknown marker, an address `safeImageUrl` refuses, or an image that fails to load renders nothing. The Comments section was not touched.

## Values set

Fields 48px, inline buttons 40px (measured at 1280: Upload, Choose, Insert, Remove 40; alt and caption 48). Image radius 12 (`--sn-radius-lg`), shadow none (measured). Error text navy. Disabled: navy text on the grey `--sn-icon-inactive` fill (scoped to the new buttons; the page's existing Save and Publish keep their older faded look). No new colour; tokens only.

## Every state restyled

Editor: empty, uploading, upload error (Try again, Dismiss), library open, library load error, one placed and one not (with the "Before you save" line), five of five. Public article: images between paragraphs, one with a caption and one without, a marker inside a sentence, an unknown marker. Not restyled: loading and empty library states reuse the cover picker's.

## Contrast numbers

Not computed in this pass. Text pairings are existing tokens (navy on white, navy on the green tint, white on navy, secondary text on white for captions).

## Code only (never drawn in Figma; for the Figma builder)

Images area header and counter (`editor-empty`, `editor-five-of-five`); image row with Placed in text and Not placed yet chips (`editor-two-images-one-unplaced`); uploading state (`editor-uploading`); upload error with Try again and Dismiss (`editor-upload-error`); library panel reused from the cover picker (`editor-library`, `editor-library-load-error`); the "Before you save" line; public figure and figcaption (`public-article`).

## Tests run (one process, one worker, touched specs only)

API: `admin-content` folder 84 (new `article-inline-images.spec.ts` 16, four new HTTP-layer tests), `blog` folder 54 earlier plus the new excerpt and detail cases in the new spec. Admin: `src/pages/articles` 49 (new `articleImages.test.tsx` covers upload, choose, insert, remove, submit gates, request body, CSS rules). Web: `src/pages/blog` 35 (new `articleBody.test.tsx`). Lint and typecheck clean for the touched files. The old test that expected the disabled stub was rewritten. No full suites, build or e2e.

## Screenshots

`docs/screens/article-inline-images/`: editor states at 1280 and 390, the public article at 1280 and 390, and BEFORE shots from `main` (`before-create-article-1280`, `before-public-article-1280`, which shows a marker line as raw text). Opened at full size: 4 (editor two images 1280, public article 1280, editor library 1280, editor upload error 390). The other 14 files came from the same run and were not individually opened. Mocked API only.

## Not checked

Real phone, Firefox, Safari, screen reader, keyboard-only, forced colours, real API responses, real data volumes; the migration and the unique index against Postgres; a real upload through the Media library; contrast ratios; the public page with very tall photos (a 4:3 image fills the whole 1040px column at 1280, about 780px tall).

## Noted but left out

- Images keep the order they were added; there is no reorder control.
- Media assets have no width and height, so the form measures them in the browser; an image without them shows without a reserved box and the page can shift once.
- The red left bar on the "Before you save" line comes from the page's existing error style, not from new CSS.
- A body with a literal `[[image:1]]` line and no images can no longer be saved through PATCH; none exist in the product today.
