import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  FILTERS,
  filterHistory,
  pageList,
  paginate,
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
  const [page, setPage] = useState(1);
  const matching = useMemo(() => filterHistory(rows ?? [], filter, search), [rows, filter, search]);
  const { page: current, pages, start, items: shown } = paginate(matching, page);
  const goTo = (n: number) => setPage(n);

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
              className={`pay-chip pay-chip--${f.id}${filter === f.id ? ' pay-chip--on' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                setPage(1);
              }}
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
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {rows === undefined ? (
        <p className="pay-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="pay-empty">
          No sessions yet. Your completed sessions and what they cost will show here.
        </p>
      ) : matching.length === 0 ? (
        <p className="pay-empty">Nothing matches. Try another filter or search.</p>
      ) : (
        <>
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
                      {start + i + 1}.
                    </span>
                    {row.description}
                  </td>
                  <td data-label="Date">{DATE.format(new Date(row.date))}</td>
                  <td data-label="Duration">{duration(row.duration_minutes)}</td>
                  <td data-label="Provider">{row.provider ? PROVIDER_LABEL[row.provider] : '—'}</td>
                  <td data-label="Amount">
                    {row.amount === null ? '—' : whole(row.amount, 'UGX')}
                  </td>
                  <td data-label="Status">
                    <span className={`pay-badge pay-badge--${row.status}`}>
                      {STATUS_LABEL[row.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="pay-pager" aria-label="Payment history pages">
            <p className="pay-pager-count" aria-live="polite">
              Showing {start + 1}–{start + shown.length} of {matching.length}
            </p>
            {pages > 1 && (
              <div className="pay-pager-buttons">
                <button
                  type="button"
                  className="pay-page-btn"
                  disabled={current === 1}
                  onClick={() => goTo(current - 1)}
                >
                  <ChevronLeft size={16} aria-hidden="true" /> Previous
                </button>
                {pageList(current, pages).map((n, i) =>
                  n === 'gap' ? (
                    <span key={`gap-${i}`} className="pay-page-gap" aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      className={`pay-page-btn pay-page-num${n === current ? ' pay-page-btn--on' : ''}`}
                      aria-label={`Page ${n}`}
                      aria-current={n === current ? 'page' : undefined}
                      onClick={() => goTo(n)}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className="pay-page-btn"
                  disabled={current === pages}
                  onClick={() => goTo(current + 1)}
                >
                  Next <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </nav>
        </>
      )}
    </section>
  );
}
