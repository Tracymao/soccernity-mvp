# A18-A: follow-ups to remove staff, invitations and article images

Branch `sprint-6/a17-followups`, from `main` at `14b4356`. One pull request, not merged. Register Section 417, B-467, Decision Log #876 and #877. Founder decisions 2026-12-10.

**Numbers.** The prompt named Decision Log #869 and Section 411, but `main` already used both for the Leaderboard fix (B-460). This PR therefore takes Section 417, B-467, #876 (the follow-ups) and #877 (the invitation lifetime row the prompt called #870). Section 409's new B number is B-466. Other pairs may renumber after merging.

## What changed

### 1. Roles list: "Deactivate account"
- `SettingsRolesPage.tsx`: row button text "Deactivate account", `aria-label` `Deactivate account: {name}`, header comment updated. The name-cell pill on a deactivated row says "Deactivated" (it said "Removed"); the Done banner says "Account deactivated". These two are the same action, so they stop saying "remove".
- `RemoveAccountDialog.tsx` is now `DeactivateAccountDialog.tsx`; its CSS is `deactivateAccount.css`; its test is `deactivateAccount.test.tsx`. Title "Deactivate this account?", button "Deactivate account", busy "Deactivating…", error title "Couldn’t deactivate the account", own-account title "You can’t deactivate your own account", last-super-admin text "…then deactivate this one." The explanatory sentence ("account and history are kept, but they can no longer sign in") is unchanged. Behaviour is unchanged: `PATCH /admin/staff/:id/status { status: "deactivated" }`. CSS class names (`rm-*`) were left as they are.
- Left alone on purpose: the Delete link, the "Remove this staff account?" page, the Edit role "Remove account" card and its link (the permanent removal, A17-A), and the "Account removed." line that the Delete flow shows.
- Edit role page checked: its "Deactivate account" button was already right and nothing else there says remove about deactivation (screenshot `edit-role-1280.png`).
- `grep -rn "Remove account\|Remove this account" apps/admin/src docs/screens -l` was run and every hit read. Remaining hits are the permanent-removal flow (`RoleFormPages.tsx`, `removeStaff.test.tsx`, `settingsRolesTwoFactor.test.tsx`, `adminStaff.ts` comments) and comments that mention the old name on purpose. Older docs under `docs/` that call the deactivate action "Remove account" (A17-A report, the Figma report, B-058) are corrected in Section 417 rather than rewritten.

### 2. Article images
Reorder (`ArticleImagesEditor.tsx`, `articleImageMarkers.ts`):
- Each row has Move up and Move down, 40 x 40 icon buttons (arrow glyphs hidden from screen readers) with `aria-label` "Move image N up/down". Move up is disabled on the first image and Move down on the last, with the standing disabled look (navy text on grey fill). Real buttons, so keyboard order, Enter and Space work; there is no drag control.
- `swapImagesInBody(body, a, b)` swaps the two numbers on marker lines only. The list and the body are changed in the same event handler, so React renders them together. The textarea selection and scroll are put back in the next frame (`[[image:N]]` has the same length for N 1 to 9, so offsets stay valid). Keyboard focus follows the moved picture's button.
- Row title "Image 2 of 3"; the "Placed in text" / "Not placed yet" chip is as before. A visually hidden `role="status"` region announces "Image moved to position N".
- The create request no longer sends `width` and `height` (the server reads them, see below). The browser measurement stays only for the admin preview state.
- No new endpoint: the order of the `images` array is `position`.

No page jump (API, admin, web):
- `ArticleImageSizeReader` (`article-image-size.service.ts`) downloads the stored file with the existing `DirectUploadStorageService.downloadToFile`, reads its header with `sharp(...).metadata()` (sharp is already a dependency of the media pipeline) and swaps width and height for a sideways EXIF orientation. `AdminContentService` calls it on create and on edit, ignores any client size, stores the result on `ArticleImage` and returns it. An unreadable file refuses the whole request with `422 "That image can't be read. Upload it again."` and nothing is written. On an edit, sizes already stored for the same media file are reused (a reorder reads no file). The reader is an `@Optional()` constructor argument only so older specs that build the service with a fake Prisma alone still compile; Nest always provides it.
- Backfill: `npm run backfill:article-image-sizes -- --dry-run` (then `--yes`) in `services/api`. It fills rows with no size from the stored file, lists any it cannot read and touches nothing else. **What I found:** the throwaway database has no rows (it is empty by construction), and I have no access to staging or production data, so I do not know how many real rows lack a size. The dry run prints the count. The feature is days old and the admin form was measuring sizes in the browser, so probably few or none. The script needs real storage settings (`S3_*`) and was **not run**.
- Public renderer (`ArticleBody.tsx`, `ArticleBody.css`): every figure image gets an inline `aspect-ratio` from the stored size; an old row with no size gets 4 / 3 with `object-fit: contain` (default in the CSS too). The `width` and `height` attributes are still set when the size is known.

