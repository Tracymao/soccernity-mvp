# A32-J: Age proofs queue comment, frame id update (report)

Comment-only change. Decision Log #975, register Section 516, no B-number.

## Numbers seen

- `main` at `e0e4f34` (PR #1387 merge). Highest on `main`: Decision Log #973, register Section 514 (Log Book third correction).
- PR #1388 (Log Book fourth correction, #974 / Section 515) was open at the start, so this change took **#975 / Section 516**. #1388 merged first; the one conflict (both append to the end of `docs/build-register.md`) was resolved by keeping Section 515, then 516.
- Build Plan Decision Log table (docx) not edited, matching #860 onward; the register section is the record.

## The diff

`apps/admin/src/pages/tournaments/AgeProofsQueuePage.tsx`, line 2 (one line changed, a `//` comment):

```
-// (7827:173898), filtered by tournament (7827:174161), empty (7827:174374), loading (7827:174550), error (7827:174795), and
+// (7827:173898), filtered by tournament (7827:174161), empty (7827:174374), loading (7827:174550), error (8464:281344), and
```

`git diff --numstat`: 1 added, 1 removed. Other ids on the line are unchanged.

## Grep for `7827:174795` and `7827-174795` in `apps services packages` (excluding `node_modules`, `dist`)

- Before: one match, `AgeProofsQueuePage.tsx:2` (the line above).
- After: no match.
- No other occurrence under those folders, so nothing else was changed.

## Checks

1. `git diff`: exactly one changed line in the file, a `//` comment. Passed.
2. Lint, `npx eslint src/pages/tournaments/AgeProofsQueuePage.tsx` run from `apps/admin` (the app has its own flat config): exit 0, no output. Passed. Running it from the repo root finds no config, which is not a code problem.
3. Typecheck, `npx tsc --noEmit -p tsconfig.json` in `apps/admin`: exit 0 in about 11 seconds. Passed.
4. Grep after the change: no match. Passed.

No test suite, build or e2e was run.

## Other notes

- `node_modules` was absent in this container; for lint and typecheck, only the admin workspace was installed (`npm ci --workspace=apps/admin --include-workspace-root --ignore-scripts`). `package-lock.json` is unchanged and `node_modules` is git-ignored.
- Files `docs/build-register.md` (new Section 516 only), `docs/trn-4g-qa-report.md`, `docs/project-status-log.md` and `docs/figma-tournament-player-clearance-report.md`: only the register was touched (appended). The other three are untouched.
