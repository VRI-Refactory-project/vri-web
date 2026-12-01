import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard } from 'lucide-react';
import { PaymentHistory } from '../../features/payments/PaymentHistory';
import { PaymentMethods } from '../../features/payments/PaymentMethods';
import { SpendingOverview } from '../../features/payments/SpendingOverview';
import { describeError } from '../../services/api';
import { getPayments, type PaymentsData } from '../../services/payments';
import { whole } from '../../services/wallet';
import '../../features/payments/payments.css';

/** Until the server says otherwise, the first minutes are free (the number comes from the server). */
const DEFAULT_FREE_MINUTES = 5;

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
            <li>First {free} mins are free</li>
            <li>Charges are based on per-minute rate thereafter</li>
            <li>Payment prompt sent through selected Mobile Money</li>
            <li>Receipt provided</li>
          </ul>
        </section>
      </div>

      <PaymentHistory rows={data?.history} />
    </div>
  );
}
