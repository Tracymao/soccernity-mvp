// Route table for apps/admin.
//
// As of the ~10-PR Admin Console conversion (sprint-2/admin-*), every one
// of the 10 sidebar sections has a real screen. Real, backend-wired
// sections so far: Profile + Change Password (/admin/profile,
// /admin/auth/change-password — Decision Log #54); Moderation
// (/admin/moderation/reports* — Decision Log #135/#189/#138); Contest
// (/admin/contest/* — Decision Log #218/#219/#241/#243); Articles +
// Categories (/admin/articles*, /admin/categories* — sprint-5/admin-articles-categories-backend);
// Users + Dashboard (/admin/users*, /admin/dashboard/stats —
// sprint-5/admin-users-dashboard-backend); Media
// (/admin/media* — sprint-5/admin-media-storage-backend, the first real
// file storage this codebase has ever had); Settings/Roles (/admin/staff*,
// /admin/users/:id/child-safety-vetting — feat/admin-roles-vetting-wiring —
// EditRolePage's role select + its child-safety-vetting toggle are real;
// "Add Role" is real since B-057 (POST /admin/staff, Decision Log #191);
// "Delete Role" stays a disclosed stub, no deletion endpoint exists);
// Competitions (/admin/competitions* -- R115 / R118). A stub's PR swaps it
// for real data when its endpoints land; the paths and the nav do not change.
//
// `adminRoutes` (the RouteObject[]) is exported separately from `router`
// so a test can mount the real tree via createMemoryRouter — the same
// split apps/web/src/app/router.tsx uses.
//
// React Router 8 (createBrowserRouter + RouterProvider), imported from the
// unified `react-router` package like apps/web (Decision Log #25, #27, #28);
// apps/admin runs React 19 alongside it (B-255, Decision Log #423).
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import AdminShell from "../layout/AdminShell";
import RequireAdminAuth from "../auth/RequireAdminAuth";
import RequireRoleAccess from "../auth/RequireRoleAccess";
import AdminLoginPage from "../pages/AdminLoginPage";
import AdminProfilePage from "../pages/AdminProfilePage";
import DashboardPage from "../pages/DashboardPage";
import ArticlesPage from "../pages/articles/ArticlesPage";
import CreateArticlePage from "../pages/articles/CreateArticlePage";
import EditArticlePage from "../pages/articles/EditArticlePage";
import CategoriesPage from "../pages/categories/CategoriesPage";
import TalentWeeksPage from "../pages/talents/TalentWeeksPage";
import TalentWeekPage from "../pages/talents/TalentWeekPage";
import AddCategoryPage from "../pages/categories/AddCategoryPage";
import UsersPage from "../pages/users/UsersPage";
import InviteMembersPage from "../pages/users/InviteMembersPage";
import InvitationsPage from "../pages/users/InvitationsPage";
import UserDetailPage from "../pages/users/UserDetailPage";
import CorrectDobPage from "../pages/users/CorrectDobPage";
import IncorrectDetailsReportsPage from "../pages/users/IncorrectDetailsReportsPage";
import DobCorrectionRequestsPage from "../pages/users/DobCorrectionRequestsPage";
import MediaLibraryPage from "../pages/media/MediaLibraryPage";
import MediaPreviewPage from "../pages/media/MediaPreviewPage";
import MediaUploadPage from "../pages/media/MediaUploadPage";
import CreateCompetitionPage from "../pages/competitions/CreateCompetitionPage";
import CompetitionListPage from "../pages/competitions/CompetitionListPage";
import CompetitionManagePage from "../pages/competitions/CompetitionManagePage";
import ContestConsolePage from "../pages/contest/ContestConsolePage";
import ContestFormPage from "../pages/contest/ContestFormPage";
import ContestImpressionsPage from "../pages/contest/ContestImpressionsPage";
import ContestCycleDetailPage from "../pages/contest/ContestCycleDetailPage";
import ContestHistoryPage from "../pages/contest/ContestHistoryPage";
import SettingsRolesPage from "../pages/settings/SettingsRolesPage";
import PointsCapsPage from "../pages/settings/PointsCapsPage";
import { AddRolePage, EditRolePage, DeleteRolePage } from "../pages/settings/RoleFormPages";
import ModerationQueuePage from "../pages/moderation/ModerationQueuePage";
import ReportDetailPage from "../pages/moderation/ReportDetailPage";
import AppealReviewPage from "../pages/moderation/AppealReviewPage";
import HeldInvestigationsPage from "../pages/moderation/HeldInvestigationsPage";
import ContactEnquiriesPage from "../pages/moderation/ContactEnquiriesPage";
import ContactEnquiryDetailPage from "../pages/moderation/ContactEnquiryDetailPage";
import MediaReviewQueuePage from "../pages/media-review/MediaReviewQueuePage";
import MediaReviewItemPage from "../pages/media-review/MediaReviewItemPage";
import SuspectedIllegalListPage from "../pages/suspected-illegal/SuspectedIllegalListPage";
import SuspectedIllegalDetailPage from "../pages/suspected-illegal/SuspectedIllegalDetailPage";
import UsernameReviewsPage from "../pages/username-reviews/UsernameReviewsPage";
import UsernameReviewDetailPage from "../pages/username-reviews/UsernameReviewDetailPage";
import SearchPage from "../pages/search/SearchPage";
import AuditLogPage from "../pages/activity/AuditLogPage";
import TournamentListPage from "../pages/tournaments/TournamentListPage";
import CreateTournamentPage from "../pages/tournaments/CreateTournamentPage";
import TournamentDetailPage from "../pages/tournaments/TournamentDetailPage";
import TournamentEntriesPage from "../pages/tournaments/TournamentEntriesPage";
import AgeProofsQueuePage from "../pages/tournaments/AgeProofsQueuePage";
import AgeProofReviewPage from "../pages/tournaments/AgeProofReviewPage";
import EntryPlayersPage from "../pages/tournaments/EntryPlayersPage";
import MatchesPage from "../pages/tournaments/matches/MatchesPage";
import MatchPage from "../pages/tournaments/matches/MatchPage";
import { AddMatchPage, EditMatchPage } from "../pages/tournaments/matches/MatchFormPage";
import GenerateFixturesPage from "../pages/tournaments/matches/GenerateFixturesPage";
import SchedulePage from "../pages/tournaments/matches/SchedulePage";
import StandingsPage from "../pages/tournaments/matches/StandingsPage";
import ProgressionPage from "../pages/tournaments/matches/ProgressionPage";
import ClubsPage from "../pages/clubs/ClubsPage";
import AdminNotFound from "../pages/AdminNotFound";
import ResetPasswordPage from "../pages/ResetPasswordPage";

