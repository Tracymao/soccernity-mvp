# Figma: Settings, Security and Privacy

Decision Log #728, build register Section 301. Branch: the harness branch `claude/dazzling-cerf-vi07db` (the brief named `figma/web-settings-privacy`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, legal text or colour was changed. No `[COPY PENDING LEGAL REVIEW]` tag was added. **No pull request was opened** (the brief said "open a PR and stop"; this session may only open one when asked, so the branch is pushed and nothing else).

## 0. What was matched to what (read this first)

- **No frame was compared with a rendered page.** The Dev screenshots were not on `main` when I built (I looked after fetching `origin/main`). They landed afterwards: `docs/screens/web-settings-privacy/` (`<state>-before|after-{1280,820,390}.png`) and register Section 300 (the Dev half) are on `main` as of the merge into this branch, and **I have not opened any of them**. Everything here was built from the shipped code as it was then and the brief's look values. The Dev half also changed the code (for example `PrivacySettingsPage.tsx`, `BlockedUsersPage.tsx/css`), so some strings and layouts here may now differ from it. A second pass against the `*-after-*` screenshots is needed, as was done for Community Groups (#710), and the screenshots should win wherever they differ.
- Code read (strings and layout): `apps/web/src/pages/PrivacySettingsPage.tsx`, `PrivacySettingsPage.css`, and in `apps/web/src/pages/settings/`: `PublicProfileRow.tsx`, `SettingToggle.tsx` and `.css`, `SecurityOverviewPage.tsx`, `BlockedUsersPage.tsx` and `.css`, `DirectMessagesSettingsPage.tsx`, `YourPostsSettingsPage.tsx`, `DataExportPage.tsx` and `.css`, `SettingsLayout.tsx` and `.css`, `PrivacyLeaves.css`, `ChangePasswordPage.css`, `settingsSections.ts`.
- The shipped pages render no `[COPY PENDING LEGAL REVIEW]` text, and the tests assert `not.toContain` for it. Frames that showed the tag (chips or inline text) lost it; the layers are archived (section 3).
- Method: for each frame the content column (`Content` on desktop, `Section` on mobile) was rebuilt in place from one shared builder, and the old content wrapper was moved into a hidden `ARCHIVED — web-settings-privacy restyle` layer at y = frame height + 400. The shell, top bar, back bar and navbar instances were not touched, so every frame keeps its id.
- Variables used: `Soccernity Theme` (navy, green, green-tint, page, surface, text primary and secondary, on-navy, icon/inactive, alert, `color/border/field`, off-white) and `Soccernity Spacing & Radius` (sm, md, lg, full, xl). No new hue or hex. Green and red are never text: they appear as the 2px link underline, the 3px bar on error banners, a dot, a ring, or an icon.

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| djb2-xor hash of the first 2027 top-level ids (without `7230:71662`) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3190 | 3305 |
| Text audit (scripted: visible text only, not under `ARCHIVED`, not inside component instances other than switches) over the 22 new frames (196 text layers) | n/a | 0 under 12px, 0 outside its frame, 0 overlapping text |
| Same audit over the 58 restyled frames | run per batch while building | 0 under 12px, 0 outside; the intentional overlaps are the confirmation dialogs (section 8) |
| Unbound solid fills or strokes in the 22 new frames | n/a | 0 |
| New frames overlapping any existing top-level node, or each other | n/a | 0 |

3190 to 3305 is +115. +22 is mine (section 4). The other +93 are other builders' work in the same round; I did not touch or delete any of it. The four older top-level frames archived in place (section 3) do not change the count. The hash covers the first 2027 ids, which did not move (my new frames are appended at the end of the page, desktop band y 612700, mobile band y 615700).

## 2. Frames restyled in place (ids unchanged, 58)

