import { useLocation } from 'react-router-dom';

const STAFF_BASE = '/dashboard/staff';
const INSTITUTION_BASE = '/dashboard/institution';

/**
 * Where the screens for asking for an interpreter send the person. Deaf users, institution staff
 * and institution administrators share those screens; each stays inside their own dashboard. It
 * reads the URL, so a screen needs no extra prop and works the same in tests that render it at "/".
 */
export function useRequesterPaths() {
  const { pathname } = useLocation();
  const base = pathname.startsWith(STAFF_BASE)
    ? STAFF_BASE
    : pathname.startsWith(INSTITUTION_BASE)
      ? INSTITUTION_BASE
      : null;
  const institution = base !== null;
  return {
    /**
     * Someone at an institution (staff, or its administrator) asking for a Deaf client who is with
     * them (V2-013), rather than a Deaf user asking for themselves.
     */
    staff: institution,
    /** The dashboard home. */
    home: base ?? '/dashboard/deaf',
    /** Where Back goes from the schedule screen. */
    scheduleBack: base ?? '/dashboard/deaf/sessions',
    /** The live-session screen for a request. */
    live: (id: string | number) => (institution ? `/live/institution/${id}` : `/live/deaf/${id}`),
  };
}
