# Guardian consent history, and the limits on asking a guardian

Shared by the three places a guardian is asked: a tournament player (`../tournaments`), a grassroots roster place (`../grassroots`) and a featured clip (`../public-talents`). It is not a Nest module: it is a table, three small files and a limiter that those modules use.

## The history table (`GuardianConsentEvent`)

One row per consent event. **Append only**: the application has an insert and reads, and no update or delete anywhere (`guardian-consent-history.append-only.spec.ts` reads the source and fails if a non-spec file calls update, upsert or delete on it, or writes it anywhere but `recordConsentEvent`).

| Column | Meaning |
|---|---|
| `kind` | `tournament_player`, `roster` or `talents` |
| `subjectId` | What was asked about, stable across a re-request: the `TournamentPlayer` id; the roster pair `teamId:userId` (the membership row is deleted on a cancel and a new one gets a new id); the post id |
| `event` | `requested`, `given`, `declined`, `withdrawn`, `cancelled` |
| `wordingVersion` | The version of the wording the guardian saw (`CONSENT_WORDING_VERSION` in `guardian-consent-history.constants.ts`) |
| `tokenHash` | sha256 of the whole link token the guardian used (or the new link, on a request). Never the token. `null` where no link was used (an organiser's own action) |
| `createdAt` | When |

**It holds no name, email address, IP address or user agent, and has no relation to `User`.** Because of that it **stays when a person's account is erased** (the anonymiser, the 30-day deletion and the anonymised-row purge never touch it). What it keeps is that a request, an answer, a withdrawal or a cancellation happened, when, about which registration id, under which wording version. If legal advice later says rows must also go, that is a decision to take, not something the code does today.

**Same transaction.** `recordConsentEvent(tx, ...)` is always called with the transaction client of the write it describes, so a change without its record, or a record without its change, cannot happen. Emails are still sent after the commit.

**What each flow records.**

| Flow | requested | given | declined | withdrawn | cancelled |
|---|---|---|---|---|---|
| Tournament player | add (when a link is sent), resend | guardian approves | guardian declines | guardian withdraws | organiser removes a registration whose consent was pending |
| Roster | organiser approves a minor's request, resend | guardian approves | guardian's "cancel" | none | organiser declines or removes a request that was waiting for the guardian |
| Talents (featured clip) | author turns it on and a guardian is asked | guardian approves | guardian says no to a pending request | guardian says no after approving | author turns it off while the guardian has not answered |

Not recorded (left as they were): an adult player's own consent and withdrawal, a link expiring, a registration released because the entry was withdrawn or the tournament was cancelled or finished, and a guardian replaced.

## Wording version

`CONSENT_WORDING_VERSION` is bumped by hand, in the same PR as any change to what the guardian is told or agrees to (not for a typo). The tournament statements have a tripwire (`TOURNAMENT_STATEMENTS_HASH`); the roster and Talents wording lives in the web pages and emails, so those two are bumped by hand with nothing to catch a miss.

## No asking again after a no

`guardianSaidNoRecently(db, kind, subjectId, now)`: true when a `declined` or `withdrawn` row for that subject is less than `NO_ASK_AGAIN_DAYS` (30) old. Used before a tournament player's guardian is asked again, before an organiser approves a roster request, and before a featured clip is put to a guardian. The manager sees `GUARDIAN_SAID_NO_RECENTLY_MESSAGE`.

## Limits on asking one guardian (`GuardianRequestBudget`, Redis)

Modelled on `GuardianLinkBudget` (`../auth/guardian-consent/guardian-link-budget.service.ts`): one Lua step checks and records every counter, a refusal records nothing, the address is a hash in the key, fixed 24-hour windows from the first counted request, and **Redis being down fails closed** (nothing is sent, Sentry is told).

| Limit | Default | Applies to |
|---|---|---|
| New consent requests per guardian address | 5 per 24 hours | a tournament add, a tournament or roster resend, a roster approval of a minor's request, across every tournament and roster. Not applied to featured clips |
| Resends per registration | 3 per 24 hours | the tournament resend and the roster resend, on top of the per-address cap |
| New withdraw links per registration | 3 per 24 hours | a guardian asking for a tournament withdraw link again (`reserveWithdrawLink`); its own counter, not shared with the rows above, no per-address cap. It writes no history row |

The route-level limit per client IP on the two resend routes is unchanged (5 per 15 minutes, `GuardianWithdrawalRateLimit`). A reservation is made inside the transaction and given back if the transaction does not commit.

## The token in the address bar

`link-token.util.ts` (`guardianLinkToken`): the guardian GET routes read the token from the `X-Consent-Token` header first and `?token=` second (links already sent keep working). New emails put the token after `#`; the pages read it with `useLinkToken` and send it in the header. Every one of these responses is `no-store`.
