import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Phone,
  Receipt,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { pageList, paginate } from '../../services/payments';
import { whole } from '../../services/wallet';
import {
  CHIP_LABEL,
  filterMoney,
  MONEY_FILTERS,
  STATUS_FILTERS,
  type MoneyFilter,
  type MoneyRow,
  type StatusFilter,
} from './walletRows';

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const amountText = (n: number) =>
  n === 0 ? 'UGX 0' : `${n > 0 ? '+' : '-'}${whole(Math.abs(n), 'UGX')}`;

/** A small picture before each line so the kinds of entry can be told apart at a glance. */
function ActivityIcon({ row }: { row: MoneyRow }) {
  const Icon =
    row.chip === 'free'
      ? Star
      : row.group === 'call'
        ? Phone
        : row.group === 'topup'
          ? CreditCard
          : row.group === 'withdrawal'
            ? ArrowDownToLine
            : Receipt;
  return <Icon size={16} aria-hidden="true" />;
}

/** The details of one entry, to read or keep. */
function ReceiptDialog({ row, onClose }: { row: MoneyRow; onClose(): void }) {
  return (
    <Modal title="Receipt" onClose={onClose}>
      <div className="pay-dialog">
        <div className="pay-dialog-head">
          <h2>Receipt</h2>
          <button type="button" className="pay-dialog-x" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <dl className="pay-summary">
          <div>
            <dt>What happened</dt>
            <dd>{row.title}</dd>
          </div>
          <div>
            <dt>Date and time</dt>
            <dd>{DATE_TIME.format(new Date(row.date))}</dd>
          </div>
          <div>
            <dt>Amount</dt>
            <dd>{amountText(row.amount)}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{CHIP_LABEL[row.chip]}</dd>
          </div>
          {row.via && (
            <div>
              <dt>Mobile money number</dt>
              <dd>{row.via}</dd>
            </div>
          )}
          {row.reference && (
            <div>
              <dt>Reference</dt>
              <dd>{row.reference}</dd>
            </div>
          )}
        </dl>
        {row.detail && <p className="pay-dialog-hint">{row.detail}</p>}
        <button type="button" className="pay-btn pay-dialog-main" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

/** Everything that moved money in the wallet. `rows` is undefined while loading. */
export function Transactions({ rows }: { rows: MoneyRow[] | undefined }) {
  const [filter, setFilter] = useState<MoneyFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('any');
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [receipt, setReceipt] = useState<MoneyRow | null>(null);
  const matching = useMemo(
    () => filterMoney(rows ?? [], filter, search, status),
    [rows, filter, search, status],
  );
  const { page: current, pages, start, items: shown } = paginate(matching, page);

  return (
    <section className="pay-card pay-history" aria-labelledby="pay-tx-title">
      <h2 id="pay-tx-title" className="pay-history-title">
        TRANSACTION HISTORY
      </h2>

      <div className="pay-history-tools">
        <div className="pay-tabs" role="group" aria-label="Filter transactions">
          {MONEY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`pay-tab${filter === f.id ? ' pay-tab--on' : ''}`}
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
        <div className="pay-history-find">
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
          <div className="pay-filter">
            <button
              type="button"
              className={`pay-filter-btn${status !== 'any' ? ' pay-filter-btn--on' : ''}`}
              aria-label="Filter by status"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
            </button>
            {menuOpen && (
              <div className="pay-filter-menu" role="group" aria-label="Status">
                {STATUS_FILTERS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`pay-filter-item${status === s.id ? ' pay-filter-item--on' : ''}`}
                    aria-pressed={status === s.id}
                    onClick={() => {
                      setStatus(s.id);
                      setPage(1);
                      setMenuOpen(false);
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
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
                <th scope="col">Activity / Description</th>
                <th scope="col" className="pay-amount">
                  Amount
                </th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="pay-sr">Receipt</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.key}>
                  <td data-label="Date">{DATE.format(new Date(row.date))}</td>
                  <td data-label="What happened" className="pay-desc">
                    <ActivityIcon row={row} />
                    <span className="pay-desc-text">
                      <span>{row.title}</span>
                      {row.detail && <span className="pay-note">{row.detail}</span>}
                    </span>
                  </td>
                  <td
                    data-label="Amount"
                    className={`pay-amount ${row.amount > 0 ? 'pay-in' : row.amount < 0 ? 'pay-out' : 'pay-zero'}`}
                  >
                    {amountText(row.amount)}
                  </td>
                  <td data-label="Status">
                    <span className={`pay-badge pay-badge--tx-${row.chip}`}>
                      {CHIP_LABEL[row.chip]}
                    </span>
                  </td>
                  <td data-label="Receipt" className="pay-receipt-cell">
                    <button
                      type="button"
                      className="pay-receipt-link"
                      aria-label={`View receipt: ${row.title}`}
                      onClick={() => setReceipt(row)}
                    >
                      View Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="pay-pager" aria-label="Transaction pages">
            <p className="pay-pager-count" aria-live="polite">
              Showing {start + 1}–{start + shown.length} of {matching.length} transactions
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

      {receipt && <ReceiptDialog row={receipt} onClose={() => setReceipt(null)} />}
    </section>
  );
}
