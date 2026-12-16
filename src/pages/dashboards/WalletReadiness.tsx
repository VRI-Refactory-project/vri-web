import { CheckCircle2, Plus, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { type ApiWallet, whole } from '../../services/wallet';

/**
 * "Wallet & call readiness": the balance in UGX and in call minutes, whether a call can start now,
 * and a Top Up button. Shown only while payments are live (the page passes nothing otherwise).
 */
export function WalletReadiness({ wallet }: { wallet: ApiWallet }) {
  const navigate = useNavigate();
  const symbol = wallet.currency || 'UGX';
  const minimum = wallet.minimum_to_start ?? 0;
  const ready = wallet.available >= minimum;
  const trial = wallet.trial_calls_left ?? 0;

  let state = { text: 'Top up to start calls', className: 'dh-ready--low' };
  if (ready) state = { text: 'Ready for Calls', className: 'dh-ready--ok' };
  else if (trial > 0) {
    state = {
      text: `${trial} free trial ${trial === 1 ? 'call' : 'calls'} left`,
      className: 'dh-ready--ok',
    };
  }

  return (
    <section className="dh-wallet" aria-label="Wallet and call readiness">
      <div className="dh-wallet-text">
        <span className="dh-wallet-label">
          <Wallet size={14} aria-hidden="true" /> Wallet &amp; call readiness
        </span>
        <p className="dh-wallet-balance">
          Wallet Balance: <strong>{whole(wallet.available, symbol)}</strong>
          {wallet.minutes_available !== undefined && (
            <span className="dh-wallet-mins">
              ({wallet.minutes_available.toLocaleString('en-US')} mins remaining)
            </span>
          )}
          <span className={`dh-ready ${state.className}`}>
            {ready && <CheckCircle2 size={13} aria-hidden="true" />}
            {state.text}
          </span>
        </p>
        {minimum > 0 && (
          <span className="dh-wallet-min">Minimum required: {whole(minimum, symbol)}</span>
        )}
      </div>
      <button
        type="button"
        className="dh-topup"
        onClick={() => navigate('/dashboard/deaf/payments')}
      >
        <Plus size={16} aria-hidden="true" /> Top Up Wallet
      </button>
    </section>
  );
}
