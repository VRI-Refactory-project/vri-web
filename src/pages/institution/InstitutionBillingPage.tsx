import {
  CalendarClock,
  Download,
  FileText,
  Gift,
  Pencil,
  ShieldCheck,
  Siren,
  Users,
} from 'lucide-react';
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
  getUsage,
  invoicePdfPath,
  minutes,
  proformaPath,
  resumeSubscription,
  saveBillingDetails,
  subscribe,
  ugx,
  type BillingDetails,
  type Invoice,
  type Plan,
  type Subscription,
  type SubscriptionState,
  type TrialCalls,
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

/** Bookings longer than this are split into blocks this long, each with its own interpreter (the server's
 * BOOKING_BLOCK_MINUTES). Every minute counts once. */
const LONG_CALL_HOURS = 2;
/** Withholding tax an institution may deduct (and pay to URA), then send SignConnect the certificate. */
const WHT_PERCENT = 6;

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

/** "UGX 55,000 a month", or "No monthly fee". No VAT: SignConnect is not VAT registered. */
const feeText = (fee: number) => (fee ? `${ugx(fee)} a month` : 'No monthly fee');
/** "150 minutes included, then UGX 350 a minute", or "Every minute at UGX 400". */
const minutesText = (included: number, rate: number) =>
  included
    ? `${minutes(included)} included, then ${ugx(rate)} a minute`
    : `Every minute at ${ugx(rate)}`;

/**
 * The institution administrator's Billing page (pricing v2): the plan (every institution starts on the
 * default, pay-as-you-go plan and can move up), this month's minutes, invoices (paid by bank transfer or Airtel Money)
 * and the billing details. Staff never see this page: they use the service and never see prices.
 */
