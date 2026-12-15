import { api } from './api';
import type { CallToken } from './callToken';

/**
 * Card G: one-off bookings for organisations without an account. The landing page's form sends a request;
 * a SignConnect administrator accepts it (the session is booked; the invoice PDF and the booking link are
 * emailed) or declines it. The organisation never signs in: its link shows the booking and opens the call
 * once the invoice is paid. Whole UGX.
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
  /** The organisation's booking page ("" until accepted), so an administrator can send it again. */
  link: string;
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

/** Book the session and email the organisation the invoice and its link. */
export const acceptOneOff = (id: number) =>
  api<OneOffBooking>(`/api/v1/billing/admin/one-off/${id}/accept/`, { method: 'POST' });

export const declineOneOff = (id: number, reason: string) =>
  api<OneOffBooking>(`/api/v1/billing/admin/one-off/${id}/decline/`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

/** Where a block of a booking is, as its page shows it. */
export type BlockState = 'finding' | 'confirmed' | 'open' | 'finished' | 'cancelled';

export interface BookedBlock {
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  duration: number;
  /** "Sun 20 Dec 2026 at 10:00, 2 hours (part 1 of 2)" */
  description: string;
  /** "" while SignConnect is still finding one. */
  interpreter: string;
  state: BlockState;
  /** ISO: the call opens 10 minutes before the start. */
  opens_at: string;
}

/** The organisation's booking page (from the emailed link, no sign-in). */
export interface BookingByLink {
  organisation_name: string;
  contact_name: string;
  description: string;
  status: OneOffStatus;
  paid: boolean;
  invoice: { number: string; total: number; due_date: string };
  blocks: BookedBlock[];
  /** Paid, and a block's call is open now. */
  can_join: boolean;
}

/** 404 = not a valid link (or the booking was declined). */
export const getBookingByLink = (code: string) =>
  api<BookingByLink>(`/api/v1/billing/one-off/booking/${encodeURIComponent(code)}/`);

/**
 * Opens (or joins) the call, as the organisation. 402 = the invoice is not paid yet, 409 = not open yet or
 * no interpreter yet, 410 = over. The error's message says which, in words for the organisation.
 */
export const joinBookedCall = (code: string) =>
  api<CallToken & { name: string }>(
    `/api/v1/billing/one-off/booking/${encodeURIComponent(code)}/join/`,
    { method: 'POST' },
  );

/** 90 -> "1 hour 30 minutes" */
export function lengthText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = hours ? [`${hours} hour${hours === 1 ? '' : 's'}`] : [];
  if (rest) parts.push(`${rest} minutes`);
  return parts.join(' ');
}
