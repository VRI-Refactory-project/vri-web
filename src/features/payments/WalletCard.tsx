import { ArrowDownToLine, Plus, Sparkles, TriangleAlert } from 'lucide-react';
import type { ApiWallet } from '../../services/wallet';
import { whole } from '../../services/wallet';

interface Props {
  /** undefined while loading; null when payments are not switched on yet. */
  wallet: ApiWallet | null | undefined;
  onAdd(): void;
  onWithdraw(): void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The Deaf user's wallet: what is in it, what it pays for, and the two things they can do with it. */
export function WalletCard({ wallet, onAdd, onWithdraw }: Props) {
  const rate = wallet?.rate_per_minute ?? 0;
  const trialLeft = wallet?.trial_calls_left ?? 0;
  const freeMinutes = wallet?.free_minutes ?? 0;
  const minimum = wallet?.minimum_to_start ?? 0;
  const live = wallet?.payments_available ?? false;
  const low = !!wallet && trialLeft === 0 && wallet.available < minimum;

  return (
    <section className="pay-card pay-wallet" aria-labelledby="pay-wallet-title">
      <div className="pay-wallet-main">
        <h2 id="pay-wallet-title" className="pay-wallet-label">
          Wallet balance
        </h2>
        <strong className="pay-wallet-amount">
          {wallet ? whole(wallet.available, 'UGX') : '—'}
        </strong>
        {wallet && rate > 0 && (
          <p className="pay-wallet-sub">
            About {plural(wallet.minutes_available ?? 0, 'minute')} of calls at {whole(rate, 'UGX')}{' '}
            a minute
          </p>
        )}
        {wallet && wallet.pending > 0 && (
          <p className="pay-wallet-hold">
            {whole(wallet.pending, 'UGX')} is waiting for your withdrawal
          </p>
        )}
      </div>

      <div className="pay-wallet-actions">
        <button
          type="button"
          className="pay-btn pay-btn--primary"
          disabled={!wallet || !live}
          onClick={onAdd}
        >
          <Plus size={16} aria-hidden="true" /> Add money
        </button>
        <button
          type="button"
          className="pay-btn"
          disabled={!wallet || !live || wallet.available <= 0}
          onClick={onWithdraw}
        >
          <ArrowDownToLine size={16} aria-hidden="true" /> Withdraw
        </button>
      </div>

      <div className="pay-wallet-notes">
        {wallet === null && (
          <p className="pay-wallet-note" role="status">
            Adding money is not available yet.
          </p>
        )}
        {wallet && !live && (
          <p className="pay-wallet-note" role="status">
            Adding money is not available yet.
          </p>
        )}
        {trialLeft > 0 && (
          <p className="pay-wallet-note pay-wallet-note--trial">
            <Sparkles size={16} aria-hidden="true" />
            {plural(trialLeft, 'free trial call')} left. Each starts with {freeMinutes} free
            minutes.
          </p>
        )}
        {low && (
          <p className="pay-wallet-note pay-wallet-note--warn" role="status">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              You need at least {whole(minimum, 'UGX')} ({Math.round(minimum / rate)} minutes) to
              start a call. Add money to make a call. Emergency calls always work.
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
