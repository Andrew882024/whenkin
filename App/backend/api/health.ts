import type { RequestHandler } from 'express';
import type { PrismaClient } from '../db/client.js';

/**
 * Build a readiness endpoint that checks database access without writing data.
 * @returns An Express handler that reports whether event queries can run.
 */
export default function health(prisma: PrismaClient): RequestHandler {
  /**
   * Check whether the database can serve event requests.
   * @returns The sent JSON response with ready=true on success or false on failure.
   */
  return async (_req, res) => {
    try {
      await prisma.events.findFirst({ select: { id: true } });
      return res.json({ ready: true });
    } catch {
      return res.json({ ready: false });
    }
  };
}
