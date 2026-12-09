import { api } from './api';

/**
 * Card G: one-off bookings for organisations without an account. The landing page's form sends a request;
 * a SignConnect administrator accepts it (an account and an invoice are emailed) or declines it. Once the
 * invoice is paid the session is booked. Whole UGX.
 */

export interface OneOffChoices {
  /** UGX a minute (the Starter rate). */
  rate: number;
  /** Lengths that can be booked, in minutes. */
  durations: number[];
  session_types: { value: string; label: string }[];
}

export interface OneOffRequest {
  organisation_name: string;
  tin: string;
  contact_name: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  duration: number;
  session_type: string;
  note: string;
}

export type OneOffStatus = 'requested' | 'accepted' | 'confirmed' | 'declined';

export interface OneOffBooking extends OneOffRequest {
  id: number;
  rate: number;
  price: number;
  status: OneOffStatus;
  status_label: string;
  /** "Legal / Court, Tue 15 Dec 2026 at 10:00, 1 hour" */
  description: string;
  decline_reason: string;
  invoice_number: string;
  invoice_status: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  confirmed_at: string | null;
  created_at: string;
}

export const getOneOffChoices = () => api<OneOffChoices>('/api/v1/billing/one-off/rate/');

export const requestOneOff = (request: OneOffRequest) =>
  api<{ id: number; price: number; rate: number; description: string }>(
    '/api/v1/billing/one-off/',
    {
      method: 'POST',
      body: JSON.stringify(request),
    },
  );

export const getOneOffBookings = (status: OneOffStatus | '' = '') =>
  api<OneOffBooking[]>(`/api/v1/billing/admin/one-off/${status ? `?status=${status}` : ''}`);

/** Make the organisation's account and email it the invoice. */
export const acceptOneOff = (id: number) =>
  api<OneOffBooking>(`/api/v1/billing/admin/one-off/${id}/accept/`, { method: 'POST' });

export const declineOneOff = (id: number, reason: string) =>
  api<OneOffBooking>(`/api/v1/billing/admin/one-off/${id}/decline/`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

/** 90 -> "1 hour 30 minutes" */
export function lengthText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = hours ? [`${hours} hour${hours === 1 ? '' : 's'}`] : [];
  if (rest) parts.push(`${rest} minutes`);
  return parts.join(' ');
}
