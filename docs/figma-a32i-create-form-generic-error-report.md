# A32-I: Create Competition generic save-error frame, and archive the old Save error frame

Figma only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `claude/great-dirac-php3l2` (the brief names `figma/a32i-create-form-generic-error`; this session was told to use the first). No code changed. No test, build or e2e run.

## Result in one line

New frame drawn and `7565:115489` archived. Everything passed, with one note on the callout font size (see "Did not pass").

## Numbers seen

- `main` was at `8647f0f` (PR #1384, A32-H) when I took #971 / Section 512; PR #1385 then took them, so I merged `main` (`2a52785`) and renumbered to #972 / Section 513.
- Highest on `main`: **Decision Log #971, register Section 512** (Log Book v2.14 second correction, PR #1385). Before that #970 / Section 511 (A32-H).
- Numbers taken: **Decision Log #972, register Section 513, no B-number.**

## What I confirmed in the code

- `CreateCompetitionPage.tsx`: on a failed save, `setError(err instanceof AdminApiError ? err.message : "Couldn’t create the competition. Please try again.")` (line 32). The text uses a curly apostrophe (U+2019).
- The callout (`<ErrorCallout message={error} />`, `competitionShared.tsx` line 44) is the first child of the form card, above `CompetitionFields`.
- A save only happens after `validate()` passes, so the form is filled in. `saving` goes back to `false` in the catch, so the buttons are enabled: `Create Competition` (primary) and `Cancel` (outline link), with the hint "It is saved as a draft."
- Callout markup: `.ct-callout.ct-callout--alert`, a red bar (`--sn-semantic-alert`) beside a paragraph in primary text colour on a green tint. The text is navy, never red or green.

## New frame

- **`8548:294375` "Admin — Competitions — Create form — Generic error (A32-I)"**, 1440 x 1506, at x 214360, y 13200. Appended last on page `0:1` (index 5144). White fill (bound to the same variable as the source).
- Label **`8548:294575` "Label — Create form — Generic error"**, text identical in style to the A32-G labels (Inter Regular 18, navy variable), at x 214360, y 13152: 48px above the frame top, index 5145.
- Made by duplicating `8428:275641` and changing only the text of the `Banner — error` callout from "A competition with this name already exists." to the exact generic message. The x position continues the A32-G row spacing (previous frame 212720 + 1440 + 200 gap).
- **Did the callout wrap differently? No.** The message is about the same length as the server one; it stays on one line, the callout is still 1058 x 44, the text is 16px high, so no resize or move of anything below it was needed.
- `8428:275641` is untouched (its callout still reads "A competition with this name already exists.", 1440 x 1506, visible).

## Archive check and rename: `7565:115489`

| check | result |
|---|---|
| exists, plain frame | yes, `FRAME`, child of the section `7562:112042` "Competition (admin)" (not a top-level node) |
| prototype link out | none (frame and all descendants) |
| prototype link in | none: all 5,146 top-level nodes of page `0:1` scanned, every descendant included, **0 hits, 0 errors in the final run** |
| component inside | 0 `COMPONENT` / `COMPONENT_SET` |
| repo reference | none in `apps`, `services`, `packages` (grep for the id) |

Passed, so renamed to `ARCHIVED — Competition / Admin / Create form / Save error (superseded by Admin — Competitions — Create form — Generic error (A32-I))` and hidden. Before and after: same id, 1440 x 1486, x 0, y 32115, 3 children, same parent and same position in it (index 20). Only name and visibility changed.

## Standing check

| | before | after |
|---|---|---|
| hash (7230:71662 filtered out, first 2027 ids, djb2-xor) | 3527024778 | **3527024778** |
| top-level count | 5144 | **5146** |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |

The hash was also equal right after the new frame was appended and again after the archive, as the brief expected.

## New-frame checks

- visible: yes. White: yes.
- Text nodes: 52, **0 under 12px**, **0 containing "Retry"**.
- Callout text exact: `Couldn’t create the competition. Please try again.` (checked with `===`).
- Callout text colour is the navy variable (`VariableID:5096:4`), not red or green.
- Overlaps with older visible top-level nodes: **0** for the frame and **0** for the label.
- The four frames A32-H left out (`8196:4479`, `7564:113245`, `7564:112958`, `7827:174795`) are all still visible and were not touched.
- Figma version saved: `A32-I create form generic error`.

## Did not pass / notes

- Nothing failed. Two notes:
  - The callout text is 14px in Figma; the code's `.ct-callout` is `font-size: 13px`. This comes from the A32-G server-error frame and the brief said to keep everything else as in that frame, so I left it. If the founder wants it matched, it is the same one-line change on both frames.
  - My first link-in scan of the 5,146 nodes (chunks of 2,600) threw errors on most nodes, and two later 400-node chunks (2000 to 2399 and 3200 to 3599) failed with `[unsupported type]`. I did not count any of those as passes: I re-ran the whole range in chunks of 75 to 400 until every chunk finished with 0 errors.
