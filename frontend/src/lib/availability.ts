import type { EventItem } from '../api/types';

export type Availability =
  | { bookable: true; maxTickets: number }
  | { bookable: false; reason: 'started' | 'sold-out' };

/** Mirrors the API's booking rules so the UI can disable the Book button. */
export function availabilityOf(_event: EventItem, _now: Date = new Date()): Availability {
  throw new Error('not implemented');
}