export const adminRoutes: RouteObject[] = [
  { path: "/login", element: <AdminLoginPage /> },
  // TRN-4O3 (Decision Log #875): the emailed "set a new password" link. Outside the guard on purpose: the person is locked out.
  { path: "/reset-password", element: <ResetPasswordPage /> },
  {
    element: <RequireAdminAuth />,
    children: [
      {
        element: <AdminShell />,
        children: [
          // A role that types the address of a screen it cannot use sees the Console's "no access" page; a tournament
          // coordinator's home goes to the Tournaments list (auth/routeAccess.ts).
          {
            element: <RequireRoleAccess />,
            children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          // Real data: GET /admin/dashboard/stats and /admin/dashboard/latest-posts.
          { path: "dashboard", element: <DashboardPage /> },
          // Talents weekly slate (Decision Log #649).
          { path: "talents", element: <TalentWeeksPage /> },
          { path: "talents/:weekStart", element: <TalentWeekPage /> },
          // Real screens (sprint-5/admin-articles-categories-frontend) —
          // wired to GET/POST /admin/articles, PATCH /admin/articles/:id
          // (Section 4.8, built by sprint-5/admin-articles-categories-backend).
          // Image attachment on Create Article stays a disabled stub — no
          // Media backend exists yet.
          { path: "articles", element: <ArticlesPage /> },
          { path: "articles/new", element: <CreateArticlePage /> },
          { path: "articles/:id/edit", element: <EditArticlePage /> },
          // Stub (sprint-2/admin-users-stub) — no GET/PATCH /admin/users.
          { path: "users", element: <UsersPage /> },
          // Decision Log #865: invite people by email, and the list of invitations sent.
          { path: "users/invite", element: <InviteMembersPage /> },
          { path: "users/invitations", element: <InvitationsPage /> },
          // Real screens (fc2/gates-routing, B-109 / B-103 / B-104) -- the
          // audited single-user read (GET /admin/users/:id) and the audited
          // date-of-birth correction (POST /admin/users/:id/dob-correction).
          // `:id` is a UUID segment; the literal path below it wins for the
          // correction form.
          // B-120: guardians' incorrect-details reports. A static segment, so it
          // outranks `users/:id` above.
          { path: "users/incorrect-details-reports", element: <IncorrectDetailsReportsPage /> },
          // Date-of-birth corrections that cross an age line, waiting for a second approver. Static, so it outranks `users/:id`.
          { path: "users/dob-correction-requests", element: <DobCorrectionRequestsPage /> },
          { path: "users/:id", element: <UserDetailPage /> },
          { path: "users/:id/dob-correction", element: <CorrectDobPage /> },
          // Real screens (sprint-5/admin-moderation-queue-frontend) — wired
          // to GET/PATCH /admin/moderation/reports* (Sprint 5, built by
          // sprint-5/admin-moderation-queue-backend, Decision Log
          // #135/#189/#138). No GET /reports/:id exists, so Report Detail
          // and Appeal Review are reached via a router `state` handoff from
          // this queue's own "Review" link, with a bounded fallback fetch
          // for a direct visit — see api/moderation.ts's own Decision Log
          // candidate #4 comment.
          { path: "moderation", element: <ModerationQueuePage /> },
          { path: "moderation/reports/:id", element: <ReportDetailPage /> },
          { path: "moderation/appeals/:id", element: <AppealReviewPage /> },
          // B-045: accounts held by a report or an admin hold (GET /admin/users/held-investigations).
          { path: "moderation/held-investigations", element: <HeldInvestigationsPage /> },
          // B-046 part B: the Contact Us enquiry inbox (GET /admin/contact-enquiries*), the third tab of the
          // Moderation Queue, and one enquiry (mark handled, escalate to a report).
          { path: "moderation/contact-enquiries", element: <ContactEnquiriesPage /> },
          { path: "moderation/contact-enquiries/:id", element: <ContactEnquiryDetailPage /> },
          // Real screens (FC10, B-240) -- the media review queue (GET /admin/media-review*, B-037/W15):
          // pictures and videos the automatic check was unsure about, and files users reported.
          { path: "moderation/media", element: <MediaReviewQueuePage /> },
          { path: "moderation/media/:id", element: <MediaReviewItemPage /> },
          // B-206: files a child-safety-vetted moderator set aside as suspected illegal imagery.
          { path: "moderation/suspected-illegal", element: <SuspectedIllegalListPage /> },
          { path: "moderation/suspected-illegal/:id", element: <SuspectedIllegalDetailPage /> },
          // Real screens (B-139 part (c), Decision Log #467): the review route for a removed username
          // (GET /admin/username-reviews, POST .../:id/decide). Moderator and superadmin; the nav row is
          // limited to those roles and the server answers an editor with a 403.
          { path: "username-reviews", element: <UsernameReviewsPage /> },
          { path: "username-reviews/:id", element: <UsernameReviewDetailPage /> },
          // Real screens (sprint-5/admin-articles-categories-frontend) —
          // wired to GET/POST /admin/categories, PATCH
          // /admin/categories/:id (the Status column's own real
          // active/inactive toggle).
          { path: "categories", element: <CategoriesPage /> },
          { path: "categories/new", element: <AddCategoryPage /> },
          // Real screens (B-097): the Contest runs itself on the Europe/London
          // calendar (Decision Log #381), so there is no judge/open-final/crown
          // route. The console is read-only status; create and edit are the only
          // writes (POST/PATCH /admin/contest/cycles).
          { path: "contest", element: <ContestConsolePage /> },
          { path: "contest/history", element: <ContestHistoryPage /> },
          { path: "contest/cycles/new", element: <ContestFormPage mode="create" /> },
          { path: "contest/impressions", element: <ContestImpressionsPage /> },
          { path: "contest/cycles/:id", element: <ContestCycleDetailPage /> },
          { path: "contest/cycles/:id/edit", element: <ContestFormPage mode="edit" /> },
          // Competition umbrella (R115 API, R118 screens). /competitions/created was the old stub success
          // screen; it redirects so an old link does not 404.
          { path: "competitions", element: <CompetitionListPage /> },
          { path: "competitions/new", element: <CreateCompetitionPage /> },
          { path: "competitions/created", element: <Navigate to="/competitions" replace /> },
          { path: "competitions/:id", element: <CompetitionManagePage /> },
          // Tournaments (TRN-2C): its own top-level tab, wired to /admin/tournaments* (TRN-2A). `new` is a static
          // segment and outranks `:id`. Editor and superadmin write; a moderator only views.
          { path: "tournaments", element: <TournamentListPage /> },
          { path: "tournaments/new", element: <CreateTournamentPage /> },
          // TRN-3C: the Age proofs queue and Review (moderator and superadmin; the pages show a "not allowed" card to an
          // editor). `age-proofs` is a static segment and outranks `:id`.
          { path: "tournaments/age-proofs", element: <AgeProofsQueuePage /> },
          { path: "tournaments/age-proofs/:playerId", element: <AgeProofReviewPage /> },
          { path: "tournaments/:id", element: <TournamentDetailPage /> },
          { path: "tournaments/:id/entries", element: <TournamentEntriesPage /> },
          // TRN-4D: matches, fixtures, schedule, results, standings and progression (coordinator, admin, superadmin). The static
          // segments outrank `matches/:matchId`.
          { path: "tournaments/:id/matches", element: <MatchesPage /> },
          { path: "tournaments/:id/matches/new", element: <AddMatchPage /> },
          { path: "tournaments/:id/matches/:matchId", element: <MatchPage /> },
          { path: "tournaments/:id/matches/:matchId/edit", element: <EditMatchPage /> },
          { path: "tournaments/:id/generate", element: <GenerateFixturesPage /> },
          { path: "tournaments/:id/schedule", element: <SchedulePage /> },
          { path: "tournaments/:id/standings", element: <StandingsPage /> },
          { path: "tournaments/:id/progression", element: <ProgressionPage /> },
          { path: "tournaments/:id/entries/:entryId/players", element: <EntryPlayersPage /> },
          // Clubs (R134): the club catalogue, wired to /admin/clubs*. Editor, admin and superadmin add and edit; a moderator and a
          // tournament coordinator only view (the coordinator reaches this one exact path, auth/routeAccess.ts).
          { path: "clubs", element: <ClubsPage /> },
          // Real screens (sprint-5/admin-media-storage-frontend) — wired
          // to GET/POST /admin/media*. media/preview gained a real :id
          // param (was a bare stub route with no identity concept) —
          // MediaLibraryPage's own row links pass a router `state`
          // handoff, same pattern as moderation/reports/:id.
          { path: "media", element: <MediaLibraryPage /> },
          { path: "media/preview/:id", element: <MediaPreviewPage /> },
          { path: "media/upload", element: <MediaUploadPage /> },
          // Real screens (feat/admin-roles-vetting-wiring) — wired to
          // GET/PATCH /admin/staff (Section 4.8, built by
          // feat/admin-role-management) and PATCH
          // /admin/users/:id/child-safety-vetting
          // (schema/report-severity-escalation-admin-vetting-application).
          // GET /admin/staff/:id answers a name only, so Edit is reached via a
          // router `state` handoff from the Roles list's own "Edit"
          // link, with a bounded fallback fetch for a direct visit —
          // see api/adminStaff.ts's own findStaffById comment. "Add
          // Role"/"Delete Role" stay disclosed stubs — no self-service
          // admin/moderator account creation or deletion endpoint exists
          // (Decision Log #191).
          { path: "settings", element: <SettingsRolesPage /> },
          { path: "settings/roles/new", element: <AddRolePage /> },
          { path: "settings/roles/edit/:id", element: <EditRolePage /> },
          // Decision Log #864: removing a staff account needs the person, so the id is in the path; the old path goes back to the list.
          { path: "settings/roles/delete/:id", element: <DeleteRolePage /> },
          { path: "settings/roles/delete", element: <Navigate to="/settings" replace /> },
          // CH-H53 (Decision Log #862): the two daily point caps, GET / PUT /admin/settings/points-caps.
          { path: "settings/points-caps", element: <PointsCapsPage /> },
          // Real screen (sprint-2/admin-profile-and-password) — GET/PATCH
          // /admin/profile + POST /admin/auth/change-password are built
          // (Decision Log #54).
          { path: "profile", element: <AdminProfilePage /> },
          // B-114 (Decision Log #463): the admin search results, GET /admin/search?q=. The query is in the URL.
          { path: "search", element: <SearchPage /> },
          // Decision Log #464: Audit log (superadmin) / My activity (every other admin), GET /admin/action-log. The server
          // decides what each admin sees.
          { path: "activity", element: <AuditLogPage /> },
          { path: "*", element: <AdminNotFound /> },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(adminRoutes);