- **Security:** `2926:8056` (overview desktop), `5695:8279` (overview mobile).
- **Privacy:** `6991:53454`, `6991:53687` (adult and under-18 hubs, desktop and mobile as named in the file), `6991:55384`, `6991:55475`, and the eight Public profile state frames `7014:58155`, `7014:58249`, `7014:58345`, `7014:58440`, `7014:58537`, `7014:58625`, `7014:58715`, `7014:58804`.
- **Direct Messages (18):** `6981:48879`, `6981:49060`, `6981:49242`, `6981:49426`, `6981:49593`, `6981:49633`, `6981:49674`, `6981:49717`, `7012:57260`, `7012:57309`, `7012:57356`, `7012:57459`, `7012:58176`, `7013:57948`, `7013:57992`, `7013:58038`, `7013:58083`, `7013:58132`.
- **Your Posts (8):** `6983:48741`, `6983:48904`, `6983:49067`, `6983:49228`, `6983:49391`, `6983:49415`, `6983:49439`, `6983:49461`.
- **Blocked users (6):** `6705:26172`, `6705:26427`, `6705:26659`, `6706:26580`, `6706:26650`, `6706:26697`.
- **Download my data (12):** `6991:53920`, `6991:54165`, `6991:54412`, `6991:54653`, `6991:54900`, `6991:55141`, `6991:55566`, `6991:55665`, `6991:55766`, `6991:55861`, `6991:55962`, `6991:56057`.
- **Shared component edit:** the `Settings Toggle` component set (`5694:8219`) now has a 44 x 24 track with a 20 x 20 knob at x 2 (Off) and x 22 (On), and the On variant carries a check on the knob (navy 2px stroke, `color/text/on-navy` knob fill rules unchanged). This is a shared component: every instance in the file changes, including instances in frames outside this round (section 8).
- **Two-factor wrappers** (Settings wrapper only): checked, no change needed. Desktop frames already use Settings Shell Active=Security and the mobile round C frames use the navbar, a Content frame and a Settings Back Bar. The two-factor internals were not touched.

Values applied: link rows 56 minimum height (82 and more where they carry a description), radius 12, `color/border/field` border, chevron; section titles Montserrat 600 (Web/Title small 20/28), everything else Inter (Web/Body 14/22, Body small 13/20, Caption 12/16, Body large 16/24); switch 44 x 24; radio options as 56px rows with a ring and an inner dot; Unblock is a 40px outline button, radius 8; fields 48; Download panels radius 12; nothing under 12px; disabled controls are navy text on the `color/icon/inactive` grey fill; the confirmation dialogs keep the elevation shadow.

## 3. Archived layers and frames (hidden, never deleted)

