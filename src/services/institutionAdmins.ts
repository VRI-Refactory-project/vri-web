import { api } from './api';

/** An institution administrator, as their staff see them. */
export interface InstitutionAdministrator {
  name: string;
  email: string;
}

/** Who the institution's administrators are (for its staff). */
export const getAdministrators = () =>
  api<InstitutionAdministrator[]>('/api/v1/institutions/me/administrators/');

/** A staff member writes to all their institution's administrators (they reply by email). */
export const messageAdministrators = (subject: string, message: string) =>
  api<{ id: number; sent_to: number }>('/api/v1/institutions/me/admin-messages/', {
    method: 'POST',
    body: JSON.stringify({ subject, message }),
  });
