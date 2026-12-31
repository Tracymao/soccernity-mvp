# Figma full pass: closeout (FA-3 run 30, 2026-12-31)

Both ledgers have no rows left. This is the closing check the brief asks for: every visible text on page `0:1` against every user-facing string in `apps/web/src` and `apps/admin/src`.

## Result

| | Strings |
|---|---|
| User-facing strings found in the code | 5,274 |
| Found on a frame, first pass | 4,630 |
| Found on a frame, second pass (punctuation and entities ignored) | 39 |
| Covered by frames drawn or corrected in this check | 9 |
| Listed below with a reason | 596 |

## Method and its limits

- The strings were read from 582 source files with the TypeScript parser. The parser also picks up some things that are not page text; they are listed under "Not page text".
- Frame text was read from page `0:1`, leaving out design-note frames, ARCHIVED frames and hidden layers.
- A match means the words are on some frame. It does not prove they are on the right frame; that was the job of the row-by-row ledger passes.
- Reasons under "Reviewed one by one" were checked individually. The other groups were assigned by rule from where the string sits in the code and from the ledger wording. They were not checked one by one.
- A few strings were already on a frame and the matcher missed them. Two are noted below; there may be others among the rule-assigned ones.

## Frames added or corrected by this check

| Frame | Change |
|---|---|
| 8718:428963 | new: report detail, "Remove this content?" confirm box |
| 8718:429243 | new: report detail, "Warn this user?" confirm box |
| 8718:429523 | new: report detail, "Dismiss this report?" confirm box |
| 8718:429803 | new: report detail, "Deactivate this room?" confirm box |
| 8718:430077 | new: generate fixtures, "Your role cannot generate fixtures." |
| 8625:317862, 6752:29980, 6752:30141 | corrected: guardian details note now says a second approver has to approve first |

The four confirm boxes had no frame at all, although the ledger had no row left.

## Unmatched strings

### Reviewed one by one (62)

| Where | String | Reason |
|---|---|---|
| `web/api/auth.ts:220` | This account has been deactivated. | not shown: the login page goes to the Inactive Account page instead |
| `web/api/auth.ts:268` | Invalid or expired consent token | not shown: the server sentence is compared against it and replaced with the page's own |
| `web/api/dataExport.ts:98` | Couldn't start the data export | not shown: the page uses its own sentence when the server answers with an error |
| `web/api/dataExport.ts:107` | Couldn't check the data export | not shown: the page uses its own sentence when the server answers with an error |
| `web/api/dataExport.ts:116` | Couldn't download the data export | not shown: the page uses its own sentence when the server answers with an error |
| `web/api/postMedia.ts:228` | The upload didn't go through. | another wording of the upload tile error (drawn 6847:30053 with the connection sentence) |
| `web/api/postMedia.ts:232` | Upload cancelled | not shown: the name of a cancelled request |
| `web/api/sports.ts:396` | Log in to set a kickoff alert. | not shown: the alert button shows its own error state |
| `web/api/twoFactor.ts:74` | Two-factor authentication is already on. | not shown: the page reloads the two-factor status instead |
| `web/api/users.ts:420` | The upload was cancelled. | not shown: the name of a cancelled request |
| `web/components/BackToTop/backToTopRoutes.ts:26` | Coming soon page | internal note in a route table, not page text |
| `web/layout/Footer.tsx:50` | LinkedIn | not shown: this social link has no address, so the footer leaves it out |
| `web/pages/BanterPage.tsx:478` | No rooms yet. | other wording of the empty room list (drawn 8698:426783) |
| `web/pages/GrassrootsFixturePage.tsx:573` | AWAITING REPLY | one value of the fixture status tag; drawn with other values |
| `web/pages/GrassrootsScheduleFixturePage.tsx:396` | Opponent name | screen-reader name of a field |
| `web/pages/GuardianConsentConfirmPage.tsx:424` | (age {}) | drawn: seen on inspection in 8647:393273 with a number |
| `web/pages/banter/banterFilters.ts:70` | To {} | piece of a filter label built from a date |
| `web/pages/community/PostCard.tsx:503` | Report comment | screen-reader name of a control |
| `web/pages/competitions/competitionCopy.ts:187` | Saved: {} {}, {} {} | screen-reader announcement after saving |
| `web/pages/grassroots/tournaments/BracketView.tsx:26` | · Leg {} | piece of a match label (leg number) |
| `web/pages/grassroots/tournaments/TournamentPage.tsx:129` | matches &ldquo; | piece of a sentence built from a search word |
| `web/pages/messages/actions/ActionUi.tsx:342` | Report message | screen-reader name of a control |
| `web/pages/search/FixturesPanel.tsx:89` | Refresh fixtures | screen-reader name of an icon button |
| `web/pages/search/SuggestedPeoplePanel.tsx:113` | Refresh suggestions | screen-reader name of an icon button |
| `web/pages/search/TrendingNewsPanel.tsx:56` | Refresh news | screen-reader name of an icon button |
| `web/pages/search/TrendsForYou.tsx:61` | Refresh trends | screen-reader name of an icon button |
| `web/pages/search/VideosCarousel.tsx:188` | Video by {} | image description of a video tile |
| `web/pages/sports-hub/MatchCentrePage.tsx:567` | Champions League place | title and screen-reader text of a coloured table zone; the zones are drawn |
| `web/pages/sports-hub/MatchCentrePage.tsx:568` | Europa League place | title and screen-reader text of a coloured table zone; the zones are drawn |
| `web/pages/sports-hub/MatchCentrePage.tsx:569` | Relegation place | title and screen-reader text of a coloured table zone; the zones are drawn |
| `web/pages/sports-hub/MomentumChart.tsx:129` | – followed by {} at {}’ | hover readout on the momentum chart |
| `web/pages/sports-hub/SummaryTimeline.tsx:10` | Penalty goal | hover title of a timeline icon |
| `web/pages/sports-hub/SummaryTimeline.tsx:53` | (OG) | suffix after an own-goal scorer; the same row is drawn with "(pen)" |
| `web/pages/talents/GuardianFeaturePage.tsx:65` | Video from {} | image or video description |
| `admin/api/adminActionLog.ts:172` | Tournament player emergency contact not shown | label of one action type in the activity log; the list is drawn with other actions |
| `admin/api/suspectedIllegal.ts:44` | National Center for Missing & Exploited Children (NCMEC) | options inside a closed dropdown |
| `admin/api/suspectedIllegal.ts:45` | National hotline in the INHOPE network | options inside a closed dropdown |
| `admin/api/tournaments.ts:266` | Not a document that shows a date of birth | one choice in the age proof rejection reasons; the panel is drawn (8533:294146) |
| `admin/pages/articles/ArticleImagesEditor.tsx:229` | Choose an image from the library | screen-reader name of a control |
| `admin/pages/articles/CoverImagePicker.tsx:51` | Choose a cover image | screen-reader name of a control |
| `admin/pages/contest/ContestImpressionsPage.tsx:157` | {} to {} | piece of a sentence built from dates and numbers |
| `admin/pages/contest/ContestImpressionsPage.tsx:170` | at {} | piece of a sentence built from dates and numbers |
| `admin/pages/contest/contestShared.tsx:65` | Entries open | one value of the contest week status label; the label is drawn with other values |
| `admin/pages/contest/contestShared.tsx:96` | Week {} · Phase 1 · entries | one value of the contest week status label; the label is drawn with other values |
| `admin/pages/contest/contestShared.tsx:100` | Week {} · forfeited | one value of the contest week status label; the label is drawn with other values |
| `admin/pages/contest/contestShared.tsx:102` | Between weeks {} and {} | one value of the contest week status label; the label is drawn with other values |
| `admin/pages/media-review/MediaApproveConfirmDialog.tsx:21` | The cover photo is published on the profile. Nobody is told. | cover photo wording of the approve box (drawn for a picture, 8670:365986) |
| `admin/pages/media-review/MediaReviewItemPage.tsx:529` | on {} | piece of a sentence built from a date |
| `admin/pages/media-review/MediaReviewItemPage.tsx:602` | No labels (the check did not run, or found nothing above its threshold). | empty case of the automatic check line (item page drawn with labels, 8637:333871) |
| `admin/pages/moderation/ActionConfirmDialog.tsx:50` | The report is closed with no action. Nobody is told. | wording of the Dismiss report box when the report came from a Contact Us enquiry; the box is drawn with the other wording (8718:429523), this one is not |
| `admin/pages/moderation/ContextMessagesCard.tsx:146` | Original: “ | drawn: seen on inspection in 7027:59180 (the matcher missed it) |
| `admin/pages/moderation/EscalateEnquiryDialog.tsx:78` | Enquiry # | the reference number at the start of a sentence that is drawn |
| `admin/pages/moderation/holdActions.tsx:79` | Report # | the reference number at the start of a sentence that is drawn |
| `admin/pages/search/SearchPage.tsx:65` | Target user ID | one value of the "matched on" line of a search result |
| `admin/pages/search/SearchPage.tsx:453` | {} {} in {} {} | piece of a sentence built from counts |
| `admin/pages/settings/RoleFormPages.tsx:379` | by {} | piece of a sentence built from a name |
| `admin/pages/talents/TalentWeekPage.tsx:340` | I have checked this clip by @{}. Add it to the homepage? | the browser's own confirm box, not a page element |
| `admin/pages/tournaments/matches/StandingsPage.tsx:27` | in {} | piece of a sentence |
| `admin/pages/users/CorrectDobPage.tsx:84` | No change to the guardian request | one value of the outcome line on the "Applied" screens |
| `admin/pages/users/DobApproveConfirmDialog.tsx:37` | {}, and any guardian consent request still waiting is cancelled. A guardian who had given consent is emaile... | other wordings of the second-approver box (drawn 8670:365880) |
| `admin/pages/users/DobApproveConfirmDialog.tsx:41` | {}. Unless the account is waiting to be deleted, a consent request is emailed to the guardian and the accou... | other wordings of the second-approver box (drawn 8670:365880) |
| `admin/pages/users/InviteMembersPage.tsx:141` | · Left out before sending (not an email address) | one wording of the invite result line (drawn 8630:327709) |

### Another wording of a state that has a frame (134)

