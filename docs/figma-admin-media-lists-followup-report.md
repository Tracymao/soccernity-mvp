# Figma follow-up: Media radius and list "Load more" buttons (S-FOLLOWUP)

2026-11-29. Figma and docs only. Decision Log #633, build register section 205.
Founder decision: code is the source of truth; these frames and the code PRs are being aligned.

## Changes

| Frame | Node | Property | Before | After |
|---|---|---|---|---|
| 916:2362 Media Upload step 1 | Drop zone 7462:81297 | radius | 10 | 12 |
| 917:24 Media Upload step 2 | Drop zone 7462:81306 | radius | 10 | 12 |
| 396:442 Media Preview | Preview 7462:81328 | radius | 10 | 12 |
| 123:56 Articles | Button - Load more 7228:71739 | height / padding / text | 29 / 0, 12 / 12 SemiBold | 32 / 5, 12 / 13 Medium |
| 128:488 Categories | Button - Load more 7229:71721 | height / padding / text | 29 / 0, 12 / 12 SemiBold | 32 / 5, 12 / 13 Medium |

- Radius blocks: size, position and fill unchanged (drop zones 480x116, preview 480x300). No inner clipped image or fill carried radius 10 (the preview rectangle is 0, the drop zone icons are 4).
- Buttons: both stay outline, at x 301 (articles y 794, categories y 690). Horizontal sizing changed from fixed to hug; the width is still 92.
- Frame heights unchanged at 1184. Last block bottom: 826 (Articles), 722 (Categories); plus 45 is under the 1184 minimum.

## Checks

| Check | Result |
|---|---|
| Top-level nodes on page 0:1 | 2050, same before and after (no frames added) |
| Hash over first 2027 filtered ids | 1857274486, same as baseline, before and after |
| Queue content 5794:8710 | 1100x620 |
| Report Detail content (in 5796:8635) | 1098x1282 |
| Appeal Review content (in 5796:8753) | 1098x1455 |
| Five touched frames | 1440x1184 each |
| Overlaps between visible direct children (Shell excluded) | none |
| Unbound solid fills | only "Rectangle 223" in the Shell, on all five |
| Text under 12px | none |
| Uppercase labels | none. The only all-capital matches are file size values ("4.1 MB", "820.0 KB", "12.4 MB") on 917:24 and 396:442 |

Screenshots of 123:56 and 396:442 were checked after the change.
