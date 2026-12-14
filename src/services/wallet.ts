import { api, ApiError } from './api';

export type TxKind = 'earning' | 'withdrawal' | 'pending';

export interface Transaction {
  id: string;
  title: string;
  detail: string;
  amount: number;
  kind: TxKind;
  status: 'Completed' | 'Pending' | 'Processing' | 'Failed';
}

/** The mobile money networks the server accepts. */
export type Network = 'MTN' | 'AIRTEL';
export const NETWORKS: { id: Network; label: string }[] = [
  { id: 'MTN', label: 'MTN Mobile Money' },
  { id: 'AIRTEL', label: 'Airtel Money' },
];
const networkLabel = (id: string) => NETWORKS.find((n) => n.id === id)?.label ?? id;

export interface ApiWalletEntry {
  id: number;
  reference: string;
  kind: string;
  status: 'pending' | 'completed' | 'failed';
  amount: number;
  currency: string;
  description: string;
  failure_reason: string;
  network: string;
  phone_ending: string;
  created_at: string;
  completed_at: string | null;
  /** A session earning can be withdrawn from then; null or missing: at once. */
  available_at?: string | null;
  /** A payout to a bank account: where it goes. */
  bank_details?: string;
  /** A payout: what sending it cost (the person receives the amount less this). */
  transfer_charge?: number;
  /** A new top-up: the payment page to open, if the provider has one. */
  redirect_url?: string;
}

export interface ApiWallet {
  currency: string;
  payments_available: boolean;
  available: number;
  pending: number;
  /** Days after a call before its earning can be withdrawn. */
  earning_wait_days?: number;
  earned?: number;
  transactions: ApiWalletEntry[];
  /** A Deaf user's call price, UGX a minute. */
  rate_per_minute?: number;
  /** The balance needed to start a call (15 minutes at the price). */
  minimum_to_start?: number;
  /** How many minutes of call the available balance pays for. */
  minutes_available?: number;
  trial_calls_left?: number;
  /** Free minutes at the start of each free trial call. */
  free_minutes?: number;
}

/** One line of the wallet as the pages show it, plus what the interpreter's page adds to it. */
export interface WalletLine extends Transaction {
  /** ISO date, e.g. "2026-10-10". */
  date: string;
  /** What the server calls it: topup, payout, session_charge, session_earning, adjustment. */
  entryKind: string;
}

const TITLES: Record<string, string> = {
  topup: 'Top-up',
  payout: 'Payout',
  session_charge: 'Session charge',
  session_earning: 'Session earning',
  adjustment: 'Adjustment',
};

/** What an administrator or the phone still has to do before a pending entry is settled. */
const STATUS: Record<ApiWalletEntry['status'], (kind: string) => Transaction['status']> = {
  completed: () => 'Completed',
  failed: () => 'Failed',
  // A payout waits for an administrator to send it; a top-up waits for the person's phone.
  pending: (kind) => (kind === 'payout' ? 'Processing' : 'Pending'),
};

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Where a session earning is on its way to being withdrawable, or null for any other entry. */
function earningStage(entry: ApiWalletEntry, now: number): 'waiting' | 'soon' | null {
  if (entry.kind !== 'session_earning') return null;
  if (entry.status === 'pending') return 'waiting';
  if (entry.status === 'completed' && entry.available_at && Date.parse(entry.available_at) > now)
    return 'soon';
  return null;
}

export function toLine(entry: ApiWalletEntry, now: number = Date.now()): WalletLine {
  const account = entry.phone_ending
    ? `${networkLabel(entry.network)} •••• ${entry.phone_ending}`
    : '';
  const stage = earningStage(entry, now);
  const base =
    entry.status === 'failed'
      ? entry.failure_reason || 'Not completed'
      : entry.description || account;
  const charged =
    entry.kind === 'payout' && entry.status === 'completed' && entry.transfer_charge
      ? ` · UGX ${entry.transfer_charge.toLocaleString('en-US')} charge, UGX ${(
          -entry.amount - entry.transfer_charge
        ).toLocaleString('en-US')} received`
      : '';
  const detail = !stage
    ? base + charged
    : !entry.available_at
      ? `${base} · Once the institution pays`
      : `${base} · Available on ${DAY.format(new Date(entry.available_at))}` +
        (stage === 'waiting' ? ', once the institution pays' : '');
  return {
    id: String(entry.id),
    title: TITLES[entry.kind] ?? 'Transaction',
    detail,
    amount: entry.amount,
    kind:
      entry.status === 'pending' || stage ? 'pending' : entry.amount < 0 ? 'withdrawal' : 'earning',
    // An earning still on its way is Pending; the detail says what it waits for.
    status: stage ? 'Pending' : STATUS[entry.status](entry.kind),
    date: entry.created_at.slice(0, 10),
    entryKind: entry.kind,
  };
}

