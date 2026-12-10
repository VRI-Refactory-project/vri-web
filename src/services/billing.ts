import { api, apiBlob } from './api';

/**
 * Institution billing (pricing v2, the client's package pricing): plans with a monthly fee, minutes
 * included and a price per minute after them; every institution starts on the default plan (Starter, pay
 * as you go) with free trial calls; one invoice a month. Whole UGX. No VAT (SignConnect is not VAT
 * registered); an institution may withhold tax and send the WHT certificate.
 */

/** Billing is monthly (yearly billing was dropped). Kept as a type for older records. */
export type BillingPeriod = 'monthly' | 'annual';

export interface Plan {
  id: number;
  name: string;
  description: string;
  /** Minutes included each month (0: pay as you go). */
  minutes_per_month: number;
  /** Per month (0: no fee). */
  monthly_price: number;
  /** Per minute beyond the included minutes. */
  rate_per_minute: number;
  /** Short lines for the plan card, e.g. "Support 24/7". */
  features: string[];
  /** The plan every institution starts on. */
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
}

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'cancelled';

export interface Subscription {
  id: number;
  plan: Plan;
  billing_period: BillingPeriod;
  status: SubscriptionStatus;
  status_label: string;
  minutes_per_month: number;
  price: number;
  rate_per_minute: number;
  trial_ends_at: string | null;
  current_period_start: string;
  current_period_end: string;
  next_plan: Plan | null;
  next_billing_period: BillingPeriod | '';
  /** True when the plan stops at the month's end (the institution then moves to the default plan). */
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
}

/** The institution's free trial calls: each free up to `minutes_per_call`. */
export interface TrialCalls {
  calls_total: number;
  calls_used: number;
  calls_left: number;
  minutes_per_call: number;
}

export interface SubscriptionState {
  subscription: Subscription | null;
  trial: TrialCalls;
}

export type InvoiceStatus = 'issued' | 'paid' | 'overdue' | 'cancelled';

/** plan: the monthly fee (with last month's minutes); overage: minutes used only; topup: older packs. */
export type InvoiceKind = 'plan' | 'topup' | 'overage';

export interface Invoice {
  id: number;
  number: string;
  kind?: InvoiceKind;
  kind_label?: string;
  institution: string;
  status: InvoiceStatus;
  status_label: string;
  issued_at: string;
  due_date: string;
  period_start: string | null;
  period_end: string | null;
  subtotal: number;
  /** 0 on new invoices (no VAT); kept for older ones. */
  vat_percent: number;
  vat_amount: number;
  total: number;
  bill_to_name: string;
  paid_at: string | null;
  paid_reference: string;
  /** Which of SignConnect's accounts the payment arrived in ('' before it was paid). */
  paid_to?: MoneyAccount | '';
  /** How it was paid: by bank transfer, plus withholding tax the institution paid to URA. */
  amount_received: number;
  wht_amount: number;
  wht_certificate: string;
  /** Paid with withholding tax, but the certificate has not been recorded yet. */
  wht_certificate_due: boolean;
  efris_fdn: string;
  cancel_reason: string;
  lines: { description: string; quantity: number; unit_price: number; amount: number }[];
}

export interface BillingDetails {
  billing_email: string;
  address: string;
  tin: string;
  /** Used when billing_email is empty: the institution administrator's email. */
  default_email?: string;
  /** The institution's name, shown first under "Bill to". */
  institution_name?: string;
}

/** SignConnect's accounts that hold the money (the pool). */
export type MoneyAccount = 'bank' | 'airtel_merchant';
export const MONEY_ACCOUNTS: { id: MoneyAccount; label: string }[] = [
  { id: 'bank', label: 'Bank account' },
  { id: 'airtel_merchant', label: 'Airtel merchant' },
];

export interface CompanyDetails {
  name: string;
  tin: string;
  address: string;
  wht_percent: number;
  payment_terms_days: number;
  bank: { label: string; value: string }[];
  /** The Airtel merchant account institutions can also pay to. */
  airtel?: { label: string; value: string }[];
  /** True while the TIN, bank or contact details are still placeholders on invoices. */
  placeholder: boolean;
  missing: string[];
}

