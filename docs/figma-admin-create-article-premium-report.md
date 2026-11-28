# Figma: admin Create Article family, premium restyle (Decision Log #625)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only; no code changed. Source of truth at `origin/main` `89cb00c`: `CreateArticlePage.tsx`, `CoverImagePicker.tsx`, `coverImagePicker.css`, `content.css`, `AdminPageHeader.tsx`.

## Values, before and after

| Item | Before | After |
| --- | --- | --- |
| Page title | Montserrat ExtraBold 32 at (484,135), back chevron icon | Montserrat SemiBold 24 at (301,129) |
| Content | x460 y260, 848 wide | x301 y258, 1098 wide, gap 20 |
| Back link | icon only | "← Articles", Inter Semi Bold 13, navy |
| Backdrop panel | grey panel behind the form | removed (the code has none) |
| Field labels | 13 SemiBold navy | 12 Medium, secondary, gap 6 |
| Inputs, select | 40 high, white | 44 high, radius 8, green tint, no visible border |
| Textareas | body 90, excerpt 40 | both 90 |
| Buttons | 37 to 39 high | 40 high, radius 8; picker buttons (`--sm` in code) 32, 5/12, 13 Medium |
| Disabled | Upload Images at 50% | 40% opacity, as `.ac-btn:disabled` |
| Callouts | hug width, 10/8 padding | full width, radius 6, green tint, 3px alert bar, 12/14, 13/20 |
| Picker panel | white | green tint, radius 8, padding 14, gap 12 (code values) |
| Picker grid | 96 wide tiles, 11px sizes | auto-fill min 96, gap 10 (10 columns of 98), tile radius 6, image 72 high, 2px transparent border, sizes 12px |
| Chosen cover | 452x72 box, 96x72 thumbnail | open row, gap 12, 64x64 thumbnail, radius 6 |

The brief gives "cards 12, thumbnails 8 unless the code differs". The code differs (panel 8, tiles and thumbnail 6), so the code values are used.

## Frames

Rebuilt (8, frame ids kept): `7122:69271`, `69435`, `69602`, `69786`, `69954`, `70123`, `70291`, `70459`. Heights 1184, except `69602` at 1237. In each, the old layers are inside an "ARCHIVED Content" frame, hidden, at height + 400. The Admin Shell instance was kept.

Archived frames: none. Each of the 8 is a distinct state of the current page. Nothing deleted.

Kept after doubt: `7122:70459` (G4-8). Its old message cannot appear in the shipped UI, but the submit-error state can, with the API message or the fallback.

## Changed to follow the code

- Removed the backdrop panel.
- Save as Draft and Publish are disabled while title, body or category is empty (G4-1, 2, 3, 5).
- G4-4, 6, 7 and 8 now have a filled form (sample title, body, category), so the enabled and in-flight buttons are possible states.
- G4-8 error is now "Couldn't create the article. Please try again." The old "Title, article body, and category are all required." is unreachable: both buttons are disabled in that case.
- The two submit buttons sit at opposite ends of the row (`.ac-action-row` is `space-between`).
- Removed the visible "Choose a cover image" text on G4-2 and G4-5; in code it is only an `aria-label`.
- Prototype: the G4-1 Publish link to G4-8 was dropped (that button is disabled). G4-8 now has no inbound link. The other links are kept and point only within G4.

## One departure from code order

The code renders "← Articles" above the page header. The frames put it at the top of Content (301,258), under the title and search bar, matching the earlier premium Contest and Report Detail frames. The code PR should either move it or the founder should ask for the frames to follow the code.

## Notes frame `7123:70217`

Not restyled or edited. Its five lines still match the code. It does not mention that the filled title, body and category are sample data.

## Open for the code PR

- Fields (`content.css`): 44 high, radius 8, green tint, 2px transparent border (alert when invalid; no `aria-invalid` hook exists). Textarea 90; the body is `rows={10}` and the excerpt `rows={2}` today, so confirm the 90 height for the body.
- The Excerpt label is nested inside a `<label>`, so `.ac-field > span` does not style it.
- Hint spans that are direct children of `.ac-field` also match `.ac-field > span` and render at weight 500.
- `.ac-error`: has a 1px navy border, radius 4, weight 600. Frames show the callout with an alert bar.
- Buttons: 40 high, radius 8; picker buttons 32.
- `.ac-cover-picker__item-size` is 11px; frames use 12.
- `content.css` is shared with the Articles list and Categories pages, so check those when changing it.
- The "all required" message in `handleSubmit` is dead code in practice.
- The `routes.tsx` comment says no Media backend exists. The cover picker uses it; only inline Upload Images is still a stub.

## Articles list frames (found, not restyled)

| Id | Name | Size | Note |
| --- | --- | --- | --- |
| `123:56` | Articles | 1440x1184 | List with rows; next family |
| `124:313` | Articles - Create Post | 1440x1184 | Old composer ("Submit Post"); looks superseded by G4. Not archived here; the code header comment still cites it |

No separate loading, empty, error or filtered list frame was found by name ("Articles", "Content"). Blog and public article frames matched the search but are not admin screens.

## Checks

- Top-level count 2028; id hash (djb2-xor, first 2028 excluding `7230:71662`) 1857274486. Matches the baseline. No top-level node added or moved.
- Queue content `5794:8710` 1100x620; Report Detail Content (in `5796:8635`) 1098x1282; Appeal Review Content (in `5796:8753`) 1098x1455.
- 8 frames: 1440 wide, 1184 or higher, no overlapping layers, no canvas overlap, only unbound solid fill "Rectangle 223", no text under 12px, no uppercase label, no "[COPY PENDING", one search bar each (`AdminPageHeader` renders it).
- Visible prototype links: 9, all between G4 frames. Hidden archived layers keep their old links, also within G4.
- Screenshots reviewed for G4-3 and G4-8 only.
