import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { api } from '../api/endpoints';
import type { MyBooking } from '../api/types';
import { MyBookingsPage } from './MyBookingsPage';

const booking = (id: number, name: string, overrides: Partial<MyBooking> = {}): MyBooking => ({
  id,
  eventId: id,
  userId: 1,
  tickets: 2,
  totalPrice: 1000,
  status: 'confirmed',
  bookedAt: '2026-12-01T10:00:00Z',
  cancelledAt: null,
  cancellable: true,
  event: {
    id,
    code: `E${id}`,
    name,
    venue: 'Hall',
    category: 'concert',
    startsAt: '2099-01-01T18:00:00Z',
    ticketPrice: 500,
    seatsAvailable: 5,
  },
  ...overrides,
});

afterEach(() => vi.restoreAllMocks());

describe('MyBookingsPage', () => {
  it('offers Cancel only on bookings that can still be cancelled', async () => {
    vi.spyOn(api, 'myBookings').mockResolvedValue([
      booking(1, 'Upcoming'),
      booking(2, 'Already cancelled', { status: 'cancelled', cancellable: false }),
      booking(3, 'Started', { cancellable: false }),
    ]);
    render(
      <MemoryRouter>
        <MyBookingsPage />
      </MemoryRouter>,
    );

    const upcoming = await screen.findByRole('article', { name: 'Upcoming' });
    expect(within(upcoming).getByRole('button', { name: 'Cancel booking' })).toBeEnabled();
    expect(within(upcoming).getByText('Booking total ₹1,000')).toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: 'Already cancelled' })).queryByRole('button'),
    ).toBeNull();
    expect(within(screen.getByRole('article', { name: 'Started' })).queryByRole('button')).toBeNull();
  });

  it('cancels after confirmation and reloads the list', async () => {
    const list = vi
      .spyOn(api, 'myBookings')
      .mockResolvedValueOnce([booking(1, 'Upcoming')])
      .mockResolvedValueOnce([booking(1, 'Upcoming', { status: 'cancelled', cancellable: false })]);
    const cancel = vi
      .spyOn(api, 'cancelBooking')
      .mockResolvedValue({ ...booking(1, 'Upcoming'), status: 'cancelled' });
    render(
      <MemoryRouter>
        <MyBookingsPage />
      </MemoryRouter>,
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    expect(cancel).toHaveBeenCalledWith(1);
    expect(await screen.findByText('Booking for Upcoming cancelled.')).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
  });
});
