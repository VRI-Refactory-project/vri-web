import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { describeError } from '../../services/api';
import { formatDay, ugx } from '../../services/billing';
import {
  creditMinutes,
  getOverview,
  type InstitutionRow,
  type Overview,
} from '../../services/money';
import './money.css';

const REVENUE = [
  { key: 'invoiced', label: 'Invoiced to institutions', slot: 1 },
  { key: 'paid', label: 'Paid by institutions', slot: 2 },
  { key: 'deaf_calls', label: 'Deaf users’ calls', slot: 3 },
] as const;

const monthName = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

const minutesText = (row: InstitutionRow) =>
  row.included
    ? `${row.used.toLocaleString('en-US')} of ${row.included.toLocaleString('en-US')}`
    : `${row.used.toLocaleString('en-US')} used`;

/**
 * The Overview tab: every institution's month at a glance (plan, minutes, what it owes, whether calls are
 * paused), revenue for the last six months, and minutes given back to institutions (e.g. for a failed call).
 */
export function OverviewPanel() {
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [crediting, setCrediting] = useState<InstitutionRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    getOverview().then(
      (d) => !cancelled && setData(d),
      (err) => !cancelled && setError(describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  if (error)
    return (
      <p className="bl-error" role="alert">
        {error}
      </p>
    );
  if (!data) return <p className="bl-muted">Loading the overview…</p>;

  const top = Math.max(1, ...data.revenue.flatMap((m) => REVENUE.map((r) => m[r.key])));

  return (
    <div className="ov">
      <section className="bl-card" aria-labelledby="ov-inst-title">
        <h2 id="ov-inst-title">Institutions this month</h2>
        {data.institutions.length === 0 ? (
          <p className="bl-muted">No approved institutions yet.</p>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th scope="col">Institution</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Minutes</th>
                  <th scope="col" className="mp-num">
                    Owed
                  </th>
                  <th scope="col">Last paid</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.institutions.map((row) => (
                  <tr key={row.id} data-testid="overview-institution">
                    <td>
                      {row.name}
                      {(row.overdue || row.paused) && (
                        <span className="ov-flags">
                          {row.overdue && (
                            <span className="bl-badge bl-badge--overdue">Overdue</span>
                          )}
                          {row.paused && (
                            <span className="bl-badge bl-badge--cancelled">Calls paused</span>
                          )}
                        </span>
                      )}
                    </td>
                    <td>{row.plan || '—'}</td>
                    <td>
                      {minutesText(row)}
                      {row.credited > 0 && <small>{row.credited} credited</small>}
                      {row.extra > 0 && (
                        <small>{row.extra.toLocaleString('en-US')} charged extra</small>
                      )}
                    </td>
                    <td className="mp-num">
                      {row.owed ? ugx(row.owed) : '—'}
                      {row.unpaid_count > 0 && (
                        <small>
                          {row.unpaid_count} invoice{row.unpaid_count === 1 ? '' : 's'}
                        </small>
                      )}
                    </td>
                    <td>{row.last_paid ? formatDay(row.last_paid) : 'Never'}</td>
                    <td>
                      <button type="button" className="mp-link" onClick={() => setCrediting(row)}>
                        Give minutes back
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bl-card" aria-labelledby="ov-rev-title">
        <h2 id="ov-rev-title">Revenue by month</h2>
        <ul className="mp-legend ov-legend" aria-label="Legend">
          {REVENUE.map((r) => (
            <li key={r.key}>
              <span className={`mp-swatch mp-series-${r.slot}`} aria-hidden="true" />
              <span>{r.label}</span>
            </li>
          ))}
        </ul>
        <div className="mp-table-wrap">
          <table className="mp-table" data-testid="overview-revenue">
            <thead>
              <tr>
                <th scope="col">Month</th>
                {REVENUE.map((r) => (
                  <th key={r.key} scope="col" className="mp-num">
                    {r.label}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">Chart</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.revenue.map((m) => (
                <tr key={m.month}>
                  <th scope="row">{monthName(m.month)}</th>
                  {REVENUE.map((r) => (
                    <td key={r.key} className="mp-num">
                      {ugx(m[r.key])}
                    </td>
                  ))}
                  <td aria-hidden="true">
                    <span className="ov-bars">
                      {REVENUE.map((r) => (
                        <span
                          key={r.key}
                          className={`ov-bar mp-series-${r.slot}`}
                          style={{
                            width: `${Math.max(m[r.key] ? 2 : 0, (m[r.key] / top) * 100)}%`,
                          }}
                          title={`${r.label}, ${monthName(m.month)}: ${ugx(m[r.key])}`}
                        />
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bl-card" aria-labelledby="ov-credit-title">
        <h2 id="ov-credit-title">Minutes given back</h2>
        {data.credits.length === 0 ? (
          <p className="bl-muted">None yet.</p>
        ) : (
          <ul className="bl-list">
            {data.credits.map((c) => (
              <li key={c.id} className="bl-row" data-testid="overview-credit">
                <div>
                  <strong>
                    {c.institution}: {c.minutes} minutes
                  </strong>
                  <small>
                    {c.reason} · {formatDay(c.created_at)}
                    {c.by && ` · by ${c.by}`}
                  </small>
                </div>
                <span className={`bl-badge ${c.applied ? 'bl-badge--paid' : 'bl-badge--issued'}`}>
                  {c.applied ? 'On an invoice' : 'This month'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {crediting && (
        <CreditDialog
          institution={crediting}
          onClose={() => setCrediting(null)}
          onSaved={() => {
            setCrediting(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}

function CreditDialog({
  institution,
  onClose,
  onSaved,
}: {
  institution: InstitutionRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [minutes, setMinutes] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await creditMinutes(institution.id, Math.round(Number(minutes) || 0), reason.trim());
      onSaved();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Give minutes back" onClose={busy ? undefined : onClose}>
      <form className="bl-dialog bl-form" onSubmit={(e) => void save(e)}>
        <h2>Give minutes back to {institution.name}</h2>
        <p className="bl-muted">
          They come off the minutes charged when this month closes, and the invoice lists them.
        </p>
        <label>
          Minutes
          <input
            type="number"
            min={1}
            required
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <label>
          Reason
          <input
            required
            maxLength={200}
            placeholder="e.g. Failed call on 3 Dec"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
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
            {busy ? 'Saving…' : 'Give minutes back'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
