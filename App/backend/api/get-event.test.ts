/**
 * GET /api/events/:id: read an event and everyone's replies.
 *
 * EXPECTED INPUT
 *   :id   the event's id (a UUID) from the event link
 *
 * EXPECTED OUTPUT
 *   200   The event: id, title, description, organizer_name, timezone, schedule_mode,
 *         slot_minutes, schedule_revision, windows (offered times, earliest first), created_at,
 *         expires_at (= created_at + the retention policy's months, 12 by default),
 *         responses (each: id, name, timezone, revision, ranges), response_count, and
 *         candidates: the periods inside the offered windows when everyone who replied is free.
 *   404   Unknown or malformed id.
 *   410   The event has expired.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - Free time outside the offered windows must not count as shared time.
 *   - Touching periods should merge into one candidate, not many small ones.
 *   - Expiry is computed on every read; an event exactly at its deadline must count as expired.
 *   - The answer is public to anyone with the link: it must not leak internal fields such as
 *     write_revision.
 *   - An id in capital letters is the same UUID; it should find the same event.
 */
import { describe, expect, test } from 'vitest';
import { UNKNOWN_ID, api, insertEvent, insertResponse, prisma } from '../test/api';

const WINDOW = { start: '2027-03-10T14:00:00.000Z', end: '2027-03-10T22:00:00.000Z' };

describe('GET /api/events/:id: the event', () => {
  test('an event without replies', async () => {
    const event = await insertEvent({ created_at: new Date('2026-12-01T00:00:00Z') });

    const res = await api().get('/api/events/' + event.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: event.id,
      title: 'Team lunch',
      description: '',
      organizer_name: 'Ada',
      timezone: 'America/New_York',
      schedule_mode: 'dates',
      slot_minutes: 30,
      schedule_revision: 1,
      windows: [WINDOW],
      created_at: '2026-12-01T00:00:00.000Z',
      expires_at: '2027-12-01T00:00:00.000Z',
      responses: [],
      response_count: 0,
      candidates: [],
    });
  });

  test('two windows come back earliest first', async () => {
    const event = await insertEvent({
      windows: [
        { start: '2027-03-12T14:00:00Z', end: '2027-03-12T22:00:00Z' },
        { start: '2027-03-10T14:00:00Z', end: '2027-03-10T22:00:00Z' },
      ],
    });

    const res = await api().get('/api/events/' + event.id);

    expect(res.body.windows.map((w: { start: string }) => w.start)).toEqual([
      '2027-03-10T14:00:00.000Z',
      '2027-03-12T14:00:00.000Z',
    ]);
  });

  test('replies are listed with their ranges', async () => {
    const event = await insertEvent();
    const grace = await insertResponse(event.id, { name: 'Grace' });

    const res = await api().get('/api/events/' + event.id);

    expect(res.body.response_count).toBe(1);
    expect(res.body.responses).toEqual([
      {
        id: grace.id,
        name: 'Grace',
        timezone: 'America/New_York',
        revision: 1,
        ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T17:00:00.000Z' }],
      },
    ]);
  });

  test('a capitalised id finds the same event', async () => {
    const event = await insertEvent();

    const res = await api().get('/api/events/' + event.id.toUpperCase());

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(event.id);
  });

  test('internal fields are not in the answer', async () => {
    const event = await insertEvent();

    const res = await api().get('/api/events/' + event.id);

    expect(Object.keys(res.body)).not.toContain('write_revision');
  });
});

