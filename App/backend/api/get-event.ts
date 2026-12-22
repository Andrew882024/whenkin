import { readEvent } from '../shared/event-queries.js';
import type { RequestHandler } from 'express';
import type { PrismaClient } from '../db/client.js';

/**
 * Build the endpoint for reading an active event and its replies.
 * @returns An Express handler that includes shared free-time results in its response.
 */
export default function getEvent(prisma: PrismaClient): RequestHandler<{ id: string }> {
  /** @returns The sent JSON response containing the event, replies, and shared times. */
  return async (req, res) => {
    return res.json(await readEvent(prisma, req.params.id, true));
  };
}
