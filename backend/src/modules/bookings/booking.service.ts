import { z } from 'zod';
import type { Clock } from '../../clock.js';
import type { Db } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { conflict, forbidden, notFound } from '../../errors.js';
import { validate } from '../../validation.js';
import { eventNotFound } from '../events/event.service.js';
import type { Booking, BookingRepository, BookingWithEvent } from './booking.repository.js';

const TICKETS_MESSAGE = 'tickets must be a whole number of at least 1';

const bookSchema = z.object({
  tickets: z.number(TICKETS_MESSAGE).int(TICKETS_MESSAGE).min(1, TICKETS_MESSAGE),
});

export interface MyBooking extends BookingWithEvent {
  /** True while the booking is confirmed and its event has not started. */
  cancellable: boolean;
}

export class BookingService {
  constructor(
    private readonly db: Db,
    private readonly bookings: BookingRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Books tickets atomically: lock the event row, check the rules, decrement
   * seats and store the booking in one transaction. Any rule failure throws
   * before anything is written, and the rollback guarantees seats are unchanged.
   */
  async book(userId: number, eventId: number, input: unknown): Promise<Booking> {
    const { tickets } = validate(bookSchema, input, 'INVALID_TICKET_COUNT');

    return withTransaction(this.db, async (tx) => {
      const event = await this.bookings.lockEvent(tx, eventId);
      if (!event) throw eventNotFound(eventId);

      const now = this.clock();
      if (event.startsAt <= now) {
        throw conflict('EVENT_ALREADY_STARTED', 'This event has already started and can no longer be booked');
      }
      if (tickets > event.seatsAvailable) {
        throw conflict(
          'NOT_ENOUGH_SEATS',
          event.seatsAvailable === 0
            ? 'This event is sold out'
            : `Only ${event.seatsAvailable} seat${event.seatsAvailable === 1 ? ' is' : 's are'} available`,
        );
      }

      await this.bookings.changeSeats(tx, eventId, -tickets);
      return this.bookings.insert(tx, { userId, eventId, tickets, bookedAt: now });
    });
  }

  /**
   * Cancels a booking and returns its tickets to the event, in one transaction.
   * The booking row is locked first, so if two cancel requests arrive together
   * the second one sees status = 'cancelled' and is rejected.
   */
  async cancel(userId: number, bookingId: number): Promise<Booking> {
    return withTransaction(this.db, async (tx) => {
      const booking = await this.bookings.lockBooking(tx, bookingId);
      if (!booking) throw notFound(`Booking ${bookingId} was not found`);
      if (booking.userId !== userId) throw forbidden('You can only cancel your own bookings');
      if (booking.status === 'cancelled') {
        throw conflict('BOOKING_ALREADY_CANCELLED', 'This booking has already been cancelled');
      }
      const now = this.clock();
      if (booking.eventStartsAt <= now) {
        throw conflict('EVENT_ALREADY_STARTED', 'Bookings cannot be cancelled after the event has started');
      }

      const cancelled = await this.bookings.markCancelled(tx, bookingId, now);
      await this.bookings.changeSeats(tx, booking.eventId, booking.tickets);
      return cancelled;
    });
  }

  async listMine(userId: number): Promise<MyBooking[]> {
    const now = this.clock();
    const bookings = await this.bookings.listForUser(this.db, userId);
    return bookings.map((b) => ({
      ...b,
      cancellable: b.status === 'confirmed' && new Date(b.event.startsAt) > now,
    }));
  }
}
