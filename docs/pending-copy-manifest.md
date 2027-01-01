# Pending-copy manifest

Every user-visible string in `apps/web` and `apps/admin` that carries the tag `[COPY PENDING LEGAL REVIEW]`: wording that describes a child, a guardian, images or personal data and that counsel has not approved. Decision Log #405, build register B-124. Founder instruction 2026-10-17.

**The list is empty after TRN-3D1 (2026-12-06).** TRN-3C had added 63 rows for the tournament player, consent and age-proof screens (tagged because its task brief required it); the founder cleared them on 2026-12-06 and TRN-3D1 removed the tag from those 63 strings and deleted the rows. Before that it was empty after CH-H47 (2026-12-06), R108 (2026-11-22) and CH-H46 (2026-12-06). `services/api` had comment-only tags (never in a rendered string); the founder cleared them on 2026-12-06 under CH-H47 and TRN-3D1 found none left there. Only the Terms and Privacy pages stay with counsel. Legal drafts, and the per-country counsel check for a new tournament country, are tracked separately in the build register and are not removed. The tag was shown to the person using the screen, on purpose, so draft wording could not be mistaken for final wording. A string stays here only while it carries the tag.

## How the guard works

1. **Inventory test** (`apps/web/src/pendingCopyManifest.test.ts`, runs with `npm test`, so it runs in CI). It parses the source of both apps with the TypeScript AST and finds every tagged JSX text, string literal and template literal (comments are ignored). It fails when:
   - a tagged string exists in a file but has no row below, or
   - a row below no longer matches any string in its file (usually: counsel approved it and the tag was removed, or the wording changed).
2. **Release check** (`npm run check:pending-copy`, `scripts/check-pending-copy-dist.mjs`). Run after the production builds (`npm run build:release` does both). It fails when the literal tag text would ship in a built file of either app. **As of CH-H40 (2026-12-03) the app source is clean and the check passes on a fresh `npm run build:release` ("OK: no [COPY PENDING LEGAL REVIEW] text in the production builds"), legal-copy documents included.** It is a release gate, not a pull-request gate, so it is not part of `npm run build` or the normal CI run. Wire it into the production deploy (B-090).
   - Its allow-list, `scripts/pending-copy/dist-allowlist.json`, **stays empty**. It exists so the mechanism is visible, not as somewhere to park strings.

## Clearing a string when counsel approves it

In one pull request: reword the string in source if counsel changed it, **remove the tag from the string**, and **delete its row from this table**. Do not add it to the allow-list. When the table is empty, `npm run check:pending-copy` passes.

The admin two-factor strings were cleared by the founder, not counsel (Decision Log #531).

**Cleared by founder review, R108 (2026-11-22): all 144 remaining rows (web 93, admin 51) were reviewed by the founder and the tag was removed from every one. The table is now empty. One string (S6, the admin DOB-correction guardian help text) was reworded.**

Cleared by founder review (2026-12-03): the CH-H34 reinstatement and CH-H35 roster strings. Wording unchanged; the tag came off. Only the Terms and Privacy pages stay with counsel.

Cleared by the founder (2027-01-01, Decision Log #1062): the two strings on the sign-up age step's "We can't change that date here" screen. Wording unchanged; the tag came off.

## Adding a tagged string

Add the tag to the string in source and add a row here (file, the string exactly as rendered, the Figma frame it comes from or "no frame"). In the string column, `{…}` stands for a value inserted by the code, and line breaks collapse to single spaces. The inventory test tells you if the row does not match.

| File | String | Frame |
|---|---|---|
| `apps/web/src/pages/GuardianConsentConfirmPage.tsx` | Community spaces about matches, with under-18 safety settings applied. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentConfirmPage.tsx` | Both are off for anyone under 16. They switch on when {name} turns 16. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentConfirmPage.tsx` | An adult can never start a direct message with an account under 18. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentConfirmPage.tsx` | automatically when they turn 18. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentConfirmPage.tsx` | Your email address appears on {…}’s profile as their line of contact, for people who follow them or have asked to. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentPage.tsx` | You can start a chat with other members. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentPage.tsx` | Find groups and take part. Banter Rooms and direct messages aren’t available for your account yet. [COPY PENDING LEGAL REVIEW] | no frame |
| `apps/web/src/pages/GuardianConsentPage.tsx` | An adult can only reply in a chat that you started. [COPY PENDING LEGAL REVIEW] | no frame |

## services/api

The guard above covers `apps/web` and `apps/admin` only (Decision Log #406, register instruction R1). In `services/api` the tag only ever appeared in code comments and READMEs, never in a rendered string, and nothing checked it. The founder cleared those comment tags on 2026-12-06 (CH-H47), so there is nothing to list for the API. If someone adds the tag to API wording, add a bullet here again; no test will notice if they do not.
