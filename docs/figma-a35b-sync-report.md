# A35-B: Figma follows the removal reason

Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`, light mode. Register Section 568, Decision Log #1040. Follows `docs/a35-removal-reason-report.md`.

## Result

- 47 report page frames have the new helper line.
- The audit log "Decision notes" frame has one new row.
- No new top-level frames. Nothing deleted. Hidden and ARCHIVED frames untouched.

| Check | Before | After |
|---|---|---|
| Top-level nodes | 8158 | 8158 |
| Standing hash (first 2027 ids, without `7230:71662`) | 3527024778 | 3527024778 |

## Helper line

Before, on all 47: "Saved only when you dismiss the report."

Each text layer stays on one line (20px high, 13px text, same style), so no card or frame changed size. The wording was chosen from the Remove Content button on the frame, with the two exceptions the task named.

The task expected about 64 frames. A search of the whole page found 47 layers with the old line, one per frame.

### After: "Saved with Remove Content or Dismiss Report. Only staff can read it, in the action log." (38 frames)

| Frame | Text layer | State |
|---|---|---|
| `5796:8635` | `8558:294539` | Report Detail & Action |
| `6672:27278` | `8558:294544` | Bad Faith Confirm |
| `6672:27349` | `8558:294549` | Legal Hold Confirm |
| `6672:27420` | `8558:294554` | Lift Hold Confirm |
| `6672:28898` | `8558:294559` | Legal Hold Active |
| `6870:30620` | `8558:294564` | Bad Faith Hold Active |
| `6947:41119` | `8558:294569` | reason category |
| `6947:41276` | `8558:294574` | older report, not categorised |
| `7011:57551` | `8558:294579` | Message target, edited |
| `7011:57728` | `8558:294584` | Message target, deleted by the sender |
| `7027:59180` | `8558:294589` | Message target, messages included |
| `7027:59472` | `8558:294594` | Message target, no messages included |
| `7041:60951` | `8558:294534` | Post target, Suspend offered |
| `7041:61123` | `8558:294599` | Comment target, Suspend offered |
| `7041:61295` | `8558:294604` | Message target, Suspend offered |
| `7042:61845` | `8558:294629` | Post target, Suspend confirm |
| `7045:62777` | `8558:294634` | Message target, context hidden |
| `8638:338848` | `8638:338950` | Action could not be recorded |
| `8638:339111` | `8638:339213` | Action saving |
| `8638:339375` | `8638:339477` | Concerns a minor |
| `8638:339638` | `8638:339740` | Escalation could not be recorded |
| `8638:339901` | `8638:340003` | Escalation saving |
| `8638:340161` | `8638:340263` | Escalated |
| `8638:340423` | `8638:340525` | Escalated, not yet reported |
| `8638:340684` | `8638:340786` | Public reporter |
| `8638:340980` | `8638:341082` | Escalation restricted |
| `8638:341506` | `8638:341608` | Reported through Contact Us |
| `8638:341766` | `8638:341868` | Public report, no contact given |
| `8638:342532` | `8638:342644` | Message loading |
| `8638:342803` | `8638:342915` | Message no longer available |
| `8638:344084` | `8638:344184` | Bad faith, saving |
| `8638:344385` | `8638:344485` | Bad faith, no account to hold |
| `8638:344687` | `8638:344787` | Bad faith, reason required |
| `8638:344987` | `8638:345093` | Lift hold, already lifted |
| `8638:345892` | `8638:346005` | Suspend, suspending |
| `8638:346180` | `8638:346293` | Comment suspend confirm |
| `8638:346466` | `8638:346579` | Message suspend confirm |
| `8638:346752` | `8638:346865` | Suspend, could not suspend |

### After: "Saved with Dismiss Report. Only staff can read it, in the action log." (9 frames)

| Frame | Text layer | State |
|---|---|---|
| `6878:31683` | `8638:343157` | From Contact Enquiry |
| `7041:61467` | `8558:294609` | User target |
| `7041:61631` | `8558:294614` | Bants room target |
| `7041:61798` | `8558:294619` | Team target |
| `7041:61965` | `8558:294624` | Fixture target |
| `8638:341243` | `8638:341345` | Remove Content not applicable |
| `8638:342030` | `8638:342125` | Unknown target kind |
| `8638:343158` | `8638:343218` | From Contact Enquiry, dismiss failed |
| `8638:343360` | `8638:343420` | From Contact Enquiry, enquiry gone |

## Audit log row

Frame `8580:299541`. New row `8699:437584`, copied from the "Content removed." row `8580:299654` and placed directly under it.

| Cell | Id | Text |
|---|---|---|
| Time | `8699:437585` | 18 Dec 2026, 11:30 |
| Actor | `8699:437586` | Dayo Founder |
| Action | `8699:437587` | Report actioned |
| Target type | `8699:437588` | Report |
| Target | `8699:437589` | Report #bbbbbbbb |
| Notes | `8699:437590` | Content removed. Reason: Repeated insults aimed at another player |

The row is 95px high. The table grew from 900 to 995, the content from 1052 to 1147, and the frame and its Admin Shell from 1398 to 1493. It overlaps no other top-level node.

The time (11:30) is sample data, between its neighbours. The reason has no closing full stop, to match the "Dismissed. Reason: Not against the rules" row.

## Checks

- After the edits, a search of all 8158 top-level nodes finds no "only when you dismiss" text. Hidden layers inside component instances were not searched.
- All 47 changed layers were read back: new wording, one line, inside their parent.
- Screenshots viewed: `5796:8635`, `7041:60951`, `7041:61631`, `8638:339111`, `8638:341243`, `8580:299541`. No clipped or overlapping text seen.

## One thing to know

`8638:341243` (Remove Content not applicable) has the Dismiss Report wording, as the task asked. The frame still shows a Post report with a Remove Content button. In the code, a post report always shows the Remove Content wording, so the frame and the app differ on this line. It can be changed back if the code should win here.