| Where | String | Reason |
|---|---|---|
| `web/api/auth.ts:194` | Could not reach the Soccernity server. Please try again shortly. | another wording of ledger state login-error-wrong-password (frame 8644:388093) |
| `web/api/auth.ts:226` | Something went wrong signing you in. | another wording of ledger state login-error-wrong-password (frame 8644:388093) |
| `web/api/auth.ts:231` | Too many sign-in attempts. Please wait a little while and try again. | another wording of ledger state login-error-wrong-password (frame 8644:388093) |
| `web/api/auth.ts:486` | Couldn't update the guardian email. Please try again. | another wording of ledger state change-guardian-email-error (frame 8647:392665) |
| `web/api/auth.ts:844` | Couldn't reactivate your account. Please try again shortly. | another wording of ledger state inactive-account-choices-error (frame 8647:389130) |
| `web/api/auth.ts:991` | Couldn't reach the Soccernity server. The account service may not be available yet. Try again shortly. | another wording of ledger state signup-register-error (frame 8644:390641) |
| `web/api/auth.ts:1009` | Registration failed ({}). | another wording of ledger state signup-register-error (frame 8644:390641) |
| `web/api/banter.ts:183` | Couldn't load rooms ({}). | another wording of ledger state banter-load-more-error (frame 8698:412458) |
| `web/api/contest.ts:332` | Couldn't record your vote ({}). | another wording of ledger state contest-voting-vote-error (frame 8682:389806) |
| `web/api/contest.ts:339` | Couldn't remove your vote ({}). | another wording of ledger state contest-voting-vote-error (frame 8682:389806) |
| `web/api/moderation.ts:126` | Couldn't submit that report ({}). | another wording of ledger state community-report-dialog-error (frame 6946:40720) |
| `web/api/moderation.ts:141` | You're sending reports too quickly. Please wait a moment and try again. | another wording of ledger state community-report-dialog-error (frame 6946:40720) |
| `web/api/moderation.ts:142` | Please log in again to send a report. | another wording of ledger state community-report-dialog-error (frame 6946:40720) |
| `web/api/moderation.ts:143` | Couldn't submit that report. Check your choices and try again. | another wording of ledger state community-report-dialog-error (frame 6946:40720) |
| `web/api/search.ts:128` | Couldn't search ({}). | another wording of ledger state new-message-error (frame 7761:156923) |
| `web/api/tournamentMatches.ts:289` | Couldn't load the matches ({}). | another wording of ledger state tournament-fixtures-error (frame 7951:195862) |
| `web/api/tournamentMatches.ts:350` | Couldn't load the table ({}). | another wording of ledger state tournament-tables-error (frame 7951:196211) |
| `web/api/tournamentMatches.ts:368` | Couldn't load the bracket ({}). | another wording of ledger state tournament-bracket-error (frame 7951:196477) |
| `web/api/tournamentMatches.ts:413` | Couldn't load your fixtures ({}). | another wording of ledger state tournament-entry-fixtures-error (frame 8690:408211) |
| `web/api/tournamentMatches.ts:461` | Couldn't load the team sheet ({}). | another wording of ledger state tournament-team-sheet-error (frame 8690:408808) |
| `web/api/twoFactor.ts:77` | Two-factor authentication is not on. | another wording of ledger state two-factor-settings-turn-off-wrong-password (frame 8710:428976) |
| `web/api/twoFactor.ts:96` | Couldn’t start two-factor setup. | another wording of ledger state two-factor-settings-start-wrong-password (frame 8710:428500) |
| `web/api/twoFactor.ts:108` | Couldn’t make new backup codes. | another wording of ledger state two-factor-settings-new-codes-wrong-password (frame 8713:429276) |
| `web/api/twoFactor.ts:114` | Couldn’t turn off two-factor authentication. | another wording of ledger state two-factor-settings-turn-off-wrong-password (frame 8710:428976) |
| `web/api/users.ts:380` | That took too long. Check your connection and try again. | another wording of ledger state edit-profile-picture-upload-error (frame 6799:29418) |
| `web/api/users.ts:435` | Couldn't upload that picture ({}). | another wording of ledger state create-profile-image-error (frame 6799:29418) |
| `web/api/users.ts:461` | Couldn't remove that picture ({}). | another wording of ledger state create-profile-image-error (frame 6799:29418) |
| `web/pages/CommunityGroupsPage.tsx:185` | Couldn't load more groups. | another wording of ledger state community-groups-load-more-error (frame 7755:148819) |
| `web/pages/CreateCommunityGroupPage.tsx:98` | Couldn't create that group. | another wording of ledger state community-group-create-error (frame 7755:152371) |
| `web/pages/CreateProfilePage.tsx:215` | Couldn't save your profile. Please try again. | another wording of ledger state create-profile-error (frame 8648:394449) |
| `web/pages/ForgotPasswordPage.tsx:32` | Too many requests. Please wait a little while and try again. | another wording of ledger state forgot-password-error (frame 8647:387616) |
| `web/pages/GrassrootsFixturePage.tsx:245` | Couldn't cancel the fixture. | another wording of ledger state grassroots-fixture-action-error (frame 8689:399244) |
| `web/pages/GrassrootsFixturePage.tsx:268` | This fixture has already been answered. | another wording of ledger state grassroots-fixture-action-error (frame 8689:399244) |
| `web/pages/GrassrootsFixturePage.tsx:271` | Couldn't withdraw it. Try again. | another wording of ledger state grassroots-fixture-action-error (frame 8689:399244) |
| `web/pages/GrassrootsFixturePage.tsx:297` | Couldn't save the result. | another wording of ledger state grassroots-fixture-action-error (frame 8689:399244) |
| `web/pages/GrassrootsRegisterTeamPage.tsx:131` | Couldn't register that team. | another wording of ledger state grassroots-register-error (frame 8686:399157) |
| `web/pages/GrassrootsScheduleFixturePage.tsx:185` | Couldn't schedule that fixture. | another wording of ledger state grassroots-schedule-error-message (frame 7607:140259) |
| `web/pages/GrassrootsTeamPage.tsx:277` | Couldn't decline that fixture. Please try again. | another wording of ledger state grassroots-team-waiting-accept-error (frame 8688:400088) |
| `web/pages/GrassrootsTeamPage.tsx:603` | Load more fixtures | another wording of ledger state grassroots-team-page (frame 6373:17444) |
| `web/pages/GuardianConsentConfirmPage.tsx:102` | This link is invalid or has expired. Ask the account holder to resend the approval request from their account. | another wording of ledger state guardian-confirm-error (frame 8648:390261) |
| `web/pages/GuardianConsentConfirmPage.tsx:161` | Anything {name} chooses to post | another wording of ledger state guardian-confirm-form (frame 5108:6629) |
| `web/pages/GuardianConsentConfirmPage.tsx:173` | {possessive} profile will not be indexed by Google or shown to logged-out visitors. | another wording of ledger state guardian-confirm-form (frame 5108:6629) |
| `web/pages/GuardianConsentConfirmPage.tsx:177` | Only accounts {name} follows can start a direct message. | another wording of ledger state guardian-confirm-form (frame 5108:6629) |
| `web/pages/GuardianConsentConfirmPage.tsx:189` | {name} named you as their parent or guardian. | another wording of ledger state guardian-confirm-form (frame 5108:6629) |
| `web/pages/InactiveAccountPage.tsx:125` | Couldn't reactivate your account. Please try again. | another wording of ledger state inactive-account-choices-error (frame 8647:389130) |
| `web/pages/InactiveAccountPage.tsx:175` | This step has expired. Select Delete account to try again. | another wording of ledger state inactive-account-choices-error (frame 8647:389130) |
| `web/pages/InactiveAccountPage.tsx:194` | This step has expired. Select Activate account to try again. | another wording of ledger state two-factor-code-error (frame 8644:389415) |
| `web/pages/LoginPage.tsx:139` | Something went wrong signing you in. Please try again. | another wording of ledger state login-error-wrong-password (frame 8644:388093) |
| `web/pages/LoginPage.tsx:155` | Your sign-in expired. Please log in again. | another wording of ledger state login-error-wrong-password (frame 8644:388093) |
| `web/pages/MessagesPage.tsx:126` | Couldn't load more conversations. | another wording of ledger state community-messages-window-load-more-error (frame 8655:353684) |
| `web/pages/NotificationCentrePage.tsx:258` | A new week | another wording of ledger state contest-entries-so-far-populated (frame 2072:5584) |
| `web/pages/NotificationCentrePage.tsx:588` | Couldn't load more notifications. | another wording of ledger state notifications-load-more-error (frame 8664:377789) |
| `web/pages/OtherProfilePage.tsx:230` | Couldn't unmute that person. | another wording of ledger state profile-other-mute-error (frame 8664:360090) |
| `web/pages/ProfilePage.tsx:141` | Couldn't load that list. | another wording of ledger state profile-own-followers-error (frame 8661:358038) |
| `web/pages/ReportPage.tsx:45` | A user account | another wording of ledger state report-empty (frame 6947:39713) |
| `web/pages/ReportPage.tsx:46` | A Bants room | another wording of ledger state report-empty (frame 6947:39713) |
| `web/pages/SearchTrendingPage.tsx:401` | No posts found. | another wording of ledger state search-results-group-empty (frame 8678:382755) |
| `web/pages/banter/BanterJoinButton.tsx:113` | Couldn't remove this room from My Bants. | another wording of ledger state banter-room-add-error (frame 8703:409518) |
| `web/pages/banter/BanterJoinButton.tsx:116` | Couldn't leave that room. | another wording of ledger state banter-join-error (frame 8698:421040) |
| `web/pages/banter/CreateTopicDialog.tsx:135` | Couldn't create that room. | another wording of ledger state banter-create-dialog-error (frame 8703:414577) |
| `web/pages/clubs/ClubJoinButton.tsx:40` | Couldn't leave that club. | another wording of ledger state clubs-join-error (frame 8703:422873) |
| `web/pages/community/MediaElement.tsx:31` | Video attached to this post | another wording of ledger state competition-enter-post-states (frame 8683:392578) |
| `web/pages/community/MediaUploadTray.tsx:49` | That file wasn't approved before | another wording of ledger state community-media-error-already-under-review (frame 8655:351799) |
| `web/pages/community/OwnPostMenu.tsx:177` | People who follow me | another wording of ledger state community-post-comment-settings (frame 7747:148199) |
| `web/pages/community/PostCard.tsx:158` | Couldn't update that comment. | another wording of ledger state community-post-comment-add-error (frame 8651:352459) |
| `web/pages/community/PostCard.tsx:263` | Couldn't load more comments. | another wording of ledger state community-post-comments-load-more-error (frame 8651:352157) |
| `web/pages/community/PostComposer.tsx:166` | Your entry was sent, but we could not save "Feature on Home". Try it from the post menu. | another wording of ledger state community-composer-contest-entry-error (frame 8025:245829) |
| `web/pages/community/PostMedia.tsx:108` | That file isn’t available to report any more. | another wording of ledger state community-media-report-error (frame 6858:30635) |
| `web/pages/community/PostMedia.tsx:110` | Couldn’t send that report. | another wording of ledger state community-media-report-error (frame 6858:30635) |
| `web/pages/community/PostMedia.tsx:294` | Video not approved | another wording of ledger state community-own-media-rejected (frame 6849:29719) |
| `web/pages/community/PostMedia.tsx:302` | Your post stays hidden from other people until every video has been approved. Remove this video or choose a... | another wording of ledger state community-own-media-rejected (frame 6849:29719) |
| `web/pages/community/messages/CommunityMessages.tsx:173` | Couldn’t load more conversations. | another wording of ledger state community-messages-window-load-more-error (frame 8655:353684) |
| `web/pages/community/useMediaUploads.ts:232` | You can add up to {} pictures to a post. | another wording of ledger state community-media-notice-one-video (frame 8655:351988) |
| `web/pages/community/writeRefusal.tsx:86` | You can&rsquo;t do that right now. | another wording of ledger state community-post-comment-refused (frame 8651:352611) |
| `web/pages/community-groups/GroupJoinButton.tsx:63` | Couldn't leave that group. | another wording of ledger state community-group-join-error (frame 8705:418302) |
| `web/pages/competitions/competitionCopy.ts:49` | Entries are scored by Soccernity. | another wording of ledger state competition-detail-open-can-enter (frame 7553:109023) |
| `web/pages/competitions/competitionCopy.ts:86` | That didn’t work. Please try again. | another wording of ledger state competition-enter-refused (frame 7574:114950) |
| `web/pages/competitions/competitionCopy.ts:99` | Previous entry | another wording of ledger state competition-predict-multi-entry (frame 7557:109818) |
| `web/pages/competitions/competitionCopy.ts:100` | Next entry | another wording of ledger state competition-predict-multi-entry (frame 7557:109818) |
| `web/pages/competitions/competitionCopy.ts:101` | That entry isn’t available. | another wording of ledger state competition-predict-closed (frame 8683:393615) |
| `web/pages/competitions/competitionCopy.ts:164` | That post can’t be entered. | another wording of ledger state competition-enter-refused (frame 7574:114950) |
| `web/pages/competitions/competitionCopy.ts:165` | That post is no longer available. | another wording of ledger state competition-enter-refused (frame 7574:114950) |
| `web/pages/competitions/competitionCopy.ts:166` | You can only enter your own post. | another wording of ledger state competition-enter-refused (frame 7574:114950) |
| `web/pages/competitions/competitionCopy.ts:182` | This is your last entry for this competition. | another wording of ledger state competition-enter-confirm (frame 7558:110758) |
| `web/pages/competitions/competitionCopy.ts:199` | Your account can’t enter competitions right now. | another wording of ledger state competition-detail-closed (frame 7554:109137) |
| `web/pages/competitions/competitionCopy.ts:201` | Verify your email address to enter. | another wording of ledger state competition-detail-closed (frame 7554:109137) |
| `web/pages/competitions/competitionCopy.ts:202` | Finish setting up your profile to enter. | another wording of ledger state competition-detail-closed (frame 7554:109137) |
| `web/pages/contest/PastContestPage.tsx:63` | Couldn’t load this contest. Please try again shortly. | another wording of ledger state contest-past-detail-not-found (frame 8682:391636) |
| `web/pages/grassroots/tournaments/AddTournamentPlayersPage.tsx:176` | Couldn’t add that player. | another wording of ledger state tournament-add-players-row-error (frame 7821:173234) |
| `web/pages/grassroots/tournaments/EnterTeamPage.tsx:193` | Couldn't send that entry. | another wording of ledger state tournament-enter-error-message (frame 7779:164230) |
| `web/pages/grassroots/tournaments/EntryMatchesPanel.tsx:147` | Time to be confirmed | another wording of ledger state tournament-fixtures-list (frame 7858:182455) |
| `web/pages/grassroots/tournaments/MyEntriesSection.tsx:52` | Couldn't withdraw that entry. | another wording of ledger state grassroots-my-entries-withdraw-error (frame 8686:397569) |
| `web/pages/grassroots/tournaments/ResultReport.tsx:59` | Couldn’t send your report. | another wording of ledger state tournament-result-report-error (frame 8690:410972) |
| `web/pages/grassroots/tournaments/TeamSheetEditor.tsx:127` | Shirt numbers are whole numbers. Check {}. | another wording of ledger state tournament-team-sheet-validation (frame 8690:409468) |
| `web/pages/grassroots/tournaments/TeamSheetEditor.tsx:129` | Shirt numbers must be different whole numbers from {} to {}. | another wording of ledger state tournament-team-sheet-validation (frame 8690:409468) |
| `web/pages/grassroots/tournaments/TeamSheetEditor.tsx:151` | Couldn’t save the team sheet. | another wording of ledger state tournament-team-sheet-save-error (frame 7856:181872) |
| `web/pages/grassroots/tournaments/TournamentPlayersPanel.tsx:65` | Couldn’t remove that player. | another wording of ledger state tournament-entry-players-action-error (frame 7821:171221) |
| `web/pages/grassroots/tournaments/TournamentPlayersPanel.tsx:80` | Couldn’t send the link. | another wording of ledger state tournament-entry-players-action-error (frame 7821:171221) |
| `web/pages/guardian-consent/CardVerificationPanel.tsx:48` | That card could not be verified. Please try another card. | another wording of ledger state guardian-confirm-card-error (frame 8648:392205) |
| `web/pages/guardian-consent/CardVerificationPanel.tsx:56` | Verification could not be completed. Please try again. | another wording of ledger state guardian-confirm-card-error (frame 8648:392205) |
| `web/pages/guardian-consent/CardVerificationPanel.tsx:116` | Card verification could not be started. | another wording of ledger state guardian-confirm-card-start-error (frame 8648:391357) |
| `web/pages/guardian-consent/ChangeGuardianEmailPage.tsx:105` | Enter a valid email address for your guardian. | another wording of ledger state signup-guardian-details-error (frame 8644:390293) |
| `web/pages/leaderboard/ContestBoard.tsx:83` | Week {} voting is open. Votes lock at {}. | another wording of ledger state leaderboard-contest-winners (frame 5556:7529) |
| `web/pages/leaderboard/ContestBoard.tsx:85` | Week {} was forfeited: there is nothing to vote on. | another wording of ledger state leaderboard-contest-winners (frame 5556:7529) |
| `web/pages/leaderboard/ContestBoard.tsx:95` | No final this month: no weekly winner came through. | another wording of ledger state leaderboard-contest-no-winner (frame 8680:389063) |
| `web/pages/leaderboard/rankChange.ts:35` | No rank change figure for the last 7 days | another wording of ledger state leaderboard-overall (frame 6838:29800) |
| `web/pages/leaderboard/rankChange.ts:38` | Rank unchanged over the last 7 days | another wording of ledger state leaderboard-overall (frame 6838:29800) |
| `web/pages/leaderboard/rankChange.ts:42` | Up {} over the last 7 days | another wording of ledger state leaderboard-overall (frame 6838:29800) |
| `web/pages/leaderboard/rankChange.ts:44` | Down {} over the last 7 days | another wording of ledger state leaderboard-overall (frame 6838:29800) |
| `web/pages/messages/actions/messageActionRules.ts:98` | This message can’t be edited. | another wording of ledger state conversation-edit-error (frame 6979:47702) |
| `web/pages/messages/actions/messageActionRules.ts:99` | Only the sender can edit a message. | another wording of ledger state conversation-edit-error (frame 6979:47702) |
| `web/pages/messages/actions/messageActionRules.ts:102` | Only the sender can delete a message for everyone. | another wording of ledger state conversation-delete-error (frame 6979:48527) |
| `web/pages/profile/EditProfileModal.tsx:183` | A username can't be removed. You can change it to a different one. | another wording of ledger state edit-profile-username-invalid (frame 8663:359599) |
| `web/pages/profile/EditProfileModal.tsx:388` | e.g. goalie_9 | another wording of ledger state edit-profile-form (frame 1466:15934) |
| `web/pages/profile/usernameReviewCopy.ts:53` | There is no username removal to ask a review of. | another wording of ledger state username-review-error-could-not-send (frame 6956:46200) |
| `web/pages/search/FixturesPanel.tsx:54` | Couldn't load fixtures right now. | another wording of ledger state search-sport-tab-error (frame 8678:386774) |
| `web/pages/search/NewsTab.tsx:12` | Couldn't load news right now. | another wording of ledger state search-news-tab-error (frame 8678:385491) |
| `web/pages/search/NewsTab.tsx:34` | No news for “{}”. | another wording of ledger state search-news-tab-empty (frame 8678:385764) |
| `web/pages/search/SuggestedPeoplePanel.tsx:84` | Couldn't load suggestions right now. | another wording of ledger state search-rails-error (frame 8678:388071) |
| `web/pages/search/VideosCarousel.tsx:97` | Couldn't load videos right now. | another wording of ledger state search-videos-error (frame 8678:383628) |
| `web/pages/settings/AccountInformationPage.tsx:30` | Saving changes isn’t available until your guardian has approved your account. | another wording of ledger state account-information-form-error (frame 8708:420231) |
| `web/pages/settings/AccountInformationPage.tsx:31` | Verify your email address before you save changes. | another wording of ledger state account-information-form-error (frame 8708:420231) |
| `web/pages/settings/ChangeEmailPage.tsx:53` | We couldn’t send the link right now. Try again later. | another wording of ledger state change-email-form-error (frame 8708:421355) |
| `web/pages/settings/ClubRepresentationPage.tsx:95` | Couldn't save your represented club. Try again. | another wording of ledger state which-club-save-failed (frame 7763:156458) |
| `web/pages/settings/DeleteAccountPage.tsx:52` | Your account is scheduled for deletion. It will be permanently deleted unless you sign back in within 30 days. | another wording of ledger state delete-account-done (frame 7762:169460) |
| `web/pages/settings/TwoFactorAuthPage.tsx:101` | Authenticator app: {} | another wording of ledger state two-factor-settings-off (frame 2926:8294) |
| `web/pages/settings/TwoFactorAuthPage.tsx:333` | 1 backup code left. | another wording of ledger state two-factor-settings-on (frame 7673:145161) |
| `web/pages/settings/TwoFactorAuthPage.tsx:382` | QR code for your authenticator app | another wording of ledger state two-factor-settings-scan (frame 6655:2) |
| `web/pages/signup/AgeGateStep.tsx:92` | Select the country you live in. | another wording of ledger state signup-age-gate-error (frame 8644:390179) |
| `web/pages/sports-hub/SummaryTimeline.tsx:51` | Unknown scorer | another wording of ledger state mc-summary-populated (frame 632:943) |
| `web/pages/twoFactor/TwoFactorRecoveryRequest.tsx:121` | Recovery isn’t available right now. Please try again in a few minutes. | another wording of ledger state two-factor-recovery-request-error (frame 8644:389545) |
| `admin/pages/contest/ContestFormPage.tsx:487` | Did not run. This contest was created after the week opened, so it has no task or watch limit. | another wording of ledger state admin-contest-form-edit-late-start (frame 8620:313719) |
| `admin/pages/search/SearchPage.tsx:64` | Reporter user ID | another wording of ledger state admin-search-results-capped-both-groups (frame 8641:342424) |
| `admin/pages/users/UserDetailPage.tsx:111` | &rsquo;s account. | another wording of ledger state admin-dob-requests-restricted (frame 8626:319690) |

### API client wording, used only when the server sends no message (101)

**API client wording used only when the server sends no message of its own** (101)

