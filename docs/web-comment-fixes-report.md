# Web comment fixes (A8-E, Dev)

Decision Log #802, register Section 339. Branch: `claude/ecstatic-davinci-xv84bw` (the brief names `sprint-6/web-comment-fixes`; the session harness fixes the branch). Started from `origin/main` at `2d036ca`. Not merged.

## What changed

Comment text only, in three files under `apps/web/src`:

1. `pages/settings/PushNotificationsPage.tsx`, above `PUSH_CONTENT_NOTE`. The old comment said the note was "Tagged exactly as the Figma frame tags it (Push On and Off)". Checked against the code: the string has no `[COPY PENDING LEGAL REVIEW]` tag. Checked against the docs: `docs/figma-web-settings-compare-report.md` (line 97) records that the Push frames lost their tags in Decision Log #777. The comment now reads: `Untagged (no [COPY PENDING LEGAL REVIEW] tag), matching the Push On and Off frames after Decision Log #777; it promises what a lock screen shows.` One line, as asked. The string itself is untouched.
2. `pages/settings/SettingsNotificationsPage.css`, header comment. It named PrivacySettingsPage.css's `.privacy-toggle` (deleted in #795). It now says that file's own toggle class has since been removed (#795) and still points at `.security-toggle` as the shape reference. No rule or property touched.
3. `lib/useFocusTrap.ts`, header comment. It named the two deleted files `layout/useFocusTrap.ts` and `pages/settings/useFocusTrap.ts`. Reworded to "one for the navigation drawer (#772) and one for the Blocked users Unblock dialog (#776), both now deleted", with no deleted paths named.

## Search for other mentions (item 3)

One search over `apps`, `packages`, `services` and `docs` for `.privacy-toggle`, `VisualToggle`, `layout/useFocusTrap`, `pages/settings/useFocusTrap`.

- Comments under `apps/web/src`: only the two above (the CSS one and the `lib/useFocusTrap.ts` one). Both fixed.
- Test code under `apps/web/src` (not comments, not touched): `layout/appShellFollowups.test.ts` lines 236-237 assert the two old hook files do not exist, and lines 270-275 assert `privacy-toggle` and `VisualToggle` are absent from the Privacy page and sheet. They name the strings on purpose.
- Docs, listed and not touched (historic records): `docs/web-appshell-followups-report.md` (6 mentions), `docs/web-appshell-premium-report.md` (1), `docs/web-settings-followups-report.md` (1), and older sections of `docs/build-register.md` and `docs/project-status-log.md`.
- Other files that mention `useFocusTrap` (`NavDrawer.tsx`, `BlockedUsersPage.tsx`, `AppShell.test.tsx`, `AuthChrome.test.tsx`, `lib/useFocusTrap.test.tsx`) use the current shared hook in `lib/`; none names a deleted path.

## Checks

- `git diff --stat` for `apps/web`: 3 files changed, 5 insertions, 5 deletions (`lib/useFocusTrap.ts` 3/3, `PushNotificationsPage.tsx` 1/1, `SettingsNotificationsPage.css` 1/1). Every changed line is a comment (checked by reading the diff).
- `tsc --noEmit` in `apps/web`: exit 0.
- eslint on `PushNotificationsPage.tsx` and `useFocusTrap.ts`: exit 0. The `.css` file is not linted.
- `vitest run` on `layout/appShellFollowups.test.ts` and `pages/settings/settingsFollowupsPremium.test.ts`, one process: 2 files, 81 tests passed. No comment change had to be undone.
- Dependencies were not installed in this container; I ran `npm ci --ignore-scripts -w apps/web` first (workspace-limited, no changes to `package.json` or the lockfile).
- Not run, by the brief: full suites, API tests, build, e2e.
- No screenshots were taken or needed: nothing renders differently. So there is no before/after set, no contrast numbers and no "code only" list.

## Docs

- Register Section 339 added (numbers 335-338 are not on `main`; 339 was free). The status log has a matching bullet. This closes the open item in Section 334 about the line-83 comment.
- The Build Plan docx has no #802 row: I did not edit the docx, so the Decision Log row still needs adding there. #802 supersedes no earlier entry, so no forward-pointer is needed.

## Not checked

Real phone, Firefox, Safari, screen reader, keyboard-only, forced colours, real API responses, real data volumes. None applies to a comment-only change, but I did not test any of them.

## Noted but left out

- The Build Plan docx Decision Log row for #802 (above).
- The test in `appShellFollowups.test.ts` (line 270) is titled "no .privacy-toggle is left"; fine as a test name, left alone as the brief forbids test changes.
