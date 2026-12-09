import { AlertTriangle, Download, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { OneOffPanel } from '../../features/billing/OneOffPanel';
import { OverviewPanel } from '../../features/billing/OverviewPanel';
import { PoolPanel } from '../../features/billing/PoolPanel';
import { describeError } from '../../services/api';
import {
  addWhtCertificate,
  cancelInvoice,
  createPlan,
  downloadPdf,
  formatDay,
  getAllInvoices,
  getAllPlans,
  getCompanyDetails,
  invoicePdfPath,
  markInvoicePaid,
  MONEY_ACCOUNTS,
  recordInvoiceFdn,
  ugx,
  updatePlan,
  type CompanyDetails,
  type Invoice,
  type MoneyAccount,
  type Plan,
} from '../../services/billing';
import './AdminDashboardPage.css';
import '../../features/billing/billing.css';

type Tab = 'invoices' | 'bookings' | 'plans' | 'pool' | 'overview';

const TABS: { value: Tab; label: string }[] = [
  { value: 'invoices', label: 'Invoices' },
  { value: 'bookings', label: 'Bookings' },
  { value: 'plans', label: 'Plans' },
  { value: 'pool', label: 'Pool' },
  { value: 'overview', label: 'Overview' },
];

/**
 * The SignConnect administrator's Billing page (institution billing, batch 1): every institution's
 * invoices (mark paid with the bank reference, record the EFRIS number, cancel, download) and the price
 * plans. Warns while SignConnect's TIN or bank details are still placeholders.
 */
export function AdminBillingPage() {
  const [tab, setTab] = useState<Tab>('invoices');
  const [company, setCompany] = useState<CompanyDetails | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCompanyDetails().then(
      (data) => !cancelled && setCompany(data),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="ad-page" style={{ width: '100%', maxWidth: '100%' }}>
      <header className="ad-title">
        <h1>Billing</h1>
        <p>Institution invoices, price plans, the money SignConnect holds, and an overview.</p>
      </header>

      {company?.placeholder && (
        <p className="bl-banner" role="note">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>
            <strong>
              Set SignConnect&rsquo;s TIN, bank and Airtel merchant details before sending real
              invoices.
            </strong>{' '}
            Still placeholders: {company.missing.join(', ')}. Until then invoices show placeholder
            values for these.
          </span>
        </p>
      )}

      <div className="bl-tabs" role="tablist" aria-label="Billing">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className="bl-tab"
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'invoices' && <InvoicesPanel whtPercent={company?.wht_percent ?? 6} />}
      {tab === 'bookings' && <OneOffPanel />}
      {tab === 'plans' && <PlansPanel />}
      {tab === 'pool' && <PoolPanel />}
      {tab === 'overview' && <OverviewPanel />}
    </main>
  );
}

// --- Invoices ----------------------------------------------------------------------------------

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'issued', label: 'Issued' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'wht_due', label: 'WHT certificate due' },
];

type InvoiceAction = { kind: 'paid' | 'fdn' | 'cancel' | 'wht'; invoice: Invoice };
type TextAction = { kind: 'fdn' | 'cancel' | 'wht'; invoice: Invoice };

const ACTION_TEXT = {
  fdn: {
    title: 'Record EFRIS number',
    field: 'EFRIS Fiscal Document Number (FDN)',
    hint: 'From the matching invoice issued on URA’s EFRIS portal.',
    submit: 'Save',
  },
  cancel: {
    title: 'Cancel invoice',
    field: 'Reason',
    hint: 'Why it is cancelled. The invoice is kept, marked cancelled.',
    submit: 'Cancel invoice',
  },
  wht: {
    title: 'Add WHT certificate',
    field: 'WHT certificate number',
    hint: 'From the withholding tax certificate the institution sent.',
    submit: 'Save',
  },
};

/** The withholding tax an institution may deduct, rounded to the shilling. */
const whtFor = (total: number, percent: number) => Math.round((total * percent) / 100);

