import { describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, daysFromNow, insertEvent, signUpUser } from './fixtures.js';

describe('GET /api/events', () => {
  const { api, db } = setupTestApp();

  it('requires authentication', async () => {
    const res = await api().get('/api/events');
    expect(res.status).toBe(401);
  });

  it('lists only upcoming events, soonest first', async () => {
    await insertEvent(db, { name: 'Later', startsAt: daysFromNow(20) });
    await insertEvent(db, { name: 'Already started', startsAt: daysFromNow(-1) });
    await insertEvent(db, { name: 'Sooner', startsAt: daysFromNow(2) });
    const { token } = await signUpUser(api);

    const res = await api().get('/api/events').set(bearer(token));

    expect(res.status).toBe(200);
    expect(res.body.events.map((e: { name: string }) => e.name)).toEqual(['Sooner', 'Later']);
  });

  it('includes sold-out upcoming events so users can see them', async () => {
    await insertEvent(db, { name: 'Sold out', seatsAvailable: 0 });
    const { token } = await signUpUser(api);
    const res = await api().get('/api/events').set(bearer(token));
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].seatsAvailable).toBe(0);
  });
});
