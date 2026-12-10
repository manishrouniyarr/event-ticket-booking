import type { Clock } from '../../clock.js';
import { validate } from '../../validation.js';
import type { Event, EventRepository } from './event.repository.js';
import { createEventSchema, searchEventsSchema } from './event.schemas.js';

/** Business rules for managing and finding events. */
export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  listUpcoming(): Promise<Event[]> {
    return this.events.listUpcoming(this.clock());
  }

  search(query: unknown): Promise<Event[]> {
    return this.events.search(validate(searchEventsSchema, query), this.clock());
  }

  create(input: unknown): Promise<Event> {
    return this.events.create(validate(createEventSchema, input));
  }
}