- `web/api/auth.ts:436` Couldn't load your guardian consent status ({}).
- `web/api/auth.ts:511` Couldn't send that request ({}).
- `web/api/banter.ts:152` Couldn't create that room ({}).
- `web/api/banter.ts:203` Couldn't search rooms ({}).
- `web/api/banter.ts:217` Couldn't load your rooms ({}).
- `web/api/banter.ts:228` Couldn't load that room ({}).
- `web/api/banter.ts:238` Couldn't join that room ({}).
- `web/api/banter.ts:248` Couldn't leave that room ({}).
- `web/api/banter.ts:275` Couldn't post in that room ({}).
- `web/api/banter.ts:292` Couldn't load this room's posts ({}).
- `web/api/banter.ts:310` Couldn't change the room status ({}).
- `web/api/banter.ts:330` Couldn't add the topic ({}).
- `web/api/banter.ts:348` Couldn't load topics ({}).
- `web/api/banter.ts:363` Couldn't remove the topic ({}).
- `web/api/clubs.ts:136` Couldn't load your clubs ({}).
- `web/api/clubs.ts:159` Couldn't load that club ({}).
- `web/api/clubs.ts:188` Couldn't load this club's feed ({}).
- `web/api/clubs.ts:226` Couldn't load this club's members ({}).
- `web/api/clubs.ts:252` Couldn't join that club ({}).
- `web/api/clubs.ts:276` Couldn't leave that club ({}).
- `web/api/community-groups.ts:158` Couldn't create that group ({}).
- `web/api/community-groups.ts:194` Couldn't load that group ({}).
- `web/api/community-groups.ts:220` Couldn't load this group's members ({}).
- `web/api/community-groups.ts:230` Couldn't join that group ({}).
- `web/api/community-groups.ts:241` Couldn't leave that group ({}).
- `web/api/competitions.ts:214` Couldn't load competitions ({}).
- `web/api/competitions.ts:237` The request was refused ({}).
- `web/api/contest.ts:275` Couldn't load the contest ({}).
- `web/api/contest.ts:304` Couldn't load past contests ({}).
- `web/api/contest.ts:311` Couldn't load that contest ({}).
- `web/api/contest.ts:324` Couldn't load the entries ({}).
- `web/api/contest.ts:350` Couldn't submit that contest entry ({}).
- `web/api/contest.ts:424` Couldn't load the final week ({}).
- `web/api/contest.ts:440` Couldn't record that view ({}).
- `web/api/contest.ts:446` Couldn't load the pinned entry ({}).
- `web/api/emailChange.ts:71` Couldn't start the email change ({}).
- `web/api/emailChange.ts:90` Couldn't confirm the email change ({}).
- `web/api/feed.ts:246` Couldn't load your feed ({}).
- `web/api/feed.ts:259` Couldn't load your saved posts ({}).
- `web/api/feed.ts:306` Couldn't like that post ({}).
- `web/api/feed.ts:315` Couldn't remove that like ({}).
- `web/api/feed.ts:324` Couldn't save that post ({}).
- `web/api/feed.ts:333` Couldn't unsave that post ({}).
- `web/api/feed.ts:398` Couldn't update that comment ({}).
- `web/api/feed.ts:425` Couldn't load that post ({}).
- `web/api/feed.ts:452` Couldn't report that view ({}).
- `web/api/grassroots.ts:255` Couldn't register that team ({}).
- `web/api/grassroots.ts:282` Couldn't load that team ({}).
- `web/api/grassroots.ts:300` Couldn't load this team's fixtures ({}).
- `web/api/grassroots.ts:316` Couldn't load the fixtures waiting for you ({}).
- `web/api/grassroots.ts:328` Couldn't accept that fixture ({}).
- `web/api/grassroots.ts:339` Couldn't decline that fixture ({}).
- `web/api/grassroots.ts:349` Couldn't withdraw that fixture ({}).
- `web/api/grassroots.ts:363` Couldn't schedule that fixture ({}).
- `web/api/grassroots.ts:373` Couldn't load that fixture ({}).
- `web/api/grassroots.ts:394` Couldn't record that result ({}).
- `web/api/grassroots.ts:414` Couldn't update the fixture status ({}).
- `web/api/grassroots.ts:426` Couldn't cancel that fixture ({}).
- `web/api/leaderboard.ts:67` Couldn't load the leaderboard ({}).
- `web/api/messaging.ts:274` Couldn't load this conversation ({}).
- `web/api/messaging.ts:319` Couldn't save that edit ({}).
- `web/api/messaging.ts:339` Couldn't delete that message ({}).
- `web/api/messaging.ts:349` Couldn't delete that chat ({}).
- `web/api/messaging.ts:361` Couldn't mark that conversation read ({}).
- `web/api/notificationSettings.ts:45` Notification settings request failed ({}).
- `web/api/notifications.ts:238` Couldn't load your unread count ({}).
- `web/api/notifications.ts:252` Couldn't mark that notification read ({}).
- `web/api/notifications.ts:264` Couldn't mark your notifications read ({}).
- `web/api/postMedia.ts:165` Couldn't start that upload ({}).
- `web/api/postMedia.ts:171` Couldn't finish that upload ({}).
- `web/api/postMedia.ts:177` Couldn't check that upload ({}).
- `web/api/postMedia.ts:197` Couldn't send that report ({}).
- `web/api/push.ts:57` Push request failed ({}).
- `web/api/sports.ts:408` Couldn't update the alert ({}).
- `web/api/tournamentMatches.ts:299` Couldn't load that match ({}).
- `web/api/tournamentMatches.ts:476` Couldn't save the team sheet ({}).
- `web/api/tournamentMatches.ts:485` Couldn't send your report ({}).
- `web/api/tournamentPlayers.ts:203` Couldn't load the players ({}).
- `web/api/tournamentPlayers.ts:224` Couldn't add that player ({}).
- `web/api/tournamentPlayers.ts:233` Couldn't remove that player ({}).
- `web/api/tournamentPlayers.ts:239` Couldn't send the link ({}).
- `web/api/tournamentPlayers.ts:246` Couldn't load your tournaments ({}).
- `web/api/tournamentPlayers.ts:254` Couldn't save your answer ({}).
- `web/api/tournamentPlayers.ts:259` Couldn't withdraw your consent ({}).
- `web/api/tournamentPlayers.ts:288` Couldn't upload your document ({}).
- `web/api/tournamentPlayers.ts:307` Couldn't load this request ({}).
- `web/api/tournamentPlayers.ts:351` Couldn't send the request ({}).
- `web/api/tournamentPlayers.ts:362` Couldn't load the squad ({}).
- `web/api/tournaments.ts:158` Couldn't load tournaments ({}).
- `web/api/tournaments.ts:165` Couldn't load that tournament ({}).
- `web/api/tournaments.ts:171` Couldn't load that list ({}).
- `web/api/tournaments.ts:199` Couldn't send that entry ({}).
- `web/api/tournaments.ts:208` Couldn't withdraw that entry ({}).
- `web/api/tournaments.ts:213` Couldn't load your entries ({}).
- `web/api/usernameReview.ts:67` Couldn't load the review status ({}).
- `web/api/usernameReview.ts:79` Couldn't send your request ({}).
- `web/api/users.ts:205` Couldn't load that profile ({}).
- `web/api/users.ts:248` Couldn't load following ({}).
- `web/api/users.ts:299` Couldn't unfollow that user ({}).
- `web/api/users.ts:576` Couldn't unmute that person ({}).
- `web/api/users.ts:584` Couldn't load your muted accounts ({}).

### State the ledger marks as not needed or with no screen (13)

| Where | String | Reason |
|---|---|---|
| `web/pages/settings/AccountOverviewPage.tsx:79` | Not built yet. | ledger state settings-account-row-not-built, no screen: cannot be reached: every row in ROWS has a link, so the disabled row never renders |
| `web/pages/sports-hub/CommentaryFeed.tsx:47` | No events of this type yet. | ledger state mc-commentary-filter-empty, no screen: Not reachable from a fresh load: a filter chip is offered only when an event matches it and the page does not refetch |
| `admin/api/suspectedIllegal.ts:215` | Enter a valid date and time. | ledger state admin-suspected-illegal-filed-time-invalid, not needed: no shot: cannot be reached: the date and time field cannot hold an invalid value |
| `admin/api/suspectedIllegal.ts:237` | This record has already been decided. | ledger state admin-suspected-illegal-already-decided-message, not needed: no shot: cannot be reached: the page reads the record again instead of showing this line |
| `admin/pages/articles/ArticleImagesEditor.tsx:34` | Image {}'s alt text is over {} characters. | ledger state admin-article-images-alt-too-long, not needed: no shot: cannot be reached: the field stops at the limit |
| `admin/pages/articles/ArticleImagesEditor.tsx:139` | Image moved to position {} | ledger state admin-article-images-moved, not needed: no shot: screen reader announcement only, nothing visible |
| `admin/pages/articles/CreateArticlePage.tsx:73` | Title, article body, and category are all required. | ledger state admin-article-create-required-fields, not needed: no shot: cannot be reached: the buttons stay disabled |
| `admin/pages/categories/AddCategoryPage.tsx:22` | Category name is required. | ledger state admin-category-add-name-required, not needed: no shot: cannot be reached: Submit stays disabled |
| `admin/pages/contest/ContestFormPage.tsx:151` | Couldn’t load that contest. | ledger state admin-contest-form-load-fallback, not needed: no shot: cannot be reached: a failed load always carries its own message |
| `admin/pages/moderation/HoldDialog.tsx:114` | Keep the reason under {} characters. | ledger state admin-hold-dialog-reason-too-long, not needed: no shot: cannot be reached: the field stops at the limit |
| `admin/pages/moderation/moderationShared.tsx:78` | Couldn’t load the moderation queue. | ledger state admin-moderation-queue-load-fallback, not needed: no shot: cannot be reached: a failed load always carries its own message |
| `admin/pages/tournaments/matches/resultRules.ts:59` | This match does not need a winner, so penalties can’t be entered. | ledger state admin-result-penalties-not-needed, not needed: no shot: cannot be reached: the penalty boxes are hidden |
| `admin/pages/tournaments/matches/resultRules.ts:66` | Penalties can only be entered when the match was drawn. | ledger state admin-result-penalties-not-drawn, not needed: no shot: cannot be reached: the penalty boxes are hidden |

### Not visible on screen (screen reader, spinner, image description, hover) (218)

**Hover tooltip** (8)

- `web/pages/banter/BanterJoinButton.tsx:160` Remove from My Bants
- `web/pages/community/PostCard.tsx:343` This post is a Contest entry
- `web/pages/community/PostComposer.tsx:244` One contest entry per week
- `web/pages/grassroots/tournaments/StandingsTables.tsx:34` Goals for
- `web/pages/grassroots/tournaments/StandingsTables.tsx:35` Goals against
- `admin/pages/contest/ContestImpressionsPage.tsx:204` Above the band
- `admin/pages/contest/ContestImpressionsPage.tsx:204` Below the band
- `admin/pages/users/InvitationsPage.tsx:63` Available 24 hours after the last send

**Image description** (2)

- `admin/pages/media-review/MediaReviewItemPage.tsx:517` The picture under review
- `admin/pages/tournaments/AgeProofReviewPage.tsx:364` Age proof document from {}

**Loading words passed to the spinner or skeleton, read by screen readers** (3)

- `web/pages/competitions/competitionCopy.ts:119` Loading your posts…
- `web/pages/competitions/competitionCopy.ts:294` Loading the results…
- `web/pages/leaderboard/LeaderboardSkeleton.tsx:16` Loading the leaderboard…

**Screen-reader label** (148)

