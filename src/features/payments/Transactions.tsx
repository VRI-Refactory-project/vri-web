import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { pageList, paginate } from '../../services/payments';
import { whole } from '../../services/wallet';
import {
  CHIP_LABEL,
  filterMoney,
  MONEY_FILTERS,
  type MoneyFilter,
  type MoneyRow,
} from './transactions';

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const amountText = (n: number) =>
  n === 0 ? 'UGX 0' : `${n > 0 ? '+' : '-'}${whole(Math.abs(n), 'UGX')}`;

/** Everything that moved money in the wallet. `rows` is undefined while loading. */
export function Transactions({ rows }: { rows: MoneyRow[] | undefined }) {
  const [filter, setFilter] = useState<MoneyFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const matching = useMemo(() => filterMoney(rows ?? [], filter, search), [rows, filter, search]);
  const { page: current, pages, start, items: shown } = paginate(matching, page);

  return (
    <section className="pay-card pay-history" aria-labelledby="pay-tx-title">
      <h2 id="pay-tx-title" className="pay-history-title">
        TRANSACTIONS
      </h2>

      <div className="pay-history-tools">
        <div className="pay-chips" role="group" aria-label="Filter transactions">
          {MONEY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`pay-chip${filter === f.id ? ' pay-chip--on' : ''}`}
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
          <span className="pay-sr">Search transactions</span>
          <input
            type="search"
            placeholder="Search payments…"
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
        <p className="pay-empty">No payments yet. Add money to get started.</p>
      ) : matching.length === 0 ? (
        <p className="pay-empty">Nothing matches. Try another filter or search.</p>
      ) : (
        <>
          <table className="pay-table pay-table--money">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">What happened</th>
                <th scope="col">Amount</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.key}>
                  <td data-label="Date">{DATE.format(new Date(row.date))}</td>
                  <td data-label="What happened" className="pay-desc">
                    {row.title}
                    {row.detail && <span className="pay-note">{row.detail}</span>}
                  </td>
                  <td
                    data-label="Amount"
                    className={row.amount > 0 ? 'pay-in' : row.amount < 0 ? 'pay-out' : ''}
                  >
                    {amountText(row.amount)}
                  </td>
                  <td data-label="Status">
                    <span className={`pay-badge pay-badge--tx-${row.chip}`}>
                      {CHIP_LABEL[row.chip]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="pay-pager" aria-label="Transaction pages">
            <p className="pay-pager-count" aria-live="polite">
              Showing {start + 1}–{start + shown.length} of {matching.length}
            </p>
            {pages > 1 && (
              <div className="pay-pager-buttons">
                <button
                  type="button"
                  className="pay-page-btn"
                  disabled={current === 1}
                  onClick={() => setPage(current - 1)}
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
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className="pay-page-btn"
                  disabled={current === pages}
                  onClick={() => setPage(current + 1)}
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
