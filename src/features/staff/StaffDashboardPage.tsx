import {
  AlertCircle,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  Siren,
  Video,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
// interpreter2.png made smaller for the web (66 KB instead of 1.8 MB).
import heroImage from '../../assets/staff-hero.jpg';
import { formatWhen, STATUS_LABEL, titleFor } from '../../features/sessions/sessionHistory';
import { useAuth } from '../../hooks/useAuth';
import { getInstitutionOverview } from '../../services/institutionDashboard';
import { getMySessions, type HistoryItem } from '../../services/mySessions';
import { MiniCalendar } from './MiniCalendar';
import { StaffBookedSessionsCard } from './StaffBookedSessions';
import { upcomingBookings, useStaffBookings, whenOf } from './staffBookings';
import { StaffTutorial } from './StaffTutorial';
import './StaffDashboardPage.css';

const BASE = '/dashboard/staff';
const RECENT_COUNT = 3;

function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const today = () =>
  new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

const isThisMonth = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
};

function Stat({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tone?: 'red' | 'green';
}) {
  return (
    <div className={`sd-stat${tone ? ` sd-stat--${tone}` : ''}`}>
      <span className="sd-stat-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="sd-stat-text">
        <span className="sd-stat-label">{label}</span>
        <strong className="sd-stat-value">{value}</strong>
      </span>
    </div>
  );
}

/**
 * Home of an institution staff member. Starting a session comes first (the three ways to ask for an
 * interpreter, with Emergency always in reach on a phone), with the staff photo beside them. A
 * session in progress shows as a strip only while there is one. Then this month at a glance, what
 * is booked, the last few sessions and the calendar. The sidebar already shows who is signed in and
 * links to Help & Support from Settings, so the page does not repeat them.
 */
