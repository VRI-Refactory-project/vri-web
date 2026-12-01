import { AlertTriangle, Download, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import {
  cancelInvoice,
  createPlan,
  downloadPdf,
  formatDay,
  getAllInvoices,
  getAllPlans,
  getCompanyDetails,
  invoicePdfPath,
  markInvoicePaid,
  recordInvoiceFdn,
  ugx,
  updatePlan,
  type CompanyDetails,
  type Invoice,
  type Plan,
} from '../../services/billing';
import './AdminDashboardPage.css';
import '../../features/billing/billing.css';

type Tab = 'invoices' | 'plans';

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
        <p>Institution invoices and price plans.</p>
      </header>

      {company?.placeholder && (
        <p className="bl-banner" role="note">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>
            <strong>
              Set SignConnect&rsquo;s TIN and bank details before sending real invoices.
            </strong>{' '}
            Still placeholders: {company.missing.join(', ')}. Until then invoices show placeholder
            values for these.
          </span>
        </p>
      )}

      <div className="bl-tabs" role="tablist" aria-label="Billing">
        {(['invoices', 'plans'] as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className="bl-tab"
            onClick={() => setTab(value)}
          >
            {value === 'invoices' ? 'Invoices' : 'Plans'}
          </button>
        ))}
      </div>

      {tab === 'invoices' ? <InvoicesPanel /> : <PlansPanel />}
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
];

type InvoiceAction = { kind: 'paid' | 'fdn' | 'cancel'; invoice: Invoice };

const ACTION_TEXT = {
  paid: {
    title: 'Mark invoice paid',
    field: 'Bank reference',
    hint: 'The reference on the bank statement for this payment.',
    submit: 'Mark paid',
  },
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
};

function InvoicesPanel() {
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
      if (kind === 'paid') await markInvoicePaid(invoice.id, value);
      else if (kind === 'fdn') await recordInvoiceFdn(invoice.id, value);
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
                    {invoice.efris_fdn && ` · FDN ${invoice.efris_fdn}`}
                  </small>
                </div>
                <span className="bl-amount">{ugx(invoice.total)}</span>
                <span className={`bl-badge bl-badge--${invoice.status}`}>
                  {invoice.status_label}
                </span>
                <div className="bl-row__actions">
                  {unpaid && (
                    <button
                      type="button"
                      className="bl-btn bl-btn--primary"
                      onClick={() => open('paid', invoice)}
                    >
                      Mark paid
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

      {action && (
        <Modal
          title={ACTION_TEXT[action.kind].title}
          onClose={busy ? undefined : () => setAction(null)}
        >
          <form className="bl-dialog" onSubmit={submit}>
            <h2>{ACTION_TEXT[action.kind].title}</h2>
            <p>
              {action.invoice.number} · {action.invoice.institution} · {ugx(action.invoice.total)}
            </p>
            <label className="bl-form__field">
              {ACTION_TEXT[action.kind].field}
              <input
                required
                value={value}
                maxLength={action.kind === 'fdn' ? 40 : action.kind === 'paid' ? 100 : 200}
                onChange={(e) => setValue(e.target.value)}
              />
              <small>{ACTION_TEXT[action.kind].hint}</small>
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
                className={`bl-btn ${action.kind === 'cancel' ? 'bl-btn--danger' : 'bl-btn--primary'}`}
                disabled={busy || !value.trim()}
              >
                {busy ? 'Saving…' : ACTION_TEXT[action.kind].submit}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

// --- Plans -------------------------------------------------------------------------------------

const EMPTY_PLAN: Partial<Plan> = {
  name: '',
  description: '',
  minutes_per_month: 300,
  monthly_price: 0,
  annual_price: 0,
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
          Prices are VAT-exclusive, in UGX. Changing a plan never changes what institutions already
          signed up for.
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
              <strong>{plan.name}</strong>
              <small>
                {plan.minutes_per_month.toLocaleString('en-US')} min/month ·{' '}
                {ugx(plan.monthly_price)}/month · {ugx(plan.annual_price)}/year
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
              Minutes per month
              <input
                type="number"
                min={1}
                required
                value={editing.minutes_per_month ?? 0}
                onChange={number('minutes_per_month')}
              />
            </label>
            <label>
              Monthly price (UGX, excl. VAT)
              <input
                type="number"
                min={0}
                required
                value={editing.monthly_price ?? 0}
                onChange={number('monthly_price')}
              />
            </label>
            <label>
              Annual price (UGX, excl. VAT)
              <input
                type="number"
                min={0}
                required
                value={editing.annual_price ?? 0}
                onChange={number('annual_price')}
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
