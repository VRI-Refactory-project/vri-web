import { api } from './api';
import { photoSrc } from './photos';

/** One of the Deaf user's last completed calls ("Recent Sessions & Quick Rebook" on Home). */
export interface RecentSession {
  id: number;
  interpreterId: number;
  interpreterName: string;
  interpreterPhotoUrl: string | null;
  /** ISO date, e.g. "2026-12-15". */
  date: string;
  /** Null when the call has no charge record yet. */
  minutes: number | null;
  /** Whole UGX; 0 for a free trial call, null when the call has no charge record yet. */
  cost: number | null;
  /** GENERAL, MEDICAL, LEGAL or OTHER. */
  sessionType: string;
}

/** GET /api/v1/dashboard/deaf/recent-sessions/ (apps/dashboards: DeafRecentSessionsView). */
interface ApiRecentSession {
  id: number;
  interpreter_id: number;
  interpreter_name: string;
  interpreter_photo_url: string | null;
  date: string;
  minutes: number | null;
  cost: number | null;
  session_type: string;
}

export async function getRecentSessions(): Promise<RecentSession[]> {
  const raw = await api<ApiRecentSession[]>('/api/v1/dashboard/deaf/recent-sessions/');
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => ({
    id: r.id,
    interpreterId: r.interpreter_id,
    interpreterName: r.interpreter_name,
    interpreterPhotoUrl: photoSrc(r.interpreter_photo_url),
    date: r.date,
    minutes: r.minutes,
    cost: r.cost,
    sessionType: r.session_type,
  }));
}
