import type { Prisma, PrismaClient } from '../db/client.js';
import type { MeetingEvent, TimeRange } from '../../shared/types.js';
import { Problem, checkId } from './validation.js';
import { commonGround } from './common-ground.js';
import { retentionDeadline, retentionMonths } from './retention.js';
import { EVENT_EXPIRED_MESSAGE } from '../../shared/event-limits.js';

/** An event as read by readEvent; its expiry is always present. */
export type ActiveEvent = MeetingEvent & { expires_at: string; schedule_revision: number };

/** Read and order a stored range's boundaries as API time ranges. */
const rangeQuery = {
  select: { starts_at: true, ends_at: true },
  orderBy: { starts_at: 'asc' },
} as const;

/** @returns The stored range as UTC ISO text. */
const toRange = (range: { starts_at: Date; ends_at: Date }): TimeRange => ({
  start: range.starts_at.toISOString(),
  end: range.ends_at.toISOString(),
});

/** Require a reply in this event or throw 404; callers validate ids and recheck writes. */
export async function requireEventResponse(
  prisma: PrismaClient,
  eventId: string,
  responseId: string,
) {
  const found = await prisma.responses.findFirst({
    where: { id: responseId, event_id: eventId },
    select: { id: true },
  });
  if (!found) {
    throw new Problem(404, 'This response could not be found. Refresh the group and try again.');
  }
}

/**
 * Read an active event; throw Problem for missing or expired links.
 * @param includeResponses - Also load replies and calculate everyone's free time.
 * @returns The event with ordered windows; responses/candidates are empty when omitted.
 */
export async function readEvent(
  prisma: PrismaClient,
  id: string,
  includeResponses = false,
): Promise<ActiveEvent> {
  checkId(id);
  const [row, replies, months] = await Promise.all([
    prisma.events.findUnique({
      where: { id },
      include: { event_windows: rangeQuery, _count: { select: { responses: true } } },
    }),
    includeResponses
      ? prisma.responses.findMany({
        where: { event_id: id },
        include: { availability: rangeQuery },
        orderBy: { updated_at: 'asc' },
      })
      : [],
    retentionMonths(prisma),
  ]);
  if (!row) {
    throw new Problem(404, 'This event could not be found. It may have expired.');
  }
  const expires = retentionDeadline(row.created_at, months);
  if (expires <= new Date()) {
    throw new Problem(410, EVENT_EXPIRED_MESSAGE);
  }
  const windows = row.event_windows.map(toRange);
  const responses = replies.map(
    /* Return only the reply fields the browser uses. */
    (reply) => ({
      id: reply.id,
      name: reply.name,
      timezone: reply.timezone,
      revision: reply.revision,
      ranges: reply.availability.map(toRange),
    }),
  );
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    organizer_name: row.organizer_name,
    timezone: row.timezone,
    created_at: row.created_at.toISOString(),
    expires_at: expires.toISOString(),
    schedule_revision: row.schedule_revision,
    schedule_mode: row.schedule_mode,
    slot_minutes: row.slot_minutes as 15 | 30,
    response_count: row._count.responses,
    windows,
    responses,
    // The legacy "missing" list stays empty because candidates now require everyone.
    candidates: commonGround(windows, responses).map(
      /* Keep the legacy missing-person field empty for everyone-free results. */
      (candidate) => ({ ...candidate, missing: [] }),
    ),
  };
}

/**
 * Start a reply write: lock the event row until the transaction ends, so writes to one event
 * run one at a time, then confirm the schedule still matches what was read and the event has
 * not expired.
 * @returns Whether the write may continue; false means the caller should report a conflict.
 */
export async function lockEvent(tx: Prisma.TransactionClient, event: ActiveEvent) {
  const { count } = await tx.events.updateMany({
    where: { id: event.id, schedule_revision: event.schedule_revision },
    data: { write_revision: { increment: 1 } },
  });
  return count === 1 && Date.parse(event.expires_at) > Date.now();
}
