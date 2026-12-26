/**
 * POST /api/events/:id/responses                add a person's reply to an event
 * PUT  /api/events/:id/responses/:responseId    change an existing reply
 * (Both are handled by save-response.ts.)
 *
 * EXPECTED INPUT (JSON, sent from the Whenkin website)
 *   name               1–60 characters (spaces around it are removed)
 *   timezone           the person's time zone, e.g. "Europe/London"
 *   ranges             list of { start, end } UTC times when the person is free; may be empty
 *   revision           PUT only: the reply's revision the person was editing (1, 2, …)
 *   schedule_revision  optional: the event's schedule revision the page was showing
 *
 * EXPECTED OUTPUT
 *   POST 201 { id, revision: 1 }   the reply is saved with exactly these ranges
 *   PUT  200 { id, revision + 1 }  the sent ranges replace all previous ones
 *   400  invalid input; nothing changes
 *   403  sent from anywhere other than the Whenkin website; nothing changes
 *   404  unknown or malformed event or reply, or a reply of another event
 *   409  PUT with an old revision (someone saved in between), or a changed schedule
 *   410  the event has expired
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - Like event creation, the name rules seem to be left to the database: an empty or too long
 *     name may come back as 503 "try again" instead of 400.
 *   - Nothing seems to check that ranges lie inside the event's offered times, are on the
 *     30-minute grid, end after they start, or are a sensible number.
 *   - Two edits based on the same revision: the second must be refused, not silently win.
 */
import { describe, expect, test } from 'vitest';
import { UNKNOWN_ID, api, insertEvent, insertResponse, storedReplies } from '../test/api';

const reply = {
  name: 'Grace',
  timezone: 'Europe/London',
  ranges: [{ start: '2027-03-10T15:00:00Z', end: '2027-03-10T16:00:00Z' }],
};
const FIRST_HOUR = [['2027-03-10T15:00:00.000Z', '2027-03-10T16:00:00.000Z']];

describe('POST /api/events/:id/responses: valid replies → 201 and saved', () => {
  test.each([
    { case: 'one free range', input: reply, saved: { name: 'Grace', ranges: FIRST_HOUR } },
    {
      case: 'two free ranges',
      input: {
        ...reply,
        ranges: [...reply.ranges, { start: '2027-03-10T18:00:00Z', end: '2027-03-10T19:00:00Z' }],
      },
      saved: {
        name: 'Grace',
        ranges: [...FIRST_HOUR, ['2027-03-10T18:00:00.000Z', '2027-03-10T19:00:00.000Z']],
      },
    },
    {
      case: 'no free time at all',
      input: { ...reply, ranges: [] },
      saved: { name: 'Grace', ranges: [] },
    },
    {
      case: 'spaces around the name are removed',
      input: { ...reply, name: '  Grace  ' },
      saved: { name: 'Grace', ranges: FIRST_HOUR },
    },
    {
      case: 'the matching schedule revision',
      input: { ...reply, schedule_revision: 1 },
      saved: { name: 'Grace', ranges: FIRST_HOUR },
    },
  ])('$case', async ({ input, saved }) => {
    const event = await insertEvent();

    const res = await api().post(`/api/events/${event.id}/responses`, input);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(String), revision: 1 });
    expect(await storedReplies(event.id)).toEqual([
      { ...saved, timezone: 'Europe/London', revision: 1 },
    ]);
  });
});

