import { ArrowLeft } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import '../../components/AuthShell.css';
import { VerifyEmailModal } from '../../components/VerifyEmailModal';
import { dashboardPathFor, needsLicenceUpload } from '../../features/auth/roles';
import { needsEmailVerification } from '../../features/auth/emailGate';
import { useAuth } from '../../hooks/useAuth';
import './VerifyEmailPage.css';

const safePath = (value: unknown): string | null =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null;

export function VerifyEmailPage() {
  const { session, logout } = useAuth();
  const location = useLocation();

  const storedNext = sessionStorage.getItem('nextAfterVerification');
  const stateNext = safePath((location.state as { next?: unknown } | null)?.next);
  const next = safePath(storedNext) ?? stateNext;

  if (!session) return <Navigate to="/sign-in" replace />;

  if (!needsEmailVerification(session.user)) {
    // Only the administrator registering a new institution still has its licence to upload. Staff,
    // whose accounts their administrator made, go straight to their own dashboard.
    if (needsLicenceUpload(session.user)) {
      return <Navigate to="/register/institution/upload-license" replace />;
    }

    sessionStorage.removeItem('nextAfterVerification');
    return (
      <Navigate
        to={next ?? dashboardPathFor(session.user.role, session.user.institutionRole)}
        replace
      />
    );
  }

  return (
    <main className="verify-page">
      {/* A way off this page. The person is signed in but not verified, so the sign-in page would
          send them straight back here: going back signs them out first (the redirect above then
          takes them to the sign-in page). */}
      <button type="button" className="as-back verify-page__back" onClick={logout}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to sign in
      </button>
      <VerifyEmailModal required onSignOut={logout} />
    </main>
  );
}
