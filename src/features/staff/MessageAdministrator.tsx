import { Mail, Send } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { describeError } from '../../services/api';
import {
  getAdministrators,
  messageAdministrators,
  type InstitutionAdministrator,
} from '../../services/institutionAdmins';
import './StaffPages.css';

/**
 * "Message your administrator": staff see who their institution's administrators are and can write to
 * them. Every administrator gets the message in SignConnect and by email, and their reply comes back to
 * the staff member's email. Opened from Help & Support, and from the billing notices on the Start screen.
 */
export function MessageAdministrator({ subject: initialSubject = '' }: { subject?: string }) {
  const [admins, setAdmins] = useState<InstitutionAdministrator[] | null>(null);
  const [subject, setSubject] = useState(initialSubject);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getAdministrators().then(
      (list) => !cancelled && setAdmins(list),
      () => !cancelled && setAdmins([]),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await messageAdministrators(subject.trim(), message.trim());
      setSent(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sp-card" id="message-administrator" aria-labelledby="sh-admins">
      <h2 id="sh-admins">Message your administrator</h2>
      <p>
        Your institution&rsquo;s administrators manage its SignConnect plan and staff accounts. They
        get your message in SignConnect and by email, and their reply comes to your email.
      </p>
      {admins && admins.length > 0 && (
        <ul className="sp-admins" aria-label="Your administrators">
          {admins.map((admin) => (
            <li key={admin.email}>
              <Mail size={15} aria-hidden="true" />
              <span>
                <strong>{admin.name}</strong> <a href={`mailto:${admin.email}`}>{admin.email}</a>
              </span>
            </li>
          ))}
        </ul>
      )}
      {sent ? (
        <p className="sp-ok" role="status">
          Sent. Your administrators will reply to your email.{' '}
          <button type="button" className="sp-link" onClick={() => setSent(false)}>
            Write another
          </button>
        </p>
      ) : (
        <form className="sp-form" onSubmit={(e) => void send(e)}>
          <label>
            Subject
            <input
              required
              maxLength={150}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <label>
            Message
            <textarea
              required
              rows={4}
              maxLength={3000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="sh-tour-btn" disabled={busy}>
            <Send size={16} aria-hidden="true" /> {busy ? 'Sending…' : 'Send to my administrators'}
          </button>
        </form>
      )}
    </section>
  );
}
