import { useState, type FormEvent } from 'react';
import { Landmark } from 'lucide-react';
import { describeError } from '../../../services/api';
import { bankSummary, saveBankAccount, type BankAccount } from '../../../services/wallet';
import './wallet.css';

const EMPTY: BankAccount = { bank_name: '', account_name: '', account_number: '', branch: '' };

const FIELDS: {
  key: keyof BankAccount;
  label: string;
  required: boolean;
  inputMode?: 'numeric';
}[] = [
  { key: 'bank_name', label: 'Bank', required: true },
  { key: 'account_name', label: 'Account name', required: true },
  { key: 'account_number', label: 'Account number', required: true, inputMode: 'numeric' },
  { key: 'branch', label: 'Branch (optional)', required: false },
];

/** The interpreter's bank details for payouts sent to a bank account instead of mobile money. */
export function BankDetailsCard({
  account,
  onSaved,
}: {
  /** null: none saved yet; undefined: still loading. */
  account: BankAccount | null | undefined;
  onSaved(account: BankAccount): void;
}) {
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError('');
    try {
      onSaved(await saveBankAccount(editing));
      setEditing(null);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="iw-bank" aria-labelledby="iw-bank-title">
      <div className="iw-payout">
        <span className="iw-payout-icon">
          <Landmark size={20} aria-hidden="true" />
        </span>
        <div className="iw-payout-text">
          <span className="iw-payout-title">
            <strong id="iw-bank-title">Bank details for payouts</strong>
          </span>
          <span data-testid="iw-bank-summary">
            {account === undefined
              ? 'Loading…'
              : account
                ? bankSummary(account)
                : 'None yet. Add them to be paid to a bank account.'}
          </span>
        </div>
        {account !== undefined && !editing && (
          <button
            type="button"
            className="iw-button iw-bank-edit"
            onClick={() => {
              setEditing(account ?? EMPTY);
              setError('');
            }}
          >
            {account ? 'Change' : 'Add bank details'}
          </button>
        )}
      </div>

      {editing && (
        <form className="iw-bank-form" onSubmit={(e) => void save(e)}>
          {FIELDS.map((field) => (
            <label key={field.key}>
              {field.label}
              <input
                required={field.required}
                inputMode={field.inputMode}
                value={editing[field.key]}
                disabled={busy}
                onChange={(e) => setEditing({ ...editing, [field.key]: e.target.value })}
              />
            </label>
          ))}
          {error && (
            <p className="mf-error" role="alert">
              {error}
            </p>
          )}
          <div className="iw-bank-buttons">
            <button type="button" className="iw-button" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" className="iw-button iw-button--primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save bank details'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
