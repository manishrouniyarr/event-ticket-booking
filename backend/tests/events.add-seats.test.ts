import { beforeEach, describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, insertEvent, signUpAdmin, signUpUser } from './fixtures.js';

const { api, db } = setupTestApp();

describe('POST /api/events/:id/add-seats', () => {
  let adminToken: string;
  let eventId: number;

  const seatsOf = async (id: number) =>
    (await db.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;
  const addSeats = (id: number, body: unknown, token = adminToken) =>
    api()
      .post(`/api/events/${id}/add-seats`)
      .set(bearer(token))
      .send(body as object);

  beforeEach(async () => {
    ({ token: adminToken } = await signUpAdmin(api, db));
    eventId = await insertEvent(db, { seatsAvailable: 10 });
  });

  it('lets an admin add seats and returns the updated event', async () => {
    const res = await addSeats(eventId, { seats: 50 });
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: eventId, seatsAvailable: 60 });
    expect(await seatsOf(eventId)).toBe(60);
  });

  it('makes a sold-out event bookable again', async () => {
    const soldOut = await insertEvent(db, { seatsAvailable: 0 });
    const { token } = await signUpUser(api);
    await addSeats(soldOut, { seats: 2 });
    const res = await api().post(`/api/events/${soldOut}/book`).set(bearer(token)).send({ tickets: 2 });
    expect(res.status).toBe(201);
  });

  it.each([
    ['zero', { seats: 0 }],
    ['negative', { seats: -5 }],
    ['fractional', { seats: 2.5 }],
    ['a string', { seats: '10' }],
    ['missing', {}],
  ])('rejects %s seats with 400 and leaves seats unchanged', async (_label, body) => {
    const res = await addSeats(eventId, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await seatsOf(eventId)).toBe(10);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await addSeats(999999, { seats: 5 });
    expect(res.status).toBe(404);
  });

  it('rejects regular users with 403', async () => {
    const { token } = await signUpUser(api);
    const res = await addSeats(eventId, { seats: 5 }, token);
    expect(res.status).toBe(403);
    expect(await seatsOf(eventId)).toBe(10);
  });

  it('rejects requests without a token with 401', async () => {
    const res = await api().post(`/api/events/${eventId}/add-seats`).send({ seats: 5 });
    expect(res.status).toBe(401);
  });
});

describe('DELETE /api/events/:id when the event has bookings', () => {
  it('refuses with 409 so booking history is never lost', async () => {
    const admin = await signUpAdmin(api, db);
    const user = await signUpUser(api);
    const eventId = await insertEvent(db);
    await api().post(`/api/events/${eventId}/book`).set(bearer(user.token)).send({ tickets: 1 });

    const res = await api().delete(`/api/events/${eventId}`).set(bearer(admin.token));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_HAS_BOOKINGS');
    const { rows } = await db.query('SELECT id FROM events WHERE id = $1', [eventId]);
    expect(rows).toHaveLength(1);
  });
});
