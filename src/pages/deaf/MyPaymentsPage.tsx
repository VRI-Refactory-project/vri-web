import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, Gift } from 'lucide-react';
import { PaymentHistory } from '../../features/payments/PaymentHistory';
import { PaymentMethods } from '../../features/payments/PaymentMethods';
import { SpendingOverview } from '../../features/payments/SpendingOverview';
import { describeError } from '../../services/api';
import { getPayments, type PaymentsData } from '../../services/payments';
import { whole } from '../../services/wallet';
import '../../features/payments/payments.css';

/** Until the server says otherwise: a trial call is free for its first 10 minutes. */
const DEFAULT_FREE_MINUTES = 10;

/** The Deaf user's payments: what sessions cost, the numbers they pay from, and how billing works. */
export function MyPaymentsPage() {
  // undefined while loading
  const [data, setData] = useState<PaymentsData | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getPayments().then(
      (d) => {
        if (!cancelled) setData(d);
      },
      (err) => {
        if (cancelled) return;
        setError(describeError(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const free = data?.free_minutes ?? DEFAULT_FREE_MINUTES;
  const trialsLeft = data?.trial_calls_left ?? 0;

  return (
    <div className="pay-page">
      <header className="pay-header">
        <h1>My Payments</h1>
        <p>Manage your interpretation payments and keep track of your expenses.</p>
      </header>

      {error && (
        <p className="pay-notice" role="alert">
          {error}
        </p>
      )}

      <div className="pay-rates">
        <div className="pay-card pay-stat">
          <span className="pay-stat-icon">
            <Clock size={22} aria-hidden="true" />
          </span>
          <div>
            <span className="pay-stat-label">Price per minute</span>
            <strong className="pay-stat-value">
              {data ? whole(data.rate_per_minute, 'UGX') : '—'}
            </strong>
            <span className="pay-stat-note">Charged to your mobile money</span>
          </div>
        </div>

        <div className="pay-card pay-card--trial pay-stat">
          <span className="pay-stat-icon pay-stat-icon--soft">
            <Gift size={22} aria-hidden="true" />
          </span>
          <div>
            <span className="pay-stat-label">Free trial calls left</span>
            <strong className="pay-stat-value">{data ? trialsLeft : '—'}</strong>
            <span className="pay-stat-note">
              {trialsLeft > 0
                ? `The first ${free} minutes of each are free`
                : 'Every minute is charged at your rate'}
            </span>
          </div>
        </div>
      </div>

      <div className="pay-stats">
        <div className="pay-card pay-stat">
          <span className="pay-stat-icon">
            <CreditCard size={22} aria-hidden="true" />
          </span>
          <div>
            <span className="pay-stat-label">Total Spent</span>
            <strong className="pay-stat-value">
              {data ? whole(data.summary.total_spent, 'UGX') : '—'}
            </strong>
          </div>
        </div>

        <SpendingOverview summary={data?.summary} />

        <div className="pay-card pay-stat">
          <span className="pay-stat-icon pay-stat-icon--soft">
            <CheckCircle2 size={22} aria-hidden="true" />
          </span>
          <div>
            <span className="pay-stat-label">Completed Sessions</span>
            <strong className="pay-stat-value">
              {data ? data.summary.completed_sessions : '—'}
            </strong>
          </div>
        </div>
      </div>

      <div className="pay-middle">
        <PaymentMethods />

        <section className="pay-card pay-billing" aria-labelledby="pay-billing-title">
          <h2 id="pay-billing-title">How Billing Works</h2>
          <ul>
            <li>Free trial calls cover the first {free} mins of each call</li>
            <li>Every minute after that is charged at your per-minute rate</li>
            <li>Payment prompt sent through selected Mobile Money</li>
            <li>Receipt provided</li>
          </ul>
        </section>
      </div>

      <PaymentHistory rows={data?.history} />
    </div>
  );
}