/** This month's minutes counted against the plan, what is left or charged extra, and the trial calls. */
export interface Usage {
  plan: string;
  fee: number;
  /** Price per minute beyond the included minutes. */
  rate: number;
  window_start: string;
  window_end: string;
  days_left: number;
  /** Minutes included this month (0 on pay as you go). */
  included: number;
  /** Minutes counted this month (every minute once; free trial minutes not at all). */
  used: number;
  remaining: number;
  /** Minutes SignConnect gave back this month (they come off the minutes charged). */
  credited?: number;
  percent: number;
  /** Minutes beyond the included ones, and what they cost. */
  extra: number;
  extra_charge: number;
  /** True when only a few included minutes are left. */
  low: boolean;
  long_calls: number;
  trial: TrialCalls;
  /** Why normal calls are paused now (an unpaid invoice), or null. */
  limited: { code: 'invoice_overdue' | 'no_plan'; message: string } | null;
  /** Emergency calls still possible while calls are paused (null when they are not paused). */
  emergency_calls_left: number | null;
  by_staff: {
    staff_id: number | null;
    name: string;
    department: string;
    minutes: number;
    sessions: number;
  }[];
  sessions: {
    id: number;
    ended_at: string;
    staff: string;
    minutes: number;
    counted: number;
    emergency: boolean;
    long_call: boolean;
    trial: boolean;
  }[];
}

const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

// --- institution administrator ---
export const getPlans = () => api<Plan[]>('/api/v1/billing/plans/');
export const getSubscription = () => api<SubscriptionState>('/api/v1/billing/subscription/');
export const subscribe = (plan: number) =>
  post<Subscription>('/api/v1/billing/subscription/', { plan, billing_period: 'monthly' });
export const changePlan = (plan: number) =>
  post<Subscription>('/api/v1/billing/subscription/change/', { plan, billing_period: 'monthly' });
export const cancelSubscription = () => post<Subscription>('/api/v1/billing/subscription/cancel/');
export const resumeSubscription = () => post<Subscription>('/api/v1/billing/subscription/resume/');
export const getInvoices = () => api<Invoice[]>('/api/v1/billing/invoices/');
export const getUsage = () => api<{ usage: Usage | null }>('/api/v1/billing/usage/');
export const getBillingDetails = () => api<BillingDetails>('/api/v1/billing/details/');
export const saveBillingDetails = (details: Partial<BillingDetails>) =>
  api<BillingDetails>('/api/v1/billing/details/', {
    method: 'PATCH',
    body: JSON.stringify(details),
  });

// --- SignConnect administrator ---
export const getAllPlans = () => api<Plan[]>('/api/v1/billing/admin/plans/');
export const createPlan = (plan: Partial<Plan>) => post<Plan>('/api/v1/billing/admin/plans/', plan);
export const updatePlan = (id: number, plan: Partial<Plan>) =>
  api<Plan>(`/api/v1/billing/admin/plans/${id}/`, { method: 'PATCH', body: JSON.stringify(plan) });
export function getAllInvoices(status = '', search = '') {
  const q = new URLSearchParams();
  if (status) q.set('status', status);
  if (search.trim()) q.set('search', search.trim());
  const text = q.toString();
  return api<Invoice[]>(`/api/v1/billing/admin/invoices/${text ? `?${text}` : ''}`);
}
/** Mark paid: by default the whole total by bank; or part by bank and part withheld as tax. */
export const markInvoicePaid = (
  id: number,
  reference: string,
  payment: {
    amount_received?: number;
    wht_amount?: number;
    wht_certificate?: string;
    /** The day the money arrived (YYYY-MM-DD); default today. */
    paid_on?: string;
    /** Which account it arrived in; default the bank. */
    paid_to?: MoneyAccount;
  } = {},
) => post<Invoice>(`/api/v1/billing/admin/invoices/${id}/mark-paid/`, { reference, ...payment });
/** Add the WHT certificate number of an invoice paid with withholding tax. */
export const addWhtCertificate = (id: number, certificate: string) =>
  post<Invoice>(`/api/v1/billing/admin/invoices/${id}/wht-certificate/`, { certificate });
export const recordInvoiceFdn = (id: number, fdn: string) =>
  post<Invoice>(`/api/v1/billing/admin/invoices/${id}/fdn/`, { fdn });
export const cancelInvoice = (id: number, reason: string) =>
  post<Invoice>(`/api/v1/billing/admin/invoices/${id}/cancel/`, { reason });
export const getCompanyDetails = () => api<CompanyDetails>('/api/v1/billing/admin/company/');

// --- PDFs ---
/** Download a PDF from the API with the signed-in session, and save it under `filename`. */
export async function downloadPdf(path: string, filename: string) {
  const blob = await apiBlob(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const invoicePdfPath = (id: number) => `/api/v1/billing/invoices/${id}/pdf/`;
export const proformaPath = (plan: number) => `/api/v1/billing/proforma/?plan=${plan}`;

// --- formatting ---
export const ugx = (amount: number) => `UGX ${amount.toLocaleString('en-US')}`;
export const formatDay = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';
export const minutes = (n: number) => `${n.toLocaleString('en-US')} minute${n === 1 ? '' : 's'}`;
