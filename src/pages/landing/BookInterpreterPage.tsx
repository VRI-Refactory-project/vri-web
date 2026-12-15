import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CalendarCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import logoIcon from '../../assets/logo-icon.png';
import logoWord from '../../assets/logo-wordmark.png';
import { describeError } from '../../services/api';
import {
  getOneOffChoices,
  lengthText,
  requestOneOff,
  type OneOffChoices,
  type OneOffRequest,
} from '../../services/oneOff';
import './BookInterpreterPage.css';

const tomorrow = () => {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  return day.toLocaleDateString('en-CA');
};

const EMPTY: OneOffRequest = {
  organisation_name: '',
  tin: '',
  contact_name: '',
  email: '',
  phone: '',
  date: '',
  time: '10:00',
  duration: 60,
  session_type: '',
  note: '',
};

const ugx = (n: number) => `UGX ${n.toLocaleString('en-US')}`;

/**
 * "Book an interpreter" (Card G): for an organisation without a SignConnect account, which it never needs.
 * SignConnect reviews the request and emails the confirmation, the invoice and a booking link; the link opens
 * the video call once the invoice is paid.
 */
export function BookInterpreterPage() {
  const [choices, setChoices] = useState<OneOffChoices | null>(null);
  const [form, setForm] = useState<OneOffRequest>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ description: string; price: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getOneOffChoices().then(
      (data) => !cancelled && setChoices(data),
      (err) => !cancelled && setError(describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (field: keyof OneOffRequest) => (e: { target: { value: string } }) =>
    setForm({ ...form, [field]: field === 'duration' ? Number(e.target.value) : e.target.value });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const done = await requestOneOff({ ...form, time: form.time.slice(0, 5) });
      setSent({ description: done.description, price: done.price });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const price = choices ? form.duration * choices.rate : 0;

  return (
    <div className="bi">
      <header className="bi-header">
        <Link to="/landing" className="bi-logo" aria-label="SignConnect home">
          <img src={logoIcon} alt="" className="bi-logo-icon" />
          <img src={logoWord} alt="" className="bi-logo-word" />
        </Link>
        <Link to="/landing" className="bi-back">
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </Link>
      </header>

      <main className="bi-card">
        {sent ? (
          <div className="bi-done" role="status">
            <CalendarCheck size={40} aria-hidden="true" />
            <h1>Request received</h1>
            <p>
              Thank you. We received your request: <strong>{sent.description}</strong>, for{' '}
              <strong>{ugx(sent.price)}</strong>.
            </p>
            <p>
              SignConnect will review it and email you the confirmation, the invoice and a link to
              your booking. You do not need an account: the link opens the video call once the
              invoice is paid.
            </p>
            <Link to="/landing" className="bi-button">
              Back to SignConnect
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} noValidate={false}>
            <h1>Book an interpreter</h1>
            <p className="bi-lead">
              For organisations without a SignConnect account. Tell us when you need a sign language
              interpreter. We review your request and email you the invoice and a link to join the
              session; the call opens once the invoice is paid.
            </p>

            <fieldset>
              <legend>Your organisation</legend>
              <label>
                Organisation name
                <input
                  required
                  maxLength={200}
                  value={form.organisation_name}
                  onChange={set('organisation_name')}
                />
              </label>
              <label>
                TIN (optional, for your invoice)
                <input maxLength={20} value={form.tin} onChange={set('tin')} />
              </label>
              <label>
                Contact person
                <input
                  required
                  maxLength={150}
                  autoComplete="name"
                  value={form.contact_name}
                  onChange={set('contact_name')}
                />
              </label>
              <label>
                Email
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={set('email')}
                />
              </label>
              <label>
                Phone number
                <input
                  required
                  type="tel"
                  autoComplete="tel"
                  placeholder="0772 123456"
                  value={form.phone}
                  onChange={set('phone')}
                />
              </label>
            </fieldset>

            <fieldset>
              <legend>The session</legend>
              <label>
                Date
                <input
                  required
                  type="date"
                  min={tomorrow()}
                  value={form.date}
                  onChange={set('date')}
                />
              </label>
              <label>
                Start time
                <input required type="time" value={form.time} onChange={set('time')} />
              </label>
              <label>
                Length
                <select value={form.duration} onChange={set('duration')}>
                  {(choices?.durations ?? [60]).map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {lengthText(minutes)}
                    </option>
                  ))}
                </select>
                {form.duration > 120 && (
                  <small>
                    Over 2 hours, the session is split into 2-hour blocks, each with its own
                    interpreter.
                  </small>
                )}
              </label>
              <label>
                Type of session
                <select required value={form.session_type} onChange={set('session_type')}>
                  <option value="" disabled>
                    Choose…
                  </option>
                  {(choices?.session_types ?? []).map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bi-wide">
                A note for the interpreter (optional)
                <textarea maxLength={500} rows={3} value={form.note} onChange={set('note')} />
              </label>
            </fieldset>

            {choices && (
              <p className="bi-price" data-testid="bi-price">
                Price: <strong>{ugx(price)}</strong> ({form.duration} minutes at {ugx(choices.rate)}{' '}
                a minute)
              </p>
            )}
            {error && (
              <p className="bi-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="bi-button" disabled={busy || !choices}>
              {busy ? 'Sending…' : 'Send request'}
            </button>
            <p className="bi-small">
              Already have an account? <Link to="/sign-in">Sign in</Link> and book from your
              dashboard.
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
