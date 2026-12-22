/** Creates or updates a reply and saves its availability in one transaction. */
import { isTimezone } from '../../shared/time.js';
import { Problem, checkId, trimText } from '../shared/validation.js';
import { lockEvent, readEvent, requireEventResponse } from '../shared/event-queries.js';
import { body } from '../shared/request.js';
import type { RequestHandler } from 'express';
import type { PrismaClient } from '../db/client.js';

/** A reply id is present only on the route for editing an existing response. */
type RouteParams = { id: string; responseId?: string };

/**
 * Build the shared reply-saving handler. POST creates a record; PUT requires an
 * existing reply and its expected revision. Both paths replace availability
 * atomically, rechecking expiry and the schedule inside the write transaction.
 * @returns An Express handler returning the saved id and revision, with status
 * 201 for creation or 200 for updates. Invalid input and conflicts raise API errors.
 */
export default function saveResponse(prisma: PrismaClient): RequestHandler<RouteParams> {
  /** Validate reply metadata and save submitted ranges using PostgreSQL's constraints. */
  return async (req, res) => {
    const event = await readEvent(prisma, req.params.id);
    const responseId = req.params.responseId;
    if (responseId) {
      checkId(responseId);
      await requireEventResponse(prisma, event.id, responseId);
    }
    const input = body(req);
    const name = trimText(input.name);
    if (
      typeof input.timezone !== 'string' ||
      !isTimezone(input.timezone) ||
      (responseId &&
        (typeof input.revision !== 'number' ||
          !Number.isInteger(input.revision) ||
          input.revision < 1))
    ) {
      throw new Problem(
        400,
        responseId
          ? 'Please reload this response and choose a valid time zone.'
          : 'Please choose a valid time zone.',
      );
    }
    const expectedSchedule = input.schedule_revision ?? event.schedule_revision;
    const scheduleChanged = 'The event schedule changed. Reload before saving your changes.';
    if (expectedSchedule !== event.schedule_revision) {
      throw new Problem(409, scheduleChanged);
    }
    const ranges = toRanges(input.ranges);
    const saved = await prisma.$transaction(
      /* Lock the event, write the reply record, then replace its availability. */
      async (tx) => {
        if (!(await lockEvent(tx, event))) {
          return undefined;
        }
        let target: { id: string; revision: number };
        if (responseId) {
          const { count } = await tx.responses.updateMany({
            where: { id: responseId, event_id: event.id, revision: input.revision as number },
            data: {
              name: name as string,
              timezone: input.timezone as string,
              revision: { increment: 1 },
              updated_at: new Date(),
            },
          });
          if (!count) {
            return undefined;
          }
          target = { id: responseId, revision: (input.revision as number) + 1 };
          await tx.availability.deleteMany({ where: { response_id: responseId } });
        } else {
          target = await tx.responses.create({
            data: {
              id: crypto.randomUUID(),
              event_id: event.id,
              name: name as string,
              timezone: input.timezone as string,
            },
            select: { id: true, revision: true },
          });
        }
        await tx.availability.createMany({
          data: ranges.map(
            /* Attach each submitted range to the saved reply. */
            (range) => ({ response_id: target.id, ...range }),
          ),
        });
        return target;
      },
    );
    if (!saved) {
      await readEvent(prisma, event.id);
      throw new Problem(
        409,
        responseId
          ? 'This response changed. Select the person again to load the latest version ' +
            'before saving.'
          : scheduleChanged,
      );
    }
    return res.status(responseId ? 200 : 201).json(saved);
  };
}

/**
 * Convert submitted availability to stored dates before the write starts.
 * @returns Start/end dates; anything other than a list of ISO text ranges is a 400.
 */
function toRanges(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Problem(400, 'The information could not be read. Please try again.');
  }
  return value.map(
    /* Parse one range; the database still rejects ranges that end before they start. */
    (range) => {
      const starts_at = new Date(typeof range?.start === 'string' ? range.start : NaN);
      const ends_at = new Date(typeof range?.end === 'string' ? range.end : NaN);
      if (Number.isNaN(starts_at.getTime()) || Number.isNaN(ends_at.getTime())) {
        throw new Problem(400, 'The information could not be read. Please try again.');
      }
      return { starts_at, ends_at };
    },
  );
}