describe('POST /api/events/:id/responses: refused → nothing saved', () => {
  test.each([
    { case: 'empty name', input: { ...reply, name: '' }, status: 400 },
    { case: 'name of only spaces', input: { ...reply, name: '   ' }, status: 400 },
    { case: 'no name', input: { ...reply, name: undefined }, status: 400 },
    {
      case: 'name longer than 60 characters',
      input: { ...reply, name: 'x'.repeat(61) },
      status: 400,
    },
    { case: 'name is a number', input: { ...reply, name: 7 }, status: 400 },
    { case: 'unknown time zone', input: { ...reply, timezone: 'Mars/Olympus_Mons' }, status: 400 },
    { case: 'no time zone', input: { ...reply, timezone: undefined }, status: 400 },
    { case: 'ranges is not a list', input: { ...reply, ranges: 'all day' }, status: 400 },
    { case: 'no ranges field', input: { ...reply, ranges: undefined }, status: 400 },
    {
      case: 'a range whose start is not a time',
      input: { ...reply, ranges: [{ start: 'soon', end: '2027-03-10T16:00:00Z' }] },
      status: 400,
    },
    {
      case: 'a range that ends before it starts',
      input: { ...reply, ranges: [{ start: '2027-03-10T16:00:00Z', end: '2027-03-10T15:00:00Z' }] },
      status: 400,
    },
    {
      case: 'a range outside the event’s offered times (the next day)',
      input: { ...reply, ranges: [{ start: '2027-03-11T15:00:00Z', end: '2027-03-11T16:00:00Z' }] },
      status: 400,
    },
    {
      case: 'a range not on the 30-minute grid (15:10–15:20)',
      input: { ...reply, ranges: [{ start: '2027-03-10T15:10:00Z', end: '2027-03-10T15:20:00Z' }] },
      status: 400,
    },
    {
      case: '5,000 tiny ranges',
      input: {
        ...reply,
        ranges: Array.from({ length: 5000 }, (_, i) => ({
          start: new Date(Date.parse('2027-03-10T15:00:00Z') + i * 1000).toISOString(),
          end: new Date(Date.parse('2027-03-10T15:00:00Z') + i * 1000 + 500).toISOString(),
        })),
      },
      status: 400,
    },
    {
      case: 'the event’s schedule changed since the page loaded',
      input: { ...reply, schedule_revision: 99 },
      status: 409,
    },
  ])('$case → $status', async ({ input, status }) => {
    const event = await insertEvent();

    const res = await api().post(`/api/events/${event.id}/responses`, input);

    expect(res.status).toBe(status);
    expect(res.body.error).toEqual(expect.any(String));
    expect(await storedReplies(event.id)).toEqual([]);
  });

  test.each([
    { case: 'event id that belongs to no event', path: `/api/events/${UNKNOWN_ID}/responses` },
    { case: 'event id that is not a UUID', path: '/api/events/nope/responses' },
  ])('$case → 404', async ({ path }) => {
    const res = await api().post(path, reply);

    expect(res.status).toBe(404);
  });

  test('expired event → 410', async () => {
    const event = await insertEvent({ created_at: new Date('2020-01-01T00:00:00Z') });

    const res = await api().post(`/api/events/${event.id}/responses`, reply);

    expect(res.status).toBe(410);
    expect(await storedReplies(event.id)).toEqual([]);
  });

  test('sent from another website → 403', async () => {
    const event = await insertEvent();

    const res = await api({ origin: 'https://evil.example' }).post(
      `/api/events/${event.id}/responses`,
      reply,
    );

    expect(res.status).toBe(403);
    expect(await storedReplies(event.id)).toEqual([]);
  });
});

