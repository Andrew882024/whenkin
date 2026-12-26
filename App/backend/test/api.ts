/** What every API test file uses: the test database, a request helper and stored test data. */
import request from 'supertest';
import { createPrisma } from '../db/client.js';
import { createApp, type AppOptions } from '../app.js';
import { testDatabaseUrl } from './database-url';

export const prisma = createPrisma(testDatabaseUrl());

// The website address the test API accepts changes from.
export const ORIGIN = 'https://whenkin.test';

/**
 * Send requests to a fresh copy of the API. Changes carry the website's Origin header unless
 * `origin` says otherwise (null sends none). The write limit is off unless a test turns it on.
 */
export function api({ origin = ORIGIN, ...options }: AppOptions & { origin?: string | null } = {}) {
  const app = createApp(prisma, { publicOrigin: ORIGIN, rateLimit: false, ...options });

  // Add the Origin header and, when given, a JSON body.
  const write = (test: request.Test, body: unknown) => {
    const sent = origin ? test.set('Origin', origin) : test;
    return body === undefined ? sent : sent.send(body as object);
  };

  return {
    get: (path: string) => request(app).get(path),
    post: (path: string, body?: unknown) => write(request(app).post(path), body),
    put: (path: string, body?: unknown) => write(request(app).put(path), body),
    delete: (path: string, body?: unknown) => write(request(app).delete(path), body),
  };
}

// An id in the right format that belongs to nothing.
export const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

type StoredRange = { start: string; end: string };

/**
 * Store an event directly in the database, so a test of one API does not depend on another.
 * Default: "Team lunch", New York, offering Wednesday 10 March 2027, 14:00–22:00 UTC.
 */
export async function insertEvent(
  fields: {
    timezone?: string;
    schedule_mode?: 'dates' | 'weekdays';
    created_at?: Date;
    windows?: StoredRange[];
  } = {},
) {
  const { windows = [{ start: '2027-03-10T14:00:00Z', end: '2027-03-10T22:00:00Z' }] } = fields;
  return prisma.events.create({
    data: {
      id: crypto.randomUUID(),
      title: 'Team lunch',
      organizer_name: 'Ada',
      timezone: fields.timezone ?? 'America/New_York',
      schedule_mode: fields.schedule_mode ?? 'dates',
      created_at: fields.created_at,
      event_windows: {
        create: windows.map((w) => ({ starts_at: new Date(w.start), ends_at: new Date(w.end) })),
      },
    },
  });
}

/** Store one person's reply directly in the database. Default: Grace, free 15:00–17:00 UTC. */
export async function insertResponse(
  eventId: string,
  fields: { name?: string; ranges?: StoredRange[] } = {},
) {
  const { ranges = [{ start: '2027-03-10T15:00:00Z', end: '2027-03-10T17:00:00Z' }] } = fields;
  return prisma.responses.create({
    data: {
      id: crypto.randomUUID(),
      event_id: eventId,
      name: fields.name ?? 'Grace',
      timezone: 'America/New_York',
      availability: {
        create: ranges.map((r) => ({ starts_at: new Date(r.start), ends_at: new Date(r.end) })),
      },
    },
  });
}

/** The stored replies of an event, with their ranges as UTC text. */
export async function storedReplies(eventId: string) {
  const rows = await prisma.responses.findMany({
    where: { event_id: eventId },
    include: { availability: { orderBy: { starts_at: 'asc' } } },
    orderBy: { name: 'asc' },
  });
  return rows.map((row) => ({
    name: row.name,
    timezone: row.timezone,
    revision: row.revision,
    ranges: row.availability.map((r) => [r.starts_at.toISOString(), r.ends_at.toISOString()]),
  }));
}
