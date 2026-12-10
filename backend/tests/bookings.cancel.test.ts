import { beforeEach, describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, daysFromNow, insertEvent, signUpAdmin, signUpUser } from './fixtures.js';

describe('POST /api/bookings/:id/cancel', () => {
  const { api, db } = setupTestApp();
  let owner: { token: string };
  let eventId: number;
  let bookingId: number;

  const seatsOf = async (id: number) =>
    (await db.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;

  const cancel = (id: number, token: string) =>
    api().post(`/api/bookings/${id}/cancel`).set(bearer(token));

  beforeEach(async () => {
    owner = await signUpUser(api);
    eventId = await insertEvent(db, { seatsAvailable: 10, startsAt: daysFromNow(3) });
    const res = await api().post(`/api/events/${eventId}/book`).set(bearer(owner.token)).send({ tickets: 4 });
    bookingId = res.body.booking.id;
  });

  it('requires authentication', async () => {
    const res = await api().post(`/api/bookings/${bookingId}/cancel`);
    expect(res.status).toBe(401);
  });

  it('marks the booking cancelled and returns its tickets to the event', async () => {
    expect(await seatsOf(eventId)).toBe(6);

    const res = await cancel(bookingId, owner.token);

    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({ id: bookingId, status: 'cancelled', tickets: 4 });
    expect(res.body.booking.cancelledAt).toEqual(expect.any(String));
    expect(await seatsOf(eventId)).toBe(10);
  });

  it('keeps the cancelled booking in the history', async () => {
    await cancel(bookingId, owner.token);
    const res = await api().get('/api/bookings/me').set(bearer(owner.token));
    expect(res.body.bookings[0]).toMatchObject({ id: bookingId, status: 'cancelled', cancellable: false });
  });

  it('rejects a second cancellation with 409 and does not return seats twice', async () => {
    await cancel(bookingId, owner.token);
    const res = await cancel(bookingId, owner.token);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    expect(await seatsOf(eventId)).toBe(10);
  });

  it('returns seats only once when the same booking is cancelled concurrently', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => cancel(bookingId, owner.token)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
    expect(await seatsOf(eventId)).toBe(10);
  });

  it("forbids cancelling someone else's booking, even as admin, and changes nothing", async () => {
    const stranger = await signUpUser(api);
    const admin = await signUpAdmin(api, db);

    for (const token of [stranger.token, admin.token]) {
      const res = await cancel(bookingId, token);
      expect(res.status).toBe(403);
    }
    expect(await seatsOf(eventId)).toBe(6);
    const { rows } = await db.query('SELECT status FROM bookings WHERE id = $1', [bookingId]);
    expect(rows[0].status).toBe('confirmed');
  });

  it('rejects cancelling after the event has started and keeps seats unchanged', async () => {
    await db.query(`UPDATE events SET starts_at = now() - interval '1 minute' WHERE id = $1`, [eventId]);

    const res = await cancel(bookingId, owner.token);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(await seatsOf(eventId)).toBe(6);
  });

  it('returns 404 for an unknown booking', async () => {
    const res = await cancel(999999, owner.token);
    expect(res.status).toBe(404);
  });
});
