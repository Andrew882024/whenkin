/** Event lifetime: each event expires a whole number of calendar months after creation. */
import { Temporal } from '@js-temporal/polyfill';
import type { PrismaClient } from '../db/client.js';
import { validateRetentionMonths } from '../../shared/retention.js';

/**
 * Read the saved policy; the initial migration inserts its only row.
 * @returns The validated month count; a missing or invalid row throws.
 */
export async function retentionMonths(prisma: PrismaClient) {
  const config = await prisma.event_retention_config.findUnique({ where: { singleton: true } });
  return validateRetentionMonths(config?.months);
}

/**
 * Add calendar months in UTC. A day missing from the target month becomes that month's last
 * day (Jan 31 + 1 month = Feb 28 or 29), the same rule PostgreSQL intervals use.
 * @returns The instant at which an event created at `created` expires.
 */
export function retentionDeadline(created: Date, months: number) {
  const utc = Temporal.Instant.fromEpochMilliseconds(created.getTime()).toZonedDateTimeISO('UTC');
  return new Date(utc.add({ months }).epochMilliseconds);
}

/**
 * Latest creation time that has certainly expired at `now`. Every event created at or before
 * it is past its deadline. Because of the month-end rule, an event created on the 29th to 31st
 * can expire up to three days before it falls under this cutoff.
 */
export function retentionCutoff(now: Date, months: number) {
  return retentionDeadline(now, -months);
}
