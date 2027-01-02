# Internal text off the Terms and Privacy pages

2026-12-31. Register Section 585, Decision Log #1057. Follows `docs/selected-states-and-legal-notes-report.md`.

## How

- In `docs/legal-copy-draft-tos-privacy-policy.md`, text meant for the team is wrapped in `<!--internal-->` and `<!--/internal-->`. Counsel still sees everything. That step changed no wording; the founder's later wording changes are listed below.
- `legalSlice.ts` strips the marked text when the pages are built. It is not in the web bundle.
- A new test fails if either page shows "Decision Log", "Build Plan", "Log Book", "DPIA", "Part C", "Founder", "founder", a "#123" or "B-123" code, "<!--", or "counsel" anywhere but the draft warning.

## What was found

- Decision Log references, including "(Part C)" and "Part C row" pointers.
- Build Plan and Log Book section references, and two mentions of the DPIA draft.
- Notes about or to the founder and counsel ("Founder states counsel agrees ...", "Counsel and the founder should consider ...", "counsel review pending", "counsel to confirm").
- Drafting notes: "do not publish with a live date before that", "see the same placeholder ... Section title", the reason the liability clause was drafted narrowly, "carried from the DPIA draft", "this replaces the earlier 'no purge timer' position".
- Build status: "The staff screens for deciding an appeal are built in the Admin Console"; "An AWS account exists and the check key is configured ..."; the Sentry account, DSN and launch note; "This section should be revisited and expanded once a formal cookie and storage audit is done ...".

## Also repaired

- Privacy 1.1 read "username ( required": a space left by the earlier change-note removal.
- Privacy section 7: **three** bullets broke mid-sentence, not two (avatars; saved posts; never shown publicly). The page renderer now reads an unindented next line as part of the bullet, as Markdown does. No other block on either page changed.

## Draft warning in light theme (added at the founder's request)

The warning stays at the top while you scroll, and in light theme its tint was see-through, so page text showed through it. The tint is now laid on the page colour in both themes, as dark already did. No new colour.

On phones the warning now scrolls away with the page (600px wide or less, or 500px tall or less for a phone held sideways); it still stays at the top on tablets and desktops. Founder request. Checked in the browser at 390x844, 600x900, 601x900, 844x390, 768x1024 and 1440x900, light and dark, both pages. Screens: `docs/screens/legal-internal-text-removed/banner-scrolled-*.jpg`.

## "Not yet built" labels (founder request, later the same day)

Each labelled passage was checked against the code on `main`. Where it is built, the words "not yet built" were removed and **[PROPOSAL]** stays. This replaces the earlier instruction to keep them, so the "after" texts in the lists below are the first pass.

**Removed (built):** email verification before completing a profile (Terms 3.1); the image check and removal of location data (Terms 6.2, Privacy 2); the removal notices (Terms 7.5, with "the notices described here are designed but not yet in the app"); the 30-day purge of empty anonymised accounts (Terms 8.3, Privacy 9, two places); the email to a minor when their guardian approves and the safeguarding checks (Privacy 2); reporting a message with context (Privacy 8); a reporter's data held in full (Privacy 9 table); 12-month message deletion, keeping removed content, and removed pictures and videos (Privacy 9); the Contact Us form (Privacy 15, now "is a further route").

