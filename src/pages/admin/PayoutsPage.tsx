import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import {
  destination,
  getPayouts,
  markPayoutSent,
  rejectPayout,
  type Payout,
  type PayoutList,
  type PayoutStatus,
} from '../../services/adminPayouts';
import { formatDay, MONEY_ACCOUNTS, ugx, type MoneyAccount } from '../../services/billing';
import './AdminDashboardPage.css';
import '../../features/billing/billing.css';

type Filter = PayoutStatus | 'all';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Waiting' },
  { value: 'completed', label: 'Sent' },
  { value: 'failed', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

const BADGE: Record<PayoutStatus, { cls: string; label: string }> = {
  pending: { cls: 'issued', label: 'Waiting' },
  completed: { cls: 'paid', label: 'Sent' },
  failed: { cls: 'cancelled', label: 'Rejected' },
};

type Action = { kind: 'sent' | 'reject'; payout: Payout };

/**
 * The administrator's Payouts page: interpreters ask to take their earnings out, the money is held in
 * their wallet, and an administrator sends it by mobile money outside the app and marks it sent here
 * (with the transaction reference), or rejects it so the money goes back to the interpreter.
 */
export function PayoutsPage() {
  const [filter, setFilter] = useState<Filter>('pending');
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: PayoutList; error?: string } | null>(
    null,
  );
  const [action, setAction] = useState<Action | null>(null);
  const [value, setValue] = useState('');
  const [sentFrom, setSentFrom] = useState<MoneyAccount>('airtel_merchant');
  const [charge, setCharge] = useState('0');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const key = `${filter}|${version}`;

  useEffect(() => {
    let cancelled = false;
    getPayouts(filter).then(
      (data) => !cancelled && setResult({ key, data }),
      (err) => !cancelled && setResult({ key, error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, filter]);

  const chargeAmount = Math.max(0, Math.round(Number(charge) || 0));
  const accountLabel = (id?: string) => MONEY_ACCOUNTS.find((a) => a.id === id)?.label ?? '';

  const loaded = result?.key === key ? result : null;
  const summary = loaded?.data?.summary;

  const open = (kind: Action['kind'], payout: Payout) => {
    setAction({ kind, payout });
    setValue('');
    // A bank payout usually goes from the bank; mobile money from the Airtel merchant account.
    setSentFrom(payout.method === 'bank' ? 'bank' : 'airtel_merchant');
    setCharge('0');
    setActionError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!action) return;
    setBusy(true);
    setActionError('');
    try {
      if (action.kind === 'sent')
        await markPayoutSent(action.payout.id, {
          sent_from: sentFrom,
          transfer_charge: chargeAmount,
          provider_ref: value.trim(),
        });
      else await rejectPayout(action.payout.id, value.trim());
      setAction(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="ad-page" style={{ width: '100%', maxWidth: '100%' }}>
      <header className="ad-title">
        <h1>Payouts</h1>
        <p>
          Interpreters&rsquo; requests to take their earnings out. Send the money by mobile money or
          bank transfer, then mark the request as sent, with the account it went from and any charge
          (the interpreter bears the charge).
        </p>
      </header>

      <section className="bl-card" aria-label="Payouts">
        {summary && (
          <p className="bl-muted" data-testid="payout-summary">
            {summary.pending_count === 0
              ? 'Nothing is waiting to be paid.'
              : `${summary.pending_count} waiting, ${ugx(summary.pending_amount)} to send.`}
          </p>
        )}
        <div className="bl-toolbar">
          <div className="bl-switch" role="group" aria-label="Status">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {!loaded ? (
          <p className="bl-muted">Loading payouts…</p>
        ) : loaded.error ? (
          <p className="bl-error" role="alert">
            {loaded.error}
          </p>
        ) : loaded.data!.results.length === 0 ? (
          <p className="bl-muted">
            {filter === 'pending' ? 'No payouts are waiting.' : 'No payouts to show.'}
          </p>
        ) : (
          <ul className="bl-list">
            {loaded.data!.results.map((payout) => (
              <li key={payout.id} className="bl-row bl-row--admin" data-testid="payout">
                <div>
                  <strong>{payout.interpreter_name}</strong>
                  <small>
                    {destination(payout)} · asked {formatDay(payout.requested_at)}
                    {payout.status === 'completed' &&
                      ` · sent ${formatDay(payout.settled_at)}` +
                        (payout.sent_from
                          ? ` from the ${accountLabel(payout.sent_from).toLowerCase()}`
                          : '') +
                        (payout.transfer_charge ? `, charge ${ugx(payout.transfer_charge)}` : '') +
                        (payout.provider_ref ? `, ref ${payout.provider_ref}` : '')}
                    {payout.status === 'failed' &&
                      ` · rejected${payout.failure_reason ? `: ${payout.failure_reason}` : ''}`}
                  </small>
                </div>
                <span className="bl-amount">{ugx(payout.amount)}</span>
                <span className={`bl-badge bl-badge--${BADGE[payout.status].cls}`}>
                  {BADGE[payout.status].label}
                </span>
                <div className="bl-row__actions">
                  {payout.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        className="bl-btn bl-btn--primary"
                        onClick={() => open('sent', payout)}
                      >
                        Mark sent
                      </button>
                      <button
                        type="button"
                        className="bl-btn bl-btn--danger-text"
                        onClick={() => open('reject', payout)}
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {action && (
          <Modal
            title={action.kind === 'sent' ? 'Mark payout sent' : 'Reject payout'}
            onClose={busy ? undefined : () => setAction(null)}
          >
            <form className="bl-dialog" onSubmit={submit}>
              <h2>{action.kind === 'sent' ? 'Mark payout sent' : 'Reject payout'}</h2>
              <p>
                {action.payout.interpreter_name} · {ugx(action.payout.amount)} ·{' '}
                {destination(action.payout)}
              </p>
              {action.kind === 'sent' && (
                <>
                  <fieldset className="bl-pay__to">
                    <legend>Sent from</legend>
                    {MONEY_ACCOUNTS.map((account) => (
                      <label key={account.id} className="bl-pay__check">
                        <input
                          type="radio"
                          name="sent-from"
                          value={account.id}
                          checked={sentFrom === account.id}
                          onChange={() => setSentFrom(account.id)}
                        />
                        {account.label}
                      </label>
                    ))}
                  </fieldset>
                  <label className="bl-form__field">
                    Transfer charge (UGX)
                    <input
                      type="number"
                      min={0}
                      max={action.payout.amount - 1}
                      value={charge}
                      onChange={(e) => setCharge(e.target.value)}
                    />
                    <small data-testid="payout-receives">
                      The interpreter receives{' '}
                      {ugx(Math.max(0, action.payout.amount - chargeAmount))}.
                    </small>
                  </label>
                </>
              )}
              <label className="bl-form__field">
                {action.kind === 'sent' ? 'Transaction reference (optional)' : 'Reason (optional)'}
                <input
                  value={value}
                  maxLength={action.kind === 'sent' ? 64 : 200}
                  onChange={(e) => setValue(e.target.value)}
                />
                <small>
                  {action.kind === 'sent'
                    ? 'The mobile money or bank transaction id, so the payment can be traced.'
                    : 'The interpreter is told the money is back in their wallet.'}
                </small>
              </label>
              {actionError && (
                <p className="bl-error" role="alert">
                  {actionError}
                </p>
              )}
              <div className="bl-dialog__buttons">
                <button type="button" className="bl-btn" onClick={() => setAction(null)}>
                  Back
                </button>
                <button
                  type="submit"
                  className={`bl-btn ${action.kind === 'reject' ? 'bl-btn--danger' : 'bl-btn--primary'}`}
                  disabled={busy}
                >
                  {busy ? 'Saving…' : action.kind === 'sent' ? 'Mark sent' : 'Reject payout'}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </section>
    </main>
  );
}
