import { CalendarClock, Download, FileText, Pencil, Plus, ShieldCheck, Siren } from 'lucide-react';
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
  buyTopUp,
  getSubscription,
  getTopUps,
  getUsage,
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
  type TopUps,
  type Usage,
} from '../../services/billing';
import '../../features/billing/billing.css';

type Tab = 'plan' | 'usage' | 'invoices' | 'details';

const TABS: { value: Tab; label: string }[] = [
  { value: 'plan', label: 'Plan' },
  { value: 'usage', label: 'Usage' },
  { value: 'invoices', label: 'Invoices' },
  { value: 'details', label: 'Billing details' },
];

// Whether this administrator has hidden the plan cards (a per-browser convenience).
const HIDE_PLANS_KEY = 'sc-billing-hide-plans';
const readHidePlans = () => {
  try {
    return localStorage.getItem(HIDE_PLANS_KEY) === '1';
  } catch {
    return false;
  }
};
const writeHidePlans = (hide: boolean) => {
  try {
    if (hide) localStorage.setItem(HIDE_PLANS_KEY, '1');
    else localStorage.removeItem(HIDE_PLANS_KEY);
  } catch {
    // storage unavailable: the choice just isn't remembered
  }
};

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

      {tab === 'plan' ? (
        <PlanTab />
      ) : tab === 'usage' ? (
        <UsageTab />
      ) : tab === 'invoices' ? (
        <InvoicesTab />
      ) : (
        <DetailsTab />
      )}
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
  const [hidePlans, setHidePlans] = useState(readHidePlans);
  const [confirm, setConfirm] = useState<{ plan: Plan } | 'cancel' | 'topup' | null>(null);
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
  const showPlans = !current || !hidePlans;
  const toggleHidePlans = (hide: boolean) => {
    setHidePlans(hide);
    writeHidePlans(hide);
  };

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError('');
    try {
      await action();
      setConfirm(null);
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

          <UsageMeter reload={version} />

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
              {hidePlans && (
                <button type="button" className="bl-btn" onClick={() => toggleHidePlans(false)}>
                  Show plans
                </button>
              )}
              {current.status !== 'trial' && (
                <button type="button" className="bl-btn" onClick={() => setConfirm('topup')}>
                  <Plus size={15} aria-hidden="true" /> Buy more minutes
                </button>
              )}
            </div>
          ) : (
            <div className="bl-actions">
              {hidePlans && (
                <button type="button" className="bl-btn" onClick={() => toggleHidePlans(false)}>
                  Change plan
                </button>
              )}
              {current.status !== 'trial' && (
                <button type="button" className="bl-btn" onClick={() => setConfirm('topup')}>
                  <Plus size={15} aria-hidden="true" /> Buy more minutes
                </button>
              )}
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
            <h2>{current ? 'Plans' : 'Choose a plan'}</h2>
            <div className="bl-plans-tools">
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
              {current && (
                <button type="button" className="bl-btn" onClick={() => toggleHidePlans(true)}>
                  Hide plans
                </button>
              )}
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
                <article
                  key={plan.id}
                  className={`bl-card bl-plan${current?.plan.id === plan.id ? ' bl-plan--current' : ''}`}
                  data-testid="plan"
                >
                  <div className="bl-plan__title">
                    <h3>{plan.name}</h3>
                    {current?.plan.id === plan.id && (
                      <span className="bl-badge bl-badge--active">Current plan</span>
                    )}
                  </div>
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

      {confirm === 'topup' && current && (
        <TopUpDialog
          periodEnd={current.current_period_end}
          onClose={() => setConfirm(null)}
          onBought={() => {
            setConfirm(null);
            setVersion((v) => v + 1);
          }}
        />
      )}

      {confirm && confirm !== 'cancel' && confirm !== 'topup' && (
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

// --- Usage ---------------------------------------------------------------------------------------

/** Loads this month's usage; null while loading, or when there is no plan. */
function useUsage(reload = 0) {
  const [state, setState] = useState<{ usage?: Usage | null; error?: string }>({});
  useEffect(() => {
    let cancelled = false;
    getUsage().then(
      (data) => !cancelled && setState({ usage: data.usage }),
      (err) => !cancelled && setState({ error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [reload]);
  return state;
}

const plural = (n: number, word: string) =>
  `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** The bar on the plan card: it loads the usage itself, and shows nothing without a plan. */
function UsageMeter({ reload }: { reload: number }) {
  const { usage } = useUsage(reload);
  return usage ? <UsageMeterView usage={usage} /> : null;
}

/** Minutes used this month (or in the trial) out of the allowance. */
function UsageMeterView({ usage }: { usage: Usage }) {
  const level = usage.percent >= 100 ? 'full' : usage.percent >= 80 ? 'high' : 'ok';
  return (
    <div className="bl-meter" data-testid="usage-meter">
      <div className="bl-meter__top">
        <strong>
          {usage.used.toLocaleString('en-US')} of {plural(usage.allowance, 'minute')} used
        </strong>
        <span className="bl-muted">
          {usage.trial ? 'In the free trial' : 'This month'} · {plural(usage.days_left, 'day')} left
        </span>
      </div>
      <div
        className={`bl-meter__bar bl-meter__bar--${level}`}
        role="progressbar"
        aria-label="Minutes used"
        aria-valuemin={0}
        aria-valuemax={usage.allowance}
        aria-valuenow={Math.min(usage.used, usage.allowance)}
      >
        <span style={{ width: `${usage.percent}%` }} />
      </div>
      {usage.topup_minutes > 0 && (
        <p className="bl-muted bl-meter__note">
          {plural(usage.plan_minutes, 'plan minute')} +{' '}
          {plural(usage.topup_minutes, 'extra minute')} you bought.
        </p>
      )}
      {usage.over > 0 && (
        <p className="bl-warn bl-meter__note">
          {plural(usage.over, 'minute')} over{' '}
          {usage.trial
            ? 'the trial minutes (not charged).'
            : 'the plan, invoiced when the month ends.'}{' '}
          Emergency sessions are never blocked.
        </p>
      )}
      {usage.limited && (
        <p className="bl-limited" role="status" data-testid="usage-limited">
          {usage.limited.code === 'invoice_overdue'
            ? 'An invoice is long overdue, so only emergency sessions can be started until it is paid (see Invoices).'
            : usage.trial
              ? `The trial minutes are used up. Only emergency sessions can be started until the trial ends on ${formatDay(usage.window_end)}.`
              : `This month's minutes are used up. Only emergency sessions can be started until ${formatDay(usage.window_end)}, unless you buy more minutes.`}
        </p>
      )}
    </div>
  );
}

function UsageTab() {
  const { usage, error } = useUsage();
  if (error)
    return (
      <p className="bl-error" role="alert">
        {error}
      </p>
    );
  if (usage === undefined) return <p className="bl-muted">Loading usage…</p>;
  if (usage === null)
    return (
      <section className="bl-card">
        <p className="bl-muted">Choose a plan to see how many minutes your staff use.</p>
      </section>
    );

  return (
    <>
      <section className="bl-card" aria-label="Minutes this month">
        <h2 className="bl-card__title">
          {usage.trial ? 'Free trial' : 'This month'}: {formatDay(usage.window_start)} to{' '}
          {formatDay(usage.window_end)}
        </h2>
        <UsageMeterView usage={usage} />
        <p className="bl-muted bl-small">
          A session counts from when the interpreter joins to when the call ends, to the nearest
          minute. Sessions your staff start use these minutes.
        </p>
      </section>

      <section className="bl-card" aria-labelledby="bl-by-staff">
        <h2 id="bl-by-staff" className="bl-card__title">
          By staff member
        </h2>
        {usage.by_staff.length === 0 ? (
          <p className="bl-muted">No sessions yet this month.</p>
        ) : (
          <ul className="bl-list">
            {usage.by_staff.map((row) => (
              <li
                key={row.staff_id ?? row.name}
                className="bl-row bl-row--usage"
                data-testid="usage-staff"
              >
                <div>
                  <strong>{row.name}</strong>
                  {row.department && <small>{row.department}</small>}
                </div>
                <span className="bl-muted">{plural(row.sessions, 'session')}</span>
                <span className="bl-amount">{plural(row.minutes, 'min')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {usage.sessions.length > 0 && (
        <section className="bl-card" aria-labelledby="bl-usage-sessions">
          <h2 id="bl-usage-sessions" className="bl-card__title">
            Sessions this month
          </h2>
          <ul className="bl-list">
            {usage.sessions.map((s) => (
              <li key={s.id} className="bl-row bl-row--usage" data-testid="usage-session">
                <div>
                  <strong>{s.staff}</strong>
                  <small>{formatDay(s.ended_at)}</small>
                </div>
                {s.emergency ? (
                  <span className="bl-badge bl-badge--overdue">
                    <Siren size={12} aria-hidden="true" /> Emergency
                  </span>
                ) : (
                  <span />
                )}
                <span className="bl-amount">{plural(s.minutes, 'min')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// --- Extra minutes (batch 3) -------------------------------------------------------------------

function TopUpDialog({
  periodEnd,
  onClose,
  onBought,
}: {
  periodEnd: string;
  onClose: () => void;
  onBought: () => void;
}) {
  const [state, setState] = useState<{ data?: TopUps; error?: string }>({});
  const [minutes, setMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getTopUps().then(
      (data) => {
        if (cancelled) return;
        setState({ data });
        setMinutes(data.packs[0]?.minutes ?? null);
      },
      (err) => !cancelled && setState({ error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const buy = async () => {
    if (minutes === null) return;
    setBusy(true);
    setError('');
    try {
      await buyTopUp(minutes);
      onBought();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const data = state.data;
  return (
    <Modal title="Buy more minutes" onClose={busy ? undefined : onClose}>
      <div className="bl-dialog">
        <h2>Buy more minutes</h2>
        {state.error ? (
          <p className="bl-error" role="alert">
            {state.error}
          </p>
        ) : !data ? (
          <p className="bl-muted">Loading…</p>
        ) : !data.available ? (
          <p>{data.reason}</p>
        ) : (
          <>
            <p>
              The minutes are added straight away and can be used until {formatDay(periodEnd)}. An
              invoice is issued now and is paid by bank transfer like the others.
            </p>
            <div className="bl-packs" role="radiogroup" aria-label="Minute packs">
              {data.packs.map((pack) => (
                <label key={pack.minutes} className="bl-pack">
                  <input
                    type="radio"
                    name="topup-pack"
                    checked={minutes === pack.minutes}
                    onChange={() => setMinutes(pack.minutes)}
                  />
                  <span>
                    <strong>+{pack.minutes.toLocaleString('en-US')} minutes</strong>
                    <small>
                      {ugx(pack.price)} + VAT ({data.vat_percent}%)
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        {error && (
          <p className="bl-error" role="alert">
            {error}
          </p>
        )}
        <div className="bl-dialog__buttons">
          <button type="button" className="bl-btn" onClick={onClose} disabled={busy}>
            Back
          </button>
          {data?.available && (
            <button
              type="button"
              className="bl-btn bl-btn--primary"
              disabled={busy || minutes === null}
              onClick={() => void buy()}
            >
              {busy ? 'Buying…' : 'Buy and get the invoice'}
            </button>
          )}
        </div>
      </div>
    </Modal>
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
                {invoice.kind && invoice.kind !== 'plan' && (
                  <small className="bl-kind">{invoice.kind_label}</small>
                )}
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

type DetailsForm = Pick<BillingDetails, 'billing_email' | 'address' | 'tin'>;

/** The saved details as a summary (laid out like the invoice's "Bill to" box); "Edit details" opens
 *  the form. Nothing changes until Save, and Cancel puts the saved details back. */
function DetailsTab() {
  const [details, setDetails] = useState<BillingDetails | null>(null);
  const [form, setForm] = useState<DetailsForm | null>(null);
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

  const startEditing = () => {
    setSaved(false);
    setError('');
    setForm({ billing_email: details.billing_email, address: details.address, tin: details.tin });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setBusy(true);
    setError('');
    try {
      setDetails(await saveBillingDetails(form));
      setForm(null);
      setSaved(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (form) {
    return (
      <form className="bl-card bl-form" onSubmit={submit} aria-label="Edit billing details">
        <h2 className="bl-card__title">Edit billing details</h2>
        <label>
          Invoices are emailed to
          <input
            type="email"
            value={form.billing_email}
            placeholder={details.default_email}
            onChange={(e) => setForm({ ...form, billing_email: e.target.value })}
          />
          <small>Leave empty to use {details.default_email}.</small>
        </label>
        <label>
          Postal address
          <textarea
            rows={3}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </label>
        <label>
          Your institution&rsquo;s TIN (optional)
          <input
            type="text"
            inputMode="numeric"
            maxLength={20}
            value={form.tin}
            onChange={(e) => setForm({ ...form, tin: e.target.value })}
          />
        </label>
        {error && (
          <p className="bl-error" role="alert">
            {error}
          </p>
        )}
        <div className="bl-form__buttons">
          <button type="button" className="bl-btn" disabled={busy} onClick={() => setForm(null)}>
            Cancel
          </button>
          <button type="submit" className="bl-btn bl-btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save details'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <section className="bl-card" aria-label="Billing details">
      <div className="bl-card__head">
        <h2 className="bl-card__title">Billing details</h2>
        <button type="button" className="bl-btn" onClick={startEditing}>
          <Pencil size={14} aria-hidden="true" /> Edit details
        </button>
      </div>
      {saved && (
        <p className="bl-ok" role="status">
          Saved. New invoices and proformas will use these details.
        </p>
      )}
      <div className="bl-summary">
        <div>
          <h3>Invoices are emailed to</h3>
          <p>{details.billing_email || details.default_email}</p>
          {!details.billing_email && <small>Your administrator email (the default)</small>}
        </div>
        <div>
          <h3>Bill to (on invoices)</h3>
          <p>{details.institution_name}</p>
          <p className={details.address ? undefined : 'bl-unset'}>
            {details.address || 'No postal address yet'}
          </p>
          <p className={details.tin ? undefined : 'bl-unset'}>TIN: {details.tin || 'not set'}</p>
        </div>
      </div>
      <p className="bl-muted bl-small">
        Invoices already issued keep the details they were issued with.
      </p>
    </section>
  );
}
