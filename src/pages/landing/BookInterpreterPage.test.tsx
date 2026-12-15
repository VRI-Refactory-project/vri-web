import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/api';
import { getOneOffChoices, requestOneOff } from '../../services/oneOff';
import { BookInterpreterPage } from './BookInterpreterPage';

vi.mock('../../services/oneOff', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/oneOff')>()),
  getOneOffChoices: vi.fn(),
  requestOneOff: vi.fn(),
}));

// The form refuses any date before tomorrow, so the date typed here must move with the clock.
const nextWeek = () => {
  const day = new Date();
  day.setDate(day.getDate() + 7);
  return day.toLocaleDateString('en-CA');
};

const show = () =>
  render(
    <MemoryRouter>
      <BookInterpreterPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(getOneOffChoices)
    .mockReset()
    .mockResolvedValue({
      rate: 400,
      durations: [30, 60, 90, 120, 180],
      session_types: [
        { value: 'legal', label: 'Legal / Court' },
        { value: 'medical', label: 'Medical / Healthcare' },
      ],
    });
  vi.mocked(requestOneOff).mockReset().mockResolvedValue({
    id: 1,
    price: 72000,
    rate: 400,
    description: 'Legal / Court, Tue 15 Dec 2026 at 10:00, 3 hours',
  });
});

describe('BookInterpreterPage', () => {
  it('shows the price for the length chosen, and explains blocks over 2 hours', async () => {
    const user = userEvent.setup();
    show();

    expect(await screen.findByTestId('bi-price')).toHaveTextContent(
      'Price: UGX 24,000 (60 minutes at UGX 400 a minute)',
    );
    await user.selectOptions(screen.getByLabelText(/Length/), '180');
    expect(screen.getByTestId('bi-price')).toHaveTextContent('UGX 72,000');
    expect(screen.getByText(/split into 2-hour blocks/)).toBeInTheDocument();
  });

  it('sends the request and says what happens next', async () => {
    const user = userEvent.setup();
    show();

    const date = nextWeek();
    await screen.findByTestId('bi-price');
    await user.type(screen.getByLabelText('Organisation name'), 'Kampala Legal Aid');
    await user.type(screen.getByLabelText('Contact person'), 'Ruth Nambi');
    await user.type(screen.getByLabelText('Email'), 'ruth@legalaid.test');
    await user.type(screen.getByLabelText('Phone number'), '0772555111');
    await user.type(screen.getByLabelText('Date'), date);
    await user.selectOptions(screen.getByLabelText(/Length/), '180');
    await user.selectOptions(screen.getByLabelText('Type of session'), 'legal');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(requestOneOff).toHaveBeenCalledWith(
      expect.objectContaining({
        organisation_name: 'Kampala Legal Aid',
        email: 'ruth@legalaid.test',
        date,
        time: '10:00',
        duration: 180,
        session_type: 'legal',
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Request received');
    expect(screen.getByRole('status')).toHaveTextContent('UGX 72,000');
    expect(screen.getByRole('status')).toHaveTextContent('a link to your booking');
  });

  it('shows the server’s reason when the request is refused', async () => {
    vi.mocked(requestOneOff).mockRejectedValue(
      new ApiError(400, 'Choose a date and time in the future.'),
    );
    const user = userEvent.setup();
    show();

    await screen.findByTestId('bi-price');
    await user.type(screen.getByLabelText('Organisation name'), 'X');
    await user.type(screen.getByLabelText('Contact person'), 'Y');
    await user.type(screen.getByLabelText('Email'), 'y@x.test');
    await user.type(screen.getByLabelText('Phone number'), '0772555111');
    await user.type(screen.getByLabelText('Date'), nextWeek());
    await user.selectOptions(screen.getByLabelText('Type of session'), 'legal');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('in the future');
  });
});
