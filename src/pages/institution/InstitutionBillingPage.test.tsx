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
  buyTopUp,
  getSubscription,
  getTopUps,
  getUsage,
  resumeSubscription,
  saveBillingDetails,
  subscribe,
  type Invoice,
  type Plan,
  type Subscription,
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
    getTopUps: vi.fn(),
    buyTopUp: vi.fn(),
    resumeSubscription: vi.fn(),
    subscribe: vi.fn(),
    changePlan: vi.fn(),
    cancelSubscription: vi.fn(),
    getInvoices: vi.fn(),
    getBillingDetails: vi.fn(),
    saveBillingDetails: vi.fn(),
    downloadPdf: vi.fn(),
  };
});

const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 2,
  name: 'Standard',
  description: 'For regular use',
  minutes_per_month: 1000,
  monthly_price: 400000,
  annual_price: 4000000,
  is_active: true,
  sort_order: 1,
  ...over,
});
const PLANS = [
  plan({ id: 1, name: 'Starter', monthly_price: 150000, annual_price: 1500000 }),
  plan(),
];

const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: 9,
  plan: plan(),
  billing_period: 'monthly',
  status: 'trial',
  status_label: 'Free trial',
  minutes_per_month: 1000,
  price: 400000,
  trial_ends_at: new Date(Date.now() + 5 * 86_400_000).toISOString(),
  current_period_start: new Date().toISOString(),
  current_period_end: new Date(Date.now() + 5 * 86_400_000).toISOString(),
  next_plan: null,
  next_billing_period: '',
  cancel_at_period_end: false,
  cancelled_at: null,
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
  subtotal: 400000,
  vat_percent: 18,
  vat_amount: 72000,
  total: 472000,
  bill_to_name: 'Mulago Hospital',
  paid_at: null,
  paid_reference: '',
  efris_fdn: '',
  cancel_reason: '',
  lines: [],
  ...over,
});

beforeEach(() => {
  vi.mocked(getPlans).mockReset().mockResolvedValue(PLANS);
  vi.mocked(getSubscription).mockReset();
  vi.mocked(getUsage).mockReset().mockResolvedValue({ usage: null });
  vi.mocked(getTopUps).mockReset();
  vi.mocked(buyTopUp).mockReset();
  vi.mocked(subscribe).mockReset();
  vi.mocked(changePlan).mockReset();
  vi.mocked(cancelSubscription).mockReset();
  vi.mocked(resumeSubscription).mockReset();
  vi.mocked(getInvoices).mockReset();
  vi.mocked(getBillingDetails).mockReset();
  vi.mocked(saveBillingDetails).mockReset();
  vi.mocked(downloadPdf).mockReset().mockResolvedValue(undefined);
});

const usage = (over: Partial<Usage> = {}): Usage => ({
  trial: false,
  window_start: '2026-12-01T09:00:00+03:00',
  window_end: '2027-01-01T09:00:00+03:00',
  days_left: 12,
  allowance: 1000,
  plan_minutes: 1000,
  topup_minutes: 0,
  used: 320,
  remaining: 680,
  percent: 32,
  over: 0,
  by_staff: [
    { staff_id: 3, name: 'Grace Achieng', department: 'Maternity', minutes: 200, sessions: 6 },
    { staff_id: 4, name: 'Dr Okello', department: '', minutes: 120, sessions: 1 },
  ],
  sessions: [
    {
      id: 9,
      ended_at: '2026-12-10T10:00:00+03:00',
      staff: 'Grace Achieng',
      minutes: 25,
      emergency: true,
    },
  ],
  limited: null,
  ...over,
});

