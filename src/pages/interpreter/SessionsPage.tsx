import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus, RefreshCw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { SessionDetails } from '../../components/interpreter/sessions/SessionDetails';
import { SessionFilters } from '../../components/interpreter/sessions/SessionFilters';
import { SessionRow } from '../../components/interpreter/sessions/SessionRow';
import { UpNextCard } from '../../components/interpreter/sessions/UpNextCard';
import { INTERPRETER_BASE } from '../../features/interpreter/navigation';
import { startBookedCall } from '../../features/interpreter/bookedSessions';
import { describeError } from '../../services/api';
import {
  filterSessions,
  getInterpreterSessions,
  nextSession,
  orderSessions,
  sortSessions,
  tabCounts,
  type InterpreterSession,
  type SessionFilter,
  type SessionSort,
} from '../../services/interpreterSessions';
import './SessionsPage.css';

const PAGE_SIZE = 6;

/** Page numbers to show: all of them up to seven, otherwise the ends and the ones around the current. */
function pageNumbers(current: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = [1, current - 1, current, current + 1, pages].filter((n) => n >= 1 && n <= pages);
  const sorted = [...new Set(keep)].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push('gap');
    out.push(n);
  });
  return out;
}

/** The interpreter's booked sessions: the next one up, then the full list. */
export function InterpreterSessionsPage() {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<InterpreterSession[] | null | undefined>(undefined);
  const [now, setNow] = useState(() => new Date());
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState<SessionSort>('upcoming');
  const [retryCount, setRetryCount] = useState(0);
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState<InterpreterSession | null>(null);
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    let cancelled = false;

    void getInterpreterSessions().then((list) => {
      if (cancelled) return;
      setSessions(list);
      setNow(new Date());
    });

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  const handleRetry = () => {
    setSessions(undefined);
    setRetryCount((count) => count + 1);
  };

  const join = async (id: number) => {
    setJoinError('');
    try {
      navigate(`/live/interpreter/${await startBookedCall(id)}`);
    } catch (err) {
      setJoinError(describeError(err));
    }
  };

  const all = useMemo(() => orderSessions(sessions ?? []), [sessions]);
  const upNext = useMemo(() => nextSession(all), [all]);
  const counts = useMemo(() => tabCounts(all), [all]);
  const types = useMemo(() => [...new Set(all.map((s) => s.type))].sort(), [all]);
  const shown = useMemo(
    () => sortSessions(filterSessions(all, filter, search, type), sort),
    [all, filter, search, type, sort],
  );

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const first = shown.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const last = Math.min(currentPage * PAGE_SIZE, shown.length);
  const visibleSessions = shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const emptyMessage =
    all.length === 0 ? 'No sessions yet.' : 'No sessions match your search or filter.';

  const changed =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  return (
    <div className="isn-page">
      <header className="isn-header">
        <div>
          <h1>Sessions</h1>
          <p>
            Manage your booked interpreting sessions, review upcoming calls, and view session
            history.
          </p>
        </div>

        <div className="isn-header-actions">
          <Link to={`${INTERPRETER_BASE}/availability`} className="isn-btn isn-btn--primary">
            <Plus size={16} aria-hidden="true" />
            Schedule New Session
          </Link>
          <Link to={`${INTERPRETER_BASE}/availability`} className="isn-btn">
            <CalendarDays size={16} aria-hidden="true" />
            Calendar View
          </Link>
        </div>
      </header>

      {sessions === undefined && (
        <p className="isn-notice" role="status">
          Loading your sessions...
        </p>
      )}

      {sessions === null && (
        <div className="isn-notice" role="alert">
          <p>We couldn't load your sessions. Please check your connection and try again.</p>
          <button type="button" onClick={handleRetry}>
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {upNext && (
        <UpNextCard
          session={upNext}
          now={now}
          onJoin={(id) => void join(id)}
          onDetails={setDetails}
          joinError={joinError}
        />
      )}

      {sessions !== undefined && sessions !== null && (
        <section className="isn-panel" aria-label="All sessions">
          <div className="isn-panel-top">
            <SessionFilters
              filter={filter}
              onFilterChange={changed(setFilter)}
              search={search}
              onSearchChange={changed(setSearch)}
              counts={counts}
              types={types}
              type={type}
              onTypeChange={changed(setType)}
              sort={sort}
              onSortChange={changed(setSort)}
            />
          </div>

          {shown.length === 0 ? (
            <p className="isn-empty">{emptyMessage}</p>
          ) : (
            <>
              <div className="isn-table-wrap mobile-data-cards">
                <table className="isn-table">
                  <thead>
                    <tr>
                      <th scope="col">Date &amp; time</th>
                      <th scope="col">Client / user</th>
                      <th scope="col">Session type</th>
                      <th scope="col">Duration</th>
                      <th scope="col">Status</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {visibleSessions.map((session) => (
                      <SessionRow
                        key={session.id}
                        session={session}
                        now={now}
                        onDetails={setDetails}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              <nav className="isn-pager" aria-label="sessions pagination">
                <span className="isn-pager-count">
                  Showing {first}–{last} of {shown.length} sessions
                </span>
                <div className="isn-pager-buttons">
                  <button
                    type="button"
                    className="isn-page-btn"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  {pageNumbers(currentPage, pageCount).map((n, i) =>
                    n === 'gap' ? (
                      <span key={`gap-${i}`} className="isn-page-gap" aria-hidden="true">
                        …
                      </span>
                    ) : (
                      <button
                        key={n}
                        type="button"
                        className={`isn-page-btn isn-page-num${n === currentPage ? ' isn-page-btn--on' : ''}`}
                        aria-current={n === currentPage ? 'page' : undefined}
                        aria-label={`Page ${n}`}
                        onClick={() => setPage(n)}
                      >
                        {n}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    className="isn-page-btn"
                    disabled={currentPage >= pageCount}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next
                  </button>
                </div>
              </nav>
            </>
          )}
        </section>
      )}

      {details && <SessionDetails session={details} onClose={() => setDetails(null)} />}
    </div>
  );
}
