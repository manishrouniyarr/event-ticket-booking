import { describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, daysFromNow, insertEvent, signUpAdmin, signUpUser } from './fixtures.js';

describe('GET /api/bookings/me', () => {
  const { api, db } = setupTestApp();

  const book = (eventId: number, tickets: number, token: string) =>
    api().post(`/api/events/${eventId}/book`).set(bearer(token)).send({ tickets });

  it('requires authentication', async () => {
    const res = await api().get('/api/bookings/me');
    expect(res.status).toBe(401);
  });

  it("lists only the signed-in user's bookings, newest first, with event details", async () => {
    const me = await signUpUser(api);
    const someoneElse = await signUpUser(api);
    const first = await insertEvent(db, { name: 'First', code: 'FIRST' });
    const second = await insertEvent(db, { name: 'Second', code: 'SECOND', ticketPrice: 200 });

    await book(first, 1, me.token);
    await book(second, 3, me.token);
    await book(first, 2, someoneElse.token);

    const res = await api().get('/api/bookings/me').set(bearer(me.token));

    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(2);
    expect(res.body.bookings[0]).toMatchObject({
      tickets: 3,
      totalPrice: 600,
      status: 'confirmed',
      userId: me.user.id,
      cancellable: true,
      event: {
        id: second,
        code: 'SECOND',
        name: 'Second',
        venue: expect.any(String),
        startsAt: expect.any(String),
      },
    });
    expect(res.body.bookings[1].event.name).toBe('First');
  });

  it('shows the price paid even after the event price changes', async () => {
    const me = await signUpUser(api);
    const admin = await signUpAdmin(api, db);
    const eventId = await insertEvent(db, { ticketPrice: 1000 });
    await book(eventId, 2, me.token);

    await api().put(`/api/events/${eventId}`).set(bearer(admin.token)).send({ ticketPrice: 99 });

    const res = await api().get('/api/bookings/me').set(bearer(me.token));
    expect(res.body.bookings[0].totalPrice).toBe(2000);
    expect(res.body.bookings[0].event.ticketPrice).toBe(99);
  });

  it('marks bookings for events that have started as not cancellable', async () => {
    const me = await signUpUser(api);
    const eventId = await insertEvent(db, { startsAt: daysFromNow(1) });
    await book(eventId, 1, me.token);
    await db.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [eventId]);

    const res = await api().get('/api/bookings/me').set(bearer(me.token));
    expect(res.body.bookings[0].cancellable).toBe(false);
  });

  it('returns an empty list for a user with no bookings', async () => {
    const me = await signUpUser(api);
    const res = await api().get('/api/bookings/me').set(bearer(me.token));
    expect(res.body.bookings).toEqual([]);
  });
});
