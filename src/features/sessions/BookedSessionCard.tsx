import { ChevronRight, Clock } from 'lucide-react';
import { BookingChanges } from './BookingChanges';
import { bookingLabel, hasStarted, type MyBooking } from './myBookings';

interface Props {
  booking: MyBooking;
  /** Called with the booking's id when "Join call" is pressed. */
  onJoin: (id: number) => void;
  /** Called with the server's copy after the booking was cancelled or moved. */
  onChanged: (booking: MyBooking) => void;
}

/**
 * One booked session as a card: its date, who it is with (or that it is still waiting), the time
 * and length, and what can be done with it now (join, cancel or move, or why nothing can).
 * Used by the home dashboard and by "My booked sessions". Styles live in DHH_dashboard.css.
 */
export function BookedSessionCard({ booking, onJoin, onChanged }: Props) {
  const date = new Date(booking.date);
  return (
    <div className="session-card">
      <div className="session-card-top">
        <div className="session-date-box">
          <span className="session-date-month">
            {date.toLocaleString('default', { month: 'short' })}
          </span>
          <span className="session-date-day">{date.getDate()}</span>
        </div>
        <span className={`badge badge-${booking.status.toLowerCase()}`}>
          {bookingLabel(booking)}
        </span>
      </div>

      <div className="session-details">
        <h4 style={{ textTransform: 'capitalize' }}>{booking.session_type} Session</h4>
        <p>
          <Clock size={14} /> {booking.time} • {booking.duration} mins
        </p>
      </div>

      <div className="session-card-footer">
        {booking.status === 'CANCELLED' ? (
          <span>Cancelled</span>
        ) : booking.no_show ? (
          <span>Missed</span>
        ) : booking.can_join ? (
          <button type="button" className="session-join" onClick={() => onJoin(booking.id)}>
            Join call
          </button>
        ) : hasStarted(booking) ? (
          <span>Ended</span>
        ) : (
          <BookingChanges
            booking={booking}
            onChanged={onChanged}
            buttonClassName="session-cancel"
          />
        )}
        <ChevronRight size={16} className="session-arrow" />
      </div>
    </div>
  );
}