function InvoicesPanel({ whtPercent }: { whtPercent: number }) {
  const [status, setStatus] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    invoices?: Invoice[];
    error?: string;
  } | null>(null);
  const [action, setAction] = useState<InvoiceAction | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const key = `${status}|${search}|${version}`;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let cancelled = false;
    getAllInvoices(status, search).then(
      (invoices) => !cancelled && setResult({ key, invoices }),
      (err) => !cancelled && setResult({ key, error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, status, search]);

  const loaded = result?.key === key ? result : null;

  const open = (kind: InvoiceAction['kind'], invoice: Invoice) => {
    setAction({ kind, invoice });
    setValue(kind === 'fdn' ? invoice.efris_fdn : '');
    setActionError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!action) return;
    setBusy(true);
    setActionError('');
    try {
      const { kind, invoice } = action;
      if (kind === 'fdn') await recordInvoiceFdn(invoice.id, value);
      else if (kind === 'wht') await addWhtCertificate(invoice.id, value);
      else await cancelInvoice(invoice.id, value);
      setAction(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bl-card" aria-label="Invoices">
      <div className="bl-toolbar">
        <label className="bl-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search by invoice number or institution"
            aria-label="Search invoices"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
        <div className="bl-switch" role="group" aria-label="Status">
          {STATUS_FILTERS.map((option) => (
            <button
              key={option.value || 'all'}
              type="button"
              aria-pressed={status === option.value}
              onClick={() => setStatus(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {!loaded ? (
        <p className="bl-muted">Loading invoices…</p>
      ) : loaded.error ? (
        <p className="bl-error" role="alert">
          {loaded.error}
        </p>
      ) : loaded.invoices!.length === 0 ? (
        <p className="bl-muted">No invoices{status || search ? ' match' : ' yet'}.</p>
      ) : (
        <ul className="bl-list">
          {loaded.invoices!.map((invoice) => {
            const unpaid = invoice.status === 'issued' || invoice.status === 'overdue';
            return (
              <li key={invoice.id} className="bl-row bl-row--admin" data-testid="admin-invoice">
                <div>
                  <strong>{invoice.number}</strong>
                  <small>
                    {invoice.institution} · issued {formatDay(invoice.issued_at)} · due{' '}
                    {formatDay(invoice.due_date)}
                    {invoice.paid_reference && ` · paid, ref ${invoice.paid_reference}`}
                    {invoice.wht_amount > 0 &&
                      ` · WHT ${ugx(invoice.wht_amount)}${invoice.wht_certificate ? `, certificate ${invoice.wht_certificate}` : ''}`}
                    {invoice.efris_fdn && ` · FDN ${invoice.efris_fdn}`}
                  </small>
                </div>
                <span className="bl-amount">{ugx(invoice.total)}</span>
                <span className="bl-badges">
                  <span className={`bl-badge bl-badge--${invoice.status}`}>
                    {invoice.status_label}
                  </span>
                  {invoice.wht_certificate_due && (
                    <span className="bl-badge bl-badge--overdue">WHT certificate due</span>
                  )}
                </span>
                <div className="bl-row__actions">
                  {invoice.wht_certificate_due && (
                    <button type="button" className="bl-btn" onClick={() => open('wht', invoice)}>
                      Add WHT certificate
                    </button>
                  )}
                  {unpaid && (
                    <button
                      type="button"
                      className="bl-btn bl-btn--primary"
                      onClick={() => open('paid', invoice)}
                    >
                      Record payment
                    </button>
                  )}
                  {invoice.status !== 'cancelled' && (
                    <button type="button" className="bl-btn" onClick={() => open('fdn', invoice)}>
                      EFRIS no.
                    </button>
                  )}
                  {unpaid && (
                    <button
                      type="button"
                      className="bl-btn bl-btn--danger-text"
                      onClick={() => open('cancel', invoice)}
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    className="bl-btn"
                    aria-label={`Download ${invoice.number}`}
                    onClick={() =>
                      void downloadPdf(invoicePdfPath(invoice.id), `${invoice.number}.pdf`).catch(
                        (err) => setActionError(describeError(err)),
                      )
                    }
                  >
                    <Download size={14} aria-hidden="true" /> PDF
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {action?.kind === 'paid' && (
        <RecordPaymentDialog
          invoice={action.invoice}
          whtPercent={whtPercent}
          onClose={() => setAction(null)}
          onRecorded={() => {
            setAction(null);
            setVersion((v) => v + 1);
          }}
        />
      )}

      {action && action.kind !== 'paid' && (
        <TextActionDialog
          action={action as TextAction}
          value={value}
          busy={busy}
          error={actionError}
          onChange={setValue}
          onClose={() => setAction(null)}
          onSubmit={submit}
        />
      )}
    </section>
  );
}

function TextActionDialog({
  action,
  value,
  busy,
  error,
  onChange,
  onClose,
  onSubmit,
}: {
  action: TextAction;
  value: string;
  busy: boolean;
  error: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <>
      {action && (
        <Modal title={ACTION_TEXT[action.kind].title} onClose={busy ? undefined : onClose}>
          <form className="bl-dialog" onSubmit={onSubmit}>
            <h2>{ACTION_TEXT[action.kind].title}</h2>
            <p>
              {action.invoice.number} · {action.invoice.institution} · {ugx(action.invoice.total)}
            </p>
            <label className="bl-form__field">
              {ACTION_TEXT[action.kind].field}
              <input
                required
                value={value}
                maxLength={action.kind === 'fdn' ? 40 : action.kind === 'wht' ? 60 : 200}
                onChange={(e) => onChange(e.target.value)}
              />
              <small>{ACTION_TEXT[action.kind].hint}</small>
            </label>
            {error && (
              <p className="bl-error" role="alert">
                {error}
              </p>
            )}
            <div className="bl-dialog__buttons">
              <button type="button" className="bl-btn" onClick={onClose}>
                Back
              </button>
              <button
                type="submit"
                className={`bl-btn ${action.kind === 'cancel' ? 'bl-btn--danger' : 'bl-btn--primary'}`}
                disabled={busy || !value.trim()}
              >
                {busy ? 'Saving…' : ACTION_TEXT[action.kind].submit}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

const todayIso = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/**
 * Record payment (like QuickBooks / Xero / Zoho Books): the bank reference and date, and a "Tax withheld"
 * checkbox. With it, 6% is taken off and the rest is the bank payment; "Edit amount" covers the rare case
 * where an institution withheld a different amount. The summary must balance to zero.
 */
function RecordPaymentDialog({
  invoice,
  whtPercent,
  onClose,
  onRecorded,
}: {
  invoice: Invoice;
  whtPercent: number;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const [reference, setReference] = useState('');
  const [paidTo, setPaidTo] = useState<MoneyAccount>('bank');
  const [paidOn, setPaidOn] = useState(todayIso);
  const [withheld, setWithheld] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tax, setTax] = useState(String(whtFor(invoice.total, whtPercent)));
  const [certificate, setCertificate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const taxAmount = withheld ? Math.max(0, Math.round(Number(tax) || 0)) : 0;
  const received = Math.max(0, invoice.total - taxAmount);
  const balance = invoice.total - taxAmount - received;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await markInvoicePaid(invoice.id, reference.trim(), {
        amount_received: received,
        wht_amount: taxAmount,
        wht_certificate: withheld ? certificate.trim() : '',
        paid_on: paidOn,
        paid_to: paidTo,
      });
      onRecorded();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Record payment" onClose={busy ? undefined : onClose}>
      <form className="bl-dialog bl-pay" onSubmit={(e) => void save(e)}>
        <h2>Record payment</h2>
        <p className="bl-muted">
          {invoice.number} · {invoice.institution}
        </p>

        <fieldset className="bl-pay__to">
          <legend>Paid to</legend>
          {MONEY_ACCOUNTS.map((account) => (
            <label key={account.id} className="bl-pay__check">
              <input
                type="radio"
                name="paid-to"
                value={account.id}
                checked={paidTo === account.id}
                onChange={() => setPaidTo(account.id)}
              />
              {account.label}
            </label>
          ))}
        </fieldset>

        <div className="bl-pay__fields">
          <label className="bl-form__field">
            {paidTo === 'bank' ? 'Bank reference' : 'Airtel transaction ID'}
            <input
              required
              maxLength={100}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <label className="bl-form__field">
            Payment date
            <input
              type="date"
              required
              max={todayIso()}
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </label>
        </div>

        <label className="bl-pay__check">
          <input
            type="checkbox"
            checked={withheld}
            onChange={(e) => {
              setWithheld(e.target.checked);
              setEditing(false);
              setTax(String(whtFor(invoice.total, whtPercent)));
            }}
          />
          Tax withheld ({whtPercent}%)
        </label>

        {withheld && (
          <div className="bl-pay__fields">
            <label className="bl-form__field">
              WHT certificate no.
              <input
                maxLength={60}
                placeholder="Optional"
                value={certificate}
                onChange={(e) => setCertificate(e.target.value)}
              />
            </label>
            {editing && (
              <label className="bl-form__field">
                Tax withheld (UGX)
                <input
                  type="number"
                  min={0}
                  max={invoice.total}
                  value={tax}
                  onChange={(e) => setTax(e.target.value)}
                />
              </label>
            )}
          </div>
        )}

        <dl className="bl-pay__summary" aria-label="Payment summary">
          <div>
            <dt>Amount due</dt>
            <dd>{ugx(invoice.total)}</dd>
          </div>
          {withheld && (
            <div>
              <dt>
                Tax withheld ({whtPercent}%)
                {!editing && (
                  <button type="button" className="bl-pay__edit" onClick={() => setEditing(true)}>
                    Edit amount
                  </button>
                )}
              </dt>
              <dd>− {ugx(taxAmount)}</dd>
            </div>
          )}
          <div>
            <dt>{paidTo === 'bank' ? 'Received by bank' : 'Received by Airtel Money'}</dt>
            <dd>{ugx(received)}</dd>
          </div>
          <div className={`bl-pay__balance${balance ? ' bl-pay__balance--off' : ''}`}>
            <dt>Balance</dt>
            <dd>{ugx(balance)}</dd>
          </div>
        </dl>

        {error && (
          <p className="bl-error" role="alert">
            {error}
          </p>
        )}
        <div className="bl-dialog__buttons">
          <button type="button" className="bl-btn" onClick={onClose}>
            Back
          </button>
          <button
            type="submit"
            className="bl-btn bl-btn--primary"
            disabled={busy || !reference.trim() || balance !== 0 || taxAmount > invoice.total}
          >
            {busy ? 'Saving…' : 'Record payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// --- Plans -------------------------------------------------------------------------------------

const EMPTY_PLAN: Partial<Plan> = {
  name: '',
  description: '',
  minutes_per_month: 0,
  monthly_price: 0,
  rate_per_minute: 400,
  features: [],
  is_active: true,
};

function PlansPanel() {
  const [version, setVersion] = useState(0);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Partial<Plan> | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getAllPlans().then(
      (data) => !cancelled && setPlans(data),
      (err) => !cancelled && setError(describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setFormError('');
    try {
      const { id, ...fields } = editing;
      if (id) await updatePlan(id, fields);
      else await createPlan(fields);
      setEditing(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setFormError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (error)
    return (
      <p className="bl-error" role="alert">
        {error}
      </p>
    );
  if (!plans) return <p className="bl-muted">Loading plans…</p>;

  const number = (field: keyof Plan) => (e: { target: { value: string } }) =>
    setEditing({ ...editing, [field]: Number(e.target.value) });

  return (
    <section className="bl-card" aria-label="Plans">
      <div className="bl-toolbar">
        <p className="bl-muted">
          Prices are in UGX (no VAT), billed monthly. Minutes beyond the included ones are charged
          at the plan&rsquo;s price per minute; every minute counts once (long bookings are split
          into 2-hour blocks). Changing a plan never changes what institutions already signed up for
          until they change plan.
        </p>
        <button
          type="button"
          className="bl-btn bl-btn--primary"
          onClick={() => {
            setEditing({ ...EMPTY_PLAN });
            setFormError('');
          }}
        >
          New plan
        </button>
      </div>
      <ul className="bl-list">
        {plans.map((plan) => (
          <li key={plan.id} className="bl-row" data-testid="admin-plan">
            <div>
              <strong>
                {plan.name}
                {plan.is_default && <span className="bl-kind"> Default plan</span>}
              </strong>
              <small>
                {plan.monthly_price ? `${ugx(plan.monthly_price)}/month` : 'No monthly fee'} ·{' '}
                {plan.minutes_per_month.toLocaleString('en-US')} min included ·{' '}
                {ugx(plan.rate_per_minute)}/min after
              </small>
            </div>
            <span
              className={`bl-badge ${plan.is_active ? 'bl-badge--active' : 'bl-badge--cancelled'}`}
            >
              {plan.is_active ? 'Offered' : 'Retired'}
            </span>
            <button
              type="button"
              className="bl-btn"
              onClick={() => {
                setEditing({ ...plan });
                setFormError('');
              }}
            >
              Edit
            </button>
          </li>
        ))}
      </ul>

      {editing && (
        <Modal
          title={editing.id ? 'Edit plan' : 'New plan'}
          onClose={busy ? undefined : () => setEditing(null)}
        >
          <form className="bl-dialog bl-form" onSubmit={save}>
            <h2>{editing.id ? `Edit ${editing.name}` : 'New plan'}</h2>
            <label>
              Name
              <input
                required
                value={editing.name ?? ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </label>
            <label>
              Description
              <input
                value={editing.description ?? ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </label>
            <label>
              Minutes included per month (0 for pay as you go)
              <input
                type="number"
                min={0}
                required
                value={editing.minutes_per_month ?? 0}
                onChange={number('minutes_per_month')}
              />
            </label>
            <label>
              Monthly fee (UGX; 0 for no fee)
              <input
                type="number"
                min={0}
                required
                value={editing.monthly_price ?? 0}
                onChange={number('monthly_price')}
              />
            </label>
            <label>
              Price per minute after the included minutes (UGX)
              <input
                type="number"
                min={1}
                required
                value={editing.rate_per_minute ?? 0}
                onChange={number('rate_per_minute')}
              />
            </label>
            <label>
              Features shown on the plan (one per line)
              <textarea
                rows={3}
                value={(editing.features ?? []).join('\n')}
                onChange={(e) => setEditing({ ...editing, features: e.target.value.split('\n') })}
              />
            </label>
            <label className="bl-check">
              <input
                type="checkbox"
                checked={editing.is_active ?? true}
                onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
              />
              Offered to institutions
            </label>
            {formError && (
              <p className="bl-error" role="alert">
                {formError}
              </p>
            )}
            <div className="bl-dialog__buttons">
              <button type="button" className="bl-btn" onClick={() => setEditing(null)}>
                Back
              </button>
              <button type="submit" className="bl-btn bl-btn--primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save plan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
