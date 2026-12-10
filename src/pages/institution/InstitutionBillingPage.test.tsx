import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelSubscription,
  changePlan,
  downloadPdf,
  getBillingDetails,
  getInvoices,
  getPlans,
  getSubscription,
  getUsage,
  resumeSubscription,
  saveBillingDetails,
  type Invoice,
  type Plan,
  type Subscription,
  type TrialCalls,
  type Usage,
} from '../../services/billing';
import { InstitutionBillingPage } from './InstitutionBillingPage';

vi.mock('../../services/billing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/billing')>();
  return {
    ...actual,
    getPlans: vi.fn(),
    getSubscription: vi.fn(),
    getUsage: vi.fn(),
    subscribe: vi.fn(),
    changePlan: vi.fn(),
    cancelSubscription: vi.fn(),
    resumeSubscription: vi.fn(),
    getInvoices: vi.fn(),
    getBillingDetails: vi.fn(),
    saveBillingDetails: vi.fn(),
    downloadPdf: vi.fn(),
  };
});

const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 2,
  name: 'Standard',
  description: 'For regular use.',
  minutes_per_month: 150,
  monthly_price: 55000,
  rate_per_minute: 350,
  features: ['150 minutes included every month', 'Standard interpreter booking'],
  is_default: false,
  is_active: true,
  sort_order: 1,
  ...over,
});
const STARTER = plan({
  id: 1,
  name: 'Starter',
  description: 'Pay only for the minutes you use.',
  minutes_per_month: 0,
  monthly_price: 0,
  rate_per_minute: 400,
  features: ['Pay as you go: no monthly fee'],
  is_default: true,
  sort_order: 0,
});
const STANDARD = plan();
const PREMIUM = plan({
  id: 3,
  name: 'Premium',
  minutes_per_month: 500,
  monthly_price: 150000,
  rate_per_minute: 300,
  features: ['Priority interpreter booking', 'Support 24/7'],
  sort_order: 2,
});
const PLANS = [STARTER, STANDARD, PREMIUM];

const trial = (over: Partial<TrialCalls> = {}): TrialCalls => ({
  calls_total: 5,
  calls_used: 2,
  calls_left: 3,
  minutes_per_call: 10,
  ...over,
});

const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: 9,
  plan: STARTER,
  billing_period: 'monthly',
  status: 'active',
  status_label: 'Active',
  minutes_per_month: 0,
  price: 0,
  rate_per_minute: 400,
  trial_ends_at: null,
  current_period_start: '2026-12-08T09:00:00+03:00',
  current_period_end: '2027-01-08T09:00:00+03:00',
  next_plan: null,
  next_billing_period: '',
  cancel_at_period_end: false,
  cancelled_at: null,
  ...over,
});
const onStandard = (over: Partial<Subscription> = {}) =>
  sub({ plan: STANDARD, minutes_per_month: 150, price: 55000, rate_per_minute: 350, ...over });

const usage = (over: Partial<Usage> = {}): Usage => ({
  plan: 'Standard',
  fee: 55000,
  rate: 350,
  window_start: '2026-12-08T09:00:00+03:00',
  window_end: '2027-01-08T09:00:00+03:00',
  days_left: 12,
  included: 150,
  used: 90,
  remaining: 60,
  percent: 60,
  extra: 0,
  extra_charge: 0,
  low: false,
  long_calls: 0,
  trial: trial(),
  limited: null,
  emergency_calls_left: null,
  by_staff: [
    { staff_id: 3, name: 'Grace Achieng', department: 'Maternity', minutes: 70, sessions: 4 },
  ],
  sessions: [
    {
      id: 9,
      ended_at: '2026-12-10T10:00:00+03:00',
      staff: 'Grace Achieng',
      minutes: 150,
      counted: 300,
      emergency: true,
      long_call: true,
      trial: false,
    },
  ],
  ...over,
});

const invoice = (over: Partial<Invoice> = {}): Invoice => ({
  id: 4,
  number: 'SC-INV-2026-0001',
  institution: 'Mulago Hospital',
  status: 'issued',
  status_label: 'Issued',
  issued_at: '2026-12-08T09:00:00+03:00',
  due_date: '2026-12-22',
  period_start: '2026-12-08T09:00:00+03:00',
  period_end: '2027-01-08T09:00:00+03:00',
  subtotal: 55000,
  vat_percent: 0,
  vat_amount: 0,
  total: 55000,
  bill_to_name: 'Mulago Hospital',
  paid_at: null,
  paid_reference: '',
  amount_received: 0,
  wht_amount: 0,
  wht_certificate: '',
  wht_certificate_due: false,
  efris_fdn: '',
  cancel_reason: '',
  lines: [],
  ...over,
});

