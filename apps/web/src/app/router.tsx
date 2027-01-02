// Route table for apps/web.
//
// react-router is pinned to ^8.3.0 in package.json -- upgraded from
// react-router@7.18.2 (Decision Log #25) once React 19 landed (Decision
// Log #27) satisfied v8's react/react-dom >=19.2.7 peer floor; see
// Decision Log #28 for the v7->v8 upgrade itself. react-router-dom (the
// v6 package this app originally migrated off of) no longer exists as of
// v8 -- it's fully removed upstream, not just deprecated -- but this app
// already imported everything from the unified "react-router" package
// since the v7 migration, so that removal has no effect here. This app
// renders via plain ReactDOM.createRoot (src/main.tsx), not SSR/
// hydration, so the "react-router/dom" subpath (needed only for
// framework-mode hydration) is not used here -- createBrowserRouter/
// RouterProvider/Outlet/Link/NavLink/useNavigate/useSearchParams/
// MemoryRouter all still come from the main "react-router" package,
// confirmed still exported from there in v8.3.0. This still uses the
// same v6.4+ data-router API (createBrowserRouter + RouterProvider), not
// the older <BrowserRouter>/<Switch> v5 pattern. No `future` flags were
// ever opted into here, so v8's removal of the `future.v8_*` flag set
// required no changes to this file.
//
// Add your route as a child of the root AppShell route below -- you do
// NOT need to touch AppShell, Header, or main.tsx to do this. Replace the
// corresponding placeholder page file in src/pages instead of adding a
// new route path, unless your screen genuinely needs a new path not
// listed here (in which case, add it here too).
//
// EXCEPTION: the four core auth routes (/login, /signup, /forgot-password,
// /reset-password) are children of AuthChrome, not AppShell -- they get
// the logo-only "Top Bar -- Soccernity" instead of the full site Header
// (Build Plan Decision Log #172; see AuthChrome.tsx / LoginPage.tsx).
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import AppShell from "../layout/AppShell";
import FooterLayout from "../layout/FooterLayout";
import AuthChrome from "../layout/AuthChrome";
import TitledRootLayout from "../layout/TitledRootLayout";
import HomePage from "../pages/HomePage";
import SportsHubPage from "../pages/SportsHubPage";
import MatchCentrePage from "../pages/sports-hub/MatchCentrePage";
import BlogPage from "../pages/BlogPage";
import ArticleDetailPage from "../pages/blog/ArticleDetailPage";
import LeaderboardPage from "../pages/LeaderboardPage";
import PastContestsPage from "../pages/contest/PastContestsPage";
import PastContestPage from "../pages/contest/PastContestPage";
import ContestPage from "../pages/ContestPage";
import ContestVotingPage from "../pages/ContestVotingPage";
import CompetitionsPage from "../pages/competitions/CompetitionsPage";
import CompetitionDetailPage from "../pages/competitions/CompetitionDetailPage";
import CompetitionEnterPage from "../pages/competitions/CompetitionEnterPage";
import CompetitionPredictPage from "../pages/competitions/CompetitionPredictPage";
import CompetitionVotePage from "../pages/competitions/CompetitionVotePage";
import CommunityPage from "../pages/CommunityPage";
import PostPage from "../pages/PostPage";
import SearchTrendingPage from "../pages/SearchTrendingPage";
import ClubsPage from "../pages/ClubsPage";
import ClubFanPage from "../pages/ClubFanPage";
import GrassrootsPage from "../pages/GrassrootsPage";
import GrassrootsTeamPage from "../pages/GrassrootsTeamPage";
import GrassrootsRegisterTeamPage from "../pages/GrassrootsRegisterTeamPage";
import GrassrootsScheduleFixturePage from "../pages/GrassrootsScheduleFixturePage";
import GrassrootsFixturePage from "../pages/GrassrootsFixturePage";
import CommunityGroupsPage from "../pages/CommunityGroupsPage";
import CommunityGroupPage from "../pages/CommunityGroupPage";
import CreateCommunityGroupPage from "../pages/CreateCommunityGroupPage";
import ComingSoonPage from "../pages/ComingSoonPage";
import BanterPage from "../pages/BanterPage";
import BanterRoomPage from "../pages/BanterRoomPage";
import MessagesPage from "../pages/MessagesPage";
import NewConversationPage from "../pages/messages/NewConversationPage";
import ConversationPage from "../pages/messages/ConversationPage";
import LoginPage from "../pages/LoginPage";
import SignupPage from "../pages/SignupPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";
import GuardianConsentPage from "../pages/GuardianConsentPage";
import ChangeGuardianEmailPage from "../pages/guardian-consent/ChangeGuardianEmailPage";
import GuardianConsentConfirmPage from "../pages/GuardianConsentConfirmPage";
import GuardianWithdrawalPage from "../pages/guardian-consent/GuardianWithdrawalPage";
import GuardianReinstatementPage from "../pages/guardian-consent/GuardianReinstatementPage";
import RecoveryConfirmPage from "../pages/twoFactor/recovery/RecoveryConfirmPage";
import RecoveryCancelPage from "../pages/twoFactor/recovery/RecoveryCancelPage";
import RecoveryGuardianPage from "../pages/twoFactor/recovery/RecoveryGuardianPage";
import VerifyEmailPage from "../pages/VerifyEmailPage";
import InvitationOptOutPage from "../pages/InvitationOptOutPage";
import VerifyEmailPromptPage from "../pages/VerifyEmailPromptPage";
import CreateProfilePage from "../pages/CreateProfilePage";
import ContinuePage from "../pages/ContinuePage";
import ClubPickerRoute from "../pages/signup/ClubPickerRoute";
import ProfilePage from "../pages/ProfilePage";
import NotificationCentrePage from "../pages/NotificationCentrePage";
import FollowRequestsPage from "../pages/followRequests/FollowRequestsPage";
import FeatureOnHomePage from "../pages/talents/FeatureOnHomePage";
import GuardianFeaturePage from "../pages/talents/GuardianFeaturePage";
import GuardianTeamPage from "../pages/grassroots/GuardianTeamPage";
import TournamentsListPage from "../pages/grassroots/tournaments/TournamentsListPage";
import TournamentPage from "../pages/grassroots/tournaments/TournamentPage";
import TournamentAreaPage from "../pages/grassroots/tournaments/TournamentAreaPage";
import TournamentMatchesPage from "../pages/grassroots/tournaments/TournamentMatchesPage";
import TournamentMatchPage from "../pages/grassroots/tournaments/TournamentMatchPage";
import TournamentStagePage from "../pages/grassroots/tournaments/TournamentStagePage";
import EnterTeamPage from "../pages/grassroots/tournaments/EnterTeamPage";
import AddTournamentPlayersPage from "../pages/grassroots/tournaments/AddTournamentPlayersPage";
import MyTournamentsPage from "../pages/grassroots/tournaments/MyTournamentsPage";
import AgeProofPage from "../pages/grassroots/tournaments/AgeProofPage";
import AdultConsentPage from "../pages/grassroots/tournaments/AdultConsentPage";
import GuardianTournamentConsentPage from "../pages/grassroots/tournaments/GuardianTournamentConsentPage";
import GuardianTournamentWithdrawPage from "../pages/grassroots/tournaments/GuardianTournamentWithdrawPage";
import PrivacySettingsPage from "../pages/PrivacySettingsPage";
import DirectMessagesSettingsPage from "../pages/settings/DirectMessagesSettingsPage";
import YourPostsSettingsPage from "../pages/settings/YourPostsSettingsPage";
import BlockedUsersPage from "../pages/settings/BlockedUsersPage";
import DataExportPage from "../pages/settings/DataExportPage";
import OtherProfilePage from "../pages/OtherProfilePage";
import ChangePasswordPage from "../pages/settings/ChangePasswordPage";
import AccountInformationPage from "../pages/settings/AccountInformationPage";
import ChangeEmailPage from "../pages/settings/ChangeEmailPage";
import EmailChangeConfirmPage from "../pages/email-change/EmailChangeConfirmPage";
import DeactivateAccountPage from "../pages/settings/DeactivateAccountPage";
import DeleteAccountPage from "../pages/settings/DeleteAccountPage";
import SettingsLayout from "../pages/settings/SettingsLayout";
import SettingsLandingPage from "../pages/settings/SettingsLandingPage";
import SettingsMenuPage from "../pages/settings/SettingsMenuPage";
import AccountOverviewPage from "../pages/settings/AccountOverviewPage";
import ClubRepresentationPage from "../pages/settings/ClubRepresentationPage";
import SecurityOverviewPage from "../pages/settings/SecurityOverviewPage";
import TwoFactorAuthPage from "../pages/settings/TwoFactorAuthPage";
import NotificationPreferencesPage from "../pages/settings/NotificationPreferencesPage";
import NotificationFiltersPage from "../pages/settings/NotificationFiltersPage";
import PushNotificationsPage from "../pages/settings/PushNotificationsPage";
import EmailNotificationsPage from "../pages/settings/EmailNotificationsPage";
import MutedAccountsPage from "../pages/settings/MutedAccountsPage";
import DisplaySettingsPage from "../pages/settings/DisplaySettingsPage";
import AccessibilityPage from "../pages/settings/AccessibilityPage";
import LanguagePage from "../pages/settings/LanguagePage";
import DataUsagePage from "../pages/settings/DataUsagePage";
import InactiveAccountPage from "../pages/InactiveAccountPage";
import ReportPage from "../pages/ReportPage";
import ContactPage from "../pages/ContactPage";
import NotFoundPage from "../pages/NotFoundPage";
import { TermsPage, PrivacyPage } from "../pages/legal/LegalPage";
import type { PageRouteHandle } from "../lib/pageTitle";

