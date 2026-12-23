/** Converts a local date and clock time in a time zone to UTC. */
import { Temporal } from '@js-temporal/polyfill';

/**
 * Check whether the runtime recognizes this time-zone identifier.
 * @returns True for a supported zone; false when the runtime rejects it.
 */
export function isTimezone(zone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone }).format();
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert a local date and clock time to a UTC ISO string.
 * @param date - Calendar date as YYYY-MM-DD in the supplied zone.
 * @param time - A clock value; 24:00 means midnight on the following day.
 * @param zone - IANA zone used to interpret the local date and time.
 * @returns The corresponding instant as an ISO string ending in Z.
 * @throws For an invalid date, clock value, or zone, or a local time skipped or
 * repeated by a daylight-saving change.
 */
export function localToUTC(date: string, time: string, zone: string) {
  const day = Temporal.PlainDate.from(date);
  const p =
    time === '24:00' ? day.add({ days: 1 }).toPlainDateTime('00:00') : day.toPlainDateTime(time);
  return p.toZonedDateTime(zone, { disambiguation: 'reject' }).toInstant().toString();
}
