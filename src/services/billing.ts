import { api, apiBlob } from './api';

/** Institution billing (batch 1): plans, the institution's subscription, invoices. Whole UGX. */

export type BillingPeriod = 'monthly' | 'annual';

export interface Plan {
  id: number;
  name: string;
  description: string;
  minutes_per_month: number;
  /** VAT-exclusive. */
  monthly_price: number;
  annual_price: number;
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
  trial_ends_at: string | null;
  current_period_start: string;
  current_period_end: string;
  next_plan: Plan | null;
  next_billing_period: BillingPeriod | '';
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
}

export interface SubscriptionState {
  subscription: Subscription | null;
  trial_available: boolean;
}

export type InvoiceStatus = 'issued' | 'paid' | 'overdue' | 'cancelled';

export type InvoiceKind = 'plan' | 'topup' | 'overage';

export interface Invoice {
  id: number;
  number: string;
  /** What it is for: the plan, extra minutes bought, or minutes over the plan (batch 3). */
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
  vat_percent: number;
  vat_amount: number;
  total: number;
  bill_to_name: string;
  paid_at: string | null;
  paid_reference: string;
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

export interface CompanyDetails {
  name: string;
  tin: string;
  address: string;
  vat_percent: number;
  payment_terms_days: number;
  bank: { label: string; value: string }[];
  /** True while the TIN, bank or contact details are still placeholders on invoices. */
  placeholder: boolean;
  missing: string[];
}

const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

// --- institution administrator ---
export const getPlans = () => api<Plan[]>('/api/v1/billing/plans/');
export const getSubscription = () => api<SubscriptionState>('/api/v1/billing/subscription/');
export const subscribe = (plan: number, billing_period: BillingPeriod) =>
  post<Subscription>('/api/v1/billing/subscription/', { plan, billing_period });
export const changePlan = (plan: number, billing_period: BillingPeriod) =>
  post<Subscription>('/api/v1/billing/subscription/change/', { plan, billing_period });
export const cancelSubscription = () => post<Subscription>('/api/v1/billing/subscription/cancel/');
export const resumeSubscription = () => post<Subscription>('/api/v1/billing/subscription/resume/');
export const getInvoices = () => api<Invoice[]>('/api/v1/billing/invoices/');

/** This month's minutes against the plan (the trial's during the trial), batch 2. */
export interface Usage {
  trial: boolean;
  window_start: string;
  window_end: string;
  days_left: number;
  /** The plan's (or trial's) minutes plus top-up minutes left. */
  allowance: number;
  plan_minutes: number;
  topup_minutes: number;
  used: number;
  remaining: number;
  percent: number;
  over: number;
  by_staff: {
    staff_id: number | null;
    name: string;
    department: string;
    minutes: number;
    sessions: number;
  }[];
  sessions: { id: number; ended_at: string; staff: string; minutes: number; emergency: boolean }[];
  /** Why non-emergency sessions are limited now, or null. Emergencies are never limited. */
  limited: { code: 'minutes_used_up' | 'invoice_overdue' | 'no_plan'; message: string } | null;
}

/** Extra minutes (batch 3): the packs on offer and this period's purchases. */
export interface TopUps {
  packs: { minutes: number; price: number }[];
  available: boolean;
  reason: string;
  vat_percent: number;
  bought: {
    id: number;
    minutes: number;
    price: number;
    valid_until: string;
    created_at: string;
    invoice: string;
  }[];
}
export const getTopUps = () => api<TopUps>('/api/v1/billing/topups/');
export const buyTopUp = (minutes: number) =>
  post<TopUps['bought'][number]>('/api/v1/billing/topups/', { minutes });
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
export const markInvoicePaid = (id: number, reference: string) =>
  post<Invoice>(`/api/v1/billing/admin/invoices/${id}/mark-paid/`, { reference });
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
export const proformaPath = (plan: number, period: BillingPeriod) =>
  `/api/v1/billing/proforma/?plan=${plan}&period=${period}`;

// --- formatting ---
export const ugx = (amount: number) => `UGX ${amount.toLocaleString('en-US')}`;
export const formatDay = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';
export const periodLabel = (period: BillingPeriod | '') =>
  period === 'annual' ? 'Annual' : 'Monthly';
