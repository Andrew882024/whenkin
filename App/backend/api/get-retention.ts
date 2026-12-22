import type { RequestHandler } from 'express';
import type { PrismaClient } from '../db/client.js';
import { retentionMonths } from '../shared/retention.js';
import { Problem } from '../shared/validation.js';

/**
 * Build the endpoint that reads the saved retention policy.
 * @returns An Express handler used by the frontend's shared expiry notices.
 */
export default function getRetention(prisma: PrismaClient): RequestHandler {
  /**
   * Read the current retention policy or report that it is unavailable.
   * @returns The sent JSON response with the validated month count and unit.
   */
  return async (_req, res) => {
    try {
      return res.json({ value: await retentionMonths(prisma), unit: 'month' });
    } catch {
      throw new Problem(503, 'The retention policy is temporarily unavailable.');
    }
  };
}
