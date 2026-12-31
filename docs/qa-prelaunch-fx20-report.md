# Pre-launch FX20: wording fixes

2026-12-31. Register Section 575, Decision Log #1047. Branch `fix/fx20-wording`, cut from main at `6958e497`. Newest `ci.yml` run on main at the start: success. Open pull requests then: soccernity-mvp#1493 and soccernity-mvp#1494 (Dependabot), both `package-lock.json` only, so no file in common.

## What changed

The founder's words, with no server or behaviour change.

1. **Admin, guardian details box.** New paragraph. When the box shows is unchanged. The server's own error message is unchanged.
2. **Admin, suspend dialog.** New guardian line, on both the report and the user page forms. It matches `guardian-security-notice.service.ts`: the account is under 18, guardian notices are not switched off, and the guardian is confirmed with an email on file (the column is required). The service's limit of one such notice an hour and a failed send are delivery matters and are not in the sentence.
3. **Admin, date of birth approval.** "child-safety-vetted admin or superadmin" in the three sentences, and in the matching admin code comments.
4. **Web, Change email.** "Your guardian may be told about this change." Shown to the same people.

## The same claim elsewhere

Searched both apps and the emails for wording that names superadmins only for this approval. No email says it. Not changed, because this work makes no server change:

- The API's refusal message "Only a superadmin can approve this correction." (`admin-user-dob-correction.service.ts`). The admin screens do not offer Approve to a role that would get it.
- Comments in the API that say "default superadmin" (the code names that role and `admin` passes it).

One result is held for the founder.

## Left as they are (founder, 2026-12-31)

A same age group correction for an account that is already a minor with no guardian on file still applies at once and records no guardian. A correction asked for while an account was waiting for deletion is still refused at approval if the deletion was cancelled and no guardian is on file.

## Tests

- Unit, one file at a time: `userDetailDob` 42, `childDetailsVetting` 15, `dobApproveConfirm` 22, `suspensionAppealContext` 25, `moderation` 37, `ChangeEmailPage` 21, `settingsAccountPremium` 141, all passed. `pagesSweepStatesFullSettings` (new words only) is skipped unless its sweep is switched on.
- Type check (web, admin, e2e) and eslint (web, admin; e2e has no eslint config): clean.
- Browser: 08, 38, 53, 93-f and 97-a updated to the new words. New `e2e/tests/97-b-fx20-wording-phone.spec.ts` checks the suspend line and the Change email line at 390px.

| Run | Commit | Spec files | Passed | Skipped | Failed | Flaky |
|---|---|---|---|---|---|---|
| 52884760452 | 89f846e9 | 12 (08, 11, 13, 38, 53, 57, 58, 93-a, 93-f, 96-a, 97-a, 97-b) | 117 | 0 | 0 | 0 |

The whole suite was not run.
