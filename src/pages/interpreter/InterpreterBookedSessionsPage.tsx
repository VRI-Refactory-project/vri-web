import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { describeError } from '../../services/api';
import { INTERPRETER_BASE } from '../../features/interpreter/navigation';
import { startBookedCall, useBookedSessions } from '../../features/interpreter/bookedSessions';
import { BookedSessionsTable } from '../../features/interpreter/BookedSessionsTable';
import '../../components/interpreter/sessions/sessions.css';
import './SessionsPage.css';
import './InterpreterHomePage.css';

/**
 * Every session a Deaf user has booked with this interpreter that is still to come, soonest first,
 * with the same Accept, Decline, Join and Give back actions as the home page. The home page shows
 * the first four and its "View all" comes here.
 */
export function InterpreterBookedSessionsPage() {
  const navigate = useNavigate();
  const {
    bookings,
    answer,
    busyId,
    error: bookingError,
    loading,
    loadError,
    reload,
  } = useBookedSessions();
  const [joinError, setJoinError] = useState<string | null>(null);

  const join = async (id: number) => {
    setJoinError(null);
    try {
      navigate(`/live/interpreter/${await startBookedCall(id)}`);
    } catch (err) {
      setJoinError(describeError(err));
    }
  };

  return (
    <div className="isn-page">
      <header className="isn-header">
        <div>
          <h1>Booked sessions</h1>
          <p>The sessions Deaf users have booked with you</p>
        </div>

        <button type="button" className="isn-back" onClick={() => navigate(INTERPRETER_BASE)}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back
        </button>
      </header>

      <section className="ih-section" aria-label="Booked sessions">
        <div className="ih-next-session-wrapper">
          {(bookingError || joinError) && (
            <p className="ih-time-label ih-empty-note" role="alert">
              {bookingError || joinError}
            </p>
          )}

          {loadError && bookings.length > 0 && (
            <p className="ih-time-label ih-empty-note" role="alert">
              {loadError}{' '}
              <button type="button" onClick={reload}>
                Retry
              </button>
            </p>
          )}

          <BookedSessionsTable
            bookings={bookings}
            loading={loading}
            loadError={loadError}
            busyId={busyId}
            onAnswer={answer}
            onJoin={join}
            onRetry={reload}
          />
        </div>
      </section>
    </div>
  );
}
