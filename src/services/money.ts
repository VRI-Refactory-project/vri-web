import { api } from './api';
import type { MoneyAccount } from './billing';

/**
 * SignConnect administrators: the accounts that hold the money (the pool), money moved between them, the
 * opening balances, and the Overview tab (institutions at a glance, revenue, minutes given back). Whole UGX.
 */

export interface AccountBalance {
  account: MoneyAccount;
  label: string;
  balance: number;
  /** The balance on the statement an administrator started from, or null until it is entered. */
  opening_balance: { amount: number; date: string } | null;
}

/** One kind of money in or out in the month: how much, how many, through which accounts. */
export interface MonthPart {
  amount: number;
  count: number;
  accounts: string[];
}

export interface UnpaidInvoice {
  id: number;
  institution: string;
  number: string;
  /** e.g. "Nov minutes" */
  label: string;
  due_date: string;
  status: 'issued' | 'overdue';
  days_overdue: number;
  amount: number;
  /** The interpreters' earnings waiting on this invoice. */
  interpreters_share: number;
}

export interface InterpreterOwed {
  id: number;
  name: string;
  calls: number;
  /** Can be withdrawn now. */
  available: number;
  /** Not withdrawable yet: inside the 14 days, or waiting for an institution to pay. */
  pending: number;
  /** e.g. "MTN MoMo ·· 4417", "Bank · Stanbic ·· 2208"; '' if never set. */
  paid_to: string;
}

export interface Pool {
  as_of: string;
  /** The month shown (its first day) and the months that can be picked. */
  month: string;
  months: string[];
  accounts: AccountBalance[];
  held: number;
  opening_balances_set: boolean;
  whose: { interpreters: number; deaf_users: number; signconnect: number };
  /** More is owed to people than the accounts hold (0 when all is well). */
  short_by: number;
  payouts: {
    waiting_count: number;
    waiting_people: number;
    waiting_amount: number;
    withdrawable_within_14_days: number;
    /** waiting + withdrawable within 14 days */
    due: number;
    /** What the accounts keep after paying everything due (negative: not covered). */
    keeps_after: number;
    /** What to move from the bank into the Airtel merchant account first. */
    move_to_airtel: number;
  };
  this_month: {
    from: string;
    to: string;
    money_in: number;
    money_out: number;
    invoice_payments: MonthPart;
    topups: MonthPart;
    wht_withheld: number;
    interpreter_payouts: MonthPart & { people: number };
    refunds: MonthPart;
    charges: MonthPart;
  };
  balance_moved: { start: number; end: number };
  certificates_due: number;
  coming_in: {
    unpaid_invoices: number;
    unpaid_count: number;
    interpreters_share: number;
    invoices: UnpaidInvoice[];
  };
  interpreters: InterpreterOwed[];
  share_sources: {
    plan_fees: number;
    institution_minutes: number;
    institution_margin_percent: number;
    deaf_calls: number;
  };
}

export interface Movement {
  id: number;
  account: MoneyAccount;
  account_label: string;
  kind: string;
  kind_label: string;
  /** Positive in, negative out. */
  amount: number;
  occurred_on: string;
  reference: string;
  description: string;
  invoice_number: string;
  created_by_name: string;
}

export interface InstitutionRow {
  id: number;
  name: string;
  plan: string;
  used: number;
  included: number;
  credited: number;
  extra: number;
  owed: number;
  unpaid_count: number;
  overdue: boolean;
  paused: boolean;
  last_paid: string | null;
}

export interface RevenueMonth {
  /** The first day of the month, YYYY-MM-DD. */
  month: string;
  invoiced: number;
  paid: number;
  deaf_calls: number;
}

export interface Credit {
  id: number;
  institution: string;
  minutes: number;
  reason: string;
  by: string;
  created_at: string;
  /** It has come off a closed month's invoice. */
  applied: boolean;
}

export interface Overview {
  institutions: InstitutionRow[];
  revenue: RevenueMonth[];
  credits: Credit[];
}

const BASE = '/api/v1/billing/admin';
const post = <T>(path: string, body: unknown) =>
  api<T>(`${BASE}${path}`, { method: 'POST', body: JSON.stringify(body) });

/** month: YYYY-MM (default this month). */
export const getPool = (month?: string) =>
  api<Pool>(`${BASE}/money/pool/${month ? `?month=${month}` : ''}`);

/** Export for accountant: the month's money in and out as an Excel statement (.xlsx). */
export const moneyExportPath = (month: string) => `${BASE}/money/export/?month=${month}`;

export const getMovements = () =>
  api<{ accounts: AccountBalance[]; movements: Movement[] }>(`${BASE}/money/`);

/** The balance on an account's statement to start from (entering it again corrects it). */
export const setOpeningBalance = (account: MoneyAccount, amount: number, date: string) =>
  post<{ accounts: AccountBalance[] }>('/money/opening-balance/', { account, amount, date });

/** Money moved from one account to the other; the charge comes out of the account it left. */
export const recordTransfer = (transfer: {
  from_account: MoneyAccount;
  to_account: MoneyAccount;
  amount: number;
  charge?: number;
  date?: string;
  reference?: string;
}) => post<{ accounts: AccountBalance[] }>('/money/transfers/', transfer);

export const getOverview = () => api<Overview>(`${BASE}/overview/`);

/** Give an institution minutes back; they come off the minutes charged when its month closes. */
export const creditMinutes = (institutionId: number, minutes: number, reason: string) =>
  post<{ credits: Credit[] }>(`/institutions/${institutionId}/credits/`, { minutes, reason });
