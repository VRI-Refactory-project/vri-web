import { api } from './api';

/** Interpreters' requests to take their earnings out, for the administrator to send or reject. Whole UGX. */

export type PayoutStatus = 'pending' | 'completed' | 'failed';

export interface Payout {
  id: number;
  reference: string;
  interpreter_id: number;
  interpreter_name: string;
  /** The amount to send. */
  amount: number;
  network: 'MTN' | 'AIRTEL' | string;
  /** The full number to send to (digits, with country code). */
  phone_number: string;
  status: PayoutStatus;
  failure_reason: string;
  provider_ref: string;
  requested_at: string;
  settled_at: string | null;
}

export interface PayoutList {
  summary: { pending_count: number; pending_amount: number };
  results: Payout[];
}

const PATH = '/api/v1/administration/payouts/';

export const getPayouts = (status: PayoutStatus | 'all' = 'pending') =>
  api<PayoutList>(`${PATH}?status=${status}`);

const post = (id: number, action: 'complete' | 'reject', body: object) =>
  api<Payout>(`${PATH}${id}/${action}/`, { method: 'POST', body: JSON.stringify(body) });

/** The administrator has sent the money; the reference is the mobile money transaction id, if any. */
export const markPayoutSent = (id: number, provider_ref = '') =>
  post(id, 'complete', { provider_ref });

/** Not sent: the money goes back to the interpreter's balance. */
export const rejectPayout = (id: number, reason = '') => post(id, 'reject', { reason });

export const networkLabel = (network: string) =>
  network === 'AIRTEL' ? 'Airtel Money' : network === 'MTN' ? 'MTN Mobile Money' : network;

/** 256771234567 -> +256 771 234 567 */
export const displayNumber = (digits: string) =>
  digits.length === 12
    ? `+${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`
    : `+${digits}`;
