import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { ApprovedInterpreterRoute } from '../components/ApprovedInterpreterRoute';
import { GuestRoute } from '../components/Guestroute';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { Placeholder } from '../components/Placeholder';
import { LandingPage } from '../pages/landing/LandingPage';
import { SplashPage } from '../pages/landing/SplashPage';
import { RoleSelectionPage } from '../pages/registration/RoleSelectionPage';
import { Forgotpassword } from '../pages/registration/Forgotpassword';
import { Resetpassword } from '../pages/registration/Resetpassword';
import { SignUpInstitution } from '../pages/registration/SignUpInstitution';
import { UploadInstitutionLicense } from '../pages/registration/UploadInstitutionLicense';
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage';
import { ChangeTemporaryPasswordPage } from '../pages/auth/ChangeTemporaryPasswordPage';
import { AcceptStaffInvitationPage } from '../pages/auth/AcceptStaffInvitationPage';
import { SignInPage } from '../pages/auth/SignInPage';
import { CreateAccountPage } from '../pages/registration/CreateAccountPage';
import { PendingReviewPage } from '../pages/registration/PendingReviewPage';
import { WelcomePage } from '../pages/registration/WelcomePage';
import { UploadCertificationsPage } from '../pages/registration/UploadCertificationsPage';
import { InterpreterLayout } from '../components/interpreter/InterpreterLayout';
import { InterpreterHomePage } from '../pages/interpreter/InterpreterHomePage';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { deafNavigation } from '../features/dashboard/navigation';
import { DashboardPage } from '../pages/dashboards/DHH_dashboard';
import { AdminLayout } from '../features/admin/AdminLayout';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { CredentialReviewPage } from '../pages/admin/CredentialReviewPage';
import { VerificationsPage } from '../pages/admin/VerificationsPage';
import { InstitutionAccountsPage } from '../pages/admin/InstitutionAccountsPage';
import { InstitutionReviewPage } from '../pages/admin/InstitutionReviewPage';
import { AvailabilityPage } from '../pages/interpreter/AvailabilityPage';
import { InstitutionLayout } from '../features/institution/InstitutionLayout';
import { InstitutionRoleRoute } from '../components/InstitutionRoleRoute';
import { StaffLayout } from '../features/staff/StaffLayout';
import { StaffDashboardPage } from '../features/staff/StaffDashboardPage';
import { MyProfilePage } from '../features/staff/MyProfilePage';
import { StaffSettingsPage } from '../features/staff/StaffSettingsPage';
import { StaffHelpPage } from '../features/staff/StaffHelpPage';
import { StaffManagementPage } from '../pages/institution/StaffManagementPage';
import { ProfilePage as DeafProfilePage } from '../pages/deaf/ProfilePage';
import { StartSessionPage } from '../pages/deaf/StartSessionPage';
import { BookedSessionsPage } from '../pages/deaf/BookedSessionsPage';
import { SessionsHubPage } from '../pages/deaf/SessionsHubPage';
import { SessionHistoryPage } from '../pages/deaf/SessionHistoryPage';
import { SessionDetailsPage } from '../pages/deaf/SessionDetailsPage';
import { AccessibilityPage } from '../pages/deaf/AccessibilityPage';
import { MessagesPage } from '../pages/deaf/MessagesPage';
import { CommunityPage } from '../pages/deaf/CommunityPage';
import { SchedulePage } from '../pages/deaf/SchedulePage';
import { SettingsPage as DeafSettingsPage } from '../pages/deaf/SettingsPage';
import { LiveSessionPage } from '../pages/session/LiveSessionPage';
import { InstitutionLiveSessionPage } from '../pages/session/InstitutionLiveSessionPage';
import { ProfilePage as InterpreterProfilePage } from '../pages/interpreter/ProfilePage';
import { InterpreterSessionsPage } from '../pages/interpreter/SessionsPage';
import { InterpreterBookedSessionsPage } from '../pages/interpreter/InterpreterBookedSessionsPage';
import { SettingsPage } from '../pages/admin/SettingsPage';
import { AdminProfilePage } from '../pages/admin/AdminProfilePage';
import { InterpreterPerformancePage } from '../pages/admin/InterpreterPerformancePage';
import { CreateStaffAccountPage } from '../pages/institution/CreateStaffAccountPage';
import { OfflinePage } from '../pages/OfflinePage';
import { StaffAccountCreatedPage } from '../pages/institution/StaffAccountCreatedPage';
import { InstitutionDashboardPage } from '../pages/institution/InstitutionDashboardPage';
import RequestsPage from '../pages/interpreter/RequestsPage';
import { UsersPage } from '../pages/admin/UsersPage';
import { OfflineGate } from '../components/OfflineGate';
import { InstitutionProfilePage } from '../pages/institution/InstitutionProfilePage';
import { SessionsPage } from '../pages/admin/SessionsPage';
import { AdminBillingPage } from '../pages/admin/AdminBillingPage';
import { PayoutsPage } from '../pages/admin/PayoutsPage';
import { InstitutionBillingPage } from '../pages/institution/InstitutionBillingPage';
import { ReportsPage } from '../pages/admin/ReportsPage';
import { InstitutionSettingsPage } from '../pages/institution/InstitutionSettingsPage';
import { InstitutionAnalyticsPage } from '../pages/institution/InstitutionAnalyticsPage';
import { InstitutionSessionsPage } from '../pages/institution/InstitutionSessionsPage';
import { InstitutionSessionDetailPage } from '../pages/institution/InstitutionSessionDetailPage';
import { AuditLogsPage } from '../pages/admin/AuditLogsPage';
import { InterpreterSettingsPage } from '../pages/interpreter/SettingsPage';
import { InterpreterWalletPage } from '../pages/interpreter/WalletPage';
import { MyPaymentsPage } from '../pages/deaf/MyPaymentsPage';
import { GuestVideoPage } from '../features/video/GuestVideoPage';
import { GuestSessionPage } from '../features/guest/GuestSessionPage';
import { BookedSessionPage } from '../features/booking/BookedSessionPage';
import { HelpSupportPage } from '../features/support/HelpSupportPage';
import { StaffProfilePage } from '../pages/institution/StaffProfilePage';
import { SupportInboxPage } from '../features/support/SupportInboxPage';
import { TermsPage, PrivacyPage } from '../components/LegalPage';
import { BookInterpreterPage } from '../pages/landing/BookInterpreterPage';
import { NotFoundPage } from '../pages/NotFoundPage';

