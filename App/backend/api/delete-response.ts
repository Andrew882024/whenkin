/** Deletes a shared response after validating its event and revision. */
import { Problem, checkId } from '../shared/validation.js';
import { lockEvent, readEvent, requireEventResponse } from '../shared/event-queries.js';
import { body } from '../shared/request.js';
import type { RequestHandler } from 'express';
import type { PrismaClient } from '../db/client.js';

/** URL identifiers accepted by this endpoint. */
type RouteParams = { id: string; responseId: string };

/**
 * Delete the reviewed reply revision, checking its event and schedule again at the write.
 * Foreign keys remove only this reply's availability; conflicts leave it unchanged.
 * @returns An Express handler sending the deleted id or forwarding validation/write errors.
 */
export default function deleteResponse(prisma: PrismaClient): RequestHandler<RouteParams> {
  /** Validate the confirmed revision and atomically delete the matching reply. */
  return async (req, res) => {
    const event = await readEvent(prisma, req.params.id);
    const id = req.params.responseId;
    checkId(id);
    const input = body(req);
    if (
      typeof input.revision !== 'number' ||
      !Number.isInteger(input.revision) ||
      input.revision < 1
    ) {
      throw new Problem(400, 'Please reload this response before deleting it.');
    }
    const expectedSchedule = input.schedule_revision ?? event.schedule_revision;
    if (expectedSchedule !== event.schedule_revision) {
      throw new Problem(409, 'The event schedule changed. Reload before saving your changes.');
    }
    await requireEventResponse(prisma, event.id, id);
    // The event lock serializes deletion with writes; the foreign key cascade removes only
    // this response's availability.
    const removed = await prisma.$transaction(
      /* Lock the event, then delete the reply only if it is still the reviewed revision. */
      async (tx) =>
        (await lockEvent(tx, event)) &&
        (
          await tx.responses.deleteMany({
            where: { id, event_id: event.id, revision: input.revision as number },
          })
        ).count === 1,
    );
    if (!removed) {
      await readEvent(prisma, event.id);
      throw new Problem(409, 'This response changed. Review it before deleting.');
    }
    return res.json({ id });
  };
}
