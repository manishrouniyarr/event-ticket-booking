import type { Queryable } from '../../db/transaction.js';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  id: number;
  eventId: number;
  userId: number;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

interface BookingRow {
  id: number;
  event_id: number;
  user_id: number;
  tickets: number;
  total_price: number;
  status: BookingStatus;
  booked_at: Date;
  cancelled_at: Date | null;
}

const BOOKING_COLUMNS = 'id, event_id, user_id, tickets, total_price, status, booked_at, cancelled_at';

const toBooking = (row: BookingRow): Booking => ({
  id: row.id,
  eventId: row.event_id,
  userId: row.user_id,
  tickets: row.tickets,
  totalPrice: row.total_price,
  status: row.status,
  bookedAt: row.booked_at.toISOString(),
  cancelledAt: row.cancelled_at?.toISOString() ?? null,
});

/** The event fields a booking needs, read with a row lock. */
export interface LockedEvent {
  id: number;
  startsAt: Date;
  seatsAvailable: number;
}

/**
 * Booking SQL. Every method takes the transaction's client so the caller
 * controls the transaction boundary.
 */
export class BookingRepository {
  /**
   * SELECT ... FOR UPDATE locks the event row until the transaction ends, so
   * concurrent bookings for the same event queue up instead of all reading the
   * same seat count.
   */
  async lockEvent(tx: Queryable, eventId: number): Promise<LockedEvent | null> {
    const { rows } = await tx.query<{ id: number; starts_at: Date; seats_available: number }>(
      'SELECT id, starts_at, seats_available FROM events WHERE id = $1 FOR UPDATE',
      [eventId],
    );
    const row = rows[0];
    return row ? { id: row.id, startsAt: row.starts_at, seatsAvailable: row.seats_available } : null;
  }

  async changeSeats(tx: Queryable, eventId: number, delta: number): Promise<void> {
    await tx.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [
      eventId,
      delta,
    ]);
  }

  /** The total is computed in SQL from the locked row's current price (exact NUMERIC maths). */
  async insert(
    tx: Queryable,
    booking: { userId: number; eventId: number; tickets: number; bookedAt: Date },
  ): Promise<Booking> {
    const { rows } = await tx.query<BookingRow>(
      `INSERT INTO bookings (user_id, event_id, tickets, total_price, booked_at)
       SELECT $1, e.id, $3::int, e.ticket_price * $3::int, $4 FROM events e WHERE e.id = $2
       RETURNING ${BOOKING_COLUMNS}`,
      [booking.userId, booking.eventId, booking.tickets, booking.bookedAt],
    );
    return toBooking(rows[0]);
  }
}
