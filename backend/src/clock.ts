/** Injected source of "now", so time-based rules are easy to test and reason about. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
