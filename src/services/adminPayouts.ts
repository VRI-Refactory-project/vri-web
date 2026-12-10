import { api } from './api';
import type { MoneyAccount } from './billing';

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
  /** Where to send it: mobile money (network, phone_number) or a bank account (bank_details). */
  method?: 'mobile_money' | 'bank';
  bank_details?: string;
  /** What sending it cost; the interpreter receives amount - transfer_charge. */
  transfer_charge?: number;
  /** Which of SignConnect's accounts it was sent from ('' until sent). */
  sent_from?: MoneyAccount | '';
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

/**
 * The administrator has sent the money from one of SignConnect's accounts. The reference is the
 * transaction id, if any; the charge is what sending it cost (the interpreter bears it).
 */
export const markPayoutSent = (
  id: number,
  sent: { sent_from: MoneyAccount; transfer_charge?: number; provider_ref?: string },
) => post(id, 'complete', { provider_ref: '', transfer_charge: 0, ...sent });

/** Not sent: the money goes back to the interpreter's balance. */
export const rejectPayout = (id: number, reason = '') => post(id, 'reject', { reason });

/** Where a payout goes, in words: "MTN Mobile Money +256 771 234 567" or "Bank: Stanbic, …". */
export const destination = (payout: Payout) =>
  payout.method === 'bank'
    ? `Bank: ${payout.bank_details}`
    : `${networkLabel(payout.network)} ${displayNumber(payout.phone_number)}`;

export const networkLabel = (network: string) =>
  network === 'AIRTEL' ? 'Airtel Money' : network === 'MTN' ? 'MTN Mobile Money' : network;

/** 256771234567 -> +256 771 234 567 */
export const displayNumber = (digits: string) =>
  digits.length === 12
    ? `+${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`
    : `+${digits}`;