**Kept:** the review at the age of majority (Privacy 9, "Active account data" row). The app moves an account from minor to adult at 18 and emails the guardian. Nothing reviews the account's data then. *Later removed, with its label, on the founder's instruction (2027-01-01, Decision Log #1059): the row now reads "Account deletion request (see below) or guardian refusal of consent [PROPOSAL]". No label on either page says "not yet built".*

**Investigation hold, reworded (founder request).** The first check found the text promising more than the code does, so its label was kept. The wording of Terms 8.4 and of the paragraph and table row in Privacy 9 now follows `account-hold.rules.ts`, and "not yet built" is removed there too:

- A reported adult, or adult author of reported content: held while the report and any appeal run, then 6 months (as before).
- Under 18: the same once a moderator has looked at the report. Before that, only a child-safety concern holds the account, and only for a limited time where it comes from someone signed out or from a new or unverified account. The text states no number, because these limits are settings.
- The person who made the report: held only while the report is open or an appeal is waiting (the old text said until any appeal period had ended).
- A bad-faith hold runs 6 months from the finding (the old text said "for the 6 months").
- When a hold ends, deletion goes ahead in the ordinary way.

Counsel has not seen this wording. Rows 23 and 39 of the counsel question list in the source document say so.

**Built, but depends on live settings not visible from here:** the image check runs only with the image-checking keys set (without them a picture stays unpublished for a moderator), and uploads stay off until `MEDIA_UPLOADS_ENABLED` is set by hand.

**Also changed:** Terms 9.1 now reads "on the Leaderboard and, once it launches, in Discover".

The line count of the source document is unchanged (also after the rewording), so `docs/counsel-pack-check.py` still lines up.

## Figma frames (founder request, later the same day)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The eight Terms and Privacy frames now carry the text of the pages as they are after the changes above.

| Frame | Id | Height before | after | Blocks matching the page |
|---|---|---|---|---|
| Terms desktop, logged out / in | `6114:14352` / `6114:14222` | 11127 | 10607 | 70 of 70 |
| Terms mobile, logged out / in | `6116:14685` / `6116:14627` | 24020 | 22798 | 70 of 70 |
| Privacy desktop, logged out / in | `6114:14601` / `6114:14471` | 17751 | 16635 | 85 of 85, see below |
| Privacy mobile, logged out / in | `6116:14792` / `6116:14734` | 41698 | 38798 | 85 of 85, see below |

- "Matching" compares each block's text and bold and italic runs with the page component, by hash. In two Privacy lists Figma keeps the line-break characters bold; with line breaks left out of the style comparison they match too. A line break shows nothing.
- The three broken bullets are one list again. The five leftover paragraph layers are hidden, not deleted, in an `ARCHIVED legal-text-sync 2026-12-31` frame inside each Privacy frame.
- Footers moved to stay 48px under the text.
- The investigation hold rewording was applied afterwards to the same eight frames, and every block was compared again (same result). The standing check gave the same numbers again.
- Standing check: the 8723 top-level nodes counted before have the same ids in the same order. Eight more were appended during the pass (Bants "join refused" frames and labels, not from this work). Layer counts of the eight frames: Terms unchanged (361, 350, 276, 269); each Privacy frame one more (the archive frame). A layer count of every top-level node was not taken: the calls failed on 600 nodes and more, and it was not rerun in smaller batches.
- Screens opened: one Terms desktop frame in full, the merged list (mobile) and the retention table (desktop). The other frames were checked by text only.

## Judgement calls, please check

1. **Markers kept when their note went.** Privacy 7 (Leaderboard) and Privacy 10 (30-day reply) now end in a bare **[PROPOSAL]**, so neither reads as settled.
2. **"until counsel has reviewed it" removed** (Privacy 9, account deletion row). The draft warning already says legal review is pending, and Terms 8.3 states the same rule without it. It was a condition on the purge, so restore it if you want it shown. The row still says [PROPOSAL].
3. **Cookies (Privacy 6):** the "should be revisited ... once a formal audit is done" sentence was removed as a to-do. The [OPEN] note that no audit is recorded stays.
4. **Kept, though they could read as internal:** "not yet incorporated/confirmed at the time of this draft"; "documented, deliberately deferred product ideas"; "as currently implemented"; "a genuine strength of the current design"; "an automated check prompts them to"; "wired into the platform"; "we should configure it" (Sentry); "this document describes the intended design".

## Seen, not changed

- Wording slips: "if you turn it on, uses" (Privacy 1.9); "and or", "use of the Soccernity" (Terms 10.3).

## Checks

- Targeted tests only, one worker: the legal pages, 2 files, 20 tests, pass. The new bullet test fails on the old renderer.
- `tsc --noEmit` (web) and ESLint (legal pages and the build plugin): pass.
- `docs/counsel-pack-check.py`: same output before and after.
- Screenshots from the dev server with the API mocked: `docs/screens/legal-internal-text-removed/`.
- Not run: full suites, end-to-end and integration tests, a release build. CI on the pull request will run its own.
- Not checked: the live site, real phones, Safari, Firefox, a screen reader, the source document as GitHub renders it.

# Every removed or repaired passage

## Terms: 23 passages

1. Section intro
   - Before: `…of Service **Effective date: [PROPOSAL — TBD, to be set only once counsel has signed off; do not publish with a live date before that.]** **[PROPOSAL] Soccernity is operated…`
   - After: `…of Service **Effective date: [PROPOSAL — TBD]** **[PROPOSAL] Soccernity is operated…`
2. Section intro
   - Before: `…incorporated/confirmed at the time of this draft. Counsel and the founder must supply this before publication.]** In this document, "Soccernity,"…`
   - After: `…incorporated/confirmed at the time of this draft.]** In this document, "Soccernity,"…`
3. Section 1
   - Before: `…are documented, deliberately deferred product ideas (Build Plan Section 2.2) and are not part…`
   - After: `…are documented, deliberately deferred product ideas and are not part…`
4. Section 2.1
   - Before: `…to create a Soccernity account at all (Decision Log #19: confirmed, not a proposal). Soccernity will not create…`
   - After: `…to create a Soccernity account at all. Soccernity will not create…`
5. Section 2.2
   - Before: `…decision, not an over-reading of the law (Decision Log #8), because Soccernity is a…`
   - After: `…decision, not an over-reading of the law, because Soccernity is a…`
6. Section 3.2
   - Before: `…as currently implemented, create posts or comments (Build Plan Section 8.3 step 5; Decision Log #21 for the current scope of what "restricted" covers). The restriction is intended…`
   - After: `…as currently implemented, create posts or comments. The restriction is intended…`
7. Section 3.2
   - Before: `…not appear in another user's followers/following lists (Decision Log #41), and does not appear in Leaderboard rankings (Decision Log #45); see the Privacy Policy…`
   - After: `…not appear in another user's followers/following lists, and does not appear in Leaderboard rankings; see the Privacy Policy…`
8. Section 3.3
   - Before: `…link is sent to the new address (Decision Log #60). This is deliberate: a…`
   - After: `…link is sent to the new address. This is deliberate: a…`
9. Section 3.5
   - Before: `…the consent screen before they confirm. *Founder states counsel agrees to this for all minors; counsel review of this wording is pending.* 3.6. **Your age status…`
   - After: `…the consent screen before they confirm. 3.6. **Your age status…`
10. Section 3.7
   - Before: `…only if a regulator requires them. **[OPEN: counsel to confirm.]** ### 4. Your account…`
   - After: `…only if a regulator requires them. **[OPEN]** ### 4. Your account…`
11. Section 6.2
   - Before: `…breach Section 5. **[PROPOSAL, not yet built — Decision Log #371]** Photos you upload as…`
   - After: `…breach Section 5. **[PROPOSAL, not yet built]** Photos you upload as…`
12. Section 6.2
   - Before: `…embedded in an image is removed. **[OPEN: counsel.]** 6.3. If you delete…`
   - After: `…embedded in an image is removed. **[OPEN]** 6.3. If you delete…`
13. Section 6.3
   - Before: `…save other users have made on it (Decision Log #360). If you delete a…`
   - After: `…save other users have made on it. If you delete a…`
14. Section 7.1
   - Before: `…against the specific post, comment, or account (Build Plan Section 8.4). Reports are reviewed by…`
   - After: `…against the specific post, comment, or account. Reports are reviewed by…`
15. Section 7.3
   - Before: `…did not take or record that decision** (Decision Log #138). **An appeal against a…`
   - After: `…did not take or record that decision**. **An appeal against a…`
16. Section 7.3
   - Before: `…report, is reviewed by a moderator.** The staff screens for deciding an appeal are built in the Admin Console. If your account is…`
   - After: `…report, is reviewed by a moderator.** If your account is…`
17. Section 8.3
   - Before: `…them are removed.** **[PROPOSAL, not yet built — Decision Log #375]** 30 days after anonymisation,…`
   - After: `…them are removed.** **[PROPOSAL, not yet built]** 30 days after anonymisation,…`
18. Section 8.3
   - Before: `…stays anonymised and is not purged. **[OPEN: counsel review pending.]** 8.4. **Investigation hold: a…`
   - After: `…stays anonymised and is not purged. **[OPEN]** 8.4. **Investigation hold: a…`
19. Section 8.4
   - Before: `…cannot log in. **[PROPOSAL, not yet built — Decision Log #376; counsel review pending]** The hold lasts while…`
   - After: `…cannot log in. **[PROPOSAL, not yet built]** The hold lasts while…`
20. Section 9.1
   - Before: `…grassroots players visibility to scouts and clubs (Decision Log #45); a restricted-pending minor is…`
   - After: `…grassroots players visibility to scouts and clubs; a restricted-pending minor is…`
21. Section 10.2
   - Before: `…providers (our current sports-data provider is Highlightly, Decision Log #6, resolved); we do not guarantee…`
   - After: `…providers (our current sports-data provider is Highlightly); we do not guarantee…`
22. Section 10.3
   - Before: `…manipulate, or interfere with the service. **[PROPOSAL — standard limitation-of-liability language; drafted deliberately narrow here because a platform serving minors should not use broad liability waivers to avoid safeguarding responsibilities.]** To the fullest extent…`
   - After: `…manipulate, or interfere with the service. **[PROPOSAL]** To the fullest extent…`
23. Section 13
   - Before: `…your account, can be sent to **support@soccernity.com** (Decision Log #37), or through the Contact…`
   - After: `…your account, can be sent to **support@soccernity.com**, or through the Contact…`

## Privacy: 56 passages

1. Section intro
   - Before: `…Privacy Policy **Effective date: [PROPOSAL — TBD, to be set only once counsel has signed off; do not publish with a live date before that.]** This Privacy Policy explains…`
   - After: `…Privacy Policy **Effective date: [PROPOSAL — TBD]** This Privacy Policy explains…`
2. Section intro
   - Before: `…name, registration number, and registered address, TBD; see the same placeholder in the Terms of Service, Section title].** **A note on scope:**…`
   - After: `…name, registration number, and registered address, TBD].** **A note on scope:**…`
3. Section 1.1
   - Before: `…hash, never in plain text), username ( required before your profile is…`
   - After: `…hash, never in plain text), username (required before your profile is…`
4. Section 1.2
   - Before: `…18 (see Sections 7 and 8). *Founder states counsel agrees; counsel review of the wording is pending.* #### 1.3 Content you…`
   - After: `…18 (see Sections 7 and 8). #### 1.3 Content you…`
5. Section 1.7
   - Before: `…a genuine strength of the current design (noted in the project's own DPIA draft):** Soccernity does not currently…`
   - After: `…a genuine strength of the current design:** Soccernity does not currently…`
6. Section 1.8
   - Before: `…#### 1.8 Country and IP address **[OPEN: counsel to confirm]** We ask for your…`
   - After: `…#### 1.8 Country and IP address **[OPEN]** We ask for your…`
7. Section 1.9
   - Before: `…backup codes stored only as hashes. **[OPEN: counsel to read what is stored (Part C row 44)]** *Email verification:* every user…`
   - After: `…backup codes stored only as hashes. **[OPEN]** *Email verification:* every user…`
8. Section 3
   - Before: `…(see the Terms of Service, Section 3, and Build Plan Section 8.3). While restricted: - The…`
   - After: `…(see the Terms of Service, Section 3). While restricted: - The…`
9. Section 3
   - Before: `…implemented, cannot create feed posts or comments (Decision Log #21). - The account does…`
   - After: `…implemented, cannot create feed posts or comments. - The account does…`
10. Section 3
   - Before: `…not appear in other users' followers/following lists (Decision Log #41), and does not appear on the public Leaderboard (Decision Log #45). Once a guardian confirms…`
   - After: `…not appear in other users' followers/following lists, and does not appear on the public Leaderboard. Once a guardian confirms…`
11. Section 3
   - Before: `…account's permissions, consistent with the trust-and-safety approach in Log Book Section 10.1. **This restriction exists specifically…`
   - After: `…account's permissions, consistent with the trust-and-safety approach. **This restriction exists specifically…`
12. Section 4.2
   - Before: `…coarse device type ("mobile", "desktop" or "unknown")** (Decision Log #348). This record does **not**…`
   - After: `…coarse device type ("mobile", "desktop" or "unknown")**. This record does **not**…`
13. Section 4.3
   - Before: `…link is sent to the new address (Decision Log #60). 4.4. **Declining and withdrawing…`
   - After: `…link is sent to the new address. 4.4. **Declining and withdrawing…`
14. Section 4.5
   - Before: `…under 16 from its date of birth (Decision Log #349). The change takes effect…`
   - After: `…under 16 from its date of birth. The change takes effect…`
15. Section 4.5
   - Before: `…anonymised, and **has no retention period set** (Part C). 4.6. **Extra card verification…`
   - After: `…anonymised, and **has no retention period set**. 4.6. **Extra card verification…`
16. Section 5
   - Before: `…to send verification, password-reset, and guardian-consent emails (Decision Log #17). A guardian-consent email necessarily…`
   - After: `…to send verification, password-reset, and guardian-consent emails. A guardian-consent email necessarily…`
17. Section 5
   - Before: `…the public media address served through Cloudflare (Decision Log #307, #541). - **Stripe**: payment provider,…`
   - After: `…the public media address served through Cloudflare. - **Stripe**: payment provider,…`
18. Section 5
   - Before: `…known abuse imagery is in place. An AWS account exists and the check key is configured, so the automatic check can run. **[OPEN: counsel — cross-border transfer, and any…`
   - After: `…known abuse imagery is in place. **[OPEN: cross-border transfer, and any…`
19. Section 5
   - Before: `…from real use as of this draft (the account exists, the deployed API holds the DSN in staging and production, and the product has not launched). **[PROPOSAL, carried from the DPIA draft]** Before Sentry is switched…`
   - After: `…from real use as of this draft. **[PROPOSAL]** Before Sentry is switched…`
20. Section 5
   - Before: `…the application, database, and caching layer respectively (Decision Log #26, #536). Other users of the…`
   - After: `…the application, database, and caching layer respectively. Other users of the…`
21. Section 5
   - Before: `…of a child or another user. **[OPEN — Decision Log #9/#26 context]** We have not yet…`
   - After: `…of a child or another user. **[OPEN]** We have not yet…`
22. Section 5
   - Before: `…or Nigeria's NDPA 2023. This is flagged as an open item for counsel, not assessed as low-risk…`
   - After: `…or Nigeria's NDPA 2023. This is not assessed as low-risk…`
23. Section 6
   - Before: `…what the web app stores is recorded, Part C row 15]** Soccernity's web application keeps…`
   - After: `…what the web app stores is recorded]** Soccernity's web application keeps…`
24. Section 6
   - Before: `…ends when the browser is closed. This section should be revisited and expanded once a formal cookie and storage audit is done, particularly if any analytics or advertising technology is added in future. ### 7. Public and…`
   - After: `…ends when the browser is closed. ### 7. Public and…`
25. Section 7
   - Before: `…users it is meant to help most (Decision Log #45). A restricted-pending minor is…`
   - After: `…users it is meant to help most. A restricted-pending minor is…`
26. Section 7
   - Before: `…pseudonymously, consistent with Section 3. **[PROPOSAL]** Counsel and the founder should consider whether this trade-off, real names for minors, in service of future scouting visibility, ahead of the Discover pillar this MVP does not yet build, needs its own dedicated review before the Leaderboard actually goes live, given it is one of the more consequential minors'-data decisions in the product. - **Followers/following lists** are…`
   - After: `…pseudonymously, consistent with Section 3. **[PROPOSAL]** - **Followers/following lists** are…`
27. Section 7
   - Before: `…default for accounts that are not restricted-pending (Decision Log #31), a deliberate departure from…`
   - After: `…default for accounts that are not restricted-pending, a deliberate departure from…`
28. Section 7
   - Before: `…the platforms Soccernity is modelled after. **[PROPOSAL, flagged by the founder's own prior decision]** If Soccernity ever introduces…`
   - After: `…the platforms Soccernity is modelled after. **[PROPOSAL]** If Soccernity ever introduces…`
29. Section 7
   - Before: `…other guardian detail (name, relationship) is shown. *Founder states counsel agrees; counsel review of the wording is pending.*) ### 8. Direct messages…`
   - After: `…other guardian detail (name, relationship) is shown.) ### 8. Direct messages…`
30. Section 8
   - Before: `…even after a guardian has confirmed consent (Decision Log #346). The account is also…`
   - After: `…even after a guardian has confirmed consent. The account is also…`
31. Section 8
   - Before: `…does not reveal that the account exists (Decision Log #351). **Adults cannot start a…`
   - After: `…does not reveal that the account exists. **Adults cannot start a…`
32. Section 8
   - Before: `…not reveal that a minor's account exists (Decision Log #347). We also make the…`
   - After: `…not reveal that a minor's account exists. We also make the…`
33. Section 8
   - Before: `…every legitimate user for a low-yield attack (Decision Log #350, an accepted limitation, revisited only if counsel or a compliance requirement demands constant-time behaviour). The rule covers **starting**…`
   - After: `…every legitimate user for a low-yield attack. The rule covers **starting**…`
34. Section 9
   - Before: `…**Every period below is a starting proposal for counsel to confirm or revise, not final policy, per the retention-policy skeleton in Build Plan Section 8.2, refined where the product has since made a concrete decision (Decision Log #42, #341, #344).** | Data type |…`
   - After: `…**Every period below is a starting proposal, not final policy.** | Data type |…`
35. Section 9
   - Before: `…marked permanently deleted. **[PROPOSAL, not yet built — Decision Log #375; counsel review pending]** 30 days after anonymisation…`
   - After: `…marked permanently deleted. **[PROPOSAL, not yet built]** 30 days after anonymisation…`
36. Section 9
   - Before: `…stays anonymised and is not purged until counsel has reviewed it (this replaces the earlier "no purge timer" position, Decision Log #344) | Automatic, scheduled, unless…`
   - After: `…stays anonymised and is not purged | Automatic, scheduled, unless…`
37. Section 9
   - Before: `…and save others made on it (Decision Log #360) | Immediate, on your…`
   - After: `…and save others made on it | Immediate, on your…`
38. Section 9
   - Before: `…| **Investigation hold** **[PROPOSAL, not yet built — Decision Log #376; counsel review pending]** | If you are…`
   - After: `…| **Investigation hold** **[PROPOSAL, not yet built]** | If you are…`
39. Section 9
   - Before: `…held in full** **[PROPOSAL, not yet built — counsel review pending]** | Held in full…`
   - After: `…held in full** **[PROPOSAL, not yet built]** | Held in full…`
40. Section 9
   - Before: `…separate timer | | **Age-reclassification log** (Decision Log #349) | One row per…`
   - After: `…separate timer | | **Age-reclassification log** | One row per…`
41. Section 9
   - Before: `…**Messages between users** **[PROPOSAL, not yet built — Decision Log #478]** | Deleted automatically **12…`
   - After: `…**Messages between users** **[PROPOSAL, not yet built]** | Deleted automatically **12…`
42. Section 9
   - Before: `…or a message) **[PROPOSAL, not yet built — Decision Log #483]** | Hidden from other…`
   - After: `…or a message) **[PROPOSAL, not yet built]** | Hidden from other…`
43. Section 9
   - Before: `…a moderator removed** **[PROPOSAL, not yet built — Decision Log #484]** | Made unavailable at…`
   - After: `…a moderator removed** **[PROPOSAL, not yet built]** | Made unavailable at…`
44. Section 9
   - Before: `…hold. **[OPEN: statutory reporting and evidence set-aside, Part C row 37]** | | **Pictures and…`
   - After: `…hold. **[OPEN: statutory reporting and evidence set-aside]** | | **Pictures and…`
45. Section 9
   - Before: `…if the law requires it. **[OPEN: counsel, the period and any release of the file, Part C row 37]** | | Moderation reports…`
   - After: `…if the law requires it. **[OPEN: the period and any release of the file]** | | Moderation reports…`
46. Section 9
   - Before: `…are removed. This is a deliberate design (Decision Log #341), chosen because removing a…`
   - After: `…are removed. This is a deliberate design, chosen because removing a…`
47. Section 9
   - Before: `…during this time. **[PROPOSAL, not yet built — Decision Log #376; counsel review pending]** After the investigation and…`
   - After: `…during this time. **[PROPOSAL, not yet built]** After the investigation and…`
48. Section 9
   - Before: `…keep, or delete, their own account. **[OPEN — Nigerian-counsel cross-check]** Whether Nigeria's NDPA 2023…`
   - After: `…keep, or delete, their own account. **[OPEN]** Whether Nigeria's NDPA 2023…`
49. Section 9
   - Before: `…above has not been separately confirmed by Nigerian counsel and should not be assumed identical without that review. A minor's account that…`
   - After: `…above has not been separately confirmed and should not be assumed identical. A minor's account that…`
50. Section 10
   - Before: `…rights, and Soccernity's own stated principle (Log Book Section 10.1) is to apply the…`
   - After: `…rights, and Soccernity's own stated principle is to apply the…`
51. Section 10
   - Before: `…effect on you, without human involvement, **[PROPOSAL, for counsel to confirm]** Soccernity does not currently…`
   - After: `…effect on you, without human involvement, **[PROPOSAL]** Soccernity does not currently…`
52. Section 10
   - Before: `…"about" a user in this legal sense, but counsel should confirm that reading). **For a minor's account:**…`
   - After: `…"about" a user in this legal sense). **For a minor's account:**…`
53. Section 10
   - Before: `…may exercise which right alone, remain open for counsel (Part C). **To exercise any of…`
   - After: `…may exercise which right alone, remain open. **To exercise any of…`
54. Section 10
   - Before: `…days**, for consistency across jurisdictions. **[PROPOSAL]** Counsel should confirm this is consistent with NDPA 2023's own requirements. **You also have the…`
   - After: `…days**, for consistency across jurisdictions. **[PROPOSAL]** **You also have the…`
55. Section 11
   - Before: `…in part on the still-developing hosting setup (Decision Log #26). ### 12. Children's privacy:…`
   - After: `…in part on the still-developing hosting setup. ### 12. Children's privacy:…`
56. Section 12
   - Before: `…edge case bolted onto an adult product (Log Book Section 10.1). Sections 3 and 4…`
   - After: `…edge case bolted onto an adult product. Sections 3 and 4…`
