import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addWhtCertificate,
  cancelInvoice,
  createPlan,
  getAllInvoices,
  getAllPlans,
  getCompanyDetails,
  markInvoicePaid,
  recordInvoiceFdn,
  updatePlan,
  type CompanyDetails,
  type Invoice,
} from '../../services/billing';
import { AdminBillingPage } from './AdminBillingPage';

vi.mock('../../services/billing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/billing')>();
  return {
    ...actual,
    getAllInvoices: vi.fn(),
    getAllPlans: vi.fn(),
    getCompanyDetails: vi.fn(),
    markInvoicePaid: vi.fn(),
    addWhtCertificate: vi.fn(),
    recordInvoiceFdn: vi.fn(),
    cancelInvoice: vi.fn(),
    createPlan: vi.fn(),
    updatePlan: vi.fn(),
    downloadPdf: vi.fn(),
  };
});

const company = (over: Partial<CompanyDetails> = {}): CompanyDetails => ({
  name: 'SignConnect',
  tin: '1000000000',
  address: 'Kampala, Uganda',
  wht_percent: 6,
  payment_terms_days: 14,
  bank: [],
  placeholder: true,
  missing: ['TIN', 'Bank'],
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
  period_start: null,
  period_end: null,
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
  vi.mocked(getCompanyDetails).mockReset().mockResolvedValue(company());
  vi.mocked(getAllInvoices).mockReset().mockResolvedValue([invoice()]);
  vi.mocked(getAllPlans).mockReset();
  vi.mocked(markInvoicePaid)
    .mockReset()
    .mockResolvedValue(invoice({ status: 'paid' }));
  vi.mocked(recordInvoiceFdn).mockReset().mockResolvedValue(invoice());
  vi.mocked(cancelInvoice)
    .mockReset()
    .mockResolvedValue(invoice({ status: 'cancelled' }));
  vi.mocked(createPlan).mockReset();
  vi.mocked(updatePlan).mockReset();
});