### 3. Invitations cap
`INVITATIONS_PER_ADMIN_PER_DAY` stays 1000. "For founder confirmation" wording removed from `user-invitations.constants.ts`, `user-invitations.config.ts`, the module README, `docs/user-invitations-report.md` and Section 403, which now say "confirmed by the founder, 2026-12-10" and that an environment variable changes it. Section 403 and the report also named the variable `INVITATION_DAILY_CAP_PER_ADMIN`, which does not exist; that is corrected to the real name.

### 4. Database: three migrations on a throwaway Postgres
Postgres 16.15 from the container's own packages, a new data directory under `/var/lib/postgresql/` and database `a18_throwaway` on port 54329. It was stopped and the directory deleted afterwards. No shared or real database was touched.

```bash
npx prisma migrate deploy      # DATABASE_URL and DIRECT_URL pointed at 127.0.0.1:54329/a18_throwaway
npx prisma migrate status
npx prisma validate
```

| Check | Result |
|---|---|
| `migrate deploy` | All 110 migrations applied, including `20261214090000_admin_remove_staff_account`, `20261214100000_user_invitations` and `20261214110000_article_inline_images`. No error. |
| `migrate status` | "110 migrations found in prisma/migrations. Database schema is up to date!" |
| `prisma validate` | "The schema at prisma/schema.prisma is valid". |
| Two pending invitations, same email, two connections | Connection A inserted a pending row in a transaction and held it 3 s; connection B inserted the same email and waited about 2.0 s on A's uncommitted row. After A committed, B failed: `duplicate key value violates unique constraint "UserInvitation_one_pending_per_email"`. One pending row remained. |
| Cancelled and expired rows | For one email: a cancelled row and an expired row were inserted, then a pending row (accepted). A second pending row was refused by the same index. After the pending row was set to cancelled, a new pending row was accepted. |
| `ArticleImage` | A second image at the same `(articleId, position)` was refused by `ArticleImage_articleId_position_key`; deleting a `MediaAsset` still used by an image was refused by `ArticleImage_mediaAssetId_fkey` (RESTRICT). |
| A17-A removal | The compiled `AdminStaffRolesService.removeStaff` was run against a staff row that had an article, a report decision (`Report.reviewedByAdminId`) and an account hold (`AccountHold.placedByAdminId`). It returned `{removed: true}`. The article, the report and the hold all survived and their admin shows `fullName` "Former staff member", `accountStatus` "removed", a `removed-<id>@removed.invalid` email, `removedAt` and `removedByAdminId` set. A second removal was refused ("This account has already been removed."). The action log and the token service were stubbed in that run; the Prisma transaction and the constraints were real. |

Not run: the removal through the HTTP route, the invitation service code path (only the index was exercised, in SQL), and any real sign-in as the removed account.

### 5. Docs
- Section 409's B-458 (already Section 408's) is now **B-466** in its heading; no other file mentions it by number. Sections 406 and 407 were swapped into numeric order (text moved, nothing else changed in them).
- Decision Log #877 (founder decision 2026-12-09): "An invitation an account accepted lives exactly as long as that account's anonymised row (30 days after anonymisation), then goes with it." The Decision Log in this repository is kept as the entries inside the register's update sections (the table in the register stops at #863; #864 to #869 were never added to it), so #876 and #877 are added the same way, in Section 417. Section 409's "Open:" line now says none.
- #864 supersedes #472's "Delete Role is a SOFT remove" for the Delete link (the account is removed and its history kept); Deactivate account keeps #472's behaviour. Said in Section 417.
- Status log: one row added, "Pull request opened, not merged".

**For the founder: the Word Decision Log is not edited by builders.** It needs #864 to #877 added by hand, including #864's supersession of #472 for the Delete link and #877's wording above.

## Values and measurements
Measured in headless Chrome (1280, reduced motion, API mocked with `page.route`; the Chrome process was closed afterwards).
- Move buttons: 40 x 40 px, 18px glyph, radius token `--sn-radius-md`, outline style as the other inline buttons. Disabled (first Move up, last Move down): background navy at 15% over white = `rgb(223, 224, 232)`, text navy `#282E65`; contrast computed **9.57:1**. Enabled: navy on white, computed **12.58:1**. Focus: 2px navy outline, 2px offset (screenshot `images-move-focus-1280.png`).
- Deactivate dialog buttons are the same classes as before: 40px high, 14px, white on navy primary.

