import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CheckCircle2, Smartphone, X, XCircle } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import { METHOD_LABEL } from '../../services/payments';
import {
  getTopUp,
  NETWORKS,
  requestPayout,
  startTopUp,
  whole,
  type ApiWallet,
  type Network,
} from '../../services/wallet';

const QUICK = [10000, 20000, 50000];
/** How often we ask whether the person has approved on their phone, and how long we keep asking. */
const POLL_MS = 3000;
const GIVE_UP_AFTER = 40; // about two minutes

interface Frame {
  title: string;
  step?: string;
  onClose(): void;
  children: ReactNode;
}

function Frame({ title, step, onClose, children }: Frame) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="pay-dialog">
        <div className="pay-dialog-head">
          <div>
            {step && <span className="pay-dialog-step">{step}</span>}
            <h2>{title}</h2>
          </div>
          <button type="button" className="pay-dialog-x" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </Modal>
  );
}

function NetworkChoice({
  value,
  onChange,
  disabled,
}: {
  value: Network;
  onChange(n: Network): void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="pay-choice" disabled={disabled}>
      <legend>Network</legend>
      {NETWORKS.map((n) => (
        <label
          key={n.id}
          className={`pay-choice-item${value === n.id ? ' pay-choice-item--on' : ''}`}
        >
          <input
            type="radio"
            name="network"
            value={n.id}
            checked={value === n.id}
            onChange={() => onChange(n.id)}
          />
          <img
            src={n.id === 'MTN' ? '/payments/mtn-money.webp' : '/payments/airtel-money.jpg'}
            alt=""
          />
          {METHOD_LABEL[n.id]}
        </label>
      ))}
    </fieldset>
  );
}

const digits = (v: string) => Number(v.replace(/[^\d]/g, ''));

interface FormState {
  amount: string;
  network: Network;
  phone: string;
}

