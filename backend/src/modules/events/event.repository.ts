import type { Db } from '../../db/pool.js';
import { conflict } from '../../errors.js';
import type { Category, CreateEventInput, SearchEventsQuery, UpdateEventInput } from './event.schemas.js';

export interface Event {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

interface EventRow {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: Category;
  starts_at: Date;
  ticket_price: number;
  seats_available: number;
}

export const EVENT_COLUMNS = 'id, code, name, venue, category, starts_at, ticket_price, seats_available';

export const toEvent = (row: EventRow): Event => ({
  id: row.id,
  code: row.code,
  name: row.name,
  venue: row.venue,
  category: row.category,
  startsAt: row.starts_at.toISOString(),
  ticketPrice: row.ticket_price,
  seatsAvailable: row.seats_available,
});

/** Escapes %, _ and \ so user text is matched literally inside ILIKE. */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

/** Turns the database's unique-constraint error into a clear 409 for the client. */
function rethrowDuplicateCode(error: unknown, code: string): never {
  if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
    throw conflict('DUPLICATE_EVENT_CODE', `An event with code "${code}" already exists`);
  }
  throw error;
}

/** Maps API field names to their database columns for updates. */
const UPDATABLE_COLUMNS: Record<keyof UpdateEventInput, string> = {
  code: 'code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  startsAt: 'starts_at',
  ticketPrice: 'ticket_price',
};

export class EventRepository {
  constructor(private readonly db: Db) {}

  async listUpcoming(now: Date): Promise<Event[]> {
    const { rows } = await this.db.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE starts_at > $1 ORDER BY starts_at, id`,
      [now],
    );
    return rows.map(toEvent);
  }

  /** Upcoming events matching every filter that was supplied (filters are ANDed). */
  async search(query: SearchEventsQuery, now: Date): Promise<Event[]> {
    const params: unknown[] = [now];
    const where = ['starts_at > $1'];
    const add = (sql: (placeholder: string) => string, value: unknown) => {
      params.push(value);
      where.push(sql(`$${params.length}`));
    };

    if (query.name) add((p) => `name ILIKE ${p}`, likePattern(query.name));
    if (query.venue) add((p) => `venue ILIKE ${p}`, likePattern(query.venue));
    if (query.category) add((p) => `category = ${p}`, query.category);
    if (query.from) add((p) => `starts_at >= ${p}`, query.from);
    if (query.to) add((p) => `starts_at <= ${p}`, query.to);
    if (query.minPrice !== undefined) add((p) => `ticket_price >= ${p}`, query.minPrice);
    if (query.maxPrice !== undefined) add((p) => `ticket_price <= ${p}`, query.maxPrice);

    const { rows } = await this.db.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE ${where.join(' AND ')} ORDER BY starts_at, id`,
      params,
    );
    return rows.map(toEvent);
  }

  async create(input: CreateEventInput): Promise<Event> {
    try {
      const { rows } = await this.db.query<EventRow>(
        `INSERT INTO events (code, name, venue, category, starts_at, ticket_price, seats_available)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${EVENT_COLUMNS}`,
        [
          input.code,
          input.name,
          input.venue,
          input.category,
          input.startsAt,
          input.ticketPrice,
          input.seatsAvailable,
        ],
      );
      return toEvent(rows[0]);
    } catch (error) {
      rethrowDuplicateCode(error, input.code);
    }
  }

  /** Returns null when no event has this id. */
  async update(id: number, fields: UpdateEventInput): Promise<Event | null> {
    const params: unknown[] = [id];
    const assignments: string[] = [];
    for (const [key, column] of Object.entries(UPDATABLE_COLUMNS)) {
      const value = fields[key as keyof UpdateEventInput];
      if (value === undefined) continue;
      params.push(value);
      assignments.push(`${column} = $${params.length}`);
    }
    try {
      const { rows } = await this.db.query<EventRow>(
        `UPDATE events SET ${assignments.join(', ')}, updated_at = now()
         WHERE id = $1 RETURNING ${EVENT_COLUMNS}`,
        params,
      );
      return rows[0] ? toEvent(rows[0]) : null;
    } catch (error) {
      rethrowDuplicateCode(error, fields.code ?? '');
    }
  }

  /** Returns false when no event has this id. */
  async delete(id: number): Promise<boolean> {
    try {
      const { rowCount } = await this.db.query('DELETE FROM events WHERE id = $1', [id]);
      return rowCount === 1;
    } catch (error) {
      if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) {
        throw conflict(
          'EVENT_HAS_BOOKINGS',
          'This event has bookings and cannot be deleted; booking history must be kept',
        );
      }
      throw error;
    }
  }

  /** Atomic increment; returns null when no event has this id. */
  async addSeats(id: number, seats: number): Promise<Event | null> {
    const { rows } = await this.db.query<EventRow>(
      `UPDATE events SET seats_available = seats_available + $2, updated_at = now()
       WHERE id = $1 RETURNING ${EVENT_COLUMNS}`,
      [id, seats],
    );
    return rows[0] ? toEvent(rows[0]) : null;
  }
}
