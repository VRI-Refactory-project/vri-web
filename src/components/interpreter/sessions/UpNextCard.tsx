import { Video } from 'lucide-react';
import {
  formatDuration,
  startsLabel,
  whenLabel,
  type InterpreterSession,
} from '../../../services/interpreterSessions';
import './sessions.css';

/** The interpreter's next session, at the top of the Sessions page. */
export function UpNextCard({
  session,
  now,
  onJoin,
  onDetails,
  joinError,
}: {
  session: InterpreterSession;
  now: Date;
  /** Starts the call. Only given buttons that can work are shown. */
  onJoin: (id: number) => void;
  onDetails: (session: InterpreterSession) => void;
  joinError?: string;
}) {
  return (
    <section className="isn-next" aria-labelledby="isn-next-name">
      <span className="isn-next-icon">
        <Video size={24} aria-hidden="true" />
      </span>
      <div className="isn-next-text">
        <span className="isn-next-label">Next upcoming session</span>
        <span className="isn-next-pill">
          <span className="isn-next-dot" aria-hidden="true" />
          Up next · {startsLabel(session.start, now)}
        </span>
        <h2 id="isn-next-name">{session.withName}</h2>
        <span className="isn-next-when">
          {session.type} • {whenLabel(session, now)} ({formatDuration(session.durationMinutes)})
        </span>
        {session.joinId !== undefined && (
          <span className="isn-next-chip">
            <Video size={13} aria-hidden="true" />
            Video VRI Room ready
          </span>
        )}
        {joinError && (
          <span className="isn-next-error" role="alert">
            {joinError}
          </span>
        )}
      </div>
      <div className="isn-next-actions">
        <div className="isn-next-buttons">
          {session.joinId !== undefined && (
            <button
              type="button"
              className="isn-btn isn-btn--primary"
              onClick={() => onJoin(session.joinId as number)}
            >
              Join Video Room
            </button>
          )}
          <button type="button" className="isn-btn" onClick={() => onDetails(session)}>
            View Details
          </button>
        </div>
      </div>
    </section>
  );
}
