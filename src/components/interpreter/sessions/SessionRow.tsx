import { Check, Clock, XCircle, AlertCircle } from 'lucide-react';
import {
  clock,
  dateTile,
  formatDuration,
  STATUS_LABEL,
  typeColour,
  type InterpreterSession,
  type SessionStatus,
} from '../../../services/interpreterSessions';
import './sessions.css';

const STATUS_ICON: Record<SessionStatus, typeof Clock> = {
  upcoming: Clock,
  completed: Check,
  cancelled: XCircle,
  failed: AlertCircle,
};

/** The person's initials in a circle (sessions have no photo yet). */
function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
  return (
    <span className="isn-avatar" aria-hidden="true">
      {letters}
    </span>
  );
}

/** One row of the sessions table: date and time, who it is with, type, duration, status, actions. */
export function SessionRow({
  session,
  now,
  onDetails,
  mobileItemProps,
}: {
  session: InterpreterSession;
  now: Date;
  onDetails: (session: InterpreterSession) => void;
  mobileItemProps?: { 'data-mobile-view-hidden'?: 'true' };
}) {
  const tile = dateTile(session.start, now);
  const StatusIcon = STATUS_ICON[session.status];
  const past = session.status !== 'upcoming';
  const statusLabel = session.offered ? 'Awaiting your answer' : STATUS_LABEL[session.status];

  return (
    <tr className="isn-row" {...mobileItemProps}>
      <td data-card-primary>
        <span className="isn-when">
          <span className="isn-date">
            <span className="isn-date-top">{tile.top}</span>
            <span className="isn-date-day">{tile.day}</span>
          </span>
          <span className="isn-time">{clock(session.start)}</span>
        </span>
      </td>
      <td data-label="Client / user">
        <span className="isn-client">
          <Initials name={session.withName} />
          <strong className="isn-with">{session.withName}</strong>
        </span>
      </td>
      <td data-label="Session type">
        <span className={`isn-type isn-type--${typeColour(session.type)}`}>{session.type}</span>
      </td>
      <td data-label="Duration">{formatDuration(session.durationMinutes)}</td>
      <td data-label="Status">
        <span className={`isn-badge isn-badge--${session.status}`}>
          <StatusIcon size={13} aria-hidden="true" />
          {statusLabel}
        </span>
      </td>
      <td data-card-actions>
        <span className="isn-actions">
          <button type="button" className="isn-btn" onClick={() => onDetails(session)}>
            {past ? 'View Summary' : 'View Details'}
          </button>
        </span>
      </td>
    </tr>
  );
}
