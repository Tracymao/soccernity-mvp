# Soccernity — Claude Code project context

Read this before doing anything. It's the short version of two much longer documents that live in `docs/` — read those in full before making any decision this file doesn't cover.

- `docs/Soccernity_Inventors_Log_Book_v2.14.docx` — the strategic and product record. Vision, market, full feature catalogue, competitive positioning, safeguarding principles, Figma design audit.
- `docs/Soccernity_MVP_Build_Plan_v1.7.docx` — the tactical execution plan. MVP scope, data model, API contract, sprint backlog, infrastructure decisions, definition of done. **This is the one to work from day to day.**
- `docs/contest-spec.md` — the Contest (weekly video-skill challenge), engagement-counting and leaderboard-points specification, decided 2026-10-14. **Single source of truth for contest and points behaviour; it supersedes every earlier contest/points description below where they conflict** (Decision Log #381–#388). `docs/build-register.md` is the launch-scope build register (Decision Log #378).

## What Soccernity is

A platform giving unaffiliated grassroots football players — and the fans, coaches, and communities around them — an identity, a community, and (in a later phase) a safe path to being discovered. MVP v1 deliberately does **not** build the AI-scouting or careers pillars yet — see "What's explicitly out of scope" below before adding anything ambitious.

## Branch strategy

- `main` — the integration branch (it is no longer what production runs). Protected: nothing merges without CI passing and a review.
- `staging` — pre-production, for testing a batch of merged work. Promoted from `main` by a PR with base `staging`, compare `main`.
- `production` — what production runs. Updated only by the founder, through a promotion PR (base `production`, compare `main` or `staging`) after the staging check passes (Decision Log #901). Full steps: `docs/deployment.md` "Release flow".
- **Agent rule: open PRs into `main` only. Never open a PR into `staging` or `production`, never push to `staging` or `production`, never merge any PR. Promotions and merges are the founder's.**
- Task branches — one per agent task or sprint deliverable, named `sprint-<id>/<short-description>` (e.g. `sprint-d/design-tokens`, `sprint-1/guardian-consent-api`) so the sprint dependency is visible in the branch name, not just in Build Plan Section 6. Delete after merge.

Render deploys `staging` and `production` (not `main`) automatically when those branches are pushed to, reading `render.yaml` (Decision Log #26, #901). `.github/workflows/deploy.yml` is only a manual post-deploy smoke test.

## Keeping this file current

"Where things stand right now" (below) has gone stale after nearly every
PR merge in Sprint 1 — not from neglect, but because updating it was
never part of any single PR's own definition of done, so it kept
falling to a separate cleanup sweep instead. That sweep found the same
class of gap five separate times, including once finding that this
file's own bullet about a bug was itself describing the bug as unfixed
after the fix had already merged.

The fix: **any PR that changes something described in "Where things
stand right now" — a merge landing, a Decision Log resolution, a new
gap found, a follow-up closed — updates that section in the same PR,
not a later one.** This applies to:

- Any subagent (`backend-api`, `qa-reviewer`, etc.) whose PR resolves,
  implements, or newly discovers something that section already
  describes or should describe.
- Whoever is reviewing and merging a PR on Claude's behalf, before
  calling that PR fully done.

If updating this file in the same PR genuinely isn't practical, the PR
description must say so explicitly and name the exact follow-up needed
— e.g. "CLAUDE.md not updated here, needs a status bullet noting X is
now resolved" — so it's a visible, tracked debt rather than a silent
one a future sweep has to rediscover from scratch.
- **The same rule applies to the Build Plan's Decision Log**: any PR whose
  own text says it "resolves," "closes," or "supersedes" an earlier
  Decision Log entry must also append a one-line forward-pointer to that
  earlier entry's own Status column — not just add a new row. A sweep
  found four entries (#9, #20, #24, #25) that had gone silently stale
  this exact way: each one's original Status text kept describing an
  already-resolved question as open, because the entry that resolved it
  only ever pointed forward in its own text, never backward into the
  entry it superseded.

## Non-negotiables

1. **Never remove or weaken the safeguarding fields on `User` or `Guardian`** (`is_minor`, `guardian_id`, `consent_status`, `consent_token`, `consent_timestamp`) or the restricted-pending state they support. This isn't a style preference — see Build Plan Section 8 and Log Book Section 10.
2. **Never treat any `safeguarding-drafter` output as approved.** It is always a draft for human legal counsel to review. Say so if you're asked to skip that review.
3. **Never introduce a new brand color.** Soccernity's palette is exactly two colors — green `#7BB929` and navy `#282E65` — documented in Log Book Section 23.4. Every other color, including dark-mode values, must be derived from those two and justified. See `.claude/agents/figma-design-system.md`.
4. **Never build Discover-pillar or Careers-pillar features** (AI Combine, Talent Passport, Scout CRM, job board, Academy Marketplace) without an explicit go-ahead. They're real, documented, and deliberately deferred — see Build Plan Section 2.2 for why.

## Stack

- Backend: Node.js + TypeScript, NestJS, PostgreSQL (via Prisma — see `services/api/prisma/schema.prisma`), Redis.
- Web: React. Mobile: React Native. Admin: React.
- Repo: npm workspaces monorepo — `apps/web`, `apps/mobile`, `apps/admin`, `services/api`, `packages/shared`.
- Start as a modular monolith inside `services/api`. Don't split into separate services until load actually demands it.

Full reasoning for every choice above: Build Plan Section 5.

## Environment variables

- One root `.env` for now, not one per workspace. Every variable currently
  in use (`DATABASE_URL`, `JWT_SECRET`, `SENTRY_DSN`, etc.) is a
  backend-only concern, consumed only by `services/api` — splitting
  config across multiple `.env` files today would just create copies to
  keep in sync for no real benefit.
- `services/api` loads the root `.env` via an explicit path built from
  `__dirname`, not by relying on `process.cwd()`. Do not "simplify" this
  back to `ConfigModule.forRoot({ isGlobal: true })` with no
  `envFilePath` — that resolves relative to the working directory at
  process start, which changes depending on *how* the process is
  launched (`npm run dev:api` from the repo root actually runs with
  `cwd` set to `services/api/`, not root, because of how npm workspaces
  scripts work). This was a real, confirmed bug, not a hypothetical one
  — see PR #8's flagged gap and its fix.
- This pattern is deliberately backend-only for now, not a rule to
  extend by default. The first time `apps/web`, `apps/mobile`, or
  `apps/admin` needs its own environment variable (a public API base
  URL, for instance), *that* app gets its own workspace-local `.env` at
  that point — don't add one preemptively.
- Never commit `.env`. `.gitignore` already excludes it — confirmed via
  `git check-ignore -v .env` during PR #8's verification.

## The data model and API contract are fixed specs, not suggestions

`services/api/prisma/schema.prisma` implements Build Plan Section 3 exactly — 20 entities. If a task needs a field or entity that isn't there, that's a Decision Log candidate (Build Plan Section 9), not something to add silently. Same for endpoints: Build Plan Section 4 is the full list, grouped by service.

## Where things stand right now

The running log of what has landed (Sprint D onward, one bullet per PR) lives in `docs/project-status-log.md`, newest at the end.
Read the latest with `tail -c 20000 docs/project-status-log.md`. For anything older use `grep -n` and `sed -n` ranges. Never open the whole file.
For day-to-day state use `docs/build-register.md` the same way (grep the last section header, never read it whole).

## Figma notes


- File: "Soccernity-MVP", key `weZWWqggy9j13eX8bhFgs6`. It has three pages: **"soccernity Cover page"** (`1860:2500`, cover only — logo and background, nothing else; originally named "soccernity"), **"Soccernity"** (`0:1`, this is where every real screen lives — Community, Sports Hub, Admin Console, Auth, Banter Rooms, ~263 nodes; originally named "Page 1"), and **"dump"** (`2155:1285`, unused scratch, ignore it). Page IDs are stable across the rename — if referencing a page, prefer the ID over the name where possible.
- `get_metadata`'s default, un-scoped page listing is unreliable on this file — it only ever surfaces the cover page (`1860:2500`), not the real content page (`0:1`). Don't trust it to enumerate pages. Fetch page `0:1` directly instead, or use `use_figma` to run `figma.root.children` directly if you need to confirm what pages exist.
- `use_figma` operates on whatever the Figma desktop app currently has open locally — a completely separate connection from key-based reads like `get_metadata`. If a read via file key returns real content but `use_figma` doesn't match, the desktop app almost certainly has the wrong file or page active, not a permissions or data problem. Confirm the correct file is open and frontmost before trusting any `use_figma` result.
- This file has one real Figma variable collection: **`Soccernity Theme`**
  (`VariableCollectionId:5096:2`), modes **Light** (`5096:0`, default) /
  **Dark** (`5096:1`), **20** COLOR variables (DM-1 added `color/button/primary-bg` and `color/button/primary-text`, Decision Log #1049; `figma/auth-premium-round` added `color/border/field`, Decision Log #683; `sprint-2/drawer-shadow-and-scrim-token` added `color/overlay/scrim`; `sprint-2/elevation-overlay-effect-style` added `color/shadow/overlay-ambient` and `color/shadow/overlay-key`, Decision Log #182) — Sprint D created the original
  ten, PR #96 added `color/text/on-navy` and `brand/off-white`, PR #114
  added `semantic/alert` (`VariableID:5670:8226`, `#FA0606`, Light=Dark,
  Decision Log #99), and `sprint-2/design-cleanup-tokens-renames` added
  `color/shadow/elevated` (`VariableID:5973:2`, Light `brand/navy` @ 14% /
  Dark `#0D0F21` @ 45%, scope `EFFECT_COLOR`, Decision Log #118) — the
  file's first shadow token, paired with a new **effect style**
  `elevation/menu` (`DROP_SHADOW` x0 y4 blur16 spread0) that binds its
  colour to that variable. Confirm this
  directly (`get_variable_defs` / `figma.variables.getLocalVariableCollectionsAsync()`)
  before assuming any brief's claim about whether variables exist in this file
  — one already has gotten this wrong (`sprint-2/homepage-rebuild`'s second
  pass, which asserted the file had no variables at all; it didn't, and the
  agent caught it by checking live rather than trusting the brief). Full
  variable/value table in `docs/sprint-2-homepage-rebuild-report.md` §0.1 and
  `docs/sprint-2-homepage-rebuild-variables-report.md` §2.

### Standing Figma check (Decision Log #404, item 14)

Do NOT pull the whole canvas with `get_metadata` at depth 4 or more: page `0:1` holds about 139,000 nodes and the call cannot return (passes F2, G1, G2, H and I all hit this). The before/after check for any Figma pass is instead a `findAll` count per top-level node plus a hash of the top-level node ids, taken before and after the pass (ids unchanged and in order, or every difference explained). Nothing deleted unless the brief names it.

### Figma-authoring gotchas

**This subsection did not exist before `sprint-2/decision-log-204-208-cleanup`,
despite at least five prior sessions each independently finding a gotcha and
writing "belongs in the file's standing Figma notes" or "recommend folding
into the file-wide Figma-notes gotcha list" — the exact drift this project's
own "Keeping this file current" section exists to prevent.** Decision Log
#199 and #201 were the two most recently flagged as explicitly still open
pending this fold-in; both are closed by their entry here. The other
scattered gotchas named inline in individual session bullets throughout
"Where things stand" (the manually-set-`.y`-on-an-`AUTO`-positioned-auto-layout-
child rule, etc.) were **not** swept into this list by this pass — only
#199, #201, and the `frame.resize()`-on-GROUPs gotcha this same cleanup
session's own task text pointed at (which, on inspection, also did not
actually live in a real standing-notes section yet) are consolidated here.
A full sweep of the remaining scattered gotchas into this section is a
real, still-open follow-up, not done by this entry.

- **`frame.resize()` on a `layoutMode: NONE` (absolute-layout) frame applies
  each leaf's own constraints, and `GROUP`s have no constraints of their
  own** — their leaves resolve independently and drift by differing amounts
  when the parent frame is resized. Reparenting children into a fresh,
  correctly-sized shell (then re-asserting each child's snapshotted `x`/`y`)
  is the safe way to change a frame's width without corrupting
  absolute-positioned legacy content. Found independently by both the
  Articles Page split and `sprint-2/legal-pages-navbar-retrofit` sessions on
  different content, corroborating each other.
- **A paint bound to a variable that does not itself carry alpha (e.g.
  `brand/navy`, a plain opaque RGB), combined with a separate fractional
  paint-level `opacity`, silently resets to `opacity: 1` specifically at
  `createInstance()` time** — not only at `setBoundVariableForPaint()`
  construction time, which is the only timing this file's notes previously
  covered. Variables that carry their own alpha (`brand/green-tint`,
  `color/text/secondary`) are unaffected. Fix: use a literal, unbound paint
  at the same resolved value/opacity instead of a bound one for that specific
  paint — same visual result, no new colour introduced, immune to the bug.
  Found on the Admin Shell sidebar wash (Decision Log #199,
  `sprint-2/admin-shell-componentization`). No exhaustive file-wide audit
  for other occurrences of this exact pattern has been done. See also the
  bind-time alpha gotcha below (Decision Log #117) — a different bug with a
  different fix.
- More Figma notes (about 60 more) are in `docs/figma-notes.md`. Search them with `grep -n` before Figma work; do not open the whole file.

## The eight agents, and the order they run in

All eight live in `.claude/agents/`. Three are sequence-dependent — running them out of order produces work built on an unfinished system:

1. **`figma-design-system`** — derives light/dark tokens from the two brand colors, retouches already-built screens, fixes Figma housekeeping. Runs first, always.
2. **`figma-screen-builder`** — designs screens that don't exist yet (guardian-consent flow is the priority). Only starts once (1) is finished.
3. **`figma-to-code`** — converts whatever (1) or (2) finished into real code. Only runs on screens already marked complete.
4. **`backend-api`** — builds the API/database layer against Sections 3–4. Independent of the Figma sequence; can run in parallel with (1)–(3).
5. **`qa-reviewer`** — read-only. Reviews PRs and test runs against Build Plan Section 7. Never fixes code itself.
6. **`competitive-scanner`** — quarterly market re-scan, independent of sprint cycles.
7. **`content-ops`** — drafts blog content once the Admin Console is live. Never publishes directly.
8. **`safeguarding-drafter`** — drafts DPIA/policy/consent-copy language. Every output is explicitly unapproved until legal counsel signs off.

Full agent map to sprints: Build Plan Section 11.

## Sprint order

Sprint D → Sprint 0 (parallel) → Sprint 1 → Sprint 2 → Sprint 3 → Sprint 4 → Sprint 5 → Sprint 6. Each sprint's tasks and its "done when" criterion are in Build Plan Section 6. Don't build a later sprint's screens or endpoints early just because they happen to be convenient — the sequencing exists for real dependency reasons, not arbitrary ordering.

## Definition of done

Build Plan Section 7. The safeguarding items in it (age-gate enforcement, DPIA review, guardian-consent flow) are hard blockers on calling MVP v1 complete — not soft goals.

## When you're unsure

Check the Consolidated Decision Log (Build Plan Section 9) before guessing. If the thing you need isn't resolved there either, surface it — don't invent an answer and move on quietly. That's how this project ended up needing a full gap-analysis pass before (Log Book Section 25); the goal from here is to not repeat that.