beforeEach(() => {
  vi.mocked(getPlans).mockReset().mockResolvedValue(PLANS);
  vi.mocked(getSubscription).mockReset();
  vi.mocked(getUsage).mockReset().mockResolvedValue({ usage: null });
  vi.mocked(changePlan).mockReset();
  vi.mocked(cancelSubscription).mockReset();
  vi.mocked(resumeSubscription).mockReset();
  vi.mocked(getInvoices).mockReset();
  vi.mocked(getBillingDetails).mockReset();
  vi.mocked(saveBillingDetails).mockReset();
  vi.mocked(downloadPdf).mockReset().mockResolvedValue(undefined);
});

describe('InstitutionBillingPage (pricing v2)', () => {
  it('shows the institution on Starter with its free trial calls and the three plans', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    render(<InstitutionBillingPage />);

    expect(await screen.findByText('Starter plan')).toBeInTheDocument();
    expect(screen.getByText(/No monthly fee · Every minute at UGX 400/)).toBeInTheDocument();
    expect(screen.getByTestId('trial-calls')).toHaveTextContent('Free trial calls: 3 of 5 left');
    const cards = screen.getAllByTestId('plan');
    expect(cards).toHaveLength(3);
    expect(cards[1]).toHaveTextContent('UGX 55,000 / month');
    expect(cards[1]).toHaveTextContent('150 minutes included, then UGX 350 a minute');
    expect(cards[2]).toHaveTextContent('Support 24/7');
    // Starter has no fee, so there is nothing to cancel.
    expect(screen.queryByRole('button', { name: 'Cancel plan' })).not.toBeInTheDocument();
  });

  it('upgrades at once, saying the first month is invoiced today', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    vi.mocked(changePlan).mockResolvedValue(onStandard());
    render(<InstitutionBillingPage />);

    const cards = await screen.findAllByTestId('plan');
    await user.click(within(cards[1]).getByRole('button', { name: 'Upgrade now' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('It starts now');
    expect(screen.getByRole('dialog')).toHaveTextContent('UGX 55,000');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(changePlan).toHaveBeenCalledWith(2);
  });

  it('a lower plan applies from the next month', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: sub({
        plan: PREMIUM,
        minutes_per_month: 500,
        price: 150000,
        rate_per_minute: 300,
      }),
      trial: trial({ calls_left: 0 }),
    });
    render(<InstitutionBillingPage />);

    const cards = await screen.findAllByTestId('plan');
    await user.click(within(cards[1]).getByRole('button', { name: /Switch from 8 Jan 2027/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent('It starts on 8 Jan 2027');
    expect(screen.queryByTestId('trial-calls')).not.toBeInTheDocument();
  });

  it('cancelling a plan with a fee moves the institution to Starter at the end of the month', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: onStandard(), trial: trial() });
    vi.mocked(cancelSubscription).mockResolvedValue(onStandard({ cancel_at_period_end: true }));
    render(<InstitutionBillingPage />);

    await user.click(await screen.findByRole('button', { name: 'Cancel plan' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('stops on 8 Jan 2027');
    expect(dialog).toHaveTextContent('move to the Starter plan');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel plan' }));
    expect(cancelSubscription).toHaveBeenCalled();
  });

  it('a cancelled plan says when it stops and can be kept', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: onStandard({ cancel_at_period_end: true, next_plan: STARTER }),
      trial: trial(),
    });
    vi.mocked(resumeSubscription).mockResolvedValue(onStandard());
    render(<InstitutionBillingPage />);

    expect(await screen.findByText('Stops on 8 Jan 2027')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep my plan' }));
    expect(resumeSubscription).toHaveBeenCalled();
  });

  it('shows the included minutes used and the 50-minutes-left reminder', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: onStandard(), trial: trial() });
    vi.mocked(getUsage).mockResolvedValue({
      usage: usage({ used: 110, remaining: 40, percent: 73, low: true }),
    });
    render(<InstitutionBillingPage />);

    const meter = await screen.findByTestId('usage-meter');
    expect(meter).toHaveTextContent('110 of 150 minutes used');
    expect(meter).toHaveTextContent('Only 40 minutes left. Please renew your minutes');
    expect(meter).toHaveTextContent('UGX 350 a minute');
  });

  it('shows extra minutes and what they will cost', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: onStandard(), trial: trial() });
    vi.mocked(getUsage).mockResolvedValue({
      usage: usage({
        used: 210,
        remaining: 0,
        percent: 100,
        extra: 60,
        extra_charge: 21000,
        low: true,
      }),
    });
    render(<InstitutionBillingPage />);

    expect(await screen.findByTestId('usage-meter')).toHaveTextContent(
      '60 minutes beyond the included ones so far: UGX 21,000 on your invoice',
    );
  });

  it('says when SignConnect gave minutes back', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: onStandard(), trial: trial() });
    vi.mocked(getUsage).mockResolvedValue({ usage: usage({ credited: 5 }) });
    render(<InstitutionBillingPage />);

    expect(await screen.findByTestId('usage-credited')).toHaveTextContent(
      'Includes 5 minutes given back by SignConnect.',
    );
  });

  it('on Starter, shows the minutes this month and what they cost', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    vi.mocked(getUsage).mockResolvedValue({
      usage: usage({
        plan: 'Starter',
        fee: 0,
        rate: 400,
        included: 0,
        used: 30,
        extra: 30,
        extra_charge: 12000,
      }),
    });
    render(<InstitutionBillingPage />);

    const meter = await screen.findByTestId('usage-meter');
    expect(meter).toHaveTextContent('30 minutes this month');
    expect(meter).toHaveTextContent('UGX 12,000 so far');
  });

  it('says when calls are paused and how many emergency calls are left', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: onStandard(), trial: trial() });
    vi.mocked(getUsage).mockResolvedValue({
      usage: usage({
        limited: { code: 'invoice_overdue', message: '...' },
        emergency_calls_left: 1,
      }),
    });
    render(<InstitutionBillingPage />);

    expect(await screen.findByTestId('usage-limited')).toHaveTextContent(
      'Calls are paused until an overdue invoice is paid',
    );
    expect(screen.getByTestId('usage-limited')).toHaveTextContent(
      '1 emergency call can still be made',
    );
  });

  it('lists calls with emergency, long-call and trial marks on the Usage tab', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: onStandard(), trial: trial() });
    vi.mocked(getUsage).mockResolvedValue({ usage: usage() });
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Usage' }));

    expect((await screen.findAllByTestId('usage-staff'))[0]).toHaveTextContent('4 calls');
    const call = screen.getByTestId('usage-session');
    expect(call).toHaveTextContent('150 min (counts as 300)');
    expect(call).toHaveTextContent('Emergency');
    expect(call).toHaveTextContent('2 interpreters');
  });

  it('downloads a proforma invoice for a plan with a fee', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    render(<InstitutionBillingPage />);

    const cards = await screen.findAllByTestId('plan');
    expect(within(cards[0]).queryByRole('button', { name: /proforma/ })).not.toBeInTheDocument();
    await user.click(within(cards[1]).getByRole('button', { name: /proforma/ }));

    expect(downloadPdf).toHaveBeenCalledWith(
      '/api/v1/billing/proforma/?plan=2',
      'SignConnect-proforma-Standard.pdf',
    );
  });

  it('explains that invoices are sent automatically when there are none yet', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    vi.mocked(getInvoices).mockResolvedValue([]);
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Invoices' }));

    expect(await screen.findByTestId('no-invoices')).toHaveTextContent(
      'SignConnect sends your invoices automatically',
    );
  });

  it('lists invoices with a PDF download', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    vi.mocked(getInvoices).mockResolvedValue([invoice()]);
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Invoices' }));
    const row = await screen.findByTestId('invoice');
    expect(row).toHaveTextContent('UGX 55,000');
    await user.click(within(row).getByRole('button', { name: /PDF/ }));
    expect(downloadPdf).toHaveBeenCalledWith(
      '/api/v1/billing/invoices/4/pdf/',
      'SC-INV-2026-0001.pdf',
    );
  });

  it('shows the saved billing details and edits them', async () => {
    const user = userEvent.setup();
    const saved = {
      billing_email: '',
      address: 'Plot 1, Kampala',
      tin: '',
      default_email: 'admin@mulago.example',
      institution_name: 'Mulago Hospital',
    };
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    vi.mocked(getBillingDetails).mockResolvedValue(saved);
    vi.mocked(saveBillingDetails).mockImplementation(async (d) => ({ ...saved, ...d }));
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Billing details' }));
    await user.click(await screen.findByRole('button', { name: 'Edit details' }));
    await user.type(screen.getByLabelText(/emailed to/), 'accounts@mulago.example');
    await user.click(screen.getByRole('button', { name: 'Save details' }));

    await waitFor(() =>
      expect(saveBillingDetails).toHaveBeenCalledWith({
        billing_email: 'accounts@mulago.example',
        address: 'Plot 1, Kampala',
        tin: '',
      }),
    );
  });

  it('shows no VAT anywhere, and reminds the institution to send a WHT certificate', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial: trial() });
    vi.mocked(getInvoices).mockResolvedValue([
      invoice({
        status: 'paid',
        status_label: 'Paid',
        wht_amount: 3300,
        wht_certificate_due: true,
      }),
    ]);
    render(<InstitutionBillingPage />);

    await screen.findAllByTestId('plan');
    expect(document.body.textContent).not.toMatch(/VAT/);
    await user.click(screen.getByRole('tab', { name: 'Invoices' }));
    expect(await screen.findByTestId('invoice')).toHaveTextContent('Send WHT certificate');
  });
});
