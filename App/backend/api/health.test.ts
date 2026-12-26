/**
 * GET /api/health: whether the API can serve requests. Docker's health check and the create
 * page call it.
 *
 * EXPECTED INPUT
 *   nothing
 *
 * EXPECTED OUTPUT
 *   200 { ready: true }   the database can be read, whatever it contains
 *   200 { ready: false }  the database cannot be reached (still 200, not an error page)
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - It must never change data, so calling it often is harmless.
 *   - When the database is down it must answer quickly, not hang until a timeout.
 */
import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { createApp } from '../app.js';
import { createPrisma } from '../db/client.js';
import { api, insertEvent, prisma } from '../test/api';

describe('GET /api/health', () => {
  test.each([
    { case: 'database reachable, no events', events: 0 },
    { case: 'database reachable, with events', events: 3 },
  ])('$case → ready', async ({ events }) => {
    for (let i = 0; i < events; i++) {
      await insertEvent();
    }

    const res = await api().get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ready: true });
    expect(await prisma.events.count()).toBe(events);
  });

  test('database not reachable → not ready, within 2 seconds', async () => {
    // Nothing listens on port 1, so every query fails.
    const unreachable = createPrisma('postgresql://whenkin:x@127.0.0.1:1/whenkin_test');
    const started = Date.now();

    const res = await request(createApp(unreachable)).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ready: false });
    expect(Date.now() - started).toBeLessThan(2000);
    await unreachable.$disconnect();
  });
});
