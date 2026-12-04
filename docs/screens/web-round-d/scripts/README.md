Capture scripts for round D (Playwright, API mocked with `page.route`, reduced motion on for the screenshots).
They are kept so a reviewer can re-run them; paths are the ones used in the session (`lib.mjs` has `OUT`, `PORT`).
Start `apps/web` with Vite on port 5291, then `node verify.mjs`, `club.mjs`, `guardian.mjs`, `shell.mjs`, `measure.mjs`.
`club-confirmation-*` needs the temporary harness: copy `harness-club.html` to `apps/web/` and `harness-club.tsx.txt` to
`apps/web/src/harness-club.tsx`, and delete both afterwards. No caller of `ClubPickerStep` passes `confirmationMessage`
today, so that view is only reachable this way; its wording in the harness is a stand-in.
