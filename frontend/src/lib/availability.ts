import type { EventItem } from '../api/types';

export type Availability =
  | { bookable: true; maxTickets: number }
  | { bookable: false; reason: 'started' | 'sold-out' };

/**
 * Mirrors the API's booking rules so the UI can disable the Book button.
 * The server still enforces them; this only saves the user a failed request.
 */
export function availabilityOf(event: EventItem, now: Date = new Date()): Availability {
  if (new Date(event.startsAt) <= now) return { bookable: false, reason: 'started' };
  if (event.seatsAvailable < 1) return { bookable: false, reason: 'sold-out' };
  return { bookable: true, maxTickets: event.seatsAvailable };
}
