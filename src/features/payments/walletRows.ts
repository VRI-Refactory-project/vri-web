import type { PaymentRow } from '../../services/payments';
import type { ApiWalletEntry } from '../../services/wallet';

/** One line of the Deaf user's money list: a top-up, a call, a free trial call, or a withdrawal. */
export type Group = 'topup' | 'call' | 'withdrawal' | 'other';
export type Chip = 'completed' | 'paid' | 'free' | 'sent' | 'waiting' | 'pending' | 'failed';

export interface MoneyRow {
  key: string;
  /** ISO date and time. */
  date: string;
  title: string;
  /** Extra words under the title, e.g. "includes 10 free minutes". */
  detail: string;
  /** Whole UGX with a sign: money in is positive, money out negative. */
  amount: number;
  group: Group;
  chip: Chip;
}

export const CHIP_LABEL: Record<Chip, string> = {
  completed: 'Completed',
  paid: 'Paid',
  free: 'Free',
  sent: 'Sent',
  waiting: 'Waiting for approval',
  pending: 'Pending',
  failed: 'Failed',
};

const NETWORK: Record<string, string> = { MTN: 'MTN', AIRTEL: 'Airtel' };

const account = (e: ApiWalletEntry) =>
  e.phone_ending ? ` (${NETWORK[e.network] ?? e.network} ••• ${e.phone_ending})` : '';

function fromEntry(e: ApiWalletEntry): MoneyRow {
  const base = { key: `w${e.id}`, date: e.created_at, amount: e.amount, detail: '' };
  if (e.kind === 'topup') {
    return {
      ...base,
      title: `Top-up${account(e)}`,
      group: 'topup',
      chip: e.status === 'completed' ? 'completed' : e.status === 'failed' ? 'failed' : 'pending',
      detail: e.status === 'failed' ? e.failure_reason : '',
    };
  }
  if (e.kind === 'payout') {
    return {
      ...base,
      title: `Withdrawal${account(e)}`,
      group: 'withdrawal',
      chip: e.status === 'completed' ? 'sent' : e.status === 'failed' ? 'failed' : 'waiting',
      detail: e.status === 'failed' ? 'Not sent. The money went back to your wallet.' : '',
    };
  }
  if (e.kind === 'session_charge') {
    return {
      ...base,
      title: e.description || 'Call',
      group: 'call',
      chip: e.status === 'failed' ? 'failed' : 'paid',
    };
  }
  return {
    ...base,
    title: e.description || 'Adjustment',
    group: 'other',
    chip: e.status === 'failed' ? 'failed' : e.status === 'pending' ? 'pending' : 'completed',
  };
}

/**
 * Everything that moved money, newest first: the wallet's own entries, plus the free trial calls (which
 * move no money, so the wallet has nothing for them). Paid calls come from the wallet, not twice.
 */
export function moneyRows(entries: ApiWalletEntry[], history: PaymentRow[] = []): MoneyRow[] {
  const free = history
    .filter((r) => r.status === 'free')
    .map<MoneyRow>((r) => ({
      key: `s${r.id}`,
      date: r.date,
      title: `Free trial call${r.duration_minutes ? `, ${r.duration_minutes} min` : ''}`,
      detail: '',
      amount: 0,
      group: 'call',
      chip: 'free',
    }));
  return [...entries.map(fromEntry), ...free].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
}

export type MoneyFilter = 'all' | 'in' | 'calls' | 'withdrawals' | 'pending' | 'failed';

export const MONEY_FILTERS: { id: MoneyFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in', label: 'Money in' },
  { id: 'calls', label: 'Calls' },
  { id: 'withdrawals', label: 'Withdrawals' },
  { id: 'pending', label: 'Pending' },
  { id: 'failed', label: 'Failed' },
];

export function filterMoney(rows: MoneyRow[], filter: MoneyFilter, search: string): MoneyRow[] {
  const needle = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'in' && !(r.group === 'topup' && r.chip === 'completed')) return false;
    if (filter === 'calls' && r.group !== 'call') return false;
    if (filter === 'withdrawals' && r.group !== 'withdrawal') return false;
    if (filter === 'pending' && r.chip !== 'pending' && r.chip !== 'waiting') return false;
    if (filter === 'failed' && r.chip !== 'failed') return false;
    return !needle || `${r.title} ${r.detail} ${CHIP_LABEL[r.chip]}`.toLowerCase().includes(needle);
  });
}