/** The server's wallet, or null while payments are not live (no wallet there, or switched off). */
export async function getApiWallet(): Promise<ApiWallet | null> {
  try {
    return await api<ApiWallet>('/api/v1/wallet/');
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 503)) return null;
    throw err;
  }
}

/** Where payouts go: the number of the latest payout request, if there has been one. */
export function latestPayout(entries: ApiWalletEntry[]): ApiWalletEntry | undefined {
  return entries.find((e) => e.kind === 'payout' && e.status !== 'failed');
}

export interface MoneyRequest {
  /** Whole shillings. */
  amount: number;
  network: Network;
  /** Leave empty to use the number on the person's account. */
  phone: string;
  /** A payout: to mobile money (the default) or to the person's saved bank account. */
  method?: 'mobile_money' | 'bank';
}

const body = ({ amount, network, phone, method }: MoneyRequest) =>
  JSON.stringify(
    method === 'bank'
      ? { amount, method }
      : { amount, network, ...(phone.trim() ? { phone_number: phone.trim() } : {}) },
  );

/** Where payouts go when the person chooses a bank account. */
export interface BankAccount {
  bank_name: string;
  account_name: string;
  account_number: string;
  branch: string;
}

/** "Stanbic, Kampala Road: Joy Nakato, 9030012345678" */
export const bankSummary = (b: BankAccount) =>
  `${b.bank_name}${b.branch ? `, ${b.branch}` : ''}: ${b.account_name}, ${b.account_number}`;

export const getBankAccount = () => api<BankAccount | null>('/api/v1/wallet/bank-account/');

export const saveBankAccount = (account: BankAccount) =>
  api<BankAccount>('/api/v1/wallet/bank-account/', {
    method: 'PUT',
    body: JSON.stringify(account),
  });

/** Asks for earnings to be paid out. The money is held at once and an administrator sends it. */
export async function requestPayout(request: MoneyRequest): Promise<WalletLine> {
  const raw = await api<ApiWalletEntry>('/api/v1/wallet/payouts/', {
    method: 'POST',
    body: body(request),
  });
  return toLine(raw);
}

/** Starts adding money: the person's phone is asked to approve it. Returns the pending top-up. */
export const startTopUp = (request: MoneyRequest) =>
  api<ApiWalletEntry>('/api/v1/wallet/topups/', { method: 'POST', body: body(request) });

/** The top-up as it stands now (the server checks with the provider, so this settles it). */
export const getTopUp = (reference: string) =>
  api<ApiWalletEntry>(`/api/v1/wallet/topups/${encodeURIComponent(reference)}/`);

/** An amount with a sign: "+ $120.00", or "- UGX 5,000" (shillings have no cents). */
export const money = (n: number, symbol = '$') => {
  const sign = n < 0 ? '- ' : n > 0 ? '+ ' : '';
  const cents = symbol === '$';
  const digits = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
  return `${sign}${cents ? '$' : `${symbol} `}${digits}`;
};

export const whole = (n: number, symbol = '$') => `${symbol} ${n.toLocaleString('en-US')}`;

export type TxFilter = 'all' | 'earnings' | 'withdrawals' | 'pending';

/** Generic so a list of richer transactions (e.g. the interpreter's, with dates) keeps its type. */
export function filterTransactions<T extends Transaction>(
  list: T[],
  filter: TxFilter,
  search: string,
): T[] {
  const q = search.trim().toLowerCase();
  return list.filter((t) => {
    if (filter === 'earnings' && t.kind !== 'earning') return false;
    if (filter === 'withdrawals' && t.kind !== 'withdrawal') return false;
    if (filter === 'pending' && t.kind !== 'pending') return false;
    return !q || `${t.title} ${t.detail}`.toLowerCase().includes(q);
  });
}
