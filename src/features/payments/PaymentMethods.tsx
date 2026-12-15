import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { describeError } from '../../services/api';
import {
  addMethod,
  editMethod,
  listMethods,
  METHOD_LABEL,
  removeMethod,
  selectMethod,
  type PaymentMethod,
} from '../../services/payments';
import { NETWORKS, type Network } from '../../services/wallet';

/** A plain coloured tile with the network's name, so the list is easy to tell apart at a glance. */
/** The network's logo. If the picture is missing the tile falls back to the network's name. */
const LOGO: Record<Network, string> = {
  MTN: '/payments/mtn-money.webp',
  AIRTEL: '/payments/airtel-money.jpg',
};

function Tile({ network }: { network: Network }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`pay-tile pay-tile--${network.toLowerCase()}`} aria-hidden="true">
      {broken ? (
        network === 'MTN' ? (
          'MTN'
        ) : (
          'Airtel'
        )
      ) : (
        <img src={LOGO[network]} alt="" onError={() => setBroken(true)} />
      )}
    </span>
  );
}

interface FormProps {
  /** Present when editing: the number is then optional, because leaving it blank keeps it. */
  method?: PaymentMethod;
  busy: boolean;
  error: string;
  onSubmit(network: Network, phone: string): void;
  onCancel(): void;
  onRemove?(): void;
}

function MethodForm({ method, busy, error, onSubmit, onCancel, onRemove }: FormProps) {
  const id = useId();
  const first = useRef<HTMLSelectElement>(null);
  const [network, setNetwork] = useState<Network>(method?.network ?? 'MTN');
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => first.current?.focus(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!method && !phone.trim()) {
      setProblem('Enter the mobile money number.');
      return;
    }
    setProblem('');
    onSubmit(network, phone.trim());
  };

  const shown = problem || error;

  return (
    <form className="pay-form" onSubmit={submit} noValidate>
      <div className="pay-form-fields">
        <div>
          <label htmlFor={`${id}-network`}>Network</label>
          <select
            id={`${id}-network`}
            ref={first}
            value={network}
            disabled={busy}
            onChange={(e) => setNetwork(e.target.value as Network)}
          >
            {NETWORKS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-phone`}>
            {method ? 'New number (optional)' : 'Mobile money number'}
          </label>
          <input
            id={`${id}-phone`}
            inputMode="tel"
            autoComplete="tel"
            placeholder={method ? `Now ${method.phone_masked}` : '0771 234 567'}
            value={phone}
            disabled={busy}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s]/g, ''))}
          />
        </div>
      </div>
      {shown && (
        <p className="pay-form-error" role="alert">
          {shown}
        </p>
      )}
      <div className="pay-form-actions">
        <button type="submit" className="pay-btn pay-btn--primary" disabled={busy}>
          {method ? 'Save changes' : 'Save number'}
        </button>
        <button type="button" className="pay-btn" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        {method && onRemove && (
          <button
            type="button"
            className="pay-btn pay-btn--danger"
            disabled={busy}
            onClick={() => (confirmRemove ? onRemove() : setConfirmRemove(true))}
          >
            {confirmRemove ? 'Yes, remove it' : 'Remove'}
          </button>
        )}
      </div>
    </form>
  );
}

/** The numbers the person pays from. One is selected; the payment prompt goes to that one. */
export function PaymentMethods({ onChanged }: { onChanged?: () => void }) {
  // undefined while loading
  const [methods, setMethods] = useState<PaymentMethod[] | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  // 'new', the id being edited, or nothing
  const [open, setOpen] = useState<'new' | number | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  // A ref as well, because a second press can arrive before React has shown the first.
  const working = useRef(false);

  const reload = useCallback(async () => {
    try {
      setMethods(await listMethods());
      setLoadError('');
    } catch (err) {
      setLoadError(describeError(err));
      setMethods((now) => now ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listMethods().then(
      (list) => {
        if (!cancelled) setMethods(list);
      },
      (err) => {
        if (cancelled) return;
        setLoadError(describeError(err));
        setMethods([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  /** Runs one change, blocks a second press meanwhile, then shows the list as the server has it. */
  const run = async (change: () => Promise<unknown>, done?: () => void) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setFormError('');
    try {
      await change();
      done?.();
      await reload();
      onChanged?.();
    } catch (err) {
      setFormError(describeError(err));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const close = () => {
    setOpen(null);
    setFormError('');
  };

  return (
    <section className="pay-card pay-methods" aria-labelledby="pay-methods-title">
      <div className="pay-card-head">
        <div>
          <h2 id="pay-methods-title" className="pay-card-title">
            Payment Methods
          </h2>
          <p className="pay-card-sub">Default payment method</p>
        </div>
        {open !== 'new' && (
          <button
            type="button"
            className="pay-link"
            onClick={() => {
              setOpen('new');
              setFormError('');
            }}
          >
            <Plus size={16} aria-hidden="true" /> Add Method
          </button>
        )}
      </div>

      {loadError && (
        <p className="pay-form-error" role="alert">
          {loadError}
        </p>
      )}
      {methods === undefined && <p className="pay-empty">Loading…</p>}
      {methods?.length === 0 && open !== 'new' && !loadError && (
        <p className="pay-empty">
          No numbers saved yet. Add one to add money or withdraw with Mobile Money.
        </p>
      )}

      <ul
        className="pay-method-list"
        role="radiogroup"
        aria-label="Number for wallet top-ups and withdrawals"
      >
        {methods?.map((m) => (
          <li key={m.id} className="pay-method">
            <div className="pay-method-row">
              <Tile network={m.network} />
              <div className="pay-method-text">
                <strong>{METHOD_LABEL[m.network]}</strong>
                <span>{m.phone_masked}</span>
              </div>
              <button
                type="button"
                role="radio"
                aria-checked={m.is_selected}
                aria-label={`${METHOD_LABEL[m.network]} ${m.phone_masked}`}
                className={`pay-pill${m.is_selected ? ' pay-pill--on' : ''}`}
                disabled={busy}
                onClick={() => !m.is_selected && void run(() => selectMethod(m.id))}
              >
                {m.is_selected ? (
                  'Default'
                ) : (
                  <>
                    <span className="pay-pill-dot" aria-hidden="true" />
                    <span className="pay-sr">Make default</span>
                  </>
                )}
              </button>
              <button
                type="button"
                className="pay-edit"
                aria-label={`Edit ${METHOD_LABEL[m.network]} ${m.phone_masked}`}
                aria-expanded={open === m.id}
                onClick={() => {
                  setOpen(open === m.id ? null : m.id);
                  setFormError('');
                }}
              >
                Edit
              </button>
            </div>
            {open === m.id && (
              <MethodForm
                method={m}
                busy={busy}
                error={formError}
                onCancel={close}
                onSubmit={(network, phone) =>
                  void run(
                    () =>
                      editMethod(m.id, {
                        ...(network !== m.network ? { network } : {}),
                        ...(phone ? { phone } : {}),
                      }),
                    close,
                  )
                }
                onRemove={() => void run(() => removeMethod(m.id), close)}
              />
            )}
          </li>
        ))}
      </ul>

      {open === 'new' && (
        <MethodForm
          busy={busy}
          error={formError}
          onCancel={close}
          onSubmit={(network, phone) => void run(() => addMethod(network, phone), close)}
        />
      )}
    </section>
  );
}
