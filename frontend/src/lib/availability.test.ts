import { describe, expect, it } from 'vitest';
import type { EventItem } from '../api/types';
import { availabilityOf } from './availability';

const now = new Date('2026-12-10T12:00:00Z');
const event = (overrides: Partial<EventItem> = {}): EventItem => ({
  id: 1,
  code: 'E1',
  name: 'Show',
  venue: 'Hall',
  category: 'concert',
  startsAt: '2026-12-20T12:00:00Z',
  ticketPrice: 100,
  seatsAvailable: 5,
  ...overrides,
});

describe('availabilityOf', () => {
  it('is bookable up to the seats left when the event is upcoming', () => {
    expect(availabilityOf(event(), now)).toEqual({ bookable: true, maxTickets: 5 });
  });

  it('is not bookable when sold out', () => {
    expect(availabilityOf(event({ seatsAvailable: 0 }), now)).toEqual({
      bookable: false,
      reason: 'sold-out',
    });
  });

  it('is not bookable once the start time has been reached', () => {
    expect(availabilityOf(event({ startsAt: now.toISOString() }), now)).toEqual({
      bookable: false,
      reason: 'started',
    });
  });

  it('reports "started" before "sold out" when both apply', () => {
    const past = event({ startsAt: '2026-12-01T00:00:00Z', seatsAvailable: 0 });
    expect(availabilityOf(past, now)).toEqual({ bookable: false, reason: 'started' });
  });
});