export function InstitutionBillingPage() {
  const [tab, setTab] = useState<Tab>('plan');
  return (
    <div className="bl">
      <header className="bl-header">
        <h1>Billing</h1>
        <p>
          Your institution&rsquo;s plan, usage, invoices and billing details. Staff never see
          prices.
        </p>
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

type Confirm = { plan: Plan } | 'cancel' | null;

function PlanTab() {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ sub?: SubscriptionState; plans?: Plan[]; error?: string }>(
    {},
  );
  const [hidePlans, setHidePlans] = useState(readHidePlans);
  const [confirm, setConfirm] = useState<Confirm>(null);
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
  const trial = state.sub.trial;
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
        <CurrentPlan
          current={current}
          trial={trial}
          version={version}
          hidePlans={hidePlans}
          onShowPlans={() => toggleHidePlans(false)}
          onCancel={() => setConfirm('cancel')}
          onKeep={() => void act(resumeSubscription)}
          busy={busy}
        />
      )}

      {showPlans && (
        <section aria-label="Plans">
          <div className="bl-plans-head">
            <h2>{current ? 'Plans' : 'Choose a plan'}</h2>
            {current && (
              <button type="button" className="bl-btn" onClick={() => toggleHidePlans(true)}>
                Hide plans
              </button>
            )}
          </div>
          <div className="bl-plans">
            {state.plans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                current={current}
                busy={busy}
                onChoose={() => setConfirm({ plan })}
                onError={setActionError}
              />
            ))}
          </div>
          <p className="bl-muted bl-small">
            Sessions over {LONG_CALL_HOURS} hours are booked in advance and split into{' '}
            {LONG_CALL_HOURS}-hour blocks, each with its own interpreter; every minute counts once.
            Invoices are sent at the end of each month and paid by bank transfer or Airtel Money. If
            your institution withholds tax, deduct {WHT_PERCENT}% and send us the WHT certificate. A
            proforma invoice helps your finance office raise a purchase order (LPO).
          </p>
        </section>
      )}

      {actionError && !confirm && (
        <p className="bl-error" role="alert">
          {actionError}
        </p>
      )}

      {confirm === 'cancel' && current && (
        <Modal title="Cancel plan?" onClose={busy ? undefined : () => setConfirm(null)}>
          <div className="bl-dialog">
            <h2>Cancel your {current.plan.name} plan?</h2>
            <p>
              Your {current.plan.name} plan stops on {formatDay(current.current_period_end)}. You
              then move to the {defaultPlanName(state.plans)} plan: no monthly fee, and every minute
              is charged. Your staff can keep making calls.
            </p>
            <p className="bl-muted">
              This month&rsquo;s invoice (for any extra minutes) still comes on{' '}
              {formatDay(current.current_period_end)}.
            </p>
            {actionError && (
              <p className="bl-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="bl-dialog__buttons">
              <button type="button" className="bl-btn" onClick={() => setConfirm(null)}>
                Keep my plan
              </button>
              <button
                type="button"
                className="bl-btn bl-btn--danger"
                disabled={busy}
                onClick={() => void act(cancelSubscription)}
              >
                Cancel plan
              </button>
            </div>
          </div>
        </Modal>
      )}

      {confirm && confirm !== 'cancel' && (
        <Modal title="Confirm plan" onClose={busy ? undefined : () => setConfirm(null)}>
          <div className="bl-dialog">
            <h2>
              {current ? 'Switch to' : 'Start'} the {confirm.plan.name} plan?
            </h2>
            <p>
              {feeText(confirm.plan.monthly_price)} ·{' '}
              {minutesText(confirm.plan.minutes_per_month, confirm.plan.rate_per_minute)}.
            </p>
            <p className="bl-muted">{changeWhen(current, confirm.plan)}</p>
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
                    current ? changePlan(confirm.plan.id) : subscribe(confirm.plan.id),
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

const defaultPlanName = (plans: Plan[]) => plans.find((p) => p.is_default)?.name ?? 'Starter';

/** When a plan change takes effect, in words. */
function changeWhen(current: Subscription | null, plan: Plan) {
  if (!current)
    return plan.monthly_price
      ? `It starts now. The first month's invoice (${ugx(plan.monthly_price)}) is sent today.`
      : 'It starts now. You pay only for the minutes used, at the end of each month.';
  if (plan.id === current.plan.id) return 'You keep this plan; the change you asked for is undone.';
  if (plan.monthly_price > current.price)
    return `It starts now: a new month begins today with ${minutes(plan.minutes_per_month)} included. Today's invoice has the first month (${ugx(plan.monthly_price)}) and any minutes used so far this month.`;
  return `It starts on ${formatDay(current.current_period_end)}, when this month ends. Until then you keep your current plan.`;
}

function CurrentPlan({
  current,
  trial,
  version,
  hidePlans,
  onShowPlans,
  onCancel,
  onKeep,
  busy,
}: {
  current: Subscription;
  trial: TrialCalls;
  version: number;
  hidePlans: boolean;
  onShowPlans: () => void;
  onCancel: () => void;
  onKeep: () => void;
  busy: boolean;
}) {
  const ends = formatDay(current.current_period_end);
  return (
    <section className="bl-card bl-current" aria-label="Your plan">
      <div className="bl-badges">
        <span className={`bl-badge bl-badge--${current.status}`}>{current.status_label}</span>
        {current.cancel_at_period_end && (
          <span className="bl-badge bl-badge--cancelled">Stops on {ends}</span>
        )}
      </div>
      <h2>{current.plan.name} plan</h2>
      <p className="bl-muted">
        {feeText(current.price)} · {minutesText(current.minutes_per_month, current.rate_per_minute)}
      </p>

      <UsageMeter reload={version} />

      {trial.calls_left > 0 && (
        <p className="bl-trial" data-testid="trial-calls">
          <Gift size={16} aria-hidden="true" /> Free trial calls:{' '}
          <strong>{trial.calls_left}</strong> of {trial.calls_total} left. Each is free for the
          first {trial.minutes_per_call} minutes.
        </p>
      )}

      <ul className="bl-facts">
        <li>
          <CalendarClock size={16} aria-hidden="true" />
          This month: {formatDay(current.current_period_start)} to {ends}. Your next invoice is sent
          on {ends}.
        </li>
        {current.cancel_at_period_end ? (
          <li className="bl-warn">
            Your {current.plan.name} plan stops on {ends}. You then move to the{' '}
            {current.next_plan?.name ?? 'Starter'} plan: no monthly fee, every minute charged. You
            can keep your plan until then.
          </li>
        ) : (
          current.next_plan && (
            <li>
              Changing to the {current.next_plan.name} plan from {ends}.
            </li>
          )
        )}
        {current.status === 'past_due' && (
          <li className="bl-warn">
            An invoice is overdue. Please pay it by bank transfer or Airtel Money (see Invoices). If
            it is still unpaid 14 days after its due date, your staff&rsquo;s calls are paused until
            it is paid.
          </li>
        )}
        <li>
          <Users size={16} aria-hidden="true" />
          Sessions over {LONG_CALL_HOURS} hours are split into {LONG_CALL_HOURS}-hour blocks, each
          with its own interpreter. Book them in advance.
        </li>
        <li>
          <ShieldCheck size={16} aria-hidden="true" />
          If calls are ever paused for an unpaid invoice, 2 emergency calls can still be made.
        </li>
      </ul>

      <div className="bl-actions">
        {current.cancel_at_period_end ? (
          <button type="button" className="bl-btn bl-btn--primary" disabled={busy} onClick={onKeep}>
            {busy ? 'Saving…' : 'Keep my plan'}
          </button>
        ) : (
          current.price > 0 && (
            <button type="button" className="bl-btn bl-btn--danger-text" onClick={onCancel}>
              Cancel plan
            </button>
          )
        )}
        {hidePlans && (
          <button type="button" className="bl-btn" onClick={onShowPlans}>
            Change plan
          </button>
        )}
      </div>
    </section>
  );
}

function PlanCard({
  plan,
  current,
  busy,
  onChoose,
  onError,
}: {
  plan: Plan;
  current: Subscription | null;
  busy: boolean;
  onChoose: () => void;
  onError: (message: string) => void;
}) {
  const isCurrent = current?.plan.id === plan.id;
  const isNext = current?.next_plan?.id === plan.id;
  const label = !current
    ? 'Choose'
    : isCurrent
      ? current.next_plan
        ? 'Keep this plan'
        : 'Your plan'
      : isNext
        ? `From ${formatDay(current.current_period_end)}`
        : plan.monthly_price > current.price
          ? 'Upgrade now'
          : `Switch from ${formatDay(current.current_period_end)}`;
  const disabled = busy || (isCurrent && !current?.next_plan) || isNext;
  return (
    <article
      className={`bl-card bl-plan${isCurrent ? ' bl-plan--current' : ''}`}
      data-testid="plan"
    >
      <div className="bl-plan__title">
        <h3>{plan.name}</h3>
        {isCurrent && <span className="bl-badge bl-badge--active">Current plan</span>}
      </div>
      {plan.description && <p className="bl-muted">{plan.description}</p>}
      <p className="bl-price">
        {plan.monthly_price ? ugx(plan.monthly_price) : 'No fee'}
        <small>{plan.monthly_price ? ' / month' : ' · pay as you go'}</small>
      </p>
      <p>{minutesText(plan.minutes_per_month, plan.rate_per_minute)}</p>
      {plan.features.length > 0 && (
        <ul className="bl-features">
          {plan.features.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="bl-btn bl-btn--primary"
        disabled={disabled}
        onClick={onChoose}
      >
        {label}
      </button>
      {plan.monthly_price > 0 && (
        <button
          type="button"
          className="bl-link"
          onClick={() =>
            void downloadPdf(proformaPath(plan.id), `SignConnect-proforma-${plan.name}.pdf`).catch(
              (err) => onError(describeError(err)),
            )
          }
        >
          <Download size={14} aria-hidden="true" /> Download proforma invoice
        </button>
      )}
    </article>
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

/** The minutes on the plan card: it loads the usage itself, and shows nothing without a plan. */
function UsageMeter({ reload }: { reload: number }) {
  const { usage } = useUsage(reload);
  return usage ? <UsageMeterView usage={usage} /> : null;
}

/** This month's minutes: the included ones used (with a bar), or the minutes charged on pay as you go. */
function UsageMeterView({ usage }: { usage: Usage }) {
  const ends = formatDay(usage.window_end);
  const level = usage.extra > 0 ? 'full' : usage.low ? 'high' : 'ok';
  return (
    <div className="bl-meter" data-testid="usage-meter">
      {usage.included > 0 ? (
        <>
          <div className="bl-meter__top">
            <strong>
              {usage.used.toLocaleString('en-US')} of {minutes(usage.included)} used
            </strong>
            <span className="bl-muted">
              This month · {usage.days_left} day{usage.days_left === 1 ? '' : 's'} left
            </span>
          </div>
          <div
            className={`bl-meter__bar bl-meter__bar--${level}`}
            role="progressbar"
            aria-label="Included minutes used"
            aria-valuemin={0}
            aria-valuemax={usage.included}
            aria-valuenow={Math.min(usage.used, usage.included)}
          >
            <span style={{ width: `${usage.percent}%` }} />
          </div>
          {usage.low && usage.extra === 0 && (
            <p className="bl-warn bl-meter__note">
              Only {minutes(usage.remaining)} left. Please renew your minutes to keep the service
              running: after that, calls are charged at {ugx(usage.rate)} a minute until {ends}.
            </p>
          )}
          {usage.extra > 0 && (
            <p className="bl-warn bl-meter__note">
              {minutes(usage.extra)} beyond the included ones so far: {ugx(usage.extra_charge)} on
              your invoice on {ends}. Calls carry on as normal.
            </p>
          )}
        </>
      ) : (
        <div className="bl-meter__top">
          <strong>{minutes(usage.used)} this month</strong>
          <span className="bl-muted">
            {ugx(usage.extra_charge)} so far, on your invoice on {ends}
          </span>
        </div>
      )}
      {(usage.credited ?? 0) > 0 && (
        <p className="bl-muted bl-meter__note" data-testid="usage-credited">
          Includes {usage.credited} minute{usage.credited === 1 ? '' : 's'} given back by
          SignConnect.
        </p>
      )}
      {usage.long_calls > 0 && (
        <p className="bl-muted bl-meter__note">
          Includes {usage.long_calls} call{usage.long_calls === 1 ? '' : 's'} over {LONG_CALL_HOURS}{' '}
          hours, counted double (2 interpreters).
        </p>
      )}
      {usage.limited && (
        <p className="bl-limited" role="status" data-testid="usage-limited">
          Calls are paused until an overdue invoice is paid (see Invoices).{' '}
          {usage.emergency_calls_left
            ? `${usage.emergency_calls_left} emergency call${usage.emergency_calls_left === 1 ? '' : 's'} can still be made.`
            : 'The emergency calls allowed until then have been used.'}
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
          This month: {formatDay(usage.window_start)} to {formatDay(usage.window_end)}
        </h2>
        <UsageMeterView usage={usage} />
        <p className="bl-muted bl-small">
          A call counts from when the interpreter joins to when it ends, to the nearest minute.
          Every minute counts once. The first {usage.trial.calls_total} calls are free trial calls:
          free for the first {usage.trial.minutes_per_call} minutes ({usage.trial.calls_left} left).
        </p>
      </section>

      <section className="bl-card" aria-labelledby="bl-by-staff">
        <h2 id="bl-by-staff" className="bl-card__title">
          By staff member
        </h2>
        {usage.by_staff.length === 0 ? (
          <p className="bl-muted">No calls yet this month.</p>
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
                <span className="bl-muted">
                  {row.sessions} call{row.sessions === 1 ? '' : 's'}
                </span>
                <span className="bl-amount">{row.minutes.toLocaleString('en-US')} min</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {usage.sessions.length > 0 && (
        <section className="bl-card" aria-labelledby="bl-usage-sessions">
          <h2 id="bl-usage-sessions" className="bl-card__title">
            Calls this month
          </h2>
          <ul className="bl-list">
            {usage.sessions.map((s) => (
              <li key={s.id} className="bl-row bl-row--usage" data-testid="usage-session">
                <div>
                  <strong>{s.staff}</strong>
                  <small>
                    {formatDay(s.ended_at)} · {s.minutes} min
                    {s.counted !== s.minutes && ` (counts as ${s.counted})`}
                  </small>
                </div>
                <span className="bl-badges">
                  {s.emergency && (
                    <span className="bl-badge bl-badge--overdue">
                      <Siren size={12} aria-hidden="true" /> Emergency
                    </span>
                  )}
                  {s.long_call && <span className="bl-badge bl-badge--issued">2 interpreters</span>}
                  {s.trial && <span className="bl-badge bl-badge--active">Free trial call</span>}
                </span>
                <span className="bl-amount">{s.counted.toLocaleString('en-US')} min</span>
              </li>
            ))}
          </ul>
        </section>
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
        <FileText size={16} aria-hidden="true" /> Pay each invoice by <strong>bank transfer</strong>{' '}
        or to our <strong>Airtel Money merchant account</strong>, quoting the invoice number as the
        payment reference. The bank details and merchant code are on the invoice.
      </p>
      {downloadError && (
        <p className="bl-error" role="alert">
          {downloadError}
        </p>
      )}
      {state.invoices.length === 0 ? (
        <p className="bl-muted" data-testid="no-invoices">
          <strong>No invoices yet.</strong> SignConnect sends your invoices automatically at the end
          of each month (and straight away when you move to a plan with a monthly fee). You get each
          one by email and find it here. You never need to create or send an invoice.
        </p>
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
              <span className="bl-badges">
                <span className={`bl-badge bl-badge--${invoice.status}`}>
                  {invoice.status_label}
                </span>
                {invoice.wht_certificate_due && (
                  <span className="bl-badge bl-badge--overdue">Send WHT certificate</span>
                )}
              </span>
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