- `web/components/VideoPlayer/VideoPlayer.tsx:363` Replay video
- `web/components/VideoPlayer/VideoPlayer.tsx:363` Play video
- `web/components/VideoPlayer/VideoPlayer.tsx:363` Pause video
- `web/components/VideoPlayer/VideoPlayer.tsx:395` Unmute video
- `web/components/VideoPlayer/VideoPlayer.tsx:395` Mute video
- `web/components/VideoPlayer/VideoPlayer.tsx:418` Video progress
- `web/components/loading/RouteProgressBar.tsx:73` Loading page
- `web/layout/Footer.tsx:78` {} (opens in a new tab)
- `web/layout/Header.tsx:375` Open menu
- `web/layout/NavDrawer.tsx:158` Close navigation
- `web/pages/BanterPage.tsx:413` Active filters
- `web/pages/BanterPage.tsx:417` Remove filter {}
- `web/pages/BanterPage.tsx:431` Bants categories
- `web/pages/BlogPage.tsx:218` Article categories
- `web/pages/GrassrootsFixturePage.tsx:106` Decrease {} score
- `web/pages/GrassrootsFixturePage.tsx:118` Increase {} score
- `web/pages/GrassrootsScheduleFixturePage.tsx:295` Opponent type
- `web/pages/LeaderboardPage.tsx:323` Leaderboard board
- `web/pages/OtherProfilePage.tsx:303` More options
- `web/pages/SearchTrendingPage.tsx:294` Content filter
- `web/pages/SportsHubPage.tsx:369` Sports Hub sections
- `web/pages/banter/AddTopicsSheet.tsx:182` Loading topics
- `web/pages/banter/BanterStatusDot.tsx:12` Active room
- `web/pages/banter/BanterStatusDot.tsx:12` Inactive room
- `web/pages/blog/ShareLinks.tsx:95` Share this article
- `web/pages/blog/ShareLinks.tsx:105` Share on {} (opens in a new tab)
- `web/pages/community/FinalWeekCarousel.tsx:63` Open {}’s final entry
- `web/pages/community/FinalWeekCarousel.tsx:131` Previous finalists
- `web/pages/community/FinalWeekCarousel.tsx:140` Next finalists
- `web/pages/community/MediaUploadTray.tsx:117` Cancel upload
- `web/pages/community/MediaUploadTray.tsx:270` Files for this post
- `web/pages/community/OwnPostMenu.tsx:201` Confirm delete post
- `web/pages/community/PinnedEntry.tsx:78` Pinned contest entry
- `web/pages/community/PostCard.tsx:409` Comments (locked until the reveal)
- `web/pages/community/PostCard.tsx:412` Like (locked until the reveal)
- `web/pages/community/PostCard.tsx:415` Save (locked until the reveal)
- `web/pages/community/PostComposer.tsx:214` Post type
- `web/pages/community/PostMedia.tsx:121` Report limit reached
- `web/pages/community/SensitiveMedia.tsx:102` Sensitive {} hidden. Tap to view.
- `web/pages/community/messages/ChatWindow.tsx:247` Chat with {} (minimised)
- `web/pages/community/messages/ChatWindow.tsx:249` Open chat with {}
- `web/pages/community/messages/ChatWindow.tsx:264` Chat with {}
- `web/pages/community/messages/ChatWindow.tsx:280` Minimise chat
- `web/pages/community/messages/ChatWindow.tsx:283` Close chat
- `web/pages/community/messages/ChatWindow.tsx:411` Write a message to {}
- `web/pages/community/messages/CommunityMessages.tsx:268` Messages, unread messages
- `web/pages/community/messages/MessagesSidebar.tsx:101` Collapse messages
- `web/pages/contest/VoteToggle.tsx:29` Remove your vote for
- `web/pages/followRequests/FollowRequestActions.tsx:55` Approve follow request from {}
- `web/pages/followRequests/FollowRequestActions.tsx:64` Decline follow request from {}
- `web/pages/grassroots/MyTeamsSection.tsx:89` Accept invitation from {}
- `web/pages/grassroots/MyTeamsSection.tsx:103` Decline invitation from {}
- `web/pages/grassroots/TeamRoster.tsx:373` Cancel invitation to
- `web/pages/grassroots/tournaments/AgeProofPage.tsx:168` Upload progress
- `web/pages/grassroots/tournaments/EntryMatchesPanel.tsx:185` {} in {}
- `web/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx:95` What you are withdrawing
- `web/pages/grassroots/tournaments/MyEntriesSection.tsx:130` Confirm withdrawal
- `web/pages/grassroots/tournaments/TeamSheetEditor.tsx:227` Shirt number for {}
- `web/pages/grassroots/tournaments/TournamentPlayersPanel.tsx:158` Send the guardian link again for {}
- `web/pages/grassroots/tournaments/TournamentTabs.tsx:62` Tournament sections
- `web/pages/leaderboard/ClubSearch.tsx:272` Clear club
- `web/pages/leaderboard/ContestBoard.tsx:340` The final's task
- `web/pages/messages/actions/ActionUi.tsx:299` Message options
- `web/pages/messages/actions/ActionUi.tsx:394` Edit message
- `web/pages/messages/actions/ActionUi.tsx:418` Edit message text
- `web/pages/messages/actions/ActionUi.tsx:660` Conversation options
- `web/pages/profile/CoverCropDialog.tsx:258` Crop area. Drag the picture, or use the arrow keys, to move it.
- `web/pages/profile/CoverCropDialog.tsx:289` Zoom out
- `web/pages/profile/CoverCropDialog.tsx:315` Zoom in
- `web/pages/profile/EditProfileModal.tsx:590` Password to confirm deactivation
- `web/pages/profile/EditProfileModal.tsx:632` Password to confirm deletion
- `web/pages/search/SuggestedPeoplePanel.tsx:65` Cancel follow request to
- `web/pages/search/TrendsForYou.tsx:88` More options for #{} (not available yet)
- `web/pages/search/VideosCarousel.tsx:164` Play video by {}
- `web/pages/search/VideosCarousel.tsx:191` Close video
- `web/pages/settings/ClubRepresentationPage.tsx:167` Clubs you have joined
- `web/pages/settings/DirectMessagesSettingsPage.tsx:80` Loading your settings
- `web/pages/settings/SettingsLayout.tsx:55` Settings sections
- `web/pages/signup/AgeGateStep.tsx:186` Day of birth
- `web/pages/signup/AgeGateStep.tsx:195` Month of birth
- `web/pages/signup/AgeGateStep.tsx:204` Year of birth
- `web/pages/sports-hub/CommentaryFeed.tsx:34` Filter events
- `web/pages/sports-hub/DateControls.tsx:33` Previous day
- `web/pages/sports-hub/DateControls.tsx:50` Next day
- `web/pages/sports-hub/DateControls.tsx:57` Open calendar
- `web/pages/sports-hub/DateControls.tsx:73` Choose a date
- `web/pages/sports-hub/LineupPitch.tsx:34` {} starting formation
- `web/pages/sports-hub/MatchCentrePage.tsx:651` Recent form: {}
- `web/pages/sports-hub/MatchCentrePage.tsx:777` Back to the previous page
- `web/pages/sports-hub/MatchCentrePage.tsx:930` Match sections
- `web/pages/sports-hub/MatchCentrePage.tsx:945` Match content
- `web/pages/sports-hub/MomentumChart.tsx:72` Match momentum chart: {} {} goals, {} {} goals
- `web/pages/sports-hub/PlayerStatsTable.tsx:69` Player statistics table
- `web/pages/sports-hub/VideoClips.tsx:42` Play {} (opens in a new tab)
- `web/pages/sports-hub/VideoClips.tsx:53` Filter clips
- `web/pages/twoFactor/TwoFactorCodeInput.tsx:92` Digit {} of {}
- `admin/components/search/AdminSearchBar.tsx:75` Clear search
- `admin/layout/AdminShell.tsx:156` Admin sections
- `admin/pages/DashboardPage.tsx:68` Page views by month: {}
- `admin/pages/activity/AuditLogPage.tsx:243` Filter the activity
- `admin/pages/articles/ArticleImagesEditor.tsx:181` Choose an image file to upload
- `admin/pages/articles/ArticleImagesEditor.tsx:288` Move image {} up
- `admin/pages/articles/ArticleImagesEditor.tsx:297` Move image {} down
- `admin/pages/competitions/CompetitionFixtures.tsx:150` Attach {}
- `admin/pages/competitions/CompetitionFixtures.tsx:210` Attached fixtures
- `admin/pages/competitions/CompetitionManagePage.tsx:230` Edit draft
- `admin/pages/competitions/ScoreEntryCard.tsx:137` Score for {}
- `admin/pages/contest/ContestFormPage.tsx:469` {} placement points, {}
- `admin/pages/media-review/MediaReviewItemPage.tsx:515` The video under review
- `admin/pages/media-review/MediaReviewQueuePage.tsx:58` Statistics, last 7 days
- `admin/pages/moderation/ContactEnquiriesPage.tsx:58` Open enquiry from {}: {}
- `admin/pages/moderation/HeldInvestigationsPage.tsx:80` Lift hold for {}
- `admin/pages/moderation/holdActions.tsx:238` Active holds
- `admin/pages/moderation/holdActions.tsx:255` Lift hold: {}
- `admin/pages/settings/SettingsRolesPage.tsx:90` Deactivate account: {}
- `admin/pages/settings/SettingsRolesPage.tsx:100` Send password reset link: {}
- `admin/pages/suspected-illegal/SuspectedIllegalListPage.tsx:73` Open the {} record flagged on {}
- `admin/pages/suspected-illegal/SuspectedIllegalListPage.tsx:191` Suspected illegal imagery records
- `admin/pages/talents/TalentWeekPage.tsx:144` Slot type for slot {}
- `admin/pages/tournaments/AgeProofsQueuePage.tsx:186` Age proofs waiting for review
- `admin/pages/tournaments/AgeProofsQueuePage.tsx:218` Review the age proof from {}
- `admin/pages/tournaments/EntryPlayersPage.tsx:96` Players by status
- `admin/pages/tournaments/TournamentAreasPanel.tsx:154` New name for {}
- `admin/pages/tournaments/TournamentAreasPanel.tsx:180` View entries for {}
- `admin/pages/tournaments/TournamentAreasPanel.tsx:217` Rename {}
- `admin/pages/tournaments/TournamentEditors.tsx:53` Move {} up
- `admin/pages/tournaments/TournamentEditors.tsx:59` Move {} down
- `admin/pages/tournaments/TournamentEditors.tsx:223` Name of stage {}
- `admin/pages/tournaments/TournamentEditors.tsx:229` Scope of stage {}
- `admin/pages/tournaments/TournamentEditors.tsx:248` Format of stage {}
- `admin/pages/tournaments/TournamentEntriesPage.tsx:267` Players on the {} entry
- `admin/pages/tournaments/matches/EmergencyContactReveal.tsx:102` Emergency contact for {}
- `admin/pages/tournaments/matches/EmergencyContactReveal.tsx:122` Show emergency contact for {}
- `admin/pages/tournaments/matches/EmergencyContactReveal.tsx:131` Ask for the emergency contact of {}
- `admin/pages/tournaments/matches/FinishTournament.tsx:170` Matches by state
- `admin/pages/tournaments/matches/MatchFormPage.tsx:43` {} team or waiting slot
- `admin/pages/tournaments/matches/MatchFormPage.tsx:50` {} waiting slot text
- `admin/pages/tournaments/matches/MatchesPage.tsx:181` Open match {}
- `admin/pages/tournaments/matches/SchedulePage.tsx:122` Schedule result
- `admin/pages/tournaments/matches/StageSettingsPanel.tsx:134` Settings for {}
- `admin/pages/tournaments/matches/StandingsPage.tsx:29` Order of the level teams
- `admin/pages/tournaments/matches/StandingsPage.tsx:84` Set order for {}
- `admin/pages/tournaments/matches/StandingsPage.tsx:89` No matches played
- `admin/pages/tournaments/tournamentShared.tsx:127` Tournaments sections
- `admin/pages/username-reviews/DecideDialog.tsx:219` Characters used
- `admin/pages/username-reviews/UsernameReviewsPage.tsx:64` {} the request from {} about @{}
- `admin/pages/username-reviews/UsernameReviewsPage.tsx:174` Username review requests
- `admin/pages/users/InviteMembersPage.tsx:252` Choose a .csv or .xlsx file

**Screen-reader text** (5)

- `web/pages/sports-hub/MomentumChart.tsx:39` minutes:
- `web/pages/sports-hub/RecentStories.tsx:31` Loading stories…
- `web/pages/sports-hub/Substitution.tsx:23` Substitution:
- `admin/pages/DashboardPage.tsx:164` Loading the latest posts…
- `admin/pages/tournaments/TournamentAreasPanel.tsx:251` Name of the new {}

**Screen-reader text of a spinner; the frames show the spinner** (52)

- `web/pages/BanterPage.tsx:453` Loading rooms…
- `web/pages/BanterRoomPage.tsx:254` Loading room…
- `web/pages/BanterRoomPage.tsx:427` Loading posts…
- `web/pages/ClubFanPage.tsx:215` Loading club…
- `web/pages/ClubFanPage.tsx:334` Loading members…
- `web/pages/CommunityGroupPage.tsx:216` Loading group…
- `web/pages/CommunityGroupsPage.tsx:319` Loading groups…
- `web/pages/CommunityPage.tsx:233` Loading your feed…
- `web/pages/ContestVotingPage.tsx:155` Loading the entries…
- `web/pages/GrassrootsFixturePage.tsx:314` Loading fixture…
- `web/pages/GrassrootsPage.tsx:176` Loading teams…
- `web/pages/GrassrootsTeamPage.tsx:307` Loading team…
- `web/pages/GrassrootsTeamPage.tsx:490` Loading fixtures…
- `web/pages/GuardianConsentPage.tsx:289` Loading your account status…
- `web/pages/MessagesPage.tsx:150` Loading your messages…
- `web/pages/NotificationCentrePage.tsx:673` Loading notifications…
- `web/pages/OtherProfilePage.tsx:145` Loading this profile…
- `web/pages/PrivacySettingsPage.tsx:144` Loading your settings…
- `web/pages/banter/CreateTopicDialog.tsx:213` Checking your club memberships…
- `web/pages/blog/ArticleDetailPage.tsx:130` Loading article…
- `web/pages/community/PostCard.tsx:513` Loading comments…
- `web/pages/community/messages/ChatWindow.tsx:291` Loading messages…
- `web/pages/contest/PastContestPage.tsx:51` Loading this contest…
- `web/pages/contest/PastContestsPage.tsx:68` Loading past contests…
- `web/pages/grassroots/tournaments/AddTournamentPlayersPage.tsx:206` Loading the roster…
- `web/pages/grassroots/tournaments/EnterTeamPage.tsx:134` Loading your teams…
- `web/pages/grassroots/tournaments/EntryMatchesPanel.tsx:96` Loading your fixtures…
- `web/pages/grassroots/tournaments/MyEntriesSection.tsx:78` Loading your entries…
- `web/pages/grassroots/tournaments/MyTournamentsPage.tsx:99` Loading your tournaments…
- `web/pages/grassroots/tournaments/TeamSheetEditor.tsx:173` Loading the team sheet…
- `web/pages/grassroots/tournaments/TournamentPlayersPanel.tsx:100` Loading the players…
- `web/pages/guardian-consent/GuardianReinstatementPage.tsx:76` Checking your link…
- `web/pages/messages/ConversationPage.tsx:244` Loading conversation…
- `web/pages/profile/SavedPostsTab.tsx:89` Loading your saved posts…
- `web/pages/search/NewsTab.tsx:23` Loading news…
- `web/pages/search/SuggestedPeoplePanel.tsx:117` Loading suggestions…
- `web/pages/search/TrendingTab.tsx:27` Loading trends…
- `web/pages/search/VideosCarousel.tsx:140` Loading videos…
- `web/pages/settings/BlockedUsersPage.tsx:147` Loading your blocked users…
- `web/pages/settings/ClubRepresentationPage.tsx:111` Loading your clubs…
- `web/pages/settings/MutedAccountsList.tsx:93` Loading the people you’ve muted…
- `web/pages/settings/TwoFactorAuthPage.tsx:295` Loading your two-factor settings…
- `web/pages/sports-hub/MatchCentrePage.tsx:208` Loading match events…
- `web/pages/sports-hub/MatchCentrePage.tsx:254` Loading team statistics…
- `web/pages/sports-hub/MatchCentrePage.tsx:317` Loading player ratings and expected goals…
- `web/pages/sports-hub/MatchCentrePage.tsx:430` Loading lineups…
- `web/pages/sports-hub/MatchCentrePage.tsx:501` Loading match momentum…
- `web/pages/sports-hub/MatchCentrePage.tsx:550` Loading head-to-head record…
- `web/pages/sports-hub/MatchCentrePage.tsx:688` Loading top scorers…
- `web/pages/sports-hub/MatchCentrePage.tsx:726` Loading video clips…
- `admin/pages/activity/AuditLogPage.tsx:339` Loading the audit log
- `admin/pages/activity/AuditLogPage.tsx:339` Loading your activity

### Not page text (country codes, internal keys, test data) (68)

**Country code list** (25)

- `web/lib/countries.ts:10` AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
- `web/lib/countries.ts:11` BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
- `web/lib/countries.ts:12` CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
- `web/lib/countries.ts:13` DE DJ DK DM DO DZ
- `web/lib/countries.ts:14` EC EE EG EH ER ES ET
- `web/lib/countries.ts:15` FI FJ FK FM FO FR
- `web/lib/countries.ts:16` GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
- `web/lib/countries.ts:17` HK HM HN HR HT HU
- `web/lib/countries.ts:18` ID IE IL IM IN IO IQ IR IS IT
- `web/lib/countries.ts:19` JE JM JO JP
- `web/lib/countries.ts:20` KE KG KH KI KM KN KP KR KW KY KZ
- `web/lib/countries.ts:21` LA LB LC LI LK LR LS LT LU LV LY
- `web/lib/countries.ts:22` MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
- `web/lib/countries.ts:23` NA NC NE NF NG NI NL NO NP NR NU NZ
- `web/lib/countries.ts:24` OM
- `web/lib/countries.ts:25` PA PE PF PG PH PK PL PM PN PR PS PT PW PY
- `web/lib/countries.ts:26` QA
- `web/lib/countries.ts:27` RE RO RS RU RW
- `web/lib/countries.ts:28` SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
- `web/lib/countries.ts:29` TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
- `web/lib/countries.ts:30` UA UG UM US UY UZ
- `web/lib/countries.ts:31` VA VC VE VG VI VN VU
- `web/lib/countries.ts:32` WF WS
- `web/lib/countries.ts:33` YE YT
- `web/lib/countries.ts:34` ZA ZM ZW

**Internal key or value, not page text** (32)

- `web/api/dataExport.ts:95` Bearer {}
- `web/lib/imageCrop.ts:124` Canvas is not available
- `web/lib/imageCrop.ts:128` Could not encode the cropped image
- `web/lib/silentRefresh.ts:174` Bearer
- `web/pages/BanterPage.tsx:396` mine
- `web/pages/LeaderboardPage.tsx:564` &rsaquo;
- `web/pages/ProfilePage.tsx:223` en-GB
- `web/pages/competitions/CompetitionEnterPage.tsx:349` not_open_yet
- `web/pages/competitions/ScoreStepper.tsx:41` decrease
- `web/pages/grassroots/MyTeamsSection.tsx:128` awaiting_guardian
- `web/pages/grassroots/tournaments/EmergencyContactForm.tsx:91` emergencyName
- `web/pages/grassroots/tournaments/EmergencyContactForm.tsx:97` emergencyRelationship
- `web/pages/grassroots/tournaments/EmergencyContactForm.tsx:111` emergencyPhone
- `web/pages/legal/SimpleMarkdown.tsx:83` {}r{}c{}
- `web/pages/settings/BlockedUsersPage.tsx:123` &lsaquo;
- `web/pages/sports-hub/MatchCentrePage.tsx:360` &prime;
- `web/pages/sports-hub/MatchCentrePage.tsx:478` &rsquo;
- `web/pages/sports-hub/MomentumChart.tsx:109` &rsquo; –
- `admin/layout/adminNav.ts:59` GET admin/dashboard/stats
- `admin/layout/adminNav.ts:60` GET admin/articles
- `admin/layout/adminNav.ts:61` GET admin/users
- `admin/layout/adminNav.ts:62` GET admin/moderation/reports
- `admin/layout/adminNav.ts:71` GET admin/username-reviews
- `admin/layout/adminNav.ts:73` GET admin/categories
- `admin/layout/adminNav.ts:74` GET admin/contest/cycles
- `admin/layout/adminNav.ts:76` GET admin/talents/weeks
- `admin/layout/adminNav.ts:77` GET admin/competitions
- `admin/layout/adminNav.ts:87` GET admin/tournaments
- `admin/layout/adminNav.ts:91` GET admin/clubs
- `admin/layout/adminNav.ts:92` GET admin/media
- `admin/layout/adminNav.ts:95` GET admin/action-log
- `admin/layout/adminNav.ts:105` GET admin/staff

