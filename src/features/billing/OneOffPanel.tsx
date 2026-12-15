import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import { formatDay, ugx } from '../../services/billing';
import {
  acceptOneOff,
  declineOneOff,
  getOneOffBookings,
  type OneOffBooking,
  type OneOffStatus,
} from '../../services/oneOff';

const FILTERS: { value: OneOffStatus | ''; label: string }[] = [
  { value: 'requested', label: 'To review' },
  { value: 'accepted', label: 'Waiting for payment' },
  { value: 'confirmed', label: 'Paid' },
  { value: 'declined', label: 'Declined' },
  { value: '', label: 'All' },
];

const BADGE: Record<OneOffStatus, string> = {
  requested: 'issued',
  accepted: 'issued',
  confirmed: 'paid',
  declined: 'cancelled',
};

type Action = { kind: 'accept' | 'decline'; booking: OneOffBooking };

/**
 * One-off bookings (Card G): requests from the landing page by organisations without an account. Accepting
 * one books the session (offered to interpreters at once) and emails the organisation the invoice PDF and its
 * booking link. They never sign in: the link shows the booking and opens the call, once the invoice is paid
 * (Invoices → Record payment).
 */
export function OneOffPanel() {
  const [filter, setFilter] = useState<OneOffStatus | ''>('requested');
  const [version, setVersion] = useState(0);
  const [rows, setRows] = useState<OneOffBooking[] | null>(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState<number | null>(null);

  const copyLink = async (booking: OneOffBooking) => {
    try {
      await navigator.clipboard.writeText(booking.link);
      setCopied(booking.id);
    } catch {
      window.prompt('Copy the booking link:', booking.link);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getOneOffBookings(filter).then(
      (data) => {
        if (cancelled) return;
        setRows(data);
        setError('');
      },
      (err) => !cancelled && setError(describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [filter, version]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!action) return;
    setBusy(true);
    setActionError('');
    try {
      if (action.kind === 'accept') await acceptOneOff(action.booking.id);
      else await declineOneOff(action.booking.id, reason.trim());
      setAction(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bl-card" aria-label="One-off bookings">
      <div className="bl-toolbar">
        <p className="bl-muted">
          Requests from organisations without an account (&ldquo;Book an interpreter&rdquo; on the
          website). Accepting books the session and emails them the invoice and their booking link.
          They never sign in: the link opens the call once you record the payment on the Invoices
          tab.
        </p>
        <div className="bl-switch" role="group" aria-label="Status">
          {FILTERS.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="bl-error" role="alert">
          {error}
        </p>
      ) : !rows ? (
        <p className="bl-muted">Loading requests…</p>
      ) : rows.length === 0 ? (
        <p className="bl-muted">
          {filter === 'requested' ? 'No requests are waiting.' : 'No requests to show.'}
        </p>
      ) : (
        <ul className="bl-list">
          {rows.map((b) => (
            <li key={b.id} className="bl-row bl-row--admin" data-testid="one-off">
              <div>
                <strong>{b.organisation_name}</strong>
                <small>{b.description}</small>
                <small>
                  {b.contact_name} · {b.email} · +{b.phone}
                  {b.tin && ` · TIN ${b.tin}`}
                </small>
                {b.note && <small>Note: {b.note}</small>}
                <small>
                  Asked {formatDay(b.created_at)}
                  {b.invoice_number && ` · invoice ${b.invoice_number} (${b.invoice_status})`}
                  {b.reviewed_by_name && ` · reviewed by ${b.reviewed_by_name}`}
                  {b.status === 'declined' &&
                    b.decline_reason &&
                    ` · declined: ${b.decline_reason}`}
                </small>
              </div>
              <span className="bl-amount">{ugx(b.price)}</span>
              <span className={`bl-badge bl-badge--${BADGE[b.status]}`}>{b.status_label}</span>
              <div className="bl-row__actions">
                {b.status === 'requested' && (
                  <>
                    <button
                      type="button"
                      className="bl-btn bl-btn--primary"
                      onClick={() => {
                        setAction({ kind: 'accept', booking: b });
                        setActionError('');
                      }}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="bl-btn bl-btn--danger-text"
                      onClick={() => {
                        setAction({ kind: 'decline', booking: b });
                        setReason('');
                        setActionError('');
                      }}
                    >
                      Decline
                    </button>
                  </>
                )}
                {b.link && (
                  <button type="button" className="bl-btn" onClick={() => void copyLink(b)}>
                    {copied === b.id ? 'Link copied' : 'Copy link'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {action && (
        <Modal
          title={action.kind === 'accept' ? 'Accept request' : 'Decline request'}
          onClose={busy ? undefined : () => setAction(null)}
        >
          <form className="bl-dialog" onSubmit={(e) => void submit(e)}>
            <h2>{action.kind === 'accept' ? 'Accept request' : 'Decline request'}</h2>
            <p>
              {action.booking.organisation_name} · {action.booking.description} ·{' '}
              {ugx(action.booking.price)}
            </p>
            {action.kind === 'accept' ? (
              <p className="bl-muted">
                This books the session and offers it to interpreters now. {action.booking.email}{' '}
                gets one email with the confirmation, the invoice PDF and their booking link (no
                account). The video call opens once you record the payment.
              </p>
            ) : (
              <label className="bl-form__field">
                Reason (emailed to them)
                <input
                  required
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
            {actionError && (
              <p className="bl-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="bl-dialog__buttons">
              <button type="button" className="bl-btn" onClick={() => setAction(null)}>
                Back
              </button>
              <button
                type="submit"
                className={`bl-btn ${action.kind === 'decline' ? 'bl-btn--danger' : 'bl-btn--primary'}`}
                disabled={busy}
              >
                {busy
                  ? 'Saving…'
                  : action.kind === 'accept'
                    ? 'Accept and send'
                    : 'Decline request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
