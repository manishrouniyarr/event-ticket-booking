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

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Empty query-string values ("?name=") mean "no filter". */
const optionalQuery = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const queryText = optionalQuery(z.string().trim().max(200));

const queryPrice = optionalQuery(
  z.coerce.number('Price filters must be numbers').nonnegative('Price filters cannot be negative'),
);

/**
 * Accepts an ISO date-time or a plain YYYY-MM-DD day (treated as UTC).
 * For the end of a range, a plain day covers the whole day.
 */
const queryDate = (edge: 'start' | 'end') =>
  optionalQuery(
    z
      .string()
      .refine(
        (v) => DATE_ONLY.test(v) || z.iso.datetime({ offset: true }).safeParse(v).success,
        'Dates must be YYYY-MM-DD or ISO 8601 date-times',
      )
      .transform((v) => {
        const date = new Date(DATE_ONLY.test(v) ? `${v}T00:00:00.000Z` : v);
        return DATE_ONLY.test(v) && edge === 'end' ? new Date(date.getTime() + DAY_MS - 1) : date;
      }),
  );

export const searchEventsSchema = z
  .object({
    name: queryText,
    venue: queryText,
    category: optionalQuery(eventFields.category),
    from: queryDate('start'),
    to: queryDate('end'),
    minPrice: queryPrice,
    maxPrice: queryPrice,
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: 'minPrice cannot be greater than maxPrice',
    path: ['minPrice'],
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: '"from" cannot be after "to"',
    path: ['from'],
  });

export type SearchEventsQuery = z.infer<typeof searchEventsSchema>;

const { seatsAvailable: _seats, ...editableFields } = eventFields;

export const updateEventSchema = z
  .object({
    ...editableFields,
    // Seats are a running counter kept in step by bookings and cancellations.
    seatsAvailable: z.undefined('seatsAvailable cannot be edited here; use POST /api/events/:id/add-seats'),
  })
  .partial()
  .refine(
    (fields) => Object.values(fields).some((v) => v !== undefined),
    'Provide at least one field to update',
  );

export type UpdateEventInput = Omit<z.infer<typeof updateEventSchema>, 'seatsAvailable'>;

const SEATS_MESSAGE = 'seats must be a whole number of at least 1';

export const addSeatsSchema = z.object({
  seats: z.number(SEATS_MESSAGE).int(SEATS_MESSAGE).min(1, SEATS_MESSAGE).max(1_000_000),
});
