import { api } from './api';
import type { Network } from './wallet';

/** What a Deaf user sees on My Payments: totals, saved numbers, and what each session cost. */

export type PaymentStatus = 'successful' | 'failed' | 'refunded' | 'free' | 'pending' | 'unbilled';

export interface PaymentRow {
  /** The session's id. */
  id: number;
  description: string;
  /** ISO date and time the session ended. */
  date: string;
  duration_minutes: number | null;
  /** The kind of session, e.g. MEDICAL, and the same for people to read, e.g. Medical. */
  category: string;
  category_label: string;
  /** The network that was charged; empty when nothing was. */
  provider: Network | '';
  /** Whole UGX. Null while the session has not been billed. */
  amount: number | null;
  status: PaymentStatus;
}

export interface PaymentsData {
  currency: string;
  /** Minutes of each free trial call that cost nothing. */
  free_minutes: number;
  /** Free trial calls the person still has. */
  trial_calls_left: number;
  /** What each paid minute costs, in whole UGX (the Starter price). */
  rate_per_minute: number;
  summary: {
    total_spent: number;
    spent_this_month: number;
    completed_sessions: number;
    /** This month's money by kind of session, biggest first. */
    by_category: { category: string; label: string; amount: number }[];
  };
  history: PaymentRow[];
}

export interface PaymentMethod {
  id: number;
  network: Network;
  /** For example "+256 77• ••• 482". The full number is never sent to the browser. */
  phone_masked: string;
  is_selected: boolean;
}

export const getPayments = () => api<PaymentsData>('/api/v1/wallet/payments/');

export const listMethods = () => api<PaymentMethod[]>('/api/v1/wallet/methods/');

export const addMethod = (network: Network, phone: string) =>
  api<PaymentMethod>('/api/v1/wallet/methods/', {
    method: 'POST',
    body: JSON.stringify({ network, phone_number: phone }),
  });

/** Changes only what is given: the network, a new number, or both. */
export const editMethod = (id: number, changes: { network?: Network; phone?: string }) =>
  api<PaymentMethod>(`/api/v1/wallet/methods/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...(changes.network ? { network: changes.network } : {}),
      ...(changes.phone ? { phone_number: changes.phone } : {}),
    }),
  });

export const selectMethod = (id: number) =>
  api<PaymentMethod>(`/api/v1/wallet/methods/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify({ is_selected: true }),
  });

export const removeMethod = (id: number) =>
  api<void>(`/api/v1/wallet/methods/${id}/`, { method: 'DELETE' });

/** How the networks are named in the page. */
export const PROVIDER_LABEL: Record<Network, string> = {
  MTN: 'MTN MoMo',
  AIRTEL: 'Airtel Money',
};

export const METHOD_LABEL: Record<Network, string> = {
  MTN: 'MTN Mobile Money',
  AIRTEL: 'Airtel Money',
};

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  successful: 'Successful',
  failed: 'Failed',
  refunded: 'Refunded',
  free: 'Free Session',
  pending: 'Pending',
  unbilled: 'Not billed yet',
};

export type HistoryFilter = 'all' | 'successful' | 'failed' | 'refunded' | 'free';

export const FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'successful', label: 'Successful' },
  { id: 'failed', label: 'Failed' },
  { id: 'refunded', label: 'Refunded' },
  { id: 'free', label: 'Free' },
];

/** The rows for a filter chip and a search box. Search looks at the words shown in the row. */
export function filterHistory(rows: PaymentRow[], filter: HistoryFilter, search: string) {
  const needle = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter !== 'all' && row.status !== filter) return false;
    if (!needle) return true;
    const provider = row.provider ? PROVIDER_LABEL[row.provider] : '';
    return `${row.description} ${provider} ${STATUS_LABEL[row.status]}`
      .toLowerCase()
      .includes(needle);
  });
}

/** Rows on one page of the history. */
export const PAGE_SIZE = 7;

/** One page of a list. A page number that is too high or too low is brought back into range. */
export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return { page: current, pages, start, items: items.slice(start, start + size) };
}

/**
 * The page numbers to show under a table: the first, the last and the ones around the current page,
 * with 'gap' where pages are left out. Up to seven pages are all shown.
 */
export function pageList(current: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const wanted = [1, current - 1, current, current + 1, pages]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)
    .filter((n, i, all) => all.indexOf(n) === i);
  const out: (number | 'gap')[] = [];
  wanted.forEach((n, i) => {
    const before = wanted[i - 1];
    if (before !== undefined && n - before === 2) out.push(before + 1);
    else if (before !== undefined && n - before > 2) out.push('gap');
    out.push(n);
  });
  return out;
}
