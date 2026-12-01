import { CalendarClock, Download, FileText, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import {
  cancelSubscription,
  changePlan,
  downloadPdf,
  formatDay,
  getBillingDetails,
  getInvoices,
  getPlans,
  getSubscription,
  invoicePdfPath,
  periodLabel,
  proformaPath,
  resumeSubscription,
  saveBillingDetails,
  subscribe,
  ugx,
  type BillingDetails,
  type BillingPeriod,
  type Invoice,
  type Plan,
  type SubscriptionState,
} from '../../services/billing';
import '../../features/billing/billing.css';

type Tab = 'plan' | 'invoices' | 'details';

const TABS: { value: Tab; label: string }[] = [
  { value: 'plan', label: 'Plan' },
  { value: 'invoices', label: 'Invoices' },
  { value: 'details', label: 'Billing details' },
];

const daysUntil = (iso: string) =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));

/**
 * The institution administrator's Billing page (institution billing, batch 1): choose a plan (starting
 * with a free trial), see invoices and pay them by bank transfer, and keep the billing details. Staff
 * never see this page: they use the service and never see prices.
 */
export function InstitutionBillingPage() {
  const [tab, setTab] = useState<Tab>('plan');
  return (
    <div className="bl">
      <header className="bl-header">
        <h1>Billing</h1>
        <p>Your institution&rsquo;s plan, invoices and billing details. Staff never see prices.</p>
      </header>

      <div className="bl-tabs" role="tablist" aria-label="Billing">
        {TABS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={tab === option.value}
            className="bl-tab"
            onClick={() => setTab(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {tab === 'plan' ? <PlanTab /> : tab === 'invoices' ? <InvoicesTab /> : <DetailsTab />}
    </div>
  );
}

// --- Plan --------------------------------------------------------------------------------------

function PlanTab() {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ sub?: SubscriptionState; plans?: Plan[]; error?: string }>(
    {},
  );
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const [choosing, setChoosing] = useState(false);
  const [confirm, setConfirm] = useState<{ plan: Plan } | 'cancel' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSubscription(), getPlans()]).then(
      ([sub, plans]) => !cancelled && setState({ sub, plans }),
      (err) => !cancelled && setState({ error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  if (state.error)
    return (
      <p className="bl-error" role="alert">
        {state.error}
      </p>
    );
  if (!state.sub || !state.plans) return <p className="bl-muted">Loading your plan…</p>;

  const current = state.sub.subscription;
  const showPlans = !current || choosing;

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError('');
    try {
      await action();
      setConfirm(null);
      setChoosing(false);
      setVersion((v) => v + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {current && (
        <section className="bl-card bl-current" aria-label="Your plan">
          <div className="bl-current__top">
            <div>
              <div className="bl-badges">
                <span className={`bl-badge bl-badge--${current.status}`}>
                  {current.status_label}
                </span>
                {current.cancel_at_period_end && (
                  <span className="bl-badge bl-badge--cancelled">
                    Cancelled · ends {formatDay(current.current_period_end)}
                  </span>
                )}
              </div>
              <h2>{current.plan.name} plan</h2>
              <p className="bl-muted">
                {current.minutes_per_month.toLocaleString('en-US')} minutes per month ·{' '}
                {periodLabel(current.billing_period)} billing · {ugx(current.price)} + VAT per{' '}
                {current.billing_period === 'annual' ? 'year' : 'month'}
              </p>
            </div>
          </div>

          <ul className="bl-facts">
            {current.status === 'trial' && current.trial_ends_at && (
              <li>
                <CalendarClock size={16} aria-hidden="true" />
                Free trial: {daysUntil(current.trial_ends_at)} day
                {daysUntil(current.trial_ends_at) === 1 ? '' : 's'} left, until{' '}
                {formatDay(current.trial_ends_at)}. Cancel before then and nothing is owed.
              </li>
            )}
            {current.status !== 'trial' && (
              <li>
                <CalendarClock size={16} aria-hidden="true" />
                Current period: {formatDay(current.current_period_start)} to{' '}
                {formatDay(current.current_period_end)}
              </li>
            )}
            {current.cancel_at_period_end ? (
              <li className="bl-warn">
                Cancelled: the service continues until {formatDay(current.current_period_end)}, then
                stops. No more invoices. You can keep your subscription until then.
              </li>
            ) : current.status !== 'trial' ? (
              <li>The next invoice is issued a few days before the period ends.</li>
            ) : (
              <li>
                The first invoice is issued when the trial ends, {formatDay(current.trial_ends_at)}.
              </li>
            )}
            {current.next_plan && (
              <li>
                Changing to the {current.next_plan.name} plan (
                {periodLabel(current.next_billing_period).toLowerCase()}) from{' '}
                {formatDay(current.current_period_end)}.
              </li>
            )}
            {current.status === 'past_due' && (
              <li className="bl-warn">
                An invoice is overdue. Please pay it by bank transfer (see Invoices). Emergency
                sessions always stay available.
              </li>
            )}
            <li>
              <ShieldCheck size={16} aria-hidden="true" />
              Emergency sessions are never blocked because of billing.
            </li>
          </ul>

          {current.cancel_at_period_end ? (
            <div className="bl-actions">
              <button
                type="button"
                className="bl-btn bl-btn--primary"
                disabled={busy}
                onClick={() => void act(resumeSubscription)}
              >
                {busy ? 'Saving…' : 'Keep my subscription'}
              </button>
              <button type="button" className="bl-btn" onClick={() => setChoosing((c) => !c)}>
                {choosing ? 'Hide plans' : 'See plans'}
              </button>
            </div>
          ) : (
            <div className="bl-actions">
              <button type="button" className="bl-btn" onClick={() => setChoosing((c) => !c)}>
                {choosing ? 'Keep this plan' : 'Change plan'}
              </button>
              <button
                type="button"
                className="bl-btn bl-btn--danger-text"
                onClick={() => setConfirm('cancel')}
              >
                Cancel subscription
              </button>
            </div>
          )}
        </section>
      )}

      {showPlans && (
        <section aria-label="Plans">
          <div className="bl-plans-head">
            <h2>
              {!current
                ? 'Choose a plan'
                : current.cancel_at_period_end
                  ? 'Plans'
                  : 'Choose a new plan'}
            </h2>
            <div className="bl-switch" role="group" aria-label="Billing period">
              {(['monthly', 'annual'] as BillingPeriod[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={period === value}
                  onClick={() => setPeriod(value)}
                >
                  {value === 'monthly' ? 'Monthly' : 'Annual (2 months free)'}
                </button>
              ))}
            </div>
          </div>
          {current?.cancel_at_period_end && (
            <p className="bl-note">
              To switch plans, choose <strong>Keep my subscription</strong> first.
            </p>
          )}
          {!current && state.sub.trial_available && (
            <p className="bl-note">
              Start with a <strong>7-day free trial</strong>. Your staff can use SignConnect
              straight away. Cancel within 7 days and nothing is owed.
            </p>
          )}
          <div className="bl-plans">
            {state.plans.map((plan) => {
              const price = period === 'annual' ? plan.annual_price : plan.monthly_price;
              const isCurrent = current?.plan.id === plan.id && current.billing_period === period;
              return (
                <article key={plan.id} className="bl-card bl-plan" data-testid="plan">
                  <h3>{plan.name}</h3>
                  <p className="bl-muted">{plan.description}</p>
                  <p className="bl-price">
                    {ugx(price)}
                    <small> / {period === 'annual' ? 'year' : 'month'} + VAT</small>
                  </p>
                  <p>{plan.minutes_per_month.toLocaleString('en-US')} minutes per month</p>
                  {!current?.cancel_at_period_end && (
                    <button
                      type="button"
                      className="bl-btn bl-btn--primary"
                      disabled={isCurrent || busy}
                      onClick={() => setConfirm({ plan })}
                    >
                      {isCurrent
                        ? 'Your plan'
                        : current
                          ? 'Switch to this plan'
                          : state.sub!.trial_available
                            ? 'Start free trial'
                            : 'Subscribe'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="bl-link"
                    onClick={() =>
                      void downloadPdf(
                        proformaPath(plan.id, period),
                        `SignConnect-proforma-${plan.name}-${period}.pdf`,
                      ).catch((err) => setActionError(describeError(err)))
                    }
                  >
                    <Download size={14} aria-hidden="true" /> Download proforma invoice
                  </button>
                </article>
              );
            })}
          </div>
          <p className="bl-muted bl-small">
            Prices exclude VAT (18%). Invoices are paid by bank transfer. A proforma invoice helps
            your finance office raise a purchase order (LPO).
          </p>
        </section>
      )}

      {actionError && !confirm && (
        <p className="bl-error" role="alert">
          {actionError}
        </p>
      )}

      {confirm === 'cancel' && current && (
        <Modal title="Cancel subscription?" onClose={busy ? undefined : () => setConfirm(null)}>
          <div className="bl-dialog">
            <h2>Cancel subscription?</h2>
            <p>
              {current.status === 'trial'
                ? 'You are in the free trial: the subscription ends now and nothing is owed.'
                : `The service continues until ${formatDay(current.current_period_end)}, then stops. No more invoices are issued. Invoices already issued still need to be paid.`}
            </p>
            {actionError && (
              <p className="bl-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="bl-dialog__buttons">
              <button type="button" className="bl-btn" onClick={() => setConfirm(null)}>
                Keep subscription
              </button>
              <button
                type="button"
                className="bl-btn bl-btn--danger"
                disabled={busy}
                onClick={() => void act(cancelSubscription)}
              >
                Cancel subscription
              </button>
            </div>
          </div>
        </Modal>
      )}

      {confirm && confirm !== 'cancel' && (
        <Modal title="Confirm plan" onClose={busy ? undefined : () => setConfirm(null)}>
          <div className="bl-dialog">
            <h2>
              {current ? 'Switch' : 'Start'} the {confirm.plan.name} plan?
            </h2>
            <p>
              {ugx(period === 'annual' ? confirm.plan.annual_price : confirm.plan.monthly_price)} +
              VAT per {period === 'annual' ? 'year' : 'month'},{' '}
              {confirm.plan.minutes_per_month.toLocaleString('en-US')} minutes per month.
            </p>
            <p className="bl-muted">
              {current
                ? current.status === 'trial'
                  ? 'You are in the free trial, so the change applies straight away.'
                  : `The change applies from the next period, on ${formatDay(current.current_period_end)}.`
                : state.sub.trial_available
                  ? 'Your 7-day free trial starts now. The first invoice is issued when it ends.'
                  : 'The first invoice is issued now and is due within 14 days.'}
            </p>
            {actionError && (
              <p className="bl-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="bl-dialog__buttons">
              <button type="button" className="bl-btn" onClick={() => setConfirm(null)}>
                Back
              </button>
              <button
                type="button"
                className="bl-btn bl-btn--primary"
                disabled={busy}
                onClick={() =>
                  void act(() =>
                    current
                      ? changePlan(confirm.plan.id, period)
                      : subscribe(confirm.plan.id, period),
                  )
                }
              >
                {busy ? 'Saving…' : 'Confirm'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

// --- Invoices ----------------------------------------------------------------------------------

function InvoicesTab() {
  const [state, setState] = useState<{ invoices?: Invoice[]; error?: string }>({});
  const [downloadError, setDownloadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getInvoices().then(
      (invoices) => !cancelled && setState({ invoices }),
      (err) => !cancelled && setState({ error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.error)
    return (
      <p className="bl-error" role="alert">
        {state.error}
      </p>
    );
  if (!state.invoices) return <p className="bl-muted">Loading invoices…</p>;

  return (
    <section className="bl-card" aria-label="Invoices">
      <p className="bl-note">
        <FileText size={16} aria-hidden="true" /> Pay each invoice by <strong>bank transfer</strong>
        , quoting the invoice number as the payment reference. The bank details are on the invoice.
      </p>
      {downloadError && (
        <p className="bl-error" role="alert">
          {downloadError}
        </p>
      )}
      {state.invoices.length === 0 ? (
        <p className="bl-muted">No invoices yet.</p>
      ) : (
        <ul className="bl-list">
          {state.invoices.map((invoice) => (
            <li key={invoice.id} className="bl-row" data-testid="invoice">
              <div>
                <strong>{invoice.number}</strong>
                <small>
                  Issued {formatDay(invoice.issued_at)} · due {formatDay(invoice.due_date)}
                  {invoice.period_start &&
                    ` · ${formatDay(invoice.period_start)} to ${formatDay(invoice.period_end)}`}
                </small>
              </div>
              <span className="bl-amount">{ugx(invoice.total)}</span>
              <span className={`bl-badge bl-badge--${invoice.status}`}>{invoice.status_label}</span>
              <button
                type="button"
                className="bl-btn"
                onClick={() =>
                  void downloadPdf(invoicePdfPath(invoice.id), `${invoice.number}.pdf`).catch(
                    (err) => setDownloadError(describeError(err)),
                  )
                }
              >
                <Download size={14} aria-hidden="true" /> PDF
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// --- Billing details ---------------------------------------------------------------------------

function DetailsTab() {
  const [details, setDetails] = useState<BillingDetails | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getBillingDetails().then(
      (data) => !cancelled && setDetails(data),
      (err) => !cancelled && setError(describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!details) {
    return error ? (
      <p className="bl-error" role="alert">
        {error}
      </p>
    ) : (
      <p className="bl-muted">Loading billing details…</p>
    );
  }

  const edit = (change: Partial<BillingDetails>) => {
    setSaved(false);
    setDetails({ ...details, ...change });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      setDetails(
        await saveBillingDetails({
          billing_email: details.billing_email,
          address: details.address,
          tin: details.tin,
        }),
      );
      setSaved(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="bl-card bl-form" onSubmit={submit} aria-label="Billing details">
      <p className="bl-muted">
        Invoices and reminders are emailed to this address, and the address and TIN appear under
        &ldquo;Bill to&rdquo; on invoices and proformas. Invoices already issued keep the details
        they were issued with.
      </p>
      <label>
        Invoices are emailed to
        <input
          type="email"
          value={details.billing_email}
          placeholder={details.default_email}
          onChange={(e) => edit({ billing_email: e.target.value })}
        />
        <small>Leave empty to use {details.default_email}.</small>
      </label>
      <label>
        Postal address
        <textarea
          rows={3}
          value={details.address}
          onChange={(e) => edit({ address: e.target.value })}
        />
      </label>
      <label>
        Your institution&rsquo;s TIN (optional)
        <input
          type="text"
          inputMode="numeric"
          maxLength={20}
          value={details.tin}
          onChange={(e) => edit({ tin: e.target.value })}
        />
      </label>
      {error && (
        <p className="bl-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="bl-ok" role="status">
          Saved. New invoices and proformas will use these details.
        </p>
      )}
      <button type="submit" className="bl-btn bl-btn--primary" disabled={busy}>
        {busy ? 'Saving…' : 'Save details'}
      </button>
    </form>
  );
}
