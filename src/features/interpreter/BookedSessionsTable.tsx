import { dayLabel, formatDuration } from '../../services/interpreterSessions';
import { timeOf } from './homeSessions';
import type { BookedSession, BookingAnswer } from './bookedSessions';

/** What the "Status" column says about a booked session, and which colour it gets. */
function bookingStatus(booking: { offered: boolean; confirmed: boolean }) {
  if (booking.offered) return { label: 'Pending', tone: 'offered' };
  if (booking.confirmed) return { label: 'Confirmed', tone: 'confirmed' };
  return { label: 'Pending', tone: 'offered' };
}

/** A person's photo, or their first letter on a coloured circle when they have none. */
export function Avatar({ name, photo }: { name: string; photo: string | null }) {
  if (photo) return <img src={photo} alt={name} className="ih-avatar-md" />;
  return <span className="ih-avatar-md ih-avatar-initial">{name.charAt(0).toUpperCase()}</span>;
}

interface Props {
  /** The sessions to list, already in the order and number to show. */
  bookings: BookedSession[];
  loading: boolean;
  loadError: string | null;
  busyId: number | null;
  today?: Date;
  onAnswer: (id: number, answer: BookingAnswer) => void;
  onJoin: (id: number) => void;
  onRetry: () => void;
}

/**
 * The booked-sessions table: who booked, when, how long, what kind, where it stands, and what the
 * interpreter can do about it. Shared by the home page (first four) and the full Booked page.
 */
export function BookedSessionsTable({
  bookings,
  loading,
  loadError,
  busyId,
  today = new Date(),
  onAnswer,
  onJoin,
  onRetry,
}: Props) {
  return (
    <div className="ih-booked-wrap mobile-data-cards">
      <table className="ih-booked-table">
        <thead>
          <tr>
            <th scope="col">Deaf user</th>
            <th scope="col">Date</th>
            <th scope="col">Time</th>
            <th scope="col">Duration</th>
            <th scope="col">Session type</th>
            <th scope="col" className="ih-status-heading">
              Status
            </th>
            <th scope="col" className="ih-actions-heading">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {loadError && bookings.length === 0 ? (
            <tr>
              <td colSpan={7} className="ih-time-label ih-empty-note" role="alert">
                {loadError}{' '}
                <button type="button" onClick={onRetry}>
                  Retry
                </button>
              </td>
            </tr>
          ) : loading ? (
            <tr>
              <td colSpan={7} className="ih-time-label ih-empty-note">
                Loading sessions…
              </td>
            </tr>
          ) : bookings.length === 0 ? (
            <tr>
              <td colSpan={7} className="ih-time-label ih-empty-note">
                No sessions have been booked yet.
              </td>
            </tr>
          ) : (
            bookings.map((booking) => (
              <tr key={booking.id}>
                <td data-label="Deaf user" data-card-primary>
                  <span className="ih-booked-person">
                    <Avatar name={booking.withName} photo={booking.photo} />
                    {booking.withName}
                  </span>
                </td>
                <td data-label="Date">{dayLabel(booking.startsAt, today)}</td>
                <td data-label="Time">{timeOf(booking.startsAt)}</td>
                <td data-label="Duration">{formatDuration(booking.durationMinutes)}</td>
                <td data-label="Session type">{booking.typeLabel}</td>
                <td data-label="Status" className="ih-status-cell">
                  <span className={`ih-status ih-status--${bookingStatus(booking).tone}`}>
                    {bookingStatus(booking).label}
                  </span>
                </td>
                <td data-label="Actions" data-card-actions className="ih-actions-cell">
                  <div className="ih-booking-actions">
                    {booking.offered ? (
                      <>
                        <button
                          type="button"
                          className="ih-btn-primary ih-btn-small"
                          disabled={busyId === booking.id}
                          onClick={() => onAnswer(booking.id, 'accept')}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="ih-btn-secondary ih-btn-small"
                          disabled={busyId === booking.id}
                          onClick={() => onAnswer(booking.id, 'decline')}
                        >
                          Decline
                        </button>
                      </>
                    ) : booking.confirmed ? (
                      booking.canJoin ? (
                        <button
                          type="button"
                          className="ih-btn-primary ih-btn-small"
                          onClick={() => onJoin(booking.id)}
                        >
                          Join call
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ih-btn-secondary ih-btn-small"
                          disabled={busyId === booking.id}
                          onClick={() => onAnswer(booking.id, 'release')}
                        >
                          Give back
                        </button>
                      )
                    ) : null}
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
