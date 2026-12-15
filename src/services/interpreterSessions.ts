import { api } from './api';

export type SessionStatus = 'upcoming' | 'completed' | 'cancelled' | 'failed';

export const STATUS_LABEL: Record<SessionStatus, string> = {
  upcoming: 'Booked',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
};

export type SessionFilter = 'all' | SessionStatus;

export interface InterpreterSession {
  id: string;
  /** Who the session is with: a Deaf person or an institution. */
  withName: string;
  /** e.g. "Interpreted call" */
  type: string;
  /** ISO date and time the session starts. */
  start: string;
  durationMinutes: number;
  status: SessionStatus;
  /** A booking that can be joined now: its id, for starting the call. */
  joinId?: number;
  /** A booking still waiting for this interpreter to accept or decline it. */
  offered?: boolean;
}

interface ApiInterpreterSession {
  id: number | string;
  scheduled_session_id?: number | null;
  with_name: string;
  session_type: string;
  start: string;
  ended_at: string | null;
  duration_minutes: number;
  status: SessionStatus;
}

interface ApiSessionResponse {
  results?: ApiInterpreterSession[];
}

interface ApiBookedSession {
  id: number;
  deaf_name: string;
  date: string;
  time: string;
  duration: number;
  session_type_label: string;
  my_state?: 'offered' | 'confirmed';
  can_join?: boolean;
}

