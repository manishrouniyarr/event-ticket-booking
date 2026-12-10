import { validate } from '../../validation.js';
import type { Event, EventRepository } from './event.repository.js';
import { createEventSchema } from './event.schemas.js';

/** Business rules for managing and finding events. */
export class EventService {
  constructor(private readonly events: EventRepository) {}

  create(input: unknown): Promise<Event> {
    return this.events.create(validate(createEventSchema, input));
  }
}
