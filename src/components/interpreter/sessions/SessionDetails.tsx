import { X } from 'lucide-react';
import { Modal } from '../../Modal';
import {
  formatDuration,
  fullWhen,
  STATUS_LABEL,
  type InterpreterSession,
} from '../../../services/interpreterSessions';
import './sessions.css';

/** A pop-up with what is known about one session. */
export function SessionDetails({
  session,
  onClose,
}: {
  session: InterpreterSession;
  onClose: () => void;
}) {
  const past = session.status !== 'upcoming';
  const title = past ? 'Session summary' : 'Session details';
  const rows: [string, string][] = [
    ['Client', session.withName],
    ['Session type', session.type],
    ['Date and time', fullWhen(session.start)],
    ['Duration', formatDuration(session.durationMinutes)],
    ['Status', session.offered ? 'Waiting for your answer' : STATUS_LABEL[session.status]],
  ];

  return (
    <Modal title={title} onClose={onClose}>
      <div className="isn-details">
        <div className="isn-details-head">
          <h2>{title}</h2>
          <button type="button" className="isn-details-x" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <dl>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}
