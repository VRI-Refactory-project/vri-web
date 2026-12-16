import { api } from './api';
import { photoSrc } from './photos';

/** An interpreter a Deaf user could be connected to right now. */
export interface AvailableInterpreter {
  id: number;
  name: string;
  signLanguages: string[];
  specialisation: string;
  /** Everything they cover, one label each (e.g. "Medical / Health"). */
  specialisations: string[];
  /** Out of 5, from Deaf users' feedback; null until someone has rated them. */
  averageRating: number | null;
  /** Calls they have completed. */
  completedCalls: number;
  photoUrl: string | null;
}

/** GET /api/v1/dashboard/deaf/available-interpreters/ (apps/dashboards: AvailableInterpretersView). */
interface ApiInterpreter {
  id: number;
  name: string;
  sign_languages: string[];
  specialisation: string;
  /** The three below are missing from an older server, so they are optional here. */
  specialisations?: string[];
  average_rating?: number | null;
  completed_calls?: number;
  photo_url: string | null;
}

const fromApi = (o: ApiInterpreter): AvailableInterpreter => ({
  id: o.id,
  name: o.name,
  signLanguages: o.sign_languages,
  specialisation: o.specialisation,
  specialisations: o.specialisations ?? (o.specialisation ? o.specialisation.split(', ') : []),
  averageRating: o.average_rating ?? null,
  completedCalls: o.completed_calls ?? 0,
  photoUrl: photoSrc(o.photo_url),
});

export async function getAvailableInterpreters(): Promise<AvailableInterpreter[]> {
  const raw = await api<ApiInterpreter[]>('/api/v1/dashboard/deaf/available-interpreters/');
  return raw.map(fromApi);
}

/** One interpreter's public profile; the Deaf dashboard opens it from "View profile". */
export interface InterpreterPublicProfile extends AvailableInterpreter {
  availableNow: boolean;
}

export async function getInterpreterProfile(id: number): Promise<InterpreterPublicProfile> {
  const o = await api<ApiInterpreter & { available_now: boolean }>(
    `/api/v1/dashboard/deaf/interpreters/${id}/`,
  );
  return { ...fromApi(o), availableNow: o.available_now };
}
