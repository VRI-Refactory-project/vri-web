import { api } from './api';
import { photoSrc } from './photos';

/** An interpreter a Deaf user could be connected to right now. */
export interface AvailableInterpreter {
  id: number;
  name: string;
  signLanguages: string[];
  specialisation: string;
  /** Specialisation codes, e.g. GENERAL, MEDICAL, LEGAL, EDUCATION (for the Home filter chips). */
  specialisations: string[];
  photoUrl: string | null;
  /** Average of Deaf users' ratings, 1 to 5; null until someone rates them. */
  rating: number | null;
  ratingsCount: number;
  completedCalls: number;
}

/** GET /api/v1/dashboard/deaf/available-interpreters/ (apps/dashboards: AvailableInterpretersView). */
interface ApiInterpreter {
  id: number;
  name: string;
  sign_languages: string[];
  specialisation: string;
  specialisations?: string[];
  photo_url: string | null;
  rating?: number | null;
  ratings_count?: number;
  completed_calls?: number;
}

const toInterpreter = (o: ApiInterpreter): AvailableInterpreter => ({
  id: o.id,
  name: o.name,
  signLanguages: o.sign_languages,
  specialisation: o.specialisation,
  specialisations: o.specialisations ?? [],
  photoUrl: photoSrc(o.photo_url),
  rating: o.rating ?? null,
  ratingsCount: o.ratings_count ?? 0,
  completedCalls: o.completed_calls ?? 0,
});

export async function getAvailableInterpreters(): Promise<AvailableInterpreter[]> {
  const raw = await api<ApiInterpreter[]>('/api/v1/dashboard/deaf/available-interpreters/');
  return raw.map(toInterpreter);
}

/** One interpreter's public profile; the Deaf dashboard opens it from "View profile". */
export interface InterpreterPublicProfile extends AvailableInterpreter {
  availableNow: boolean;
}

export async function getInterpreterProfile(id: number): Promise<InterpreterPublicProfile> {
  const o = await api<ApiInterpreter & { available_now: boolean }>(
    `/api/v1/dashboard/deaf/interpreters/${id}/`,
  );
  return { ...toInterpreter(o), availableNow: o.available_now };
}