**Test or capture data file, not in the app** (11)

- `web/pages/adminSweepStatesFullRedirect.ts:49` NOT MOCKED {}: {}
- `web/pages/competitions/testData.ts:14` Call the scores for the weekend.
- `web/pages/grassroots/tournaments/matchTestData.ts:30` Millbrook Pitch 2
- `web/pages/grassroots/tournaments/matchTestData.ts:31` Alder Park
- `web/pages/grassroots/tournaments/matchTestData.ts:32` Beacon Town
- `web/pages/grassroots/tournaments/matchTestData.ts:49` Cedar Vale
- `web/pages/grassroots/tournaments/matchTestData.ts:52` Millbrook Pitch 1
- `web/pages/pagesSweepStatesFullHarness.ts:135` No session
- `web/pages/pagesSweepStatesFullHarness.ts:267` States not captured: {}
- `admin/pages/competitions/testData.ts:7` Matchday Predictions
- `admin/pages/competitions/testData.ts:11` Predict every score.

## Frames where a colour is not bound to a variable (753 of 5,284)

How this was read: every visible top-level frame on the page (frames inside sections count one each), leaving out ARCHIVED and hidden layers. The inside of component instances was not read; the components themselves are on the page and were read. Each frame is listed once, with the first unbound layer found.

In the frames this pass drew (names ending "(FA)"), what is left is artwork and fixed colours with no matching variable: club crests, flags and logos, the gradient panel on the sign-in and profile screens, and the yellow of the yellow-card mark. Older frames have not been sorted by cause.

