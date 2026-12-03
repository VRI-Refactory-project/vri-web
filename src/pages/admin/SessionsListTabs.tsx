import { Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { describeError } from '../../services/api';
import {
  CHANNEL_LABEL,
  fetchPastSessions,
  fetchUpcomingSessions,
  formatMinutes,
  formatWhen,
  type Page,
  type PastOutcome,
  type PastSession,
  type UpcomingSession,
} from '../../services/adminSessionLists';

/**
 * Loads one page of a list whenever `key` changes (filters, search or page). While the shown key has
 * no answer yet, the list is loading; an answer for an older key is ignored.
 */
function usePaged<T>(key: string, load: () => Promise<Page<T>>) {
  const [result, setResult] = useState<{ key: string; page?: Page<T>; error?: string } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    load().then(
      (page) => !cancelled && setResult({ key, page }),
      (err) => !cancelled && setResult({ key, error: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
    // `load` is rebuilt on every render; `key` says when what it fetches has changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return result?.key === key ? result : null;
}

/** The search box text, passed on a moment after the person stops typing. */
function useDebounced(value: string, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function Pager({ page, onPage }: { page: Page<unknown>; onPage: (page: number) => void }) {
  if (page.count <= page.page_size) return null;
  const first = (page.page - 1) * page.page_size + 1;
  const last = Math.min(page.page * page.page_size, page.count);
  return (
    <nav className="sessions-pager" aria-label="Pages">
      <span>
        {first}–{last} of {page.count}
      </span>
      <button
        type="button"
        className="sessions-action"
        disabled={page.page <= 1}
        onClick={() => onPage(page.page - 1)}
      >
        Previous
      </button>
      <button
        type="button"
        className="sessions-action"
        disabled={last >= page.count}
        onClick={() => onPage(page.page + 1)}
      >
        Next
      </button>
    </nav>
  );
}

function ListBody<T>({
  loaded,
  empty,
  render,
  onPage,
}: {
  loaded: { page?: Page<T>; error?: string } | null;
  empty: string;
  render: (row: T) => ReactNode;
  onPage: (page: number) => void;
}) {
  if (!loaded) return <p className="sessions-empty">Loading sessions…</p>;
  if (loaded.error) {
    return (
      <p className="sessions-empty" role="alert">
        Could not load sessions: {loaded.error}
      </p>
    );
  }
  const page = loaded.page!;
  if (page.results.length === 0) return <p className="sessions-empty">{empty}</p>;
  return (
    <>
      {page.results.map(render)}
      <Pager page={page} onPage={onPage} />
    </>
  );
}

function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <label className="sessions-search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        placeholder="Search by session number, name or institution"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

const who = (person: { name: string; role_label: string } | null) =>
  person ? `${person.name} (${person.role_label})` : 'Unknown';

// --- Upcoming --------------------------------------------------------------------------------------

const UPCOMING_FILTERS = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Waiting' },
  { value: 'CONFIRMED', label: 'Confirmed' },
];

/** Every booked session that has not started yet, soonest first. */
export function UpcomingSessionsTab() {
  const [status, setStatus] = useState('');
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed);
  const [page, setPage] = useState(1);
  const loaded = usePaged<UpcomingSession>(`${status}|${search}|${page}`, () =>
    fetchUpcomingSessions({ status, search, page }),
  );

  return (
    <section className="sessions-panel">
      <div className="sessions-panel__header">
        <div>
          <h2>Upcoming sessions</h2>
          <p>Booked ahead by Deaf users and institution staff. Soonest first.</p>
        </div>
      </div>

      <div className="sessions-toolbar">
        <SearchBox
          label="Search upcoming sessions"
          value={typed}
          onChange={(value) => {
            setTyped(value);
            setPage(1);
          }}
        />
        <div className="sessions-filters" role="group" aria-label="Show">
          {UPCOMING_FILTERS.map((option) => (
            <button
              key={option.value || 'all'}
              type="button"
              className="sessions-filter"
              aria-pressed={status === option.value}
              onClick={() => {
                setStatus(option.value);
                setPage(1);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sessions-list">
        <div className="sessions-list__head">
          <span>SESSION</span>
          <span>STATUS</span>
        </div>
        <ListBody
          loaded={loaded}
          onPage={setPage}
          empty={
            typed.trim() || status
              ? 'No upcoming sessions match.'
              : 'No sessions are booked ahead right now.'
          }
          render={(s) => (
            <div
              className="sessions-row sessions-row--list"
              key={s.id}
              data-testid="upcoming-session"
            >
              <div className="sessions-row__info">
                <strong>
                  {formatWhen(s.starts_at)} · {s.session_type_label} ·{' '}
                  {formatMinutes(s.duration_minutes)}
                </strong>
                <small>
                  Booking #{s.id} · {who(s.booked_by)}
                  {s.institution ? ` · ${s.institution}` : ''}
                </small>
                <small>Interpreter: {s.interpreter ?? 'Not assigned yet'}</small>
              </div>
              <div className="sessions-row__reasons">
                <span
                  className={`sessions-badge ${s.status === 'CONFIRMED' ? 'sessions-badge--stable' : 'sessions-badge--stuck'}`}
                >
                  {s.status === 'CONFIRMED' ? 'Confirmed' : 'Waiting for an interpreter'}
                </span>
              </div>
            </div>
          )}
        />
      </div>
    </section>
  );
}

// --- Past ------------------------------------------------------------------------------------------

const OUTCOME_FILTERS: { value: '' | PastOutcome; label: string }[] = [
  { value: '', label: 'All outcomes' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no_interpreter', label: 'No interpreter found' },
  { value: 'missed', label: 'Missed' },
  { value: 'call_failed', label: 'Call did not connect' },
];

const OUTCOME_BADGE: Record<PastOutcome, string> = {
  completed: 'sessions-badge--stable',
  cancelled: 'sessions-badge--seen',
  no_interpreter: 'sessions-badge--stuck',
  missed: 'sessions-badge--stuck',
  call_failed: 'sessions-badge--emergency',
};

/** Every session that is over, newest first, including bookings that never became a call. */
export function PastSessionsTab() {
  const [outcome, setOutcome] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed);
  const [page, setPage] = useState(1);
  const loaded = usePaged<PastSession>(`${outcome}|${from}|${to}|${search}|${page}`, () =>
    fetchPastSessions({ outcome, from, to, search, page }),
  );
  const filtering = Boolean(outcome || from || to || typed.trim());

  return (
    <section className="sessions-panel">
      <div className="sessions-panel__header">
        <div>
          <h2>Past sessions</h2>
          <p>
            Calls that finished, and bookings that were cancelled or never took place. Newest first.
          </p>
        </div>
      </div>

      <div className="sessions-toolbar sessions-toolbar--past">
        <SearchBox
          label="Search past sessions"
          value={typed}
          onChange={(value) => {
            setTyped(value);
            setPage(1);
          }}
        />
        <div className="sessions-past-filters">
          <label>
            Outcome
            <select
              value={outcome}
              onChange={(e) => {
                setOutcome(e.target.value);
                setPage(1);
              }}
            >
              {OUTCOME_FILTERS.map((option) => (
                <option key={option.value || 'all'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
      </div>

      <p className="sessions-note">Only session details are shown, never what was said.</p>

      <div className="sessions-list">
        <div className="sessions-list__head">
          <span>SESSION</span>
          <span>OUTCOME</span>
        </div>
        <ListBody
          loaded={loaded}
          onPage={setPage}
          empty={filtering ? 'No past sessions match.' : 'No past sessions yet.'}
          render={(s) => (
            <div
              className="sessions-row sessions-row--list"
              key={`${s.kind}-${s.id}`}
              data-testid="past-session"
            >
              <div className="sessions-row__info">
                <strong>
                  {formatWhen(s.when)} · {s.session_type_label} · {CHANNEL_LABEL[s.channel]}
                </strong>
                <small>
                  {s.kind === 'booking' ? 'Booking' : 'Session'} #{s.id} · {who(s.requested_by)}
                  {s.institution ? ` · ${s.institution}` : ''}
                </small>
                <small>
                  Interpreter: {s.interpreter ?? 'None'} · Duration:{' '}
                  {formatMinutes(s.duration_minutes)}
                </small>
              </div>
              <div className="sessions-row__reasons">
                {s.priority === 'EMERGENCY' && (
                  <span className="sessions-badge sessions-badge--emergency">Emergency</span>
                )}
                <span className={`sessions-badge ${OUTCOME_BADGE[s.outcome]}`}>
                  {s.outcome_label}
                </span>
              </div>
            </div>
          )}
        />
      </div>
    </section>
  );
}
