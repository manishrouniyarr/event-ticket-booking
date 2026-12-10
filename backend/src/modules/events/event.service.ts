import type { Clock } from '../../clock.js';
import { validate } from '../../validation.js';
import type { Event, EventRepository } from './event.repository.js';
import { addSeatsSchema, createEventSchema, searchEventsSchema, updateEventSchema } from './event.schemas.js';
import { notFound } from '../../errors.js';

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

  async update(id: number, input: unknown): Promise<Event> {
    const { seatsAvailable: _ignored, ...fields } = validate(updateEventSchema, input);
    const event = await this.events.update(id, fields);
    if (!event) throw eventNotFound(id);
    return event;
  }

  async addSeats(id: number, input: unknown): Promise<Event> {
    const { seats } = validate(addSeatsSchema, input);
    const event = await this.events.addSeats(id, seats);
    if (!event) throw eventNotFound(id);
    return event;
  }

  async delete(id: number): Promise<void> {
    if (!(await this.events.delete(id))) throw eventNotFound(id);
  }
}

export const eventNotFound = (id: number) => notFound(`Event ${id} was not found`);