describe('InstitutionBillingPage', () => {
  it('offers the free trial when the institution has no plan yet', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: null, trial_available: true });
    vi.mocked(subscribe).mockResolvedValue(sub());
    render(<InstitutionBillingPage />);

    const cards = await screen.findAllByTestId('plan');
    expect(screen.getByText(/7-day free trial/)).toBeInTheDocument();
    expect(cards[1]).toHaveTextContent('UGX 400,000');
    await user.click(within(cards[1]).getByRole('button', { name: 'Start free trial' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Your 7-day free trial starts now');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(subscribe).toHaveBeenCalledWith(2, 'monthly');
  });

  it('switches the prices to annual', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: null, trial_available: true });
    render(<InstitutionBillingPage />);
    await screen.findAllByTestId('plan');

    await user.click(screen.getByRole('button', { name: /Annual/ }));

    expect(screen.getAllByTestId('plan')[1]).toHaveTextContent('UGX 4,000,000');
  });

  it('shows the trial and that emergencies are never blocked', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    render(<InstitutionBillingPage />);

    expect(await screen.findByText('Standard plan')).toBeInTheDocument();
    expect(screen.getByText(/Free trial: 5 days left/)).toBeInTheDocument();
    expect(screen.getByText(/Emergency sessions are never blocked/)).toBeInTheDocument();
    expect(screen.getAllByTestId('plan')[1]).toHaveTextContent('Current plan');
  });

  it('the administrator can hide the plans, and the choice is remembered', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    const { unmount } = render(<InstitutionBillingPage />);

    await user.click(await screen.findByRole('button', { name: 'Hide plans' }));
    expect(screen.queryByTestId('plan')).not.toBeInTheDocument();
    unmount();

    render(<InstitutionBillingPage />);
    await screen.findByText('Standard plan');
    expect(screen.queryByTestId('plan')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change plan' }));
    expect(screen.getAllByTestId('plan')).toHaveLength(2);
  });

  it('cancelling during the trial says nothing is owed', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(cancelSubscription).mockResolvedValue(sub({ status: 'cancelled' }));
    render(<InstitutionBillingPage />);

    await user.click(await screen.findByRole('button', { name: 'Cancel subscription' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('nothing is owed');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel subscription' }),
    );

    expect(cancelSubscription).toHaveBeenCalled();
  });

  it('a change after the trial applies from the next period', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: sub({ status: 'active', status_label: 'Active', trial_ends_at: null }),
      trial_available: false,
    });
    vi.mocked(changePlan).mockResolvedValue(sub());
    render(<InstitutionBillingPage />);

    await user.click(
      within((await screen.findAllByTestId('plan'))[0]).getByRole('button', {
        name: 'Switch to this plan',
      }),
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('applies from the next period');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(changePlan).toHaveBeenCalledWith(1, 'monthly');
  });

  it('a cancelled subscription shows when it ends and can be kept', async () => {
    const user = userEvent.setup();
    const cancelled = sub({
      status: 'active',
      status_label: 'Active',
      trial_ends_at: null,
      cancel_at_period_end: true,
      current_period_end: '2027-01-01T09:00:00+03:00',
    });
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: cancelled,
      trial_available: false,
    });
    vi.mocked(resumeSubscription).mockResolvedValue(sub({ status: 'active' }));
    render(<InstitutionBillingPage />);

    expect(await screen.findByText(/Cancelled · ends 1 Jan 2027/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel subscription' })).not.toBeInTheDocument();

    expect(screen.getAllByTestId('plan')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Switch to this plan' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep my subscription' }));
    expect(resumeSubscription).toHaveBeenCalled();
  });

  it('downloads a proforma invoice for a plan', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: null, trial_available: true });
    render(<InstitutionBillingPage />);

    const cards = await screen.findAllByTestId('plan');
    await user.click(within(cards[0]).getByRole('button', { name: /proforma/ }));

    expect(downloadPdf).toHaveBeenCalledWith(
      '/api/v1/billing/proforma/?plan=1&period=monthly',
      'SignConnect-proforma-Starter-monthly.pdf',
    );
  });

  it('lists invoices with bank transfer instructions and a PDF download', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(getInvoices).mockResolvedValue([invoice()]);
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Invoices' }));
    const row = await screen.findByTestId('invoice');

    expect(screen.getByText(/bank transfer/)).toBeInTheDocument();
    expect(row).toHaveTextContent('SC-INV-2026-0001');
    expect(row).toHaveTextContent('UGX 472,000');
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
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(getBillingDetails).mockResolvedValue(saved);
    vi.mocked(saveBillingDetails).mockImplementation(async (d) => ({ ...saved, ...d }));
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Billing details' }));
    const summary = await screen.findByRole('region', { name: 'Billing details' });
    expect(summary).toHaveTextContent('admin@mulago.example');
    expect(summary).toHaveTextContent('Mulago Hospital');
    expect(summary).toHaveTextContent('TIN: not set');

    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    await user.type(screen.getByLabelText(/emailed to/), 'accounts@mulago.example');
    await user.click(screen.getByRole('button', { name: 'Save details' }));

    expect(saveBillingDetails).toHaveBeenCalledWith({
      billing_email: 'accounts@mulago.example',
      address: 'Plot 1, Kampala',
      tin: '',
    });
    expect(await screen.findByText(/Saved\. New invoices/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Billing details' })).toHaveTextContent(
      'accounts@mulago.example',
    );
  });

  it('cancelling an edit keeps the saved details', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(getBillingDetails).mockResolvedValue({
      billing_email: 'accounts@mulago.example',
      address: '',
      tin: '',
      default_email: 'admin@mulago.example',
      institution_name: 'Mulago Hospital',
    });
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Billing details' }));
    await user.click(await screen.findByRole('button', { name: 'Edit details' }));
    await user.clear(screen.getByLabelText(/emailed to/));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(saveBillingDetails).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Billing details' })).toHaveTextContent(
      'accounts@mulago.example',
    );
  });

  it('shows the minutes used this month on the plan card', async () => {
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: sub({ status: 'active', status_label: 'Active', trial_ends_at: null }),
      trial_available: false,
    });
    vi.mocked(getUsage).mockResolvedValue({ usage: usage() });
    render(<InstitutionBillingPage />);

    const meter = await screen.findByTestId('usage-meter');
    expect(meter).toHaveTextContent('320 of 1,000 minutes used');
    expect(meter).toHaveTextContent('This month · 12 days left');
    expect(within(meter).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '320');
  });

  it('says when the minutes are over the plan, and that emergencies still work', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(getUsage).mockResolvedValue({
      usage: usage({ trial: true, allowance: 60, used: 70, percent: 100, over: 10, remaining: 0 }),
    });
    render(<InstitutionBillingPage />);

    const meter = await screen.findByTestId('usage-meter');
    expect(meter).toHaveTextContent('70 of 60 minutes used');
    expect(meter).toHaveTextContent('In the free trial');
    expect(meter).toHaveTextContent('10 minutes over the trial minutes (not charged)');
  });

  it('lists the minutes by staff member and the sessions on the Usage tab', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(getUsage).mockResolvedValue({ usage: usage() });
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Usage' }));

    const staff = await screen.findAllByTestId('usage-staff');
    expect(staff[0]).toHaveTextContent('Grace Achieng');
    expect(staff[0]).toHaveTextContent('6 sessions');
    expect(staff[0]).toHaveTextContent('200 mins');
    expect(screen.getByTestId('usage-session')).toHaveTextContent('Emergency');
  });

  it('asks for a plan before showing usage', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: null, trial_available: true });
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Usage' }));

    expect(await screen.findByText(/Choose a plan to see/)).toBeInTheDocument();
  });

  it('buys extra minutes after the trial and refreshes the usage', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: sub({ status: 'active', status_label: 'Active', trial_ends_at: null }),
      trial_available: false,
    });
    vi.mocked(getUsage).mockResolvedValue({ usage: usage() });
    vi.mocked(getTopUps).mockResolvedValue({
      packs: [
        { minutes: 100, price: 55000 },
        { minutes: 500, price: 250000 },
      ],
      available: true,
      reason: '',
      vat_percent: 18,
      bought: [],
    });
    vi.mocked(buyTopUp).mockResolvedValue({} as never);
    render(<InstitutionBillingPage />);

    await user.click(await screen.findByRole('button', { name: /Buy more minutes/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/UGX 55,000 \+ VAT \(18%\)/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: /\+500 minutes/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Buy and get the invoice' }));

    expect(buyTopUp).toHaveBeenCalledWith(500);
    await waitFor(() => expect(getUsage).toHaveBeenCalledTimes(2));
  });

  it('offers no extra minutes during the trial', async () => {
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    render(<InstitutionBillingPage />);
    await screen.findByText('Standard plan');
    expect(screen.queryByRole('button', { name: /Buy more minutes/ })).not.toBeInTheDocument();
  });

  it('says when only emergencies can be started, and shows extra minutes', async () => {
    vi.mocked(getSubscription).mockResolvedValue({
      subscription: sub({ status: 'active', status_label: 'Active', trial_ends_at: null }),
      trial_available: false,
    });
    vi.mocked(getUsage).mockResolvedValue({
      usage: usage({
        allowance: 1100,
        topup_minutes: 100,
        used: 1100,
        percent: 100,
        remaining: 0,
        limited: { code: 'minutes_used_up', message: '...' },
      }),
    });
    render(<InstitutionBillingPage />);

    expect(await screen.findByTestId('usage-limited')).toHaveTextContent(
      'Only emergency sessions can be started',
    );
    expect(screen.getByTestId('usage-meter')).toHaveTextContent(
      '1,000 plan minutes + 100 extra minutes you bought',
    );
  });

  it('labels invoices for extra minutes', async () => {
    const user = userEvent.setup();
    vi.mocked(getSubscription).mockResolvedValue({ subscription: sub(), trial_available: false });
    vi.mocked(getInvoices).mockResolvedValue([
      invoice({ kind: 'topup', kind_label: 'Extra minutes' }),
    ]);
    render(<InstitutionBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Invoices' }));

    expect(await screen.findByTestId('invoice')).toHaveTextContent('Extra minutes');
  });
});
