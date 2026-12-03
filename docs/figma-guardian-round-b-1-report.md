# Figma: guardian consent frames follow round B, part 1

Decision Log #691, register Section 268, branch `figma-guardian-round-b-1`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changes. Light mode only.

Source of truth: `apps/web` on `main` (`6f8f385`, #689) and `docs/screens/guardian-round-b/`.

## Frames restyled in place (44)

- Consent 4 (confirm): `5108:6629`, `5531:7626`, `6748:29330`, `6748:29450`; reinstatement notice `7588:124141`, `7588:124261`; declined earlier `7588:124381`, `7588:124499`, `7588:124617`, `7588:124735`.
- Consent 5 and 6: `5108:6630`, `5531:7461`, `5108:6631`, `5531:7544`.
- Consent 7 to 12, desktop and mobile (12 frames).
- Withdrawal 1 to 6, desktop and mobile, plus the pre-filled code and inline error frames (18 frames).

Consent 3 (email reference) was not touched. The brief named three "Declined earlier" pairs and listed four ids; there are two such pairs on the page.

## What changed

- **Type:** titles Montserrat 600 32/40 (26/32 mobile); lead 16/24; card titles 18/24; labels 14/20; notes 13.
- **Controls:** buttons and fields 48 (52 stacked), radius 8, field border `color/border/field`, outline buttons navy 1.5.
- **Links:** navy Inter 600 with a 2px green underline.
- **Cards and panels:** padding 24 (20 mobile); cards radius 12 (16 for the confirm card) with `elevation/card`; panels green tint without a border or shadow.
- **Status rows:** 28 icons, filled; navy tick on green tint, minus or tick on `color/icon/inactive`.
- **Mobile layout:** 32 side padding (326 wide); the guardian's public pages have a 90 high header.
- **Confirm frames:** header bar added in place of the centred logo; "About this request" heading; the "Your email on their profile" section, which the frames did not have; checkbox 22; "I consent" at 60% until ticked.
- **Frame 5:** the "Registration cannot be completed…" line moved out of the panel.

## Copy brought to the code

- `[COPY PENDING LEGAL REVIEW]` removed where the page does not print it (cleared by R108, 2026-11-22). It stays on the reinstatement notice, "If this account has now been closed…" and "Changed your mind?…".
- Em dashes replaced as the code words them, apostrophes curly.
- Confirm checkbox: "I am this account holder's parent" (was "Ade's").
- Request Sent: "The new link is valid for 3 days." removed; the "Change guardian email" link added.
- Activation: "Join the conversation in both and post your own messages."
- Declined notice and Activation use the guardian's first name.
- Change email: "Select…"; the name placeholder is hidden.

## Archived (hidden, not deleted)

Old centred logos on the confirm frames, the Decision Log #372 "not yet built" note, the pending-copy chips on the withdrawal frames, the "Set up your profile" row (not in the app) and the name field placeholder. All renamed "ARCHIVED — …".

## Primitives

`7578:115694` has a new "Guardian family" section (`7632:146429`): field (rest, hover, focus, disabled), primary and outline buttons (rest, hover, pressed, loading, disabled), link (rest, hover, focus), status row (off, on), panel and card. The frame is 3780 high and moved up to y -36495. The section's heading cites #689, the code decision.

## Judgement calls (veto-able)

- **Button shadow:** `elevation/card` at rest, as the brief asked. The guardian code adds that shadow on hover only (`guardianShared.css`), so the captures show flat buttons. Decide which one is right.
- **Hover paints** on the primitives use literal navy at 8% (primary hover) and 80% (field hover), because Figma drops a custom opacity on a variable-bound paint.
- **Declined earlier frames:** checkbox drawn ticked and "I consent" enabled, which is the state after a submit that returns that error.
- Sample names and dates in the frames were kept (the captures use different ones).

## Not matched

- **Frame 12 "This approval link can't be used"** has no page in the code. Restyled only; copy unchanged.
- **Signed-in frames** (5, 6, 9, 10, 11) keep the simple logo header; the app shows the full navigation bar.
- No new frames for states that only the captures show (loading, load error, card verification, reinstatement, clip and team approval).
- The two guardian network failure frames added by PR #1068 (`7626:154688`, `7626:154716`) still show the old look; they were not in this brief.
- The error text on the Declined earlier frames comes from the API and was not checked against it.

## Checks

- Standing hash 1857274486; hash of all top-level ids unchanged (278876843); top-level count 2815 before and after. Queue content `5794:8710` 1100x620.
- 45 frames (44 and the primitives): no visible text under 12px (logo lockup excepted), no overlapping text, nothing outside its frame, no top-level frame overlap.
- Colours are existing variables; the only unbound paints are navy at 5%, 8% and 80% on the primitives frame.
- Every restyled frame was screenshotted. Desktop and mobile layouts were compared by eye with the captures for the same page state; error, pre-filled and variant frames without a capture were looked over only.

### Limit of the untouched-node check

The per-node `findAll` counts were taken before and after in blocks of 100 top-level nodes.

- Blocks from node 600 on match exactly, apart from the blocks that hold edited frames.
- **Nodes 0 to 599 could not be compared.** Figma's count of hidden instance layers changed between runs, in blocks with no edited frame too. With hidden layers included, every re-measured block is at least as large as before, so there is no sign of a removal, but this is not proof.
- The pass edited only the listed frames and the primitives frame. PR #1068 (CH-F10, merged first) changed roster and Schedule Fixture frames; its report lists none of these frames, and its additions were already in the 2815 counted before this pass.