interface ApiBookedSessionResponse {
  results?: ApiBookedSession[];
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Sample sessions placed around "now" for UI testing. */
function sample(now = Date.now()): InterpreterSession[] {
  const at = (offset: number) => new Date(now + offset).toISOString();

  return [
    {
      id: '1',
      withName: 'Micheal Kiggundu',
      type: 'Interpreted call',
      start: at(10 * MINUTE),
      durationMinutes: 60,
      status: 'upcoming',
    },
    {
      id: '2',
      withName: 'Mulago Hospital',
      type: 'Interpreted call',
      start: at(-17 * DAY),
      durationMinutes: 45,
      status: 'completed',
    },
    {
      id: '3',
      withName: 'Zipporah Tabuti',
      type: 'Interpreted call',
      start: at(-50 * DAY),
      durationMinutes: 30,
      status: 'completed',
    },
  ];
}

const sessionsMocked = () => import.meta.env.VITE_MOCK_INTERPRETER_SESSIONS === 'true';

/** Convert a backend session into the format used by the page. */
function mapSession(session: ApiInterpreterSession): InterpreterSession {
  return {
    id: String(session.id),
    withName: session.with_name,
    type: session.session_type,
    start: session.start,
    durationMinutes: session.duration_minutes ?? 0,
    status: session.status,
  };
}

/**
 * Get the authenticated interpreter's sessions.
 * Returns null when the API request fails or the endpoint is unavailable.
 */
export async function getInterpreterSessions(): Promise<InterpreterSession[] | null> {
  if (sessionsMocked()) {
    return sample();
  }

  try {
    const [historyResult, bookingsResult] = await Promise.allSettled([
      api<ApiInterpreterSession[] | ApiSessionResponse>('/api/v1/interpreters/sessions/history/'),
      api<ApiBookedSession[] | ApiBookedSessionResponse>('/api/v1/interpreters/booked-sessions/'),
    ]);

    if (historyResult.status === 'rejected' && bookingsResult.status === 'rejected') {
      throw historyResult.reason;
    }
    if (historyResult.status === 'rejected') {
      console.error('Failed to load interpreter session history:', historyResult.reason);
    }
    if (bookingsResult.status === 'rejected') {
      console.error('Failed to load interpreter bookings:', bookingsResult.reason);
    }

    const historyData = historyResult.status === 'fulfilled' ? historyResult.value : [];
    const bookingsData = bookingsResult.status === 'fulfilled' ? bookingsResult.value : [];
    const history = Array.isArray(historyData) ? historyData : (historyData.results ?? []);
    const bookings = Array.isArray(bookingsData) ? bookingsData : (bookingsData.results ?? []);
    const historyScheduledIds = new Set(
      history
        .map((session) => session.scheduled_session_id)
        .filter((id): id is number => typeof id === 'number'),
    );

    return [
      ...history.map(mapSession),
      ...bookings
        .filter((booking) => !historyScheduledIds.has(booking.id))
        .map((booking): InterpreterSession => ({
          id: `booking-${booking.id}`,
          withName: booking.deaf_name,
          type: booking.session_type_label,
          start: `${booking.date}T${booking.time}`,
          durationMinutes: booking.duration,
          status: 'upcoming',
          offered: booking.my_state === 'offered',
          joinId: booking.can_join ? booking.id : undefined,
        })),
    ];
  } catch (error) {
    console.error('Failed to load interpreter sessions:', error);
    return null;
  }
}
const time = (d: Date) =>
  d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** The soonest session still to come, or null. */
export function nextSession(sessions: InterpreterSession[]): InterpreterSession | null {
  const upcoming = sessions.filter((s) => s.status === 'upcoming');

  upcoming.sort((a, b) => a.start.localeCompare(b.start));

  return upcoming[0] ?? null;
}

/** Upcoming first, then past sessions, latest at the top. */
export function orderSessions(sessions: InterpreterSession[]): InterpreterSession[] {
  const upcoming = sessions.filter((s) => s.status === 'upcoming');
  const past = sessions.filter((s) => s.status !== 'upcoming');

  upcoming.sort((a, b) => a.start.localeCompare(b.start));
  past.sort((a, b) => b.start.localeCompare(a.start));

  return [...upcoming, ...past];
}

/** Keep sessions matching the selected status, session type and the search (client name or type). */
export function filterSessions(
  sessions: InterpreterSession[],
  filter: SessionFilter,
  search: string,
  type = 'all',
): InterpreterSession[] {
  const q = search.trim().toLowerCase();

  return sessions.filter(
    (s) =>
      (filter === 'all' || s.status === filter) &&
      (type === 'all' || s.type === type) &&
      (s.withName.toLowerCase().includes(q) || s.type.toLowerCase().includes(q)),
  );
}

export type SessionSort = 'upcoming' | 'newest' | 'oldest';

export const SORT_LABEL: Record<SessionSort, string> = {
  upcoming: 'Upcoming first',
  newest: 'Newest first',
  oldest: 'Oldest first',
};

/** "upcoming" keeps the order from orderSessions; the others go purely by date. */
export function sortSessions(sessions: InterpreterSession[], sort: SessionSort) {
  if (sort === 'upcoming') return sessions;
  const sorted = [...sessions].sort((a, b) => a.start.localeCompare(b.start));
  return sort === 'newest' ? sorted.reverse() : sorted;
}

/** How many sessions each tab holds. */
export function tabCounts(sessions: InterpreterSession[]) {
  const count = (status: SessionStatus) => sessions.filter((s) => s.status === status).length;
  return {
    all: sessions.length,
    upcoming: count('upcoming'),
    completed: count('completed'),
    cancelled: count('cancelled'),
  };
}

/** "Wed, Dec 29 · 3:20 PM" for the details pop-up. */
export function fullWhen(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${time(d)}`;
}

/** "3:20 PM" */
export const clock = (iso: string) => time(new Date(iso));

/** "Today", "Tomorrow" or "Oct 13". */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);

  if (sameDay(d, now)) return 'Today';

  if (sameDay(d, new Date(now.getTime() + DAY))) {
    return 'Tomorrow';
  }

  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/** "Today at 2:30 PM – 3:30 PM". */
export function whenLabel(session: InterpreterSession, now = new Date()): string {
  const start = new Date(session.start);
  const end = new Date(start.getTime() + session.durationMinutes * MINUTE);

  return `${dayLabel(session.start, now)} at ${time(start)} – ${time(end)}`;
}

/** "starts in 10 mins", "starts today at 4:00 PM" or "starting now". */
export function startsLabel(iso: string, now = new Date()): string {
  const minutes = Math.round((new Date(iso).getTime() - now.getTime()) / MINUTE);

  if (minutes <= 0) return 'starting now';

  if (minutes < 60) {
    return `starts in ${minutes} min${minutes === 1 ? '' : 's'}`;
  }

  const day = dayLabel(iso, now);

  return day === 'Today' ? `starts today at ${time(new Date(iso))}` : `starts ${day}`;
}

/** The little date box in the table. */
export function dateTile(iso: string, now = new Date()) {
  const d = new Date(iso);

  const top = sameDay(d, now)
    ? 'TODAY'
    : d
        .toLocaleDateString('en-US', {
          month: 'short',
        })
        .toUpperCase();

  return {
    top,
    day: String(d.getDate()),
  };
}

/** "45 mins", "1 hr" or "1 hr 30 mins". */
export function formatDuration(minutes: number): string {
  const safeMinutes = Math.max(0, minutes || 0);
  const hours = Math.floor(safeMinutes / 60);
  const rest = safeMinutes % 60;

  const mins = rest ? `${rest} min${rest === 1 ? '' : 's'}` : '';

  if (!hours) return mins || '0 mins';

  return [`${hours} hr${hours === 1 ? '' : 's'}`, mins].filter(Boolean).join(' ');
}

/** Time for upcoming sessions, duration for past sessions. */
export const sessionDetail = (session: InterpreterSession) =>
  session.status === 'upcoming'
    ? time(new Date(session.start))
    : formatDuration(session.durationMinutes);

/** Counts sessions by status. */
export function countLabel(sessions: InterpreterSession[]): string {
  const counts: Record<SessionStatus, number> = {
    upcoming: 0,
    completed: 0,
    cancelled: 0,
    failed: 0,
  };

  sessions.forEach((session) => {
    counts[session.status]++;
  });

  const parts = [
    counts.upcoming && `${counts.upcoming} upcoming`,
    counts.completed && `${counts.completed} completed`,
    counts.cancelled && `${counts.cancelled} cancelled`,
    counts.failed && `${counts.failed} failed`,
  ];

  return parts.filter(Boolean).join(' · ') || 'No sessions';
}

/** A few soft colours for the session type pills; the same type always gets the same one. */
const TYPE_COLOURS = ['blue', 'orange', 'teal', 'grey', 'green', 'pink'] as const;

export function typeColour(type: string): (typeof TYPE_COLOURS)[number] {
  if (/general/i.test(type)) return 'grey';
  let sum = 0;
  for (const ch of type) sum += ch.charCodeAt(0);
  return TYPE_COLOURS[sum % (TYPE_COLOURS.length - 1)];
}