describe('PUT /api/events/:id/responses/:responseId: valid changes → 200, revision 2', () => {
  test.each([
    {
      case: 'new name, time zone and ranges replace the old ones',
      input: {
        name: 'Grace H',
        timezone: 'Asia/Tokyo',
        ranges: [{ start: '2027-03-10T20:00:00Z', end: '2027-03-10T21:00:00Z' }],
      },
      saved: {
        name: 'Grace H',
        timezone: 'Asia/Tokyo',
        ranges: [['2027-03-10T20:00:00.000Z', '2027-03-10T21:00:00.000Z']],
      },
    },
    {
      case: 'removing all free time',
      input: { name: 'Grace', timezone: 'America/New_York', ranges: [] },
      saved: { name: 'Grace', timezone: 'America/New_York', ranges: [] },
    },
    {
      case: 'sending the same reply again still counts as a change',
      input: {
        name: 'Grace',
        timezone: 'America/New_York',
        ranges: [{ start: '2027-03-10T15:00:00Z', end: '2027-03-10T17:00:00Z' }],
      },
      saved: {
        name: 'Grace',
        timezone: 'America/New_York',
        ranges: [['2027-03-10T15:00:00.000Z', '2027-03-10T17:00:00.000Z']],
      },
    },
  ])('$case', async ({ input, saved }) => {
    const event = await insertEvent();
    const existing = await insertResponse(event.id);

    const res = await api().put(`/api/events/${event.id}/responses/${existing.id}`, {
      ...input,
      revision: 1,
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: existing.id, revision: 2 });
    expect(await storedReplies(event.id)).toEqual([{ ...saved, revision: 2 }]);
  });

  test('two edits from the same revision: the first is saved, the second → 409', async () => {
    const event = await insertEvent();
    const existing = await insertResponse(event.id);
    const path = `/api/events/${event.id}/responses/${existing.id}`;

    const first = await api().put(path, { ...reply, name: 'First', revision: 1 });
    const second = await api().put(path, { ...reply, name: 'Second', revision: 1 });

    expect([first.status, second.status]).toEqual([200, 409]);
    expect((await storedReplies(event.id))[0]).toMatchObject({ name: 'First', revision: 2 });
  });
});

describe('PUT /api/events/:id/responses/:responseId: refused → unchanged', () => {
  test.each([
    { case: 'no revision', input: reply, status: 400 },
    { case: 'revision 0', input: { ...reply, revision: 0 }, status: 400 },
    { case: 'revision as text', input: { ...reply, revision: '1' }, status: 400 },
    { case: 'a revision from the future (5)', input: { ...reply, revision: 5 }, status: 409 },
    {
      case: 'unknown time zone',
      input: { ...reply, timezone: 'Nowhere', revision: 1 },
      status: 400,
    },
    { case: 'empty name', input: { ...reply, name: '', revision: 1 }, status: 400 },
    {
      case: 'the event’s schedule changed',
      input: { ...reply, revision: 1, schedule_revision: 2 },
      status: 409,
    },
  ])('$case → $status', async ({ input, status }) => {
    const event = await insertEvent();
    const existing = await insertResponse(event.id);

    const res = await api().put(`/api/events/${event.id}/responses/${existing.id}`, input);

    expect(res.status).toBe(status);
    expect((await storedReplies(event.id))[0]).toMatchObject({ name: 'Grace', revision: 1 });
  });

  test.each([
    { case: 'a reply id that belongs to nothing', id: UNKNOWN_ID },
    { case: 'a reply id that is not a UUID', id: 'nope' },
  ])('$case → 404', async ({ id }) => {
    const event = await insertEvent();

    const res = await api().put(`/api/events/${event.id}/responses/${id}`, {
      ...reply,
      revision: 1,
    });

    expect(res.status).toBe(404);
  });

  test('a reply that belongs to another event → 404, and that reply is unchanged', async () => {
    const event = await insertEvent();
    const other = await insertEvent();
    const theirs = await insertResponse(other.id, { name: 'Other' });

    const res = await api().put(`/api/events/${event.id}/responses/${theirs.id}`, {
      ...reply,
      name: 'Changed',
      revision: 1,
    });

    expect(res.status).toBe(404);
    expect((await storedReplies(other.id))[0]).toMatchObject({ name: 'Other', revision: 1 });
  });

  test('expired event → 410, unchanged', async () => {
    const event = await insertEvent({ created_at: new Date('2020-01-01T00:00:00Z') });
    const existing = await insertResponse(event.id);

    const res = await api().put(`/api/events/${event.id}/responses/${existing.id}`, {
      ...reply,
      revision: 1,
    });

    expect(res.status).toBe(410);
    expect((await storedReplies(event.id))[0]).toMatchObject({ name: 'Grace', revision: 1 });
  });
});
