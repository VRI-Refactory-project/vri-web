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
  /** The server's reference for the entry, or the session for a free trial call. Shown on the receipt. */
  reference: string;
  /** The mobile money number it went through, e.g. "MTN ••• 4821"; empty when none. */
  via: string;
}

export const CHIP_LABEL: Record<Chip, string> = {
  completed: 'Completed',
  paid: 'Completed',
  free: 'Free',
  sent: 'Sent',
  waiting: 'Waiting for approval',
  pending: 'Pending',
  failed: 'Failed',
};

const NETWORK: Record<string, string> = { MTN: 'MTN', AIRTEL: 'Airtel' };

const via = (e: ApiWalletEntry) =>
  e.phone_ending ? `${NETWORK[e.network] ?? e.network} ••• ${e.phone_ending}` : '';

const account = (e: ApiWalletEntry) => (e.phone_ending ? ` (${via(e)})` : '');

function fromEntry(e: ApiWalletEntry): MoneyRow {
  const base = {
    key: `w${e.id}`,
    date: e.created_at,
    amount: e.amount,
    detail: '',
    reference: e.reference,
    via: via(e),
  };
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
      reference: `Session ${r.id}`,
      via: '',
    }));
  return [...entries.map(fromEntry), ...free].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
}

export type MoneyFilter = 'all' | 'in' | 'calls' | 'withdrawals' | 'pending';

export const MONEY_FILTERS: { id: MoneyFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in', label: 'Money In' },
  { id: 'calls', label: 'Calls' },
  { id: 'withdrawals', label: 'Withdrawals' },
  { id: 'pending', label: 'Pending' },
];

/** The filter button beside the search box: narrows whatever tab is open by how the entry ended. */
export type StatusFilter = 'any' | 'completed' | 'pending' | 'failed';

export const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'any', label: 'Any status' },
  { id: 'completed', label: 'Completed' },
  { id: 'pending', label: 'Pending' },
  { id: 'failed', label: 'Failed' },
];

const STATUS_CHIPS: Record<Exclude<StatusFilter, 'any'>, Chip[]> = {
  completed: ['completed', 'paid', 'sent', 'free'],
  pending: ['pending', 'waiting'],
  failed: ['failed'],
};

export function filterMoney(
  rows: MoneyRow[],
  filter: MoneyFilter,
  search: string,
  status: StatusFilter = 'any',
): MoneyRow[] {
  const needle = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'in' && !(r.group === 'topup' && r.chip === 'completed')) return false;
    if (filter === 'calls' && r.group !== 'call') return false;
    if (filter === 'withdrawals' && r.group !== 'withdrawal') return false;
    if (filter === 'pending' && r.chip !== 'pending' && r.chip !== 'waiting') return false;
    if (status !== 'any' && !STATUS_CHIPS[status].includes(r.chip)) return false;
    return !needle || `${r.title} ${r.detail} ${CHIP_LABEL[r.chip]}`.toLowerCase().includes(needle);
  });
}

/**
 * Money spent on calls so far this month, added up day by day: one number for each day from the 1st to
 * today, each the total up to the end of that day. It draws the little line on the Total Spent card.
 */
export function spendByDay(entries: ApiWalletEntry[], now: Date = new Date()): number[] {
  const days = Array.from({ length: now.getDate() }, () => 0);
  for (const e of entries) {
    if (e.kind !== 'session_charge' || e.status === 'failed' || e.amount >= 0) continue;
    const when = new Date(e.created_at);
    if (when.getFullYear() !== now.getFullYear() || when.getMonth() !== now.getMonth()) continue;
    const day = when.getDate() - 1;
    if (day < days.length) days[day] += -e.amount;
  }
  let total = 0;
  return days.map((spent) => (total += spent));
}
