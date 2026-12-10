import { z } from 'zod';
import { validate } from './validation.js';

const idSchema = z.coerce.number('id must be a positive whole number').int().positive();

/** Parses a route id such as ":id", rejecting values like "abc" or "1.5" with a 400. */
export const parseId = (value: unknown, name = 'id'): number =>
  validate(z.object({ [name]: idSchema }), { [name]: value })[name] as number;
