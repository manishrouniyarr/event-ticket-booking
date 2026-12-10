import { apiRequest } from './client';
import type { Booking, EventInput, EventItem, MyBooking, User } from './types';

export interface AuthResponse {
  user: User;
  token: string;
}

export interface EventFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: string;
  maxPrice?: string;
}

/** One function per API endpoint, so pages never build URLs themselves. */
export const api = {
  register: (body: { name: string; email: string; password: string }) =>
    apiRequest<AuthResponse>('/api/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/api/auth/login', { method: 'POST', body }),

  listEvents: () => apiRequest<{ events: EventItem[] }>('/api/events').then((r) => r.events),
  searchEvents: (filters: EventFilters) =>
    apiRequest<{ events: EventItem[] }>('/api/events/search', { query: { ...filters } }).then(
      (r) => r.events,
    ),
  createEvent: (body: EventInput) =>
    apiRequest<{ event: EventItem }>('/api/events', { method: 'POST', body }).then((r) => r.event),
  updateEvent: (id: number, body: Partial<Omit<EventInput, 'seatsAvailable'>>) =>
    apiRequest<{ event: EventItem }>(`/api/events/${id}`, { method: 'PUT', body }).then((r) => r.event),
  deleteEvent: (id: number) => apiRequest<void>(`/api/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: number, seats: number) =>
    apiRequest<{ event: EventItem }>(`/api/events/${id}/add-seats`, { method: 'POST', body: { seats } }).then(
      (r) => r.event,
    ),

  book: (eventId: number, tickets: number) =>
    apiRequest<{ booking: Booking }>(`/api/events/${eventId}/book`, {
      method: 'POST',
      body: { tickets },
    }).then((r) => r.booking),
  myBookings: () => apiRequest<{ bookings: MyBooking[] }>('/api/bookings/me').then((r) => r.bookings),
  cancelBooking: (id: number) =>
    apiRequest<{ booking: Booking }>(`/api/bookings/${id}/cancel`, { method: 'POST' }).then((r) => r.booking),
};