## Screenshots (`docs/screens/a17-followups/`)
AFTER:
- `roles-list-1280.png`, `deactivate-dialog-idle-1280.png`, `deactivate-dialog-busy-1280.png`, `deactivate-dialog-error-1280.png`, `roles-list-after-deactivate-1280.png`, `edit-role-1280.png` (full page)
- `images-three-placed-1280.png`, `images-after-move-1-down-1280.png`, `images-move-focus-1280.png` (full page)

BEFORE (taken from `main` at `14b4356`): `before-roles-list-1280.png`, `before-remove-dialog-idle-1280.png`, `before-remove-dialog-busy-1280.png`, `before-remove-dialog-error-1280.png`, `before-roles-list-after-remove-1280.png`, `before-edit-role-1280.png`, `before-images-three-placed-1280.png`.

**Read at full size: 8** (the six Roles screens plus `images-three-placed` and `images-after-move-1-down`). **Contact sheet only: 8** (the seven BEFORE shots and `images-move-focus`). No 390 shots: this prompt did not ask for them and none of the changes is a web page layout.

The mocked image fixtures are coloured squares; the body text in them is a throwaway.

## Tests and checks run
Light checks only, per the prompt; the API Jest suites were **not run** (rule: no API tests).
- Admin: `tsc --noEmit` clean; `eslint` on `src/pages/articles` and `src/pages/settings` clean; vitest in one process on `src/pages/articles`, `src/pages/settings`, `noDeveloperNotes`, `dependencies` and `src/app`: 12 files, 235 tests passed. New or changed: `deactivateAccount.test.tsx`, `staffByRole.test.tsx`, `articleImages.test.tsx` (adds `swapImagesInBody`, the reorder block with swap, first and last, markers rewritten, body unchanged apart from the markers, the request order, cursor kept, keyboard, and CSS rules for the move buttons; the existing CSS block already covers tokens, radii, 12px, reduced motion and focus-visible, so it was extended, not copied).
- Web: `tsc --noEmit` clean, `eslint` on `src/pages/blog` clean, `articleBody.test.tsx` 13 passed (adds the always-reserved ratio and the fallback).
- API: `prisma generate`, `tsc --noEmit` clean (it compiles the specs), `eslint` on the changed modules and the script clean. The new API specs (size from the file not the client, unreadable file refused with the plain 422, reordered list accepted, mismatched markers refused, stored sizes reused, EXIF swap) are written in `article-inline-images.spec.ts` but **have not been run**; CI will.

## Code only (not drawn in Figma)
| What the code ships | Screenshot |
|---|---|
| Move up and Move down buttons (40 x 40, arrow glyphs, disabled at the ends) on every image row | `images-three-placed-1280.png`, `images-after-move-1-down-1280.png` |
| Row title "Image N of M" | same |
| Focus ring on a Move button | `images-move-focus-1280.png` |
| Hidden "Image moved to position N" live region | not visible, so no screenshot |
| "Deactivate account" on the Roles list, the dialog "Deactivate this account?" in idle, busy and error, the "Deactivated" name pill and "Account deactivated" banner | `roles-list-1280.png`, `deactivate-dialog-*-1280.png`, `roles-list-after-deactivate-1280.png` |
| Fallback 4 / 3 image box on the public article for a row with no stored size | none (only old rows) |

## Not checked
Real phone, Firefox, Safari, screen reader (the live region and focus hand-off are untested with one), keyboard-only in a real browser (only a unit test of focus and click), forced colours, real API responses (the API was mocked), real data volumes, a real image read from real object storage (the size reader was only type-checked and unit-faked; sharp reading a file from disk has not been run here), the backfill script, a real EXIF-rotated photo, the invitation daily cap enforcement, and the public article page after this change (no screenshot of it).

## Noted but left out
- The name-cell "Deactivated" pill next to the status pill on a deactivated row says the same thing twice (it did before, as "Removed" and "deactivated"). Not changed.
- The Roles list still shows Deactivate account on your own row (the dialog then explains you cannot). Unchanged.
- Figma frames for the Move buttons and the renamed button are for the Figma builder (list above).
- `AdminContentService` makes one sharp read per attached file on create. Five images means five downloads; not optimised.
