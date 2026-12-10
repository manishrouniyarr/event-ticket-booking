import { z } from 'zod';

export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'comedy', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

/** True when a number has at most two decimal places (i.e. whole paise/cents). */
const hasAtMostTwoDecimals = (value: number) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6;

const price = z
  .number('Ticket price must be a number')
  .nonnegative('Ticket price cannot be negative')
  .max(99_999_999.99)
  .refine(hasAtMostTwoDecimals, 'Ticket price can have at most 2 decimal places');

export const eventFields = {
  code: z
    .string()
    .trim()
    .min(1, 'Event code is required')
    .max(32)
    .regex(/^[A-Za-z0-9-_]+$/, 'Event code may only contain letters, numbers, - and _')
    .transform((code) => code.toUpperCase()),
  name: z.string().trim().min(1, 'Name is required').max(200),
  venue: z.string().trim().min(1, 'Venue is required').max(200),
  category: z.enum(CATEGORIES, `Category must be one of: ${CATEGORIES.join(', ')}`),
  startsAt: z.iso
    .datetime({ offset: true, message: 'startsAt must be an ISO 8601 date-time' })
    .transform((value) => new Date(value)),
  ticketPrice: price,
  seatsAvailable: z
    .number('Seats must be a number')
    .int('Seats must be a whole number')
    .nonnegative('Seats cannot be negative'),
};

export const createEventSchema = z.object(eventFields);
export type CreateEventInput = z.infer<typeof createEventSchema>;