export function StaffDashboardPage() {
  const { session } = useAuth();
  const name = session?.user.name ?? '';
  const firstName = name.trim().split(/\s+/)[0] ?? '';
  // null while loading; an empty list when the request fails, so the page still opens.
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [institution, setInstitution] = useState('');
  const bookings = useStaffBookings();

  useEffect(() => {
    let cancelled = false;
    getMySessions().then(
      (list) => !cancelled && setItems(list),
      () => !cancelled && setItems([]),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getInstitutionOverview().then(
      (overview) => !cancelled && setInstitution(overview.name),
      () => undefined, // the name is a nicety: the page works without it
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = items === null;
  const list = items ?? [];
  const inProgress = list.find((i) => i.status === 'waiting' || i.status === 'matched');
  // The last few sessions that are over, newest first (the list is not guaranteed to be sorted).
  const recent = list
    .filter((i) => i.status !== 'waiting' && i.status !== 'matched')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, RECENT_COUNT);
  const thisMonth = list.filter((i) => isThisMonth(i.createdAt));
  const next = upcomingBookings(bookings.bookings)[0];
  const figure = (value: number) => (loading ? <span className="sd-skeleton" /> : value);

  return (
    <div className="sd-page">
      {/* Opens by itself until it is finished or skipped (V2-065). */}
      <StaffTutorial />

      <section className="sd-hero" aria-label="Start a VRI session">
        <div className="sd-hero-text">
          <p className="sd-eyebrow">{today()}</p>
          <h1>{[greeting(), firstName].filter(Boolean).join(', ')}</h1>
          {institution && <p className="sd-hero-org">{institution}</p>}
          <p className="sd-hero-desc">
            For a Deaf client who is with you: connect a certified interpreter in about two minutes.
          </p>

          {/* The tutorial's "Start a session" step points at these buttons (V2-065). */}
          <div className="sd-hero-actions" data-tour="start-session">
            <Link to={`${BASE}/start-session`} className="sd-btn sd-btn--primary sd-btn--lg">
              <Video size={18} aria-hidden="true" /> Start interpreter session
            </Link>
            <Link
              to={`${BASE}/start-session?priority=emergency`}
              className="sd-btn sd-btn--emergency sd-btn--lg"
            >
              <AlertCircle size={18} aria-hidden="true" /> Emergency request
            </Link>
            {/* The tutorial's "Book ahead" step points here. */}
            <Link
              to={`${BASE}/schedule-session`}
              className="sd-btn sd-btn--secondary sd-btn--lg"
              data-tour="book-session"
            >
              <CalendarPlus size={18} aria-hidden="true" /> Schedule a session
            </Link>
          </div>
        </div>

        <div className="sd-hero-media">
          <img src={heroImage} alt="" />
          <span className="sd-hero-badge">
            <ShieldCheck size={16} aria-hidden="true" /> Certified USL interpreters
          </span>
        </div>
      </section>

      {inProgress && (
        <section className="sd-live" aria-label="Active session">
          <span className="sd-live-dot" aria-hidden="true" />
          <span className="sd-live-text">
            <strong>
              {inProgress.status === 'waiting'
                ? 'Looking for an interpreter'
                : `Matched with ${titleFor(inProgress)}`}
            </strong>
            <span>Started {formatWhen(inProgress.createdAt)}</span>
          </span>
          <Link to={`${BASE}/sessions/${inProgress.id}`} className="sd-btn sd-btn--primary">
            Open session <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </section>
      )}

      <section className="sd-stats" aria-label="This month">
        <Stat
          icon={<Video size={18} />}
          label="Sessions this month"
          value={figure(thisMonth.length)}
        />
        <Stat
          icon={<CheckCircle2 size={18} />}
          label="Completed"
          value={figure(thisMonth.filter((i) => i.status === 'completed').length)}
          tone="green"
        />
        <Stat
          icon={<Siren size={18} />}
          label="Emergencies"
          value={figure(thisMonth.filter((i) => i.emergency).length)}
          tone="red"
        />
        <Stat
          icon={<CalendarCheck size={18} />}
          label="Next booking"
          value={next ? whenOf(next) : 'None booked'}
        />
      </section>

      <div className="sd-overview">
        <div className="sd-main">
          <StaffBookedSessionsCard {...bookings} />

          <section className="sd-card" aria-labelledby="sd-recent">
            <div className="sd-card-head">
              <h2 id="sd-recent" className="sd-heading">
                Recent sessions
              </h2>
              <Link to={`${BASE}/sessions`} className="sd-link">
                View all sessions <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </div>
            {loading ? (
              <div aria-label="Loading your sessions" role="status">
                {[0, 1, 2].map((n) => (
                  <div className="sd-row" key={n}>
                    <span className="sd-tile sd-skeleton-tile" />
                    <span className="sd-row-text">
                      <span className="sd-skeleton sd-skeleton--wide" />
                      <span className="sd-skeleton" />
                    </span>
                  </div>
                ))}
              </div>
            ) : recent.length === 0 ? (
              <div className="sd-empty">
                <span className="sd-tile">
                  <CalendarClock size={18} aria-hidden="true" />
                </span>
                <span className="sd-row-text">
                  <strong>No sessions yet</strong>
                  <span>Your past sessions will show here.</span>
                </span>
              </div>
            ) : (
              <ul className="sd-list">
                {recent.map((item) => (
                  <li key={item.id}>
                    <Link to={`${BASE}/sessions/${item.id}`} className="sd-row sd-row--link">
                      <span className="sd-tile">
                        <Video size={18} aria-hidden="true" />
                      </span>
                      <span className="sd-row-text">
                        <strong>{titleFor(item)}</strong>
                        <span>{formatWhen(item.createdAt)}</span>
                      </span>
                      <span className={`sd-pill sd-pill--${item.status}`}>
                        {STATUS_LABEL[item.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="sd-calendar" aria-label="Your calendar">
          <MiniCalendar items={list} detailsBase={`${BASE}/sessions`} />
        </aside>
      </div>
    </div>
  );
}