// Every page route names itself for the browser tab (lib/pageTitle.ts). Static words only: never a name,
// username, email address, token or code.
const page = (title: string | null): PageRouteHandle => ({ title });

const pageRoutes: RouteObject[] = [
  {
    // Core auth routes -- logo-only Top Bar, NOT the site Header. Pathless
    // layout route: children below resolve to /login, /signup, etc. See
    // AuthChrome.tsx and Build Plan Decision Log #172.
    element: <AuthChrome />,
    children: [
      { path: "login", element: <LoginPage />, handle: page("Log in") }, // F2
      { path: "signup", element: <SignupPage />, handle: page("Sign up") }, // F3 (age gate + signup)
      { path: "forgot-password", element: <ForgotPasswordPage />, handle: page("Forgot password") }, // F4
      { path: "reset-password", element: <ResetPasswordPage />, handle: page("Reset password") }, // F4
      // Login-time interstitial for a deactivated ("inactive") account:
      // reached only from LoginPage, which passes { email, password } via
      // in-memory router state. Activate -> POST /auth/reactivate-account;
      // Delete -> POST /auth/delete-inactive-account. Figma "Inactive
      // Account" 1662:2782 -> "— Delete (Confirm)" 6217:14677 (Decision
      // Log #220/#221). See InactiveAccountPage.tsx.
      { path: "account/inactive", element: <InactiveAccountPage />, handle: page("Inactive account") },
      // B-125 (Decision Log #367, #394 A6): the sign-up flow after Register,
      // driven by the server's `nextStep` (lib/onboarding.ts). Register -> a
      // minor goes to /guardian-consent (Restricted Pending); an adult goes
      // to the verify prompt -> Create Profile -> the one-time Club Picker ->
      // /community. All under the logo-only Top Bar like the rest of the
      // pre-app flow. `continue` is a resolver for places with no fresh
      // `nextStep` of their own (Verified screen, approved-consent page).
      { path: "verify-email/prompt", element: <VerifyEmailPromptPage />, handle: page("Verify your email") },
      { path: "create-profile", element: <CreateProfilePage />, handle: page("Create your profile") },
      { path: "signup/clubs", element: <ClubPickerRoute />, handle: page("Choose your clubs") },
      { path: "continue", element: <ContinuePage />, handle: page("Continue") },
      // Guardian withdrawal (B-080 / B-112, Decision Log #414 item 1): a guardian taking back consent.
      // The guardian has no account, so this is under the logo-only Top Bar like the Figma frames
      // (6654:2 and the five that follow). A link token (after `#`, or `?token=` on links already sent) is the
      // withdrawal email's link and pre-fills the code; the consent email links here without a token. See GuardianWithdrawalPage.tsx.
      { path: "guardian-consent/withdraw", element: <GuardianWithdrawalPage />, handle: page("Withdraw guardian consent") },
      // CH-H34: a guardian reinstates a closed account within the 30 days (request form and emailed link).
      { path: "guardian-consent/reinstate", element: <GuardianReinstatementPage />, handle: page("Reinstate an account") },
      // The guardian's own confirm page (F5; W9 B-176): the same reasoning as the withdrawal page above
      // (a guardian has no account and needs no site nav), and the Figma frame 5108:6629 is a bare
      // centred card with the logo. The page's full-bleed CSS cancels AuthChrome's 32px padding.
      { path: "guardian-consent/confirm", element: <GuardianConsentConfirmPage />, handle: page("Guardian consent") },
      // Talents (Decision Log #649): a guardian's answer about one clip.
      { path: "guardian-consent/feature", element: <GuardianFeaturePage />, handle: page("Guardian permission for a clip") },
      // CH-H35: a guardian's answer about one grassroots team membership.
      { path: "guardian-consent/team", element: <GuardianTeamPage />, handle: page("Guardian permission for a team") },
      // TRN-3C: a guardian's answer about one tournament registration (approve or decline), and the separate,
      // persistent withdraw link. Public, no sign-in; opening a link changes nothing, only a button press does.
      { path: "guardian-consent/tournament", element: <GuardianTournamentConsentPage />, handle: page("Guardian permission for a tournament") },
      { path: "guardian-consent/tournament/withdraw", element: <GuardianTournamentWithdrawPage />, handle: page("Withdraw tournament permission") },
      // User two-factor recovery (B-278; backend B-276, Decision Log #455, #456): the pages the lost-device
      // recovery emails link to. Nobody is signed in here (the person cannot sign in; a guardian has no
      // account), so they sit under the logo-only Top Bar like the guardian pages. The token after `#` (see
      // useRecoveryToken) selects the request; each page reads its link on load (no side effects) and only changes anything on a button press.
      { path: "two-factor-recovery/confirm", element: <RecoveryConfirmPage />, handle: page("Confirm two-factor recovery") },
      { path: "two-factor-recovery/cancel", element: <RecoveryCancelPage />, handle: page("Cancel two-factor recovery") },
      { path: "two-factor-recovery/guardian", element: <RecoveryGuardianPage />, handle: page("Approve two-factor recovery") },
      // B-059: the page the email-change link opens. Public (the link's secret is the credential),
      // so it sits under the logo-only Top Bar like the other emailed-link pages.
      { path: "email-change/confirm", element: <EmailChangeConfirmPage />, handle: page("Confirm email change") },
    ],
  },
  {
    path: "/",
    element: <AppShell />,
    children: [
      {
        // FooterLayout -- pathless layout route that renders the shared
        // <Footer /> after the page. Its children are EXACTLY the routes
        // whose canonical Figma frame carries the standardized site footer
        // (Decision Log #209/#210/#213), plus the 404 page (Decision Log
        // #228 -- standard error-page recovery pattern): Home, Sports Hub,
        // Blog, Article Detail, 404. Everything else stays a direct
        // AppShell child below and renders with no footer -- Community /
        // Clubs / ClubFanPage / Banter / Leaderboard / Contest have no
        // footer in their Figma frames (Leaderboard and Contest were
        // moved out per Decision Log #227/#228; confirmed live for the
        // rest), and the guardian-consent / profile / verify-email flows
        // are full-bleed forms. See FooterLayout.tsx.
        element: <FooterLayout />,
        children: [
          // "/" is the logged-out marketing landing page (Decision Log
          // #46: canonical Figma frame 5204:6728). Decision Log #152: a
          // signed-in visitor is redirected to /community from inside
          // HomePage itself (it checks getStoredAccessToken() and renders
          // <Navigate> when a session exists) -- there is no separate
          // authenticated-homepage route or design.
          { index: true, element: <HomePage />, handle: page(null) },

          // Content nav (see Header's primaryNavItems in
          // src/layout/navigation.ts).
          { path: "sports-hub", element: <SportsHubPage />, handle: page("Sports Hub") },
          { path: "blog", element: <BlogPage />, handle: page("Blog") },
          // Blog -- Article Detail (Figma "Blog -- Article Detail ..."
          // frames, Decision Log #197). Dummy content -- no blog backend
          // exists. See ../pages/blog/ArticleDetailPage.tsx.
          { path: "blog/:articleId", element: <ArticleDetailPage />, handle: page("Article") },

          // Scouting / Academy -- the navbar's last two reserved slots
          // (Decision Log #284), both pointed at the same reusable
          // ComingSoonPage component (Decision Log #285), configured with
          // a different feature name rather than two duplicated page
          // files. Under FooterLayout: the Figma "Coming Soon" frames
          // carry the canonical site footer, same as Home/Sports Hub/
          // Blog/Article Detail. No login gate -- like Blog/Sports Hub,
          // the content is identical regardless of auth state, and the
          // shared Header already renders the correct chrome either way.
          { path: "scouting", element: <ComingSoonPage featureName="Scouting" />, handle: page("Scouting") },
          { path: "academy", element: <ComingSoonPage featureName="Academy" />, handle: page("Academy") },

          // Contact Us (B-046 / B-047, Decision Log #445). Public: no login gate (a guest, a signed-in
          // user and a restricted-pending account can all write to support). Under FooterLayout because
          // every Contact Us Figma frame (6113:14053, 6113:14199, 6115:14611, 6115:14684) carries the
          // canonical site footer. The footer's own "Contact Us" link points here.
          { path: "contact", element: <ContactPage />, handle: page("Contact us") },

          // 404. A genuinely unmatched path under "/" falls through to
          // this splat (React Router ranks by specificity across the whole
          // config regardless of nesting depth, so every real route above
          // and below still wins its own path). Lives here, under
          // FooterLayout, so the error page gets the site footer for
          // recovery links -- Decision Log #228.
          { path: "*", element: <NotFoundPage />, handle: page("Page not found") },
        ],
      },

      // The authenticated feed -- Sprint 2's functional core (Feed +
      // Follow, Build Plan Section 4.3 / 4.2). See CommunityPage.tsx. No
      // footer -- not in the Figma frame.
      { path: "community", element: <CommunityPage />, handle: page("Community") },
      // Competitions (R119a, B-100 / B-052): no navbar entry; reached from the Leaderboard's Competition
      // tab and from competition notifications. No site footer, as the Contest pages.
      { path: "competitions", element: <CompetitionsPage />, handle: page("Competitions") },
      { path: "competitions/:id", element: <CompetitionDetailPage />, handle: page("Competition") },
      // R119b: the play screens. As the Contest routes: inside the shell, no footer, each asks for a login.
      { path: "competitions/:id/predict", element: <CompetitionPredictPage />, handle: page("Your predictions") },
      { path: "competitions/:id/entries/:entryId", element: <CompetitionPredictPage />, handle: page("Your predictions") },
      { path: "competitions/:id/enter", element: <CompetitionEnterPage />, handle: page("Enter competition") },
      { path: "competitions/:id/vote", element: <CompetitionVotePage />, handle: page("Competition voting") },
      // One post on its own page: where a Final week carousel tile opens the entry (B-092).
      { path: "posts/:postId", element: <PostPage />, handle: page("Post") },
      // Search & Trending (Build Plan Section 4.7's GET /search, Decision
      // Log #139). No site footer -- not in the Figma frame (2876:4628 /
      // 5780:8581), same as Community/Clubs/Banter. No Navbar/drawer entry
      // point yet -- same "reachable by direct URL first, nav wiring is a
      // flagged follow-up" precedent Clubs (#156) and Grassroots (#266)
      // shipped under before their own nav entries landed. Only the
      // search field + filter chip tabs are wired in this PR -- the
      // trending topics sidebar, trending news, suggested people,
      // fixtures, and video carousel are unbuilt placeholder slots, see
      // SearchTrendingPage.tsx's own header comment.
      { path: "search", element: <SearchTrendingPage />, handle: page("Search") },
      { path: "banter", element: <BanterPage />, handle: page("Bants") },
      // Banter Room -- a single room's feed + posting (Build Plan Section
      // 4.4, BanterModule -- Decision Log #275/#276). Drawn as the Bants
      // room page frames (mobile 6998:54688, desktop 7002:55068); see
      // BanterRoomPage.tsx's own header comment.
      { path: "banter/:roomId", element: <BanterRoomPage />, handle: page("Bants room") },

      // Direct Messaging (Build Plan Section 4.7, MessagingModule --
      // sprint-3/messaging-direct-messaging, Decision Log #277). No site
      // footer -- the Message pillar Figma frames carry none, matching
      // Community/Clubs/Banter. `new` is a static segment and outrank the
      // `:conversationId` param in React Router v8's specificity ranking
      // (the same Grassroots register/fixtures precedent), so
      // /messages/new never resolves to ConversationPage.
      //
      //   /messages                        inbox (GET /conversations)
      //   /messages/new                    recipient picker (Decision Log #139)
      //   /messages/:conversationId        one thread, send + read
      { path: "messages", element: <MessagesPage />, handle: page("Messages") },
      { path: "messages/new", element: <NewConversationPage />, handle: page("New message") },
      { path: "messages/:conversationId", element: <ConversationPage />, handle: page("Conversation") },
      // Persistent Club Pages (Build Plan Section 6 Sprint 2 "Club
      // Pages"). /clubs browses the catalogue (GET /clubs); /clubs/:id
      // is a single club's fan page (GET /clubs/:id). Both convert
      // sprint-2/club-pages-design (PR #142); see ClubsPage.tsx. No
      // Navbar entry point yet — Decision Log #156 is still open.
      { path: "clubs", element: <ClubsPage />, handle: page("Clubs") },
      { path: "clubs/:id", element: <ClubFanPage />, handle: page("Club") },

      // Grassroots Record-Keeping (Build Plan Section 4.5). No site footer
      // — not in the Figma frames. Grassroots GET endpoints are
      // JwtAuthGuard-only, not public (Decision Log #269); see
      // GrassrootsPage.tsx. Nav entry points: the mobile drawer
      // (Decision Log #266) and the desktop icon navbar (Decision Log #272).
      //
      //   /grassroots                      browse teams (GET /teams?city=)
      //   /grassroots/:teamId              a team's public page + fixtures
      //   /grassroots/register             register a team (POST /teams)
      //   /grassroots/:teamId/fixtures/new schedule a fixture (POST /fixtures)
      //   /grassroots/fixtures/:fixtureId  manage / log a fixture, status-
      //                                    driven for frames 6/7/8
      //
      // `register` and `fixtures` are static segments and outrank the
      // `:teamId` param in React Router v8's specificity ranking, so
      // /grassroots/register and /grassroots/fixtures/:id never resolve
      // to GrassrootsTeamPage. The read-only surfaces landed in
      // sprint-5/grassroots-conversion-read (Decision Log #270); the
      // organiser flows here are sprint-5/grassroots-conversion-organiser
      // (Decision Log #271).
      { path: "grassroots", element: <GrassrootsPage />, handle: page("Grassroots") },
      { path: "grassroots/register", element: <GrassrootsRegisterTeamPage />, handle: page("Register a team") },
      // TRN-2C tournaments. `tournaments` is a static segment and outranks `:teamId`, so none of these reach
      // GrassrootsTeamPage. The list, the tournament and the area pages are PUBLIC (no sign-in, no token sent);
      // /enter shows a sign-in prompt to a visitor with no session, and "My entries" sits on /grassroots itself.
      { path: "grassroots/tournaments", element: <TournamentsListPage />, handle: page("Tournaments") },
      { path: "grassroots/tournaments/:id", element: <TournamentPage />, handle: page("Tournament") },
      { path: "grassroots/tournaments/:id/areas/:areaId", element: <TournamentAreaPage />, handle: page("Tournament area") },
      // TRN-4D: the public Fixtures, Results, Tables and Bracket tabs and one match. All PUBLIC (no sign-in, no token).
      { path: "grassroots/tournaments/:id/fixtures", element: <TournamentMatchesPage mode="fixtures" />, handle: page("Tournament fixtures") },
      { path: "grassroots/tournaments/:id/results", element: <TournamentMatchesPage mode="results" />, handle: page("Tournament results") },
      { path: "grassroots/tournaments/:id/tables", element: <TournamentStagePage kind="tables" />, handle: page("Tournament tables") },
      { path: "grassroots/tournaments/:id/bracket", element: <TournamentStagePage kind="bracket" />, handle: page("Tournament bracket") },
      { path: "grassroots/tournaments/:id/matches/:matchId", element: <TournamentMatchPage />, handle: page("Tournament match") },
      { path: "grassroots/tournaments/:id/enter", element: <EnterTeamPage />, handle: page("Enter a tournament") },
      // TRN-3C: the manager's Add players page (signed in) and the player's own pages (signed in): My tournaments,
      // the age-proof upload and an adult's consent. Static segments, so none of them reach `grassroots/:teamId`.
      { path: "grassroots/tournaments/entries/:entryId/players/add", element: <AddTournamentPlayersPage />, handle: page("Add players") },
      { path: "grassroots/my-tournaments", element: <MyTournamentsPage />, handle: page("My tournaments") },
      { path: "grassroots/my-tournaments/:playerId/age-proof", element: <AgeProofPage />, handle: page("Age proof") },
      { path: "grassroots/my-tournaments/:playerId/consent", element: <AdultConsentPage />, handle: page("Tournament consent") },
      { path: "grassroots/fixtures/:fixtureId", element: <GrassrootsFixturePage />, handle: page("Grassroots fixture") },
      { path: "grassroots/:teamId", element: <GrassrootsTeamPage />, handle: page("Grassroots team") },
      { path: "grassroots/:teamId/fixtures/new", element: <GrassrootsScheduleFixturePage />, handle: page("Schedule a fixture") },

      // Community Groups (Build Plan Sprint 3, Decision Log #281 --
      // CommunityGroupsModule, sprint-3/community-groups-backend). No site
      // footer -- not in the Figma frames, matching Clubs/Grassroots/
      // Banter. GET routes are JwtAuthGuard-only, not public; see
      // CommunityGroupsPage.tsx. Nav entry point: the account
      // dropdown/drawer only, NOT the desktop icon navbar (Decision Log
      // #282 -- the founder placed Groups in the account surface, unlike
      // Clubs/Grassroots).
      //
      //   /groups              browse (GET /community-groups)
      //   /groups/new          create a group (POST /community-groups)
      //   /groups/:groupId     a group's page (GET /community-groups/:id)
      //
      // `new` is a static segment and outranks the `:groupId` param in
      // React Router v8's specificity ranking (the same Grassroots
      // register/fixtures precedent), so /groups/new never resolves to
      // CommunityGroupPage.
      { path: "groups", element: <CommunityGroupsPage />, handle: page("Groups") },
      { path: "groups/new", element: <CreateCommunityGroupPage />, handle: page("Create a group") },
      { path: "groups/:groupId", element: <CommunityGroupPage />, handle: page("Group") },

      // Match Centre -- the Sports Hub match drill-down (Build Plan
      // Section 4.6, SportsService -- sprint-4/sports-hub-frontend-wiring,
      // Decision Log #6/#311-322). No site footer -- a detail/drill-down
      // page, same category as ClubFanPage/GrassrootsTeamPage/ContestPage
      // (not in FooterLayout's own route list). No login gate -- every
      // SportsService route is genuinely public, same as SportsHubPage
      // itself. See sports-hub/MatchCentrePage.tsx.
      { path: "sports-hub/matches/:matchId", element: <MatchCentrePage />, handle: page("Match centre") },

      // Leaderboard + Contest -- direct AppShell children, NO site footer.
      // Both were moved out of FooterLayout: the founder decided the
      // Leaderboard must not carry the site footer (Decision Log #227,
      // sprint-2/leaderboard-footer-removal-and-contest-rules-modal), and
      // the Contest details frame (Figma 2155:1062) never had one --
      // FooterLayout's old comment documented the opposite (Decision Log
      // #228). LeaderboardPage: login-gated, Contest tab wired to
      // GET /contest/current (Decision Log #129/#61/#70/#71).
      // ContestPage: "this month's Contest", reached via the Leaderboard
      // Contest tab connector and the composer's contest-mode success
      // message. See LeaderboardPage.tsx / ContestPage.tsx.
      { path: "leaderboard", element: <LeaderboardPage />, handle: page("Leaderboard") },
      { path: "contest", element: <ContestPage />, handle: page("Contest") },
      // Phase 2 voting (B-098): the entries and the one-vote toggle. No site footer, like /contest.
      { path: "contest/voting", element: <ContestVotingPage />, handle: page("Contest voting") },
      // Past contests (CH-H53, Decision Log #862): the ended months, then one month. Login required, no site footer.
      { path: "contest/past", element: <PastContestsPage />, handle: page("Past contests") },
      { path: "contest/past/:cycleId", element: <PastContestPage />, handle: page("Past contest") },

      // Report a concern -- an unauthenticated public reporting page
      // (POST /reports/public, ModerationModule's PublicReportsController).
      // Drawn as "Report - Public page" (6947:39713 to 6947:40905, B-284);
      // see ReportPage.tsx's own header comment. No login gate -- reachable with no session at
      // all, that's the whole point. No site footer -- a utility page,
      // same category as ClubFanPage/GrassrootsTeamPage/ContestPage. Nav
      // entry point: linked from Footer.tsx (there's no separate help/
      // support hub anywhere in this app to link from instead).
      { path: "report", element: <ReportPage />, handle: page("Report a concern") },

      // Auth-flow routes that stay under AppShell (built full-bleed within
      // its content area -- see each page's CSS header comment). The core
      // auth routes /login, /signup, /forgot-password and /reset-password
      // are NOT here -- they're children of AuthChrome above.
      //
      // F5: /guardian-consent is the MINOR's own authenticated status view
      // (GET /auth/guardian-consent/status); /guardian-consent/confirm (now a
      // child of AuthChrome, W9) is
      // the new, separate, public route for the GUARDIAN's own
      // unauthenticated confirmation action (POST /auth/guardian-consent)
      // -- see GuardianConsentConfirmPage.tsx's header comment for the
      // full routing-split argument.
      { path: "guardian-consent", element: <GuardianConsentPage />, handle: page("Guardian consent") }, // F5
      // Decision Log #365 -- the minor's own "Change guardian email" screen
      // (Figma 5498:7164); authenticated, pending-consent only.
      { path: "guardian-consent/change-email", element: <ChangeGuardianEmailPage />, handle: page("Change guardian email") },
      { path: "profile", element: <ProfilePage />, handle: page("Your profile") }, // F6
      // Another person's profile (B-082, B-108): public-profile, Follow, Message, Block.
      { path: "users/:userId", element: <OtherProfilePage />, handle: page("Profile") },

      // Notification Centre (Build Plan Section 4.7, NotificationsModule —
      // sprint-3/notifications-read-api, Decision Log #290) converting the
      // finalized Figma design (Decision Log #279). No site footer — not
      // in the Figma frame, matching Community/Clubs/Grassroots/Banter.
      { path: "notifications", element: <NotificationCentrePage />, handle: page("Notifications") },
      // Follow requests: the account under 18 approves or declines the adults who asked to follow it.
      { path: "follow-requests", element: <FollowRequestsPage />, handle: page("Follow requests") },
      { path: "feature-on-home/:postId", element: <FeatureOnHomePage />, handle: page("Feature on Home") },

      // Settings (Decision Log #230 consolidated structure). SettingsLayout
      // is the shared shell (Figma "Settings Shell" 6339:16094: desktop
      // rail / mobile back bar). sprint-2/settings-shell-to-code-account
      // (PR 1 of a staged set) built the shell, the landing, the Account
      // section and re-parented Privacy/Deactivate/Delete.
      // sprint-2/settings-shell-to-code-security (PR 2) built the
      // Security & Account Settings section (hub + Two-Factor Auth (SMS)
      // leaf — no live backend, see TwoFactorAuthPage.tsx).
      // sprint-2/settings-shell-to-code-notifications (PR 3) built the
      // Notification Preferences section (hub + Filters / Push / Email /
      // Muted accounts leaves — no live backend for any of them, see
      // NotificationPreferencesPage.tsx and its 4 leaf pages).
      // sprint-2/settings-shell-to-code-display (PR 4, the last of the
      // staged set) builds the Display, Language & Region section (hub +
      // Accessibility / Display (density) / Language / Data usage
      // leaves — no live backend for any of them, see
      // DisplaySettingsPage.tsx and its 4 leaf pages). All 5 Decision Log
      // #230 sections now have real screens; SettingsSectionPlaceholder
      // has no remaining route to render and was deleted. No site
      // footer.
      {
        path: "settings",
        element: <SettingsLayout />,
        children: [
          { index: true, element: <SettingsLandingPage />, handle: page("Settings") },
          { path: "menu", element: <SettingsMenuPage />, handle: page("Settings menu") },
          { path: "account", element: <AccountOverviewPage />, handle: page("Account settings") },
          { path: "account/change-password", element: <ChangePasswordPage />, handle: page("Change password") },
          // B-059: Account Information and the email-change steps (Figma 6989:49962 ..).
          { path: "account/information", element: <AccountInformationPage />, handle: page("Account information") },
          { path: "account/information/change-email", element: <ChangeEmailPage />, handle: page("Change email") },
          { path: "account/deactivate", element: <DeactivateAccountPage />, handle: page("Deactivate account") },
          { path: "account/delete", element: <DeleteAccountPage />, handle: page("Delete account") },
          { path: "privacy", element: <PrivacySettingsPage />, handle: page("Privacy settings") },
          // B-108: the blocker's own list, with Unblock (Figma 6705:26172).
          { path: "privacy/blocked", element: <BlockedUsersPage />, handle: page("Blocked users") },
          // B-061: Direct Messages and Your Posts (Figma 6981:48879 .., 6983:48741 ..).
          { path: "privacy/direct-messages", element: <DirectMessagesSettingsPage />, handle: page("Direct message settings") },
          { path: "privacy/your-posts", element: <YourPostsSettingsPage />, handle: page("Your posts settings") },
          // B-060: Download my data (Figma 6991:53920 ..).
          { path: "privacy/download-data", element: <DataExportPage />, handle: page("Download my data") },
          { path: "security", element: <SecurityOverviewPage />, handle: page("Security") },
          { path: "security/two-factor", element: <TwoFactorAuthPage />, handle: page("Two-factor authentication") },
          { path: "notifications", element: <NotificationPreferencesPage />, handle: page("Notification preferences") },
          { path: "notifications/filters", element: <NotificationFiltersPage />, handle: page("Notification filters") },
          { path: "notifications/push", element: <PushNotificationsPage />, handle: page("Push notifications") },
          { path: "notifications/email", element: <EmailNotificationsPage />, handle: page("Email notifications") },
          { path: "notifications/muted-accounts", element: <MutedAccountsPage />, handle: page("Muted accounts") },
          { path: "display", element: <DisplaySettingsPage />, handle: page("Display settings") },
          { path: "display/accessibility", element: <AccessibilityPage />, handle: page("Accessibility") },
          // Hidden until the setting works (Decision Log #1064); old links land on the section.
          { path: "display/density", element: <Navigate to="/settings/display" replace />, handle: page("Display settings") },
          { path: "display/language", element: <LanguagePage />, handle: page("Language") },
          { path: "display/data-usage", element: <DataUsagePage />, handle: page("Data usage") },
        ],
      },
      // Decision Log #74 — the represented-club selector. A standalone flow
      // screen in Figma (own top bar, no Settings rail), so it sits directly
      // under AppShell rather than inside SettingsLayout.
      { path: "settings/account/club-representation", element: <ClubRepresentationPage />, handle: page("Club representation") },
      // Old flat paths (linked from earlier builds) redirect, not 404.
      { path: "settings/deactivate", element: <Navigate to="/settings/account/deactivate" replace />, handle: page("Deactivate account") },
      { path: "settings/delete-account", element: <Navigate to="/settings/account/delete" replace />, handle: page("Delete account") },
      // Added during a Sprint 1 cleanup review -- was missing entirely,
      // not a pre-existing placeholder. See VerifyEmailPage.tsx.
      { path: "verify-email", element: <VerifyEmailPage />, handle: page("Verify email") }, // F7
      // sprint-6/user-invitations (#865): the opt-out link in an invitation email. Public.
      { path: "invitations/opt-out", element: <InvitationOptOutPage />, handle: page("Invitation preferences") },
      // Public legal pages: render the draft legal copy document (with its
      // own "NOT APPROVED" banner while that status holds). No login gate.
      { path: "terms", element: <TermsPage />, handle: page("Terms of Service") },
      { path: "privacy", element: <PrivacyPage />, handle: page("Privacy Policy") },
      // NOTE: the "*" 404 route lives under FooterLayout above (so the
      // error page gets the site footer -- Decision Log #228), not here.
    ],
  },
];

// Exported separately from `router` so tests can mount the real route tree
// via createMemoryRouter(routes, ...) without a browser history. RootLayout
// holds what every route shares (the page progress bar).
export const routes: RouteObject[] = [{ element: <TitledRootLayout />, children: pageRoutes }];

export const router = createBrowserRouter(routes);
