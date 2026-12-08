# TRN-4J2: fixes from the TRN-4I1 staging pass (all but the blocker)

Agent: figma-to-code. Decision Log #827, register Section 364, row B-426. Branch `claude/inspiring-sagan-2gw5do`, from `main` `ed200f1`. Not merged. Screenshots are kept outside the repository (the session scratchpad); nothing was committed for them. `render.yaml` and `AgeProofReviewPage.tsx` are untouched.

## Part A: admin tournament tables on phones (finding 2)

Changed in `apps/admin/src/pages/tournaments/tournaments.css` only.

- **Below 1280px** each row of the three tables is a card: name first, status beside it, then the other facts, then every action. Every action is at least 44 by 44 px (View, Players, Approve, Reject, View entries, the up and down arrows, Rename, delete, and the rename input). The head row is hidden; nothing hides behind overflow.
- **From 1280px** the tables stay. The one change: the Name column was `minmax(0, 1fr)` and collapsed (22 px on the list and 0 px on Entries at 1280, which the staging pass did not measure). It now has a 160 px floor and the other text columns give way first.
- The break is 1279px, not the Matches table's 1023px: beside the 260px sidebar the rows need about 870px.
- **The three tables changed (for the design side's narrow frames):** (1) the Tournaments list (`.tn-list`); (2) the Entries table (`.tn-entries`, with and without the Organiser line for a coordinator); (3) the tournament detail "Teams by area" table (`.tn-areas`, with and without the edit controls). The card is the Matches card: bordered, 8px radius, 14/16 padding, 12px between cards.
- **Other pages unchanged, how checked:** every selector in the new block starts with `.tn-list`, `.tn-entries` or `.tn-areas`; a spec (`narrowTables.css.test.ts`) fails if one does not; a search shows those three classes are used by only those three components in Admin (the `.tn-areas` in the public web app is a different app and stylesheet). No other `.ct-table` was changed. I did not render every other `.ct-table` page before and after.
- **Real viewport check** (Chromium, mocked API, as superadmin and as tournament coordinator, 320, 360, 390, 820, 1280, with screenshots): Name column never 0 px (narrow cards 98 to 706 px; 1280 list Name column in the screenshot is readable); every link and button on screen; every enabled one reached by Tab (the disabled up arrow on the first area and down arrow on the last are skipped by design); the coordinator's status label whole; page and table scroll width equal to the viewport. Screenshots were read for 1280 list, 390 areas, 390 and 360 entries.
- Spec added: `narrowTables.css.test.ts` (jsdom does not lay out CSS, so it reads the stylesheet).

## Part B: Add players on a running tournament (finding 3)

`tournamentPlayerShared.tsx` gains `canAddPlayers` and `closedPlayersMessage`. Running: "This tournament has started, so its players can't be changed here." Finished: "This tournament is over, so its players can't be changed." Cancelled: "This tournament was cancelled, so its players can't be changed." The Add players link is not shown (also not in the empty state, which now gives the same sentence) unless the tournament is draft or open. Specs in `TournamentPlayers.test.tsx`.

## Part C: "support will confirm your account" (finding 4)

Default taken: no admin verify action. `VerifyEmailPromptPage` row 3 now says the link may have expired and points to the existing "Resend verification email" button (and the junk folder). `VerifyEmailPage` (link invalid) said "We can confirm your account manually"; it now says links expire, check junk, and sign in to be taken to the page where a new email can be asked for. **Resend exists only on the signed-in prompt page**; the link-invalid page has none (it can't know who the person is), so it sends them to sign in. The "Contact support" button remains on both pages. For the founder to approve or change.

## Part D

1. Done. Create tournament now checks the start date (today or earlier, in the tournament's own time zone) in the form, shows "The start date must be in the future. Choose a day after today." next to the date field and moves focus there; the server's own refusal is shown the same way. Specs in `tournamentForm.test.ts` and `TournamentListAndCreate.test.tsx`.
2. Done. "Choose an area" (a/an chosen from the label the organiser typed; "Choose a county" unchanged).
3. Done. The match settings note reads "Leave a setting on its first choice to keep it off." The match History shows short sentences ("Added", "Result entered"); the cause of the raw lines was that the API sends `tournament.match_created` (a dot) while the word table was keyed `tournament_match_created`. Notes are no longer drawn in History (the raw detail stays in the superadmin's action log).
4. Done on the public pages: when the planned start date is still ahead of today the line says only "Started". The real start date is not in the public API, so it cannot be shown.
5. Done. Public Fixtures shows "Not played" for a scheduled match in a finished tournament (the match page's own chip is unchanged); the admin match page does not draw Emergency contact on a finished tournament.
6. Done. Settings, Roles shows the name (or email) of whoever recorded the vetting, looked up from the staff list; if not found it says only when.

## Part E: staff sign-in landing page

Found by reading the code: when a person signs out, the route guard redirects to `/login` stamped with the page they were on, so the next person to sign in on the same browser is sent to it (and sees "No access" if their role cannot open it). No stored path was involved (nothing is kept in browser storage) and no data from the previous person was shown. Fix: a deliberate sign-out (here or from another tab) leaves no return path; an expired session still returns to the same page. Not reproduced in a real browser. Specs in `RequireAdminAuth.test.tsx`.

## Left as they are, for the founder

- A result can be confirmed before kick-off (a coordinator may need to enter early when times change).
- An emergency contact is reachable only for a cleared player on that match's team sheet.

## Specs run

Admin: `src/pages/tournaments`, `src/pages/settings`, `src/auth`, `src/layout`, `noDeveloperNotes` (39 files, 628 passed). Web: `src/pages/grassroots`, `VerifyEmail` (16 files, 277 passed). `tsc --noEmit` clean for admin and web; `eslint` clean on the touched folders.

## Not done

- The public tournament match page and the player's own pages still show "Scheduled" in a finished tournament (only the Fixtures list was asked for).
- Figma narrow frames for the three tables (design side).
