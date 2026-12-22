import type { CreateInput } from '../../shared/types.js';
import { prepareEvent } from '../shared/validation.js';
import { body } from '../shared/request.js';
import type { RequestHandler, Request, Response } from 'express';
import type { PrismaClient } from '../db/client.js';

/**
 * Build the POST /api/events handler for the supplied database.
 * Convert the form schedule and insert the event plus its windows in one nested create.
 * The response contains the new event id, used to open its reply page.
 * @returns An Express handler that creates an event when a request arrives.
 */
export default function createEvent(prisma: PrismaClient): RequestHandler {
  /** Pass this route's configured database into the request handler. */
  return (req, res) => handleCreateEvent(prisma, req, res);
}

/**
 * Convert and save the submitted event and its offered windows.
 * Conversion or database failures pass to the shared API error handler.
 * @returns The sent 201 JSON response containing the new event id.
 */
async function handleCreateEvent(prisma: PrismaClient, req: Request, res: Response) {
  const input = (await body(req)) as CreateInput;
  const prepared = prepareEvent(input);
  const id = crypto.randomUUID();
  // Text fields are typed unknown until stored; Prisma and the CHECK constraints reject bad values.
  await prisma.events.create({
    data: {
      id,
      title: prepared.title as string,
      description: prepared.description as string,
      organizer_name: prepared.organizer as string,
      timezone: input.timezone,
      schedule_mode: prepared.mode,
      slot_minutes: 30,
      event_windows: {
        create: prepared.windows.map(
          /* Store each offered window as UTC instants. */
          (window) => ({ starts_at: new Date(window.start), ends_at: new Date(window.end) }),
        ),
      },
    },
  });
  return res.status(201).json({ id });
}
