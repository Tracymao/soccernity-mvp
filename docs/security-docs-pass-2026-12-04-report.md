# Security docs pass, 2026-12-04: report

Docs only. Branch `docs/security-audit-decisions-2026-12-04`, cut from `origin/main` `fa3ec89b` (merge of PR #1099, 2026-12-05 17:08 UTC). This report records what the pass did, what it found and did not change, and what it did not run. It decides nothing beyond what the founder stated.

## 1. What was touched

Edited: `docs/build-register.md`, `docs/launch-gate-runbook.md`, `docs/deployment.md`, `docs/pen-test-scope-brief-draft.md`, `docs/project-status-log.md` (one bullet, at the end, as `CLAUDE.md` says), and this report (new). Not touched: the Build Plan or Log Book `.docx`, any code, any Figma file, any legal draft (DPIA, incident plan, privacy and terms drafts, addenda), `docs/pending-copy-manifest.md`, the counsel pack, `CLAUDE.md`. No `.env`, key, token or DSN was read, pasted or printed (see section 9 for one identifier that appeared in a command's output).

## 2. The numbers used, and why they are not the expected ones

| | Expected in the task | Free on `origin/main` `fa3ec89b` | Used |
|---|---|---|---|
| Decision Log | #711 to #715 | #711 to #715 are taken (CH-H41 to CH-H44 and the Messages pass); #716 onward is free (searched `docs`, `CLAUDE.md`, `services`, `apps`, `packages`) | **#716 to #720** |
| Register row | B-384 | B-384 to B-387 are taken | **B-388** |
| Register section | 288 | 288 to 292 are taken | **293** |

Mapping: (a) full security audit, order = **#716**; (b) vendor = **#717**; (c) staging test caps = **#718**; (d) severity scale = **#719**; (e) test accounts = **#720**. The task's "Spec status = #711 to #715" was read as the row's Decision Log column and the start of its Spec status text: both say #716 to #720.

## 3. Handshake

- `git fetch origin`; `origin/main` is `fa3ec89b80179042cbecd34a5a8ad9d066b62d6c`.
- Open pull requests: `gh pr list` is refused here (it needs GraphQL), so the REST list was used (`gh api repos/Tracymao/soccernity-mvp/pulls?state=open`). It returned `[]`: no open PR, so none touches the register, the runbook, `docs/deployment.md` or the brief. The five Figma and web passes the task named (Decision Log #703 to #710, Sections 281 to 287) are already on `main`. `git ls-remote origin 'refs/pull/*/head'` lists closed PRs too and was not used as the test. The check was repeated just before the PR was opened: the result is in the pull request description.
- `CLAUDE.md` read for the docs rules: the status log is `docs/project-status-log.md` (newest at the end), and a PR that changes something the status describes must update it in the same PR; a PR that resolves a Decision Log entry must forward-point the earlier entry's Status cell (see 7, open follow-up 1: the docx is not touched, so the pointers are in the register's Section 7 rows).
- Shape copied from: Sections 277 to 279 (and 289 to 292 for the newest), and Section 267 (B-382), the last section that added a row **and** moved the counters (header "Updated" paragraph, Register size paragraph, W12 line and Total of the Waves table, the W12 `B-IDs` list, Section 7 heading and rows). Sections 270 and 289 to 292 added rows B-383 to B-387 and said "no counter change", so the counters already lagged (see 8, item 3).

## 4. Statements that contradict the founder's statements

The founder statements are those of 2026-11-18, 2026-11-19, 2026-11-21, 2026-11-23 and 2026-12-04 in the task. Each note says "founder statement", none says "verified", and no Done box was ticked. Old text was kept as history. Line numbers are the old files'.

### 4a. Found and changed (a dated STATUS note was added after each)

| File and line | What the old text says | Contradicted by |
|---|---|---|
| runbook 9 | Render NOT configured; AWS (Rekognition) and the R2 buckets not yet created; Postmark signup only; Highlightly unknown; nothing run against a real account or deployment. A new paragraph after it lists all the statements | 11-18, 11-19, 11-21, 11-23, 12-04 |
| runbook 58 (1.1) | Render exists but is NOT configured, on purpose | 11-23 |
| runbook 64 (1.4) | Create four R2 buckets | 11-18 (created; number not stated) |
| runbook 66 (1.5) | Postmark PENDING APPROVAL, a launch gate | 11-18, 11-19, 11-21 |
| runbook 74 (1.9) | (agrees; adds the statements) | 11-19, 11-23, 12-04 |
| runbook 76 (1.10) | founder to confirm whether a Highlightly account exists | 11-19 (key exists) |
| runbook 147 (4.1) | The Blueprint has never been imported and `render.yaml` never validated; nothing connected or configured | 11-23 |
| runbook 157 (4.5) | no Render deploy has ever happened | 11-23 |
| runbook 181 (5.5) | first superadmin: tested only against scratch databases | 12-04 (created on staging; whether by the command is not stated) |
| runbook 200 (6.1) | nothing has been connected or run against Render or Neon | 11-23 |
| runbook 202 (6.2) | `ADMIN_2FA_ENFORCED` to be set on staging | 12-04 (true on staging; enrolment and the recovery rehearsal not stated) |
| runbook 220 (6.8, item 5) | R2 cross-bucket copy UNPROVEN | 12-04 (real photo and video approved; copy path not stated, so it stays UNPROVEN) |
| runbook 270 (7.8) and 452 (F5) | vendor, budget, scope, severity scale, "resolved", retest window all NOT DECIDED | 12-04 (#716 to #720): ANSWERED IN PART; STILL OPEN vendor, budget, test window, retest window, scope sign-off |
| runbook 282 (8.3) | Postmark approval must be through; live delivery never exercised | 11-21 |
| runbook 288 (8.6), 294 (8.9), 310 (9.5), 359 (Part 11 row), 483 (Appendix A) | `ADMIN_2FA_ENFORCED` mentions | 12-04 (staging true) |
| runbook 300 (Part 9, "Do not start until") | Postmark approval is through | 11-21 |
| runbook 390, 393, 394, 398, 399, 406, 411, 413, 419, 434, 437, 439 (checklist) | the Step cell of 1.1, 1.4, 1.5, 1.9, 1.10, 4.1, 5.5, 6.2, 6.8, 7.8, 8.3, 8.6 | as above; Done column untouched |
| runbook 460 (closing "Also open" line) | Postmark account approval is open | 11-21 |
| deployment.md 16 | "every step below is still outstanding" | 11-18, 11-23, 12-04 |
| deployment.md 143 (about 142) | Render NOT configured, nothing connected | 11-23 |
| deployment.md 226 | R2 proof "not verified against a real bucket" | 11-18; runbook 6.8 STATUS of 2026-11-21 |
| deployment.md 242 | no AWS account, no automatic check | 11-19, 11-23 |
| deployment.md 538 | "the first real approval on staging is the test" | 12-04 (copy path not stated; stays UNPROVEN) |
| deployment.md 562 | Render NOT configured, Blueprint not imported | 11-23 |
| deployment.md 643 | "nobody has deployed this yet" | 11-23 |

The task said the cross-bucket part of 6.8 is "part 4". In the runbook the list is numbered 1 to 6 and **item 4 is the optional lifecycle rule; the cross-bucket copy is item 5**. The note is on item 5 and says so. The 6.8 STATUS of 2026-11-21 also calls it "part 5 (the cross-bucket copy, step 6.14)", but step 6.14 is the suspected-illegal-imagery path, not the copy test (see 8, item 6).

### 4b. Found and deliberately not changed

- Runbook 1.2, 1.3, 1.6, 1.7, 1.8: instructions that the statements agree with (separate Neon and Upstash instances, Stripe test keys, MaxMind keys, Sentry projects). The Sentry statement does not say a DSN is set in Render, so 1.8's and 6.6's "until a real DSN exists" stay.
- Runbook 6.3's "while the Postmark account is pending approval, use a `soccernity.com` address": conditional, so it is not contradicted.
- Runbook F2, F4, F7, F8, F10, F13, F15, F17, F19: not touched, as instructed.
- Runbook 9's "The platform is not live" and the title line "DRAFT v0.1, written 2026-11-14": kept. The statements do not say whether the product has launched, so nothing here states it, and line 9's own note says it neither confirms nor withdraws that sentence.
- Runbook 4.1's bullet "`soccernity-api-staging` (branch `staging`, plan `free`)" and 8.5's "whether Render's free plan accepts the Docker runtime for staging": stale since Decision Log #537 (staging is Starter), not contradicted by the statements, so left (8, item 7).
- `docs/deployment.md` 172 and 637 (Postmark and the accounts "you create"): instructions, left.
- Register: B-090, B-254 and B-267 "What is missing" cells and older sections that call accounts, staging or Render missing: history. B-267 carries a dated line.

## 5. Every line changed (before and after)

Generated from the diff against `origin/main` `fa3ec89b`. Line numbers are the old file's unless it says "now". "BEFORE" is empty for an insertion. A line that is new as a whole is shown as its first 220 characters, and its full text is in the file.

### docs/build-register.md

- line 3 (origin/main numbering; line 3 now), 1 edit(s):
  - after "... Figma notes on B-381 and Section 265 were updated in place.": INSERTED:  Updated 2026-12-04 (Security session docs pass, Decision Log #716 to #720): B-388 added (W12), register size 364; Section 7 extended with rows for #716 to #720 and dated pointers on the #448 and #451 rows; Section 293 added; dated lines appended to B-254 and B-267; no other existing row was edited.
- line 27 (origin/main numbering; line 27 now), 3 edit(s):
  - at "...Register size: **36": BEFORE: 3 | AFTER: 4
  - at "...Register size: **363 B-IDs** (41 carry gap frames, 32": BEFORE: 2 | AFTER: 3
  - after "... work items or Figma re-syncs with no gap frame of their own": INSERTED: ; was 363 = 41 + 322 before Decision Log #716 (B-388, Section 293; it carries 0 gap frames)
- line 45 (origin/main numbering; line 45 now), 1 edit(s):
  - at "...| W12 Security baseline | 2": BEFORE: 1 | AFTER: 2
- line 46 (origin/main numbering; line 46 now), 1 edit(s):
  - at "...| **Total** | **3": BEFORE: 59 | AFTER: 60
- line 307 (origin/main numbering; line 307 now), 1 edit(s):
  - after "...ing is live and after two-factor and image screening exist).": INSERTED: ; 2026-12-04 (#717, #718, #719; Section 293; stated by the founder): the formal test is done by a human, accredited firm, chosen by the founder from the criteria in Section 7 of docs/pen-test-scope-brief-draft.md; AI agents do the broad internal sweep (B-388); vendor, budget and dates stay OPEN. It runs last (layer 4 of #716), on a frozen build, after the code audit, the staging live check and the whole-suite Playwright run are fixed. Staging caps for any test: #718. Severity scale (CVSS bands; a child's data, consent controls, age gate, minor restrictions or the suspected-illegal-imagery path is at least High) and the meaning of 'resolved': #719. The brief was refreshed 2026-12-04. The Build Plan docx has no #716 to #720 row (open follow-up).
- line 320 (origin/main numbering; line 320 now), 1 edit(s):
  - after "...IRMED whether Render's free plan runs a Docker service (F2).": INSERTED: ; 2026-12-04 (#716, #718, #720; Section 293): the live-check items here, (a) to (e) and the others that can run on staging, are part of layer 2 of the full security audit (B-388), which the Security session runs within the staging caps of #718 (one test account and one source IP for rate-limit testing, no flood or load tests, a low volume of email to inboxes we control, Stripe test mode only, a small capped number of screened uploads, never the dev database, production or real data) using the accounts of #720. Item (b) needs two networks; #718 says one source IP for rate-limit testing; who runs (b) and from which networks is recorded, not decided. The wiring statements in the 'What is missing' cell above are older than the founder statements of 2026-11-18 to 2026-12-04 (staging live, Render configured; see the runbook dated notes) and are not edited.
- new line 439: | B-388 | Full pre-launch security audit (launch gate; OPEN): layers 1 to 3 and 5 of Decision Log #716 - 1 a read-only code audit of `main` (every finding verified by the Security session against the repo), 2 a live chec ... [1977 characters; full text in the file]
- line 520 (origin/main numbering; line 521 now), 2 edit(s):
  - at "...B-IDs (2": BEFORE: 1 | AFTER: 2
  - after "..., B-269 (frontend_toolchain_major), B-272 (dob_key_rotation)": INSERTED: , B-388 (security_audit)
- line 630 (origin/main numbering; line 631 now), 1 edit(s):
  - after "...## 7. Decision Log #367-#690 ": INSERTED: and #716-#720 
- line 715 (origin/main numbering; line 716 now), 1 edit(s):
  - after "... once B-254 has run; forward-pointer on #428 (Section 62a). ": INSERTED: 2026-12-04 pointer: #719 defines 'High', 'Critical' and 'resolved' for this item (CVSS bands; the safeguarding floor of High; 'resolved' is fixed and retested, or accepted in writing by the founder, never for a Critical or a safeguarding-floor High); #716 puts the check at B-388 layers 1 to 3 and 5 as well as at B-254; see Section 293. 
- line 718 (origin/main numbering; line 719 now), 1 edit(s):
  - after "...dor and budget OPEN; forward-pointer on #427 (Section 62a). ": INSERTED: 2026-12-04 pointer: the timing is unchanged; #716 places the external test last (layer 4), on a frozen build, after the code audit, the staging live check and the whole-suite Playwright run are fixed, and #717 records that the vendor is a human, accredited firm still to be chosen; see Section 293. 
- new line 902: | #716 | B-388 (also B-254, B-267, B-090) | Yes (2026-12-04); stated by the founder, the Security session's recommendation adopted as recommended: the full security audit in five layers (code audit of main, live check of ... [410 characters; full text in the file]
- new line 903: | #717 | B-254, B-388 | Yes (2026-12-04); stated by the founder: the formal test is by a human, accredited firm, AI agents do the broad internal sweep, the founder picks the vendor from the brief's Section 7 criteria; ve ... [271 characters; full text in the file]
- new line 904: | #718 | B-388, B-267, B-254 | Yes (2026-12-04); stated by the founder: staging test caps (one test account and one source IP for rate-limit testing, no flood or load tests, a short window, a low volume of email to inbox ... [385 characters; full text in the file]
- new line 905: | #719 | B-254, B-388, B-090 | Yes (2026-12-04); stated by the founder: CVSS severity bands, a floor of High for anything touching a child's data, the consent controls, the age gate, the restrictions on minors or the sus ... [404 characters; full text in the file]
- new line 906: | #720 | B-388, B-254, B-267 | Yes (2026-12-04); stated by the founder: who issues and deletes the test accounts (the founder for the vendor test; an agent creates and the founder deletes for the Security session's live  ... [275 characters; full text in the file]
- new line 7181: ## 293. Updates 2026-12-04 (Security session docs pass: the full security audit, the vendor, staging test caps, the severity scale and test accounts; Decision Log #716 to #720; new row B-388; counter: register size 363 t ... [275 characters; full text in the file]
- new line 7182: 
- new line 7183: This section records what the founder stated on 2026-12-04 and what this docs pass changed. It decides nothing beyond that statement. It changes no code, Figma file, legal draft, secret or the Build Plan docx. The founde ... [376 characters; full text in the file]
- new line 7184: 
- new line 7185: - Numbering: the brief expected Decision Log #711 to #715, B-384 and Section 288. On `origin/main` `fa3ec89b` those were already taken (Decision Log #711 to #715, B-384 to B-387, Sections 288 to 292, and the five Figma a ... [532 characters; full text in the file]
- new line 7186: - Section 293 follows Section 292 at the end of the file; Sections 286 (before Section 280) and 288 (before Section 285) sit out of order higher up and are not touched.
- new line 7187: 
- new line 7188: ### 293a. What was recorded (one entry per decision; each stated by the founder on 2026-12-04, the Security session's recommendation adopted as recommended)
- new line 7189: 
- new line 7190: - **#716 Full security audit, order.** Owner: the Security session, which owns all security matters. Layers: (1) a code audit of `main` by read-only agents, every finding verified by the Security session against the repo ... [1120 characters; full text in the file]
- new line 7191: - **#717 Vendor.** Owner: the founder. The formal test is done by a human, accredited firm; AI agents do the broad internal sweep; the founder picks the vendor personally from the criteria in Section 7 of the brief (refr ... [328 characters; full text in the file]
- new line 7192: - **#718 Staging test caps.** Owner: the Security session, with the founder. Rate-limit testing on one test account and one source IP; no flood or load tests; a short window, with staging Redis on pay-as-you-go (a spend  ... [533 characters; full text in the file]
- new line 7193: - **#719 Severity scale.** Owner: the founder. CVSS bands: Critical 9.0 to 10, High 7.0 to 8.9, Medium 4.0 to 6.9, Low 0.1 to 3.9. A finding that touches a child's data, the consent controls, the age gate or the restrict ... [826 characters; full text in the file]
- new line 7194: - **#720 Test accounts.** Owner: the founder. For the vendor test the founder issues and deletes the accounts; for the Security session's own live check an agent creates them on staging, the founder checks the list and d ... [562 characters; full text in the file]
- new line 7195: - **Register.** New row B-388 (launch gate, W12, copied from B-254's cell shape, no frame). Dated lines appended to B-254 (#717 to #719) and B-267 (the live-check items are part of layer 2). Section 7 gains rows #716 to  ... [361 characters; full text in the file]
- new line 7196: - **Founder statements recorded elsewhere (not decisions).** Runbook and `docs/deployment.md`: dated STATUS notes for 2026-11-18, 2026-11-19, 2026-11-21, 2026-11-23 and 2026-12-04, each marked "founder statement", none t ... [469 characters; full text in the file]
- new line 7197: 
- new line 7198: ### 293b. Adopted defaults (veto-able)
- new line 7199: 
- new line 7200: - B-388 sits in W12 (Security baseline) with B-254, not W11, because it is a security row executed at the launch gate; the Decision Log column holds #716 to #720 and the Spec status cell begins "Recorded 2026-12-04 (#716 ... [236 characters; full text in the file]
- new line 7201: - The counters were moved by one, as Section 267 did for B-382 (header paragraph, Register size paragraph, W12 line and Total in the Waves table, the W12 `B-IDs` list). The Section 7 heading now reads "#367-#690 and #716 ... [305 characters; full text in the file]
- new line 7202: - The pointers on #448 and #451 are in the Section 7 rows (append only), because the docx is not edited.
- new line 7203: - The brief's rows marked "PROPOSED DEFAULT, NOT DECIDED" (test window, source addresses, contact, out of scope, forbidden techniques, report visibility, retest) and its PROPOSED vendor criteria (Section 7) are proposals ... [273 characters; full text in the file]
- new line 7204: - The date 2026-12-04 is used for the statements and the pass (the session clock reads 2026-12-05).
- new line 7205: 
- new line 7206: ### 293c. Recorded, not decided
- new line 7207: 
- new line 7208: - Vendor, budget, tester-days, test window, retest window, contract and NDA owner, scope sign-off: OPEN (#717).
- new line 7209: - Whether the staging Redis plan has a spend limit: unverified.
- new line 7210: - Item (b) of B-267 needs two networks; #718 caps rate-limit testing at one source IP. Who runs (b) and from which networks: not decided.
- new line 7211: - The dates of layers 1, 2, 3 and 5, and what "frozen build" is (a commit, a tag): not decided.
- new line 7212: - Which of the founder's infrastructure statements the Security session's live check confirms: not decided; they stay "founder statement".
- new line 7213: - Whether the product has launched: not stated, so not recorded anywhere in this pass.
- new line 7214: - Housekeeping (numbering, the W12 placement, the +1 counters, the date label): recorded, not decided.
- new line 7215: 
- new line 7216: ### 293d. Statements now stale (named, NOT edited elsewhere)
- new line 7217: 
- new line 7218: - The Build Plan docx: no #716 to #720 row; the Status cells of #448 and #451 carry no pointer.
- new line 7219: - This register: the "What is missing" text of B-090, B-254 (the part about wiring) and B-267 ("Render is not connected, there is no staging ..."), and the older sections that call accounts, buckets, staging or Render mi ... [341 characters; full text in the file]
- new line 7220: - The Section 1 counters already lagged before this pass: the table holds 385 rows under 'Register' and B-383 to B-387 were added by sections that said "no counter change", so "364" is the previous figure plus one, not a ... [260 characters; full text in the file]
- new line 7221: - Legal and counsel drafts not touched by this pass (incident-response plan draft, DPIA outline and addenda, counsel pack, privacy and terms drafts, `docs/pending-copy-manifest.md`) may still describe Postmark as pending ... [275 characters; full text in the file]
- new line 7222: - `CLAUDE.md` and older `docs/project-status-log.md` bullets that describe the platform as unconfigured.
- new line 7223: - Inside the four edited documents, older sentences were kept and given a dated note rather than rewritten.
- new line 7224: 
- new line 7225: ### 293e. Verification
- new line 7226: 
- new line 7227: - Register compared positionally with `git show origin/main:docs/build-register.md` (line by line, `difflib`): old cells are a prefix of the new ones; the only other changes are the counters named in 293b, the Section 7  ... [326 characters; full text in the file]
- new line 7228: - Not run: any test, build or CI check (no code changed; CI cannot be read from here). `docs/check_version_consistency.py` does not exist in the repo; the founder runs the Project copy locally.
- new line 7229: 

### docs/launch-gate-runbook.md

- line 9 (origin/main numbering; line 9 now), 1 edit(s):
  - after "...n, follow the vendor's own current documentation on the day.": INSERTED:  **STATUS 2026-12-04 (founder statements, listed in the next paragraph):** the sentences in this paragraph that say Render is NOT configured, that AWS (Rekognition) and the Cloudflare R2 buckets are NOT yet created, that Postmark is only 'signup done', that Highlightly is unknown, and that nothing has been run against a real account or deployment, are out of date. 'The platform is not live' is older text too: the founder's statements say nothing about launch either way, so this note neither confirms nor withdraws it. All of the older text is kept as history.
- new line 10: 
- new line 11: **STATUS 2026-12-04 - founder statements 2026-11-18 to 2026-12-04.** Each line below is the founder's own statement, passed to the Security docs pass in writing. None was read from a file or checked by an agent, so none  ... [1766 characters; full text in the file]
- line 58 (origin/main numbering; line 60 now), 1 edit(s):
  - after "...ankfurt) and cannot be changed later (`docs/deployment.md`).": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-23):** Render is configured and both environments are deployed, so 'NOT configured, on purpose: connect nothing until the launch gate' is out of date. Not verified by the Security session; the Done box is not ticked.
- line 64 (origin/main numbering; line 66 now), 1 edit(s):
  - after "...de listing; not checked against Cloudflare's documentation).": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-18):** the R2 buckets were created. The statement does not say how many (this step asks for four), their jurisdiction, the token scope or the CORS rule; step 6.8's STATUS of 2026-11-21 records what was checked on staging. Not verified by the Security session; the Done box is not ticked.
- line 66 (origin/main numbering; line 68 now), 1 edit(s):
  - after "... "not left as-is alongside a real API key" (`.env.example`).": INSERTED:  **STATUS 2026-12-04 (founder statement):** 2026-11-18 the Postmark domain was verified, the production server was created and billing was added; 2026-11-19 a Postmark staging server (Live) exists; 2026-11-21 approval was submitted and granted, so it can email any domain. The 'PENDING APPROVAL' paragraph above is history, and 'Getting Postmark approved is a launch gate' is met per the founder's statement. Not tested or verified by the Security session; the Done box is not ticked.
- line 74 (origin/main numbering; line 76 now), 1 edit(s):
  - after "...oved automatically; every upload would wait for a moderator.": INSERTED:  **STATUS 2026-12-04 (founder statement):** 2026-11-19 the AWS account exists with the AI-services opt-out set, a Rekognition key and a budget alert; 2026-11-23 the Rekognition key is configured; 2026-12-04 a real photo and a real video have been approved on staging. This agrees with the text above and answers 'Not yet created: AWS' in the opening paragraph. Not verified by the Security session; the Done box is not ticked.
- line 76 (origin/main numbering; line 78 now), 1 edit(s):
  - after "...rmed `x-rapidapi-key` alone returns 200 on the direct host).": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-19):** the Highlightly key exists, which answers 'whether an account exists: the founder to confirm'. The statement does not say whether the key is set in Render or whether live data has flowed (step 6.9 stays open).
- line 147 (origin/main numbering; line 149 now), 1 edit(s):
  - after "...If any fails, STOP and tell an agent; do not edit around it.": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-23):** Render is configured and both environments are deployed, so 'The Blueprint has never been imported, and `render.yaml` has never been validated by Render' and 'nothing is connected or configured, on purpose' are out of date. The statement does not say whether the services were created by a Blueprint import or by hand, and the 'Unverified, from the hosting report' list above has not been re-checked by the Security session. The Done box is not ticked.
- line 157 (origin/main numbering; line 159 now), 1 edit(s):
  - after "...as ever happened (`docs/infra-api-docker-ffmpeg-report.md`).": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-23):** both environments are deployed on Render, so 'no Render deploy has ever happened' is out of date. Whether the first deploy's build log looked as described above was not stated.
- line 181 (origin/main numbering; line 183 now), 1 edit(s):
  - after "... or a real terminal prompt. ROW/SOURCE: B-319, B-267, B-090.": INSERTED:  **STATUS 2026-12-04 (founder statement):** the first superadmin has been created on staging. The statement does not say whether `create-first-superadmin` was used, so 'UNKNOWN: the command was tested only against scratch databases' is not updated. Production is not covered by the statement. The Done box is not ticked.
- line 200 (origin/main numbering; line 202 now), 1 edit(s):
  - after "...t version 1 with a fresh key (no rotation needed at launch).": INSERTED:  **STATUS 2026-12-04 (founder statement):** Render is configured and deployed (2026-11-23), so 'nothing has been connected or run against them' is out of date; the statement does not say the rehearsal has been run, so this rehearsal is still the first run.
- line 202 (origin/main numbering; line 204 now), 1 edit(s):
  - after "...l Neon database; rehearse the read-only Step 0 on staging.**": INSERTED:  **STATUS 2026-12-04 (founder statement):** `ADMIN_2FA_ENFORCED` is true on staging and the first superadmin has been created on staging. The statement does not say whether the enrolment screen was seen, the 10 backup codes were saved or the read-only recovery Step 0 was rehearsed, so those checks stay open. Not verified by the Security session; the Done box is not ticked.
- line 220 (origin/main numbering; line 222 now), 1 edit(s):
  - after "...rom `media.soccernity.com` and gone from the private bucket.": INSERTED:  **STATUS 2026-12-04 (founder statement):** a real photo and a real video have been approved on staging. The statement does not say whether R2's own cross-bucket copy worked or the through-the-API fallback (the logged warning `[storage] cross-bucket CopyObject refused ... copying through the API instead`) was used, so this part stays UNPROVEN until the Security session's live check (layer 2 of Decision Log #716) records which path ran. (This is the cross-bucket-copy item of 6.8: item 5 in this list, not item 4, which is the optional lifecycle rule.)
- line 270 (origin/main numbering; line 272 now), 1 edit(s):
  - after "...ff, severity scale, what "resolved" means, retest window.** ": INSERTED: **ANSWERED IN PART 2026-12-04 (Decision Log #716 to #720, founder statement):** the test is done by a human, accredited firm, and AI agents do a broad internal sweep first (the full security audit, B-388); the severity scale and the meaning of 'resolved' are fixed (#719); the staging caps (#718) and the test accounts (#720) are fixed; the vendor criteria are in Section 7 of the brief, which was refreshed 2026-12-04. **STILL OPEN:** vendor, budget, test window, retest window and scope sign-off. 
- line 282 (origin/main numbering; line 284 now), 1 edit(s):
  - after "...he report). Postmark live delivery has never been exercised.": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-21):** Postmark approval was submitted and granted, so it can email any domain: the requirement above is met per the founder's statement, and 'Postmark live delivery has never been exercised' is out of date at least for the approval. Delivery to an outside inbox was not tested by the Security session. The Done box is not ticked.
- line 288 (origin/main numbering; line 290 now), 1 edit(s):
  - after "...y (step 9.5) or have the recovery document ready (step 6.2).": INSERTED:  **STATUS 2026-12-04 (founder statement):** `ADMIN_2FA_ENFORCED` is true on staging. Production is not covered by the statement.
- line 294 (origin/main numbering; line 296 now), 1 edit(s):
  - after "...very other tuning value is a plain default in `render.yaml`.": INSERTED:  (STATUS 2026-12-04, founder statement: `ADMIN_2FA_ENFORCED` is true on staging; production not covered.)
- line 300 (origin/main numbering; line 302 now), 1 edit(s):
  - after "...approval is through (step 1.5), and the founder has said go.": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-21):** Postmark approval was submitted and granted, so that item is met per the founder's statement; not verified by the Security session.
- line 310 (origin/main numbering; line 312 now), 1 edit(s):
  - after "...et first and enrol at first sign-in). Save the backup codes.": INSERTED:  (STATUS 2026-12-04, founder statement: `ADMIN_2FA_ENFORCED` is true on staging and the first superadmin exists on staging; production not covered.)
- line 359 (origin/main numbering; line 361 now), 1 edit(s):
  - after "... `true` and redeploy. | `docs/admin-two-factor-recovery.md` ": INSERTED: (STATUS 2026-12-04, founder statement: the switch is true on staging) 
- line 390 (origin/main numbering; line 392 now), 1 edit(s):
  - after "...| 1.1 Render account": INSERTED:  [STATUS 2026-12-04 founder statement, 2026-11-23: configured and both environments deployed; not verified]
- line 393 (origin/main numbering; line 395 now), 1 edit(s):
  - after "...| 1.4 Cloudflare + two R2 buckets (one token incl. list) ": INSERTED: [STATUS 2026-12-04 founder statement, 2026-11-18: R2 buckets created; not verified] 
- line 394 (origin/main numbering; line 396 now), 1 edit(s):
  - after "...APPROVAL (pending accounts deliver only to the From domain) ": INSERTED: [STATUS 2026-12-04 founder statement: domain verified 2026-11-18, approval granted 2026-11-21; not verified] 
- line 398 (origin/main numbering; line 400 now), 1 edit(s):
  - after "...| 1.9 AWS, opt-out first, then Rekognition ": INSERTED: [STATUS 2026-12-04 founder statement, 2026-11-19 and 2026-11-23: account, opt-out, Rekognition key and budget alert exist, key configured; not verified] 
- line 399 (origin/main numbering; line 401 now), 1 edit(s):
  - after "...| 1.10 Highlightly key ": INSERTED: [STATUS 2026-12-04 founder statement, 2026-11-19: key exists; not verified] 
- line 406 (origin/main numbering; line 408 now), 1 edit(s):
  - after "...| 4.1 Blueprint imported": INSERTED:  [STATUS 2026-12-04 founder statement, 2026-11-23: Render configured, both environments deployed; whether by Blueprint import not stated]
- line 411 (origin/main numbering; line 413 now), 1 edit(s):
  - after "...irst superadmin created (command: docs/first-superadmin.md) ": INSERTED: [STATUS 2026-12-04 founder statement, 2026-12-04: created on staging; production not covered] 
- line 413 (origin/main numbering; line 415 now), 1 edit(s):
  - after "...| 6.2 Admin 2FA on staging + recovery read ": INSERTED: [STATUS 2026-12-04 founder statement, 2026-12-04: ADMIN_2FA_ENFORCED true on staging; enrolment and recovery rehearsal not stated] 
- line 419 (origin/main numbering; line 421 now), 1 edit(s):
  - after "...| 6.8 R2 CORS + private bucket refused ": INSERTED: [STATUS 2026-12-04: cross-bucket copy still UNPROVEN, see 6.8 item 5] 
- line 434 (origin/main numbering; line 436 now), 1 edit(s):
  - after "...| 7.8 Pen test": INSERTED:  [ANSWERED IN PART 2026-12-04; STILL OPEN: vendor, budget, test window, retest window, scope sign-off]
- line 437 (origin/main numbering; line 439 now), 1 edit(s):
  - after "...| 8.3 Email live": INSERTED:  [STATUS 2026-12-04 founder statement, 2026-11-21: Postmark approval granted; not verified]
- line 439 (origin/main numbering; line 441 now), 1 edit(s):
  - after "...| 8.6 ADMIN_2FA_ENFORCED = true ": INSERTED: [STATUS 2026-12-04 founder statement, 2026-12-04: true on staging; production not covered] 
- line 452 (origin/main numbering; line 454 now), 2 edit(s):
  - after "...- **F5**": INSERTED:  ANSWERED IN PART 2026-12-04 (Decision Log #716 to #720, founder statement): the test is done by a human, accredited firm; the severity scale and the meaning of 'resolved' (#719), the staging caps (#718) and the test accounts (#720) are fixed; the vendor criteria are in Section 7 of `docs/pen-test-scope-brief-draft.md`. STILL OPEN: vendor, budget, test window, retest window, scope sign-off. (step 7.8; B-254) [Earlier text:
  - at "...ndor, budget, scope sign-off, severity scale, retest window.": BEFORE:  (step 7.8; B-254) | AFTER: ]
- line 460 (origin/main numbering; line 462 now), 1 edit(s):
  - after "...an question on guardian lockout notices (Decision Log #438).": INSERTED:  **STATUS 2026-12-04 (founder statement, 2026-11-21):** Postmark account approval was submitted and granted, so that first item is met per the founder's statement; not verified by the Security session.
- line 483 (origin/main numbering; line 485 now), 1 edit(s):
  - after "...FA_ENFORCED` | exact `true` to require admin 2FA | step 8.6 ": INSERTED: (staging: true, founder statement 2026-12-04) 

### docs/deployment.md

- new line 17: 
- new line 18: **STATUS 2026-12-04 (founder statements, not verified by the Security session):** this sentence is out of date. The founder states that the R2 buckets were created (2026-11-18), Render is configured and both environments ... [530 characters; full text in the file]
- new line 146:    **STATUS 2026-12-04 (founder statement, 2026-11-23):** Render is configured and both environments are deployed, so 'NOT configured, on purpose' and 'nothing is connected until the launch gate' are out of date. Not ver ... [250 characters; full text in the file]
- line 226 (origin/main numbering; line 229 now), 1 edit(s):
  - after "...     real bucket.": INSERTED:  [STATUS 2026-12-04: the founder states the R2 buckets were created (2026-11-18), and parts 1 to 3 of the proof passed on staging on 2026-11-21 (runbook step 6.8); not verified by the Security session.]
- line 242 (origin/main numbering; line 245 now), 1 edit(s):
  - after "...     ever approved automatically)": INSERTED:  [STATUS 2026-12-04, founder statement: the AWS account exists with the AI-services opt-out set, a Rekognition key and a budget alert (2026-11-19), and the key is configured (2026-11-23); not verified]
- line 538 (origin/main numbering; line 541 now), 1 edit(s):
  - after "...a warning); the first real approval on staging is the test. ": INSERTED: [STATUS 2026-12-04, founder statement: a real photo and a real video have been approved on staging; the statement does not say whether R2's own cross-bucket copy or the through-the-API fallback ran, so this stays UNPROVEN until the Security session's live check records it.] 
- line 562 (origin/main numbering; line 565 now), 1 edit(s):
  - after "...nder's own record), and the Blueprint was **not imported**. ": INSERTED: **STATUS 2026-12-04 (founder statement, 2026-11-23):** Render is configured and both environments are deployed, so this sentence is out of date; the statement does not say whether the Blueprint was imported, and the 'not verified' list below has not been re-checked by the Security session. 
- new line 647:   **STATUS 2026-12-04 (founder statement, 2026-11-23):** both environments are deployed, so 'nobody has deployed this yet' is out of date; staging is at the three hosts named in the opening STATUS note. Not verified by t ... [240 characters; full text in the file]

### docs/pen-test-scope-brief-draft.md

- line 3 (origin/main numbering; line 3 now), 1 edit(s):
  - after "...**Status:** DRAFT, 2026-10-31": INSERTED: ; **refreshed 2026-12-04** (see the refresh note below)
- new line 8: 
- new line 9: **Refreshed 2026-12-04 (Security session docs pass, Decision Log #716 to #720).** Facts about accounts, deployment and staging that the founder stated on 2026-11-18 to 2026-12-04 are marked "founder statement" and "unver ... [1081 characters; full text in the file]
- line 21 (origin/main numbering; line 23 now), 1 edit(s):
  - after "...he custom domains are not set up (Decision Log #409, #437). ": INSERTED: **Refreshed 2026-12-04: stated as met by the founder** (founder statements, 2026-11-23 and 2026-12-04: Render is configured, both environments are deployed, and staging is at `staging.soccernity.com`, `admin.staging.soccernity.com` and `api.staging.soccernity.com`; Stripe is in test mode on staging; the first superadmin exists on staging; unverified by Security). The repository side: `render.yaml` now defines six services (two API, four static sites) and attaches no domains (they are added in the Render dashboard). 
- line 22 (origin/main numbering; line 24 now), 1 edit(s):
  - after "...er B-271). It must be `true` on the staging that is tested. ": INSERTED: **Refreshed 2026-12-04: stated as met by the founder** (founder statement, 2026-12-04: `ADMIN_2FA_ENFORCED` is true on staging; unverified by Security). The code side has also moved: user and admin two-factor screens exist in the repository (for example `apps/web/src/pages/settings/TwoFactorAuthPage.tsx`, `apps/web/src/pages/twoFactor`, `apps/admin/src/pages/two-factor`), so "no user or admin screens exist yet" is out of date. Not stated: whether the staging admin accounts have enrolled. 
- line 23 (origin/main numbering; line 25 now), 1 edit(s):
  - after "...account and keys that do not exist yet (Decision Log #430). ": INSERTED: **Refreshed 2026-12-04: stated as met by the founder** (founder statements: the AWS account exists with the AI-services opt-out set, a Rekognition key and a budget alert, 2026-11-19; the Rekognition key is configured, 2026-11-23; a real photo and a real video have been approved on staging, 2026-12-04; unverified by Security). 
- new line 115: - **Refreshed 2026-12-04: B-265 is built, with two R2 buckets (PR #791).** The public bucket (`S3_BUCKET`) holds only the allow-listed prefixes `post-media/`, `profile-media/` and `media/` and is served at `https://media ... [1496 characters; full text in the file]
- new line 159: - **Refreshed 2026-12-04:** the Cloudflare proxy and origin lock are **deferred until after launch** (Decision Log #518; register B-251 stays open). So there is no origin lock and no WAF in front of the API or the static ... [800 characters; full text in the file]
- new line 165: 
- new line 166: ### 3.12 Secrets and CI sweep of the public repository (added 2026-12-04, Decision Log #716)
- new line 167: 
- new line 168: What exists: the repository is **public until launch** (Decision Log #519). The founder reported on 2026-10-29 that secret scanning with push protection, Dependabot alerts and security updates, code scanning (CodeQL) and ... [472 characters; full text in the file]
- new line 169: 
- new line 170: Try: a scan of the **full git history** (every branch, tag and deleted file, plus docs, test fixtures and screenshots) for secrets, keys, tokens, connection strings and DSNs, treating anything ever committed as exposed;  ... [558 characters; full text in the file]
- new line 171: 
- new line 172: ### 3.13 Incident-plan state (added 2026-12-04, register B-253)
- new line 173: 
- new line 174: What exists: a draft, `docs/incident-response-and-breach-notification-plan-draft.md`; its counsel review and the naming of its roles are still open (runbook step 7.7); it is recommended before any real child's data is pr ... [399 characters; full text in the file]
- new line 175: 
- new line 176: Try: report the state of the plan as a finding of the audit. Does a serious finding (for example a real child's data exposed) have a named owner, a notification route and a clock; is the stop-and-report route in Section  ... [305 characters; full text in the file]
- line 172 (origin/main numbering; line 188 now), 1 edit(s):
  - after "...DER TO FILL: final out-of-scope list: ______________________": INSERTED:  **PROPOSED DEFAULT, NOT DECIDED (2026-12-04):** out of scope = the third-party services themselves, volumetric denial of service, social engineering, physical security, `apps/mobile` and production.
- line 181 (origin/main numbering; line 197 now), 13 edit(s):
  - at "...": BEFORE: FOUNDE | AFTER: **
  - at "...FOUNDER": BEFORE:  TO FILL: how t | AFTER: efres
  - after "...FOUNDER TO FILL: how the": INSERTED: d
  - at "...FOUNDER TO FILL: how the ": BEFORE: a | AFTER: 2026-12-04 (De
  - at "...FOUNDER TO FILL: how the ac": BEFORE: counts are  | AFTER: 
  - at "...FOUNDER TO FILL: how the accounts are is": BEFORE: sued, | AFTER: ion
  - at "...FOUNDER TO FILL: how the accounts are issued, ": BEFORE: wh | AFTER: L
  - after "...FOUNDER TO FILL: how the accounts are issued, who": INSERTED: g
  - at "...FOUNDER TO FILL: how the accounts are issued, who ": BEFORE: owns them, | AFTER: #718
  - at "...ER TO FILL: how the accounts are issued, who owns them, and ": BEFORE: wh | AFTER: #720; founder statem
  - at "...O FILL: how the accounts are issued, who owns them, and when": BEFORE:   | AFTER: 
  - at "...FILL: how the accounts are issued, who owns them, and when t": BEFORE: hey are deleted | AFTER: )
  - at "...counts are issued, who owns them, and when they are deleted:": BEFORE:  ______________________ | AFTER: **
- new line 198: 
- new line 199: - **Staging hosts** (founder statement, 2026-12-04; unverified by Security): web `https://staging.soccernity.com`, admin `https://admin.staging.soccernity.com`, API `https://api.staging.soccernity.com`; public media `htt ... [306 characters; full text in the file]
- new line 200: - **Caps on staging testing (#718):** rate-limit testing on one test account and one source IP; no flood or load tests; a short window, with staging Redis on pay-as-you-go (a spend limit if the plan has one: unverified); ... [401 characters; full text in the file]
- new line 201: - **Accounts needed (#720):** one adult; minors in each state (restricted-pending, confirmed, under 16, declined, and an under-13 US child for the card step); a guardian with an inbox we control for each minor; admins fo ... [277 characters; full text in the file]
- new line 202: - **Who issues and deletes them (#720):** for the vendor test the founder issues and deletes the accounts; for the Security session's own live check an agent creates them on staging, the founder checks the list and delet ... [239 characters; full text in the file]
- line 185 (origin/main numbering; line 206 now), 2 edit(s):
  - after "... of this is for the founder to fill. Nothing here is decided": INSERTED: , **except the three rows marked DECIDED 2026-12-04** (Decision Log #719, founder statement)
  - after "...of this is for the founder to fill. Nothing here is decided.": INSERTED:  Rows marked PROPOSED DEFAULT, NOT DECIDED are proposals from the 2026-12-04 refresh for the founder to accept, change or strike.
- line 189 (origin/main numbering; line 210 now), 1 edit(s):
  - after "...| Test window (dates, hours) | FOUNDER TO FILL": INSERTED: . PROPOSED DEFAULT, NOT DECIDED: five working days plus a retest window.
- line 190 (origin/main numbering; line 211 now), 1 edit(s):
  - after "...| Allowed source IPs and who is told | FOUNDER TO FILL": INSERTED: . PROPOSED DEFAULT, NOT DECIDED: the vendor's fixed source addresses, given to us in writing before the test.
- line 191 (origin/main numbering; line 212 now), 1 edit(s):
  - after "...tion during the test (a person, a channel) | FOUNDER TO FILL": INSERTED: . PROPOSED DEFAULT, NOT DECIDED: the founder as contact, with one named backup.
- line 192 (origin/main numbering; line 213 now), 4 edit(s):
  - at "...eport at once (for example access to a child's real data) | ": BEFORE: FOUN | AFTER: **
  - at "...at once (for example access to a child's real data) | FOUNDE": BEFORE: R | AFTER: CIDED
  - at "... once (for example access to a child's real data) | FOUNDER ": BEFORE: TO | AFTER: 2026-12-04
  - at "...ce (for example access to a child's real data) | FOUNDER TO ": BEFORE: FILL | AFTER: (#719):** anything that looks like a real child's data or real illegal imagery stops the test and goes to the founder at once.
- line 193 (origin/main numbering; line 214 now), 1 edit(s):
  - after "... Allowed techniques / forbidden techniques | FOUNDER TO FILL": INSERTED: . PROPOSED DEFAULT, NOT DECIDED: forbidden = flood or load tests, any production access, any use of real data.
- line 195 (origin/main numbering; line 216 now), 1 edit(s):
  - after "...Confidentiality and who may see the report | FOUNDER TO FILL": INSERTED: . PROPOSED DEFAULT, NOT DECIDED: the report is visible to the founder, counsel and named engineers only.
- line 196 (origin/main numbering; line 217 now), 5 edit(s):
  - at "... says "High or Critical", so these terms must be defined) | ": BEFORE: FOUN | AFTER: **
  - at "..."High or Critical", so these terms must be defined) | FOUNDE": BEFORE: R | AFTER: CIDED
  - at "...igh or Critical", so these terms must be defined) | FOUNDER ": BEFORE: TO | AFTER: 2026-12-04
  - at "... or Critical", so these terms must be defined) | FOUNDER TO ": BEFORE: F | AFTER: (#719):** CVSS bands: Critical 9.0 to 10, High 7.0 to 8.9, Medium 4.0 to 6.9, Low 0.1 to 3.9. A finding that touches a child's data, the consent controls, the age gate or the restrictions on minors, or the suspected-illegal-imagery path, is rated at least High. Critical blocks further testing and launch; High is fixed and retested before the launch gate; Medium is fixed before launch or accepted in writing; Low and 
  - at "...r Critical", so these terms must be defined) | FOUNDER TO FI": BEFORE: LL | AFTER: nformational are tracked.
- line 197 (origin/main numbering; line 218 now), 4 edit(s):
  - at "...tem (retest passed, or accepted as a risk by the founder) | ": BEFORE: FOUN | AFTER: **
  - at "...etest passed, or accepted as a risk by the founder) | FOUNDE": BEFORE: R | AFTER: CIDED
  - at "...est passed, or accepted as a risk by the founder) | FOUNDER ": BEFORE: TO | AFTER: 2026-12-04
  - at "... passed, or accepted as a risk by the founder) | FOUNDER TO ": BEFORE: FILL | AFTER: (#719):** fixed and the retest passed, or accepted in writing by the founder; never accepted for a Critical, and never for a High that is High because of the safeguarding floor above.
- line 202 (origin/main numbering; line 223 now), 1 edit(s):
  - after "...: retest window and what is included: ______________________": INSERTED:  **PROPOSED DEFAULT, NOT DECIDED:** retest within 30 days of the report.
- line 210 (origin/main numbering; line 231 now), 7 edit(s):
  - at "...ences, reporting quality, retest included, data handling) | ": BEFORE: F | AFTER: PR
  - at "...ces, reporting quality, retest included, data handling) | FO": BEFORE: U | AFTER: POSED 2026-12-04, 
  - after "...s, reporting quality, retest included, data handling) | FOUN": INSERTED: OT 
  - at "... reporting quality, retest included, data handling) | FOUNDE": BEFORE: R | AFTER: CIDED: the lists below the table.
  - at "...porting quality, retest included, data handling) | FOUNDER T": BEFORE: O | AFTER: he
  - at "...rting quality, retest included, data handling) | FOUNDER TO ": BEFORE: FI | AFTER: founder picks the vendor personally from them (Decision 
  - at "...ng quality, retest included, data handling) | FOUNDER TO FIL": BEFORE: L | AFTER: og #717).
- new line 236: 
- new line 237: **PROPOSED criteria (2026-12-04; not decided, for the founder to accept, change or strike).** No vendor is named or priced here.
- new line 238: 
- new line 239: Must have (each is scored; a vendor scoring 0 on any one is ruled out):
- new line 240: 
- new line 241: 1. A CREST-accredited firm, with named testers who hold CREST or OSCP-level certificates and certificate numbers we can check.
- new line 242: 2. Named experience testing social or user-generated-content platforms, ideally with children, and two references.
- new line 243: 3. Authenticated multi-role grey-box testing: user, minor, guardian, editor, moderator, superadmin and the tokenised guardian flows.
- new line 244: 4. Can test a React single-page app, a NestJS REST API with cookie sessions and short-lived access tokens, signed object-store uploads, two-factor and Stripe test mode.
- new line 245: 5. A retest of every High and Critical finding, included in the price and the window.
- new line 246: 6. A written report with an executive summary, a CVSS rating, reproduction steps, evidence and remediation advice, usable with counsel and partners.
- new line 247: 7. A signed NDA and data-processing agreement; evidence kept in the UK or EU, encrypted and deleted on a stated date; subcontractors named.
- new line 248: 8. A written stop-and-report procedure for a child's real data or illegal imagery.
- new line 249: 9. Professional indemnity and cyber insurance, with the cover stated.
- new line 250: 
- new line 251: Preferences: a fixed price by tester-days; accounts supplied by Soccernity; a named contact and a live channel for Critical findings; findings delivered on our tracker; no customer data used to train any AI model.
- new line 252: 
- new line 253: Red flags: scanner output sold as a penetration test; no named testers; no retest; no references; evidence stored outside the UK or EU without a reason; vague scope; a request for production access.
- new line 254: 
- new line 255: Scoring: 0 to 3 on each must-have, plus price and availability. Any must-have scored 0 rules a vendor out.
- line 222 (origin/main numbering; line 263 now), 13 edit(s):
  - at "...- Access tokens": BEFORE:  already issued stay valid until they expire | AFTER: 
  - at "...ssued stay valid until they expire (15 minutes by default) a": BEFORE: fter a  | AFTER: 
  - after "...y valid until they expire (15 minutes by default) after a re": INSERTED:  checked 
  - at "... valid until they expire (15 minutes by default) after a ref": BEFORE: resh gate  | AFTER: 
  - after "...e (15 minutes by default) after a refresh gate or revocation": INSERTED:  on every authenticated request (B-305, Decision Log #500
  - after "... (15 minutes by default) after a refresh gate or revocation;": INSERTED:  `services/api/src/session-revocation/session-revocation.ts`; `TokenService.verifyActiveAccessToken` and `AdminTokenService.verifyActiveAccessToken`, called by `JwtAuthGuard`, `OptionalJwtAuthGuard` and `AdminJwtAuthGuard`). Each request makes one uncached Redis read of a "sessions revoked at" marker for that user or admin and refuses a token issued in an earlier second than the marker. The marker is written when sessions are revoked (password change or reset, log-out of all sessions, suspension, deactivation and deletion, email change, two-factor recovery, an admin's deactivation or two-factor reset, and the admin enrolment gate) and lives for the access-token lifetime plus 60 seconds. **If Redis cannot be read the guards accept the token (fail open)**, log a warning and report to Sentry (tag `session_revocation`, at most once a minute per scope), so a revoked token works again until Redis returns or it expires. Edges: a token issued in the same second as a revocation, but before it, is not refused; there is no database check; an admin **role change does not write the marker**, so the changed role is not in force until that admin's token expires (the role guard trusts the token's role claim); the log-out-of-all-sessions and admin enrolment-gate paths verify the token without the marker check. (Corrected 2026-12-04 from the code: this line used to say
  - at "...after a refresh gate or revocation; there is no per-request ": BEFORE: database  | AFTER: 
  - after "...h gate or revocation; there is no per-request database check": INSERTED: ,
  - at "... gate or revocation; there is no per-request database check ": BEFORE: (D | AFTER: which was tru
  - at "...te or revocation; there is no per-request database check (De": BEFORE: cisi | AFTER:  bef
  - at "... revocation; there is no per-request database check (Decisio": BEFORE: n | AFTER: re
  - at "...evocation; there is no per-request database check (Decision ": BEFORE: Log #447 | AFTER: B-305.
  - at "...; there is no per-request database check (Decision Log #447)": BEFORE: . | AFTER: 
- line 225 (origin/main numbering; line 266 now), 1 edit(s):
  - after "...lic prefix) is a launch step not yet done or verified (3.5).": INSERTED:  **Refreshed 2026-12-04:** B-265 is built (two R2 buckets, PR #791); parts 1 to 3 of the bucket proof passed on staging on 2026-11-21 (runbook step 6.8; unverified by Security); the cross-bucket copy is unproven; public media is `media.soccernity.com` (`media.staging.soccernity.com` on staging) (3.5).
- line 228 (origin/main numbering; line 269 now), 1 edit(s):
  - after "...he static-site headers and the CSP are not built yet (3.10).": INSERTED:  **Refreshed 2026-12-04:** the static-site headers and the CSP are in `render.yaml` and unverified; the Cloudflare proxy, origin lock and WAF are deferred until after launch (Decision Log #518), so the origin is tested directly (3.10).
- new line 278: - **Refreshed 2026-12-04, recorded by the founder (founder statement, Decision Log #716 to #720):**
- new line 279:   - **#716 Full security audit, order.** The Security session owns all security matters. Layers: 1 a code audit of `main` (read-only agents, every finding verified against the repo): the surfaces 3.1 to 3.11 above, plus  ... [764 characters; full text in the file]
- new line 280:   - **#717 Vendor.** The formal test is done by a human, accredited firm; AI agents do the broad internal sweep; the founder picks the vendor personally from the Section 7 criteria. Vendor, budget and dates stay OPEN.
- new line 281:   - **#718 Staging test caps:** see Section 5. Pointer: #517.
- new line 282:   - **#719 Severity scale, "resolved" and stop-and-report:** see Section 6. Pointer: #448.
- new line 283:   - **#720 Test accounts:** see Section 5.
- new line 284:   - **Still open:** vendor, budget, test window, retest window and scope sign-off. The Build Plan docx has no row for #716 to #720 (open follow-up).

### docs/project-status-log.md

- new line 10738: - 2026-12-04, `docs/security-audit-decisions-2026-12-04` (Decision Log #716 to #720, register B-388 and Section 293; docs only): the founder's security decisions recorded. #716 the full security audit in five layers owne ... [2117 characters; full text in the file]


## 6. Brief: facts read from the code, and where the code differs from the task

- **Access-token line (old line 222).** Read `services/api/src/session-revocation/session-revocation.ts`, `TokenService.verifyActiveAccessToken`, `AdminTokenService.verifyActiveAccessToken`, `RefreshTokenStore.getSessionsRevokedAt` and the three guards. **The task's understanding is confirmed:** each authenticated request makes one uncached Redis `GET` of `auth:revoked-at:user:<id>` or `admin:revoked-at:admin:<id>`, and fails open on a read error with a warning log and a Sentry event (tag `session_revocation`, at most one a minute per scope). **Added from the code:** the marker lives for the access-token lifetime plus 60 seconds; a token issued in the same second as a revocation, but before it, is not refused; and **an admin role change does not write the marker** (`AdminStaffRolesService.updateAdminRole` has no revoke call; the roles guard trusts the token's `role` claim), so a changed role is not in force until the token expires. The log-out-of-all-sessions paths and the admin enrolment gate use the unmarked `verifyAccessToken`. The old line ("there is no per-request database check") was true before B-305; there is still no database check, but there is a per-request Redis check.
- **Section 1, two-factor.** The old text said no user or admin two-factor screens exist. The repository has them (`apps/web/src/pages/settings/TwoFactorAuthPage.tsx`, `apps/web/src/pages/twoFactor/`, `apps/admin/src/pages/two-factor/`). The code wins; the brief now says so. Whether the staging admins have enrolled is not stated.
- **3.5 and 8.** B-265 is built by PR #791 (merge `f7aaabce`): two buckets, a public allow-list `post-media/`, `profile-media/`, `media/` and a default-private rule (`storage-prefixes.ts`), and production refuses to start without a separate `S3_PRIVATE_BUCKET` (`validate-runtime-env.ts`). Public media is `media.soccernity.com` and `media.staging.soccernity.com` (`render.yaml`). The CSP is in `render.yaml` on all four static sites; HSTS only on the two production ones. Parts 1 to 3 of the bucket proof are **recorded** in the runbook and register as passed on staging on 2026-11-21; that is a repository record, not something Security checked.
- **3.10.** The Cloudflare proxy and origin lock are deferred until after launch: Decision Log #518 (register Section 7 and Section 99). The media host is the exception: an R2 custom domain is always proxied (runbook 6.8, Decision Log #541), so it is behind Cloudflare; whether a WAF rule applies to it is not stated.
- **Section 1, staging.** `render.yaml` defines six services and no domains (attached in the dashboard, line 790). The hosts are the founder's statement.

## 7. Open follow-ups

1. **The Build Plan docx has no #716 row. It has no #717 row. It has no #718 row. It has no #719 row. It has no #720 row.** The pointers on the Status cells of #448 and #451 are also not in the docx. The register's Section 7 rows carry them instead.
2. Vendor, budget, tester-days, test window, retest window, contract and NDA owner, scope sign-off: OPEN (#717).
3. Section 6 and 7 of the brief carry PROPOSED defaults and criteria that the founder has not accepted.
4. B-267 item (b) needs two networks; #718 caps rate-limit testing at one source IP. Not decided who runs (b).
5. Whether the staging Upstash plan has a spend limit: unverified.
6. Layer 2 should record which cross-bucket copy path ran (R2's own, or the through-the-API fallback), so runbook 6.8 item 5 can leave UNPROVEN.
7. For layer 1 (a candidate finding, not verified further and not fixed): an admin role downgrade stays in force until that admin's access token expires (15 minutes by default), because no revocation marker is written on a role change.
8. The register counters need a recount pass (see 8, item 3).
9. Legal and counsel drafts, `docs/pending-copy-manifest.md` and `CLAUDE.md` may still describe Postmark as pending or the AWS account, buckets or Render as missing; not touched, as instructed.

## 8. Discrepancies found, however small

1. The expected numbers were taken (section 2).
2. The register's sections are out of order higher up (286 sits before 280, and 288 before 285, at lines 7032 to 7115), and Section 7 has no rows for #691 to #715. Neither was changed.
3. **The register counters already lag.** Section 1 says 363 B-IDs and the Waves table total says 359 (they differed by 4 before this pass); the main table has 385 B-rows (B-001 to B-387, with B-368 and B-377 absent); B-383 to B-387 were added by sections that said "no counter change". This pass moved each counter by one, as Section 267 did, and says in Section 293d that "364" is the old figure plus one, not a recount.
4. The task's "Part 12 open-items line": Part 12 has no such line. The closing "Also open and owned by counsel or the founder" bullet, after the checklist and the F-list, is the line that treats Postmark approval as open; the note is on it.
5. The task's "part 4" of 6.8 is item 5 in the runbook (section 4a).
6. The 6.8 STATUS of 2026-11-21 sends the cross-bucket copy to "step 6.14", which is the illegal-imagery path; the copy has no step of its own, only "the first real approval on staging".
7. Runbook 4.1 still lists staging as `plan free`, and 8.5 still says the free-plan Docker question is open; both are stale since #537 and F15's own answer. Not changed.
8. The brief's older statements not rewritten, and named in its refresh note: line 7's "no staging, Render is not connected", Section 2's PLANNED labels and the Cloudflare edge bullet, 3.11's "no-op until a real DSN is set", Section 9's Cloudflare bullet (answered by #518) and its "severity scale ... must be fixed" bullet (now answered by #719). Section 4's out-of-scope proposal sits on its existing "FOUNDER TO FILL" line, because Section 6 has no out-of-scope row.
9. Brief Section 5: the old "FOUNDER TO FILL: how the accounts are issued ..." line is replaced, not kept, because #720 answers it; Section 6's three decided rows and the Section 7 criteria row replace "FOUNDER TO FILL" for the same reason; line 222 is corrected in place with a note. Everything else in the brief is kept.
10. Runbook F5: the old wording is kept in brackets and the "(step 7.8; B-254)" reference moved before the bracket.
11. The founder's 2026-11-18 statement does not say how many R2 buckets (the runbook asks for four) or their jurisdiction; the 2026-11-19 statement does not say a Sentry DSN or Highlightly key is set in Render.
12. The 2026-12-04 statement that a real photo and a real video were approved does not say whether the check ran through Rekognition or went to a moderator, nor which copy path ran.
13. The harness named branch `claude/wizardly-faraday-fblsnb` for this session; the task named `docs/security-audit-decisions-2026-12-04` explicitly, so that is the branch used (see the pull request description).
14. The session clock reads 2026-12-05; the statements and the pass are dated 2026-12-04 as the task said.
15. `docs/check_version_consistency.py` does not exist in the repository; it was not created. Temi runs the Project copy locally.

## 9. What was not run, and disclosures

- **Not run:** any test, build, lint or type check (no code changed); CI (it cannot be read from here); `docs/check_version_consistency.py` (absent); any live check of staging; any Figma call.
- **Not touched:** no `.docx` in the diff.
- **Tool calls outside the plan:** `gh pr list` (refused with HTTP 403, GraphQL) and then the REST list; one `git ls-remote origin 'refs/pull/*/head'`, whose first 30 lines were printed (commit ids of pull-request heads, open and closed; not a secret). Searches in `render.yaml` printed its comments and the staging and production media hosts, and the R2 S3 endpoint host (it holds a Cloudflare account id; it is an identifier already committed in runbook step 6.8 item 6, not a key, token or DSN). No `.env`, key, token or DSN was opened or printed.
- The pull request was opened against `main` and **not merged**; Temi verifies and merges.
