import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AuthLayout } from '../../components/Authlayout';
import { LogoDisc } from '../../components/session/BrandMark';
import { ApiError, describeError } from '../../services/api';
import { formatDay, ugx } from '../../services/billing';
import type { CallToken } from '../../services/callToken';
import {
  getBookingByLink,
  joinBookedCall,
  type BlockState,
  type BookedBlock,
  type BookingByLink,
} from '../../services/oneOff';
import { GuestCall } from '../guest/GuestSessionPage';
import { MODES, type Mode } from '../guest/joinModes';
import '../guest/GuestSessionPage.css';
import './BookedSessionPage.css';

const POLL_MS = 15000;

const STATE_TEXT: Record<BlockState, string> = {
  finding: 'We are finding your interpreter.',
  confirmed: 'Interpreter confirmed.',
  open: 'The call is open.',
  finished: 'Finished.',
  cancelled: 'Cancelled.',
};

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function Block({ block }: { block: BookedBlock }) {
  return (
    <li className={`bs-block bs-block--${block.state}`} data-testid="block">
      <strong>{block.description}</strong>
      <span>
        {block.interpreter ? `Interpreter: ${block.interpreter}. ` : ''}
        {block.state === 'finding' || block.state === 'finished' || block.state === 'cancelled'
          ? STATE_TEXT[block.state]
          : block.state === 'open'
            ? STATE_TEXT.open
            : `The call opens at ${time(block.opens_at)}.`}
      </span>
    </li>
  );
}

/**
 * One-off bookings (Card G): the organisation's own page, from the link in its emails. No account and no
 * sign-in: the code in the link is the key. It shows the booking, the interpreter and the invoice, and opens
 * the video call from 10 minutes before the start, once the invoice is paid.
 */
export function BookedSessionPage() {
  const { code = '' } = useParams();
  const [booking, setBooking] = useState<BookingByLink | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [mode, setMode] = useState<Mode>('video');
  const [call, setCall] = useState<(CallToken & { name: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [left, setLeft] = useState(false);

  useEffect(() => {
    if (call) return;
    let cancelled = false;
    let timer: number | undefined;

    const check = async () => {
      try {
        const data = await getBookingByLink(code);
        if (!cancelled) setBooking(data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) return setInvalid(true);
      }
      if (!cancelled) timer = window.setTimeout(check, POLL_MS);
    };

    void check();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, call]);

  const join = async () => {
    setBusy(true);
    setNotice('');
    setLeft(false);
    try {
      setCall(await joinBookedCall(code));
    } catch (err) {
      setNotice(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (call) {
    return (
      <GuestCall
        token={call}
        mode={mode}
        selfName={call.name}
        onLeave={() => setCall(null)}
        onLeft={() => {
          setCall(null);
          setLeft(true);
        }}
      />
    );
  }

  if (invalid) {
    return (
      <AuthLayout
        title="Booking not found"
        subtitle="This booking link is not valid. Please check the link in your email from SignConnect."
        backTo="/"
      >
        <span />
      </AuthLayout>
    );
  }

  if (!booking) {
    return (
      <AuthLayout title="Your interpreter session" subtitle="Loading your booking…" backTo="/">
        <span />
      </AuthLayout>
    );
  }

  const over = booking.blocks.every((b) => b.state === 'finished' || b.state === 'cancelled');

  return (
    <AuthLayout
      title="Your interpreter session"
      subtitle={`${booking.organisation_name} · ${booking.description}`}
      backTo="/"
    >
      <div className="bs-page">
        {left && (
          <p role="status" className="bs-note">
            You have left the call. You can join again while it is open.
          </p>
        )}

        <ul className="bs-blocks">
          {booking.blocks.map((block) => (
            <Block key={`${block.date}-${block.time}`} block={block} />
          ))}
        </ul>

        {booking.paid ? (
          <p className="bs-paid" data-testid="invoice">
            Invoice {booking.invoice.number} is paid. Thank you.
          </p>
        ) : (
          <p className="bs-unpaid" data-testid="invoice">
            Invoice {booking.invoice.number} ({ugx(booking.invoice.total)}) is not paid yet. Please
            pay by {formatDay(booking.invoice.due_date)}, quoting the invoice number; the payment
            details are on the invoice we emailed you. The video call opens once the payment is
            recorded.
          </p>
        )}

        {notice && (
          <p role="alert" className="bs-alert">
            {notice}
          </p>
        )}

        {over ? (
          <p role="status" className="bs-note">
            This session has ended. Thank you for using SignConnect.
          </p>
        ) : (
          <>
            <fieldset className="bs-modes">
              <legend>How do you want to join?</legend>
              <div className="gj-options">
                {MODES.map((option) => (
                  <label key={option.value} className="gj-option">
                    <input
                      type="radio"
                      name="mode"
                      className="gj-radio"
                      value={option.value}
                      checked={mode === option.value}
                      onChange={() => setMode(option.value)}
                    />
                    <span className="gj-text">
                      <span className="bs-mode-label">{option.label}</span>
                      <span className="bs-mode-hint">{option.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={() => void join()}
              disabled={!booking.can_join || busy}
              className="ls-btn ls-btn--primary"
            >
              <LogoDisc /> {busy ? 'Joining…' : 'Join the call'}
            </button>
            {!booking.can_join && (
              <p className="bs-hint">
                The button works from 10 minutes before the start
                {booking.paid ? '' : ', once the invoice is paid'}. This page updates by itself.
              </p>
            )}
          </>
        )}
      </div>
    </AuthLayout>
  );
}
