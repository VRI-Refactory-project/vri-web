import { api } from './api';

/** One page of a list: 25 rows, and how many there are in all. */
export interface Page<T> {
  count: number;
  page: number;
  page_size: number;
  results: T[];
}

export interface Person {
  name: string;
  role_label: string;
}

/** A booking that has not started yet. */
export interface UpcomingSession {
  id: number;
  starts_at: string;
  duration_minutes: number;
  session_type: string;
  session_type_label: string;
  status: 'PENDING' | 'CONFIRMED';
  booked_by: Person | null;
  institution: string | null;
  interpreter: string | null;
}

export type PastOutcome = 'completed' | 'cancelled' | 'no_interpreter' | 'call_failed' | 'missed';

/**
 * A session that is over. `kind` says where it came from: a request (on demand, or a booking whose
 * call was opened) or a booking that never became a call (cancelled, missed or never taken).
 */
export interface PastSession {
  kind: 'request' | 'booking';
  id: number;
  when: string;
  channel: 'on_demand' | 'booked';
  session_type: string;
  session_type_label: string;
  priority: 'NORMAL' | 'EMERGENCY';
  requested_by: Person | null;
  institution: string | null;
  interpreter: string | null;
  duration_minutes: number | null;
  outcome: PastOutcome;
  outcome_label: string;
}

const query = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && String(value).trim() !== '') q.set(key, String(value).trim());
  });
  const text = q.toString();
  return text ? `?${text}` : '';
};

/** GET /api/v1/dashboard/admin/sessions/upcoming/: soonest first. */
export const fetchUpcomingSessions = (params: {
  status?: string;
  search?: string;
  page?: number;
}) => api<Page<UpcomingSession>>(`/api/v1/dashboard/admin/sessions/upcoming/${query(params)}`);

/** GET /api/v1/dashboard/admin/sessions/past/: newest first. */
export const fetchPastSessions = (params: {
  outcome?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
}) => api<Page<PastSession>>(`/api/v1/dashboard/admin/sessions/past/${query(params)}`);

export const CHANNEL_LABEL: Record<PastSession['channel'], string> = {
  on_demand: 'On demand',
  booked: 'Booked',
};

/** "Mon 1 Dec 2026, 10:00". */
export const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** "45 min", "1 h 5 min", or a dash. */
export function formatMinutes(minutes: number | null) {
  if (minutes === null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}
