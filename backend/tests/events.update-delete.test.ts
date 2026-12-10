import { beforeEach, describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, daysFromNow, insertEvent, signUpAdmin, signUpUser } from './fixtures.js';

describe('Admin event management', () => {
  const { api, db } = setupTestApp();
  let adminToken: string;
  let userToken: string;
  let eventId: number;

  beforeEach(async () => {
    ({ token: adminToken } = await signUpAdmin(api, db));
    ({ token: userToken } = await signUpUser(api));
    eventId = await insertEvent(db, { code: 'ORIG-1', name: 'Original', ticketPrice: 500 });
  });

  const seatsOf = async (id: number) =>
    (await db.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0]?.seats_available;

  describe('PUT /api/events/:id', () => {
    it('lets an admin update some fields and returns the updated event', async () => {
      const startsAt = daysFromNow(60);
      const res = await api()
        .put(`/api/events/${eventId}`)
        .set(bearer(adminToken))
        .send({ name: 'Renamed', ticketPrice: 750.5, startsAt, category: 'theatre' });

      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({
        id: eventId,
        code: 'ORIG-1',
        name: 'Renamed',
        ticketPrice: 750.5,
        startsAt,
        category: 'theatre',
      });
    });

    it('allows an event to keep its own code', async () => {
      const res = await api()
        .put(`/api/events/${eventId}`)
        .set(bearer(adminToken))
        .send({ code: 'orig-1', name: 'Same code' });
      expect(res.status).toBe(200);
    });

    it("rejects changing the code to another event's code with 409 and changes nothing", async () => {
      await insertEvent(db, { code: 'TAKEN-1' });
      const res = await api()
        .put(`/api/events/${eventId}`)
        .set(bearer(adminToken))
        .send({ code: 'taken-1', name: 'Should not save' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('DUPLICATE_EVENT_CODE');
      const { rows } = await db.query('SELECT code, name FROM events WHERE id = $1', [eventId]);
      expect(rows[0]).toEqual({ code: 'ORIG-1', name: 'Original' });
    });

    it('does not allow seats to be overwritten (bookings keep that number in step)', async () => {
      const res = await api()
        .put(`/api/events/${eventId}`)
        .set(bearer(adminToken))
        .send({ seatsAvailable: 5 });
      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/add-seats/);
      expect(await seatsOf(eventId)).toBe(100);
    });

    it('rejects an empty update with 400', async () => {
      const res = await api().put(`/api/events/${eventId}`).set(bearer(adminToken)).send({});
      expect(res.status).toBe(400);
    });

    it('rejects invalid values with 400', async () => {
      const res = await api()
        .put(`/api/events/${eventId}`)
        .set(bearer(adminToken))
        .send({ ticketPrice: -10 });
      expect(res.status).toBe(400);
    });

    it('returns 404 for an unknown event and 400 for a malformed id', async () => {
      const missing = await api().put('/api/events/999999').set(bearer(adminToken)).send({ name: 'X' });
      expect(missing.status).toBe(404);
      const malformed = await api().put('/api/events/abc').set(bearer(adminToken)).send({ name: 'X' });
      expect(malformed.status).toBe(400);
    });

    it('rejects regular users with 403', async () => {
      const res = await api().put(`/api/events/${eventId}`).set(bearer(userToken)).send({ name: 'X' });
      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('lets an admin delete an event', async () => {
      const res = await api().delete(`/api/events/${eventId}`).set(bearer(adminToken));
      expect(res.status).toBe(204);
      const list = await api().get('/api/events').set(bearer(userToken));
      expect(list.body.events).toEqual([]);
    });

    it('returns 404 for an unknown event', async () => {
      const res = await api().delete('/api/events/999999').set(bearer(adminToken));
      expect(res.status).toBe(404);
    });

    it('rejects regular users with 403 and keeps the event', async () => {
      const res = await api().delete(`/api/events/${eventId}`).set(bearer(userToken));
      expect(res.status).toBe(403);
      expect(await seatsOf(eventId)).toBe(100);
    });
  });
});