describe('GET /api/events/:id: when everyone is free (candidates)', () => {
  test.each([
    {
      case: 'two people overlap 16:00–17:00',
      people: [
        [['2027-03-10T15:00:00Z', '2027-03-10T17:00:00Z']],
        [['2027-03-10T16:00:00Z', '2027-03-10T18:00:00Z']],
      ],
      candidates: [['2027-03-10T16:00:00.000Z', '2027-03-10T17:00:00.000Z']],
    },
    {
      case: 'two people never overlap',
      people: [
        [['2027-03-10T15:00:00Z', '2027-03-10T16:00:00Z']],
        [['2027-03-10T17:00:00Z', '2027-03-10T18:00:00Z']],
      ],
      candidates: [],
    },
    {
      case: 'one person with no free time means no shared time',
      people: [[['2027-03-10T15:00:00Z', '2027-03-10T16:00:00Z']], []],
      candidates: [],
    },
    {
      case: 'free time past the end of the offered window is cut at 22:00',
      people: [[['2027-03-10T21:00:00Z', '2027-03-10T23:00:00Z']]],
      candidates: [['2027-03-10T21:00:00.000Z', '2027-03-10T22:00:00.000Z']],
    },
    {
      case: 'free time entirely outside the offered window does not count',
      people: [[['2027-03-11T15:00:00Z', '2027-03-11T16:00:00Z']]],
      candidates: [],
    },
    {
      case: 'touching ranges merge into one period',
      people: [
        [
          ['2027-03-10T15:00:00Z', '2027-03-10T15:30:00Z'],
          ['2027-03-10T15:30:00Z', '2027-03-10T16:00:00Z'],
        ],
      ],
      candidates: [['2027-03-10T15:00:00.000Z', '2027-03-10T16:00:00.000Z']],
    },
    {
      case: 'overlapping ranges of one person count once',
      people: [
        [
          ['2027-03-10T15:00:00Z', '2027-03-10T16:00:00Z'],
          ['2027-03-10T15:30:00Z', '2027-03-10T16:30:00Z'],
        ],
        [['2027-03-10T15:00:00Z', '2027-03-10T17:00:00Z']],
      ],
      candidates: [['2027-03-10T15:00:00.000Z', '2027-03-10T16:30:00.000Z']],
    },
  ])('$case', async ({ people, candidates }) => {
    const event = await insertEvent();
    const ids: string[] = [];
    for (const ranges of people) {
      const reply = await insertResponse(event.id, {
        ranges: ranges.map(([start, end]) => ({ start, end })),
      });
      ids.push(reply.id);
    }

    const res = await api().get('/api/events/' + event.id);

    expect(res.body.candidates).toEqual(
      candidates.map(([start, end]) => ({
        start,
        end,
        available: expect.arrayContaining(ids),
        missing: [],
      })),
    );
  });
});

describe('GET /api/events/:id: expired, unknown and malformed links', () => {
  const monthsAgo = (months: number, plusMs = 0) => {
    const date = new Date();
    date.setUTCMonth(date.getUTCMonth() - months);
    return new Date(date.getTime() + plusMs);
  };

  test.each([
    { case: 'created 11 months ago, kept 12', created: monthsAgo(11), keep: 12, status: 200 },
    { case: 'created 13 months ago, kept 12', created: monthsAgo(13), keep: 12, status: 410 },
    { case: 'created 2 months ago, kept 1', created: monthsAgo(2), keep: 1, status: 410 },
    {
      case: 'one minute before its deadline',
      created: monthsAgo(12, 60_000),
      keep: 12,
      status: 200,
    },
    { case: 'exactly at its deadline', created: monthsAgo(12), keep: 12, status: 410 },
  ])('$case → $status', async ({ created, keep, status }) => {
    await prisma.event_retention_config.update({
      where: { singleton: true },
      data: { months: keep },
    });
    const event = await insertEvent({ created_at: created });

    const res = await api().get('/api/events/' + event.id);

    expect(res.status).toBe(status);
    if (status === 410) {
      expect(res.body.error).toBe('This event has expired.');
    }
  });

  test.each([
    { case: 'an id that belongs to no event', id: UNKNOWN_ID },
    { case: 'an id that is not a UUID', id: 'not-an-id' },
    { case: 'an id with SQL in it', id: "1' OR '1'='1" },
  ])('$case → 404', async ({ id }) => {
    const res = await api().get('/api/events/' + encodeURIComponent(id));

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/could not be found/);
  });
});
