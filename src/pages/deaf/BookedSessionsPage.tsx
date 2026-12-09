import { ChevronLeft } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookedSessionCard } from '../../features/sessions/BookedSessionCard';
import { useMyBookings, type MyBooking } from '../../features/sessions/myBookings';
import '../dashboards/DHH_dashboard.css';
import './SessionsPages.css';

const startOf = (b: MyBooking) => `${b.date}T${b.time}`;

/**
 * Every session the Deaf user has booked, as cards, soonest first. The home dashboard shows the
 * first four of these and its "View all" comes here. Cancelled bookings are left out, as on Home.
 */
export function BookedSessionsPage({ backTo = '/dashboard/deaf/sessions' }: { backTo?: string }) {
  const navigate = useNavigate();
  const { bookings, loaded, error, join, replace } = useMyBookings((id) =>
    navigate(`/live/deaf/${id}`),
  );

  const booked = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== 'CANCELLED')
        .sort((a, b) => startOf(a).localeCompare(startOf(b))),
    [bookings],
  );

  return (
    <div className="sh-page">
      <Link to={backTo} className="sh-back">
        <ChevronLeft size={18} aria-hidden /> Back
      </Link>
      <header className="sh-header">
        <h1>My booked sessions</h1>
        <p>Sessions you have booked with an interpreter. Join, move or cancel them here.</p>
      </header>

      {error && (
        <p className="text-muted" role="alert">
          {error}
        </p>
      )}

      {loaded && booked.length === 0 ? (
        <p className="text-muted">
          You have no booked sessions yet.{' '}
          <Link to="/dashboard/deaf/schedule">Book a session for later</Link>
        </p>
      ) : (
        <div className="session-grid" aria-label="Booked sessions">
          {booked.map((booking) => (
            <BookedSessionCard
              key={booking.id}
              booking={booking}
              onJoin={join}
              onChanged={replace}
            />
          ))}
        </div>
      )}
    </div>
  );
}
