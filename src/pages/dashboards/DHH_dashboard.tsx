import type { MyBooking } from '../../features/sessions/myBookings';
import { BookedSessionCard } from '../../features/sessions/BookedSessionCard';
import { startBookedCall } from '../../features/interpreter/bookedSessions';
import {
  Video,
  Settings,
  Bell,
  Calendar,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Star,
} from 'lucide-react';

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { api, describeError } from '../../services/api';
import {
  fetchNotifications,
  markNotificationRead,
  type AppNotification,
} from '../../services/notifications';
import './DHH_dashboard.css';
import { InterpreterProfileModal } from './InterpreterProfileModal';
import bannerImage from '../../assets/suit.png';
import {
  getAvailableInterpreters,
  type AvailableInterpreter,
} from '../../services/availableInterpreters';
import { getApiWallet, type ApiWallet } from '../../services/wallet';
import { getPayments, type PaymentRow } from '../../services/payments';
import { WalletReadiness } from './WalletReadiness';
import { RecentSessions } from './RecentSessions';

// Interface for the scheduled sessions
type BookedSession = MyBooking;

/** How many past calls the "Recent sessions" table shows. */
const RECENT_LIMIT = 5;

/** How many booked sessions the home page shows; the rest are on "My booked sessions". */
const HOME_BOOKED_LIMIT = 4;

function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

