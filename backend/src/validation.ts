import type { z } from 'zod';
import { badRequest } from './errors.js';

/**
 * Validates untrusted input against a Zod schema. On failure it throws a 400
 * whose message names the first offending field, e.g. "email: Invalid email address".
 */
export function validate<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.join('.');
    throw badRequest('VALIDATION_ERROR', field ? `${field}: ${issue.message}` : issue.message);
  }
  return result.data;
}
