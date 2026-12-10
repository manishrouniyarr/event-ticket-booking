import { beforeEach, describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';
import { bearer, daysFromNow, insertEvent, signUpUser } from './fixtures.js';

describe('GET /api/events/search', () => {
  const { api, db } = setupTestApp();
  let token: string;

  const search = async (query: Record<string, string>) => {
    const res = await api().get('/api/events/search').query(query).set(bearer(token));
    return { res, names: (res.body.events ?? []).map((e: { name: string }) => e.name) };
  };

  beforeEach(async () => {
    await insertEvent(db, {
      name: 'Arijit Singh Live',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: daysFromNow(5),
      ticketPrice: 2500,
    });
    await insertEvent(db, {
      name: 'React India Conf',
      venue: 'Goa Marriott',
      category: 'conference',
      startsAt: daysFromNow(15),
      ticketPrice: 8000,
    });
    await insertEvent(db, {
      name: 'IPL Final',
      venue: 'Wankhede Stadium, Mumbai',
      category: 'sports',
      startsAt: daysFromNow(40),
      ticketPrice: 1200,
    });
    await insertEvent(db, {
      name: 'Old Arijit Show',
      venue: 'Mumbai',
      category: 'concert',
      startsAt: daysFromNow(-3),
      ticketPrice: 900,
    });
    ({ token } = await signUpUser(api));
  });

  it('requires authentication', async () => {
    const res = await api().get('/api/events/search').query({ name: 'IPL' });
    expect(res.status).toBe(401);
  });

  it('matches part of the name, ignoring case, and skips past events', async () => {
    const { res, names } = await search({ name: 'arijit' });
    expect(res.status).toBe(200);
    expect(names).toEqual(['Arijit Singh Live']);
  });

  it('matches part of the venue', async () => {
    const { names } = await search({ venue: 'mumbai' });
    expect(names).toEqual(['Arijit Singh Live', 'IPL Final']);
  });

  it('filters by exact category', async () => {
    const { names } = await search({ category: 'conference' });
    expect(names).toEqual(['React India Conf']);
  });

  it('filters by a date range', async () => {
    const { names } = await search({ from: daysFromNow(10), to: daysFromNow(50) });
    expect(names).toEqual(['React India Conf', 'IPL Final']);
  });

  it('accepts plain YYYY-MM-DD dates and includes the whole "to" day', async () => {
    const day = daysFromNow(40).slice(0, 10);
    const { names } = await search({ from: day, to: day });
    expect(names).toEqual(['IPL Final']);
  });

  it('filters by a price range (inclusive)', async () => {
    const { names } = await search({ minPrice: '1200', maxPrice: '2500' });
    expect(names).toEqual(['Arijit Singh Live', 'IPL Final']);
  });

  it('combines filters with AND', async () => {
    const { names } = await search({ venue: 'mumbai', category: 'sports', maxPrice: '5000' });
    expect(names).toEqual(['IPL Final']);
  });

  it('treats special LIKE characters in text literally', async () => {
    const { names } = await search({ name: '%' });
    expect(names).toEqual([]);
  });

  it('returns every upcoming event when no filters are given', async () => {
    const { names } = await search({});
    expect(names).toHaveLength(3);
  });

  it.each([
    ['an unknown category', { category: 'circus' }],
    ['a non-numeric price', { minPrice: 'cheap' }],
    ['minPrice above maxPrice', { minPrice: '500', maxPrice: '100' }],
    ['an invalid date', { from: 'tomorrow' }],
    ['"from" after "to"', { from: daysFromNow(10), to: daysFromNow(1) }],
  ])('rejects %s with 400', async (_label, query) => {
    const { res } = await search(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
