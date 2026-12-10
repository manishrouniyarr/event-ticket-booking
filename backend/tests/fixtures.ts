import bcrypt from 'bcryptjs';
import type { Db } from '../src/db/pool.js';
import type request from 'supertest';

type Api = () => request.Agent | ReturnType<typeof request>;

let counter = 0;

/** Registers a regular user through the public API and returns its token. */
export async function signUpUser(api: Api, name = 'Test User') {
  counter += 1;
  const res = await api()
    .post('/api/auth/register')
    .send({ name, email: `user${counter}-${Date.now()}@example.com`, password: 'secret123' });
  return { token: res.body.token as string, user: res.body.user as { id: number } };
}

/** Admins cannot self-register, so the fixture inserts one and logs in normally. */
export async function signUpAdmin(api: Api, db: Db) {
  counter += 1;
  const email = `admin${counter}-${Date.now()}@example.com`;
  const hash = await bcrypt.hash('secret123', 4);
  await db.query(`INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', $1, $2, 'admin')`, [
    email,
    hash,
  ]);
  const res = await api().post('/api/auth/login').send({ email, password: 'secret123' });
  return { token: res.body.token as string, user: res.body.user as { id: number } };
}

export const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export function eventPayload(overrides: Record<string, unknown> = {}) {
  counter += 1;
  return {
    code: `EVT-${counter}`,
    name: 'Coldplay Live',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    category: 'concert',
    startsAt: daysFromNow(30),
    ticketPrice: 1500,
    seatsAvailable: 100,
    ...overrides,
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/**
 * Inserts an event directly in the database. Used for states the API should not
 * normally create, such as an event that has already started.
 */
export async function insertEvent(db: Db, overrides: Record<string, unknown> = {}) {
  const e = eventPayload(overrides) as ReturnType<typeof eventPayload> & { code: string };
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO events (code, name, venue, category, starts_at, ticket_price, seats_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [String(e.code).toUpperCase(), e.name, e.venue, e.category, e.startsAt, e.ticketPrice, e.seatsAvailable],
  );
  return rows[0].id;
}
