/** Input limits and clock ordering used by the event forms. */
export const EVENT_INPUT_LIMITS = {
  title: 100,
  description: 1000,
  name: 60,
  dates: 31,
  weekdays: 7,
} as const;

/**
 * Compare zero-padded HH:mm values, including 24:00 as the next-day endpoint.
 * This checks ordering only; the API validates the clock format.
 * @returns Whether the end is strictly later than the start.
 */
export function isTimeRangeOrdered(start: string, end: string) {
  return start < end;
}
