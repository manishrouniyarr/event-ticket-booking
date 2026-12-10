export type Role = 'user' | 'admin';
export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'comedy', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface EventItem {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface Booking {
  id: number;
  eventId: number;
  userId: number;
  tickets: number;
  totalPrice: number;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  cancelledAt: string | null;
}

export interface MyBooking extends Booking {
  event: EventItem;
  cancellable: boolean;
}

export type EventInput = Omit<EventItem, 'id'>;
