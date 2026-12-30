# Pre-launch FX19: small screen fixes from the staging check

2026-12-30. Register Section 569, Decision Log #1041. Branch `fix/fx19-small-screen-fixes`, cut from main at `664c28aa`. Newest `ci.yml` run on main at the start: success. No pull requests were open.

## What changed

1. **Admin, pending date of birth corrections.** The table has its own seven columns above 720px and the two names wrap. Cards at 720px and below are unchanged.
2. **Admin, waiting for a second approver.** The closing date uses `formatDate` (06 Jan 2027).
3. **Admin, guardian sentence.** Not changed. One result is held for the founder.
4. **Web, Edit Profile.** The password boxes under Deactivate and Delete match the other inputs.
5. **Web, fixtures.** An unanswered fixture against a registered team is tagged AWAITING REPLY. On phones its team name has its own line.
6. **Web, Bants.** After a refused join or add the room is read again. If it is not active, the screen updates in place and the refusal stays. The server is unchanged.

## Left as they are (founder, 2026-12-30)

Decline and Withdraw act on one click. "Report" shows again on a room after a reload. Only the person who reported gets an email after a removal.

## Tests

- Unit: new or changed cases for items 2, 5 and 6, run one file at a time (255 tests, all passed, across nine files).
- Type check (web, admin, e2e) and eslint on changed files: clean.
- Browser: new `e2e/tests/97-a-fx19-small-screen-fixes.spec.ts`. Updated 90-b, 90-e, 92-n and 96-b to the new behaviour.

- Browser workflow run totals: not in yet; run 52814614903 was still going when this was written.