describe('AdminBillingPage', () => {
  it('warns while the company details are placeholders', async () => {
    render(<AdminBillingPage />);
    expect(
      await screen.findByText(/Set SignConnect’s TIN, bank and Airtel merchant details/),
    ).toBeInTheDocument();
    expect(screen.getByText(/TIN, Bank/)).toBeInTheDocument();
  });

  it('shows no warning once the real details are set', async () => {
    vi.mocked(getCompanyDetails).mockResolvedValue(company({ placeholder: false, missing: [] }));
    render(<AdminBillingPage />);
    await screen.findByTestId('admin-invoice');
    expect(screen.queryByText(/before sending real invoices/)).not.toBeInTheDocument();
  });

  it('records a payment in full by bank', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);

    await user.click(
      within(await screen.findByTestId('admin-invoice')).getByRole('button', {
        name: 'Record payment',
      }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Payment summary')).toHaveTextContent(/Balance\s*UGX 0/);
    await user.type(within(dialog).getByLabelText('Bank reference'), 'FT26335XYZ');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(markInvoicePaid).toHaveBeenCalledWith(
      4,
      'FT26335XYZ',
      expect.objectContaining({ amount_received: 55000, wht_amount: 0, wht_certificate: '' }),
    );
    await waitFor(() => expect(getAllInvoices).toHaveBeenCalledTimes(2));
  });

  it('records a payment made to the Airtel merchant account', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);

    await user.click(
      within(await screen.findByTestId('admin-invoice')).getByRole('button', {
        name: 'Record payment',
      }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Bank account')).toBeChecked(); // the default
    await user.click(within(dialog).getByLabelText('Airtel merchant'));
    await user.type(within(dialog).getByLabelText('Airtel transaction ID'), 'AM-55');
    expect(within(dialog).getByLabelText('Payment summary')).toHaveTextContent(
      /Received by Airtel Money\s*UGX 55,000/,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(markInvoicePaid).toHaveBeenCalledWith(
      expect.any(Number),
      'AM-55',
      expect.objectContaining({ paid_to: 'airtel_merchant', amount_received: 55000 }),
    );
  });

  it('records a payment with 6% tax withheld and the certificate to come', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);

    await user.click(
      within(await screen.findByTestId('admin-invoice')).getByRole('button', {
        name: 'Record payment',
      }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Bank reference'), 'FT9');
    await user.click(within(dialog).getByRole('checkbox', { name: /Tax withheld \(6%\)/ }));

    const summary = within(dialog).getByLabelText('Payment summary');
    expect(summary).toHaveTextContent('− UGX 3,300');
    expect(summary).toHaveTextContent(/Received by bank\s*UGX 51,700/);
    expect(summary).toHaveTextContent(/Balance\s*UGX 0/);
    expect(within(dialog).getByLabelText('WHT certificate no.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(markInvoicePaid).toHaveBeenCalledWith(
      4,
      'FT9',
      expect.objectContaining({ amount_received: 51700, wht_amount: 3300, wht_certificate: '' }),
    );
  });

  it('lets the withheld amount be edited when it is not exactly 6%', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);

    await user.click(
      within(await screen.findByTestId('admin-invoice')).getByRole('button', {
        name: 'Record payment',
      }),
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Tax withheld/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Edit amount' }));
    const amount = within(dialog).getByLabelText('Tax withheld (UGX)');
    await user.clear(amount);
    await user.type(amount, '3000');

    expect(within(dialog).getByLabelText('Payment summary')).toHaveTextContent(
      /Received by bank\s*UGX 52,000/,
    );
  });

  it('adds the WHT certificate later to an invoice that is waiting for it', async () => {
    const user = userEvent.setup();
    vi.mocked(getAllInvoices).mockResolvedValue([
      invoice({
        status: 'paid',
        status_label: 'Paid',
        amount_received: 51700,
        wht_amount: 3300,
        wht_certificate_due: true,
      }),
    ]);
    vi.mocked(addWhtCertificate).mockResolvedValue(invoice({ status: 'paid' }));
    render(<AdminBillingPage />);

    const row = await screen.findByTestId('admin-invoice');
    expect(row).toHaveTextContent('WHT certificate due');
    await user.click(within(row).getByRole('button', { name: 'Add WHT certificate' }));
    await user.type(screen.getByLabelText(/WHT certificate number/), 'WHT-12345');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));

    expect(addWhtCertificate).toHaveBeenCalledWith(4, 'WHT-12345');
  });

  it('records the EFRIS number and cancels with a reason', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);
    const row = await screen.findByTestId('admin-invoice');

    await user.click(within(row).getByRole('button', { name: 'EFRIS no.' }));
    await user.type(screen.getByLabelText(/FDN/), '324019876543');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    expect(recordInvoiceFdn).toHaveBeenCalledWith(4, '324019876543');

    await user.click(
      within(await screen.findByTestId('admin-invoice')).getByRole('button', { name: 'Cancel' }),
    );
    await user.type(screen.getByLabelText(/Reason/), 'Issued in error');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel invoice' }),
    );
    expect(cancelInvoice).toHaveBeenCalledWith(4, 'Issued in error');
  });

  it('paid invoices cannot be marked paid or cancelled again', async () => {
    vi.mocked(getAllInvoices).mockResolvedValue([
      invoice({ status: 'paid', status_label: 'Paid' }),
    ]);
    render(<AdminBillingPage />);
    const row = await screen.findByTestId('admin-invoice');
    expect(within(row).queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('filters invoices by status', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);
    await screen.findByTestId('admin-invoice');

    await user.click(screen.getByRole('button', { name: 'Overdue' }));

    await waitFor(() => expect(getAllInvoices).toHaveBeenLastCalledWith('overdue', ''));
  });

  it('edits a plan', async () => {
    const user = userEvent.setup();
    vi.mocked(getAllPlans).mockResolvedValue([
      {
        id: 1,
        name: 'Starter',
        description: '',
        minutes_per_month: 0,
        monthly_price: 0,
        rate_per_minute: 400,
        features: [],
        is_default: true,
        is_active: true,
        sort_order: 0,
      },
    ]);
    vi.mocked(updatePlan).mockResolvedValue({} as never);
    render(<AdminBillingPage />);

    await user.click(screen.getByRole('tab', { name: 'Plans' }));
    await user.click(
      within(await screen.findByTestId('admin-plan')).getByRole('button', { name: 'Edit' }),
    );
    const price = screen.getByLabelText(/Price per minute/);
    await user.clear(price);
    await user.type(price, '380');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));

    expect(updatePlan).toHaveBeenCalledWith(1, expect.objectContaining({ rate_per_minute: 380 }));
  });
});
