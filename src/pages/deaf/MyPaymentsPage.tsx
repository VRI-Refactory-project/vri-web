import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleHelp, Info } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { HowItWorksDialog, PricingDialog } from '../../features/payments/InfoDialogs';
import { AddMoneyDialog, WithdrawDialog } from '../../features/payments/MoneyDialogs';
import { PaymentMethods } from '../../features/payments/PaymentMethods';
import { TotalSpentCard } from '../../features/payments/TotalSpentCard';
import { Transactions } from '../../features/payments/Transactions';
import { moneyRows, spendByDay } from '../../features/payments/walletRows';
import { WalletCard } from '../../features/payments/WalletCard';
import { describeError } from '../../services/api';
import { getPayments, type PaymentsData } from '../../services/payments';
import { getApiWallet, type ApiWallet } from '../../services/wallet';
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
  const [dialog, setDialog] = useState<'add' | 'withdraw' | 'how' | 'pricing' | null>(null);
  // "Top Up Wallet" on Home links here with ?topup=1: open the add-money window once the wallet loads.
  // Read once, then taken off the address so a reload does not open the window again.
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsTopUp = useRef(searchParams.get('topup') === '1');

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
    Promise.all([getPayments(), getApiWallet()]).then(
      ([payments, mine]) => {
        if (cancelled) return;
        setData(payments);
        setWallet(mine);
        if (wantsTopUp.current && mine?.payments_available) setDialog('add');
        wantsTopUp.current = false;
      },
      (err) => {
        if (!cancelled) setError(describeError(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (searchParams.has('topup')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const rows = useMemo(
    () =>
      data && wallet !== undefined
        ? moneyRows(wallet?.transactions ?? [], data.history)
        : undefined,
    [data, wallet],
  );

  const days = useMemo(() => spendByDay(wallet?.transactions ?? []), [wallet]);

  const { free_minutes, trial_calls_left, rate_per_minute } = data ?? DEFAULTS;
  const minimum = wallet?.minimum_to_start ?? 0;

  return (
    <div className="pay-page">
      <header className="pay-header">
        <div>
          <h1>My Payments</h1>
          <p>Manage your wallet, add money, track calls, and view your transaction history.</p>
        </div>
        <div className="pay-header-actions">
          <button type="button" className="pay-btn pay-btn--small" onClick={() => setDialog('how')}>
            <Info size={16} aria-hidden="true" /> How It Works
          </button>
          <button
            type="button"
            className="pay-btn pay-btn--small"
            onClick={() => setDialog('pricing')}
          >
            <CircleHelp size={16} aria-hidden="true" /> Pricing &amp; Rules
          </button>
        </div>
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
        <TotalSpentCard summary={data?.summary} rate={rate_per_minute} days={days} />

        <section className="pay-card pay-sessions" aria-labelledby="pay-sessions-title">
          <div className="pay-card-head">
            <h2 id="pay-sessions-title" className="pay-card-title">
              Completed Sessions
            </h2>
            <CheckCircle2 size={20} className="pay-sessions-icon" aria-hidden="true" />
          </div>
          <strong className="pay-big">{data ? data.summary.completed_sessions : '—'}</strong>
          <p className="pay-card-sub">All-time calls &amp; video sessions</p>
        </section>

        <PaymentMethods onChanged={() => void refresh()} />
      </div>

      <Transactions rows={rows} />

      {dialog === 'how' && (
        <HowItWorksDialog
          terms={{
            rate: rate_per_minute,
            minimum,
            freeMinutes: free_minutes,
            trialCallsLeft: trial_calls_left,
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'pricing' && (
        <PricingDialog
          terms={{
            rate: rate_per_minute,
            minimum,
            freeMinutes: free_minutes,
            trialCallsLeft: trial_calls_left,
          }}
          onClose={() => setDialog(null)}
        />
      )}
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
