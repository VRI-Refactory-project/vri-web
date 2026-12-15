import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/api';
import type { BookingByLink } from '../../services/oneOff';
import type { CallConnection } from '../session/callConnection';

const connection = vi.hoisted((): CallConnection => ({
  join: vi.fn().mockResolvedValue(undefined),
  setMic: vi.fn(),
  setCam: vi.fn(),
  leave: vi.fn(),
  setScreenShare: vi.fn().mockResolvedValue(undefined),
  sendChat: vi.fn(),
  replaceTrack: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../session/callConnection', () => ({
  liveKitConnectionWith: () => () => connection,
}));
vi.mock('../../services/oneOff', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/oneOff')>()),
  getBookingByLink: vi.fn(),
  joinBookedCall: vi.fn(),
}));

import { getBookingByLink, joinBookedCall } from '../../services/oneOff';
import { BookedSessionPage } from './BookedSessionPage';

const BOOKING: BookingByLink = {
  organisation_name: 'Kampala Legal Aid',
  contact_name: 'Ruth Nambi',
  description: 'Legal / Court, Sun 20 Dec 2026 at 10:00, 1 hour',
  status: 'accepted',
  paid: false,
  invoice: { number: 'SC-2026-0042', total: 24000, due_date: '2026-12-19' },
  blocks: [
    {
      date: '2026-12-20',
      time: '10:00',
      duration: 60,
      description: 'Sun 20 Dec 2026 at 10:00, 1 hour',
      interpreter: '',
      state: 'finding',
      opens_at: '2026-12-20T06:50:00Z',
    },
  ],
  can_join: false,
};

const OPEN: BookingByLink = {
  ...BOOKING,
  status: 'confirmed',
  paid: true,
  blocks: [{ ...BOOKING.blocks[0], interpreter: 'Joy Interpreter', state: 'open' }],
  can_join: true,
};

beforeEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [],
        getAudioTracks: () => [],
        getVideoTracks: () => [],
      }),
      enumerateDevices: vi.fn().mockResolvedValue([]),
    },
  });
  vi.mocked(getBookingByLink).mockReset().mockResolvedValue(BOOKING);
  vi.mocked(joinBookedCall).mockReset().mockResolvedValue({
    token: 'org-jwt',
    url: 'wss://live.example',
    room: 'session-7',
    name: 'Kampala Legal Aid',
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function open(code = 'abc123') {
  render(
    <MemoryRouter initialEntries={[`/booking/${code}`]}>
      <Routes>
        <Route path="/booking/:code" element={<BookedSessionPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('BookedSessionPage: the organisation’s booking link', () => {
  it('shows the booking, that an interpreter is being found and that the invoice is unpaid', async () => {
    open();

    const block = await screen.findByTestId('block');
    expect(block).toHaveTextContent('Sun 20 Dec 2026 at 10:00, 1 hour');
    expect(block).toHaveTextContent('We are finding your interpreter.');
    expect(screen.getByTestId('invoice')).toHaveTextContent(
      'Invoice SC-2026-0042 (UGX 24,000) is not paid yet',
    );
    expect(screen.getByRole('button', { name: /join the call/i })).toBeDisabled();
    expect(screen.getByText(/once the invoice is paid/i)).toBeInTheDocument();
    expect(getBookingByLink).toHaveBeenCalledWith('abc123');
  });

  it('names the interpreter and joins the call as the organisation once it is open and paid', async () => {
    vi.mocked(getBookingByLink).mockResolvedValue(OPEN);
    const user = userEvent.setup();
    open();

    expect(await screen.findByTestId('block')).toHaveTextContent('Interpreter: Joy Interpreter.');
    expect(screen.getByTestId('invoice')).toHaveTextContent('is paid');
    const join = screen.getByRole('button', { name: /join the call/i });
    await waitFor(() => expect(join).toBeEnabled());
    await user.click(screen.getByLabelText(/listen only/i));
    await user.click(join);

    expect(joinBookedCall).toHaveBeenCalledWith('abc123');
    await screen.findByRole('toolbar', { name: /call controls/i });
    await waitFor(() => expect(connection.join).toHaveBeenCalledTimes(1));
  });

  it('says why when the call cannot open', async () => {
    vi.mocked(getBookingByLink).mockResolvedValue(OPEN);
    vi.mocked(joinBookedCall).mockRejectedValue(
      new ApiError(409, 'We are still finding your interpreter. Please try again shortly.'),
    );
    const user = userEvent.setup();
    open();

    await user.click(await screen.findByRole('button', { name: /join the call/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We are still finding your interpreter',
    );
  });

  it('says when the session is over, with nothing to join', async () => {
    vi.mocked(getBookingByLink).mockResolvedValue({
      ...OPEN,
      blocks: [{ ...OPEN.blocks[0], state: 'finished' }],
      can_join: false,
    });
    open();

    expect(await screen.findByText(/this session has ended/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join the call/i })).not.toBeInTheDocument();
  });

  it('a wrong link says so', async () => {
    vi.mocked(getBookingByLink).mockRejectedValue(new ApiError(404, 'Not found.'));
    open('nope');

    expect(await screen.findByText(/this booking link is not valid/i)).toBeInTheDocument();
  });

  it('lists each part of a long booking with its own interpreter', async () => {
    vi.mocked(getBookingByLink).mockResolvedValue({
      ...OPEN,
      blocks: [
        { ...OPEN.blocks[0], description: 'Sun 20 Dec 2026 at 10:00, 2 hours (part 1 of 2)' },
        {
          ...OPEN.blocks[0],
          time: '12:00',
          description: 'Sun 20 Dec 2026 at 12:00, 1 hour (part 2 of 2)',
          interpreter: 'Sam Interpreter',
          state: 'confirmed',
        },
      ],
    });
    open();

    const blocks = await screen.findAllByTestId('block');
    expect(blocks).toHaveLength(2);
    expect(within(blocks[1]).getByText(/Sam Interpreter/)).toBeInTheDocument();
    expect(blocks[1]).toHaveTextContent('The call opens at');
  });
});
