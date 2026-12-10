import { describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, eventPayload, signUpAdmin, signUpUser } from './fixtures.js';

describe('POST /api/events', () => {
  const { api, db } = setupTestApp();

  describe('access control', () => {
    it('rejects requests without a token with 401', async () => {
      const res = await api().post('/api/events').send(eventPayload());
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects a tampered or invalid token with 401', async () => {
      const res = await api().post('/api/events').set(bearer('not.a.real-token')).send(eventPayload());
      expect(res.status).toBe(401);
    });

    it('rejects a regular user with 403', async () => {
      const { token } = await signUpUser(api);
      const res = await api().post('/api/events').set(bearer(token)).send(eventPayload());
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('as an admin', () => {
    it('creates the event and returns every required field', async () => {
      const { token } = await signUpAdmin(api, db);
      const payload = eventPayload({ code: 'cp-2026' });
      const res = await api().post('/api/events').set(bearer(token)).send(payload);

      expect(res.status).toBe(201);
      expect(res.body.event).toEqual({
        id: expect.any(Number),
        code: 'CP-2026', // codes are normalised to upper case
        name: payload.name,
        venue: payload.venue,
        category: 'concert',
        startsAt: payload.startsAt,
        ticketPrice: 1500,
        seatsAvailable: 100,
      });
    });

    it('rejects a duplicate event code, ignoring letter case, with 409', async () => {
      const { token } = await signUpAdmin(api, db);
      await api()
        .post('/api/events')
        .set(bearer(token))
        .send(eventPayload({ code: 'ABC-1' }));
      const res = await api()
        .post('/api/events')
        .set(bearer(token))
        .send(eventPayload({ code: 'abc-1' }));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('DUPLICATE_EVENT_CODE');
      expect(res.body.error.message).toMatch(/ABC-1/);
      const { rows } = await db.query('SELECT count(*)::int AS n FROM events');
      expect(rows[0].n).toBe(1);
    });

    it.each([
      ['missing name', { name: '' }],
      ['unknown category', { category: 'circus' }],
      ['negative price', { ticketPrice: -1 }],
      ['price with more than 2 decimals', { ticketPrice: 10.555 }],
      ['fractional seats', { seatsAvailable: 2.5 }],
      ['negative seats', { seatsAvailable: -5 }],
      ['invalid date', { startsAt: 'next friday' }],
    ])('rejects %s with 400', async (_label, override) => {
      const { token } = await signUpAdmin(api, db);
      const res = await api().post('/api/events').set(bearer(token)).send(eventPayload(override));
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
