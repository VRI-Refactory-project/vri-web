import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { needsEmailVerification } from '../features/auth/emailGate';
import { useAuth } from '../hooks/useAuth';
import { WebPushSync } from '../features/notifications/WebPushSync';
import { SessionCheckScreen } from './SessionCheckScreen';
import type { Role } from '../types';

/** Role-based route guard (V2-066 / NEW-02). */
export function ProtectedRoute({
  allow,
  requireVerifiedEmail = true,
}: {
  allow: Role[];
  /** Turn off only for a step that must be reachable before the email is confirmed. */
  requireVerifiedEmail?: boolean;
}) {
  const { session, checking } = useAuth();
  const location = useLocation();
  // A stored session is only a claim until the server confirms it. Show the loading screen meanwhile.
  if (checking) return <SessionCheckScreen />;
  // Remember where the person was going, so signing in again can bring them back to it.
  if (!session) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/sign-in" replace state={{ from }} />;
  }
  if (!allow.includes(session.user.role)) return <Navigate to="/" replace />;
  // Institution staff may change their temporary password now or later in Settings.
  const deferredPasswordChange =
    sessionStorage.getItem('staffPasswordChangeDeferred') === session.user.id;
  if (
    session.user.role === 'institution' &&
    session.user.institutionRole === 'STAFF' &&
    session.user.mustChangePassword &&
    !deferredPasswordChange
  ) {
    return <Navigate to="/change-password" replace />;
  }
  // Email has to be confirmed before anything inside the app, then they carry on to where they were.
  if (requireVerifiedEmail && needsEmailVerification(session.user)) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to="/verify-email" replace state={{ next }} />;
  }
  return (
    <>
      <WebPushSync userId={session.user.id} />
      <Outlet />
    </>
  );
}
