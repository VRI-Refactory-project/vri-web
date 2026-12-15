import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard } from 'lucide-react';
import { AddMoneyDialog, WithdrawDialog } from '../../features/payments/MoneyDialogs';
import { PaymentMethods } from '../../features/payments/PaymentMethods';
import { SpendingOverview } from '../../features/payments/SpendingOverview';
import { Transactions } from '../../features/payments/Transactions';
import { moneyRows } from '../../features/payments/walletRows';
import { WalletCard } from '../../features/payments/WalletCard';
import { describeError } from '../../services/api';
import { getPayments, type PaymentsData } from '../../services/payments';
import { getApiWallet, getTopUp, whole, type ApiWallet } from '../../services/wallet';
import '../../features/payments/payments.css';

/** Shown while loading; the real numbers come from the server. */
const DEFAULTS = { free_minutes: 10, trial_calls_left: 5, rate_per_minute: 400 };

/** The Deaf user's payments: their wallet, the money that moved, and how billing works. */
export function MyPaymentsPage() {
  // undefined while loading
  const [data, setData] = useState<PaymentsData | undefined>(undefined);
  // undefined while loading, null when payments are not switched on yet
  const [wallet, setWallet] = useState<ApiWallet | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'add' | 'withdraw' | null>(null);

  /** Load the page's figures again (after money was added or a withdrawal was asked for). */
  const refresh = useCallback(async () => {
    try {
      const [payments, mine] = await Promise.all([getPayments(), getApiWallet()]);
      setData(payments);
      setWallet(mine);
      setError('');
    } catch (err) {
      setError(describeError(err));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Back from the payment page: have the server check that top-up before we read the wallet.
    const returned = new URLSearchParams(window.location.search).get('OrderMerchantReference');
    const checked = returned ? getTopUp(returned).catch(() => null) : Promise.resolve(null);
    const load = checked.then(() => Promise.all([getPayments(), getApiWallet()]));
    load.then(
      ([payments, mine]) => {
        if (cancelled) return;
        setData(payments);
        setWallet(mine);
      },
      (err) => {
        if (!cancelled) setError(describeError(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(
    () =>
      data && wallet !== undefined
        ? moneyRows(wallet?.transactions ?? [], data.history)
        : undefined,
    [data, wallet],
  );

  const { free_minutes, trial_calls_left, rate_per_minute } = data ?? DEFAULTS;
  const minimum = wallet?.minimum_to_start ?? 0;

  return (
    <div className="pay-page">
      <header className="pay-header">
        <h1>My Payments</h1>
        <p>Add money to your wallet, pay for calls, and see where your money went.</p>
      </header>

      {error && (
        <p className="pay-notice" role="alert">
          {error}
        </p>
      )}

      <WalletCard
        wallet={wallet}
        onAdd={() => setDialog('add')}
        onWithdraw={() => setDialog('withdraw')}
      />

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
        <PaymentMethods onChanged={() => void refresh()} />

        <section className="pay-card pay-billing" aria-labelledby="pay-billing-title">
          <h2 id="pay-billing-title">How It Works</h2>
          <ul>
            <li>Add money to your wallet with MTN or Airtel</li>
            <li>
              Calls cost {whole(rate_per_minute, 'UGX')} a minute, rounded up to the next minute
            </li>
            <li>
              {trial_calls_left > 0
                ? `You have ${trial_calls_left} free trial ${trial_calls_left === 1 ? 'call' : 'calls'} left, each starting with ${free_minutes} free minutes`
                : 'Your free trial calls are used up'}
            </li>
            <li>
              You need {whole(minimum || 15 * rate_per_minute, 'UGX')} in your wallet to start a
              call. The call ends if the money runs out, so top up during a call to keep talking
            </li>
            <li>Unused money can be withdrawn</li>
          </ul>
        </section>
      </div>

      <Transactions rows={rows} />

      {dialog === 'add' && wallet && (
        <AddMoneyDialog
          wallet={wallet}
          onClose={() => setDialog(null)}
          onChanged={() => void refresh()}
        />
      )}
      {dialog === 'withdraw' && wallet && (
        <WithdrawDialog
          wallet={wallet}
          onClose={() => setDialog(null)}
          onChanged={() => void refresh()}
        />
      )}
    </div>
  );
}
