# R123: Admin Talents week page, back link

Branch `dev/r123-talents-backlink`, from `origin/main` `2184263`. Code change in `apps/admin` only.

## The change

`/talents/:weekStart` (`apps/admin/src/pages/talents/TalentWeekPage.tsx`) had no link back to the Talents list. All three renders now have it, as the first child of `ac-page`, directly under `AdminPageHeader`:

| Render | Header title | Link added |
| --- | --- | --- |
| Load error | "Week" | Yes |
| Loading | "Week" | Yes |
| Main view | Week label | Yes |

Markup, the same as `CreateArticlePage`:

```tsx
<div className="ac-back">
  <Link to="/talents">← Talents</Link>
</div>
```

`Link` is imported from `react-router`. Nothing else on the page changed, including the move to `/talents` after a draft is discarded.

## CSS

No CSS was added or changed. `.ac-back` is a top-level rule in `pages/content/content.css`, which the page already imports, so it applies inside `ac-page`. The `.ac-create .ac-back` line-height override belongs to the create form and does not apply here.

## Tests

New file `TalentWeekPage.test.tsx`: the link is present with `href="/talents"` in the loading, load-error and main renders, for an editor and for a moderator. The main render case also checks that the shortlist shows for the editor only.

Run from `apps/admin`:

| Command | Result |
| --- | --- |
| `npx vitest run src/pages/talents/TalentWeekPage.test.tsx --no-file-parallelism` | 1 file passed, 6 tests passed |
| `npx tsc --noEmit -p tsconfig.json` (covers all of `apps/admin/src`) | exit 0 |
| `npx eslint src/pages/talents/TalentWeekPage.tsx src/pages/talents/TalentWeekPage.test.tsx` | exit 0 |

The full suites were **not** run. No API tests and no build were run; CI does the rest. The page was not checked in a browser.

## Figma (read only, nothing edited)

Admin Talents frames exist on page `0:1`. 11 matched by name.

- List page, which needs no back link: `7501:101595`.
- Week page frames, 10, **none with a back link**: `7501:101776`, `7501:102170`, `7501:102568`, `7501:103143`, `7501:103275`, `7501:103400`, `7501:103519`, `7501:103656`, `7501:103780`, `7501:103904`.

Of the 10, `7501:103519`, `7501:103656` and `7501:103780` are dialog frames. The check read every text layer in each frame for a Talents back link; `7501:101595` and `7501:101776` were also viewed as screenshots.

Follow-up: a Figma sync to add the link to those 10 frames. The code is the reference.
