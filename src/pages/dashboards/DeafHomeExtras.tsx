import { CheckCircle2, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { RecentSession } from '../../services/recentSessions';
import type { ApiWallet } from '../../services/wallet';
import { rebookPath, ugx } from './deafHome';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

/**
 * Wallet & Call Readiness: the balance, the minutes it pays for, and whether a call can start now
 * (a free trial call left, or at least the minimum in the wallet). "Top Up Wallet" opens My Payments
 * with the add-money window open.
 */
export function WalletReadinessCard({ wallet }: { wallet: ApiWallet }) {
  const navigate = useNavigate();
  const minimum = wallet.minimum_to_start ?? 0;
  const trialLeft = wallet.trial_calls_left ?? 0;
  const minutes = wallet.minutes_available ?? 0;
  const ready = trialLeft > 0 || wallet.available >= minimum;

  return (
    <section className="dh-wallet" aria-labelledby="dh-wallet-title">
      <div className="dh-wallet-main">
        <h3 id="dh-wallet-title" className="dh-wallet-kicker">
          <CheckCircle2 size={14} aria-hidden="true" /> Wallet &amp; Call Readiness
        </h3>
        <p className="dh-wallet-line">
          <strong>Wallet Balance: {ugx(wallet.available, wallet.currency)}</strong>{' '}
          <span className="dh-wallet-mins">
            (~{minutes.toLocaleString('en-US')} {minutes === 1 ? 'min' : 'mins'} remaining)
          </span>
          <span className={`dh-ready ${ready ? 'dh-ready--yes' : 'dh-ready--no'}`}>
            {ready ? 'Ready for Calls' : 'Top up needed'}
          </span>
        </p>
        <p className="dh-wallet-sub">
          Minimum required: {ugx(minimum, wallet.currency)}
          {trialLeft > 0 && ` · ${trialLeft} free trial ${trialLeft === 1 ? 'call' : 'calls'} left`}
        </p>
      </div>
      {/* Greyed out while payments are switched off, like "Add money" on My Payments. */}
      <button
        type="button"
        className="dh-wallet-btn"
        disabled={!wallet.payments_available}
        title={wallet.payments_available ? undefined : 'Payments are not available yet.'}
        onClick={() => navigate('/dashboard/deaf/payments?topup=1')}
      >
        <Plus size={15} aria-hidden="true" /> Top Up Wallet
      </button>
    </section>
  );
}

const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

const costLabel = (cost: number | null) => (cost === null ? '—' : cost === 0 ? 'Free' : ugx(cost));

/** Recent Sessions & Quick Rebook: the last completed calls, each with "Book Again". */
export function RecentSessionsTable({ sessions }: { sessions: RecentSession[] }) {
  const navigate = useNavigate();

  return (
    <section className="dashboard-section" aria-labelledby="dh-recent-title">
      <div className="section-header">
        <div>
          <h3 id="dh-recent-title">Recent Sessions &amp; Quick Rebook</h3>
          <p className="dh-section-sub">Reconnect with interpreters from your past sessions</p>
        </div>
      </div>
      <div className="dh-table-wrap">
        <table className="dh-recent">
          <thead>
            <tr>
              <th scope="col">Interpreter</th>
              <th scope="col">Date</th>
              <th scope="col">Type</th>
              <th scope="col">Cost</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <td>
                  <span className="dh-recent-who">
                    {s.interpreterPhotoUrl ? (
                      <img src={s.interpreterPhotoUrl} alt="" className="dh-recent-avatar" />
                    ) : (
                      <span className="dh-recent-avatar" aria-hidden="true">
                        {initials(s.interpreterName)}
                      </span>
                    )}
                    {s.interpreterName}
                  </span>
                </td>
                <td>{dateLabel(s.date)}</td>
                <td>{s.minutes === null ? 'Call' : `Call: ${s.minutes} min`}</td>
                <td>{costLabel(s.cost)}</td>
                <td className="dh-recent-action">
                  <button
                    type="button"
                    className="dh-rebook"
                    aria-label={`Book again with ${s.interpreterName}`}
                    onClick={() => navigate(rebookPath(s.sessionType, s.minutes))}
                  >
                    Book Again
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