Every restyled frame has one `ARCHIVED — web-settings-privacy restyle` layer holding its old content wrapper and any layer the code does not have. Items worth naming (the full list is each frame's archive layer):

| Where | Archived | Why |
| --- | --- | --- |
| Security overview (both) | "Help protect your account…" paragraph, "Set up two-factor authentication" row | Figma only; the code has neither |
| Privacy hubs (both) | Marketing emails live toggle and its tagged sentence | Code shows a disabled "Coming soon" pill (section 6) |
| Public profile frames | Counsel-tag chips | Code renders none |
| Direct Messages E1 to E8 and S series | "See information about your account" lead (desktop), the extra mobile lead, "Saving…" under the radio group on E2, tag text on "This can only make messaging stricter…" | Not in the code |
| Your Posts F1 to F8 | "Blurred for everyone until they tap to view" note, mobile lead | Figma only |
| Blocked users | Copy Tag chips | Code renders none |
| Download my data | Tag on the personal-data callout | Code renders none |

Four older **top-level** frames were archived whole. Each is renamed `ARCHIVED — … (superseded by …)` and moved to y -13200, above the canvas content, so nothing overlaps; contents untouched. **They are still `visible`** (moved, not hidden), unlike the per-frame archive layers: `2926:8764` (Direct Messages & Read Receipts, desktop; superseded by E1 `6981:48879` and S1 `7012:57260`), `2926:8996` (Your Posts, desktop; superseded by F1 `6983:48741`), `5696:8241` (Direct Messages & Read Receipts, mobile; superseded by E5 `6981:49593` and S6 `7013:57948`), `5696:8261` (Your Posts, mobile; superseded by F5 `6983:49391`). None of their states is lost: the live frames named carry the same states.

## 4. New frames (22, all top level, names end "(…, S2-B)")

These draw states the code has and the file did not. Desktop band y 612700, mobile band y 615700.

| State | Desktop | Mobile | Follows |
| --- | --- | --- | --- |
| Privacy, adult: Public profile row, load error (Try again link) | `7764:156057` | `7764:157119` | `PrivacySettingsPage.tsx`, `PublicProfileRow.tsx` |
| Privacy, adult: Public profile row, loading | `7764:156439` | `7764:157358` | same |
| Privacy: page load error | `7764:156814` | `7764:157590` | `PrivacySettingsPage.tsx` |
| Direct Messages: load error ("Couldn’t load your settings. Please try again shortly.", Try again) | `7764:157752` | `7764:157980` | `DirectMessagesSettingsPage.tsx` |
| Your Posts, Sensitive Media: load error | `7764:158062` | `7764:158244` | `YourPostsSettingsPage.tsx` |
| Blocked users: load error ("Couldn’t load your blocked users.") | `7764:158280` | `7764:158748` | `BlockedUsersPage.tsx` |
| Blocked users: list with Load more | `7764:158502` | `7764:158831` | same |
| Blocked users: unblock failed (dialog "Unblock christine001?" with "Couldn’t unblock that user.") | `7764:158938` | `7764:159194` | same |
| Download my data: load error ("Couldn’t check your data export. Please try again shortly.", Try again, Back to Privacy) | `7764:159311` | `7764:159882` | `DataExportPage.tsx` |
| Download my data: still preparing (stalled text, Check again, Cancel) | `7764:159498` | `7764:159927` | same |
| Download my data: file expired ("This file isn’t available any more", Prepare my file, Back to Privacy) | `7764:159689` | `7764:159973` | same |

Ids and names above were read back from the file after building. The Privacy hub states 1 to 6 of the adult and under-18 hubs themselves are restyled in place (section 2), not new.

The 22 ids, in creation order (all verified by name): `7764:156057`, `7764:156439`, `7764:156814`, `7764:157119`, `7764:157358`, `7764:157590`, `7764:157752`, `7764:157980`, `7764:158062`, `7764:158244`, `7764:158280`, `7764:158502`, `7764:158748`, `7764:158831`, `7764:158938`, `7764:159194`, `7764:159311`, `7764:159498`, `7764:159689`, `7764:159882`, `7764:159927`, `7764:159973`.

## 5. Older-name pairs resolved

The four archived top-level frames in section 3 were the older-name twins: "Direct Messages & Read Receipts" and "Your Posts (Sensitive Media)", desktop and mobile, each now superseded by the E, S and F frames named in its new name. They are archived, not deleted.

## 6. Figma only (archived, for you to decide whether to build)

- Security overview: the "Help protect your account…" paragraph and the "Set up two-factor authentication" row.
- Privacy: a live Marketing emails toggle with a tagged sentence (code: a disabled "Coming soon" pill and a plain sentence).
- Direct Messages: "See information about your account" lead; "Saving…" on the radio group.
- Your Posts: the "blurred for everyone until they tap to view" note.
- Counsel-tag chips on Public profile and Blocked users frames.

## 7. Copy fixes (code wins)

| Frame | Old | New |
| --- | --- | --- |
| Security overview, mobile | Manage your account security and how you log in. | Manage your account’s security and keep track of your account’s usage. |
| Security overview, desktop | (lead checked) | same sentence, curly apostrophes as in the code |
| Privacy hubs: Your Post, Direct Message descriptions | no trailing full stop | trailing full stop added |
| Privacy hubs: Download my data | …messages you sent. | …messages you sent. It also includes your competition entries, predictions and results. |
| Privacy hubs: Blocked users | (older sentence) | See the people you have blocked, and unblock them. plus a "Manage blocked users ›" link |
| Privacy hub, under-18: Guardian row | one sentence | adds "This section is only shown for accounts under 18." and the links "View consent status ›" and a disabled "Change guardian email ›" |
| Privacy hubs: Marketing emails | live toggle | disabled "Coming soon" pill and "Soccernity only sends essential account emails right now. If we introduce marketing email, you’ll be able to opt out here." |
| Direct Messages | lead "See information about your account" and a mobile lead | removed |
| Direct Messages | tag on "This can only make messaging stricter…" | tag removed, sentence kept |
| Direct Messages: Read receipts | Figma wording | the code's description |
| Direct Messages E2 | "Saving…" on the radio group | removed |
| Your Posts | page title and row label differed | title "Your Posts", row "Mark media you post as having material that may be sensitive" |
| Your Posts | blurred-for-everyone note, mobile lead | removed |
| Blocked users | Copy Tag chips | archived |
| Download my data | lead shorter; tag on the personal-data callout | the code's longer lead; tag removed |
| Direct Messages E1 to E3, desktop | Read receipts switch drawn Off | On (the state the frame's own text describes) |

## 8. Not matched or not checked (read before relying on any of this)

- **No frame was compared with a rendered page**, and the Dev screenshots (`docs/screens/web-settings-privacy/`) have since landed on `main` unopened (section 0). Layout widths and spacing follow the pre-Dev-half CSS and the brief, not pixels.
- **"Rows 56 tall" is a minimum.** Rows that carry a description are 82 and more, so a literal 56 would not fit. Rows with no description, and the radio options, are 56.
- **Disabled colour.** `color/border/inactive` does not exist in this file, so disabled controls use `color/icon/inactive` as the grey fill with navy text.
- **Not drawn:** the Privacy page loading spinner, the data-export expiry sentence, and "Checking your data export…". The Blocked users retry state is not drawn.
- **Two-factor off-state frames `2926:8294` and `5696:8213`** still draw the old toggle; their internals are out of scope for this round.
- **Stale notes frames, left alone:** `6992:54637` (says Marketing emails is a toggle) and `6984:49981` (says the radios show "Saving…"). They now contradict the frames beside them; whoever owns the notes should update or archive them.
- **The `Settings Toggle` edit is shared.** It also changes instances in frames I did not restyle (S1 and S3 pages, the two-factor off states). I did not audit those frames after the change.
- **Tag chips archived**, not deleted. If counsel wants them drawn, restore from the archive layers.
- **No tablet frames exist** in these families (nothing between 700 and 999 wide), so no tablet work was done.
- **Intentional text overlaps:** in the confirmation frames the dialog sits on top of a scrim and the page text under it. The audit ignores these.
- **Mobile Blocked users** shows both the "‹ Settings" and "‹ Privacy" back affordances, as the code does.
- The audit covered visible text only; it does not check that archived layers are exactly the ones a reviewer would want, and the frame-by-frame archive contents were not listed layer by layer here.
- Only a sample of the 22 new frames was opened as screenshots (below); the others were checked by script only.

## 9. Screenshots opened and saved

Taken at 720 px wide (desktop at scale 0.5) or 390 px (mobile at scale 1), so none exceeds 1000 px. Saved in `docs/figma-web-settings-privacy-screens/` (not the Dev `docs/screens/` folder):

- `privacy-public-profile-load-error-desktop-7764-156057.png`
- `blocked-load-error-desktop-7764-158280.png`
- `blocked-unblock-failed-desktop-7764-158938.png`
- `dm-load-error-desktop-7764-157752.png`
- `download-load-error-desktop-7764-159311.png`
- `download-file-expired-desktop-7764-159689.png`
- `download-file-expired-mobile-7764-159973.png`

I also opened the restyled frames while building each batch, but those images are not saved here. Mobile screenshots requested for `7764:158244` and `7764:158831` did not come back and were not retaken; the other mobile new frames were not opened except `7764:159973`.

## 10. Decision Log and register

- Decision Log **#728**: Settings Security and Privacy Figma frames restyled to the shipped code and the premium look, built from code (no Dev screenshots on `main`); counsel tags removed from frames because the shipped pages render none; `Settings Toggle` changed in place. The Build Plan docx cannot be edited from here, so there is no docx row for #728 (same open item as #710).
- Register: Section 301 appended (`docs/build-register.md`). `main`'s last section when I checked was 293; the brief reserved 301, so 294 to 300 are expected to come from other branches.