const appRoutes: RouteObject[] = [
  {
    element: <GuestRoute />,
    children: [
      { path: '/', element: <SplashPage /> },
      { path: '/landing', element: <LandingPage /> },
      { path: '/get-started', element: <RoleSelectionPage /> },
    ],
  },
  {
    element: <GuestRoute allowSessionCreatedDuringRoute />,
    children: [
      { path: '/register/deaf', element: <CreateAccountPage /> },
      { path: '/register/interpreter', element: <CreateAccountPage role="interpreter" /> },
      { path: '/register/institution', element: <SignUpInstitution /> },
      // NOTE: upload-license moved below!
    ],
  },

  // MOVED HERE: Outside of GuestRoute so logged-in institutions can see it
  { path: '/register/institution/upload-license', element: <UploadInstitutionLicense /> },

  { path: '/sign-in', element: <SignInPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/book-interpreter', element: <BookInterpreterPage /> },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/video/:roomName', element: <GuestVideoPage /> },
  { path: '/join/:token', element: <GuestSessionPage /> },
  // One-off bookings: the organisation's own page, from its emailed link (no account).
  { path: '/booking/:code', element: <BookedSessionPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/change-password', element: <ChangeTemporaryPasswordPage /> },
  { path: '/staff/accept-invitation', element: <AcceptStaffInvitationPage /> },
  { path: '/offline', element: <OfflinePage /> },
  { path: '/forgot-password', element: <Forgotpassword /> },
  { path: '/reset-password', element: <Resetpassword /> },
  { path: '/recover', element: <Placeholder title="Recover access" story="V2-008" /> },
  {
    path: '/register/interpreter/account',
    element: <Navigate to="/register/interpreter" replace />,
  },
  {
    element: <ProtectedRoute allow={['interpreter']} />,
    children: [
      { path: '/register/interpreter/certifications', element: <UploadCertificationsPage /> },
    ],
  },
  { path: '/register/pending', element: <PendingReviewPage /> },
  {
    element: <ProtectedRoute allow={['deaf']} />,
    children: [{ path: '/live/deaf/:id', element: <LiveSessionPage viewerRole="deaf" /> }],
  },
  {
    // Institution staff request interpreters like a Deaf person does, so they join as the requester.
    element: <ProtectedRoute allow={['institution']} />,
    children: [
      {
        path: '/live/institution/:id',
        // Staff and institution administrators both start sessions; each returns to their own dashboard.
        element: <InstitutionLiveSessionPage />,
      },
    ],
  },
  {
    element: <ProtectedRoute allow={['interpreter']} />,
    children: [
      { path: '/live/interpreter/:id', element: <LiveSessionPage viewerRole="interpreter" /> },
    ],
  },
  {
    element: <ProtectedRoute allow={['deaf']} />,
    children: [{ path: '/register/welcome', element: <WelcomePage /> }],
  },

  {
    element: <ProtectedRoute allow={['deaf']} />,
    children: [
      {
        path: '/dashboard/deaf',
        element: (
          <DashboardLayout
            links={deafNavigation}
            navLabel="Deaf dashboard"
            accountTo="/dashboard/deaf/profile"
          />
        ),
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'sessions', element: <SessionsHubPage /> },
          { path: 'sessions/booked', element: <BookedSessionsPage /> },
          { path: 'sessions/history', element: <SessionHistoryPage /> },
          { path: 'sessions/new', element: <StartSessionPage /> },
          { path: 'sessions/:id', element: <SessionDetailsPage /> },
          { path: 'schedule', element: <SchedulePage /> },
          { path: 'accessibility', element: <AccessibilityPage /> },
          { path: 'messages', element: <MessagesPage /> },
          { path: 'messages/community', element: <CommunityPage /> },
          { path: 'payments', element: <MyPaymentsPage /> },
          { path: 'profile', element: <DeafProfilePage /> },
          { path: 'settings', element: <DeafSettingsPage /> },
          { path: 'help', element: <HelpSupportPage audience="deaf" /> },
        ],
      },
    ],
  },

  {
    element: <ProtectedRoute allow={['interpreter']} />,
    children: [
      {
        element: <ApprovedInterpreterRoute />,
        children: [
          {
            path: '/dashboard/interpreter',
            element: <InterpreterLayout />,
            children: [
              { index: true, element: <InterpreterHomePage /> },
              { path: 'requests', element: <RequestsPage /> },
              { path: 'sessions', element: <InterpreterSessionsPage /> },
              { path: 'sessions/booked', element: <InterpreterBookedSessionsPage /> },
              { path: 'availability', element: <AvailabilityPage /> },
              { path: 'wallet', element: <InterpreterWalletPage /> },
              { path: 'profile', element: <InterpreterProfilePage /> },
              { path: 'settings', element: <InterpreterSettingsPage /> },
              { path: 'help', element: <HelpSupportPage audience="interpreter" /> },
            ],
          },
        ],
      },
    ],
  },

  {
    element: <ProtectedRoute allow={['institution']} />,
    children: [
      {
        // The institution admin's area. Staff are sent to /dashboard/staff.
        element: <InstitutionRoleRoute allow="ADMIN" />,
        children: [
          {
            path: '/dashboard/institution',
            element: <InstitutionLayout />,
            children: [
              { index: true, element: <InstitutionDashboardPage /> },
              { path: 'staff', element: <StaffManagementPage /> },
              { path: 'staff/new', element: <CreateStaffAccountPage /> },
              { path: 'staff/created', element: <StaffAccountCreatedPage /> },
              { path: 'staff/:id', element: <StaffProfilePage /> },
              { path: 'sessions', element: <InstitutionSessionsPage /> },
              { path: 'sessions/:id', element: <InstitutionSessionDetailPage /> },
              // Administrators can ask for an interpreter too, like their staff (same screens).
              { path: 'start-session', element: <StartSessionPage /> },
              { path: 'schedule-session', element: <SchedulePage /> },
              { path: 'analytics', element: <InstitutionAnalyticsPage /> },
              { path: 'billing', element: <InstitutionBillingPage /> },
              { path: 'settings', element: <InstitutionSettingsPage /> },
              { path: 'profile', element: <InstitutionProfilePage /> },
              { path: 'my-profile', element: <MyProfilePage isInstitutionAdmin /> },
              { path: 'help', element: <HelpSupportPage audience="institution_admin" /> },
            ],
          },
        ],
      },
      {
        // The institution staff member's area (Figma: signconnect-staff-*).
        element: <InstitutionRoleRoute allow="STAFF" />,
        children: [
          {
            path: '/dashboard/staff',
            element: <StaffLayout />,
            children: [
              { index: true, element: <StaffDashboardPage /> },
              { path: 'start-session', element: <StartSessionPage /> },
              { path: 'schedule-session', element: <SchedulePage /> },
              {
                // Their own sessions only (V2-030): other staff members' are private to them.
                path: 'sessions',
                element: (
                  <InstitutionSessionsPage scope="mine" detailsBase="/dashboard/staff/sessions" />
                ),
              },
              {
                path: 'sessions/:id',
                // Staff can cancel a request that is still waiting from here (V2-013).
                element: <SessionDetailsPage backTo="/dashboard/staff/sessions" allowCancel />,
              },
              { path: 'profile', element: <MyProfilePage /> },
              { path: 'settings', element: <StaffSettingsPage /> },
              { path: 'help', element: <StaffHelpPage /> },
            ],
          },
        ],
      },
    ],
  },

  {
    element: <ProtectedRoute allow={['admin']} />,
    children: [
      {
        path: '/dashboard/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <AdminDashboardPage /> },
          { path: 'users', element: <UsersPage /> },
          { path: 'verifications', element: <VerificationsPage /> },
          { path: 'verifications/:id', element: <CredentialReviewPage /> },
          { path: 'institutions', element: <InstitutionAccountsPage /> },
          { path: 'institutions/:id', element: <InstitutionReviewPage /> },
          { path: 'sessions', element: <SessionsPage /> },
          { path: 'interpreter-performance', element: <InterpreterPerformancePage /> },
          { path: 'reports', element: <ReportsPage /> },
          { path: 'billing', element: <AdminBillingPage /> },
          { path: 'payouts', element: <PayoutsPage /> },
          { path: 'audit-logs', element: <AuditLogsPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'support-requests', element: <SupportInboxPage /> },
          { path: 'profile', element: <AdminProfilePage /> },
        ],
      },
      {
        path: '/admin/interpreters',
        element: <Placeholder title="Interpreter review" story="V2-045" />,
      },
    ],
  },

  {
    path: '/admin/interpreters',
    element: <Placeholder title="Interpreter review" story="V2-045" />,
  },

  // { path: '/live/deaf/:id', element: <LiveSessionPage viewerRole="deaf" /> },

  {
    path: '*',
    element: <NotFoundPage />,
  },
];

export const router = createBrowserRouter([{ element: <OfflineGate />, children: appRoutes }]);
