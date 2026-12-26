/**
 * DELETE /api/events/:id/responses/:responseId: remove a person's reply.
 *
 * EXPECTED INPUT (JSON, sent from the Whenkin website)
 *   revision           the reply's revision the person saw before confirming (1, 2, …)
 *   schedule_revision  optional: the event's schedule revision the page was showing
 *
 * EXPECTED OUTPUT
 *   200 { id }  The reply and its free times are gone; other people's replies stay.
 *   400         missing or invalid revision; nothing deleted
 *   403         sent from anywhere other than the Whenkin website; nothing deleted
 *   404         unknown or malformed reply id, or a reply of another event
 *   409         the reply changed since the person looked at it, or the schedule changed
 *   410         the event has expired
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - Anyone with the event link can delete anyone's reply; there is no ownership check.
 *     (This is how the app is designed, so it is not tested as a failure here.)
 *   - Deleting the same reply twice: the second request should say it is gone (404), not 500.
 *   - A reply id from another event must never delete that other event's reply.
 */
import { describe, expect, test } from 'vitest';
import { UNKNOWN_ID, api, insertEvent, insertResponse, prisma, storedReplies } from '../test/api';

/** Names of the replies the event still has, in alphabetical order. */
async function remaining(eventId: string) {
  return (await storedReplies(eventId)).map((reply) => reply.name);
}

describe('DELETE /api/events/:id/responses/:responseId: deleted → 200', () => {
  test.each([
    { case: 'the only reply', others: [], left: [] },
    { case: 'one of three; the others stay', others: ['Alan', 'Linus'], left: ['Alan', 'Linus'] },
    {
      case: 'with the matching schedule revision',
      others: [],
      left: [],
      body: { revision: 1, schedule_revision: 1 },
    },
  ])('$case', async ({ others, left, body = { revision: 1 } }) => {
    const event = await insertEvent();
    const target = await insertResponse(event.id, { name: 'Grace' });
    for (const name of others) {
      await insertResponse(event.id, { name });
    }

    const res = await api().delete(`/api/events/${event.id}/responses/${target.id}`, body);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: target.id });
    expect(await remaining(event.id)).toEqual(left);
    expect(await prisma.availability.count({ where: { response_id: target.id } })).toBe(0);
  });

  test('deleting the same reply twice: the second → 404', async () => {
    const event = await insertEvent();
    const target = await insertResponse(event.id);
    const path = `/api/events/${event.id}/responses/${target.id}`;

    const first = await api().delete(path, { revision: 1 });
    const second = await api().delete(path, { revision: 1 });

    expect([first.status, second.status]).toEqual([200, 404]);
  });
});

describe('DELETE /api/events/:id/responses/:responseId: refused → nothing deleted', () => {
  test.each([
    { case: 'no body', body: undefined, status: 400 },
    { case: 'no revision', body: {}, status: 400 },
    { case: 'revision 0', body: { revision: 0 }, status: 400 },
    { case: 'revision 1.5', body: { revision: 1.5 }, status: 400 },
    { case: 'revision as text', body: { revision: '1' }, status: 400 },
    { case: 'the reply was changed since (revision 2 now)', body: { revision: 2 }, status: 409 },
    {
      case: 'the event’s schedule changed',
      body: { revision: 1, schedule_revision: 2 },
      status: 409,
    },
  ])('$case → $status', async ({ body, status }) => {
    const event = await insertEvent();
    const target = await insertResponse(event.id);

    const res = await api().delete(`/api/events/${event.id}/responses/${target.id}`, body);

    expect(res.status).toBe(status);
    expect(await remaining(event.id)).toEqual(['Grace']);
  });

  test.each([
    { case: 'a reply id that belongs to nothing', id: UNKNOWN_ID },
    { case: 'a reply id that is not a UUID', id: 'nope' },
  ])('$case → 404', async ({ id }) => {
    const event = await insertEvent();

    const res = await api().delete(`/api/events/${event.id}/responses/${id}`, { revision: 1 });

    expect(res.status).toBe(404);
  });

  test('a reply of another event → 404, and that reply stays', async () => {
    const event = await insertEvent();
    const other = await insertEvent();
    const theirs = await insertResponse(other.id, { name: 'Other' });

    const res = await api().delete(`/api/events/${event.id}/responses/${theirs.id}`, {
      revision: 1,
    });

    expect(res.status).toBe(404);
    expect(await remaining(other.id)).toEqual(['Other']);
  });

  test('expired event → 410', async () => {
    const event = await insertEvent({ created_at: new Date('2020-01-01T00:00:00Z') });
    const target = await insertResponse(event.id);

    const res = await api().delete(`/api/events/${event.id}/responses/${target.id}`, {
      revision: 1,
    });

    expect(res.status).toBe(410);
    expect(await remaining(event.id)).toEqual(['Grace']);
  });

  test('sent from another website → 403', async () => {
    const event = await insertEvent();
    const target = await insertResponse(event.id);

    const res = await api({ origin: 'https://evil.example' }).delete(
      `/api/events/${event.id}/responses/${target.id}`,
      { revision: 1 },
    );

    expect(res.status).toBe(403);
    expect(await remaining(event.id)).toEqual(['Grace']);
  });
});
