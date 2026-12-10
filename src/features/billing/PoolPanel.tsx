import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeftRight, Check, Download, Landmark, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import { downloadPdf, formatDay, MONEY_ACCOUNTS, type MoneyAccount } from '../../services/billing';
import {
  getMovements,
  getPool,
  moneyExportPath,
  recordTransfer,
  setOpeningBalance,
  type Movement,
  type Pool,
} from '../../services/money';
import './money.css';
import './pool.css';

const todayIso = () => new Date().toLocaleDateString('en-CA');
/** 1234567 -> "1,234,567" (as in the mockup: the page says the figures are UGX). */
const n = (amount: number) => Math.round(amount).toLocaleString('en-US');
const monthKey = (iso: string) => iso.slice(0, 7);
const monthName = (iso: string, withYear = false) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', {
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
  });
const short = (amount: number) =>
  amount >= 1_000_000
    ? `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
    : amount >= 1000
      ? `${Math.round(amount / 1000)}k`
      : n(amount);
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

/** Whose money it is, in the mockup's order and colours (the amount is always written beside each). */
const WHOSE = [
  {
    key: 'interpreters',
    label: 'Owed to interpreters',
    color: '#13836f',
    note: 'Their earnings, including those not withdrawable yet. Not SignConnect’s to spend.',
  },
  {
    key: 'deaf_users',
    label: 'Deaf users’ balances',
    color: '#f2b84b',
    note: 'Topped up, not used yet. Theirs until they call (or ask for a refund).',
  },
  {
    key: 'signconnect',
    label: 'SignConnect’s share',
    color: '#382c77',
    note: 'Plan fees and margin on calls. Free to spend.',
  },
] as const;

type Dialog = { kind: 'opening'; account: MoneyAccount } | { kind: 'transfer' } | null;

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const width = max > 0 ? Math.max(value > 0 ? 2 : 0, (Math.max(0, value) / max) * 100) : 0;
  return (
    <div className="pv-bar" aria-hidden="true">
      <div style={{ width: `${width}%`, background: color }} />
    </div>
  );
}

function Line({
  label,
  detail,
  amount,
  max,
  color,
}: {
  label: string;
  detail?: string;
  amount: number;
  max: number;
  color: string;
}) {
  return (
    <div className="pv-line">
      <div className="pv-line__text">
        <span>
          <strong>{label}</strong>
          {detail && <span className="pv-muted"> · {detail}</span>}
        </span>
        <span className="pv-num pv-strong">{n(amount)}</span>
      </div>
      <Bar value={amount} max={max} color={color} />
    </div>
  );
}

function Note({ tone, children }: { tone: 'good' | 'warn' | 'dark-good'; children: ReactNode }) {
  return (
    <div className={`pv-note pv-note--${tone}`}>
      {tone === 'warn' ? (
        <AlertTriangle size={20} aria-hidden="true" />
      ) : (
        <Check size={20} aria-hidden="true" />
      )}
      <div>{children}</div>
    </div>
  );
}

/**
 * The Pool tab (the agreed mockup): what SignConnect's accounts hold and whose money it is, the interpreter
 * payouts due, the month's money in and out and how the balance moved, unpaid invoices, what each
 * interpreter is owed, where SignConnect's share comes from, and the latest movements. Interpreters
 * withdraw when they choose (each earning 14 days after the call; institution calls once paid), and an
 * administrator sends each payout from the Payouts page.
 */
export function PoolPanel() {
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const [pool, setPool] = useState<Pool | null>(null);
  const [movements, setMovements] = useState<Movement[] | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [allInterpreters, setAllInterpreters] = useState(false);
  const [onlyPending, setOnlyPending] = useState(false);
  const [allMovements, setAllMovements] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getPool(month), getMovements()]).then(
      ([p, m]) => {
        if (cancelled) return;
        setPool(p);
        setMovements(m.movements);
        setError('');
      },
      (err) => !cancelled && setError(describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [month, version]);

  if (error && !pool)
    return (
      <p className="bl-error" role="alert">
        {error}
      </p>
    );
  if (!pool) return <p className="bl-muted">Loading the pool…</p>;

  const done = () => {
    setDialog(null);
    setVersion((v) => v + 1);
  };
  const shown = monthKey(pool.month);
  const latest = pool.months[pool.months.length - 1] ?? pool.month;
  const isCurrent = shown === monthKey(latest);
  const monthLabel = monthName(pool.month);
  const whose = WHOSE.map((w) => ({ ...w, value: pool.whose[w.key] }));
  const chartTotal = whose.reduce((total, w) => total + Math.max(0, w.value), 0);
  let from = 0;
  const gap = chartTotal ? 0.5 : 0;
  const stops = whose
    .map((w) => {
      const size = chartTotal ? (Math.max(0, w.value) / chartTotal) * 100 : 0;
      const end = Math.max(from, from + size - gap);
      const stop = `${w.color} ${from}% ${end}%, #ffffff ${end}% ${from + size}%`;
      from += size;
      return stop;
    })
    .join(', ');
  const p = pool.payouts;
  const m = pool.this_month;
  const inMax = Math.max(m.invoice_payments.amount, m.topups.amount);
  const outMax = Math.max(m.interpreter_payouts.amount, m.refunds.amount, m.charges.amount);
  const share = pool.share_sources;
  const shareMax = Math.max(share.plan_fees, share.institution_minutes, share.deaf_calls, 0);
  const interpreters = pool.interpreters.filter((r) => !onlyPending || r.pending > 0);
  const listed = allInterpreters ? interpreters : interpreters.slice(0, 5);
  const rest = interpreters.slice(listed.length);
  const total = (rows: typeof interpreters, key: 'available' | 'pending') =>
    rows.reduce((sum, r) => sum + r[key], 0);
  const airtel = pool.accounts.find((a) => a.account === 'airtel_merchant');
  const moves = allMovements ? (movements ?? []) : (movements ?? []).slice(0, 5);

  const exportCsv = async () => {
    setExporting(true);
    setError('');
    try {
      await downloadPdf(moneyExportPath(shown), `SignConnect-money-${shown}.xlsx`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="pv">
      <header className="pv-header">
        <span className="pv-muted">
          Updated{' '}
          {new Date(pool.as_of).toLocaleString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
        <div className="pv-header__actions">
          <div className="pv-switch" role="group" aria-label="Month">
            {pool.months.slice(-3).map((iso) => (
              <button
                key={iso}
                type="button"
                aria-pressed={monthKey(iso) === shown}
                onClick={() => setMonth(monthKey(iso))}
              >
                {monthName(iso, iso === latest)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="pv-button"
            onClick={() => void exportCsv()}
            disabled={exporting}
          >
            <Download size={18} aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Export for accountant'}
          </button>
        </div>
      </header>

      {error && (
        <p className="bl-error" role="alert">
          {error}
        </p>
      )}
      {!pool.opening_balances_set && (
        <p className="bl-banner" role="note">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>
            <strong>Enter each account&rsquo;s balance from its statement</strong> so these figures
            start from the real amounts. Use &ldquo;Set opening balance&rdquo; under each account.
          </span>
        </p>
      )}
      {pool.opening_balances_set && pool.short_by > 0 && (
        <p className="bl-banner mp-short" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>
            <strong>The accounts hold UGX {n(pool.short_by)} less than is owed</strong> to
            interpreters and Deaf users. Check that every payment and payout has been recorded.
          </span>
        </p>
      )}

      {/* Row 1: what is held + payouts due */}
      <div className="pv-row">
        <section className="pv-card pv-held" aria-labelledby="pv-held-h">
          <div className="pv-held__top">
            <div>
              <h2 id="pv-held-h" className="pv-label">
                Money in SignConnect&rsquo;s accounts
              </h2>
              <div className="pv-num pv-big" data-testid="pool-held">
                UGX {n(pool.held)}
              </div>
            </div>
            <div className="pv-accounts">
              {pool.accounts.map((a) => (
                <div
                  key={a.account}
                  className="pv-account"
                  data-testid={`pool-account-${a.account}`}
                >
                  {a.account === 'bank' ? (
                    <Landmark size={22} aria-hidden="true" />
                  ) : (
                    <Smartphone size={22} aria-hidden="true" />
                  )}
                  <div>
                    <div className="pv-label">
                      {a.account === 'bank' ? 'Bank account' : 'Airtel merchant · pool'}
                    </div>
                    <div className="pv-num pv-strong">{n(a.balance)}</div>
                    <small className="pv-muted">
                      {a.opening_balance
                        ? `From ${n(a.opening_balance.amount)} on ${formatDay(a.opening_balance.date)}`
                        : 'No opening balance yet'}
                    </small>
                    <button
                      type="button"
                      className="mp-link"
                      onClick={() => setDialog({ kind: 'opening', account: a.account })}
                    >
                      {a.opening_balance ? 'Correct opening balance' : 'Set opening balance'}
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="pv-button pv-button--small"
                onClick={() => setDialog({ kind: 'transfer' })}
              >
                <ArrowLeftRight size={16} aria-hidden="true" /> Move money
              </button>
            </div>
          </div>

          <div className="pv-whose">
            <div className="pv-whose__title">Whose money is it?</div>
            <div
              role="img"
              aria-label={`Pie chart: ${whose
                .map((w) => `${w.label} ${percent(Math.max(0, w.value), chartTotal)}%`)
                .join(', ')} of UGX ${n(pool.held)}`}
              className="pv-donut"
              style={{ background: chartTotal ? `conic-gradient(${stops})` : '#eef0f7' }}
            >
              <div className="pv-donut__hole">
                <span className="pv-label">Total held</span>
                <span className="pv-num pv-donut__total">{short(pool.held)}</span>
                <span className="pv-label">UGX</span>
              </div>
            </div>
            <ul className="pv-legend" data-testid="pool-whose">
              {whose.map((w) => (
                <li key={w.key}>
                  <span className="pv-swatch" style={{ background: w.color }} aria-hidden="true" />
                  <div>
                    <strong>{w.label}</strong>
                    <div className="pv-num pv-legend__amount">
                      {n(w.value)}{' '}
                      <span className="pv-muted">{percent(Math.max(0, w.value), chartTotal)}%</span>
                    </div>
                    <div className="pv-muted pv-small">{w.note}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="pv-card pv-payout" aria-labelledby="pv-payout-h">
          <div className="pv-payout__top">
            <h2 id="pv-payout-h">Interpreter payouts due</h2>
            <span className="pv-pill">next 14 days</span>
          </div>
          <div>
            <div className="pv-num pv-payout__big" data-testid="pool-due">
              UGX {n(p.due)}
            </div>
            <div className="pv-payout__sub">
              {n(p.waiting_amount)} asked for ({p.waiting_count} payout
              {p.waiting_count === 1 ? '' : 's'}) + {n(p.withdrawable_within_14_days)} that can be
              withdrawn in the next 14 days
            </div>
          </div>
          {p.keeps_after >= 0 ? (
            <Note tone="dark-good">
              Covered. After paying, the accounts keep{' '}
              <strong className="pv-num">{n(p.keeps_after)}</strong> (Deaf balances +
              SignConnect&rsquo;s share).
            </Note>
          ) : (
            <Note tone="warn">
              Not covered: the accounts are <strong className="pv-num">{n(-p.keeps_after)}</strong>{' '}
              short of what is due.
            </Note>
          )}
          {p.move_to_airtel > 0 && (
            <Note tone="warn">
              The Airtel merchant holds only{' '}
              <strong className="pv-num">{n(airtel?.balance ?? 0)}</strong>. Move{' '}
              <strong className="pv-num">{n(p.move_to_airtel)}</strong> into it from the bank before
              paying.
            </Note>
          )}
          <Link to="/dashboard/admin/payouts" className="pv-payout__link">
            Open Payouts
          </Link>
        </section>
      </div>

      {/* Row 2: in / out / balance */}
      <div className="pv-grid">
        <section className="pv-card" aria-labelledby="pv-in-h">
          <div className="pv-card__head">
            <h2 id="pv-in-h">Money in · {monthLabel}</h2>
            <span className="pv-num pv-in pv-total">+{n(m.money_in)}</span>
          </div>
          <Line
            label="Institution invoices paid"
            detail={[String(m.invoice_payments.count), ...m.invoice_payments.accounts].join(' · ')}
            amount={m.invoice_payments.amount}
            max={inMax}
            color="#13836f"
          />
          <Line
            label="Deaf users’ top-ups"
            detail={[String(m.topups.count), ...m.topups.accounts].join(' · ')}
            amount={m.topups.amount}
            max={inMax}
            color="#13836f"
          />
          <div className="pv-foot">
            Plus <strong className="pv-num">{n(m.wht_withheld)}</strong> tax withheld (WHT 6%) paid
            to URA by institutions.
            {pool.certificates_due > 0 &&
              ` ${pool.certificates_due} certificate${pool.certificates_due === 1 ? '' : 's'} still due.`}
          </div>
        </section>

        <section className="pv-card" aria-labelledby="pv-out-h">
          <div className="pv-card__head">
            <h2 id="pv-out-h">Money out · {monthLabel}</h2>
            <span className="pv-num pv-out pv-total">−{n(m.money_out)}</span>
          </div>
          <Line
            label="Interpreter payouts"
            detail={`${m.interpreter_payouts.people} interpreter${m.interpreter_payouts.people === 1 ? '' : 's'}`}
            amount={m.interpreter_payouts.amount}
            max={outMax}
            color="#b52e4b"
          />
          <Line
            label="Refunds to Deaf users"
            detail={String(m.refunds.count)}
            amount={m.refunds.amount}
            max={outMax}
            color="#b52e4b"
          />
          <Line
            label="Charges for moving money"
            amount={m.charges.amount}
            max={outMax}
            color="#b52e4b"
          />
          <div className="pv-foot">
            Interpreters withdraw when they choose: each earning 14 days after the call (institution
            calls once the invoice is paid). Transfer charges on payouts are theirs.
          </div>
        </section>

        <section className="pv-card" aria-labelledby="pv-bal-h">
          <h2 id="pv-bal-h">How the balance moved</h2>
          <dl className="pv-moved" data-testid="pool-moved">
            <div>
              <dt>Held on {formatDay(m.from)}</dt>
              <dd className="pv-num">{n(pool.balance_moved.start)}</dd>
            </div>
            <div>
              <dt>+ Money in</dt>
              <dd className="pv-num pv-in">{n(m.money_in)}</dd>
            </div>
            <div className="pv-moved__rule">
              <dt>− Money out</dt>
              <dd className="pv-num pv-out">{n(m.money_out)}</dd>
            </div>
            <div className="pv-moved__total">
              <dt>{isCurrent ? 'Held today' : `Held on ${formatDay(m.to)}`}</dt>
              <dd className="pv-num">{n(pool.balance_moved.end)}</dd>
            </div>
          </dl>
          <div className="pv-note pv-note--good pv-note--small">
            <Check size={16} aria-hidden="true" />
            <div>Check this against the bank and Airtel merchant statements.</div>
          </div>
        </section>
      </div>

      {/* Row 3: still to come in */}
      <section className="pv-card pv-card--table" aria-labelledby="pv-due-h">
        <div className="pv-table-head">
          <div>
            <h2 id="pv-due-h">Still to come in · unpaid institution invoices</h2>
            <p className="pv-muted">
              Not in the accounts yet. The interpreters&rsquo; share of these stays{' '}
              <strong>Pending</strong> until the invoice is paid, then can be withdrawn 14 days
              after each call.
            </p>
          </div>
          <div className="pv-stats">
            <div>
              <div className="pv-label">Owed by institutions</div>
              <div className="pv-num pv-stat">{n(pool.coming_in.unpaid_invoices)}</div>
            </div>
            <div>
              <div className="pv-label">Interpreters waiting on it</div>
              <div className="pv-num pv-stat pv-in">{n(pool.coming_in.interpreters_share)}</div>
            </div>
          </div>
        </div>
        {pool.coming_in.invoices.length === 0 ? (
          <p className="pv-muted pv-pad">No unpaid invoices.</p>
        ) : (
          <div className="pv-scroll">
            <table className="pv-table" data-testid="pool-unpaid">
              <thead>
                <tr>
                  <th scope="col">Institution</th>
                  <th scope="col">Invoice</th>
                  <th scope="col">Due</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="r">
                    Amount
                  </th>
                  <th scope="col" className="r">
                    Interpreters&rsquo; share
                  </th>
                </tr>
              </thead>
              <tbody>
                {pool.coming_in.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="pv-strong">{inv.institution}</td>
                    <td>
                      {inv.number} · {inv.label}
                    </td>
                    <td>{formatDay(inv.due_date)}</td>
                    <td>
                      {inv.status === 'overdue' ? (
                        <span className="pv-tag pv-tag--overdue">
                          Overdue {inv.days_overdue} day{inv.days_overdue === 1 ? '' : 's'}
                        </span>
                      ) : (
                        <span className="pv-tag">Issued</span>
                      )}
                    </td>
                    <td className="r">{n(inv.amount)}</td>
                    <td className="r">{n(inv.interpreters_share)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total</td>
                  <td className="r">{n(pool.coming_in.unpaid_invoices)}</td>
                  <td className="r">
                    {n(pool.coming_in.invoices.reduce((sum, i) => sum + i.interpreters_share, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Row 4: interpreters */}
      <section id="interpreters" className="pv-card pv-card--table" aria-labelledby="pv-int-h">
        <div className="pv-table-head">
          <div>
            <h2 id="pv-int-h">What each interpreter is owed</h2>
            <p className="pv-muted">
              <strong>Available</strong>: can be withdrawn now. <strong>Pending</strong>: inside its
              14 days, or waiting for an institution to pay its invoice. Interpreters cash out to
              mobile money or a bank account; the transfer charge is theirs.
            </p>
          </div>
          <div className="pv-switch pv-switch--soft" role="group" aria-label="Show">
            <button type="button" aria-pressed={!onlyPending} onClick={() => setOnlyPending(false)}>
              All {pool.interpreters.length}
            </button>
            <button type="button" aria-pressed={onlyPending} onClick={() => setOnlyPending(true)}>
              With pending
            </button>
          </div>
        </div>
        {interpreters.length === 0 ? (
          <p className="pv-muted pv-pad">No interpreter is owed anything.</p>
        ) : (
          <div className="pv-scroll">
            <table className="pv-table" data-testid="pool-interpreters">
              <thead>
                <tr>
                  <th scope="col">Interpreter</th>
                  <th scope="col" className="r">
                    Calls · {monthLabel}
                  </th>
                  <th scope="col" className="r">
                    Available now
                  </th>
                  <th scope="col" className="r">
                    Pending
                  </th>
                  <th scope="col">Paid to</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((r, index) => (
                  <tr key={r.id}>
                    <td>
                      <span className="pv-person">
                        <span className={`pv-avatar pv-avatar--${index % 3}`} aria-hidden="true">
                          {initials(r.name)}
                        </span>
                        <span className="pv-strong">{r.name}</span>
                      </span>
                    </td>
                    <td className="r">{r.calls}</td>
                    <td className="r pv-strong">{n(r.available)}</td>
                    <td className="r pv-muted">{n(r.pending)}</td>
                    <td>{r.paid_to || <span className="pv-muted">Not set yet</span>}</td>
                  </tr>
                ))}
                {rest.length > 0 && (
                  <tr>
                    <td colSpan={2}>
                      <button
                        type="button"
                        className="mp-link pv-inline"
                        onClick={() => setAllInterpreters(true)}
                      >
                        {rest.length} more interpreter{rest.length === 1 ? '' : 's'}
                      </button>
                    </td>
                    <td className="r pv-strong">{n(total(rest, 'available'))}</td>
                    <td className="r pv-muted">{n(total(rest, 'pending'))}</td>
                    <td />
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>
                    Total · {interpreters.length} interpreter{interpreters.length === 1 ? '' : 's'}
                  </td>
                  <td className="r">{n(total(interpreters, 'available'))}</td>
                  <td className="r">{n(total(interpreters, 'pending'))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Row 5: SignConnect's share + recent movements */}
      <div className="pv-grid pv-grid--wide">
        <section className="pv-card" aria-labelledby="pv-share-h">
          <div>
            <h2 id="pv-share-h">Where SignConnect&rsquo;s share comes from</h2>
            <p className="pv-muted">
              UGX {n(pool.whose.signconnect)} held. Earned in {monthLabel}, from invoices and calls:
            </p>
          </div>
          <Line
            label="Monthly plan fees"
            detail="Standard and Premium"
            amount={share.plan_fees}
            max={shareMax}
            color="#382c77"
          />
          <Line
            label="Margin on institution minutes"
            detail={`${share.institution_margin_percent}%`}
            amount={share.institution_minutes}
            max={shareMax}
            color="#382c77"
          />
          <Line
            label="Margin on Deaf users’ calls"
            amount={share.deaf_calls}
            max={shareMax}
            color="#382c77"
          />
        </section>

        <section className="pv-card" aria-labelledby="pv-mv-h">
          <div className="pv-card__head">
            <h2 id="pv-mv-h">Recent movements</h2>
            {(movements?.length ?? 0) > 5 && (
              <button
                type="button"
                className="mp-link pv-inline"
                onClick={() => setAllMovements((v) => !v)}
              >
                {allMovements ? 'Fewer' : 'All movements'}
              </button>
            )}
          </div>
          {moves.length === 0 ? (
            <p className="pv-muted">Nothing recorded yet.</p>
          ) : (
            <ul className="pv-moves">
              {moves.map((mv) => (
                <li key={mv.id} data-testid="movement">
                  <span className="pv-moves__date">
                    {formatDay(mv.occurred_on).replace(/ \d{4}$/, '')}
                  </span>
                  <div>
                    <div className="pv-strong">{mv.description || mv.kind_label}</div>
                    <div className="pv-muted pv-small">
                      {mv.account_label} · {mv.kind_label}
                      {mv.reference ? ` · ${mv.reference}` : ''}
                    </div>
                  </div>
                  <span className={`pv-num pv-strong ${mv.amount < 0 ? 'pv-out' : 'pv-in'}`}>
                    {mv.amount < 0 ? '−' : '+'}
                    {n(Math.abs(mv.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {dialog?.kind === 'opening' && (
        <OpeningBalanceDialog
          account={dialog.account}
          onClose={() => setDialog(null)}
          onSaved={done}
        />
      )}
      {dialog?.kind === 'transfer' && (
        <TransferDialog onClose={() => setDialog(null)} onSaved={done} />
      )}
    </div>
  );
}

const accountLabel = (id: MoneyAccount) => MONEY_ACCOUNTS.find((a) => a.id === id)?.label ?? id;

function OpeningBalanceDialog({
  account,
  onClose,
  onSaved,
}: {
  account: MoneyAccount;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await setOpeningBalance(account, Math.round(Number(amount) || 0), date);
      onSaved();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Opening balance" onClose={busy ? undefined : onClose}>
      <form className="bl-dialog bl-form" onSubmit={(e) => void save(e)}>
        <h2>Opening balance: {accountLabel(account)}</h2>
        <p className="bl-muted">
          The balance on the statement on a given day. Everything recorded from then on is added to
          it. Entering it again corrects it.
        </p>
        <label>
          Balance on the statement (UGX)
          <input
            type="number"
            min={0}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Statement date
          <input
            type="date"
            required
            max={todayIso()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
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
          <button type="submit" className="bl-btn bl-btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save opening balance'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TransferDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [from, setFrom] = useState<MoneyAccount>('bank');
  const [amount, setAmount] = useState('');
  const [charge, setCharge] = useState('0');
  const [date, setDate] = useState(todayIso);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const to: MoneyAccount = from === 'bank' ? 'airtel_merchant' : 'bank';

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await recordTransfer({
        from_account: from,
        to_account: to,
        amount: Math.round(Number(amount) || 0),
        charge: Math.round(Number(charge) || 0),
        date,
        reference: reference.trim(),
      });
      onSaved();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Move money" onClose={busy ? undefined : onClose}>
      <form className="bl-dialog bl-form" onSubmit={(e) => void save(e)}>
        <h2>Move money between the accounts</h2>
        <fieldset className="bl-pay__to">
          <legend>From</legend>
          {MONEY_ACCOUNTS.map((account) => (
            <label key={account.id} className="bl-pay__check">
              <input
                type="radio"
                name="transfer-from"
                checked={from === account.id}
                onChange={() => setFrom(account.id)}
              />
              {account.label}
            </label>
          ))}
        </fieldset>
        <p className="bl-muted" data-testid="transfer-to">
          To the {accountLabel(to).toLowerCase()}.
        </p>
        <label>
          Amount moved (UGX)
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Charge (UGX)
          <input type="number" min={0} value={charge} onChange={(e) => setCharge(e.target.value)} />
          <small>Taken from the {accountLabel(from).toLowerCase()}, on top of the amount.</small>
        </label>
        <label>
          Date
          <input
            type="date"
            required
            max={todayIso()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Reference (optional)
          <input maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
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
          <button type="submit" className="bl-btn bl-btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Record transfer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
