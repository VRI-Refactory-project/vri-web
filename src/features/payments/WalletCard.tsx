import { useState } from 'react';
import { ArrowDownToLine, Clock, Info, Plus, Sparkles, TriangleAlert } from 'lucide-react';
import type { ApiWallet } from '../../services/wallet';
import { whole } from '../../services/wallet';

interface Props {
  /** undefined while loading; null when payments are not switched on yet. */
  wallet: ApiWallet | null | undefined;
  onAdd(): void;
  onWithdraw(): void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * How much of the money the person has added is still unspent, as a whole percent, or null when they
 * have not added any yet. It fills the bar under the minutes.
 */
function shareLeft(wallet: ApiWallet): number | null {
  const added = wallet.transactions
    .filter((e) => e.kind === 'topup' && e.status === 'completed')
    .reduce((sum, e) => sum + e.amount, 0);
  if (added <= 0) return null;
  return Math.round(Math.min(1, Math.max(0, wallet.available / added)) * 100);
}

/**
 * The Deaf user's wallet. The big number is minutes of calls, not money: a balance in shillings that
 * goes down looks like money being lost, while minutes read as time they can still use.
 */
export function WalletCard({ wallet, onAdd, onWithdraw }: Props) {
  const [minimumOpen, setMinimumOpen] = useState(false);
  const rate = wallet?.rate_per_minute ?? 0;
  const trialLeft = wallet?.trial_calls_left ?? 0;
  const freeMinutes = wallet?.free_minutes ?? 0;
  const minimum = wallet?.minimum_to_start ?? 0;
  const live = wallet?.payments_available ?? false;
  const low = !!wallet && trialLeft === 0 && wallet.available < minimum;
  const minutes = wallet ? (wallet.minutes_available ?? 0) : 0;
  const left = wallet ? shareLeft(wallet) : null;

  return (
    <section className="pay-card pay-wallet" aria-labelledby="pay-wallet-title">
      <div className="pay-wallet-top">
        <div className="pay-wallet-main">
          <h2 id="pay-wallet-title" className="pay-wallet-label">
            Minutes available
          </h2>
          <div className="pay-wallet-figure">
            <strong className="pay-wallet-amount">
              {wallet ? minutes.toLocaleString('en-US') : '—'}
              {wallet && (
                <span className="pay-wallet-unit"> {minutes === 1 ? 'minute' : 'minutes'}</span>
              )}
            </strong>
            {wallet && wallet.pending > 0 && (
              <span className="pay-wallet-hold">
                <Clock size={14} aria-hidden="true" /> {whole(wallet.pending, 'UGX')} pending
                withdrawal
              </span>
            )}
          </div>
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
      </div>

      {left !== null && (
        <div
          className="pay-meter"
          role="progressbar"
          aria-label="Share of the minutes you added that is left"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={left}
        >
          <span className="pay-meter-fill" style={{ width: `${left}%` }} />
        </div>
      )}

      {wallet && rate > 0 && (
        <p className="pay-wallet-facts">
          {left !== null && <span>{left}% of the minutes you added are left</span>}
          <span>{whole(rate, 'UGX')} / minute</span>
          {minimum > 0 && (
            <span>
              Requires min. {whole(minimum, 'UGX')} to start calls
              <button
                type="button"
                className="pay-info"
                aria-label="About the minimum to start a call"
                aria-expanded={minimumOpen}
                onClick={() => setMinimumOpen(!minimumOpen)}
              >
                <Info size={14} aria-hidden="true" />
              </button>
            </span>
          )}
        </p>
      )}
      {minimumOpen && wallet && rate > 0 && minimum > 0 && (
        <p className="pay-wallet-more">
          A call starts only when your wallet holds at least {Math.round(minimum / rate)} minutes (
          {whole(minimum, 'UGX')}). If your minutes run out during a call, the call ends, so you can
          add money during a call to keep talking. Emergency calls always work.
        </p>
      )}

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