export function DashboardPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const firstName = (session?.user.name ?? '').trim().split(/\s+/)[0] ?? '';

  // --- STATE ---
  const [bookedSessions, setBookedSessions] = useState<BookedSession[]>([]);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [interpreters, setInterpreters] = useState<AvailableInterpreter[] | null>(null);
  const [openProfileId, setOpenProfileId] = useState<number | null>(null);

  const [showAllInterpreters, setShowAllInterpreters] = useState(false);
  const [specialismFilter, setSpecialismFilter] = useState('All');

  // Wallet and past calls. Each stays null/empty when payments are off or the call fails.
  const [wallet, setWallet] = useState<ApiWallet | null>(null);
  const [recent, setRecent] = useState<PaymentRow[]>([]);
  const [currency, setCurrency] = useState('UGX');

  // Notifications State
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // --- EFFECTS ---
  useEffect(() => {
    let cancelled = false;

    // 2. Fetch Available Interpreters
    getAvailableInterpreters().then(
      (list) => {
        if (!cancelled) setInterpreters(list);
      },
      () => {
        if (!cancelled) setInterpreters([]);
      },
    );

    // 3. Fetch Booked Sessions
    api<BookedSession[]>('/api/v1/interpreters/sessions/booked/').then(
      (data) => {
        if (!cancelled) setBookedSessions(Array.isArray(data) ? data : []);
      },
      () => {
        if (!cancelled) setBookedSessions([]);
      },
    );

    getApiWallet().then(
      (data) => {
        if (!cancelled) setWallet(data && data.payments_available ? data : null);
      },
      () => undefined,
    );

    getPayments().then(
      (data) => {
        if (cancelled) return;
        setCurrency(data.currency || 'UGX');
        setRecent((data.history ?? []).slice(0, RECENT_LIMIT));
      },
      () => undefined,
    );

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch notifications initially and refresh every 30 seconds.
  useEffect(() => {
    let cancelled = false;

    const loadNotifications = async () => {
      try {
        const data = await fetchNotifications();

        if (!cancelled) {
          setNotifications(data);
        }
      } catch (error) {
        console.error('Failed to load notifications', error);
      }
    };

    void loadNotifications();

    const interval = window.setInterval(() => {
      void loadNotifications();
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  const joinBooking = async (id: number) => {
    setBookingError(null);
    try {
      navigate(`/live/deaf/${await startBookedCall(id)}`);
    } catch (err) {
      setBookingError(describeError(err));
    }
  };

  // After a booking is cancelled or moved (V2-051): the server's copy replaces ours.
  const replaceBooking = (updated: BookedSession) => {
    setBookedSessions((list) => list.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
  };

  // Keep the upcoming count and cards clear of cancelled bookings, including stale API responses.
  const upcomingSessions = bookedSessions.filter((session) => session.status !== 'CANCELLED');
  const sessionCount = upcomingSessions.length;

  // Calculate this month's stats dynamically from bookedSessions
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();

  const sessionsThisMonth = upcomingSessions.filter((session) => {
    const sessionDate = new Date(session.date);
    return sessionDate.getMonth() === currentMonth && sessionDate.getFullYear() === currentYear;
  });

  const monthlySessionsCount = sessionsThisMonth.length;

  const monthlyMinutesCount = sessionsThisMonth.reduce(
    (total, session) => total + (session.duration || 0),
    0,
  );

  // Filter chips: "All" plus every specialisation someone on the list covers.
  const specialisms = Array.from(
    new Set((interpreters ?? []).flatMap((interpreter) => interpreter.specialisations)),
  ).sort();
  const shownInterpreters = (interpreters ?? []).filter(
    (interpreter) =>
      specialismFilter === 'All' || interpreter.specialisations.includes(specialismFilter),
  );

  // Safety check added here
  const hasUnread = Array.isArray(notifications) && notifications.some((n) => n.read_at === null);

  // Mark notification as read
  const handleNotificationClick = async (notif: AppNotification) => {
    if (notif.read_at !== null) return;

    try {
      // Update the UI immediately.
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read_at: new Date().toISOString() } : n)),
      );

      // Update the notification on the backend.
      await markNotificationRead(notif.id);
    } catch (error) {
      console.error('Failed to mark notification as read', error);
    }
  };
  // --- HELPERS ---
  const formatTime = (totalMinutes: number) => {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}h ${minutes}m`;
  };

  return (
    <div className="dh-home">
      {/* Header: greeting, then Schedule Session, Accessibility Setup and the bell */}
      <header className="dashboard-header">
        <div>
          <h1 className="greeting">{[greeting(), firstName].filter(Boolean).join(', ')}</h1>
          <p className="sub-greeting">How can we help you communicate today?</p>
        </div>

        <div className="dh-header-actions">
          <button
            type="button"
            className="dh-header-btn"
            onClick={() => navigate('/dashboard/deaf/schedule')}
          >
            <Calendar size={16} /> Schedule Session
          </button>
          <button
            type="button"
            className="dh-header-btn"
            onClick={() => navigate('/dashboard/deaf/accessibility')}
          >
            <Settings size={16} /> Accessibility Setup
          </button>

          {/* Notification Bell & Dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              className="icon-btn notification-btn"
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label="Toggle notifications"
            >
              <Bell size={20} />
              {/* The red dot ONLY shows if there is an unread notification */}
              {hasUnread && <span className="notification-dot"></span>}
            </button>

            {showNotifications && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '8px',
                  width: '320px',
                  backgroundColor: 'white',
                  borderRadius: '12px',
                  boxShadow:
                    '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                  border: '1px solid #e5e7eb',
                  zIndex: 50,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #e5e7eb',
                    fontWeight: 600,
                    color: '#111827',
                  }}
                >
                  Notifications
                </div>

                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: '24px 16px',
                        textAlign: 'center',
                        color: '#6b7280',
                        fontSize: '14px',
                      }}
                    >
                      You have no notifications.
                    </div>
                  ) : (
                    notifications.map((notif) => {
                      const isUnread = notif.read_at === null;

                      return (
                        <div
                          key={notif.id}
                          onClick={() => handleNotificationClick(notif)}
                          style={{
                            padding: '12px 16px',
                            borderBottom: '1px solid #f3f4f6',
                            cursor: isUnread ? 'pointer' : 'default',
                            backgroundColor: isUnread ? '#f8fafc' : 'white',
                          }}
                        >
                          <p
                            style={{
                              margin: 0,
                              fontSize: '14px',
                              color: '#111827',
                              fontWeight: isUnread ? 600 : 400,
                            }}
                          >
                            {notif.title || 'New notification'}
                          </p>
                          <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#6b7280' }}>
                            {notif.body}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="hero-banner">
        <div className="hero-content">
          <span className="hero-tag">ON DEMAND VRI</span>
          <h2 className="hero-title">Start session now</h2>
          <p className="hero-subtitle">Connect with a verified interpreter in under two minutes.</p>

          <div className="hero-buttons-group">
            <button
              className="dash-btn-primary"
              onClick={() => navigate('/dashboard/deaf/sessions/new')}
            >
              <Video size={18} /> Start VRI Session
            </button>

            <button
              className="dash-btn-emergency"
              onClick={() => navigate('/dashboard/deaf/sessions/new?priority=emergency')}
            >
              <AlertCircle size={18} /> Emergency Request
            </button>
          </div>
        </div>

        <div className="hero-image-container">
          <img src={bannerImage} alt="Interpreter" className="hero-banner-image" />
        </div>
      </section>

      {/* Booked sessions (the first four; "View all" opens the full list), with the stats beside them */}
      <div className="dh-row">
        <section className="dashboard-section dh-booked">
          <div className="section-header">
            <h3>Booked sessions</h3>

            {upcomingSessions.length > 0 && (
              <button
                className="view-all"
                onClick={() => navigate('/dashboard/deaf/sessions/booked')}
              >
                View all ({upcomingSessions.length}) <ChevronRight size={16} />
              </button>
            )}
          </div>

          {bookingError && (
            <p className="text-muted" role="alert">
              {bookingError}
            </p>
          )}
          <div className="session-grid">
            {upcomingSessions.length === 0 ? (
              <p className="text-muted">No upcoming sessions yet.</p>
            ) : (
              upcomingSessions
                .slice(0, HOME_BOOKED_LIMIT)
                .map((session) => (
                  <BookedSessionCard
                    key={session.id}
                    booking={session}
                    onJoin={joinBooking}
                    onChanged={replaceBooking}
                  />
                ))
            )}
          </div>
        </section>

        {/* Stats */}
        <aside className="stats-grid" aria-label="Your sessions">
          <div className="stat-card">
            <div className="stat-header">
              <span className="stat-label">Upcoming Sessions</span>
              <Calendar size={20} className="stat-icon" />
            </div>
            <span className="stat-value">
              {sessionCount} {sessionCount === 1 ? 'session' : 'sessions'}
            </span>
            <span className="stat-sub">
              {sessionCount === 0 ? 'Nothing booked yet' : 'Scheduled with an interpreter'}
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-header">
              <span className="stat-label">This Month</span>
              <Clock size={20} className="stat-icon" />
            </div>
            <span className="stat-value">
              {monthlySessionsCount} {monthlySessionsCount === 1 ? 'session' : 'sessions'}
            </span>
            <span className="stat-sub">{formatTime(monthlyMinutesCount)} interpreted</span>
          </div>
        </aside>
      </div>

      {wallet && <WalletReadiness wallet={wallet} />}

      {/* Available Interpreters */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h3>Available interpreters</h3>
            <p className="dh-section-sub">Verified sign language interpreters online right now</p>
          </div>

          <button className="view-all" onClick={() => setShowAllInterpreters(!showAllInterpreters)}>
            {showAllInterpreters ? 'Show less' : `View all (${shownInterpreters.length})`}{' '}
            <ChevronRight size={16} />
          </button>
        </div>

        {specialisms.length > 0 && (
          <div className="dh-chips" role="group" aria-label="Filter by specialisation">
            {['All', ...specialisms].map((name) => (
              <button
                key={name}
                type="button"
                className="dh-chip"
                aria-pressed={specialismFilter === name}
                onClick={() => setSpecialismFilter(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {interpreters !== null && interpreters.length === 0 && (
          <p className="text-muted">No interpreters are available right now.</p>
        )}
        {interpreters !== null && interpreters.length > 0 && shownInterpreters.length === 0 && (
          <p className="text-muted">No available interpreters cover {specialismFilter}.</p>
        )}
        <div className="interpreter-grid">
          {(showAllInterpreters ? shownInterpreters : shownInterpreters.slice(0, 4)).map(
            (interpreter) => (
              <div key={interpreter.id} className="interpreter-card">
                <div className="interpreter-image-wrap">
                  {interpreter.photoUrl ? (
                    <img src={interpreter.photoUrl} alt={interpreter.name} />
                  ) : (
                    <div
                      aria-hidden="true"
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#e5e7eb',
                        color: '#374151',
                        fontSize: 32,
                        fontWeight: 600,
                      }}
                    >
                      {initials(interpreter.name)}
                    </div>
                  )}
                  <span className="status-badge">Available</span>
                </div>
                <div className="interpreter-info">
                  <div className="interpreter-header">
                    <h4>{interpreter.name}</h4>
                    <CheckCircle2 size={16} className="verified-icon" />
                  </div>
                  <p className="interpreter-langs">{interpreter.signLanguages.join(', ')}</p>
                  <p className="dh-spec">{interpreter.specialisations.join(' · ')}</p>
                  {interpreter.averageRating !== null && (
                    <div className="interpreter-rating">
                      <Star size={14} className="dh-star" aria-hidden="true" />
                      <strong>{interpreter.averageRating.toFixed(1)}</strong>
                      <span className="text-muted">({interpreter.completedCalls} calls)</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setOpenProfileId(interpreter.id)}
                  >
                    View profile
                  </button>
                </div>
              </div>
            ),
          )}
        </div>
      </section>

      <RecentSessions rows={recent} currency={currency} />

      {openProfileId !== null && (
        <InterpreterProfileModal
          interpreterId={openProfileId}
          onClose={() => setOpenProfileId(null)}
        />
      )}
    </div>
  );
}
