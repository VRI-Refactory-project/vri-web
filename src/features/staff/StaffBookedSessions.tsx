import { CalendarClock, ChevronRight, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { bookingLabel, hasStarted } from '../sessions/myBookings';
import { BookingChanges } from '../sessions/BookingChanges';
import {
  upcomingBookings,
  useStaffBookings,
  whenOf,
  type StaffBookingsState,
} from './staffBookings';

/** The booked sessions card on its own: it loads the bookings itself. */
export function StaffBookedSessions() {
  return <StaffBookedSessionsCard {...useStaffBookings()} />;
}

/** The booked sessions card, given the bookings (the dashboard shares them with its "Next booking"). */
export function StaffBookedSessionsCard({ bookings, error, join, replace }: StaffBookingsState) {
  const [showAll, setShowAll] = useState(false);
  const activeBookings = upcomingBookings(bookings);
  // Three at first; "View all" shows the rest.
  const shown = showAll ? activeBookings : activeBookings.slice(0, 3);

  return (
    <section className="sd-card" aria-labelledby="sd-booked">
      <div className="sd-card-head">
        <h2 id="sd-booked" className="sd-heading">
          Booked sessions
        </h2>
        {activeBookings.length > 3 && (
          <button type="button" className="sd-link" onClick={() => setShowAll(!showAll)}>
            {showAll ? (
              <>
                View less <ChevronUp size={16} aria-hidden="true" />
              </>
            ) : (
              <>
                View all <ChevronRight size={16} aria-hidden="true" />
              </>
            )}
          </button>
        )}
      </div>

      {error && (
        <p className="sd-error" role="alert">
          {error}
        </p>
      )}
      {shown.length === 0 ? (
        <div className="sd-empty">
          <span className="sd-tile">
            <CalendarClock size={18} aria-hidden="true" />
          </span>
          <span className="sd-row-text">
            <strong>No booked sessions</strong>
            <span>Sessions you schedule ahead will show here.</span>
          </span>
        </div>
      ) : (
        <ul className="sd-list">
          {shown.map((b) => (
            <li className="sd-row" key={b.id}>
              <span className="sd-tile">
                <CalendarClock size={18} aria-hidden="true" />
              </span>
              <span className="sd-row-text">
                <strong>{whenOf(b)}</strong>
                <span>{bookingLabel(b)}</span>
              </span>
              {b.no_show ? null : b.can_join ? (
                <button type="button" className="sd-btn sd-btn--primary" onClick={() => join(b.id)}>
                  Join call
                </button>
              ) : hasStarted(b) ? null : (
                <BookingChanges booking={b} onChanged={replace} buttonClassName="sd-outline-btn" />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
