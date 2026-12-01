import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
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
  vat_percent: 18,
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
    expect(await screen.findByText(/Set SignConnect’s TIN and bank details/)).toBeInTheDocument();
    expect(screen.getByText(/TIN, Bank/)).toBeInTheDocument();
  });

  it('shows no warning once the real details are set', async () => {
    vi.mocked(getCompanyDetails).mockResolvedValue(company({ placeholder: false, missing: [] }));
    render(<AdminBillingPage />);
    await screen.findByTestId('admin-invoice');
    expect(screen.queryByText(/before sending real invoices/)).not.toBeInTheDocument();
  });

  it('marks an invoice paid with the bank reference', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPage />);

    await user.click(
      within(await screen.findByTestId('admin-invoice')).getByRole('button', { name: 'Mark paid' }),
    );
    await user.type(screen.getByLabelText(/Bank reference/), 'FT26335XYZ');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark paid' }));

    expect(markInvoicePaid).toHaveBeenCalledWith(4, 'FT26335XYZ');
    await waitFor(() => expect(getAllInvoices).toHaveBeenCalledTimes(2));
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
    expect(within(row).queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument();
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
        minutes_per_month: 300,
        monthly_price: 150000,
        annual_price: 1500000,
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
    const price = screen.getByLabelText(/Monthly price/);
    await user.clear(price);
    await user.type(price, '120000');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));

    expect(updatePlan).toHaveBeenCalledWith(1, expect.objectContaining({ monthly_price: 120000 }));
  });
});