function MoneyForm({
  state,
  setState,
  min,
  max,
  rate,
  error,
  children,
  submitLabel,
  onSubmit,
}: {
  state: FormState;
  setState(next: FormState): void;
  min: number;
  max?: number;
  rate: number;
  error: string;
  children?: ReactNode;
  submitLabel: string;
  onSubmit(): void;
}) {
  const amount = digits(state.amount);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form className="pay-dialog-form" onSubmit={submit} noValidate>
      {children}
      <label htmlFor="pay-amount">Amount (UGX)</label>
      <input
        id="pay-amount"
        inputMode="numeric"
        autoComplete="off"
        value={state.amount ? amount.toLocaleString('en-US') : ''}
        onChange={(e) => setState({ ...state, amount: e.target.value.replace(/[^\d]/g, '') })}
      />
      <p className="pay-dialog-hint">
        {amount >= min && rate > 0
          ? `That is about ${Math.floor(amount / rate)} minutes of calls.`
          : `The smallest amount is ${whole(min, 'UGX')}.`}
        {max !== undefined && amount > max ? ` The most is ${whole(max, 'UGX')}.` : ''}
      </p>
      <NetworkChoice
        value={state.network}
        onChange={(network) => setState({ ...state, network })}
      />
      <label htmlFor="pay-phone">Mobile money number</label>
      <input
        id="pay-phone"
        inputMode="tel"
        autoComplete="tel"
        placeholder="Leave empty to use the number on your account"
        value={state.phone}
        onChange={(e) => setState({ ...state, phone: e.target.value.replace(/[^\d+\s]/g, '') })}
      />
      {error && (
        <p className="pay-form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="pay-btn pay-btn--primary pay-dialog-main">
        {submitLabel}
      </button>
    </form>
  );
}

function Summary({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="pay-summary">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const phoneText = (phone: string) => phone.trim() || 'The number on your account';

// --- Add money ---

type AddStep = 'form' | 'check' | 'waiting' | 'done' | 'failed';

interface AddProps {
  wallet: ApiWallet;
  onClose(): void;
  /** Called once money has arrived (or the dialog closes after a try), so the page shows it. */
  onChanged(): void;
  pollMs?: number;
}

export function AddMoneyDialog({ wallet, onClose, onChanged, pollMs = POLL_MS }: AddProps) {
  const [step, setStep] = useState<AddStep>('form');
  const [state, setState] = useState<FormState>({ amount: '20000', network: 'MTN', phone: '' });
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [newBalance, setNewBalance] = useState<number | null>(null);
  const rate = wallet.rate_per_minute ?? 0;
  const amount = digits(state.amount);
  const working = useRef(false);

  const check = () => {
    if (amount < 1000) {
      setError('The smallest amount is UGX 1,000.');
      return;
    }
    setError('');
    setStep('check');
  };

  const pay = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    try {
      const entry = await startTopUp({ amount, network: state.network, phone: state.phone });
      if (entry.redirect_url) {
        // Pesapal: the person pays on its page, then comes back to My Payments.
        window.location.assign(entry.redirect_url);
        return;
      }
      setReference(entry.reference);
      if (entry.status === 'failed') {
        setReason(entry.failure_reason);
        setStep('failed');
      } else {
        setStep('waiting');
      }
    } catch (err) {
      setError(describeError(err));
      setStep('form');
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  // While we wait, ask now and then whether the person has approved on their phone.
  useEffect(() => {
    if (step !== 'waiting') return;
    let cancelled = false;
    let tries = 0;
    const timer = window.setInterval(async () => {
      tries += 1;
      try {
        const entry = await getTopUp(reference);
        if (cancelled) return;
        if (entry.status === 'completed') {
          window.clearInterval(timer);
          setNewBalance(wallet.available + amount);
          setStep('done');
          onChanged();
        } else if (entry.status === 'failed') {
          window.clearInterval(timer);
          setReason(entry.failure_reason);
          setStep('failed');
        }
      } catch {
        // A bad moment on the network: the next try will do.
      }
      if (tries >= GIVE_UP_AFTER && !cancelled) {
        window.clearInterval(timer);
        setReason(
          'We did not hear back from your phone. If money was taken, it will show here soon.',
        );
        setStep('failed');
      }
    }, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [step, reference, pollMs, wallet.available, amount, onChanged]);

  const close = () => {
    if (step === 'waiting' || step === 'failed') onChanged();
    onClose();
  };

  if (step === 'form') {
    return (
      <Frame title="How much do you want to add?" step="Step 1 of 3" onClose={close}>
        <div className="pay-quick" role="group" aria-label="Quick amounts">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              className={`pay-quick-btn${amount === q ? ' pay-quick-btn--on' : ''}`}
              aria-pressed={amount === q}
              onClick={() => setState({ ...state, amount: String(q) })}
            >
              {whole(q, 'UGX')}
            </button>
          ))}
        </div>
        <MoneyForm
          state={state}
          setState={setState}
          min={1000}
          rate={rate}
          error={error}
          submitLabel="Continue"
          onSubmit={check}
        />
      </Frame>
    );
  }

  if (step === 'check') {
    return (
      <Frame title="Check and pay" step="Step 2 of 3" onClose={close}>
        <Summary
          rows={[
            ['Amount', whole(amount, 'UGX')],
            ['Network', METHOD_LABEL[state.network]],
            ['Number', phoneText(state.phone)],
          ]}
        />
        <p className="pay-dialog-hint">The money goes into your SignConnect wallet.</p>
        {error && (
          <p className="pay-form-error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="pay-btn pay-btn--primary pay-dialog-main"
          disabled={busy}
          onClick={() => void pay()}
        >
          {busy ? 'Starting…' : `Pay ${whole(amount, 'UGX')}`}
        </button>
        <button type="button" className="pay-btn pay-dialog-second" onClick={() => setStep('form')}>
          Back
        </button>
      </Frame>
    );
  }

  if (step === 'waiting') {
    return (
      <Frame title="Approve on your phone" step="Step 3 of 3" onClose={close}>
        <div className="pay-dialog-state" role="status">
          <Smartphone size={48} aria-hidden="true" />
          <p className="pay-dialog-big">Check your phone and approve the payment with your PIN.</p>
          <p>We are waiting for your approval…</p>
          <p className="pay-dialog-hint">
            SignConnect never asks for your PIN. You type it on your phone only.
          </p>
        </div>
        <button type="button" className="pay-btn pay-dialog-second" onClick={close}>
          Cancel
        </button>
      </Frame>
    );
  }

  if (step === 'done') {
    return (
      <Frame title="Money added" onClose={close}>
        <div className="pay-dialog-state pay-dialog-state--ok" role="status">
          <CheckCircle2 size={48} aria-hidden="true" />
          <p className="pay-dialog-big">{whole(amount, 'UGX')} added.</p>
          {newBalance !== null && <p>Your new balance is {whole(newBalance, 'UGX')}.</p>}
        </div>
        <button type="button" className="pay-btn pay-btn--primary pay-dialog-main" onClick={close}>
          Done
        </button>
      </Frame>
    );
  }

  return (
    <Frame title="Payment not completed" onClose={close}>
      <div className="pay-dialog-state pay-dialog-state--bad" role="alert">
        <XCircle size={48} aria-hidden="true" />
        <p className="pay-dialog-big">{reason || 'The payment was not approved.'}</p>
      </div>
      <button
        type="button"
        className="pay-btn pay-btn--primary pay-dialog-main"
        onClick={() => setStep('form')}
      >
        Try again
      </button>
      <button type="button" className="pay-btn pay-dialog-second" onClick={close}>
        Close
      </button>
    </Frame>
  );
}

// --- Withdraw ---

type WithdrawStep = 'form' | 'check' | 'done';

interface WithdrawProps {
  wallet: ApiWallet;
  onClose(): void;
  onChanged(): void;
}

export function WithdrawDialog({ wallet, onClose, onChanged }: WithdrawProps) {
  const [step, setStep] = useState<WithdrawStep>('form');
  const [state, setState] = useState<FormState>({ amount: '', network: 'MTN', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const amount = digits(state.amount);
  const max = wallet.available;

  const check = () => {
    if (amount < 1000) setError('The smallest amount is UGX 1,000.');
    else if (amount > max) setError(`You can take out up to ${whole(max, 'UGX')}.`);
    else {
      setError('');
      setStep('check');
    }
  };

  const send = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    try {
      await requestPayout({ amount, network: state.network, phone: state.phone });
      setStep('done');
      onChanged();
    } catch (err) {
      setError(describeError(err));
      setStep('form');
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  if (step === 'form') {
    return (
      <Frame title="How much do you want to take out?" step="Step 1 of 3" onClose={onClose}>
        <p className="pay-dialog-hint">You can withdraw up to {whole(max, 'UGX')}.</p>
        <MoneyForm
          state={state}
          setState={setState}
          min={1000}
          max={max}
          rate={wallet.rate_per_minute ?? 0}
          error={error}
          submitLabel="Continue"
          onSubmit={check}
        >
          <button
            type="button"
            className="pay-btn pay-dialog-all"
            onClick={() => setState({ ...state, amount: String(max) })}
          >
            Withdraw everything
          </button>
        </MoneyForm>
      </Frame>
    );
  }

  if (step === 'check') {
    return (
      <Frame title="Check your request" step="Step 2 of 3" onClose={onClose}>
        <Summary
          rows={[
            ['Amount', whole(amount, 'UGX')],
            ['Network', METHOD_LABEL[state.network]],
            ['Number', phoneText(state.phone)],
          ]}
        />
        <p className="pay-dialog-hint">
          An administrator sends your money. It stays on hold until then.
        </p>
        <button
          type="button"
          className="pay-btn pay-btn--primary pay-dialog-main"
          disabled={busy}
          onClick={() => void send()}
        >
          {busy ? 'Sending…' : 'Request withdrawal'}
        </button>
        <button type="button" className="pay-btn pay-dialog-second" onClick={() => setStep('form')}>
          Back
        </button>
      </Frame>
    );
  }

  return (
    <Frame title="Withdrawal requested" step="Step 3 of 3" onClose={onClose}>
      <div className="pay-dialog-state pay-dialog-state--ok" role="status">
        <CheckCircle2 size={48} aria-hidden="true" />
        <p className="pay-dialog-big">{whole(amount, 'UGX')} is on hold until it is sent.</p>
        <p>You can follow it in your transactions.</p>
      </div>
      <button type="button" className="pay-btn pay-btn--primary pay-dialog-main" onClick={onClose}>
        Done
      </button>
    </Frame>
  );
}
