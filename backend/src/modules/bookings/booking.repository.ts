import type { Queryable } from '../../db/transaction.js';
import { toEvent, type Event } from '../events/event.repository.js';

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

/** A booking row joined with its event's columns (prefixed e_). */
interface BookingWithEventRow extends BookingRow {
  e_code: string;
  e_name: string;
  e_venue: string;
  e_category: Event['category'];
  e_starts_at: Date;
  e_ticket_price: number;
  e_seats_available: number;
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

export interface BookingWithEvent extends Booking {
  event: Event;
}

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

  /** The user's bookings with their events, newest first. */
  async listForUser(db: Queryable, userId: number): Promise<BookingWithEvent[]> {
    const { rows } = await db.query<BookingWithEventRow>(
      `SELECT b.id, b.event_id, b.user_id, b.tickets, b.total_price, b.status, b.booked_at, b.cancelled_at,
              e.code AS e_code, e.name AS e_name, e.venue AS e_venue, e.category AS e_category,
              e.starts_at AS e_starts_at, e.ticket_price AS e_ticket_price,
              e.seats_available AS e_seats_available
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1
       ORDER BY b.booked_at DESC, b.id DESC`,
      [userId],
    );
    return rows.map((row) => ({
      ...toBooking(row),
      event: toEvent({
        id: row.event_id,
        code: row.e_code,
        name: row.e_name,
        venue: row.e_venue,
        category: row.e_category,
        starts_at: row.e_starts_at,
        ticket_price: row.e_ticket_price,
        seats_available: row.e_seats_available,
      }),
    }));
  }

  /** Locks the booking row (not the event) so concurrent cancels of it run one at a time. */
  async lockBooking(tx: Queryable, bookingId: number): Promise<(Booking & { eventStartsAt: Date }) | null> {
    const { rows } = await tx.query<BookingRow & { event_starts_at: Date }>(
      `SELECT b.id, b.event_id, b.user_id, b.tickets, b.total_price, b.status, b.booked_at, b.cancelled_at,
              e.starts_at AS event_starts_at
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [bookingId],
    );
    const row = rows[0];
    return row ? { ...toBooking(row), eventStartsAt: row.event_starts_at } : null;
  }

  async markCancelled(tx: Queryable, bookingId: number, at: Date): Promise<Booking> {
    const { rows } = await tx.query<BookingRow>(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = $2 WHERE id = $1
       RETURNING ${BOOKING_COLUMNS}`,
      [bookingId, at],
    );
    return toBooking(rows[0]);
  }
}
