# Soccernity: Draft Legal Copy: Terms of Service & Privacy Policy

## DRAFT (v0.24): NOT APPROVED AS LIVE COPY, NOT LEGAL ADVICE

**Status: draft output of the `safeguarding-drafter` workflow (`CLAUDE.md` non-negotiable #2). It is
not approved, not in force, and not ready to publish.**

**v0.8 is a founder-directed update (2026-10-12) made after the MVP coverage audit
(`docs/mvp-coverage-audit.md`). Nobody, counsel included, has reviewed the v0.8 additions.** Every
v0.8 addition that describes something not yet built is marked `[PROPOSAL, not yet built]`, and
every point that needs counsel is marked `[OPEN]` or listed as counsel-review-pending in Part C.
The one counsel position recorded in v0.8 is the founder's statement that counsel agrees to showing
the guardian contact on every minor's profile; that is the founder's statement, not a document
counsel has signed.

What changed at v0.7: counsel and the founder have now worked through all 82 review comments on
the previous draft, counsel has approved **with amendments**, and the checklist in the sign-off
block has been completed. **That sign-off covers the *decisions* those comments resolved. It does
not cover this prose, which is the first rewrite that applies them**: nobody has yet read v0.7 and
confirmed the wording says what was decided. Treat it accordingly. This document is not a statement
that either policy is legally sufficient or compliant with any regime.

Two placeholders are **deliberately left unfilled**, not drafting gaps:

- **The legal entity name, registration number and registered address**: genuinely pending
  re-registration (founder's own comment on the reviewed draft). Appears in both documents.
- **The Effective Date**: to be set when the documents are published.

Do not fill either from this file. The sign-off block at the end of this document is unchanged.

- **Document:** Draft Terms of Service and Privacy Policy for Decision Log #203 (Build Plan
  Section 9). Decision Log #4 (jurisdictional scope) is also resolved by the sign-off.
- **Grounded in:** Build Plan Sections 3, 8 and 9; Log Book Section 10; the DPIA draft
  (`docs/sprint-1-dpia-outline-draft.md`); and the merged code on `main` as of 2026-10-05 (checked
  against `services/api`, not recalled from earlier drafts).
- **Version:** 0.24 (draft, still NOT APPROVED). Earlier versions: v0.1 drafted 2026-09-05; v0.2 applied counsel's
  09/09/2026 review; v0.3–v0.6 (2026-09-20 to 2026-09-22) added the under-16 tier, adult-to-minor
  messaging block, consent audit evidence, age reclassification and card verification; v0.7 applied the
  counsel-reviewed decisions; v0.8 (2026-10-12) added the audit-driven changes; v0.9 (2026-10-30) wrote the Contact Us retention wording; v0.10 (2026-10-30) added the Contact Us form notice; v0.13 (2026-11-09) wrote the direct-message retention wording and the report-a-message disclosure; v0.14 (2026-11-10) wrote the removed-content wording; v0.15 (2026-11-11) wrote the suspension, appeal, message-report visibility and report-retention wording; v0.16 (2026-11-11) restored the counsel-approved report-retention range, narrowed Terms 7.3 and brought the Contact Us description up to the built feature. Their
  per-version changelogs are superseded by this one and live in git history. v0.24 (2026-11-23): the deployed API holds the Sentry DSN in staging and production (founder statement); the product has not launched. No rule or figure changed.

### v0.18 changelog (2026-11-17)

A stale-statement fix on v0.17. **Still a draft: NOT APPROVED, NOT LEGAL ADVICE, sign-off empty; counsel has not seen v0.16, v0.17 or v0.18.** Founder decisions of 2026-11-15 to 2026-11-17 (Decision Log #479, #524 to #534; #533 and #534 are merged (docs PR #816); the founder's decisions, **not counsel's**). **No new rule and no new figure.** (1) Google and Facebook sign-in removed from ToS 4.3, PP 1.9, PP 5 (#479). (2) Markers for built features (#368 to #373) and two-factor removed; PP 6 describes the httpOnly cookie token model (B-246). (3) ToS 7.3 and 7.9 state the built appeal screens and Contact Us category. (4) The 365-day figure for set-aside files is no longer stated in public text (Decision Log #534); it stays configuration. (5) Part C rows 18 (B), 22 (A), 33 (D), 35 (D), 41 (D) re-marked per #534. Every change is marked `[v0.18 CHANGED ...]`; stale items not verified are listed in `docs/legal-copy-v0.18-report.md`. v0.19 (2026-11-22): wording pass and hosting-location facts; no change of meaning, no change to any counsel disposition. v0.20 (2026-11-22): the pending-legal-review tag was removed from the Terms of Service and Privacy Policy text (Parts A and B); the mentions in this changelog and in Part C are kept; no wording was changed, and no counsel disposition changed (one sentence on consent pending at 18 was reworded; see docs/copy-clear-draft-tags-report.md). v0.21 (2026-11-22): the last mentions and tags of the pending-legal-review tag were removed or reworded in plain words so the web release check can pass; no other wording was changed, and no counsel disposition changed. v0.22 (2026-11-23): two vendor statements brought up to date because the accounts are now live (Sentry has a real account and DSN, the storage provider is Cloudflare R2 with buckets in the EU jurisdiction, an AWS account exists but no check key is configured); nothing is deployed and no counsel disposition changed. v0.23 (2026-11-23): the Rekognition check key is configured and Render is configured with the API deployed (founder statement, 2026-11-23); the statements that said no key was configured, that nothing is sent to AWS, or that nothing is deployed were rewritten; "deployed" does not mean launched or real use; version pointers moved; no counsel disposition changed.

### v0.17 changelog (2026-11-17)

A counsel-readiness refresh of v0.16. **Still a draft: NOT APPROVED, NOT LEGAL ADVICE, the sign-off block stays empty, and counsel has not seen v0.16 or v0.17.** Source: Decision Log #524 to #532 and the founder's instruction of 2026-11-17 that counsel receives current documents plus **one** list of questions containing only what is still unresolved and needs a lawyer. Founder decisions, counsel sign-offs and housekeeping are not questions for counsel; this draft still states the founder's decisions and says where counsel's view is not recorded. **No new figure and no new rule is added.** (1) **Every Part C row is sorted** into A (open for counsel), B (decided by the founder), C (resolved, counsel signed off) or D (founder or engineering housekeeping), marked `[v0.17 DISPOSITION: ...]` at the end of the row's first cell; no row was deleted. The in-text `[PROPOSAL]` and `[OPEN]` markers in the Terms and Privacy Policy were **left exactly as they were** and are sorted in the new Part C subsection "v0.17 disposition of in-text markers"; several are out of date and are listed there, not edited. (2) **Set-aside imagery (Decision Log #525, #530; built, PRs #800, #803, #806, #807):** one tagged sentence in ToS 6.3, 7.6 and 8.3, Privacy Policy 1.3 and a new Privacy Policy section 9 row says a picture or video a child-safety reviewer set aside as possibly illegal imagery is not deleted with the post or account, is kept privately for a set period (currently 365 days) and longer if the law requires; it covers profile pictures and covers. (3) **Privacy Policy section 5, Amazon Rekognition:** now says the automatic check covers uploaded pictures and videos (for a video, frames taken from it), including avatars and cover photos, and says plainly that no hash-matching is in place; the counsel `[OPEN]` bracket is kept. (4) **Part C row 37 rewritten** to state the decisions that now sit behind uploads (uploads go live at launch with `MEDIA_UPLOADS_ENABLED` as the off switch and no counsel gate; the founder accepts launching before hash-matching exists as **his own risk, not a view of counsel**, Decision Log #524, #529) and the **non-blocking** counsel list; the v0.8 text is kept below it as history. (5) **Not changed, listed for the founder** in the report: the stale markers and statements named in the new Part C subsection (for example Google and Facebook sign-in in Privacy Policy 1.9 and 5, the cookie wording in section 6, "being built into the Admin Console" in ToS 7.3). Wording the founder or counsel may want to read first: the three new set-aside sentences and the question "is the plain wording shown to the person whose file was removed acceptable" (the uploader and a guardian see only the generic rejection when a file is set aside, and this draft contains no sentence saying otherwise).

### v0.16 changelog (2026-11-11)

A correction edit on v0.15, three items. Founder decisions of 2026-11-11 (Decision Log #490 to #492; the founder's decisions, **not counsel's**). **No new figure and no new rule is added.** (1) **Report retention restored (Privacy Policy §9, Part C row 52):** the "Moderation reports and actions" row says again what counsel approved ("held for **6–7 years**", resolved decision 10 in the v0.7 changelog), copied word for word from v0.14. The v0.15 "12 months / 6 years" figures, the "6-year figure is unverified" note and the "counsel to confirm" question are removed. Of v0.15's rewrite, the parts that are still true of the built job (PR #725, changed by PR #735) are kept as separate tagged sentences: how a report closes, what keeps a report longer, the deletion order, and that the staff action log is not deleted. One v0.15 sentence was wrong and is corrected: the *messages* a reporter attached as context are not deleted with the report (only the link to them is); they fall to the ordinary message rule. (2) **Terms 7.3 narrowed:** it no longer says an appeal is "always" reviewed by a different member of the moderation team. It now says what is true: an appeal against a decision recorded on a report is reviewed by a member of staff who did not take or record the decision; an appeal against a suspension made directly from the user page is reviewed by a moderator (this closes Part C row 53 (b)). (3) **Contact Us (Terms §13, Privacy Policy §1.9 and §9, Part C rows 42, 45 and 53):** the form, the 12-month deletion job and the escalation action are built, so the "not yet built" marker is removed from the Contact Us text and the description now matches the built feature: seven categories including "Appeal a suspension", what is stored, the 12-month retention, escalation, and that a suspended person appeals through Contact Us. Terms 7.9 stays `[PROPOSAL, not yet built]` for the two parts that are not in the app yet (the "Appeal a suspension" category on the form; the staff screen for recording an appeal). **Every changed or new sentence is tagged with the pending-legal-review tag (removed in v0.20) except the restored counsel-approved row text; counsel has not seen the tagged sentences.** Not changed, found: Privacy Policy §1.9 still describes Google and Facebook sign-in, which was removed (Decision Log #479). The report: `docs/legal-copy-v0.16-report.md`.

### v0.15 changelog (2026-11-11)

A one-theme edit: **suspension, appeals, who sees a reported message, and how long reports are kept.** Founder decisions of 2026-11-11 (Decision Log #485 to #489; the founder's decisions, **not counsel's**). (1) **Suspension (Terms §7.8, Part C row 53):** when we suspend an account we email the person at once, with a short reason in plain words and how to contact us to appeal; we promise no duration; a suspension can be lifted and the person is then emailed again; for a minor we normally also email the confirmed guardian. (2) **Appeals by a person who cannot sign in (Terms §7.9, §7.3 pointer):** through the Contact Us page, where our staff record the appeal on the person's behalf. (3) **Reporting a message (Terms §7.10, Privacy Policy §8, Part C row 54):** what a reporter can attach and who sees it; where a child is involved only specially vetted staff see the surrounding messages and the original text of an edited message. (4) **Report retention (Privacy Policy §9, Terms §7.5, Part C row 52):** a report is kept 12 months after it closes and 6 years where a child-safety concern is flagged (**the 6-year figure is unverified for UK law; counsel to confirm**); kept longer under a legal hold, an active hold on the accounts involved or statutory reporting; when a report is deleted, the content it removed is deleted first. **This replaces the earlier "6–7 years" line in the "Moderation reports and actions" row, which was counsel-approved wording (Part C row 52 is the blocker).** *[v0.16: this item is reversed; the counsel-approved "6–7 years" is back. See the v0.16 changelog.]* (5) **Removed content (Terms §7.5, Privacy Policy §9):** the hidden item is deleted with its report; the stored picture or video of a removed post is still deleted at confirmation, which is earlier. **Every new sentence is tagged with the pending-legal-review tag (removed in v0.20); counsel has not seen any of it.** Deliberately not stated anywhere: the length of the appeal period, any figure that is configuration, and any guardian notice for a hold. What is built: the suspension, the emails, the vetting rule for message context and the report-retention job are on `main`; the staff-recorded appeal is not. The report: `docs/legal-copy-v0.15-report.md`.

### v0.14 changelog (2026-11-10)

A one-topic edit: **content a moderator removes** (a post, a comment or a message). No other text changed. Founder decisions of 2026-11-10 (Decision Log #483 and #484; the founder's decisions, **not counsel's**). (1) **What other people see (Terms §7.5, Part C row 49):** a removed comment or message is replaced by a notice saying Soccernity removed it; a removed post no longer appears anywhere and its author is shown a removal notice; Soccernity keeps the removed item, hidden, as evidence, for as long as the report it belongs to is kept (Privacy Policy §9); an overturned appeal restores it. (2) **Pictures and videos of a removed post (Terms §7.6, Privacy Policy §9, Part C row 50):** made unavailable at once; the stored file is deleted when the removal is confirmed (the time allowed for an appeal has passed, or an appeal has been decided and the removal stands), unless a hold keeps it. (3) **The guardian of a minor (Terms §7.7, Part C row 51):** a check, with one short sentence added so the removal wording and the guardian-notice rule (Decision Log #456, build-register B-279) agree; nothing in the draft contradicted B-279. **Every new sentence is tagged with the pending-legal-review tag (removed in v0.20); counsel has not seen any of it.** Knock-on edits so the draft does not contradict itself: Privacy Policy §9 "Content you posted" and "Media you upload" rows each point to the new rows. The back end is built (the removal, PR #714; the media, PR #716); the notices a person sees are Figma only (PR #715), so the display sentences stay `[PROPOSAL, not yet built]`. The report: `docs/legal-copy-v0.14-report.md`.

### v0.13 changelog (2026-11-09)

A one-topic edit: **direct messages** (retention, and what is seen when one is reported). No other text changed. Founder decisions of 2026-11-08 and 2026-11-09 (Decision Log #478 and #477; the founder's decisions, **not counsel's**). (1) **Retention (Privacy Policy §9, Terms §8.3, Part C row 46):** a direct message is deleted **12 months after it was sent**, for everyone including under-18s; a message that is the subject of a report, or that the reporter chose as context, is kept with that report under the report's retention. This replaces the v0.12 wording that messages are "retained" with a rolling window that was only "a proposal". The 12 months is the same figure as the Contact Us form (v0.9); it is the only figure added. (2) **Disclosure (Privacy Policy §8, Part C row 47):** when a person reports a message, our safeguarding team sees that message and any messages around it that the reporter chooses to include, and nothing else of the conversation. (3) **Read-only check, no clause changed (Part C row 48):** every place the draft, the DPIA and the screen copy calls messages private, secure or encrypted was listed and checked against the code; the result is in `docs/legal-copy-v0.13-report.md`. **Every new sentence is tagged with the pending-legal-review tag (removed in v0.20); counsel has not seen any of it.** Two knock-on edits were needed so the draft does not contradict itself: "messages" is taken out of the lists that say content stays after an account is anonymised (Terms §8.3; the §9 "Content you posted" row), each with a pointer to the new rule. The retention job and the report-context fields exist in the back end; the report dialog step that lets the reporter choose context messages is not built, so the disclosure stays `[PROPOSAL, not yet built]`.

### v0.12 changelog (2026-11-03)

Housekeeping only, per founder decision 2026-11-02 (Decision Log #462 item (j), build-register B-072). **No clause wording changed; counsel-approved v0.2 wording is untouched.** (1) Part C row 22: the guardian consent page's request summary is now built, so "not yet built" is replaced by a pointer to the endpoint and the page. (2) Part C row 32: the web UI now renders the guardian contact on the other-user profile page, so "does not render it yet" is replaced. (3) ToS §3.1 against §3.2 and Privacy Policy §3 were re-read: they no longer contradict (v0.8 rewrote §3.1 to say the account is created at Register, in a restricted state), so nothing was changed there. One possible wording tidy-up is listed under "Open for counsel (added v0.12)" in Part C, tagged with the pending-legal-review tag (removed in v0.20). Many other `[PROPOSAL, not yet built]` markers and Part C row 44 are probably also out of date now that the code has caught up; they were not touched (outside this brief).

### v0.11 changelog (2026-10-30)

One wording change, founder decision 2026-10-30: in the Contact Us form notice (Part C, "Screen copy, Contact Us form notice", and Part C row 45) the first sentence now reads **"Our support team reads the messages sent through this form."** It replaces "Soccernity staff read the messages sent through this form." Nothing else in the notice changed, and its pending-legal-review tags (removed in v0.20) are where they were. The row-45 remark that counsel had not seen the "staff" wording and note (4) of the notes under the notice (which left the wording open) are removed, because the founder has decided the phrase. No other text changed.

### v0.10 changelog (2026-10-30)

A one-item addition: the **short notice shown under the Contact Us form** (Part C, "Screen copy, Contact Us form notice", and Part C row 45). It is in-app screen wording, not Terms or Privacy Policy text, so it sits in Part C and is not rendered on the public `/terms` and `/privacy` pages. It repeats the v0.9 retention wording (Decision Log #440, the founder's decision and not counsel's) and adds no figure other than 12 months. It promises no reply and no reply time (none is decided). **Both sentences are tagged with the pending-legal-review tag (removed in v0.20); counsel has not seen them.** The form is not built, so the notice is `[PROPOSAL, not yet built]`. No other text changed.

### v0.9 changelog (2026-10-30)

A one-topic edit: **Contact Us form retention** (Part C row 42). No other text changed. Founder decision of
2026-10-30 (Decision Log #440, the founder's own decision and not counsel's): Contact Us submissions are kept for
**12 months from the last message in the enquiry** and then deleted automatically; and an admin can escalate an
enquiry that is really a safeguarding concern or a complaint into a report or case record, from which point that
record's retention applies and the 12-month deletion no longer does. Replaces the "none decided" placeholders in
PP §1.9 and the §9 retention table. **Every new sentence is tagged with the pending-legal-review tag (removed in v0.20); counsel has not
seen any of it.** Neither the form nor the escalation action is built, so both stay `[PROPOSAL, not yet built]`.
The only figure added is 12 months; the retention for report and case records is referred to, not restated
(§9, "Moderation reports and actions").

### v0.8 changelog (2026-10-12)

Aligned to Decision Log #367–#380 and to the corrections the coverage audit found. No resolved
v0.7 decision was reversed; where v0.8 adds something the product does not yet do it is marked.

1. **Guardian contact is shown on every minor's profile (under 18), not only under-16s**: ToS §3.5(c),
   PP §1.2, §7, §8. Genuine under-16 rules (no DMs, no Bants, no creating Community Groups) are
   unchanged. **Founder states counsel agrees**; counsel review of the final wording is pending.
2. **Flow order made consistent** (Decision Log #367): Age Gate (date of birth and country), guardian
   details, then the account is created at Register in a restricted state; profile completion and every
   profile/social write are locked until approval (ToS §3.1, §3.2; PP §3, §4.1). Removes the
   contradiction the audit found (audit section 5, item 13).
3. **Username is required** and shown to others instead of a real name; an account that has not
   completed its profile shows a neutral placeholder (Decision Log #369; ToS §4.4, §9.1; PP §1.1, §7).
4. **Country and IP** (Decision Log #368): self-declared country at the Age Gate, country derived from
   the IP at registration (IP read transiently, not stored), what is stored, uses, VPN limitation
   (PP §1.8; ToS §3.7). Statements elsewhere that read as "no IP is processed" are made consistent.
5. **Profile media**: avatar, cover photo and bio visible to other users including minors; image
   checks at upload (Decision Log #371). `[PROPOSAL, not yet built]`.
6. **Retention**: purge rule and hold rule (Decision Log #375, #376), including the narrow-purpose
   wording for a reporter's data (PP §9, ToS §8.3 to 8.4). Counsel review pending.
7. **New processing disclosed**, each `[PROPOSAL, not yet built]`: Contact Us form; Google and Facebook
   sign-in; authenticator-app two-factor authentication; email to the minor on approval; mandatory
   email verification; the guardian consent page's request summary (Decision Log #372).
8. **Stale Part C rows fixed** (22, 33; 16/32 reworded; 23 and 27 extended) and the "do not publish
   until each is built" note rewritten; new rows 37 to 44 added.

### v0.7 changelog

**A. Resolved decisions applied (the `[PROPOSAL]`/`[OPEN]` markers they covered are removed):**

1. **Scope**: UK, Nigeria, **US and EU**. No EU or other representative required. ToS §12 and the
   Privacy Policy scope note rewritten; Privacy Policy §10 rights/regulators extended.
2. **COPPA**: card verification is the stated control; nothing further unless a regulator requires
   it (ToS §3.7, PP §4.6).
3. **Guardian link window**: 72 hours, stated as final (ToS §3.1, §3.4; PP §4.1, §4.4).
4. **Guardian email change**: the **user**, not the guardian, changes it while consent is pending
   (ToS §3.3, PP §4.3).
5. **Adult-to-minor DM block**: worded as applying to **16 to 17s with guardian consent confirmed**
   (ToS §3.5, PP §8), with a short who-can-message-whom summary added so it cannot be read against
   the general messaging rules.
6. **Guardian contact**: shown on the minor's own profile card, **visible to people who follow
   them or have asked to** (Decision Log #1063; any viewer before 2027-01-01),
   labelled "Guardian contact" (ToS §3.5, PP §1.2, §7, §8). *v0.7 limited this to the youngest
   tier; v0.8 widens it to every minor under 18; see the v0.8 changelog, item 1.*
7. **Display names**: username first, display name as fallback, for every user including minors
   and for Discover (ToS §9.1; PP §1.1, §1.5, §7).
8. **Governing law**: England & Wales, exclusive jurisdiction, savings clause for non-excludable
   statutory rights; all data-protection language removed from it (ToS §12).
9. **Lawful basis**: contractual necessity + legitimate interests as the core; consent only where
   law requires it or for optional features; guardian consent layered on top (PP §2).
10. **Retention**: guardian data after the user turns 18; 6–7 years for data tied to a concluded
    investigation or moderation case; age-reclassification log follows minor-data rules until
    promotion to adult, then adult rules (PP §9).
11. **Special-category data**: the resolved clause is inserted verbatim in PP §2.

**B. Staleness fixed against `main` (not part of the 82 comments):**

- **Under-16 messaging refusal** is now the same indistinguishable 404 as every other blocked
  recipient (Decision Log #351, live in `messaging.service.ts`). The v0.3–v0.6 text describing a
  distinct "cannot receive direct messages" refusal, and Part C rows 16/25, were wrong and are
  corrected.
- **Deleting a post** now permanently deletes it, including other users' comments, likes and saves
  on it (Decision Log #360); v0.6 said it was "removed from public view" (ToS §6.3, PP §9). Post
  authors can also hide comments or restrict who may comment (ToS §6.4).
- **Storage provider** is Cloudflare R2 (Decision Log #307), not "not yet finalised" (PP §5).
- **Payment provider** for card verification (Stripe) is now listed as a processor (PP §5).
- **Anonymous page-view counting** exists (`PageView`); disclosed in PP §1.7 so "we do not use
  analytics" is not misread.
- **Leaderboard/Contest** wording no longer says they are wholly unbuilt (ToS §9.2).
- Restricted-pending wording in ToS §3.2 / PP §3 now matches the code (cannot send direct messages
  and cannot be found as a recipient) rather than the looser "unverified accounts".
- Retired the superseded v0.3–v0.6 changelogs (history is in git).

**C. Left alone on purpose:** the entity placeholder, the Effective Date, the sign-off block, the
counsel-approved §10.3 warranty wording, and every `[PROPOSAL]`/`[OPEN]` marker that no resolved
decision covered. *(v0.8 note: the three gaps this paragraph originally listed, guardian-contact
visibility, usernames, the user-initiated guardian-email change, have since been built (Decision Log
#363, #364, #365); Part C rows 32–34 record the as-built state. The remaining place where policy text
is ahead of the product is every item marked `[PROPOSAL, not yet built]` in v0.8; do not publish until
each is built or its text is removed.)*
**Out of scope here:** a pre-publication sensitive-content screen (Russmedia, CJEU) was identified
during review; it is a separate product/engineering gap, tracked as its own Decision Log entry in a
companion PR, and is not part of closing #203.

---

## 0. A note on Figma insertion sizing: read before pasting this into either frame

The task briefing this draft was written against gives two target text boxes on the newly-split
Terms of Service / Privacy Policy Figma frames (`weZWWqggy9j13eX8bhFgs6`):

- **Desktop body box** (node `6114:14250`, Terms of Service Desktop, Logged In): ~1059×1084px.
- **Mobile body box** (node `6116:14616`): ~335×2865px.

A rough capacity estimate, method disclosed: at a legal-document
body size of ~14 to 15px with ~22 to 24px line height, the **desktop** box's 1084px height fits
roughly 45 to 48 visible lines before scrolling; at ~1059px width and an average character width of
~7 to 8px for that font size, that's roughly 130 to 150 characters per line, call it **~6,000 to 7,000
characters, or ~1,000 to 1,150 words, visible without scrolling**. The **mobile** box's much taller
2865px gives roughly 125 to 130 visible lines at a narrower ~40 to 45 characters each, call it
**~5,000 to 5,800 characters, or ~900 to 1,050 words, visible without scrolling**.

**Both documents below run well past that**: the Terms of Service is roughly 2,400 words and
the Privacy Policy roughly 3,600 words, because a grassroots platform that processes minors'
data via a guardian-consent flow, discloses a leaderboard showing minors' real names, and
operates a 30-day-grace-then-anonymize account-deletion policy cannot honestly say all
of that in ~1,000 words without cutting content this project's own non-negotiables require
disclosing. **This is not this draft padding the copy**: see the per-document word counts below
for what a reasonably complete version of each document actually needs, and treat any pressure
to cut it down to fit the box as a reason to resize/scroll the box, not to cut required
disclosures.

**Flagged for whoever inserts this into Figma / converts it to code**: the realistic options are
(a) make the body text box an internally scrollable region, the standard, expected pattern for
a ToS/Privacy Policy page on virtually every production site, and the most likely fix, or
(b) substantially grow the frame's height so the box can hold the full text without scrolling.
Compressing either document below its real content to fit the box as currently sized is **not**
a safe option here, given non-negotiable #2 and the live minors'-data obligations this document
exists to disclose accurately.

---

## PART A: Draft Terms of Service

**Word-count guidance for this section:** ~2,400 words as drafted below. See Section 0 above,
this exceeds both Figma boxes' no-scroll capacity; plan for a scrollable body or a resized frame.

---

# Soccernity Terms of Service

**Effective date: [PROPOSAL — TBD<!--internal-->, to be set only once counsel has signed off; do not publish
with a live date before that.<!--/internal-->]**

**[PROPOSAL] Soccernity is operated by [Soccernity's legal entity name, registration number, and
registered address, TBD; not yet incorporated/confirmed at the time of this draft. <!--internal-->Counsel and
the founder must supply this before publication.<!--/internal-->]** In this document, "Soccernity," "we," "us,"
and "our" refer to that entity; "you" refers to anyone who creates or uses a Soccernity account,
or, where a Player is a minor, to the Player and, where the context requires it, their Guardian
acting on the Player's behalf under the guardian-consent flow described in Section 3.

### 1. What Soccernity is

Soccernity is a platform for unaffiliated, grassroots football players, and for the fans,
coaches, and communities around them. It gives players an identity and a community, a profile,
club fan pages, community discussion ("Banter Rooms" and community groups), a Leaderboard, and
grassroots team/fixture/result record-keeping, without requiring affiliation with a formal club
or league. **Soccernity does not currently offer AI-based talent scouting, a "Talent Passport,"
a scout-facing search tool, or any careers/academy marketplace feature.** Those are documented,
deliberately deferred product ideas <!--internal-->(Build Plan Section 2.2)<!--/internal--> and are not part of the service you
are agreeing to use today. If Soccernity ever launches them, they will be covered by updated
terms and, because they involve materially higher-risk processing of minors' data, a fresh
safeguarding and data-protection review, not a quiet extension of this document.

### 2. Eligibility and age requirements

2.1. You must be at least **5 years old** to create a Soccernity account at all <!--internal-->(Decision Log
#19: confirmed, not a proposal)<!--/internal-->. Soccernity will not create an account, under any
circumstances, for anyone who declares an age below this floor.

2.2. If you are under 18, Soccernity requires the involvement of a parent or legal guardian
before your account has full access to the platform. This applies to the full under-18 age band,
not only the narrower age at which UK GDPR Article 8 itself would require it, a deliberate,
considered safety decision, not an over-reading of the law <!--internal-->(Decision Log #8)<!--/internal-->, because Soccernity
is a platform where unaffiliated adults and organisations may eventually seek to contact
grassroots players. Full detail on how this works is in Section 3.

2.3. Age declaration works in three steps when you sign up: (1) you enter your date of birth and the
country you are in (the Age Gate); (2) you affirm that the date of birth you entered is accurate; and (3) you are shown a warning
that providing a false date of birth, including to bypass the age floor in 2.1 or the
guardian-consent requirement in 2.2, is a breach of these Terms and may result in immediate
account suspension. Soccernity relies on this declaration; it does not verify your age against
identity documents.

2.4. **Guardians.** If you are acting as a guardian confirming consent for a minor's account, by
confirming consent you agree that you are that minor's parent or legal guardian (or otherwise
hold parental responsibility recognised under applicable law), and that you consent to the
processing described in the Privacy Policy on the minor's behalf, on the terms described there.

### 3. Minors' accounts and the guardian-consent process

3.1. When someone under 18 signs up, the order is: (1) the Age Gate, where they enter their date of
birth and country; (2) the guardian's name, email address, and relationship are captured; (3) on
submitting the registration step (Register) the account is created **in a restricted state**, and
Soccernity sends that guardian a single-use consent link by email. **That link expires after 72
hours** and can be re-sent from the account's own status page if it lapses. The date of birth is
entered once, at the Age Gate; later steps show it and do not let it be edited. **[PROPOSAL]**
Every user, adult or minor, must also verify their email address before completing their
profile.

3.2. Until a guardian confirms consent, the minor's account exists but is **restricted**. A
restricted-pending account cannot: have a publicly visible profile; send direct messages, or be
found as a recipient by anyone trying to message it; participate in Banter Rooms beyond read-only viewing; or, as
currently implemented, create posts or comments <!--internal-->(Build Plan Section 8.3 step 5; Decision Log
#21 for the current scope of what "restricted" covers)<!--/internal-->. ****[v0.18 CHANGED — #370: built; "not yet built" marker removed]**** The restriction is intended to be uniform: a restricted-pending account also cannot complete
its profile, edit its profile, follow anyone, like or save anything, or join a club or group. It can
still report content and appeal, change the guardian's email address, change its password, deactivate
or delete the account, and log out. **Registration cannot be completed until the guardian approves**
(including the card verification in 3.7 where it applies). A restricted-pending minor also does not
appear in another user's followers/following lists <!--internal-->(Decision Log #41)<!--/internal-->, and does not appear in
Leaderboard rankings <!--internal-->(Decision Log #45)<!--/internal-->; see the Privacy Policy for what changes once consent
is confirmed.

3.3. While consent is pending, **the minor (the account holder), not the guardian, can change
the guardian's email address on file.** The guardian has no way to do this themselves. Changing it
**restarts the consent process from scratch**: the previous consent link stops working, the
account remains (or returns to) restricted-pending, and a new single-use link is sent to the new
address <!--internal-->(Decision Log #60)<!--/internal-->. This is deliberate: a recorded or pending consent is tied to a
specific person at a specific address, and changing the address without restarting the process
would mean the record no longer reflects who was actually asked.

3.4. **A guardian can refuse or withdraw consent, and an unanswered request does not stay open
forever.** There are three ways a minor's consent arrangement ends in refusal:

- **Explicit decline.** While a request is pending, the guardian can decline it from the consent
  link they were sent.
- **Guardian-initiated withdrawal.** After giving consent, a guardian can withdraw it. They
  request a fresh, single-use withdrawal link, which is emailed to the guardian, and follow it to
  confirm.
- **Implicit decline by non-response.** If the guardian does not respond, we automatically
  re-send the request once when the first 72-hour window lapses, and warn the minor that a second
  lapse will close the account. If the second 72-hour window also passes with no response (about
  144 hours in total), the request is treated as declined.

All three paths lead to the same outcome: the minor's account is closed to further use and
enters the same 30-day account-deletion process described in Section 8; nothing is decided
differently depending on which path was taken. This also means a minor's account can no longer sit
restricted-pending indefinitely with no resolution.

3.5. **Extra limits for accounts under 16, a rule about adults contacting minors, and guardian contact.**

(a) *Under 16.* In addition to guardian consent, an account belonging to someone under 16 has
further limits, **even after a guardian has confirmed consent**: (i) direct messaging is not
available: the account can neither send nor receive direct messages; (ii) Bants (Banter Rooms) are
not available, including reading them; and (iii) Community Groups are read-only in the sense that
the account can view groups and can join or leave them, but cannot create one. These limits apply
in addition to, not instead of, the guardian-consent requirement in 3.1 to 3.4 (an under-16 whose
guardian has consented is still under-16). We may show a message that a feature is unavailable
without saying why.

(b) *Adults contacting minors.* This rule concerns **16- and 17-year-olds whose guardian has
confirmed consent**, the only minors who can use direct messaging at all (a restricted-pending
account cannot be messaged, and an under-16 account can neither send nor receive messages: see (a)
and Section 3.2). An adult account cannot start a new direct-message conversation with such a
minor. It sits alongside, and does not change, the messaging limits above. Where that is attempted, the response is the same "user not found" response a
person would get for an account that does not exist or cannot be messaged, so that the response does
not reveal a minor's account. This rule applies to starting a conversation only: it does not end a
conversation a minor started, and a minor may message an adult. See Privacy Policy
Section 8 for the limits of this protection, stated honestly.

(c) *Guardian contact on every minor's profile.* The profile of **any minor (under 18)** whose
guardian has confirmed consent shows the guardian's email address, labelled **"Guardian contact"**,
to **people who follow the child, or have asked to follow them**, so that they have a route to the child
that goes through the guardian. It stops showing automatically when the account turns 18. No other guardian
detail is shown. For an under-16 account, which can neither send nor receive direct messages, it is
the only route by which anyone can reach the child. The guardian is told this on the consent screen
before they confirm. <!--internal-->*Founder states counsel agrees to this for all minors; counsel review of this
wording is pending.*<!--/internal-->

3.6. **Your age status is recalculated automatically.** Soccernity re-checks, once a day, whether
each account is under 18 and under 16, using the date of birth on the account (which we do not
verify against identity documents; see 2.3). When an account passes 16, the under-16 limits in
3.5(a) lift and we send an in-app notification. When an account passes 18, guardian consent stops
applying, the account becomes an adult account, and we email the guardian on file to tell them; the
email asks the guardian to do nothing. Because the check runs daily, **an account can stay
under its old classification for up to about 24 hours after a birthday**; we accept and disclose
that delay. If the date of birth on an account is later corrected so that the account would be
younger, the stricter classification is re-applied at the next daily check and no notification is
sent; we log these cases for manual review.

3.7. **Extra verification for younger children in the United States.** Where an account is
registered with a date of birth showing the child is **under 13**, and the country we determine for
the account is the **United States or cannot be determined**, the guardian is asked to complete one further
step **in addition to** the emailed consent link in 3.1: a small card payment. This step is our
parental-verification control for this group under United States children's-privacy rules (COPPA).
It exists because an email link alone shows only that someone with access to that inbox clicked
it; a card payment is a way of checking the person is an adult with a payment card, and is one of
the verification methods those rules describe. It does not replace the
email link: consent is not recorded until **both** are done. The payment is a small amount
(currently 50 US cents, subject to change) taken by our payment provider, and **is refunded
automatically as soon as the check succeeds**; if a refund does not go through first time, we retry
it. Soccernity does not receive or store the guardian's card details (they go directly to the
payment provider); we keep only a reference to the transaction. Guardians of children who are 13 or
over, or whose country is determined not to be the United States, are not asked for this step.
****[v0.18 CHANGED — #368: built; "not yet built" marker removed]**** The country is the one we derive from the
registration request (see the Privacy Policy, Section 1.8); the country the person selects at the Age
Gate is kept alongside it, but the derived country is the one that decides whether this step applies,
and if it cannot be determined we apply this stronger step. Someone using a VPN or similar tool can
still appear to be in another country; we do not claim to prevent that. We will add further
verification steps only if a regulator requires them. **[OPEN<!--internal-->: counsel to confirm.<!--/internal-->]**

### 4. Your account

4.1. You are responsible for keeping your password confidential and for all activity that occurs
under your account. Tell us promptly if you believe your account has been compromised.

4.2. You may only maintain one personal account. Club fan pages, Banter Rooms, and community
groups are shared spaces within the platform, not separate accounts.

4.3. Soccernity supports registering with an email address and password. **[v0.18 CHANGED — #479]** Sign-in with Google or Facebook was planned and has been removed; it is not offered. You can turn on two-factor authentication with an authenticator app (not text messages); it is optional for users. **[v0.18 CHANGED — built state]**

4.4. **Completing your profile.** ****[v0.18 CHANGED — #369: built; "not yet built" marker removed]**** After you register
(and, for a minor, after a guardian approves) you must complete your profile, including choosing a
**username**, before you can use the rest of Soccernity. Until you do, other users see you under a
neutral placeholder name rather than your real name, you cannot post, and you are returned to the
profile step each time you log in. Once set, your username is what other users see; your real name is
not shown to them.

### 5. Acceptable use

You agree not to use Soccernity to:

- Impersonate any person or organisation, including a club, league, or other user.
- Harass, bully, threaten, or attempt to make unwanted contact with any user, and in particular
  with a minor.
- Post or send content that is unlawful, defamatory, sexually exploitative of a minor, or that
  promotes violence, discrimination, or self-harm.
- Upload a photo or video of another identifiable person, including a child who is not a
  Soccernity user, without a reasonable basis for believing it is appropriate to share (see
  Section 7 for how to report content of yourself or your child that was uploaded by someone
  else).
- Scrape, systematically collect, or attempt to re-identify other users' data, including
  Leaderboard, club-page, or profile data.
- Attempt to circumvent the age-gate, the guardian-consent flow, or the restricted-pending state
  described in Section 3.
- Use the service for any commercial solicitation not authorised by Soccernity, including
  unauthorised recruitment or scouting contact directed at grassroots players.

### 6. Content you post

6.1. You retain ownership of the posts, comments, photos, videos, and other content you submit
("**User Content**"). By posting User Content, you grant Soccernity a non-exclusive, worldwide,
royalty-free licence to host, store, reproduce, and display that content solely for the purpose
of operating and improving the service, for example, showing your post in a feed, a club page,
or a Banter Room to other users, or in a notification to a user you interacted with.

6.2. You are solely responsible for your own User Content. Soccernity is not obliged to monitor
User Content before it is posted, but does operate the reporting and moderation process described
in Section 7, and may remove content or suspend accounts that breach Section 5. **[PROPOSAL<!--internal--> — Decision Log #371<!--/internal-->]**
Photos you upload as your avatar or cover photo are checked
automatically when you upload them, by a third-party image-analysis provider (see the Privacy Policy,
Section 5); an image that is flagged is not shown until a Soccernity moderator has reviewed it.
Location and device information embedded in an image is removed. **[OPEN<!--internal-->: counsel.<!--/internal-->]**

6.3. If you delete one of your posts, it is **permanently deleted**, together with every comment,
like and save other users have made on it <!--internal-->(Decision Log #360)<!--/internal-->. If you delete a comment, it is
removed. A picture or video that a child-safety reviewer has set aside because it may be illegal imagery is not deleted when the post, your account, or a moderator's removal would otherwise delete it. It is kept privately, away from other users, for a limited period set by Soccernity, so that it can be reported to the proper authority if that is needed, and for longer if the law requires it. **[v0.17 CHANGED — #525, #530]** If you delete your account,
Section 8 explains what happens to your content: it is not removed, but stays visible without
your identity attached, because other users' replies, likes, and saves on it are not yours to
take down with you.

6.4. As the author of a post you can restrict who may comment on it (everyone, only people who
follow you, or no one) and hide individual comments on it. A hidden comment stays visible to you
and to the person who wrote it, is flagged as hidden, and is not counted in the post's comment
total.

### 7. Reporting, moderation, and appeals

7.1. If you see content or behaviour that breaches these Terms, you can report it against the
specific post, comment, or account <!--internal-->(Build Plan Section 8.4)<!--/internal-->. Reports are reviewed by Soccernity's
moderation staff (an "Admin" account with the moderator role).

7.2. Following a report, Soccernity may take action including content removal, a warning, or
account suspension. Both the person who reported and the person reported are notified of the
outcome.

7.3. If you disagree with a moderation decision made against your account or content, you may
appeal it. **An appeal against a decision recorded on a report is reviewed by a member of the
moderation team who did not take or record that decision** <!--internal-->(Decision Log #138)<!--/internal-->. **An appeal against
a suspension that a moderator made directly from the user page, without a report, is reviewed by a
moderator.** **[v0.18 CHANGED — built state]** <!--internal-->The staff screens for deciding an appeal are built in the Admin Console.<!--/internal--> If your account is suspended
and you cannot sign in, see Section 7.9.

7.4. You may report content or behaviour that violates these Terms using the reporting tools
provided.

7.5. **When a moderator removes content.** If a moderator removes a post, a comment or a
message, it is hidden from other people. A removed comment or message is replaced by a notice that
Soccernity removed it. A removed post no longer appears anywhere, and its author is shown a notice
that it was removed. We do not erase the removed item at that moment: we keep it, hidden, as
evidence, for as long as the report it belongs to is kept (Privacy Policy, Section 9). If an appeal
against the removal succeeds, the content is restored. When the report is deleted (Privacy Policy,
Section 9), the removed item is deleted with it. **[PROPOSAL]**


7.6. **Pictures and videos of a removed post.** When a post is removed, its pictures and
videos are made unavailable at once, so that no link to them works. We keep a private copy only
while the removal could still be appealed, so that the files can be put back if the appeal
succeeds. The stored file is deleted when the removal is confirmed, that is, when the time allowed
for an appeal has passed or an appeal has been decided and the removal stands. The exception is a
file that is kept as evidence under a hold (Section 8.4), which is kept for as long as the hold
lasts. A picture or video that a child-safety reviewer has set aside because it may be illegal imagery is not deleted when the post, your account, or a moderator's removal would otherwise delete it. It is kept privately, away from other users, for a limited period set by Soccernity, so that it can be reported to the proper authority if that is needed, and for longer if the law requires it. **[v0.17 CHANGED — #525, #530]**

7.7. **Guardians.** If the account that posted the removed content belongs to a minor, we
normally email the guardian who has confirmed consent to say that Soccernity removed content
posted from the account. The email states only the kind of action and when it happened. It does
not say why, does not say that a report was made or who made it, and does not include the content.

7.8. **Suspending an account.** If we suspend your account, you cannot sign in until the
suspension is lifted. We email you straight away, at the email address on the account. The email gives
a short reason in plain words (for some reasons only a general one) and says how to contact us to
appeal. It does not say who made a report and does not quote any content. We do not promise how long
a suspension will last. A suspension can be lifted: a moderator can lift it, and where the suspension
followed a report it is lifted automatically if an appeal against that report succeeds. If it is
lifted, we email you again. If the account belongs to a minor, we normally also email the guardian who
has confirmed consent to say that the account was suspended, or that the suspension was lifted, giving
only the kind of action and when it happened (Section 7.7).

7.9. **Appealing a suspension when you cannot sign in.** **[v0.18 CHANGED — #492, built state: the "Appeal a suspension" category is on the Contact Us form and staff can record an appeal in the Admin Console]** If your account is suspended you
cannot sign in, so you cannot use an in-app appeal. Instead, contact us through the Contact Us page (the
suspension email links to it), choose the category "Appeal a suspension" and say that you want to appeal. Our staff will record the appeal on your
behalf. An appeal has to be made within the time allowed for appeals, which applies to the decision in
the same way as in Section 7.3. Where the suspension followed a report, the appeal is decided as
described in Section 7.3. Where a moderator suspended the account without a report, a moderator reviews
your message and may lift the suspension.

7.10. **Reporting a message.** If you report a message in a chat, you can choose to attach a
limited number of the messages just before and just after it, so that we can see what was said around
it. Only Soccernity staff who review the report see the reported message and the messages you attach;
filing a report does not by itself tell anyone. Where the person who sent the reported message, or
anyone else in the chat, is under 18, only staff who have been specifically vetted for child-safety
work see the messages you attached and the original wording of any message that was edited. Other
staff see the reported message and a note that further messages are hidden because a child is
involved.

### 8. Ending your account

8.1. You can deactivate your account at any time (a reversible pause: your data is retained and
you can sign back in to reactivate), or request deletion, from your account settings. Both
actions require you to re-enter your password as confirmation, and both immediately sign out
every other active session on your account.

8.2. Requesting deletion does not delete your account immediately. Your account enters a 30-day
grace period, during which you cannot log in. The request is not currently reversible through the
product once made. **[PROPOSAL — see the Privacy Policy, Section 9, for the full retention
detail]**

8.3. **What happens after the 30-day grace period.** Your account record is **anonymized in
place**, and in most cases it is not then deleted outright (the exceptions are in the last bullet
below). Your email address, phone number, date of birth, and club
affiliation are cleared, your display name is replaced with "[deleted user]," your password is
made unusable, and the account is marked permanently deleted. Specifically:

- **Content you posted is not deleted.** Your posts, comments, and match results stay
  visible, attributed to "[deleted user]," because other users' replies, likes, and saves on that
  content are not yours to take down with you. **Direct messages are different:** they stay visible
  in the conversation, attributed to "[deleted user]," only until they reach 12 months after they
  were sent, and are then deleted (Privacy Policy, Section 9).
- **Signals that are yours alone are removed:** your follows, likes, saves, notifications, and
  your memberships of groups, Banter Rooms, and club pages.
- **If you organised a Grassroots team, the team survives, deliberately.** It goes dormant and
  stays visible read-only, and can later be reassigned to a new user who registers the same team
  name and city.
- **Guardian-consent records** are handled separately; see the Privacy Policy, Section 9.
- **Pictures and videos set aside as possibly illegal imagery.** A picture or video that a child-safety reviewer has set aside because it may be illegal imagery is not deleted when the post, your account, or a moderator's removal would otherwise delete it. It is kept privately, away from other users, for a limited period set by Soccernity, so that it can be reported to the proper authority if that is needed, and for longer if the law requires it. **[v0.17 CHANGED — #525, #530]**
- **Anonymised accounts with nothing left in them are removed.** **[PROPOSAL<!--internal--> — Decision
  Log #375<!--/internal-->]** 30 days after anonymisation, the anonymised record is permanently deleted if it
  belonged to a minor whose guardian never approved the account, or if the account has no content.
  An anonymised account that still has content stays anonymised and is not purged.
  **[OPEN<!--internal-->: counsel review pending.<!--/internal-->]**

8.4. **Investigation hold: a genuine exception to the 30-day timer.** A moderation report can delay anonymization.
While your account is **held**, it stays identifiable to moderators and you still cannot log in. Preserving
evidence takes priority over the ordinary 30-day timer. **[PROPOSAL<!--internal--> — Decision Log #376; counsel
review pending<!--/internal-->]** **If you were reported, or wrote the reported content, and you are 18 or over,**
your account is held while the report is open, then until any appeal period has ended or the appeal has been
decided, then for **6 months** after the matter is closed, whatever the outcome. **If you are under 18,** the same
applies once a moderator has looked at the report. Before that, your account is held only if the report raises a
child-safety concern, and only for a limited time where it comes from someone who is not signed in or from a new
or unverified account. **If you made the report,** your account is held only while the report is open or an appeal
is waiting to be decided; after that it follows the ordinary deletion path and only the report record is kept. If
a moderator finds that a report was made in bad faith, the reporter's account is held in full for 6 months from
that finding. Separately, a moderator may place a **legal hold** on both accounts (for example where lawyers or
law enforcement are involved), which lasts until it is lifted. While a report holds an account we keep the report,
the reported content and messages, and the identifiers needed to tie them to a person, and clear data that is not
evidence (such as your password). When a hold ends, anonymization goes ahead in the ordinary way.

8.5. **Minors.** A guardian's request to delete a minor's account supersedes the minor's own
wishes. A minor cannot independently consent to keep, or to delete, their own account against
their guardian's decision.

8.6. Soccernity may suspend or terminate your account for a breach of these Terms, in particular
a breach of Section 5, or where we reasonably believe an account was created in breach of the
age or guardian-consent requirements in Sections 2 to 3. What happens when we suspend an account is in
Section 7.8.

### 9. Club pages, the Leaderboard, and public visibility

9.1. Some information about you is visible to other users by default once your account is fully
active (not restricted-pending): your username (shown instead of your real name; until you have
completed your profile, a neutral placeholder is shown instead), profile content you choose to
share, ****[v0.18 CHANGED — #371: built; "not yet built" marker removed]**** your avatar, cover photo, bio and country
(shown in place of a location, we do not collect a precise location), your
posts and comments, your club-page membership, and, where the Leaderboard feature is live,
your ranking and points. **This applies to minors as well as adults**: avatars and cover photos are
visible to all users, including minors. Soccernity's product
decision is to show your username on the
Leaderboard and, once it launches, in Discover for all eligible users, including minors, with no pseudonym option,
because the platform's purpose is to give grassroots players visibility to scouts and
clubs <!--internal-->(Decision Log #45)<!--/internal-->; a restricted-pending minor is simply absent from this data until
consent is confirmed, not shown under a pseudonym. See the Privacy Policy, Section 10, for the
full detail and for what is deliberately kept private even once an account is active (for
example, a minor's exact date of birth and any un-shared contact details).

9.2. The Leaderboard, Contest, and Competition features described above are being rolled out in
stages and are not all live in every part of the product yet; this document describes the intended
design so that the real data practice, not only what is in production on any given day, is
disclosed.

### 10. Disclaimers

10.1. Soccernity is provided "as is." We do not guarantee the service will be uninterrupted,
error-free, or available at all times.

10.2. Live scores, fixtures, and news content are sourced, in part, from third-party sports-data
providers (our current sports-data provider is Highlightly<!--internal-->, Decision Log #6, resolved<!--/internal-->); we do
not guarantee the accuracy or timeliness of that content.

10.3. You agree that all information you submit is truthful and that you will not misuse, manipulate, or interfere with the service. **[PROPOSAL<!--internal--> — standard limitation-of-liability language; drafted deliberately narrow here because a platform serving minors should not use broad liability waivers to avoid safeguarding responsibilities.<!--/internal-->]** To the fullest extent permitted by law, Soccernity is not liable for indirect or consequential loss, harm, or consequences arising from your use of the service and or inaccurate information provided by you or from your use of the app in a manner that violates these Terms. Nothing in these Terms limits liability that cannot lawfully be limited, including for death or personal injury caused by negligence, or for any failure to meet our safeguarding obligations to minors using the platform. Your continued use of the Soccernity signifies your acceptance of these conditions and your responsibility to use the platform lawfully and appropriately.

### 11. Changes to these Terms

We may update these Terms from time to time. If a change materially affects your rights, or
affects a minor's account or the guardian-consent process, we will make reasonable efforts to
notify you (and, for a minor's account, the linked guardian) before the change takes effect.

### 12. Governing law

These Terms, and any dispute or claim arising out of or in connection with them or their subject
matter (including non-contractual disputes or claims), are governed by the laws of England and
Wales. The courts of England and Wales have exclusive jurisdiction to settle any such dispute or
claim. Nothing in this section limits any right you have under mandatory law that cannot be
excluded by agreement, including any consumer or statutory right you hold in the country where you
live.

### 13. Contact us

Questions about these Terms, or about your account, can be sent to
**support@soccernity.com** <!--internal-->(Decision Log #37)<!--/internal-->, or through the Contact Us page in the app.
The Contact Us page asks for your name, your email address, a category, a
subject and your message, and our support team reads what is sent. If your account has been suspended
and you cannot sign in, choose the category "Appeal a suspension" to ask for the decision to be looked at
again (Section 7.9). What we keep, and for how long, is in the Privacy Policy, Sections 1.9 and 9.


---

## PART B: Draft Privacy Policy

**Word-count guidance for this section:** ~3,600 words as drafted below, including the retention
table. See Section 0 above, this is the longer of the two documents and will need a scrollable
body box or a resized frame more than the Terms of Service will.

---

# Soccernity Privacy Policy

**Effective date: [PROPOSAL — TBD<!--internal-->, to be set only once counsel has signed off; do not publish
with a live date before that.<!--/internal-->]**

This Privacy Policy explains what personal data Soccernity collects, why, how long we keep it,
who we share it with, and what rights you (or, for a minor's account, you and your guardian
together) have over it. It should be read alongside the Terms of Service.

**[PROPOSAL] Soccernity is the data controller for the personal data described in this Policy,
operated by [Soccernity's legal entity name, registration number, and registered address, TBD<!--internal-->;
see the same placeholder in the Terms of Service, Section title<!--/internal-->].**

**A note on scope:** this Policy applies to users in the United Kingdom, Nigeria, the United States
and the European Union. It is written against UK GDPR, Nigeria's NDPA 2023, EU GDPR and, for
children under 13 in the United States, COPPA (children's online privacy law). We are not required
to appoint a representative in the European Union or anywhere else. For younger children in the
United States, our verification control is the card-verification step described in Section 4.6; we
will add further steps only if a regulator requires them.

### 1. The data we collect

#### 1.1 Account and identity data (all users)

Email address, phone number (optional), password (stored as a secure hash, never in plain text),
username (****[v0.18 CHANGED — #369: built; "not yet built" marker removed]**** required before your profile is complete,
and shown to other users instead of your real name; until it is set, others see a neutral
placeholder), display name, date of birth, and, derived from date of birth, whether your account is
classified as belonging to a minor (under 18) and whether it is under 16. These two
classifications are recalculated daily from your date of birth (Section 4.5), and each change is
recorded in an audit log that keeps your account ID, the classification that changed, and your age
at that moment, **not** your date of birth. We store your full date of birth and use it, rather than an age band, because we need the exact date
to recalculate your under-18 / under-16 status every day (Section 4.5). It is **encrypted at rest, not
hashed**: a hash is one-way and could not be used for that recalculation.

#### 1.2 Guardian data (minors' accounts only)

If you are under 18, we also collect your parent or guardian's name, email address, and their
relationship to you, in order to run the guardian-consent process described in Section 4.
Guardians are themselves data subjects with respect to this information, it is processed only
in connection with the consent flow, and is subject to the retention rules in Section 9. If the
minor's account is **under 18**, the guardian's email address is also shown on that minor's profile
card, labelled "Guardian contact", to people who follow the minor or have asked to follow them, until the account turns 18 (see
Sections 7 and 8). <!--internal-->*Founder states counsel agrees; counsel review of the wording is pending.*<!--/internal-->

#### 1.3 Content you create

Posts, comments, photos, videos, and other media you upload; your membership in club pages,
Banter Rooms, and community groups; who you follow and who follows you; posts you save; and
messages you send through the platform's direct-messaging feature. ****[v0.18 CHANGED — #371: built; "not yet built" marker removed]**** Also your avatar, cover photo and bio, which are visible to other users,
**including minors** (and which minors can also see on each other's profiles), and your country,
which is shown in place of a location. Images are checked automatically when uploaded (Section 5),
then reviewed by a person if flagged, and the location and device information embedded in an image
is removed. A picture or video that a child-safety reviewer has set aside because it may be illegal imagery is not deleted when the post, your account, or a moderator's removal would otherwise delete it. It is kept privately, away from other users, for a limited period set by Soccernity, so that it can be reported to the proper authority if that is needed, and for longer if the law requires it. **[v0.17 CHANGED — #525, #530]**

#### 1.4 Grassroots record-keeping data

If you create or manage a grassroots team page, the team name, city, and league type; fixtures
you log, including venue and scheduled time; and match results.

#### 1.5 Engagement and ranking data

Notifications generated by your activity (follows, likes, comments), and, where relevant, an
in-app notice when your account passes an age milestone (currently, turning 16), and, where the Leaderboard
feature is live, your points and rank. **[PROPOSAL, see Section 10]** This may include a public
ranking that shows your username, including if you are a minor.

#### 1.6 Moderation data

If a report is made against you, or if you make one, the report's content, including any
free-text description of the reason for the report. Reports are among the most sensitive records
Soccernity holds, because a report can contain an allegation about, or written by, a child. If we suspend an account,
we also record the suspension, the reason category the moderator chose and, where the suspension
followed a report, which report led to it.

#### 1.7 Data we do not collect

**Worth stating plainly, because it is a genuine strength of the current design <!--internal-->(noted in the
project's own DPIA draft)<!--/internal-->:** Soccernity does not currently use advertising identifiers, device
fingerprinting, third-party behavioural-advertising tracking, or a third-party analytics SDK.
We do not track your precise location. We do count visits to the service in aggregate (for example,
how many requests a given page of the service received in a month); that count stores no user
identifier, IP address, session identifier or browser string, and cannot be linked to you. (The one
place we read an IP address at all is the momentary country lookup when you register, described in
Section 1.8; it is not stored.) If this changes in future, this Policy will be updated
before it does, not after.

#### 1.8 Country and IP address

****[v0.18 CHANGED — #368: built; "not yet built" marker removed]** **[OPEN<!--internal-->: counsel to confirm<!--/internal-->]**** We ask for your **country**
at sign-up (the Age Gate). We also work out which country a registration is coming from, by looking
up the IP address of the request in a database that is held on our own servers; no third party
receives the IP address. **The IP address is read in memory for that lookup and is never stored or
logged.** What we keep is: the country you declared, the country we derived, which method produced
the derived value, and when. We use the derived country (a) for safeguarding checks, in particular,
deciding whether the US under-13 card-verification step in Section 4.6 applies, and applying the
stronger step if the country cannot be determined, and (b) for grouping users by country in
aggregate. The derived country is treated as the reliable one; the one you declared is kept for
comparison. **Limitation:** someone using a VPN, Tor or a similar tool can appear to be in a
different country, and we do not claim to detect that.

#### 1.9 Contact form, sign-in providers and two-factor authentication

*Contact Us form:* if you use it we collect your name, email address, the
category you choose (one of seven, including "Appeal a suspension"), a subject and your message, to answer you.
If you are signed in we also record which account the message came from. We keep the
enquiry for 12 months after the last message in it and then delete it automatically.
If a message is a safeguarding concern or a complaint, a moderator may turn it into a report or case
record; it is then kept for as long as that record is kept (Section 9), which can be longer than 12
months, and if that record is later deleted the enquiry goes back to the 12-month rule. When your account is
deleted, the enquiries it sent are deleted too, unless one was turned into a report or case record.
*Google and Facebook sign-in:* **[v0.18 CHANGED — #479]** this was planned and has been removed; we do not offer it and do not receive data from those providers. *Two-factor authentication:* **[v0.18 CHANGED — built state]** if you turn it on, uses an authenticator app; we hold the secret needed to check the codes it generates, encrypted at rest, and single-use backup codes stored only as hashes. **[OPEN<!--internal-->: counsel to read what is stored (Part C row 44)<!--/internal-->]** *Email verification:* every user must verify their email address, which is
processed by our email provider (Section 5).

### 2. How we use your data

We use your data to: create and operate your account; show your content to other users as part
of the service (your feed, club page, Banter Room, or profile); operate the guardian-consent
process for minors' accounts; send you service emails (verification, password reset, guardian
consent, account status, and, **[PROPOSAL]**: a notice to a minor when their
guardian approves); review reports and take moderation action; check uploaded images for safety
**[PROPOSAL]**; apply safeguarding checks and aggregate country grouping using the
country derived at registration (Section 1.8); calculate Leaderboard
rankings where that feature is live; and maintain the security of the platform.

**Lawful basis.** Our core lawful bases are **contractual necessity** (providing the account and
service you signed up for) and **legitimate interests** (operating, securing and improving the
service, moderation and fraud prevention, each supported by a documented balancing test). We rely on
**consent** only where the law requires it or for optional features. For minors, **guardian consent
is layered on top** of those bases wherever age, location or law requires it; it is an additional
safeguard rather than the sole basis. Regulatory or safeguarding escalations rely on **legal
obligation**.

**Special-category data.** Soccernity does not request, require, or intentionally collect special
category data (data revealing racial or ethnic origin, political opinions, religious or
philosophical beliefs, trade union membership, genetic or biometric data, health data, or data
concerning sex life or sexual orientation). Where a user voluntarily discloses such information in
public content they choose to post, that disclosure is covered under the lawful basis that the data
was manifestly made public by the data subject. We do not use such incidentally-disclosed
information to profile users, target them, or make decisions about them.

### 3. Restricted-pending accounts: what changes before and after guardian consent

A minor's account is created at the Register step, after the Age Gate and the guardian's details,
and is **restricted** until a guardian confirms consent (see the Terms of Service, Section 3<!--internal-->, and Build Plan Section 8.3<!--/internal-->). While
restricted:

- The account's profile is not visible to other users.
- ****[v0.18 CHANGED — #370: built; "not yet built" marker removed]**** The account cannot complete or edit its profile
  and cannot make any social write (follow, like, save, join a club or group). It can still report
  and appeal, change the guardian's email, change its password, deactivate or delete the account,
  and log out. Registration cannot be completed until the guardian approves, including card
  verification where it applies.
- The account cannot send direct messages and cannot be found as a recipient by anyone trying to
  message it.
- The account cannot post to Banter Rooms beyond read-only viewing, and, as currently
  implemented, cannot create feed posts or comments <!--internal-->(Decision Log #21)<!--/internal-->.
- The account does not appear in other users' followers/following lists <!--internal-->(Decision Log #41)<!--/internal-->, and
  does not appear on the public Leaderboard <!--internal-->(Decision Log #45)<!--/internal-->.

Once a guardian confirms consent, the account unlocks to its normal minor-safe default
permissions, still more restricted than an adult account's permissions, consistent with the
trust-and-safety approach<!--internal--> in Log Book Section 10.1<!--/internal-->. **This restriction exists specifically so
that a minor's data is not collected or shown more broadly than necessary before a guardian has
had the chance to say no**, it fails closed.

Separately, accounts **under 16** carry additional limits that continue after consent is confirmed
(no direct messaging in either direction, no Bants, no creating Community Groups). These are a
distinct tier layered on top of guardian consent and are described in Section 8 and the Terms of
Service, Section 3.5.

### 4. The guardian-consent process, in data-protection terms

4.1. When a minor signs up, after the Age Gate we ask for their guardian's name, email, and
relationship to the minor, and, once the account is created at Register, send a single-use link to
that email address. That link expires after 72 hours and can be regenerated from the minor's own
account-status page.

4.2. When the guardian follows the link, they see a plain-language explanation of what the
minor's account can do and what data is collected, and an explicit "I consent" action.
****[v0.18 CHANGED — #372: built; "not yet built" marker removed]**** They also see a summary of the request, the
minor's name, date of birth, how the guardian was named, and the date requested; and notices that
the guardian's email appears on the minor's profile as the line of contact and that the minor's photo
and username are visible to others. This is returned to the holder of the single-use link only;
the link is rate-limited, gives the same response whether it is invalid, expired or used, and the
date of birth is decrypted only to build that one response. A "report incorrect details" action
flags the account for support, and declining remains available. When the guardian approves, an email
is sent to the minor ****[v0.18 CHANGED — #373: built; "not yet built" marker removed]****. This
action is recorded, including the method and the time it happened. **The consent record also
captures the version of the consent screen the guardian was shown and a coarse device type
("mobile", "desktop" or "unknown")** <!--internal-->(Decision Log #348)<!--/internal-->. This record does **not** include the
guardian's browser string or IP address (the registration country lookup in Section 1.8 concerns the
person registering, not the guardian, and is not stored either); the device type is derived at the moment of
confirmation and only the three-value category is kept. This is deliberately minimal: a fuller
audit trail is itself more personal data about the guardian. We record this so we can demonstrate
how consent was obtained if it is ever challenged (UK GDPR Article 7(1)). **[OPEN — limits, stated
honestly]** The screen version is a label that a person updates by hand when the screen's wording
changes materially; an automated check prompts them to, but the label is not itself proof of what
the guardian saw. Records confirmed before this was introduced carry neither field and are not
backfilled. The snapshot kept after account deletion (Section 9) includes both fields where present.

4.3. While consent is pending, the **minor (the account holder), not the guardian,** can change the
guardian's email address on file; the guardian has no access to do so. Submitting the new address
**restarts this process from scratch**: the old link is invalidated, the account (re)enters the
restricted-pending state, and a new link is sent to the new address <!--internal-->(Decision Log #60)<!--/internal-->.

4.4. **Declining and withdrawing consent.** A guardian can formally decline a pending request,
and can withdraw consent already given, in the product (see Terms of Service, Section 3.4). There
are three paths: (a) an explicit decline from the consent link; (b) guardian-initiated withdrawal
through a fresh single-use link emailed to the guardian; and (c) an implicit decline if two
consecutive 72-hour response windows (about 144 hours in total, with one automatic re-send at the
end of the first) pass unanswered. All three converge on the same account-deletion process
described in Section 9. A minor's account therefore cannot remain restricted-pending indefinitely
with no resolution. Withdrawal is as easy as giving consent: a single-use link and one
confirmation.

4.5. **When a minor turns 16 or 18.** A daily job recalculates whether each account is under 18 and
under 16 from its date of birth <!--internal-->(Decision Log #349)<!--/internal-->. The change takes effect immediately for the
account's next request, including on a session that is already signed in. When an account turns
**16**, the under-16 limits lift and the user gets an in-app notification ("Your account now has
access to more of Soccernity"). When an account turns **18**, guardian consent stops gating the
account, and the guardian on file receives one informational email that asks nothing of them. The
guardian's record is **kept**, not deleted, as consent history, and a consent request that was
still pending at 18 is left inert, so it does not auto-decline an adult into deletion.
**[OPEN — disclosed limitations]** (a) Because the job runs daily, an account can keep its old
classification for up to about 24 hours after a birthday; we accept this. (b) Reclassification
relies on the declared date of birth, which we do not verify. (c) If a date of birth is later
corrected so an account becomes *younger*, the stricter classification is re-applied, no
notification is sent, and the case is flagged for manual review. (d) Each change is written to an
append-only log (account ID, which classification, before/after, age at that moment) that is kept
after the account itself is anonymised, and **has no retention period set** <!--internal-->(Part C)<!--/internal-->.

4.6. **Extra card verification for younger children in the United States.** For an account
registered with a date of birth under 13 and a self-selected country of the United States (or no
country given), the guardian must also complete a card-payment check before consent is recorded, on
top of the emailed link in 4.1 to 4.2. It exists because a clicked email link shows only inbox access;
a card transaction is a method United States children's-privacy rules recognise for confirming the
person is an adult. **What is collected and kept:** the country information described in Section 1.8
(the declared and the derived country, used to decide whether this step applies; the derived country
decides, and a country that cannot be determined gets this stronger step); a reference to the payment-provider
transaction; whether the check passed and when; whether the refund completed; and, in the consent
record, which method was used (email link, or email link plus card charge) and when. **What is not
collected:** card numbers or other card details, they are entered into the payment provider's own
form and never reach or are logged by Soccernity. **The refund:** the charge is small (currently 50
US cents) and is refunded automatically once the check succeeds; an hourly job retries any refund
that did not complete. After the account is anonymised (Section 9), the consent-record snapshot keeps
the verification method and time, but **not** the transaction reference or the country. The payment
provider (Section 5) is a further processor of the guardian's payment data. The derived country can
be wrong where someone uses a VPN (Section 1.8). This card step is our COPPA verification control for this
group; we will add further steps only if a regulator requires them.

### 5. Who we share your data with

We do not sell your personal data. We share it with the following categories of recipient, each
acting on Soccernity's instructions as a data processor unless stated otherwise:

- **Postmark**: our email delivery provider, used to send verification, password-reset, and
  guardian-consent emails <!--internal-->(Decision Log #17)<!--/internal-->. A guardian-consent email necessarily includes the
  minor's display name and a single-use activation link.
- **Cloudflare (R2 object storage)**: used to store photos and videos you upload, in buckets in the EU jurisdiction, with the public media address served through Cloudflare **[v0.19 CHANGED, #536, #541]** <!--internal-->(Decision Log
  #307, #541)<!--/internal-->.
- **Stripe**: payment provider, used only for the guardian card-verification step in Section 4.6
  for the younger-child US group. Card details go directly to Stripe and never reach Soccernity.
- **Amazon Web Services (Amazon Rekognition)**: ****[v0.18 CHANGED — #371: built; "not yet built" marker removed]****
  automated safety check on uploaded pictures and videos (for a video, on still frames taken from it), including avatars and cover photos, in an EU/UK region where
  available. Files the check is unsure about, and files that users report, go to a Soccernity reviewer, and a file is not shown to other users until it has passed. No hash-matching against known abuse imagery is in place. <!--internal-->An AWS account exists and the check key is configured, so the automatic check can run.<!--/internal--> **[v0.17 CHANGED — #524, #525]** **[v0.22 CHANGED, accounts live, 2026-11-23]** **[v0.23 CHANGED, Rekognition key configured and API deployed, 2026-11-23]**
  **[OPEN: <!--internal-->counsel —<!--/internal--> cross-border transfer, and any duties that apply to hosting images of
  minors, including hash-matching for child sexual abuse material, whose availability on our
  storage provider (Cloudflare R2, buckets in the EU jurisdiction) is unconfirmed.]**
- **MaxMind GeoLite2**: ****[v0.18 CHANGED — #368: built; "not yet built" marker removed]**** a country database held on
  our own servers and used for the registration country lookup in Section 1.8. No IP address is sent
  to MaxMind or anyone else.
- **Sentry**: an error-monitoring tool, wired into the platform (EU data region) **[v0.19 CHANGED, #536, #541]** but not yet actively collecting
  data from real use as of this draft <!--internal-->(the account exists, the deployed API holds the DSN in staging and production, and the product has not launched)<!--/internal-->. **[v0.22 CHANGED, accounts live, 2026-11-23]** **[PROPOSAL<!--internal-->, carried from the DPIA draft<!--/internal-->]** **[v0.23 CHANGED, Rekognition key configured and API deployed, 2026-11-23]** **[v0.24 CHANGED, Sentry DSN held by the deployed API, both environments deployed, 2026-11-23]**
  Before Sentry is switched on, we should configure it to avoid capturing request bodies or user
  identifiers from safety-sensitive endpoints (in particular, the guardian-consent flow), so
  that an error trace does not itself become a place where children's or guardians' data ends up
  in a third-party system.
- **Render, Neon, and Upstash**: our infrastructure providers (Render in Frankfurt; Neon and Upstash in London, eu-west-2) **[v0.19 CHANGED, #536, #541]**, hosting the application, database,
  and caching layer respectively <!--internal-->(Decision Log #26, #536)<!--/internal--> **[v0.19 CHANGED, #536, #541]**. Other users of the platform do not have
  direct access to this infrastructure.
- **Other Soccernity users**, to the extent you choose to share content publicly or the platform
  displays it as part of the service, for example, your posts, profile (once your account is
  active, not restricted-pending), and Leaderboard ranking. See Section 10.
- **Soccernity's own moderation staff**, where a report is made involving your account or content
  (Section 7 of the Terms of Service).
- **Law enforcement or regulators**, where we are legally required to disclose data, or where we
  believe in good faith it is necessary to protect the safety of a child or another user.

**[OPEN<!--internal--> — Decision Log #9/#26 context<!--/internal-->]** We have not yet completed a full assessment of where
each of the providers above stores data, or whether that involves a transfer of personal data
across borders that would require additional safeguards under UK GDPR or Nigeria's NDPA 2023.
This is <!--internal-->flagged as an open item for counsel,<!--/internal--> not assessed as low-risk by default.

**[v0.18 CHANGED — #479]** Google and Facebook sign-in was planned and has been removed. No sign-in provider receives any data about you from Soccernity.

### 6. Cookies and similar technologies

**[v0.18 CHANGED — built state (B-246); OPEN: no engineering audit of what the web app stores is recorded<!--internal-->, Part C row 15<!--/internal-->]** Soccernity's web application keeps a short-lived access token only in the page's memory, and your refresh token in a cookie that scripts on the page cannot read (httpOnly), sent only to Soccernity's own servers and used solely to keep you signed in, not for advertising or cross-site tracking. If you choose "stay signed in" the cookie is kept across browser sessions; otherwise it ends when the browser is closed. If a date of birth under 18 is entered at sign-up, your browser also keeps a note of that for 24 hours, and the note does not contain the date of birth. <!--internal-->This section should be revisited and expanded once a formal cookie and storage audit is done, particularly if any analytics or advertising technology is added in future.<!--/internal-->

### 7. Public and semi-public visibility of your information

Some of what you do on Soccernity is visible to other users, or to the public, depending on the
feature. This is described here so it is not a surprise:

- **Posts, comments, and profile content** you choose to share are visible to other users
  (and, depending on the specific feature's own visibility rules, potentially to anyone) once
  your account is active, see Section 3 for what "active" excludes for a restricted-pending
  minor.
- **Club pages** show your membership to other members and, depending on the club page's own
  settings, more broadly.
- **The Leaderboard, scouting, and Discover visibility**: where these features are live, show
  each eligible user's username (the same convention everywhere; an account that has not completed
  its profile shows a neutral placeholder), **including minors**, deliberately, with **no pseudonym
  option**. This is a product decision, not an oversight: the
  platform's purpose is to give grassroots players visibility to scouts and clubs before formal
  scouting begins, and a pseudonymised or hidden minor would defeat that purpose for the users
  it is meant to help most <!--internal-->(Decision Log #45)<!--/internal-->. A restricted-pending minor is excluded from this
  data entirely, not shown pseudonymously, consistent with Section 3. **[PROPOSAL]** <!--internal-->Counsel and
  the founder should consider whether this trade-off, real names for minors, in service of
  future scouting visibility, ahead of the Discover pillar this MVP does not yet build, needs
  its own dedicated review before the Leaderboard actually goes live, given it is one of the
  more consequential minors'-data decisions in the product.<!--/internal-->
- **Followers/following lists** are public by default for accounts that are not restricted-pending<!--internal-->
  (Decision Log #31)<!--/internal-->, a deliberate departure from how saved posts are treated (see below), because
  this data is standard on the platforms Soccernity is modelled after. **[PROPOSAL<!--internal-->, flagged by
  the founder's own prior decision<!--/internal-->]** If Soccernity ever introduces a private-account setting,
  this default would need to be revisited.
- **Avatars, cover photos, bio and country** ****[v0.18 CHANGED — #371: built; "not yet built" marker removed]**** are
visible to other users, **including minors**, once the account is active. Country is shown in
place of a location; we do not collect a precise location. Uploaded images are checked
automatically and reviewed by a person if flagged (Section 5).
- **Saved posts** are private, visible only to you, never to other users (a deliberate difference
from followers/following).
- **Never shown publicly, regardless of account status:** your full date of birth, your guardian's
  contact details, your email address, your phone number, or the content of a report made about
  or by you. (One deliberate, limited exception to the guardian-contact point: for any minor's account
(under 18), the guardian's email address is shown on that minor's profile card, labelled "Guardian
contact", to **people who follow the child, or have asked to follow them**, until the account turns 18. We do
this so that they have a route to the child that goes through the guardian; for an under-16, who cannot
send or receive messages, it is the only route. It does not appear in lists, rosters or feeds, and no
other guardian detail (name, relationship) is shown. <!--internal-->*Founder states counsel agrees; counsel
review of the wording is pending.*<!--/internal-->)

### 8. Direct messages and Banter Rooms

Messages you send through Soccernity's direct-messaging feature are visible to the participants
in that conversation and to Soccernity's moderation staff where a report is made. Banter Room
posts follow the same visibility rules as other community content.

**If a message is reported.** **[PROPOSAL]** When a person reports a message, our
safeguarding team sees that message and any messages around it that the reporter chooses to include
with the report, and nothing else of the conversation. If the person who
sent the reported message, or anyone else in the conversation, is under 18, only staff who have been
specifically vetted for child-safety work see the messages the reporter included and the original
wording of any message that was edited; other staff see the reported message and a note that further
messages are hidden because a child is involved.

**How long messages are kept.** A direct message is deleted 12 months after it was sent, for
everyone, including people under 18. A message that is the subject of a report, or that the
reporter chose to include as context, is kept with that report, under the retention that applies
to reports (Section 9).

**Who can message whom: summary.** A restricted-pending minor cannot send messages and cannot be
found as a recipient. An account under 16 can neither send nor receive direct messages, even after
guardian consent. A 16- or 17-year-old whose guardian has confirmed consent can message and be
messaged, subject to the rule below. Adults can message adults. The rules below are layers on this
summary, not exceptions to it.

**Under-16 accounts.** An account under 16 cannot send or receive direct messages, cannot use
Bants at all (reading included), and can view, join and leave Community Groups but not create
them. These limits apply even after a guardian has confirmed consent <!--internal-->(Decision Log #346)<!--/internal-->. The
account is also one of the minor accounts whose profile card shows a "Guardian contact" line with
the guardian's email (Section 7; this applies to every minor under 18, not only under-16s), for an
under-16 it is the only route by which anyone can reach the child. When
someone tries to message an under-16, they receive the same "user not found" response as for a
non-existent account, so the response does not reveal that the account exists <!--internal-->(Decision Log #351)<!--/internal-->.

**Adults cannot start a conversation with a 16 to 17-year-old.** This rule concerns 16- and
17-year-olds whose guardian consent is confirmed (the only minors who can use direct messaging at
all). If an adult tries to start a new direct message to such a minor, the attempt fails with the
same "user not found" response as a non-existent, deactivated or restricted-pending recipient, so
the answer does not reveal that a minor's account exists <!--internal-->(Decision Log #347)<!--/internal-->. We also make the
server do the same lookups for every such attempt, so the number of database queries does not
distinguish the cases.
**What this does not do:** it does not remove tiny differences in response time caused by ordinary
network and database variation. Someone able to send a very large number of repeated requests at one
target account might in principle extract a signal from that variation. We decided **not** to add
artificial delay to every message start to hide it, because that would slow every legitimate user
for a low-yield attack <!--internal-->(Decision Log #350, an accepted limitation, revisited only if counsel or a
compliance requirement demands constant-time behaviour)<!--/internal-->. The rule covers **starting** a
conversation only: an existing conversation (for example one the minor started) continues, and a
minor may message an adult. Guardian-consent gating (Section 3) still applies to a
restricted-pending minor in both directions.

### 9. How long we keep your data

**Every period below is a starting proposal <!--internal-->for counsel to confirm or revise<!--/internal-->, not final policy<!--internal-->,
per the retention-policy skeleton in Build Plan Section 8.2, refined where the product has since
made a concrete decision (Decision Log #42, #341, #344)<!--/internal-->.**

| Data type | Retention period | What triggers change |
|---|---|---|
| Active account data (profile, content, guardian-consent record while the account is active) | For as long as your account remains active | Account deletion request (see below) or guardian refusal of consent **[PROPOSAL]** |
| **Account deletion: the 30-day grace period** | Your account and content are retained for **30 days** after you request deletion, in a `pending_deletion` state during which you cannot log in | Automatic, scheduled, once the 30-day window elapses |
| **Account deletion: after the 30-day window** | Your account record is **anonymized in place**: email, phone, date of birth, and club affiliation cleared; display name replaced with "[deleted user]"; password made unusable; account marked permanently deleted. **[PROPOSAL<!--internal--> — Decision Log #375; counsel review pending<!--/internal-->]** 30 days after anonymisation the record is permanently deleted for (a) a minor's account whose guardian never approved it and (b) any account with no content; an anonymised account that still has content stays anonymised and is not purged<!--internal--> until counsel has reviewed it<!--/internal--> <!--internal-->(this replaces the earlier "no purge timer" position, Decision Log #344)<!--/internal--> | Automatic, scheduled, unless a hold applies |
| **Content you posted** (posts, comments, match results; direct messages are covered in their own row below; content a moderator has removed is covered in the rows after the messages row) | On **account** deletion: **not deleted.** Stays visible, attributed to "[deleted user]" | — |
| **A post you delete yourself** | **Permanently deleted**, with every comment, like and save others made on it <!--internal-->(Decision Log #360)<!--/internal--> | Immediate, on your request |
| **Signals that are yours alone** (follows, likes, saves, notifications, group/room/club memberships) | Removed at anonymization | Automatic, at anonymization |
| **Grassroots teams you organised** | The team survives: dormant, visible read-only, and reassignable to a new user who registers the same team name and city | Reclaim by a new registration of the same name and city |
| **Investigation hold** **[PROPOSAL<!--internal--> — Decision Log #376; counsel review pending<!--/internal-->]** | A moderation report can pause erasure. **A reported person, and the author of reported content, aged 18 or over:** paused while the report is open, then until any appeal period has ended or the appeal is decided, then for **6 months** after the matter is closed, whatever the outcome. **Under 18:** the same once a moderator has looked at the report; before that only a report raising a child-safety concern pauses erasure, and one from someone who is not signed in, or from a new or unverified account, does so only for a limited time. **The person who made the report:** paused only while the report is open or an appeal is waiting to be decided, then the ordinary deletion path, and only the report record is kept. A reporter found to have acted in bad faith is held in full for 6 months from that finding. A moderator may also place a **legal hold** on both accounts, which lasts until it is lifted. While a report pauses erasure we keep the report, the reported content and messages, and identifiers (user ID, name, email, date of birth) and clear data that is not evidence (such as the password hash). When the hold ends, the account is deleted in the ordinary way | Reported person: closure of the report or appeal, plus 6 months. Person who made the report: the decision on the report, or on an appeal that is waiting. Bad faith: 6 months from the finding. Legal hold: when it is lifted. While a report is open no maximum duration is set, apart from the limited time described here **[OPEN]** |
| **A reporter's data held in full** **[PROPOSAL<!--internal--> — counsel review pending<!--/internal-->]** | Held in full only so that records exist if the reported person takes legal action against the reporter. It is not used for any other purpose | As above |
| **Contact Us form submissions** | Name, email address, category, subject and message (and the account it came from, if you were signed in), kept to answer the enquiry. Deleted automatically 12 months after the last message in the enquiry. A message that is a safeguarding concern or a complaint may be turned into a report or case record by a moderator; it is then kept with the retention that applies to those records (see "Moderation reports and actions" below), and the 12-month deletion no longer applies to it; if that record is later deleted, the enquiry goes back to the 12-month rule. When your account is deleted, the enquiries it sent are deleted unless one was turned into such a record | 12 months after the last message in the enquiry, automatic; or the retention of the report or case record it became part of |
| **Country information** ****[v0.18 CHANGED — #368: built; "not yet built" marker removed]**** | Declared country code, derived country code, method and time are kept with the account. The IP address used for the lookup is never stored. **[OPEN: retention period.]** | To be set |
| **Guardian-consent records: separate exception** | Not deleted with the rest of your account. Separately snapshotted (the consent status, when consent was confirmed, how it was captured, and, where captured, the consent-screen version and coarse device type; not the full guardian record, the guardian's name, email and relationship to the minor are **not** retained past anonymisation: and never the raw browser string) and kept a further **6 months** after the 30-day grace period ends (**~7 months total**), so Soccernity can demonstrate valid guardian consent if challenged | Automatic, on its own separate timer |
| **Age-reclassification log** <!--internal-->(Decision Log #349)<!--/internal--> | One row per change to your under-18 / under-16 classification: account ID, which classification, before/after, your age at that moment (no date of birth). While the account is a minor account it follows the same retention as the rest of a minor's account data; once the account is promoted to adult, the ordinary adult retention rules apply | Promotion to adult |
| **Guardian record once you turn 18** | Kept, not deleted, as consent history; no longer used to restrict the account. When you later delete your account, guardian data is handled on the normal guardian-data deletion timeframe, snapshotted into the consent record above, then deleted | Account deletion |
| **Messages between users** **[PROPOSAL<!--internal--> — Decision Log #478<!--/internal-->]** | Deleted automatically **12 months after the message was sent**, for every user, including under-18s. After an account is anonymised its messages stay visible in the conversation, attributed to "[deleted user]," until they reach that age. A message that is the subject of a report, or that the reporter chose to include as context, is not deleted at 12 months: it is kept with that report, under the retention that applies to reports (see "Moderation reports and actions" below). A conversation left with no messages is deleted with its last message | 12 months after each message was sent, automatic; or the retention of the report the message is attached to |
| **Content a moderator has removed** (a post, a comment or a message) **[PROPOSAL<!--internal--> — Decision Log #483<!--/internal-->]** | Hidden from other people as soon as the moderator removes it. The item itself is not erased: it is kept, hidden, with the report it belongs to, under the retention for "Moderation reports and actions" below. A removed message is therefore not deleted at 12 months, and a removed item is not made visible again by account anonymisation. When that report is deleted, the removed item is deleted with it. If an appeal succeeds, the item is restored | Deletion of the report (see "Moderation reports and actions" below); restored if the appeal succeeds |
| **Pictures and videos of a post a moderator removed** **[PROPOSAL<!--internal--> — Decision Log #484<!--/internal-->]** | Made unavailable at once. A private copy is kept only while the removal can still be appealed, then the stored file is deleted when the removal is confirmed (the time allowed for an appeal has passed, or an appeal has been decided and the removal stands). A file kept as evidence under a hold (see "Investigation hold" above) is kept for as long as the hold lasts. The record of the file stays with the post; the file does not | Confirmation of the removal; or the end of a hold. **[OPEN: statutory reporting and evidence set-aside<!--internal-->, Part C row 37<!--/internal-->]** |
| **Pictures and videos set aside as possibly illegal imagery** **[v0.17 CHANGED — #525, #530]** | A picture or video (including a profile picture or cover photo) that a child-safety reviewer set aside as possibly illegal imagery is kept privately, away from other users, and is not deleted with the post, the account or a removal. A record of who set it aside and when is kept. | A limited period set by Soccernity from the set-aside, and longer if the law requires it. **[v0.18 CHANGED — #534: the figure is configuration and is not stated in the public text]** **[OPEN: <!--internal-->counsel,<!--/internal--> the period and any release of the file<!--internal-->, Part C row 37<!--/internal-->]** |
| Moderation reports and actions | Data tied to a concluded investigation or moderation case is held for **6–7 years**, for accountability, legal claims and pattern detection. A report is concluded when it is dismissed, or when the time allowed for an appeal has passed, or when an appeal has been decided and the decision stands; it is not concluded while it is open or while an appeal is pending. At the end of the period we delete the content the report removed first, with its stored pictures and videos, and then the report. The link between the report and any messages a reporter attached as context is deleted with the report; those messages are then deleted by the ordinary message rule above. A report is kept longer, and not deleted, while a legal hold is in place, while an active hold covers an account involved in it, when the matter has been escalated for statutory reporting, or where deleting it would break another record that depends on it. Our staff action log, which records that an action was taken and by whom (not the content), is not deleted when a report is deleted **[OPEN: retention period for that log]** | End of the retention period; or the end of a hold |
| Media you upload (photos/videos) | Tied to the lifecycle of the post or article it belongs to; stays with content that remains visible | Deleted when the parent content is deleted, or when a moderator's removal of the post is confirmed (see "Pictures and videos of a post a moderator removed" and "Pictures and videos set aside as possibly illegal imagery") |

**On account deletion specifically, stated plainly:** after the 30-day window your account is
anonymized in place (and, **[PROPOSAL]**, permanently deleted a further 30 days later
if it belonged to a minor whose guardian never approved it or has no content). The content you posted stays, under "[deleted user]," because other users'
replies, likes, and saves on it are not yours to take down. Only the signals that are yours alone
are removed. This is a deliberate design <!--internal-->(Decision Log #341)<!--/internal-->, chosen because removing a person's
identity does not require removing other people's contributions.

**Investigation hold: a genuine exception, not a technicality.** A moderation report can mean that we do not anonymize your
account when the 30-day window ends. While your account is held, it stays identifiable to moderators, because preserving evidence
takes priority over the ordinary 30-day timer, and you still cannot log in. **[PROPOSAL<!--internal--> — Decision Log #376;
counsel review pending<!--/internal-->]** If you were reported, or wrote the reported content, the hold lasts while the report
and any appeal run, then continues for 6 months. If you are under 18, it applies once a moderator has looked at the report;
before that only a child-safety concern holds your account, and only for a limited time where it comes from someone who is not
signed in or from a new or unverified account. If you made the report, the hold lasts only while the report is open or an appeal
is waiting to be decided; after that your account follows the ordinary deletion path and only the report record is kept. **A
reporter's data is held in full only where a moderator finds the report was made in bad faith, or where a legal hold is placed,
and only so that records exist if the reported person takes legal action against the reporter; it is not held for any other
purpose.** A bad-faith hold lasts 6 months from that finding; a legal hold lasts until it is lifted.

**Content a moderator removes, stated plainly.** A post, comment or message that a moderator
removes is hidden from other people at once but kept, hidden, as evidence for as long as the report
it belongs to is kept; the stored pictures and videos of a removed post are deleted when the removal
is confirmed, unless a hold applies. If the account belongs to a minor, we normally email the guardian
who has confirmed consent to say that content was removed, giving the kind of action and the time only
(Terms, Section 7.7). The removed item is deleted when its report is deleted; the stored picture or video of
a removed post is deleted earlier, when the removal is confirmed.

**Guardians and minors.** A guardian's request to delete a minor's account supersedes the
minor's own wishes. A minor cannot independently consent to keep, or delete, their own account.

**[OPEN<!--internal--> — Nigerian-counsel cross-check<!--/internal-->]** Whether Nigeria's NDPA 2023 expects an identical
retention window for consent records as the UK-GDPR-derived reasoning above has not been
separately confirmed<!--internal--> by Nigerian counsel<!--/internal--> and should not be assumed identical<!--internal--> without that review<!--/internal-->.

A minor's account that never receives guardian consent no longer remains restricted-pending
indefinitely: it is closed and enters the deletion process described above (Section 4.4).

### 10. Your rights

Depending on where you are, you have rights under **UK GDPR**, **EU GDPR**, **Nigeria's NDPA
2023** and, where they apply, United States children's-privacy rules (including a parent's right to
review a child's information). These regimes give you broadly similar rights, and Soccernity's own
stated principle <!--internal-->(Log Book Section 10.1)<!--/internal--> is to apply the stricter wherever they differ.
These include the right to:

- **Access** the personal data we hold about you.
- **Correct** inaccurate or incomplete data.
- **Request deletion** of your data, the account-deletion process described in Section 9,
  Terms of Service Section 8.
- **Object** to certain processing, and **restrict** how we use your data in certain
  circumstances.
- **Receive a copy of your data** in a portable format (data portability), where applicable.
- **Not be subject to a decision based solely on automated processing** that produces a legal or
  similarly significant effect on you, without human involvement, **[PROPOSAL<!--internal-->, for counsel to
  confirm<!--/internal-->]** Soccernity does not currently make any such automated decision about a user (the
  Leaderboard's ranking is a straightforward calculation, not an automated decision "about" a
  user in this legal sense<!--internal-->, but counsel should confirm that reading<!--/internal-->).

**For a minor's account:** these rights are the minor's own. However, a guardian's request to
delete a minor's account supersedes the minor's own wishes (Section 9). Other cases where a
minor's and guardian's wishes differ, and at what age a minor may exercise which right alone,
remain open <!--internal-->for counsel (Part C)<!--/internal-->.

**To exercise any of these rights**, contact us at **support@soccernity.com**. We respond within
**30 days**, for consistency across jurisdictions. **[PROPOSAL]** <!--internal-->Counsel should confirm this is
consistent with NDPA 2023's own requirements.<!--/internal-->

**You also have the right to complain to a data protection regulator**: in the UK, the
Information Commissioner's Office (ICO); in Nigeria, the Nigeria Data Protection Commission
(NDPC); in the EU, the data protection authority in the country where you live; and in the United
States, the Federal Trade Commission (FTC).

### 11. Security

We take reasonable technical and organisational measures to protect your data, including secure
password storage (passwords are never stored in plain text) and access controls on our
moderation and administration tools.

**[PROPOSAL — technical standard TBD]** We commit to encryption at rest, and to a breach
notification procedure that separately notifies a minor's guardian as well as the affected user.
The actual technical standard has not yet been chosen; it depends in part on the still-developing
hosting setup <!--internal-->(Decision Log #26)<!--/internal-->.

### 12. Children's privacy: summary

Soccernity is built with the expectation that a meaningful share of its users are children, not
as an edge case bolted onto an adult product <!--internal-->(Log Book Section 10.1)<!--/internal-->. Sections 3 and 4 above
describe the guardian-consent mechanism in full; this section exists only to point you to them,
because it is the single most important part of this Policy for anyone assessing whether the
product is safe for a child to use.

### 13. Third parties depicted in content you didn't create

Grassroots football photography routinely captures people, including children, who are not
Soccernity users. You may report content or behaviour that violates our Terms using the
reporting tools provided. If you believe an image or video of you or your child has been posted
without an appropriate basis, you can also email **support@soccernity.com** and we will review it.

### 14. Changes to this Policy

We may update this Policy from time to time. If a change materially affects how we process a
minor's data or the guardian-consent process, we will make reasonable efforts to notify affected
guardians, not only publish a changed date at the top of this page.

### 15. Contact us

Questions about this Policy, or requests to exercise your data rights, can be sent to
**support@soccernity.com**. **[PROPOSAL]** A Contact Us form in the app (Section 1.9)
is a further route.

---

## PART C: Open items this draft deliberately does not resolve

Restated in one place, in the same spirit as the DPIA draft's own Section 5, so nothing here is
mistaken for settled by the time this reaches counsel or gets converted into Figma/code.

| # | Item | Where it appears above | Owner |
|---|---|---|---|
| 1 | **Decision Log #4: resolved (signed off).** Scope is UK, Nigeria, US and EU; no representative required; card verification is the COPPA control. Prose applied in v0.7 **[v0.17 DISPOSITION: C — counsel signed off; applied v0.7 (Decision Log #4, #203)]** | ToS §12; PP scope note, §10 | — |
| 2 | Soccernity's legal entity name, registration, and registered address **[v0.17 DISPOSITION: D — a fact the founder supplies once the entity is re-registered; not a legal question]** | ToS & PP headers | Founder |
| 3 | **Resolved (signed off)**: lawful basis: contractual necessity + legitimate interests core, consent where required/optional, guardian consent layered. Applied in v0.7 **[v0.17 DISPOSITION: C — counsel signed off; applied v0.7]** | PP §2 | — |
| 4 | **Resolved (signed off)**: special-category data clause inserted verbatim in v0.7 **[v0.17 DISPOSITION: C — counsel signed off; applied v0.7]** | PP §2 | — |
| 5 | **Resolved**: guardian decline/withdrawal/expiry built (PR #261; Decision Log #34, #337–#340) **[v0.17 DISPOSITION: D — built, nothing left to ask (PR #261; Decision Log #34, #337-#340)]** | ToS §3.4; PP §4.4 | — |
| 6 | **Resolved in code (Decision Log #348)**: consent audit trail now also records screen version and coarse device type; counsel to confirm it is sufficient for UK GDPR Art. 7(1) (see row 17) **[v0.17 DISPOSITION: A — counsel to confirm the consent audit trail is sufficient for UK GDPR Art. 7(1); built under Decision Log #348]** | PP §4.2 | Counsel |
| 7 | **Resolved**: two-stage 72h+72h expiry, then the ordinary deletion process (PR #261) **[v0.17 DISPOSITION: D — built (PR #261); no open question]** | ToS §3.4; PP §4.4, §9 | — |
| 8 | Non-user reporting: removed from the public ToS/PP per counsel; whether a route is built is a product matter **[v0.17 DISPOSITION: D — product housekeeping; whether and how a non-user route exists is a product matter (see row 35)]** | ToS §7.4; PP §13 | Product |
| 9 | Cross-border data-location/transfer assessment for Postmark/S3/Sentry/Render/Neon/Upstash **[v0.17 DISPOSITION: A — cross-border transfer assessment for the named processors]** | PP §5 | Counsel |
| 10 | Whether Leaderboard's real-names-for-minors decision needs its own dedicated safeguarding review before launch **[v0.17 DISPOSITION: A — whether showing minors' real names on the Leaderboard needs its own safeguarding review (the decision itself is the founder's, Decision Log #45; counsel's view not recorded)]** | PP §7 | Founder + counsel |
| 11 | Encryption-at-rest and breach-notification commitments, including guardian notification **[v0.17 DISPOSITION: A — encryption-at-rest and breach-notification commitments, including guardian notification]** | PP §11 | Counsel |
| 12 | Who exercises a minor's data-subject rights, and how a minor/guardian disagreement is handled **[v0.17 DISPOSITION: A — who exercises a minor's data-subject rights and how a minor/guardian disagreement is handled]** | PP §10 | Counsel |
| 13 | **Resolved (signed off)**: England & Wales, exclusive jurisdiction, savings clause; applied in v0.7 **[v0.17 DISPOSITION: C — counsel signed off; applied v0.7]** | ToS §12 | — |
| 14 | NDPA 2023 cross-check on the 6-month consent-record retention window (UK-GDPR-derived reasoning, not yet confirmed for Nigeria) **[v0.17 DISPOSITION: A — Nigerian counsel to cross-check the 6-month consent-record retention window against the NDPA 2023]** | PP §9 | Nigerian counsel |
| 15 | Cookie/local-storage audit for the actual web application **[v0.17 DISPOSITION: D — an engineering audit of what the web app stores must exist before counsel can read PP section 6; none is recorded (the web token model changed to an in-memory access token plus an httpOnly refresh cookie, B-246; PP 6 now says so, v0.18). Listed under 'unclear' in the report]** | PP §6 | `backend-api`/frontend + counsel |
| 16 | **Built (PR #272, Decision Log #346)**: under-16 tier. The under-16 recipient refusal is now the indistinguishable 404 (Decision Log #351, live). Guardian contact now shows for **every minor (under 18)**, not only under-16s (v0.8): see row 32; the genuine under-16 rules are unchanged **[v0.17 DISPOSITION: D — built (PR #272, Decision Log #346, #351); the guardian-contact part is row 32]** | ToS §3.5(a), (c); PP §8 | Counsel |
| 17 | **Built (PR #274, Decision Log #348)**: consent-screen version (a manually bumped label, tripwire-checked) + coarse device type. Counsel to confirm sufficiency **[v0.17 DISPOSITION: A — counsel to confirm the consent-screen version and device type are sufficient evidence; built under Decision Log #348]** | PP §4.2 | Counsel |
| 18 | **Built (PRs #273/#276/#280, Decision Log #347/#350)**: adult cannot start a DM with a minor; enumeration-safe; timing jitter accepted (#350) **[v0.18 DISPOSITION: B — the timing limit was accepted by the founder (Decision Log #350); counsel confirmation is not requested (#534)]** | ToS §3.5(b); PP §8 | Counsel to confirm the accepted limitation |
| 19 | **Resolved (signed off)**: see row 4 **[v0.17 DISPOSITION: C — counsel signed off; see row 4]** | PP §2 | — |
| 20 | Cross-border transfer assessment (standalone restatement of row 9) **[v0.17 DISPOSITION: A — restates row 9]** | PP §5 | Counsel |
| 21 | Encryption-at-rest and breach-notification technical standard (restates row 11) **[v0.17 DISPOSITION: A — restates row 11]** | PP §11 | Founder + `backend-api` + counsel |
| 22 | **Resolved and built (Decision Log #362, merged):** the full date of birth is used (not an age band) and is encrypted at rest, not hashed (comment 26). The earlier "backend build pending" note is stale and removed. New v0.8 use of the decrypted DOB: the guardian consent page's request summary (Decision Log #372; **now built**: `GET /auth/guardian-consent/request-summary`, shown on the guardian confirm page; it returns the minor's name and full date of birth to the holder of the single-use link): needs counsel's view on proportionality **[v0.18 DISPOSITION: A — built (Decision Log #362, #372); whether showing a minor's full date of birth to the holder of the guardian's single-use link is proportionate is a legal question; counsel's view is not recorded (#534)]** | PP §1.1, §4.2 | Counsel |
| 23 | Investigation hold has no maximum duration **while a report is open** (Decision Log #345 gives visibility only). v0.8 adds a post-closure period (Decision Log #376, see rows 39 and 40) **[v0.17 DISPOSITION: A — no maximum duration for an open investigation hold (Decision Log #345, #376); founder and counsel]** **2026-12-31:** ToS §8.4 and PP §9 are reworded to match the built hold (Decision Log #1057): an under-18 who is reported is held only once a moderator has looked at the report, or for a child-safety concern (for a limited time where the reporter is signed out, new or unverified); a reporter is held only while the report is open or an appeal is pending. Counsel has not seen this wording. | PP §9 | Founder + counsel |
| 24 | **Age-reclassification (Decision Log #349)**: accepted ~24h misclassification window; reliance on unverified date of birth; younger-direction corrections re-apply restrictions with no notice **[v0.17 DISPOSITION: A — accepted ~24h misclassification window and reliance on an unverified date of birth (Decision Log #349)]** | ToS §3.6; PP §4.5 | Counsel |
| 25 | **Resolved (Decision Log #351, live in `messaging.service.ts`)**: under-16 recipient refusal is the same 404 as other blocked paths **[v0.17 DISPOSITION: D — built (Decision Log #351); no open question]** | PP §8 | — |
| 26 | Guardian authority at 18: v0.2's "a guardian's request to delete a minor's account supersedes the minor's own wishes" (ToS §8.5, PP §9, counsel-approved) is silent on accounts that have since turned 18; also no retention period for the age-reclassification log, and whether the guardian's details should be minimised after 18 **[v0.17 DISPOSITION: A — guardian authority at 18, retention of the age-reclassification log and minimisation of guardian details after 18]** | ToS §8.5; PP §9 | Counsel |
| 27 | v0.2's restricted-pending wording ("messaged by or send messages to unverified accounts", ToS §3.2 / PP §3, counsel-approved) is looser than the code, which blocks sending and hides the account as a recipient. Left unchanged, flagged **[v0.17 DISPOSITION: A — counsel-approved v0.2 wording is looser than the code; left unchanged and flagged]** | ToS §3.2; PP §3 | Counsel |
| 28 | **Resolved (signed off)**: no EU or other representative required **[v0.17 DISPOSITION: C — counsel signed off; no representative required]** | ToS §12; PP scope note | — |
| 29 | **Resolved (signed off)**: card verification (PRs #297/#298) is the stated COPPA control; no further step unless a regulator requires one **[v0.17 DISPOSITION: C — counsel signed off; card verification is the stated COPPA control (PRs #297/#298)]** | ToS §3.7, §12; PP §4.6 | — |
| 30 | **Superseded**: operational items moved to row 36 **[v0.17 DISPOSITION: D — superseded by row 36]** | — | — |
| 31 | **Resolved (signed off)**: the blanket "we comply with all applicable laws" sentence stays removed; replacement scope wording applied in v0.7 **[v0.17 DISPOSITION: C — counsel signed off; applied v0.7]** | ToS §12; PP scope note | — |
| 32 | **Guardian contact for every minor (under 18). Backend built (Decision Log #363); the web UI now renders it** on the other-user profile page (`OtherProfilePage`, FC5), so the audit's "no consumer" finding (`GET /users/:id/public-profile` had no consumer: audit section 5 item 14). **Founder states counsel agrees** to showing it for all minors; counsel review of the final wording is pending, as is whether already-confirmed (v1) guardians need notifying. v0.8 corrects the ToS/PP wording, which said under-16, to match the code and the guardian screen ("under 18"). The consent screen version was bumped to v2 for this disclosure **[v0.17 DISPOSITION: A+B — founder decided guardian contact for every minor (Decision Log #363) and states counsel agrees (counsel's view not recorded); counsel review of the final wording and of whether already-confirmed v1 guardians must be notified is pending]** | ToS §3.5(c); PP §1.2, §7, §8 | Founder + counsel |
| 33 | **Usernames are built but optional (Decision Log #364); v0.8 makes them required before a profile is complete (Decision Log #369, not yet built).** The username-first public-name convention is in code (`publicName`). Not built: the incomplete-profile placeholder and gate, required-at-Create-Profile, and username moderation (reserved words, impersonation, profanity, cooldown, released-handle holding, admin revoke). Create Profile has no code **[v0.18 DISPOSITION: D — built (usernames required, rules and revoke, W3/W4, #626); the row's "not yet built" text is superseded, kept as history (#534)]** | ToS §4.4, §9.1; PP §1.1, §1.5, §7 | Founder + `backend-api` |
| 34 | **Built (Decision Log #365), the user-initiated guardian-email change now exists and matches ToS §3.3 / PP §4.3; counsel to confirm the wording against the shipped behaviour (below).** Original note: **User-initiated guardian-email change is not built.** No endpoint lets the minor change the guardian's email while consent is pending (the restart behaviour of Decision Log #60 has no code). As built: `POST /auth/guardian-consent/change-guardian-email`, available only while consent is *pending*; it restarts the request against the new address and the old link stops working. It is refused once consent is confirmed or declined. Also built in the same change: the new request requires the guardian's **name and relationship** (re-captured, since the new address may be a different person); the **previous guardian address is emailed** that the request was withdrawn (plain functional copy, not counsel-reviewed); a minor cannot list their **own** email as the guardian email (at registration or on change); and a **per-minor cap of 5 successful changes per 24h** applies. Counsel to review the withdrawn-notice wording **[v0.17 DISPOSITION: A+D — built (Decision Log #365); counsel to confirm the wording against the shipped behaviour]** | ToS §3.3; PP §4.3 | Founder + counsel |
| 35 | A public (logged-out) report page now exists in the app (`/report`, `POST /reports/public`). Counsel removed non-user-reporting framing from the ToS, so §7.4 still does not describe it, counsel/product to confirm that is intended **[v0.18 DISPOSITION: D — whether the Terms mention the public report page is a product choice (#534)]** | ToS §7.4; PP §13 | Product + counsel |
| 36 | Card step is built but **not live** (no payment-provider keys); the 50-cent figure is configurable but hardcoded in this copy; PCI-DSS self-assessment is an operational follow-up (carried from former row 30) **[v0.17 DISPOSITION: D — operational: payment-provider keys, the 50-cent figure and PCI-DSS self-assessment are the founder's launch-gate steps]** | ToS §3.7; PP §4.6 | Founder |
| 37 | **Rewritten in v0.17 (Decision Log #524 to #530).** **Decided by the founder, not counsel:** user uploads go live at launch with `MEDIA_UPLOADS_ENABLED` as the off switch and **no counsel gate** (#524); counsel's list below is **non-blocking**. The founder accepts launching before hash-matching exists as **his own risk, not a view of counsel** (#524, #529), and will not register with NCMEC's CyberTipline or the UK body before uploads go on (#529). **Built:** the automatic check (Amazon Rekognition, video sampled into frames) then report-and-review (#430 item 1); and the suspected-illegal-imagery path (PRs #800, #803, #806, #807, Decision Log #525, #530): a child-safety-vetted administrator sets a file aside, it is rejected with the generic rejection, kept privately (365 days by default, past account deletion), and any filing with a receiving body is recorded by hand outside the platform; profile pictures and covers are included; the protection is of the file only and does not stop a person deleting their picture or account. **Not built, and this draft says nothing about it:** hash-matching or any other detection of known abuse imagery. **For counsel, non-blocking, counsel's view on all of it not recorded:** (a) whether the law requires proactive detection; (b) which online-safety and abuse-imagery duties apply in each country; (c) the receiving bodies and any deadlines (all pending counsel in the code, no addresses); (d) evidence retention beyond 365 days and any release of the file; (e) platform duties to children; (f) whether the plain wording shown to the person whose file was removed (the generic rejection) is acceptable. **Original v0.8 text, kept as history:** **New in v0.8: image-check processor and CSAM obligations.** Amazon Rekognition as a new processor for avatar/cover-photo checks (EU/UK region where available); cross-border assessment; whether hash-matching against known child sexual abuse material is available on the storage provider (Cloudflare R2 coverage unconfirmed) and what statutory duties attach to hosting images of minors. Not built. Counsel status: **pending** **[v0.17 DISPOSITION: A+B — B: uploads go live at launch with no counsel gate, off switch MEDIA_UPLOADS_ENABLED, founder accepts launching before hash-matching as his own risk (Decision Log #524, #529, #530); the imagery path is built (#525). A: the duties question below, non-blocking]** | PP §5, §1.3; ToS §6.2 | Counsel |
| 38 | **New in v0.8: IP address processed transiently at registration** (country lookup against a local GeoLite2 database; never stored; no third party). Wording, lawful basis and whether "transient, in memory" is enough for the disclosure. VPN/Tor limitation stated. Not built. Counsel status: **pending** **[v0.17 DISPOSITION: A — IP address processed transiently at registration; wording, lawful basis and whether 'transient, in memory' is enough]** | PP §1.7, §1.8; ToS §3.7 | Counsel |
| 39 | **New in v0.8: a reporter's data held in full** (only where bad faith is found, or under a legal hold) so records exist if the reported person takes legal action. Narrow-purpose wording is exactly as the founder specified; whether it is lawful and proportionate is for counsel. Not built. Counsel status: **pending** **[v0.17 DISPOSITION: A — a reporter's data held in full under bad faith or a legal hold; whether it is lawful and proportionate]** **2026-12-31:** now built (bad-faith and legal holds). | ToS §8.4; PP §9 | Counsel |
| 40 | **New in v0.8: purge rule and anonymised-row retention.** Purge of anonymised rows of never-approved minors and no-content accounts after 30 days; content-bearing anonymised accounts stay until counsel reviews them (supersedes the "no purge timer" decision, Decision Log #344). Also: the 6-month post-closure hold and the appeal window length are not counsel-sourced; tension with the 6–7 year moderation-case retention [v0.15 replaced that line; v0.16 restores it, see row 52]. Not built. Counsel status: **pending** **[v0.17 DISPOSITION: A+B — founder decided the purge rule and the post-closure hold (Decision Log #375, #376); counsel to review the retention and the appeal-window length (not counsel-sourced)]** | ToS §8.3; PP §9 | Counsel |
| 41 | **New in v0.8: social sign-in.** Google and Facebook sign-in (name and email from the provider; no DOB; Facebook accounts without an email need a fallback); each provider's role and transfer position. Apple removed from scope. Not built. Counsel status: **pending** **[v0.18 DISPOSITION: D — social sign-in was removed completely (Decision Log #479, #534); the PP and ToS wording is fixed in v0.18; row kept as history]** | ToS §4.3; PP §1.9, §5 | Counsel |
| 42 | **New in v0.8: Contact Us form retention.** Name, email, category, message are collected; retention is **12 months from the last message in the enquiry, then automatic deletion**, with a moderator able to turn a safeguarding concern or complaint into a report or case record that follows that record's retention instead (Decision Log #440, **the founder's decision, not counsel's**; v0.9 wording, tagged with the pending-legal-review tag (removed in v0.20)). Counsel has not reviewed the 12-month figure or the escalation wording. [v0.16: the form, the 12-month deletion job and the escalation action are now built (PR #552 and later, Contact Us module on `main`); the text in PP §1.9 and §9 is brought up to the built feature and no longer marked "not yet built". The 12-month figure and escalation wording are still the founder's and still unreviewed by counsel.] Counsel status: **pending** **[v0.17 DISPOSITION: B — founder decided 12 months from the last message (Decision Log #440, #444, #460); not a counsel question]** | PP §1.9, §9 | Temi + counsel |
| 43 | **New in v0.8: avatar, cover photo, bio and country visible to other users including minors.** Includes minors seeing other minors' profiles. Not built. Counsel status: **pending** **[v0.17 DISPOSITION: A — avatar, cover photo, bio and country visible to other users including minors; counsel pending]** | ToS §9.1; PP §1.3, §7 | Founder + counsel |
| 44 | **New in v0.8: other new processing:** authenticator-app two-factor authentication (what is stored), email to the minor on guardian approval, mandatory email verification for every user, and the guardian consent page's request summary (returns the minor's name and DOB to an unauthenticated token holder). Not built. Counsel status: **pending** **[v0.17 DISPOSITION: A+D — built; counsel to read what is stored for two-factor, the guardian page's request summary and the approval email (the 56 admin two-factor strings were cleared by the founder, Decision Log #531)]** | PP §1.9, §4.2 | Counsel |
| 45 | **New in v0.10, Contact Us form notice (screen copy).** The short notice under the form says who reads the message (our support team), that it is kept 12 months after the last message in the enquiry and then deleted, that a safeguarding concern or complaint may be kept longer as part of a report or case record, and links to the Privacy Policy. Wording is in the block below the table. Same 12-month figure and escalation wording as row 42, so the same counsel questions apply. No reply or reply time is promised because none is decided. [v0.16: the form is built.] Counsel status: **pending** **[v0.17 DISPOSITION: B — founder's wording and the 12-month figure (Decision Log #440, #460); not a counsel question]** | Contact Us form (screen copy); PP §1.9, §9 | Temi + counsel |
| 46 | **New in v0.13, direct-message retention (Decision Log #478, the founder's decision, not counsel's).** A direct message is deleted 12 months after it was sent, for everyone including minors; a message that is the subject of a report, or was chosen by the reporter as context, is kept with that report. Replaces the v0.12 "retained, rolling window proposed" wording. As built in the back end (the daily retention job): the 12 months is configurable; the edited original text goes with the message; a message deleted for everyone is deleted like any other; a conversation emptied by the job is deleted. **Counsel questions:** (a) [v0.15 check: since Decision Log #482 (PR #711) the job does pause for an active **legal** hold on the sender or any other participant of the conversation, but still not for a bad-faith or report-derived hold; this draft's section 8 and 9 messages text does not say so] the job originally protected only a message a report points at or that a reporter attached as context, whereas §9 says that during a hold "we keep the report, the reported content and messages", decide whether messages of a held account must also be kept; (b) a thread is one shared record, so deletion removes it for **both** participants, including a person who has not deleted their account; (c) 12 months against the moderation-case retention [v0.16: the counsel-approved 6–7 years again, Decision Log #490, row 52], for a message that becomes evidence only after the 12 months have passed (it is already gone); (d) the post-anonymisation purge (Decision Log #375) treats a remaining message as content that keeps an anonymised account row alive, so after 12 months an account that only had old messages becomes purgeable. Counsel status: **pending** **[v0.17 DISPOSITION: B — founder decided direct messages are deleted 12 months after sending, with legal-hold and report exceptions (Decision Log #478, #482); counsel's view not recorded]** | ToS §8.3; PP §8, §9 | Temi + counsel |
| 47 | **New in v0.13, what the safeguarding team sees when a message is reported (Decision Log #477).** The reporter may attach up to 10 messages before and 10 after the reported one (20 in all, from the same conversation, visible to the reporter); staff see the reported message, the chosen ones, the sender's public name, the time, and, for an edited message, the **original text as well as the current text**, and a message the sender deleted for everyone is still shown to staff as reported. Nothing else of the conversation is shown. The reporter's own messages can be attached, so a reporter discloses their own messages too. Filing a report notifies nobody. **Counsel questions:** (a) the existing PP §8 sentence says messages are visible "to Soccernity's moderation staff where a report is made", which is wider than the new sentence, left unchanged, flagged; (b) whether the original text of an edited message and the text of a message deleted for everyone must be disclosed to the reported person or the other participants; (c) a child may be reporting and attaching messages from a thread with an adult. The report dialog step that lets the reporter choose context is not built (Figma only), so the disclosure is `[PROPOSAL, not yet built]`. Counsel status: **pending** **[v0.17 DISPOSITION: B — founder decided what staff see when a message is reported (Decision Log #477, #486); counsel's view not recorded]** | PP §8, §1.6 | Counsel |
| 48 | **New in v0.13, read-only check: are messages "private", "secure" or "encrypted"?** Messages are **not end-to-end encrypted**; the server stores the text. The draft does not call messages private, secure or encrypted anywhere, so no clause was changed (a clause saying so would be inaccurate). The only related commitments are PP §11 ("we commit to encryption at rest", itself `[PROPOSAL -- technical standard TBD]`, depending on the hosting setup) and the DPIA's "private messaging" / "private communications" labels, which describe a direct, non-public channel and not a confidentiality guarantee. Counsel to decide whether the policy should state affirmatively that messages are readable by Soccernity's systems and (when reported) its staff, and whether PP §11's at-rest commitment is true of the message table. Full list of places checked: `docs/legal-copy-v0.13-report.md`. Counsel status: **pending** **[v0.17 DISPOSITION: D — read-only check; no clause changed]** | PP §8, §11 | Counsel |
| 49 | **New in v0.14, a removed post, comment or message is hidden and kept as evidence (Decision Log #483, the founder's decision, not counsel's).** Others see a notice (comment, message) or nothing (post); the author of a post sees a removal notice; the item stays, hidden, with the report; an overturned appeal restores it. Back end built (PR #714); the notices are Figma only (PR #715). **Where the wording is ahead of, or differs from, the build, counsel and product to decide:** (a) the item is kept "for as long as the report is kept", but the code has no job that ties the two: a removed post or comment is only soft-hidden, and the author can still **delete their own removed post**, which erases the evidence the removal rests on; (b) the data export still includes a person's own removed items with full text; (c) account anonymisation leaves removed posts and comments in place, hidden; (d) removing an item does not revoke engagement points or contest effects already earned; (e) [v0.16: report retention is the counsel-approved 6–7 years after closure (Decision Log #490), and the deletion job is built (PR #725, figures changed by PR #735); see row 52.] Counsel status: **pending** **[v0.17 DISPOSITION: B — founder decided soft removal of content (Decision Log #483); counsel's view not recorded]** | ToS §7.5; PP §9 | Temi + counsel |
| 50 | **New in v0.14, the stored files of a removed post (Decision Log #484, the founder's decision, not counsel's).** Public copy withdrawn at once; a private copy kept while an appeal is possible; the file deleted when the removal is confirmed, unless a hold keeps it. Back end built (PR #716). **Counsel questions:** (a) "at once" is the post being hidden straight away by the database read gate; the public file itself is withdrawn in the background right after the removal is recorded, and a repair job re-checks every 5 minutes, so a failed first attempt can leave the file reachable for a few minutes, and a file approved while its post is already removed is withdrawn on that next pass; (b) "confirmed" means the appeal window lapsed (30 days by default, not counsel-sourced, Part C row 40) or an appeal was upheld, the draft deliberately states no figure; (c) deleting the file when a removal is confirmed may destroy material that statutory reporting would need, so it stays inside the open CSAM and statutory-reporting question (row 37 and build-register B-206); the later evidence set-aside, once counsel decides it, overrides deletion for that file; (d) the only hold that keeps a file today is an active legal or bad-faith hold on the uploader, or another report on the same post that is not yet closed. Counsel status: **pending** **[v0.17 DISPOSITION: A+B — founder decided the stored-file rule (Decision Log #484); counsel questions (a) to (c) in the row remain]** | ToS §7.6; PP §9 | Counsel |
| 51 | **New in v0.14, check: the guardian is told when content is removed (build-register B-279, Decision Log #456; email already built, PR #590).** The email goes to a minor's **confirmed** guardian after the removal is recorded, says only the kind of action and the time, never the reason, a report, a reporter or the content. **Checked against the draft: nothing contradicted it.** The draft says only that both the reporter and the reported person are told the outcome (ToS §7.2), and that breach notices go to a guardian (PP §11), neither conflicts. **Counsel questions:** (a) the sentence says "normally" on purpose: a child-safeguarding admin can switch these emails off for one minor's account (Decision Log #458, deliberately without any trace the minor or guardian can see), and at most one email per kind per account is sent an hour, decide whether the policy should say more about the exception, or nothing; (b) no hold ever notifies a guardian (Decision Log #459), not stated in the draft, consistent with it; (c) nothing tells a **pending or declined** guardian, who has no standing; (d) the email's own wording is the founder's, not counsel's. Counsel status: **pending** **[v0.17 DISPOSITION: D — read-only check; nothing contradicted the draft]** | ToS §7.7; PP §9 | Counsel |
| 52 | **Changed in v0.16, report retention (Decision Log #490, the founder's decision, not counsel's).** The "Moderation reports and actions" row of Privacy Policy section 9 says again what counsel approved: data tied to a concluded investigation or moderation case is held for **6–7 years** (resolved decision 10 in the v0.7 changelog; copied word for word from v0.14). v0.15 had replaced it with 12 months and 6 years; that is withdrawn. The built job (PR #725, figures changed by PR #735) applies 6 years after a report closes and 7 years where the report is flagged as concerning a minor, and both are configuration; the text says the range and not the split. Around the restored sentence the row keeps, as separate tagged sentences, what v0.15 said and is still true: when a report is concluded, that the content a report removed is deleted first and then the report, that the staff action log is not deleted with a report, and the reasons a report is kept longer (a legal hold, an active hold on an account involved, escalation for statutory reporting, a dependent record). **Not carried over from v0.15 because it was wrong:** the messages a reporter attached as context are not deleted with the report, only the link to them is; the messages stay until the ordinary 12-month message rule deletes them (row 46). **Two open points that are about the added detail, not about the range:** (a) a report is kept with no end date while it is escalated for statutory reporting (row 37 / B-206), under a legal hold or while an active hold covers an account involved in it, decide whether those need a long-stop; (b) the staff action log has no retention period decided (marked `[OPEN]` in section 9). Counsel status: **the 6–7 year range is already approved; the tagged detail is pending** **[v0.17 DISPOSITION: C+B — the 6-7 year range is the counsel-approved figure (v0.7 resolved decision 10); #490 restored it]** | ToS §7.5; PP §9 | Temi + counsel |
| 53 | **New in v0.15, updated in v0.16, suspension, its emails and appeals (Decision Log #485 and #492, the founder's decisions, not counsel's).** Recording the suspension action on a report suspends the account in the same step (PR #722); the person is emailed at once for every suspension with a short reason from a fixed list and how to appeal, and again on reinstatement. **Deliberately not stated:** how long a suspension lasts; the length of the appeal period; that engagement points are revoked at suspension and not restored on reinstatement; that the reason for a child-safety report, or any other reason that does not fit a heading, is given only as "breaching our community rules"; any guardian notice for a hold (Decision Log #459). **Guardian notice check (Decision Log #456, #458, #459):** Terms 7.8 says the confirmed guardian of a minor is "normally" emailed that the account was suspended or reinstated, kind of action and time only, the same word as Terms 7.7, because a child-safeguarding admin can switch these emails off for one account without any trace the minor or guardian can see (#458); the draft says nothing about that exception, and nothing about holds. **Resolved in v0.16:** Terms 7.3 no longer says an appeal is "always" reviewed by a different member of staff; it separates an appeal against a decision recorded on a report (a staff member who did not take or record it) from an appeal against a suspension made from the user page (a moderator), which is what Decision Log #485 (f) and #492 decided. The Contact Us description in Terms 13 and Privacy Policy 1.9 is brought up to the built page. **Status of the appeal route (checked on `main`):** the server accepts the seventh Contact Us category "Appeal a suspension" (PR #732) and a staff member can record an appeal for a suspended person through the server, and the staff member who records it may not decide it (PR #731); the category is not yet on the Contact Us form in the app and the Admin Console screen for recording an appeal is not yet built, so Terms 7.9 stays `[PROPOSAL, not yet built]`. **Counsel questions:** (a) the suspension email goes to the account's own address, which for a minor is the child's address; (b) an appeal made through the Contact Us page is first stored as an enquiry (12-month retention, rows 42 and 45) and, for a report suspension, becomes part of the report. Counsel status: **pending** **[v0.17 DISPOSITION: A+B — founder decided suspension, emails and appeals (Decision Log #485, #492); counsel to read the email wording and the appeal route]** | ToS §7.3, §7.8, §7.9, §13; PP §1.6, §1.9 | Temi + counsel |
| 54 | **New in v0.15, who sees a reported message and its context (Decision Log #477 amended by #486; built, PRs #685, #721 and the web and admin context step).** A reporter can attach a limited number of messages before and after the reported one (the number, 10 and 10, is in code and is not stated in the public text). Where the reported sender or any participant is under 18, only child-safety-vetted staff see the attached messages and the original text of an edited message; other staff see the reported message plus the line "Context hidden: this involves a child". **Counsel questions:** (a) "under 18" is read from the stored age flag at the time staff open the report, not at the time of the message; (b) the in-app sentence a reporter sees when attaching messages ("Our safeguarding team will see the messages you choose, and the message you are reporting.") does not mention the vetted-staff rule; (c) a message deleted for everyone and a removed message follow the same rule (not stated by the founder); (d) whether the other person in the chat or the reported person should be told that messages were attached, nobody is told today and the draft does not say so. Counsel status: **pending** **[v0.17 DISPOSITION: B — founder decided who sees a reported message's context (Decision Log #477, #486); counsel's view not recorded]** | ToS §7.10; PP §8 | Counsel |

### v0.17 disposition of items and in-text markers

Legend: **A** open for counsel; **B** decided by the founder (the Decision Log number is named, and "counsel's view not recorded" where that is true); **C** resolved, counsel signed off; **D** founder or engineering housekeeping. A row can be both B and A. Every Part C row above carries its letter at the end of its first cell. Counts: A 17, A+B 6, A+D 2, B 7, C 8, C+B 1, D 13. **The founder's instruction (2026-11-17): counsel gets one list, containing only the A items; nothing here is approved.**

**In-text markers** (the `[PROPOSAL, not yet built ...]` and `[OPEN ...]` brackets in the Terms and Privacy Policy). They were **left as written**; this table says what each now is. Where the marker text is out of date it is listed so the founder can decide, not changed here.

| Marker (where) | Letter | State |
|---|---|---|
| `[PROPOSAL — Decision Log #371]` avatar, cover and bio visible to others; automatic image check (ToS 6.2, PP 1.3, PP 5) | D | Built (the check, B-036; post media, PR #474). **[v0.18: marker removed.]** Counsel's open question is row 37 and row 43. |
| `[PROPOSAL — Decision Log #368/#369/#370/#372/#373]` country lookup, required username, write block, request summary, approval email (PP 1.2 to 1.8, 4.2) | D | Built (W1 to W4). **[v0.18: markers removed except the open counsel brackets.]** counsel's questions are rows 22, 38 and 44. |
| `[PROPOSAL — #375]` purge of anonymised rows and `[PROPOSAL — #376]` investigation hold (ToS 8.3, 8.4; PP 9) | B | Built (B-043, B-044); founder's decisions. Counsel's questions are rows 23, 39 and 40. |
| `[PROPOSAL — #478]` message retention; `[PROPOSAL — #483/#484]` soft removal and stored files (ToS 7, PP 9) | B | Built (B-287, B-289, B-290); founder's decisions, counsel's view not recorded. Counsel question: row 50(a) to (c). |
| `[PROPOSAL, not yet built ...]` ToS 7.9 appeals and 7.5 notices | D | **[v0.18: 7.9 marker removed (PRs #739, #740).]** 7.5: partly built; unverified, left. |
| ToS 7.3 "being built into the Admin Console and is not yet fully live" | D | **[v0.18: fixed, admin screens built.]** |
| PP 1.9 and PP 5 Google and Facebook sign-in; PP 5 "Not yet live" paragraph; Part C row 41 | D | **[v0.18: fixed — social sign-in removed (#479, #534).]** |
| PP 1.9 two-factor `[PROPOSAL]` | D | **[v0.18: marker removed.]** Built; the stored data is row 44's question. |
| PP 6 cookies and local storage | D | **[v0.18: PP 6 rewritten to the httpOnly cookie token model (B-246).]** An engineering audit is row 15; none is recorded. |
| `[OPEN: counsel ...]` on Amazon Rekognition (PP 5) and on the set-aside row (PP 9) | A | Kept open: row 37. |

### Questions for counsel (v0.17, the one list)

Only the A items. None of them blocks launch (Decision Log #524, #532). Counsel has not reviewed v0.16 or v0.17.

- **Row 6:** counsel to confirm the consent audit trail is sufficient for UK GDPR Art. 7(1); built under Decision Log #348.
- **Row 9:** cross-border transfer assessment for the named processors.
- **Row 10:** whether showing minors' real names on the Leaderboard needs its own safeguarding review (the decision itself is the founder's, Decision Log #45; counsel's view not recorded).
- **Row 11:** encryption-at-rest and breach-notification commitments, including guardian notification.
- **Row 12:** who exercises a minor's data-subject rights and how a minor/guardian disagreement is handled.
- **Row 14:** Nigerian counsel to cross-check the 6-month consent-record retention window against the NDPA 2023.
- **Row 17:** counsel to confirm the consent-screen version and device type are sufficient evidence; built under Decision Log #348.
- **Row 18:** founder accepted the timing jitter (Decision Log #350); counsel to confirm the accepted limitation.
- **Row 20:** restates row 9.
- **Row 21:** restates row 11.
- **Row 23:** no maximum duration for an open investigation hold (Decision Log #345, #376); founder and counsel.
- **Row 24:** accepted ~24h misclassification window and reliance on an unverified date of birth (Decision Log #349).
- **Row 26:** guardian authority at 18, retention of the age-reclassification log and minimisation of guardian details after 18.
- **Row 27:** counsel-approved v0.2 wording is looser than the code; left unchanged and flagged.
- **Row 32:** founder decided guardian contact for every minor (Decision Log #363) and states counsel agrees (counsel's view not recorded); counsel review of the final wording and of whether already-confirmed v1 guardians must be notified is pending.
- **Row 34:** built (Decision Log #365); counsel to confirm the wording against the shipped behaviour.
- **Row 35:** the public report page exists but ToS 7.4 does not describe it; counsel and product to confirm that is intended (the founder may read this as product only; listed under 'unclear').
- **Row 37:** B: uploads go live at launch with no counsel gate, off switch MEDIA_UPLOADS_ENABLED, founder accepts launching before hash-matching as his own risk (Decision Log #524, #529, #530); the imagery path is built (#525). A: the duties question below, non-blocking.
- **Row 38:** IP address processed transiently at registration; wording, lawful basis and whether 'transient, in memory' is enough.
- **Row 39:** a reporter's data held in full under bad faith or a legal hold; whether it is lawful and proportionate.
- **Row 40:** founder decided the purge rule and the post-closure hold (Decision Log #375, #376); counsel to review the retention and the appeal-window length (not counsel-sourced).
- **Row 43:** avatar, cover photo, bio and country visible to other users including minors; counsel pending.
- **Row 44:** built; counsel to read what is stored for two-factor, the guardian page's request summary and the approval email (the 56 admin two-factor strings were cleared by the founder, Decision Log #531).
- **Row 50:** founder decided the stored-file rule (Decision Log #484); counsel questions (a) to (c) in the row remain.
- **Row 53:** founder decided suspension, emails and appeals (Decision Log #485, #492); counsel to read the email wording and the appeal route.

The plain wording shown to the person whose file was removed (the generic rejection, nothing about illegal imagery) and the retention-reason sentence for set-aside files (the 365-day figure is no longer stated in the public text, v0.18) are wording questions inside row 37 and are repeated in "Open for counsel (added v0.12)" below.

### Screen copy -- Contact Us form notice

In-app wording for the notice that appears directly under the Contact Us form. It is not part of the Terms or the Privacy Policy and is not rendered on `/terms` or `/privacy`. Link target: the Privacy Policy page (`/privacy`).

> Our support team reads the messages sent through this form. We keep your message for 12 months after the last message in the enquiry and then delete it automatically; if it raises a safeguarding concern or a complaint, it may be kept for longer as part of a report or case record. See our [Privacy Policy](/privacy).

Notes for counsel: (1) 12 months is the only figure, and it is the founder's decision (Decision Log #440), not counsel's. (2) The notice does not say a reply will be sent or when; no response commitment is decided. (3) The "may be kept for longer" sentence relies on the escalation action, which is built (v0.16 check; row 42).

### Open for counsel (added v0.12)

Suggestions only. Nothing below is in the Terms or Privacy Policy text, and nothing is approved.

1. **ToS §3.2, the sentence "Registration cannot be completed until the guardian approves"** **[v0.17 DISPOSITION: D — housekeeping the founder may keep or drop; not a counsel question]** (housekeeping, not a blocker). §3.1 and Privacy Policy §3 say the minor's account is created at the Register step, in a restricted state, and §3.2's first sentence says the account "exists but is restricted". "Registration" in the later sentence could be read as the account creation §3.1 says has already happened. Suggested wording: "The account cannot be fully set up until the guardian approves (including the card verification in 3.7 where it applies)." Not applied to the clause above.

2. **The sentence about set-aside files, ToS 6.3, 7.6, 8.3, PP 1.3 and PP 9 ("kept privately ... for a set period (currently 365 days) ... and for longer if the law requires": the public text no longer states the figure, v0.18)** **[v0.18 DISPOSITION: A — wording and the retention period; the figure is configuration and is not stated in public text (Decision Log #525, #534)]**. Is the retention-reason wording acceptable, and is the length of the period for counsel to set? Non-blocking.
3. **The plain wording shown to the person whose file was removed** **[v0.17 DISPOSITION: A — wording]**. When a file is set aside the uploader and a guardian see only the generic rejection; this draft has no sentence saying anything else. Is that acceptable? Non-blocking.

---

## Sign-off

*Neither the Terms of Service nor the Privacy Policy above is in force. Neither has any status
until every line below is completed by a qualified person. An incomplete sign-off block means
both documents remain drafts, regardless of how finished the rest of this file looks.*

**Confirmation required at sign-off:**

- [ ] Decision Log #4 (jurisdictional scope) has been reviewed by counsel and this document
      reflects the outcome
- [ ] Soccernity's legal entity name, registration, and registered address have been supplied
      and inserted
- [ ] A lawful basis has been determined for each processing purpose in the Privacy Policy
- [ ] Every **[PROPOSAL]** above has been accepted, revised, or rejected, none left undecided
- [ ] Every **[OPEN]** item in Part C has been addressed or explicitly accepted as a launch risk
      by the founder
- [ ] The retention table in Privacy Policy Section 9 has been confirmed against actual counsel
      advice, not left as this draft's own reasoning
- [ ] Governing law and jurisdiction (Terms of Service Section 12) has been determined
- [ ] Both documents have been checked against whatever Section 8.1 DPIA counsel ultimately signs
      off, so the two are consistent with each other

---

**Data Protection / Safeguarding Counsel**

Name: ______________________________________________

Position / Qualification: ______________________________________________

Organisation: ______________________________________________

Signature: ______________________________________________

Date: ______________________________________________

Approved / Approved with amendments / Not approved (delete as applicable): ______________________________________________

---

**Founder / Data Controller representative**

Name: ______________________________________________

Signature: ______________________________________________

Date: ______________________________________________

---

## Closing statement

**This document is a draft for counsel review and nothing more.** It is not a finished Terms of
Service, it is not a finished Privacy Policy, it is not legal advice, and it does not assert that
either document is compliant with UK GDPR, Nigeria's NDPA 2023, or any other regime. It was
produced by an automated agent working from the project's own Build Plan, Log Book, and Decision
Log, cross-checked against `CLAUDE.md`'s record of what is actually built as of Sprint 2, not
from a generic template.

Per `CLAUDE.md` non-negotiable #2, no output of the `safeguarding-drafter` agent may be treated
as approved. If anyone proposes publishing either document, converting these Figma frames to
live code, or removing the **[PROPOSAL]**/**[OPEN]** markers above on the strength of this draft
alone, or asks to skip counsel review to unblock `figma-to-code` faster: the answer is no. This
is one of the few places in this project where a shortcut carries real legal and child-safety
consequences, and the cost of getting it wrong is borne by the children this platform is built to
serve.
