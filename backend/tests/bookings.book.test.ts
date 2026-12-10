import { beforeEach, describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, daysFromNow, insertEvent, signUpAdmin, signUpUser } from './fixtures.js';

describe('POST /api/events/:id/book', () => {
  const { api, db } = setupTestApp();
  let token: string;
  let userId: number;

  beforeEach(async () => {
    ({
      token,
      user: { id: userId },
    } = await signUpUser(api));
  });

  const book = (eventId: number, body: unknown, authToken = token) =>
    api()
      .post(`/api/events/${eventId}/book`)
      .set(bearer(authToken))
      .send(body as object);

  const seatsOf = async (id: number) =>
    (await db.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;

  const bookingCount = async () => (await db.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n;

  it('requires authentication', async () => {
    const eventId = await insertEvent(db);
    const res = await api().post(`/api/events/${eventId}/book`).send({ tickets: 1 });
    expect(res.status).toBe(401);
  });

  it('books tickets, stores the booking and reduces seats by that amount', async () => {
    const eventId = await insertEvent(db, { ticketPrice: 1500, seatsAvailable: 10 });

    const res = await book(eventId, { tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toEqual({
      id: expect.any(Number),
      eventId,
      userId,
      tickets: 2,
      totalPrice: 3000,
      status: 'confirmed',
      bookedAt: expect.any(String),
      cancelledAt: null,
    });
    expect(Date.now() - Date.parse(res.body.booking.bookedAt)).toBeLessThan(10_000);
    expect(await seatsOf(eventId)).toBe(8);
    expect(await bookingCount()).toBe(1);
  });

  it('calculates the total exactly for prices with paise/cents', async () => {
    const eventId = await insertEvent(db, { ticketPrice: 10.1 });
    const res = await book(eventId, { tickets: 3 });
    expect(res.body.booking.totalPrice).toBe(30.3);
  });

  it('allows booking every remaining seat', async () => {
    const eventId = await insertEvent(db, { seatsAvailable: 3 });
    const res = await book(eventId, { tickets: 3 });
    expect(res.status).toBe(201);
    expect(await seatsOf(eventId)).toBe(0);
  });

  describe('invalid ticket counts are rejected and leave seats unchanged', () => {
    it.each([
      ['zero', { tickets: 0 }],
      ['negative', { tickets: -2 }],
      ['fractional', { tickets: 1.5 }],
      ['a numeric string', { tickets: '2' }],
      ['null', { tickets: null }],
      ['missing', {}],
    ])('%s', async (_label, body) => {
      const eventId = await insertEvent(db, { seatsAvailable: 10 });
      const res = await book(eventId, body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_TICKET_COUNT');
      expect(res.body.error.message).toMatch(/whole number of at least 1/);
      expect(await seatsOf(eventId)).toBe(10);
      expect(await bookingCount()).toBe(0);
    });
  });

  it('rejects more tickets than seats available with 409 and leaves seats unchanged', async () => {
    const eventId = await insertEvent(db, { seatsAvailable: 3 });
    const res = await book(eventId, { tickets: 4 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_ENOUGH_SEATS');
    expect(res.body.error.message).toMatch(/only 3 seats? (are )?available/i);
    expect(await seatsOf(eventId)).toBe(3);
    expect(await bookingCount()).toBe(0);
  });

  it('rejects booking a sold-out event', async () => {
    const eventId = await insertEvent(db, { seatsAvailable: 0 });
    const res = await book(eventId, { tickets: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_ENOUGH_SEATS');
  });

  it('rejects booking an event that has already started and leaves seats unchanged', async () => {
    const eventId = await insertEvent(db, { startsAt: daysFromNow(-1), seatsAvailable: 10 });
    const res = await book(eventId, { tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(await seatsOf(eventId)).toBe(10);
    expect(await bookingCount()).toBe(0);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await book(999999, { tickets: 1 });
    expect(res.status).toBe(404);
  });

  it('keeps the original total on the booking after the admin changes the price', async () => {
    const eventId = await insertEvent(db, { ticketPrice: 1000 });
    const { body } = await book(eventId, { tickets: 2 });
    const { token: adminToken } = await signUpAdmin(api, db);

    await api().put(`/api/events/${eventId}`).set(bearer(adminToken)).send({ ticketPrice: 5000 });

    const { rows } = await db.query('SELECT total_price FROM bookings WHERE id = $1', [body.booking.id]);
    expect(rows[0].total_price).toBe(2000);
  });

  describe('concurrent requests', () => {
    it('sells the last seat exactly once when many users race for it', async () => {
      const eventId = await insertEvent(db, { seatsAvailable: 1 });
      const racers = await Promise.all(Array.from({ length: 10 }, () => signUpUser(api)));

      const results = await Promise.all(racers.map((r) => book(eventId, { tickets: 1 }, r.token)));

      const statuses = results.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 201)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(9);
      expect(await seatsOf(eventId)).toBe(0);
      expect(await bookingCount()).toBe(1);
    });

    it('never oversells when concurrent requests ask for more than is left', async () => {
      const eventId = await insertEvent(db, { seatsAvailable: 5 });
      const racers = await Promise.all(Array.from({ length: 8 }, () => signUpUser(api)));

      const results = await Promise.all(racers.map((r) => book(eventId, { tickets: 2 }, r.token)));

      expect(results.filter((r) => r.status === 201)).toHaveLength(2);
      expect(await seatsOf(eventId)).toBe(1);
      const { rows } = await db.query('SELECT COALESCE(sum(tickets), 0)::int AS sold FROM bookings');
      expect(rows[0].sold).toBe(4);
    });
  });
});