| Frame | First unbound layer | Name (cut at 56 characters) |
|---|---|---|
| 205:2 | vector fill | Sports Page  - when user is not logged in |
| 407:844 | frame fill | Login desktop |
| 407:1051 | frame fill | Register desktop |
| 409:1264 | frame fill | Forgot Password desktop |
| 409:1463 | frame fill | Reset Password desktop |
| 632:943 | rectangle fill | Match Details |
| 640:3737 | rectangle fill | Match Statistics |
| 667:1952 | vector fill | Lineups |
| 756:11 | frame stroke | H2H |
| 756:6426 | line stroke | Line 30 |
| 756:6433 | frame stroke | Standing |
| 760:11533 | frame stroke | Video |
| 917:377 | ellipse stroke | Ellipse 28 |
| 949:73 | vector fill | Post's comment section expanded |
| 1009:673 | vector stroke | Sports Page - when user is logged in |
| 1306:354 | frame fill | Community homepage with message sidebar and chat pop up |
| 1466:15934 | text fill | Edit Profile |
| 1498:2303 | frame fill | Create Profile desktop |
| 1870:2753 | component_set stroke | Old — Mobile Drop Down Components |
| 2008:655 | frame fill | Create a post |
| 2009:2913 | frame fill | Create a post - For Contest |
| 2009:5168 | frame fill | Create a post with attachment |
| 2025:10481 | vector fill | simple-line-icons:paper-clip |
| 2025:10482 | vector fill | click |
| 2031:10661 | rectangle fill | Rectangle 203 |
| 2072:5584 | text fill | Contest — Entries so far — Desktop |
| 2074:5914 | component_set stroke | Video Thumbnail Hover State |
| 2155:1062 | text fill | Contest - contest details page |
| 2155:1281 | rectangle fill | Rectangle 205 |
| 2155:1283 | rectangle fill | Rectangle 206 |
| 2230:2782 | vector fill | bx:menu |
| 2230:2806 | text fill | Group 102 |
| 2230:2818 | rectangle stroke | Rectangle 204 |
| 2256:13241 | rectangle fill | Rectangle 207 |
| 2285:1203 | rectangle fill | Rectangle 212 |
| 2285:1204 | rectangle fill | Rectangle 213 |
| 2285:1213 | rectangle fill | Rectangle 214 |
| 2285:1215 | rectangle fill | Rectangle 215 |
| 2285:1216 | vector fill | Group 400 |
| 2285:1240 | vector fill | Group |
| 2286:1252 | rectangle fill | Rectangle 216 |
| 2286:1278 | rectangle fill | Rectangle 217 |
| 2286:1279 | rectangle fill | Rectangle 218 |
| 2286:1280 | vector fill | Group 401 |
| 2286:1328 | text fill | Frame 395 |
| 2286:1330 | rectangle fill | Rectangle 220 |
| 2286:1355 | vector fill | Frame 396 |
| 2286:1380 | rectangle fill | Mask group |
| 2286:1381 | rectangle fill | Rectangle 221 |
| 2286:1394 | text fill | Frame 398 |
| 2302:1203 | rectangle fill | Rectangle 222 |
| 2358:8184 | component_set stroke | Task Card (Contest/Schedule) |
| 2363:2708 | component_set stroke | Frame 5725 |
| 2365:2033 | component_set stroke | Calendar for scheduled task |
| 2404:2179 | vector fill | Vector |
| 2404:2180 | vector fill | LeaderBoard |
| 2459:4841 | component_set stroke | Filter Tabs (All / My Bants) |
| 2459:10077 | component fill | Banter post menu setting |
| 2496:3959 | rectangle fill | Rectangle 223 |
| 2496:3962 | text fill | Group 4 |
| 2496:3975 | text fill | Group 37 |
| 2496:4443 | vector fill | Group 258 |
| 2496:4456 | vector fill | ci:notification-outline-dot |
| 2496:4458 | vector fill | bx:message-dots |
| 2496:4462 | frame fill | Create a post - feeds with pinned contest post |
| 2565:3951 | frame fill | Create a post  - feeds with normal pinned post |
| 2819:4172 | vector fill | Frame 5864 |
| 2824:4309 | component_set stroke | Web app Navbar - Desktop and Mobile |
| 2841:5374 | rectangle fill | Rectangle 349 |
| 2876:4628 | frame fill | Search page with trending topics |
| 2906:7170 | component_set stroke | Frame 5904 |
| 2927:10205 | frame fill | Settings — Email Notifications |
| 5100:2 | frame fill | Brand Guide — Dark Mode Tokens (Sprint D) |
| 5108:6628 | frame fill | Guardian Consent — 3 Consent Email (Reference) |
| 5146:6648 | vector stroke | Club Picker — 2 Club Joined |
| 5182:6652 | frame fill | Brand Guide — Light Mode Tokens (Sprint 2) |
| 5204:6728 | frame fill | Home Page Desktop — Premium Light (Sprint 2, Pass 2) |
| 5230:25113 | vector stroke | Group 846 |
| 5372:7272 | frame fill | Success email - password reset link |
| 5474:7077 | frame fill | Forgot Password — Link Sent desktop |
| 5501:8584 | frame fill | Success email - guardian approved account |
| 5501:8607 | frame fill | Success email - guardian declined account |
| 5543:7407 | frame fill | Home Page — Premium Light — Mobile |
| 5563:7573 | frame fill | Leaderboard — Board Tabs |
| 5573:7813 | rectangle fill | Rectangle 351 |
| 5640:7815 | frame fill | Notification Centre — Feed (Read + Unread) — Desktop |
| 5642:7898 | frame fill | Notification Centre — Empty State — Desktop |
| 5642:7997 | frame fill | Notification Centre — Empty State — Mobile |
| 5643:8003 | frame fill | Notification Centre — Feed (Read + Unread) — Mobile |
| 5645:8082 | vector stroke | Club Picker — 2 Club Joined — Mobile |
| 5647:8023 | vector fill | Sports / Livescores — Logged Out — Mobile |
| 5647:8169 | vector stroke | Sports / Livescores — Logged In — Mobile |
| 5649:8140 | frame fill | Settings — Display, Language & Region — Mobile |
| 5651:8253 | frame fill | Bants — Post Page with Comments — Mobile |
| 5685:9241 | ellipse stroke | Avatar |
| 5696:8340 | frame fill | Settings — Notification Preferences — Mobile |
| 5696:8384 | frame fill | Settings — Email Notifications — Mobile |
| 5776:8405 | frame fill | Reset Password — Success desktop |
| 5778:8567 | text fill | Community — Profile · Saved — Mobile |
| 5780:8581 | text fill | Community — Search & Trending — Mobile |
| 5801:8635 | text fill | Contest — Details — Mobile |
| 5802:8655 | text fill | Contest — Entries so far — Mobile |
| 5819:8976 | frame stroke | Match Centre Header — Mobile |
| 5820:8976 | rectangle fill | Match Details — Mobile |
| 5822:9075 | rectangle fill | Match Statistics — Mobile |
| 5825:9207 | vector fill | Lineups — Mobile |
| 6014:12948 | rectangle fill | Admin Shell |
| 6065:13145 | boolean_operation fill | carbon:dashboard-glyph |
| 6065:13151 | boolean_operation fill | carbon:document-glyph |
| 6065:13156 | boolean_operation fill | carbon:user--multiple-glyph |
| 6065:13164 | boolean_operation fill | carbon:categories-glyph |
| 6065:13174 | boolean_operation fill | carbon:trophy-glyph |
| 6065:13180 | boolean_operation fill | carbon:image-glyph |
| 6065:13183 | boolean_operation fill | carbon:settings-glyph |
| 6067:13144 | boolean_operation fill | carbon:gavel-glyph |
| 6171:14797 | frame fill | Create Post — Desktop — Active Contest |
| 6171:16994 | frame fill | Create Post — Desktop — No Active Contest |
| 6191:15563 | frame fill | Privacy Settings — Design Notes |
| 6205:14551 | frame fill | Club — Fan Page — Design Notes |
| 6241:14657 | text fill | Contest — Rules — Modal — Desktop |
| 6241:14677 | text fill | Contest — Rules — Modal — Mobile |
| 6303:15173 | frame fill | Settings — Accessibility — Both off — Mobile |
| 6303:15221 | frame fill | Settings — Display — Mobile |
| 6303:15262 | frame fill | Settings — Language — Mobile |
| 6303:15307 | frame fill | Settings — Data Usage — Mobile |
| 6477:20865 | frame fill | Coming Soon — Design Notes |
| 6508:21059 | frame stroke | Match Momentum |
| 6508:21321 | rectangle fill | Live Commentary |
| 6514:21296 | rectangle fill | Live Commentary — Mobile |
| 6527:21125 | rectangle fill | Rectangle 355 |
| 6655:27355 | frame fill | Profile — Block Confirmation Dialog — Desktop |
| 6655:29600 | frame fill | Profile — Block Confirmation Dialog — Mobile |
| 6660:28736 | frame fill | Create Post — Desktop — Final Week — Upload Open (finali |
| 6660:31044 | frame fill | Create Post — Desktop — Final Week — Closed (not a final |
| 6660:33353 | frame fill | Create Post — Desktop — Final Week — Closed (after the d |
| 6672:29235 | frame stroke | Create Profile — Flagged Bio / Preferred Club — Mobile ( |
| 6672:29251 | instance fill | Create Profile — Flagged Bio / Preferred Club — Desktop |
| 6706:26750 | text fill | Community — Profile — Other User — Blocked by you — Mobi |
| 6707:26595 | text fill | Profile — Other User — Blocked by you — Desktop (#396) |
| 6707:26727 | frame fill | Profile — Own — Pinned Final Entry — BEFORE the reveal — |
| 6707:26938 | frame fill | Profile — Own — Pinned Final Entry — AFTER the reveal — |
| 6709:26922 | frame fill | Community — Profile — Own — Pinned Final Entry — BEFORE |
| 6709:27056 | frame fill | Community — Profile — Own — Pinned Final Entry — AFTER t |
| 6747:29445 | text fill | Profile — Own — Saved — Desktop |
| 6807:29312 | frame stroke | Edit Profile — Username Field — Desktop (#369, #411 item |
| 6807:29329 | frame stroke | Edit Profile — Username Field — Mobile (#369, #411 item |
| 6836:29561 | frame fill | Final week carousel — Desktop — Tile hover or keyboard f |
| 6836:29600 | frame fill | Final week carousel — Desktop — Single page (3 finalists |
| 6836:29637 | frame fill | Final week carousel — Desktop — Last page of 5 finalists |
| 6838:29502 | frame fill | Final week carousel — Mobile — Single page (3 finalists |
| 6880:31755 | frame fill | Notes — Contact enquiries admin |
| 6914:34974 | frame fill | User 2FA recovery — Adult link page — 2.5 Link not valid |
| 6914:34996 | frame fill | User 2FA recovery — Adult link page — 2.5 Link not valid |
| 6914:35018 | frame fill | User 2FA recovery — Adult link page — 2.6 Link expired — |
| 6914:35040 | frame fill | User 2FA recovery — Adult link page — 2.6 Link expired — |
| 6914:35062 | frame fill | User 2FA recovery — Adult link page — 2.7 Link already u |
| 6914:35084 | frame fill | User 2FA recovery — Adult link page — 2.7 Link already u |
| 6915:34849 | frame fill | User 2FA recovery — Guardian page — 3.4 Link expired — M |
| 6915:34871 | frame fill | User 2FA recovery — Guardian page — 3.5 Link already use |
| 6915:34976 | frame fill | User 2FA recovery — Guardian page — 3.4 Link expired — D |
| 6915:34998 | frame fill | User 2FA recovery — Guardian page — 3.5 Link already use |
| 6956:44130 | frame stroke | Create Profile — Username Review — 01 Entry — Mobile |
| 6956:44155 | frame stroke | Create Profile — Username Review — 02 Request Form — Mob |
| 6956:44187 | frame stroke | Create Profile — Username Review — 03 Submitting — Mobil |
| 6956:44219 | frame stroke | Create Profile — Username Review — 04 Request Sent — Mob |
| 6956:44245 | frame stroke | Create Profile — Username Review — 05 Pending — Mobile |
| 6956:44271 | frame stroke | Create Profile — Username Review — 06 Reinstated — Mobil |
| 6956:44298 | frame stroke | Create Profile — Username Review — 07 Declined — Mobile |
| 6956:44324 | frame stroke | Create Profile — Username Review — 08 Window Passed — Mo |
| 6956:44347 | frame stroke | Create Profile — Username Review — 09 Error Could Not Se |
| 6956:44382 | frame stroke | Create Profile — Username Review — 10 Error Already Aske |
| 6956:44590 | frame fill | Create Profile — Illustration Pane |
| 6956:44591 | instance fill | Create Profile — Username Review — 01 Entry — Desktop |
| 6956:44790 | instance fill | Create Profile — Username Review — 02 Request Form — Des |
| 6956:44996 | instance fill | Create Profile — Username Review — 03 Submitting — Deskt |
| 6956:45202 | instance fill | Create Profile — Username Review — 04 Request Sent — Des |
| 6956:45402 | instance fill | Create Profile — Username Review — 05 Pending — Desktop |
| 6956:45602 | instance fill | Create Profile — Username Review — 06 Reinstated — Deskt |
| 6956:45803 | instance fill | Create Profile — Username Review — 07 Declined — Desktop |
| 6956:46003 | instance fill | Create Profile — Username Review — 08 Window Passed — De |
| 6956:46200 | instance fill | Create Profile — Username Review — 09 Error Could Not Se |
| 6956:46409 | instance fill | Create Profile — Username Review — 10 Error Already Aske |
| 6956:46618 | frame fill | Notification Centre — Username Review Outcomes — Desktop |
| 6956:47034 | frame fill | Notification Centre — Username Review Outcomes — Mobile |
| 6990:51993 | rectangle fill | Settings — Email change — Verified — Mobile |
| 6990:52030 | rectangle fill | Settings — Email change — Link expired — Mobile |
| 6990:55818 | frame fill | Settings — Push Notifications — On — Mobile |
| 6990:55850 | frame fill | Settings — Push Notifications — Off — Mobile |
| 6990:55882 | frame fill | Settings — Push Notifications — Blocked by browser — Mob |
| 6990:55915 | frame fill | Settings — Push Notifications — Not supported on this de |
| 6990:55939 | frame fill | Settings — Filters — Quality filter off — Mobile |
| 6990:55968 | frame fill | Settings — Filters — Quality filter on — Mobile |
| 6990:55997 | frame fill | Settings — Muted accounts — Three rows (all off) — Mobil |
| 6990:56036 | frame fill | Settings — Muted accounts — Three rows (two on) — Mobile |
| 6991:53920 | frame fill | Settings — Download my data — Confirm password |
| 6991:54412 | frame fill | Settings — Download my data — Preparing |
| 6991:55566 | frame fill | Settings — Download my data — Confirm password — Mobile |
| 6991:55766 | frame fill | Settings — Download my data — Preparing — Mobile |
| 6992:58498 | vector fill | Sports Hub — Match card — Kickoff alert states (Desktop, |
| 6992:59734 | vector fill | Sports Hub — Match card — Kickoff alert states (Mobile, |
| 6992:59845 | vector fill | Sports Hub — Match details header — Kickoff alert states |
| 6992:61086 | vector fill | Sports Hub — Match details header — Kickoff alert states |
| 7008:56942 | frame fill | Email — welcome |
| 7008:56965 | frame fill | Email — staff account created — Editor |
| 7008:56988 | frame fill | Email — staff account created — Moderator |
| 7008:57011 | frame fill | Email — staff account created — Super admin |
| 7008:57034 | frame fill | Email — password changed |
| 7008:57056 | frame fill | Email — password reset completed |
| 7008:57079 | frame fill | Email — account deletion requested |
| 7008:57101 | frame fill | Email — email change — verify (new address) |
| 7008:57124 | frame fill | Email — email change — notice (old address) |
| 7015:58666 | text fill | Community — Profile — Own — Private profile note — Mobil |
| 7015:59532 | text fill | Profile — Own — Posts — Private profile note — Desktop ( |
| 7016:59292 | frame fill | Profile — Other User — Posts — Block in red — Desktop (W |
| 7016:60071 | frame fill | Community — Profile — Other User — Block in red — Mobile |
| 7046:63413 | frame fill | Email — suspension — generic reason |
| 7046:63427 | frame fill | Email — suspension — named category example |
| 7046:63441 | frame fill | Email — reinstatement |
| 7080:68387 | frame fill | Notes — Suspected illegal imagery admin |
| 7102:68239 | frame fill | Notes — Set aside as suspected illegal imagery |
| 7115:68249 | frame fill | Notes — Verify Email, guardian approval pending (G1) |
| 7116:69255 | frame fill | Notes — Admin Report Detail, Bants room reactivation (G3 |
| 7117:69267 | frame fill | Web — Post card — Report menu — Notes (G6) |
| 7126:70207 | frame stroke | Edit Profile — Phone Field — Desktop (G5-1) |
| 7126:70221 | frame stroke | Edit Profile — Phone Field — Mobile (G5-2) |
| 7127:70207 | frame stroke | Edit Profile — Manage Account — Collapsed (G5-3) |
| 7127:70241 | frame stroke | Edit Profile — Change Password — Open (G5-4) |
| 7127:70284 | frame stroke | Edit Profile — Change Password — Mismatch Error (G5-5) |
| 7127:70330 | frame stroke | Edit Profile — Change Password — Success (G5-6) |
| 7127:70375 | frame stroke | Edit Profile — Deactivate Account — Confirm (G5-7) |
| 7127:70414 | frame stroke | Edit Profile — Delete Account — Confirm (G5-8) |
| 7127:70453 | frame stroke | Edit Profile — Password Required — Error (G5-9) |
| 7132:70207 | frame stroke | Edit Profile — Change Password — Too short (G5-10) |
| 7162:71297 | rectangle fill | Sports Hub — Match Centre — Statistics — Loading ratings |
| 7162:71675 | rectangle fill | Sports Hub — Match Centre — Statistics — Ratings and xG |
| 7162:72055 | rectangle fill | Sports Hub — Match Centre — Statistics — Ratings and xG |
| 7162:72437 | rectangle fill | Sports Hub — Match Centre — Statistics — Ratings and xG |
| 7230:71662 | frame fill | Admin patterns (premium pass) |
| 7490:100271 | frame stroke | Sports Hub — Match Centre — Standings — Bundesliga zones |
| 7490:100999 | frame stroke | Sports Hub — Match Centre — Standings — League without z |
| 7490:102937 | rectangle fill | Sports Hub — Match Centre — Opened from another match (B |
| 7490:103406 | rectangle fill | Sports Hub — Match Centre — Opened from another match (B |
| 7490:103788 | vector stroke | Sports Hub — List — Loading — Desktop |
| 7490:104323 | vector stroke | Sports Hub — List — Error — Desktop |
| 7490:104835 | vector stroke | Sports Hub — List — Empty — Desktop |
| 7490:105347 | vector stroke | Sports Hub — List — Loading — Mobile |
| 7490:105790 | vector stroke | Sports Hub — List — Error — Mobile |
| 7490:106210 | vector stroke | Sports Hub — List — Empty — Mobile |
| 7500:101727 | frame fill | Home — Talents — Contest week (desktop) |
| 7500:102039 | frame fill | Home — Talents — Contest week (mobile) |
| 7502:102880 | frame fill | Guardian — Feature on Home — Email block |
| 7560:111491 | rectangle fill | Competition / Vote / Still being checked / Desktop |
| 7560:111620 | rectangle fill | Competition / Vote / Still being checked / Mobile |
| 7578:115694 | frame fill | Auth form primitives |
| 7586:117178 | text fill | Profile / Own Posts — Populated / Desktop |
| 7586:117371 | text fill | Profile / Own Posts — Populated / Mobile |
| 7586:117475 | text fill | Profile / Own Posts — Loading / Desktop |
| 7586:117641 | text fill | Profile / Own Posts — Loading / Mobile |
| 7586:117718 | text fill | Profile / Own Posts — Empty / Desktop |
| 7586:117882 | text fill | Profile / Own Posts — Empty / Mobile |
| 7586:117957 | text fill | Profile / Own Posts — Error / Desktop |
| 7586:118123 | text fill | Profile / Own Posts — Error / Mobile |
| 7586:118200 | text fill | Profile / Own Posts — Load more / Desktop |
| 7586:118395 | text fill | Profile / Own Posts — Load more / Mobile |
| 7586:118501 | text fill | Profile / Own Posts — Load more error / Desktop |
| 7586:118698 | text fill | Profile / Own Posts — Load more error / Mobile |
| 7586:118806 | text fill | Profile / Own Media — Populated / Desktop |
| 7586:119001 | text fill | Profile / Own Media — Populated / Mobile |
| 7586:119107 | text fill | Profile / Own Media — Loading / Desktop |
| 7586:119273 | text fill | Profile / Own Media — Loading / Mobile |
| 7586:119350 | text fill | Profile / Own Media — Empty / Desktop |
| 7586:119514 | text fill | Profile / Own Media — Empty / Mobile |
| 7586:119589 | text fill | Profile / Own Media — Error / Desktop |
| 7586:119755 | text fill | Profile / Own Media — Error / Mobile |
| 7586:119832 | text fill | Profile / Own Media — Load more / Desktop |
| 7586:120029 | text fill | Profile / Own Media — Load more / Mobile |
| 7586:120137 | text fill | Profile / Own Media — Load more error / Desktop |
| 7586:120336 | text fill | Profile / Own Media — Load more error / Mobile |
| 7586:120446 | text fill | Profile / Other person Posts — Populated / Desktop |
| 7586:120615 | text fill | Profile / Other person Posts — Populated / Mobile |
| 7586:120695 | text fill | Profile / Other person Posts — Loading / Desktop |
| 7586:120837 | text fill | Profile / Other person Posts — Loading / Mobile |
| 7586:120890 | text fill | Profile / Other person Posts — Empty / Desktop |
| 7586:121030 | text fill | Profile / Other person Posts — Empty / Mobile |
| 7586:121081 | text fill | Profile / Other person Posts — Error / Desktop |
| 7586:121223 | text fill | Profile / Other person Posts — Error / Mobile |
| 7586:121276 | text fill | Profile / Other person Posts — Load more / Desktop |
| 7586:121447 | text fill | Profile / Other person Posts — Load more / Mobile |
| 7586:121529 | text fill | Profile / Other person Posts — Load more error / Desktop |
| 7586:121702 | text fill | Profile / Other person Posts — Load more error / Mobile |
| 7586:121786 | text fill | Profile / Other person Media — Populated / Desktop |
| 7586:121957 | text fill | Profile / Other person Media — Populated / Mobile |
| 7586:122039 | text fill | Profile / Other person Media — Loading / Desktop |
| 7586:122181 | text fill | Profile / Other person Media — Loading / Mobile |
| 7586:122234 | text fill | Profile / Other person Media — Empty / Desktop |
| 7586:122374 | text fill | Profile / Other person Media — Empty / Mobile |
| 7586:122425 | text fill | Profile / Other person Media — Error / Desktop |
| 7586:122567 | text fill | Profile / Other person Media — Error / Mobile |
| 7586:122620 | text fill | Profile / Other person Media — Load more / Desktop |
| 7586:122793 | text fill | Profile / Other person Media — Load more / Mobile |
| 7586:122877 | text fill | Profile / Other person Media — Load more error / Desktop |
| 7586:123052 | text fill | Profile / Other person Media — Load more error / Mobile |
| 7586:123138 | text fill | Profile / Own — Minor, guardian contact / Desktop |
| 7586:123336 | text fill | Profile / Own — Minor, guardian contact / Mobile |
| 7586:123445 | text fill | Profile / Other person — Minor, guardian contact / Deskt |
| 7586:123617 | text fill | Profile / Other person — Minor, guardian contact / Mobil |
| 7615:139906 | instance fill | Create Profile — Images Chosen desktop |
| 7615:140169 | frame stroke | Create Profile — Images Chosen mobile |
| 7710:147831 | frame fill | Email — verify-email |
| 7710:147854 | frame fill | Email — guardian-consent-withdrawal-request |
| 7710:147879 | frame fill | Email — guardian-reinstatement-link |
| 7710:147903 | frame fill | Email — guardian-reinstatement-confirmed |
| 7710:147923 | frame fill | Email — account-reinstated-by-guardian |
| 7710:147945 | frame fill | Email — guardian-consent-withdrawn |
| 7710:147967 | frame fill | Email — guardian-consent-reminder |
| 7710:147987 | frame fill | Email — guardian-consent-decline-lapse-reminder |
| 7710:148007 | frame fill | Email — guardian-consent-expired |
| 7710:148029 | frame fill | Email — guardian-minor-turned-18 |
| 7710:148051 | frame fill | Email — guardian-email-replaced |
| 7710:148070 | frame fill | Email — guardian-security-notice |
| 7710:148089 | frame fill | Email — guardian-safety-notice |
| 7710:148108 | frame fill | Email — guardian-roster-request |
| 7710:148133 | frame fill | Email — two-factor-recovery-link |
| 7710:148155 | frame fill | Email — two-factor-recovery-guardian-link |
| 7710:148177 | frame fill | Email — two-factor-recovery-minor-notice |
| 7710:148197 | frame fill | Email — two-factor-recovery-waiting |
| 7710:148219 | frame fill | Email — two-factor-recovery-completed |
| 7710:148238 | frame fill | Email — two-factor-recovery-approved |
| 7710:148257 | frame fill | Email — two-factor-recovery-declined |
| 7710:148276 | frame fill | Email — public-report-acknowledgement |
| 7710:148295 | frame fill | Email — report-actioned |
| 7710:148316 | frame fill | Email — appeal-decision (overturned) |
| 7710:148336 | frame fill | Email — username-revoked |
| 7710:148367 | frame fill | Email — login-lockout-notice |
| 7710:148389 | frame fill | Email — contact-enquiry-notification |
| 7710:148408 | frame fill | Email — email-change-unavailable |
| 7711:147188 | frame fill | Email — verify-email — Mobile |
| 7711:147211 | frame fill | Email — username-revoked — Mobile |
| 7711:147242 | frame fill | Email — welcome — Mobile |
| 7711:147266 | frame fill | Email — account-suspended — Mobile |
| 7711:147286 | frame fill | Email — staff-account-created (moderator) — Mobile |
| 7715:147188 | frame fill | Email — appeal-decision (upheld) |
| 7726:147959 | frame fill | Email — report-actioned (warning issued) |
| 7726:147978 | frame fill | Email — report-actioned (account suspended) |
| 7726:147997 | frame fill | Email — report-actioned (dismissed) |
| 7726:148016 | frame fill | Email — guardian-consent-declined (not reinstatable) |
| 7726:148054 | frame fill | Email — guardian-consent-withdrawn (not reinstatable) |
| 7726:148074 | frame fill | Email — guardian-consent-expired (not reinstatable) |
| 7726:148094 | frame fill | Email — account-suspended (hate_or_abusive_language) |
| 7726:148126 | frame fill | Email — account-suspended (threats_or_violence) |
| 7726:148158 | frame fill | Email — account-suspended (sexual_or_inappropriate_conte |
| 7726:148190 | frame fill | Email — account-suspended (impersonation_or_fake_account |
| 7726:148222 | frame fill | Email — account-suspended (spam_or_scam) |
| 7726:148254 | frame fill | Email — account-suspended (privacy_or_image_misuse) |
| 7726:148286 | frame fill | Email — guardian-security-notice (two_factor_disabled) |
| 7726:148303 | frame fill | Email — guardian-security-notice (backup_codes_regenerat |
| 7726:148320 | frame fill | Email — guardian-security-notice (password_changed) |
| 7726:148337 | frame fill | Email — guardian-security-notice (email_changed) |
| 7726:148354 | frame fill | Email — guardian-security-notice (password_reset) |
| 7726:148371 | frame fill | Email — guardian-security-notice (login_locked) |
| 7726:148388 | frame fill | Email — guardian-safety-notice (content_removed) |
| 7726:148405 | frame fill | Email — guardian-safety-notice (account_suspended) |
| 7726:148422 | frame fill | Email — guardian-safety-notice (account_reinstated) |
| 7726:148439 | frame fill | Email — guardian-safety-notice (account_removed) |
| 7726:148456 | frame fill | Email — guardian-safety-notice (username_removed) |
| 7726:148473 | frame fill | Email — guardian-safety-notice (username_restored) |
| 7726:148490 | frame fill | Email — guardian-safety-notice (username_review_declined |
| 7726:148507 | frame fill | Email — guardian-safety-notice (room_deactivated) |
| 7726:148524 | frame fill | Email — guardian-safety-notice (media_not_approved) |
| 7726:148541 | frame fill | Email — guardian-safety-notice (profile_image_not_approv |
| 7726:148558 | frame fill | Email — guardian-safety-notice (appeal_upheld) |
| 7726:148575 | frame fill | Email — guardian-safety-notice (appeal_overturned) |
| 7726:148592 | frame fill | Email — staff-account-created (moderator, two-factor not |
| 7726:148631 | frame fill | Email — staff-account-created (moderator, no sign-in lin |
| 7726:148670 | frame fill | Email — staff-account-created (moderator, no sign-in lin |
| 7726:148709 | frame fill | Email — account-suspended (no Contact Us link) |
| 7726:148741 | frame fill | Email — guardian-safety-notice (no Contact Us link) |
| 7726:148758 | frame fill | Email — guardian-reinstatement-confirmed (no withdrawal |
| 7726:148776 | frame fill | Email — account-reinstated-by-guardian (no log-in link) |
| 7726:148797 | frame fill | Email — contact-enquiry-notification (with inbox link) |
| 7728:147959 | frame fill | Email — staff-account-created (editor, two-factor not re |
| 7728:147998 | frame fill | Email — staff-account-created (editor, no sign-in link) |
| 7728:148037 | frame fill | Email — staff-account-created (editor, no sign-in link a |
| 7728:148076 | frame fill | Email — staff-account-created (super admin, two-factor n |
| 7728:148115 | frame fill | Email — staff-account-created (super admin, no sign-in l |
| 7728:148154 | frame fill | Email — staff-account-created (super admin, no sign-in l |
| 7747:148199 | vector stroke | Community — Post — Own post — Comment settings popover — |
| 7747:148265 | vector stroke | Community — Post — Own post — Comment settings popover — |
| 7761:154201 | text fill | Profile / Own Posts — Followers link hover / Desktop |
| 7761:154285 | text fill | Profile / Own Posts — Followers link focus / Desktop |
| 7761:157320 | frame fill | Community — Feed — Load error — Desktop |
| 7761:165885 | frame fill | Bants — Room Page — Desktop — Load error |
| 7761:166082 | frame fill | Bants — Room Page — Load error — Mobile |
| 7762:170917 | frame fill | Settings — Filters — Loading |
| 7762:171091 | frame fill | Settings — Filters — Loading — Mobile |
| 7762:171128 | frame fill | Settings — Filters — Could not load |
| 7762:171304 | frame fill | Settings — Filters — Could not load — Mobile |
| 7762:171526 | frame fill | Settings — Filters — Saving — Mobile |
| 7762:171755 | frame fill | Settings — Filters — Could not save — Mobile |
| 7762:171801 | frame fill | Settings — Muted accounts — Could not load |
| 7762:171989 | frame fill | Settings — Muted accounts — Could not load — Mobile |
| 7762:172245 | frame fill | Settings — Muted accounts — Could not save — Mobile |
| 7762:172313 | frame fill | Settings — Push Notifications — Loading |
| 7762:172496 | frame fill | Settings — Push Notifications — Loading — Mobile |
| 7762:172542 | frame fill | Settings — Push Notifications — Could not load |
| 7762:172727 | frame fill | Settings — Push Notifications — Could not load — Mobile |
| 7762:172971 | frame fill | Settings — Push Notifications — Turning on — Mobile |
| 7762:173228 | frame fill | Settings — Push Notifications — Could not turn on — Mobi |
| 7762:173487 | frame fill | Settings — Push Notifications — Not allowed — Mobile |
| 7763:158882 | frame stroke | Edit Profile — Change Password — Saving |
| 7763:158974 | frame stroke | Edit Profile — Deactivate Account — Saving |
| 7763:159054 | frame stroke | Edit Profile — Delete Account — Saving |
| 7764:158280 | frame fill | Settings — Blocked Users — Desktop (load error, S2-B) |
| 7764:158748 | frame fill | Settings — Blocked Users — Mobile (load error, S2-B) |
| 7764:158938 | frame fill | Settings — Blocked Users — Desktop (unblock failed, S2-B |
| 7764:159194 | frame fill | Settings — Blocked Users — Mobile (unblock failed, S2-B) |
| 7769:158003 | frame fill | Which Club Do I Represent — Selector — Saving |
| 7769:158202 | frame fill | Which Club Do I Represent — Selector — Mobile — Saving |
| 7825:173768 | frame fill | Email — guardian-tournament-consent |
| 7825:173814 | frame fill | Email — guardian-tournament-consent-given |
| 7825:173860 | frame fill | Email — guardian-tournament-consent-withdrawn |
| 7827:174974 | frame fill | Admin Tournaments / List — Moderator, with the Age proof |
| 7843:177372 | rectangle fill | Admin Shell — Tournament coordinator |
| 7843:181083 | vector stroke | Admin Tournaments / Matches — Populated |
| 7843:181382 | vector stroke | Admin Tournaments / Matches — Disputed filter |
| 7843:181510 | vector stroke | Admin Tournaments / Matches — Empty |
| 7843:181574 | vector stroke | Admin Tournaments / Matches — Loading |
| 7843:181723 | vector stroke | Admin Tournaments / Matches — Error |
| 7843:181784 | vector stroke | Admin Tournaments / Matches — Populated, Narrow |
| 7843:181901 | vector stroke | Admin Tournaments / Matches — Empty, Narrow |
| 7853:180293 | vector stroke | Admin Tournaments / Stage settings — Group stage (editab |
| 7853:180577 | vector stroke | Admin Tournaments / Stage settings — Knockout (editable) |
| 7879:185484 | frame fill | Settings — Download my data — Requesting (Desktop) |
| 7879:188581 | frame fill | Settings — Muted accounts — Loading |
| 7879:188733 | frame fill | Settings — Muted accounts — Saving — Mobile |
| 7879:188791 | frame fill | Settings — Muted accounts — Loading — Mobile |
| 7879:190422 | frame fill | Settings — Download my data — Requesting — Mobile |
| 7880:191605 | frame fill | Admin Tournaments / Staff — Add role, role picker open, |
| 7880:191991 | frame fill | Admin Tournaments / Staff — Edit role, role picker open, |
| 7880:197168 | frame fill | Settings — Blocked Users — Desktop (loading, A8-B) |
| 7880:197781 | frame fill | Settings — Blocked Users — Mobile (loading, A8-B) |
| 7880:201030 | text fill | Settings — legacy title banner |
| 7895:187736 | frame fill | Admin Shell — Narrow |
| 7896:433 | rectangle fill | Admin Tournaments / Matches — Narrow window as the code |
| 7897:512 | vector stroke | Admin Tournaments / Matches — Populated, Narrow shell |
| 7897:645 | vector stroke | Admin Tournaments / Matches — Populated, Narrow shell, m |
| 7899:191252 | vector stroke | Admin Tournaments / Stage settings — Group stage, Narrow |
| 7899:191970 | frame fill | Admin Tournaments / Staff — Add role, role picker open, |
| 7924:190297 | frame stroke | Settings — Deactivate Account (Confirm) — Typed |
| 7924:190345 | frame stroke | Settings — Delete Account (Confirm) — Typed |
| 7924:190386 | frame stroke | Settings — Deactivate Account (Confirm) — Typed — Mobile |
| 7924:190427 | frame stroke | Settings — Delete Account (Confirm) — Typed — Mobile |
| 7925:190601 | frame stroke | Settings — Email change — Password typed |
| 7925:190680 | frame stroke | Settings — Email change — Password typed — Mobile |
| 7955:51565 | rectangle fill | Admin Shell — Tournament coordinator — Clubs active |
| 7966:202584 | frame fill | Notification Centre — Error — Desktop |
| 7966:202964 | frame fill | Notification Centre — Error — Mobile |
| 7966:203256 | frame fill | Notification Centre — Loading — Desktop |
| 7966:203638 | frame fill | Notification Centre — Loading — Mobile |
| 7966:203932 | frame fill | Notification Centre — No unread — Desktop |
| 7966:204313 | frame fill | Notification Centre — No unread — Mobile |
| 7966:213413 | frame stroke | Clubs — Browse — Loading — Desktop |
| 7966:213541 | frame stroke | Clubs — Browse — Error — Desktop |
| 7966:213670 | frame stroke | Clubs — Browse — Empty — Desktop |
| 7966:213796 | frame stroke | Clubs — Browse — Filter empty — Desktop |
| 7966:214846 | frame stroke | Clubs — Browse — Loading — Mobile |
| 7966:214909 | frame stroke | Clubs — Browse — Error — Mobile |
| 7966:215034 | frame stroke | Clubs — Browse — Filter empty — Mobile |
| 8016:241831 | rectangle fill | Admin Tournaments / List — Table, 1280 |
| 8017:242698 | rectangle fill | Admin Tournaments / Entries — Table, 1280 |
| 8017:243106 | rectangle fill | Admin Tournaments / Entries, coordinator — Table, 1280 |
| 8018:242782 | rectangle fill | Admin Tournaments / Detail, Teams by area — Table with e |
| 8018:243208 | rectangle fill | Admin Tournaments / Detail, Teams by area — Table, read- |
| 8025:243967 | text fill | Contest — Entries so far — Empty — Desktop |
| 8025:244110 | text fill | Contest — Entries so far — Empty — Mobile |
| 8025:244155 | text fill | Contest — Between Weeks — One Place Filled |
| 8025:244200 | text fill | Contest — Between Weeks — No Winners |
| 8025:244245 | text fill | Contest — Between Weeks — One Place Filled — Mobile |
| 8025:244301 | text fill | Contest — Between Weeks — No Winners — Mobile |
| 8025:245829 | frame fill | Create Post — Desktop — Contest Mode — Entry Error |
| 8037:246289 | rectangle fill | Admin — Edit role — Remove account (A17-A, #864) |
| 8038:246454 | rectangle fill | Admin — Invite members — One person — Daily limit reache |
| 8038:246619 | rectangle fill | Admin — Invite members — Many people — Check before send |
| 8040:247550 | frame fill | Admin — Invite members — Many people — Over 500 refused |
| 8042:247357 | ellipse stroke | Admin — Articles — Create New Post — Images: Uploading ( |
| 8042:247715 | rectangle fill | Admin — Articles — Create New Post — Images: Upload erro |
| 8042:248074 | frame stroke | Admin — Articles — Create New Post — Images: Two images, |
| 8042:248462 | frame stroke | Admin — Articles — Create New Post — Images: Five of fiv |
| 8042:248896 | ellipse fill | Admin — Articles — Create New Post — Images: Library pic |
| 8042:249275 | rectangle fill | Admin — Articles — Create New Post — Images: Library loa |
| 8045:247615 | frame fill | Register desktop — Invited (A17-B, #865) |
| 8045:247920 | frame fill | Register desktop — Invitation expired (A17-B, #865) |
| 8047:247529 | ellipse fill | Blog — Article Detail with inline images — Logged Out — |
| 8047:248032 | ellipse fill | Blog — Article Detail with inline images — Logged Out — |
| 8048:247686 | frame fill | Success email - member invitation (A17-B, #865) |
| 8057:247936 | frame fill | Admin — Roles — Send password reset link — 1 Super admin |
| 8057:248196 | frame fill | Admin — Roles — Send password reset link — 2 Admin viewi |
| 8058:248186 | frame fill | Admin — Roles — Send password reset link — 3 Confirm dia |
| 8058:248291 | frame fill | Admin — Roles — Send password reset link — 4 Sent (TRN-4 |
| 8058:248509 | frame fill | Admin — Roles — Send password reset link — 5 Could not s |
| 8058:248728 | frame fill | Admin — Roles — Send password reset link — 6 Refused, ac |
| 8062:248744 | frame fill | Admin — Roles — Send password reset link — Narrow 390 — |
| 8062:248823 | frame fill | Admin — Roles — Send password reset link — Narrow 390 — |
| 8063:248792 | frame fill | Admin — Roles — Send password reset link — Narrow 390 — |
| 8063:248861 | frame fill | Admin — Roles — Send password reset link — Narrow 390 — |
| 8063:248942 | frame fill | Admin — Roles — Send password reset link — Narrow 390 — |
| 8063:249024 | frame fill | Admin — Roles — Send password reset link — Narrow 390 — |
| 8063:249130 | frame fill | Email — staff password reset link (TRN-4O2, #873) |
| 8063:249169 | frame fill | Email — staff password reset link — Mobile (TRN-4O2, #87 |
| 8082:251001 | frame fill | Admin — Contest — Create Contest — Late start — Month pi |
| 8094:252327 | frame fill | Community — Home Feed — Messages collapsed — Desktop |
| 8094:255026 | ellipse fill | Community — Home Feed — Desktop narrow (1080-1279) |
| 8117:252868 | frame fill | Settings — Accessibility — Reduce motion on — Mobile |
| 8117:252934 | frame fill | Settings — Accessibility — Increase contrast on — Mobile |
| 8117:253002 | frame fill | Settings — Accessibility — Device asks, locked — Mobile |
| 8125:253905 | frame fill | Community — Trends rail — Empty — Desktop |
| 8125:254213 | frame fill | Community — Trends rail — Load error — Desktop |
| 8129:253683 | text fill | Contest — Between Weeks — Week Forfeited |
| 8129:253722 | text fill | Contest — Between Weeks — Week Forfeited — Mobile |
| 8129:253772 | text fill | Contest — Between Weeks — Before the Final |
| 8129:253812 | text fill | Contest — Between Weeks — Before the Final — Mobile |
| 8129:254085 | text fill | Contest — Entries so far — Error — Desktop |
| 8129:254122 | text fill | Contest — Entries so far — Error — Mobile |
| 8129:254170 | text fill | Contest — Entries so far — Loading — Desktop |
| 8129:254211 | text fill | Contest — Entries so far — Loading — Mobile |
| 8129:255688 | text fill | Profile / Other person — Minor, Posts empty / Desktop |
| 8129:255832 | text fill | Profile / Other person — Minor, Posts empty / Mobile |
| 8129:255887 | text fill | Profile / Other person — Minor, Media populated / Deskto |
| 8129:256074 | text fill | Profile / Other person — Minor, Media populated / Mobile |
| 8129:256172 | text fill | Profile / Other person — Minor, Media empty / Desktop |
| 8129:256316 | text fill | Profile / Other person — Minor, Media empty / Mobile |
| 8131:256165 | text fill | Profile / Other person — Pinned final entry / Desktop |
| 8131:256387 | text fill | Profile / Other person — Pinned final entry / Mobile |
| 8132:255062 | rectangle fill | Profile — Own — Saved empty — Desktop |
| 8132:255927 | rectangle fill | Community — Profile · Saved empty — Mobile |
| 8152:1126 | ellipse fill | Club Picker — 1 Loading (spinner) |
| 8158:256108 | frame fill | Settings — Muted accounts — People list — Load failed |
| 8158:256183 | frame fill | Settings — Muted accounts — People list — Unmute failed |
| 8158:256370 | frame fill | Settings — Muted accounts — People list — Empty — Mobile |
| 8158:256460 | frame fill | Settings — Muted accounts — People list — Loading — Mobi |
| 8158:256553 | frame fill | Settings — Muted accounts — People list — Load failed — |
| 8158:256647 | frame fill | Settings — Muted accounts — People list — Unmute failed |
| 8158:256760 | frame fill | Settings — Muted accounts — People list — Load more — Mo |
| 8158:257619 | frame fill | Profile — Other User — Profile menu, Unmute — Desktop |
| 8158:258491 | frame fill | Profile — Other User — Profile menu, Unmute — Mobile |
| 8160:256875 | frame stroke | Edit Profile — Preferred Club — Empty — Desktop |
| 8160:256884 | frame stroke | Edit Profile — Preferred Club — Chosen — Desktop |
| 8160:256899 | frame stroke | Edit Profile — Preferred Club — Legacy text — Desktop |
| 8160:256913 | frame stroke | Edit Profile — Preferred Club — Picker open — Desktop |
| 8160:256964 | frame stroke | Edit Profile — Preferred Club — Picker, Load more — Desk |
| 8160:257017 | frame stroke | Edit Profile — Preferred Club — No match — Desktop |
| 8160:257037 | frame stroke | Edit Profile — Preferred Club — Loading — Desktop |
| 8160:257059 | frame stroke | Edit Profile — Preferred Club — Load failed — Desktop |
| 8160:257082 | frame stroke | Edit Profile — Preferred Club — Empty — Mobile |
| 8160:257091 | frame stroke | Edit Profile — Preferred Club — Chosen — Mobile |
| 8160:257106 | frame stroke | Edit Profile — Preferred Club — Legacy text — Mobile |
| 8160:257120 | frame stroke | Edit Profile — Preferred Club — Picker open — Mobile |
| 8160:257171 | frame stroke | Edit Profile — Preferred Club — Picker, Load more — Mobi |
| 8160:257224 | frame stroke | Edit Profile — Preferred Club — No match — Mobile |
| 8160:257244 | frame stroke | Edit Profile — Preferred Club — Loading — Mobile |
| 8160:257266 | frame stroke | Edit Profile — Preferred Club — Load failed — Mobile |
| 8161:256919 | frame fill | Bants — Profile card — Loaded, with picture — Desktop |
| 8161:259306 | frame fill | Bants — Profile card — Loading — Desktop |
| 8161:264086 | frame fill | Bants — Profile card — Loaded, with picture — Mobile |
| 8161:264517 | frame fill | Bants — Profile card — Loading — Mobile |
| 8174:1496 | ellipse fill | Club Picker — 1 Loading (spinner) — Mobile |
| 8175:1237 | frame fill | Create Profile — Preferred Club — Empty — Desktop |
| 8175:1507 | frame fill | Create Profile — Preferred Club — Chosen — Desktop |
| 8175:1783 | frame fill | Create Profile — Preferred Club — Picker open — Desktop |
| 8175:2095 | frame fill | Create Profile — Preferred Club — No match — Desktop |
| 8175:2376 | frame fill | Create Profile — Preferred Club — Loading — Desktop |
| 8175:2659 | frame fill | Create Profile — Preferred Club — Load failed — Desktop |
| 8176:1316 | frame stroke | Create Profile — Preferred Club — Empty — Mobile |
| 8176:1411 | frame stroke | Create Profile — Preferred Club — Chosen — Mobile |
| 8176:1512 | frame stroke | Create Profile — Preferred Club — Picker open — Mobile |
| 8176:1649 | frame stroke | Create Profile — Preferred Club — No match — Mobile |
| 8176:1755 | frame stroke | Create Profile — Preferred Club — Loading — Mobile |
| 8176:1863 | frame stroke | Create Profile — Preferred Club — Load failed — Mobile |
| 8181:257779 | frame fill | Settings — Muted accounts — People list — Load more — Lo |
| 8181:257888 | frame fill | Settings — Muted accounts — People list — Load more — Fa |
| 8196:4479 | vector stroke | Admin Tournaments / Stage settings — Seeding options ope |
| 8265:260801 | frame stroke | Club — Fan Page — Disabled club — Member — Desktop — clu |
| 8265:261093 | frame stroke | Club — Fan Page — Disabled club — Member — Mobile — club |
| 8271:261442 | text fill | Profile — Other User — Requested — Desktop (A33-B) |
| 8271:262319 | text fill | Community — Profile — Other User — Requested — Mobile (A |
| 8288:262603 | frame fill | Community — Home Feed — Deletion cancelled banner — Desk |
| 8294:262858 | frame fill | Email — sign-up — confirm your email (A33-B) |
| 8294:262879 | frame fill | Email — sign-up — you already have an account (A33-B) |
| 8294:262900 | frame fill | Email — account deletion cancelled (A33-B) |
| 8297:264272 | frame fill | Notification Centre — Feed — Follow and fixture rows — D |
| 8297:264729 | frame fill | Notification Centre — Feed — Follow and fixture rows — M |
| 8327:263644 | frame fill | Admin — Articles — List (A32-C) |
| 8328:263776 | frame fill | Admin — Articles — List — Load more (A32-C) |
| 8328:263862 | frame fill | Admin — Articles — List — Empty (A32-C) |
| 8328:263948 | frame fill | Admin — Articles — List — Loading (A32-C) |
| 8328:264034 | frame fill | Admin — Articles — List — Load error (A32-C) |
| 8331:264285 | frame fill | Admin — Competitions — List (A32-C) |
| 8331:264749 | frame fill | Admin — Competitions — List — Empty (A32-C) |
| 8331:265102 | frame fill | Admin — Competitions — List — Loading (A32-C) |
| 8331:265454 | frame fill | Admin — Competitions — List — Load error (A32-C) |
| 8332:264789 | frame fill | Admin — Tournaments — List (A32-C) |
| 8332:265267 | frame fill | Admin — Tournaments — List — Empty (A32-C) |
| 8332:265620 | frame fill | Admin — Tournaments — List — Loading (A32-C) |
| 8332:265972 | frame fill | Admin — Tournaments — List — Load error (A32-C) |
| 8385:270731 | frame fill | Admin — Tournaments — Detail — Registration open (A32-E) |
| 8386:269284 | frame fill | Admin — Tournaments — Detail — Area rename (A32-E) |
| 8386:269747 | frame fill | Admin — Tournaments — Detail — Player names on (A32-E) |
| 8386:270204 | frame fill | Admin — Tournaments — Detail — Registration closed (A32- |
| 8389:269659 | frame fill | Admin — Tournaments — Detail — Draft, adding a stage (A3 |
| 8412:271812 | frame fill | Admin — Tournaments — Detail — Area paste dialog, workin |
| 8412:272213 | frame fill | Admin — Tournaments — Detail — Area paste dialog (A32-G) |
| 8412:272614 | frame fill | Admin — Tournaments — Detail — Area paste dialog, refuse |
| 8412:273019 | frame fill | Admin — Tournaments — Detail — Cancel tournament dialog, |
| 8412:273414 | frame fill | Admin — Tournaments — Detail — Cancel tournament dialog |
| 8412:274434 | frame fill | Admin — Tournaments — Detail — Show player names dialog |
| 8412:274829 | frame fill | Admin — Tournaments — Detail — Show player names dialog, |
| 8412:275224 | frame fill | Admin — Tournaments — Detail — Start tournament dialog, |
| 8412:275619 | frame fill | Admin — Tournaments — Detail — Start tournament dialog ( |
| 8424:274687 | frame fill | Admin — Users — Delete error — Row error (A32-G) |
| 8424:274938 | frame fill | Admin — Users — Unblock error — Row error (A32-G) |
| 8425:275056 | frame fill | Admin — Categories — List — Toggle error (A32-G) |
| 8428:276242 | frame fill | Admin — Competitions — Manage — Close entries error (A32 |
| 8432:276814 | frame fill | Admin — Tournaments — Settings — Largest team sheet fiel |
| 8432:277276 | frame fill | Admin — Tournaments — Settings — Refused by the API (A32 |
| 8435:277064 | frame fill | Admin — Tournaments — Detail — Add stage, name empty (A3 |
| 8435:277603 | frame fill | Admin — Tournaments — Detail — Add stage, refused (A32-G |
| 8435:278142 | frame fill | Admin — Tournaments — Detail — Stage name empty (A32-G) |
| 8435:278687 | frame fill | Admin — Tournaments — Detail — Stage save refused (A32-G |
| 8435:279232 | frame fill | Admin — Tournaments — Detail — Stage delete refused (A32 |
| 8435:279771 | frame fill | Admin — Tournaments — Detail — Open refused (A32-G) |
| 8435:280311 | frame fill | Admin — Tournaments — Detail — Start date refused (A32-G |
| 8438:277939 | frame fill | Admin — Tournaments — Detail — Area add, duplicate name |
| 8438:278398 | frame fill | Admin — Tournaments — Detail — Area delete refused (A32- |
| 8438:278857 | frame fill | Admin — Tournaments — Detail — Area rename, duplicate na |
| 8438:279310 | frame fill | Admin — Tournaments — Detail — Area rename, name empty ( |
| 8439:278439 | frame fill | Admin — Tournaments — Detail — Cancel refused (A32-G) |
| 8439:278899 | frame fill | Admin — Tournaments — Detail — Start refused (A32-G) |
| 8439:279359 | frame fill | Admin — Tournaments — Detail — Player names refused (A32 |
| 8458:280719 | frame fill | Admin — Tournaments — Stage settings — Field errors (A32 |
| 8459:280844 | frame fill | Admin — Tournaments — Stage settings — Locked by matches |
| 8459:281306 | frame fill | Admin — Tournaments — Stage settings — Refused by the AP |
| 8469:283335 | ellipse fill | Admin — Tournaments — Match result — Error, walkover wit |
| 8481:285538 | frame fill | Admin — Tournaments — Settings — Saving (A32-G) |
| 8482:286281 | frame fill | Admin — Tournaments — Detail — Opening (A32-G) |
| 8488:286704 | frame fill | Admin — Tournaments — Stage settings — Saving (A32-G) |
| 8492:287977 | frame fill | Admin — Tournaments — Age proof review — Rejecting (A32- |
| 8503:289469 | frame fill | Admin — Tournaments — Settings — Saved (A32-G) |
| 8503:289800 | frame fill | Admin — Tournaments — Settings — Values set (A32-G) |
| 8504:289719 | frame fill | Admin — Tournaments — List — Editor view (A32-G) |
| 8507:289845 | frame fill | Admin — Tournaments — Detail — Cancelled (A32-G) |
| 8507:290306 | frame fill | Admin — Tournaments — Detail — Finished (A32-G) |
| 8507:291224 | frame fill | Admin — Tournaments — Detail — Running (A32-G) |
| 8510:292920 | frame fill | Admin — Tournaments — Detail — Draft, ready to open (A32 |
| 8510:293432 | frame fill | Admin — Tournaments — Detail — Start date edited (A32-G) |
| 8510:293944 | frame fill | Admin — Tournaments — Detail — Stage edited (A32-G) |
| 8510:294462 | frame fill | Admin — Tournaments — Detail — Open blocked, start date |
| 8510:294978 | frame fill | Admin — Tournaments — Detail — Open blocked, nothing set |
| 8510:295498 | frame fill | Admin — Tournaments — Detail — Areas at the limit (A32-G |
| 8518:292113 | frame stroke | Admin — Tournaments — Progression — Finished (A32-G) |
| 8519:293707 | frame stroke | Admin — Tournaments — Schedule matches — Finished (A32-G |
| 8522:292625 | frame fill | Admin — Tournaments — Stage settings — Saved (A32-G) |
| 8522:293085 | frame fill | Admin — Tournaments — Stage settings — Area knockout (A3 |
| 8524:292875 | frame fill | Admin — Tournaments — Stage settings — Tie-break, all op |
| 8524:293407 | frame fill | Admin — Tournaments — Stage settings — Tie-break, defaul |
| 8524:293891 | frame fill | Admin — Tournaments — Stage settings — Values set (A32-G |
| 8527:294240 | frame fill | Admin — Tournaments — Standings — Ties unresolved (A32-G |
| 8533:294146 | frame fill | Admin — Tournaments — Age proof review — Reject panel (A |
| 8533:294356 | frame fill | Admin — Tournaments — Age proof review — Reject, reason |
| 8535:294625 | frame stroke | Admin — Tournaments — Match add — Tournament finished (A |
| 8535:294848 | vector stroke | Admin — Tournaments — Match add — Knockout slots (A32-G) |
| 8535:295277 | vector stroke | Admin — Tournaments — Match edit — Waiting slots (A32-G) |
| 8537:295375 | vector stroke | Admin — Tournaments — Match result — Enter, scorers (A32 |
| 8537:295725 | ellipse fill | Admin — Tournaments — Match result — Enter, walkover (A3 |
| 8537:295963 | frame fill | Admin — Tournaments — Match view — Result entered (A32-G |
| 8554:294833 | text fill | Profile / Own — Followers list / Desktop (FG1) |
| 8554:295042 | text fill | Profile / Own — Following list / Desktop (FG1) |
| 8554:295251 | text fill | Profile / Own — Followers list / Mobile (FG1) |
| 8554:295371 | text fill | Profile / Own — Following list / Mobile (FG1) |
| 8563:296580 | frame fill | Search — Trending tab, topics (nothing searched) — Deskt |
| 8563:299052 | frame fill | Search — Trending tab, posts (searched) — Desktop |
| 8563:301551 | frame fill | Search — News tab — Desktop |
| 8563:304037 | frame fill | Search — Sport tab — Desktop |
| 8644:387479 | frame fill | Web — Login — Stay signed in ticked — Desktop (FA) |
| 8644:387785 | frame fill | Web — Login — Missing email or password — Desktop (FA) |
| 8644:388093 | frame fill | Web — Login — Wrong email or password — Desktop (FA) |
| 8644:388401 | frame fill | Web — Login — Logging in — Desktop (FA) |
| 8644:388709 | frame fill | Web — Login — Deletion requested note — Desktop (FA) |
| 8644:389017 | frame fill | Web — Login — Sign in to reactivate note — Desktop (FA) |
| 8644:390641 | frame fill | Web — Sign up — Register errors — Desktop (FA) |
| 8644:391077 | frame fill | Web — Sign up — Creating account — Desktop (FA) |
| 8644:391944 | frame fill | Web — Sign in — Skip link focused — Desktop (FA) |
| 8644:392254 | frame fill | Web — Forgot password — Sending — Desktop (FA) |
| 8647:387616 | frame fill | Web — Forgot password — Send failed — Desktop (FA) |
| 8647:387866 | frame fill | Web — Reset password — Link missing — Desktop (FA) |
| 8647:388108 | frame fill | Web — Reset password — Passwords do not match — Desktop |
| 8647:388374 | frame fill | Web — Reset password — Submitting — Desktop (FA) |
| 8647:388638 | frame fill | Web — Reset password — Failed — Desktop (FA) |
| 8648:393216 | frame fill | Web — Create profile — Club picker empty — Desktop (FA) |
| 8648:393616 | frame fill | Web — Create profile — Club picker load more loading — D |
| 8648:394066 | frame fill | Web — Create profile — Club legacy — Desktop (FA) |
| 8648:394449 | frame fill | Web — Create profile — Error — Desktop (FA) |
| 8648:394833 | frame fill | Web — Create profile — Saving — Desktop (FA) |
| 8648:395455 | instance fill | Web — Create profile — Username review too many attempts |
| 8666:372611 | vector fill | Web — Community — Match commentary empty — Desktop (FA) |
| 8666:373144 | vector fill | Web — Community — Match commentary error — Desktop (FA) |
| 8666:373674 | vector fill | Web — Community — Match commentary loading — Desktop (FA |
| 8666:374204 | vector fill | Web — Community — Match H2H empty — Desktop (FA) |
| 8666:374860 | vector fill | Web — Community — Match H2H error — Desktop (FA) |
| 8670:367102 | vector fill | Web — Community — Match H2H loading — Desktop (FA) |
| 8670:369172 | vector fill | Web — Community — Match lineups empty — Desktop (FA) |
| 8670:369888 | vector fill | Web — Community — Match lineups error — Desktop (FA) |
| 8670:370599 | vector fill | Web — Community — Match lineups loading — Desktop (FA) |
| 8670:371310 | vector fill | Web — Community — Match momentum empty — Desktop (FA) |
| 8670:371793 | vector fill | Web — Community — Match momentum error — Desktop (FA) |
| 8670:372278 | vector fill | Web — Community — Match momentum loading — Desktop (FA) |
| 8670:372763 | vector fill | Web — Community — Match standings empty — Desktop (FA) |
| 8670:373484 | vector fill | Web — Community — Match standings error — Desktop (FA) |
| 8670:374208 | vector fill | Web — Community — Match standings loading — Desktop (FA) |
| 8670:374932 | vector fill | Web — Community — Match top scorers error — Desktop (FA) |
| 8670:376244 | vector fill | Web — Community — Match stats box score error — Desktop |
| 8670:377149 | vector fill | Web — Community — Match stats error — Desktop (FA) |
| 8670:378054 | vector fill | Web — Community — Match stats empty — Desktop (FA) |
| 8670:378957 | vector fill | Web — Community — Match stats loading — Desktop (FA) |
| 8670:379862 | vector fill | Web — Community — Match stats ratings and xG unavailable |
| 8670:380769 | vector fill | Web — Community — Match stats ratings and xG hidden — De |
| 8670:382486 | vector fill | Web — Community — Match summary empty — Desktop (FA) |
| 8670:382968 | vector fill | Web — Community — Match summary error — Desktop (FA) |
| 8670:383452 | vector fill | Web — Community — Match summary loading — Desktop (FA) |
| 8670:383937 | vector fill | Web — Community — Match video empty — Desktop (FA) |
| 8670:384402 | vector fill | Web — Community — Match video error — Desktop (FA) |
| 8670:384869 | vector fill | Web — Community — Match video loading — Desktop (FA) |
| 8670:385336 | rectangle fill | Web — Community — Match status live — Desktop (FA) |
| 8670:385804 | rectangle fill | Web — Community — Match status live — Mobile (FA) |
| 8670:386185 | vector fill | Web — Community — Match status postponed — Desktop (FA) |
| 8670:386885 | vector fill | Web — Community — Match status scheduled — Desktop (FA) |
| 8670:387585 | vector fill | Web — Community — Match commentary penalties filter — De |
| 8670:388550 | rectangle fill | Web — Community — Match summary with penalties — Desktop |
| 8670:389018 | rectangle fill | Web — Community — Match summary with penalties — Mobile |
| 8670:391346 | vector fill | Web — Sports Hub — Live filter — Desktop (FA) |
| 8670:391857 | vector fill | Web — Sports Hub — Live filter — Mobile (FA) |
| 8675:380513 | vector fill | Web — Match Centre — Advanced statistics, no data — Desk |
| 8675:381067 | vector fill | Web — Match Centre — Player ratings and xG loading — Des |
| 8675:382565 | vector fill | Web — Match Centre — Standings, no league information — |
| 8675:383230 | vector fill | Web — Match Centre — Top scorers, none yet — Desktop (FA |
| 8675:384552 | vector fill | Web — Match Centre — Top scorers, no data — Desktop (FA) |
| 8675:385874 | vector fill | Web — Match Centre — Video, one category picked — Deskto |
| 8675:386716 | vector fill | Web — Match Centre — H2H, loading more matches — Desktop |
| 8675:387923 | vector fill | Web — Match Centre — H2H, loading more failed — Desktop |
| 8675:389132 | vector fill | Web — Match Centre — Momentum, no spell recorded — Deskt |
| 8675:390006 | vector fill | Web — Match Centre — Standings with form — Desktop (FA) |
| 8675:391460 | vector fill | Web — Match Centre — Player table, away team — Desktop ( |
| 8675:393175 | vector fill | Web — Match Centre — Lineups as team lists — Desktop (FA |
| 8675:394165 | vector fill | Web — Match Centre — Lineups, expected lineups no data — |
