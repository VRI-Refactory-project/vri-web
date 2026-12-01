import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  FILTERS,
  filterHistory,
  PROVIDER_LABEL,
  STATUS_LABEL,
  type HistoryFilter,
  type PaymentRow,
} from '../../services/payments';
import { whole } from '../../services/wallet';

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const duration = (minutes: number | null) =>
  minutes === null ? '—' : `${minutes} ${minutes === 1 ? 'min' : 'mins'}`;

/** `rows` is undefined while loading. */
export function PaymentHistory({ rows }: { rows: PaymentRow[] | undefined }) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [search, setSearch] = useState('');
  const shown = useMemo(() => filterHistory(rows ?? [], filter, search), [rows, filter, search]);

  return (
    <section className="pay-card pay-history" aria-labelledby="pay-history-title">
      <h2 id="pay-history-title" className="pay-history-title">
        PAYMENT HISTORY
      </h2>

      <div className="pay-history-tools">
        <div className="pay-chips" role="group" aria-label="Filter payments">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`pay-chip${filter === f.id ? ' pay-chip--on' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="pay-search">
          <Search size={16} aria-hidden="true" />
          <span className="pay-sr">Search payments</span>
          <input
            type="search"
            placeholder="Search sessions or providers…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      {rows === undefined ? (
        <p className="pay-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="pay-empty">
          No sessions yet. Your completed sessions and what they cost will show here.
        </p>
      ) : shown.length === 0 ? (
        <p className="pay-empty">Nothing matches. Try another filter or search.</p>
      ) : (
        <table className="pay-table">
          <thead>
            <tr>
              <th scope="col">Description</th>
              <th scope="col">Date</th>
              <th scope="col">Duration</th>
              <th scope="col">Provider</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={row.id}>
                <td data-label="Description" className="pay-desc">
                  <span className="pay-num" aria-hidden="true">
                    {i + 1}.
                  </span>
                  {row.description}
                </td>
                <td data-label="Date">{DATE.format(new Date(row.date))}</td>
                <td data-label="Duration">{duration(row.duration_minutes)}</td>
                <td data-label="Provider">{row.provider ? PROVIDER_LABEL[row.provider] : '—'}</td>
                <td data-label="Amount">{row.amount === null ? '—' : whole(row.amount, 'UGX')}</td>
                <td data-label="Status">
                  <span className={`pay-badge pay-badge--${row.status}`}>
                    {STATUS_LABEL[row.status]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
