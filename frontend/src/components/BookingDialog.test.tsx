import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { BookingDialog } from './BookingDialog';

const event: EventItem = {
  id: 7,
  code: 'JAZZ',
  name: 'Jazz Night',
  venue: 'Blue Frog',
  category: 'concert',
  startsAt: '2099-01-01T18:00:00Z',
  ticketPrice: 750,
  seatsAvailable: 3,
};

const setup = (book = vi.fn().mockResolvedValue({ id: 1, tickets: 2, totalPrice: 1500 })) => {
  const onBooked = vi.fn();
  render(
    <MemoryRouter>
      <BookingDialog event={event} book={book} onBooked={onBooked} onClose={vi.fn()} />
    </MemoryRouter>,
  );
  return { book, onBooked, user: userEvent.setup() };
};

describe('BookingDialog', () => {
  it('starts at one ticket and shows the total', () => {
    setup();
    expect(screen.getByLabelText('Number of tickets')).toHaveValue(1);
    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹750');
  });

  it('updates the total as tickets are added, up to the seats left', async () => {
    const { user } = setup();
    const more = screen.getByRole('button', { name: 'Add a ticket' });
    await user.click(more);
    await user.click(more);
    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹2,250');
    expect(more).toBeDisabled();
  });

  it('refuses a typed count above the seats left without calling the API', async () => {
    const { user, book } = setup();
    const input = screen.getByLabelText('Number of tickets');
    await user.clear(input);
    await user.type(input, '5');
    await user.click(screen.getByRole('button', { name: /book 5 tickets/i }));
    expect(screen.getByText('Only 3 seats are left.')).toBeInTheDocument();
    expect(book).not.toHaveBeenCalled();
  });

  it('books the chosen number of tickets and reports success', async () => {
    const { user, book, onBooked } = setup();
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }));
    await user.click(screen.getByRole('button', { name: 'Book 2 tickets' }));
    expect(book).toHaveBeenCalledWith(7, 2);
    expect(onBooked).toHaveBeenCalled();
    expect(await screen.findByText(/you're booked/i)).toBeInTheDocument();
    expect(screen.getByText(/Booking total ₹1,500\./)).toBeInTheDocument();
  });

  it("shows the server's message when booking fails", async () => {
    const book = vi.fn().mockRejectedValue(new ApiError(409, 'NOT_ENOUGH_SEATS', 'Only 1 seat is available'));
    const { user } = setup(book);
    await user.click(screen.getByRole('button', { name: 'Book 1 ticket' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat is available');
  });
});
