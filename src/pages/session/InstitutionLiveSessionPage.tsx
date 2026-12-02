import { dashboardPathFor } from '../../features/auth/roles';
import { useAuth } from '../../hooks/useAuth';
import { LiveSessionPage } from './LiveSessionPage';

/**
 * The live session for someone at an institution. Staff and administrators both start sessions for
 * a Deaf client, so when it is over each goes back to their own dashboard.
 */
export function InstitutionLiveSessionPage() {
  const { session } = useAuth();
  const home = dashboardPathFor('institution', session?.user.institutionRole);
  return <LiveSessionPage viewerRole="deaf" home={home} />;
}
