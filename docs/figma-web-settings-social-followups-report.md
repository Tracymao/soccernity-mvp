# Figma: Settings, social and profile follow-ups (APPSHELL A3)

Figma only plus docs. No application code, test, migration, route, app copy or colour changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Branch: the brief names `figma/web-settings-social-followups`; this session's harness requires `claude/inspiring-volta-kmx7wv`, so the work is on that branch. The pull request is open and not merged.

Numbering: the brief cites Decision Log #745 and register Section 312. Both are used on `origin/main` (TRN-2D2). This pass is **Decision Log #777** and **Section 325** (first written as #772 and Section 320; `main` then gained #772 to #776 and Sections 320 to 324, so it was renumbered after merging `main`). No register row was added, so the counters are unchanged.

## Standing check

| | Before | After |
|---|---|---|
| Hash (djb2-xor over the first 2027 top-level ids with `7230:71662` removed) | 1857274486 | 1857274486 |
| Queue frame `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3393 | 3399 |

The count rose by 6 because another session added six frames while this pass ran (`7831:176671`, `7831:177161`, `7831:178144`, `7831:178439`, `7833:176348`, `7833:176434`: the Header, Account menu, Navigation Drawer and Footer "States and Rules" frames and a back-to-top frame). None is mine and none was touched. This pass created no top-level node and deleted none. The hash is unchanged after the 53 frame moves.

Text checks after the last row passes (16 touched frames, 282 visible texts): none under 12px, none outside its frame. The only text overlaps are the unblock dialog sitting over the dimmed page in the four Blocked Users "unblock confirmation / unblock failed" frames; that is the modal on its scrim, by design.

Top-level overlaps: the 53 moved frames have **zero** overlap with any top-level node and a gap of 200 or more to every one. A separate sweep of 233 Settings-family frames found 15 bounding-box overlaps that are not from the moves: for example `2926:8294` (Two-Factor status) and `2924:6870` (Change Password) sit inside the footprint of the archived `2922:6396`, `2922:5832` and `2926:9721` overlap the archived `2922:5382` and the legacy `2930:10458` "Settings", and three Direct Messages frames overlap Admin Report Detail frames. They were there before and were not resolved (no baseline was recorded to prove which, if any, I made worse; the frames I made taller are the 2FA status frame, +83px, and none of the others).

## 1. Settings frames against the Dev screenshots

Settings top-level frames audited (read-only audit of the 215 active frames and 20,354 nodes): 0 texts under 12px, 1 text outside its frame (the straggler in item 4), 38 On and 68 Off toggles all 44 x 24 with the check on the On knob and none on Off, inputs and page buttons at 48, inline buttons at 40, rows at 56 and 12 radius.

Dev screenshots opened at full size and read: **10**. `web-settings-notifications/push-on-after-1280`, `prefs-default-after-1280`; `web-settings-privacy/two-factor-status-after-1280`, `privacy-adult-after-1280`, `blocked-list-after-1280`; `web-settings-account/info-default-after-1280`; `two-factor-round-c/web-settings-step1-qr-1280`, `-390`, `web-settings-step2-code-1280`, `web-settings-backup-codes-1280`. Four more were pixel-measured with PIL rather than read: `prefs-default-after-1280` and `-390`, `display-hub-after-1280` and `-390`.

### Fixes (id, what, old to new)

- **Rows to the code height.** 27 hub rows in 12 frames (`2926:9721`, `2922:5832`, `5649:8140`, `5696:8340`, `6705:26172`, `6705:26659`, `6706:26580`, `6706:26697`, `7764:158502`, `7764:158831`, `7764:158938`, `7764:159194`): padding 12 to 11, height 66 to 64 (code is content + 22 + the 1px stroke). Five two-line rows on the mobile Display and Notification Preferences hubs (`5649:8140`, `5696:8340`): 86 to 84. The Account hub rows were already 64.
- **Blocked Users avatar rows**, 24 rows in 12 frames: padding 8 and identity gap 0; heights 72 to 62 (4), 64 to 58 (16), 92 to 82 (4), taken from the code screenshot `blocked-list-after-1280`. Four frames have no avatar rows (`6705:26427`, `6706:26650`, `7764:158280`, `7764:158748`).
- **Two-factor frames to the code** (`apps/web/src/pages/twoFactor/twoFactor.css`): 12 desktop (`2926:8294`, `6655:2`, `6655:41`, `6655:85`, `6655:137`, `6655:173`, `6711:26922`, `6711:27117`, `6711:27333`, `7673:145161`, `7673:145200`, `7673:145238`) and 12 mobile (`5696:8213`, `6655:27159`, `6655:27196`, `6655:27238`, `6655:27288`, `6655:27322`, `6712:27330`, `6712:27387`, `6712:27465`, `7673:145277`, `7673:145332`, `7673:145386`) frames: title and lead line, sub-headings, buttons 52 to 48 on mobile, the in-page back arrow archived (hidden `ARCHIVED …` layers `7831:176463` to `7831:176474`, moved to y + height + 400), the lead line's opacity fixed by copying the title's paint (a bound variable with alpha leaves the paint opacity at 1). On the status frame `2926:8294` a "Turn on" button was added (`7831:176475`, 107 x 48) and the frame grown 477 to 560 so the rail fits.
- **Push tag** (item 2): see below.
- **Switch** (shared Settings Toggle `5694:8219`): checked one instance in each area. 38 On and 68 Off instances, all 44 x 24, every On has the check, no Off has one. No fix needed. The only 24px button is "Change email" `7762:173917` (93 x 24), which the code screenshot also shows small; left as is.

### Not matched or not checked (honest)

- Dev screenshots exist for most Settings leaves, but I read only the 10 above at full size. The Display leaves, Deactivate and Delete, Email change, Change password, Download my data, the Direct Messages page and Your Posts were **not** compared against their screenshots at 1280 or 390. Of the 215 active Settings-family frames, the ones compared against a Dev screenshot are the Account Information, Notification Preferences hub (desktop and mobile), Push On, the Privacy adult frame, the Blocked list, and the 2FA status, step 1, step 2 and backup-code frames, with the row-height findings carried to their sibling frames. I did not count the exact number of frames compared by eye; every other frame was checked only by the structural audit above (heights, radii, sizes, text under 12px), not against a screenshot. No tablet Settings frames exist.
- The older navy-fill rail seen in the 2FA and Privacy round screenshots differs from the premium rail (navy 600 on green tint with a 3px green bar) in later rounds. I judged the earlier screenshots stale and kept the premium rail. Please confirm.
- Account hub, Display hub and Deactivate/Delete states that the code does not ship were not archived pass by pass; the archive work done is the back arrows and the notes below.

## 2. Push tag

The code string `PUSH_CONTENT_NOTE` in `apps/web/src/pages/settings/PushNotificationsPage.tsx` has no tag and its test asserts the untagged text. The tag was removed from **14 texts in 10 Push frames** (`6990:54293`, `6990:54466`, `6990:55818`, `6990:55850`, `7762:172775`, `7762:172971`, `7762:173030`, `7762:173228`, `7762:173289`, `7762:173487`). No other tag was touched: the Direct Messages read-receipts description, the "stricter" line and the Download my data sentence keep it because the shipped code shows it (B-124). The stale code comment "Tagged exactly as the Figma frame tags it" in `PushNotificationsPage.tsx` is left for the next code change.

## 3. Lost prototype reactions

Archived layers inside each frame keep the click reactions the frame had before the earlier restyle, so each lost reaction was re-pointed to that same destination, mapped to the successor named in the `ARCHIVED … (superseded by …)` frame name where the old destination was archived.

- **172 reactions in 66 Settings frames** (hubs, Account, Security, Privacy, Notifications, Display and the mobile twins) re-wired; **0** left as "needs founder decision". Examples: Notification Preferences hub rows to Push, Email, Filters, Muted accounts; Display hub rows to Accessibility, Display, Language, Data Usage and their mobile twins; the Privacy rows to Blocked Users, Download my data, Deactivate and Delete (desktop and mobile).
- **10 reactions** wired on the renamed Account hub and Security rows: Account information, Change password, Deactivate and Delete (desktop `7761:166339/51/57/63`, mobile `7761:166302/14/20/26`), and the 2FA rows `7761:157280` and `7761:166719` to `2926:8294` and `5696:8213`; the new Turn on button `7831:176475` to the 2FA step 1 frame `6655:41` (the first guess, `6711:27117`, was replaced).
- **10 reactions on Community Post card frames** (menu items, Done, Cancel, Delete) re-wired to the G2-2, G2-3, G2-5 and G2-9 frames.
- **Bants: not re-wired, needs founder decision.** 7 Bants frames (`2256:6802`, `2459:5234`, `2459:7671`, `2459:10083`, `2459:12447`, `2256:11081`, `2448:2179`) carry 29 reactions only in archived layers and have no visible control with a matching name, so there is no safe destination to copy and none was changed. Groups, Message and Create-post frames: the same name-match dry run found nothing to restore.

## 4. Stragglers

- `2926:8294`: the text outside its frame was the "Display, Language & Region" label of an instance of the Settings Shell sitting at y = 458 under a 477px frame. The frame was rebuilt as in item 1 and the label now sits inside it. Its bounding box still overlaps the archived `2922:6396` (see Standing check).
- `5651:8253` / its label `5651:8293` "COMMENTS": 11px to 12px; text height 13 to 15; the frame grew from 687 to 689 and nothing is clipped.

## 5. Profile frames

`7016:60149` and `7016:59519` (Block): label Montserrat Medium to SemiBold, fill `color/text/primary` (navy), red icon kept. "Load more" in 16 frames (`7586:118394` … `7586:123137`): text to navy 600 with the green underline (2px, offset 4, `textDecorationColor` bound to `brand/green`). The shipped `ProfilePage.css` `.profile-load-more` was still green when the frames were restyled; the Dev half (#776) has since landed it as navy 600 with the 2px green underline, matching these frames.

**Scope slip, reverted.** I changed the Block label on the desktop twin `7016:59292`, which is not on the list, and reverted it to Montserrat Medium with `semantic/alert`. `7016:59292` has 67 pre-existing texts under 12px (6 to 10px, news and people lists) that were not mine and are not fixed.

## 6. Placement

53 frames moved next to their families with a 200px gap and zero overlap with any top-level node (largest search radius 3400px). **5 left behind** because no free 200px-gap slot exists within 3400px of the family: `7762:172313` (Push Loading), `7762:172542` (Could not load), `7762:172775` (Turning on), `7762:173030` (Could not turn on), `7762:173289` (Not allowed). They remain in the y = 604,000 to 616,000 block; they need a founder decision on a free column.

## 7. Stale notes

`6992:54637` (in family `6992:54641/42/44/45`) and `6984:49981` (`6984:49986/88/89`) were rewritten to what the code and the Dev screenshots show now; each of the seven text nodes fits its note box (checked, no overflow, no overlap).

## Lists for the register

- **Frames restyled:** 12 + 12 two-factor frames; 12 Blocked Users frames; hub frames in item 1; 10 Push frames; 16 profile frames (Load more) and 2 (Block); `5651:8253`.
- **Archived layers:** 12 two-factor back arrows (`7831:176463` to `7831:176474`). No frames archived, none deleted.
- **New frames:** none. One new element: the Turn on button `7831:176475`.
- **Older-name pairs resolved:** the renamed Account hub rows ("Account information", "Change password", "Deactivate account", "Delete account") now point at their successors.
- **"Figma only" list:** not compiled in this pass (open).
- **Copy fixes:** Push tag removal (14 texts) only.
- **Screenshots opened at full size:** 10 (plus 4 pixel-measured).

## Open

- Counsel review is not involved: only the Push frames lost the tag, and only because the code never carried it.
- Five Push frames not placed (item 6); the stale code comment; 15 older top-level overlaps; `7016:59292` small text; compare the uncompared leaves and the 390 widths before calling the Settings family matched.
- The Build Plan docx has no #777 row.
