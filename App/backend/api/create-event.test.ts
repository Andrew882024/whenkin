/**
 * POST /api/events: create an event.
 *
 * EXPECTED INPUT (JSON, sent from the Whenkin website)
 *   title          1–100 characters (spaces around it are removed)
 *   description    optional, up to 1000 characters
 *   organizer_name optional, up to 60 characters
 *   timezone       the organizer's time zone, e.g. "America/New_York"
 *   schedule_mode  "dates" (default) or "weekdays"
 *   dates          for "dates": 1–31 calendar days, "YYYY-MM-DD", not in the past
 *   weekdays       for "weekdays": 1–7 days, 1 = Monday … 7 = Sunday
 *   startTime      "HH:mm", every day's start
 *   endTime        "HH:mm" after startTime; "24:00" means midnight at the end of the day
 *
 * EXPECTED OUTPUT
 *   201 { id }    The event is saved with one window per offered day, converted from the
 *                 organizer's time zone to UTC and sorted. A weekly event is stored on the fixed
 *                 week of 3–9 January 2000 (Monday … Sunday), with the clock times as written.
 *   400 { error } Any input above that is missing or invalid; nothing is saved.
 *   403 { error } Sent from anywhere other than the Whenkin website; nothing is saved.
 *   429 { error } More than 30 changes in a minute from one address.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - The backend leaves most form rules to the frontend and the database. A title that is too
 *     long or empty, a missing field, or a wrong type may come back as 503 "try again in a
 *     moment" instead of 400, which would tell a user to retry something that can never work.
 *   - Nothing on the server seems to check the number of dates, dates in the past, weekday
 *     numbers outside 1–7, duplicate days, or an end time before the start time.
 *   - A time skipped by a daylight-saving change (02:30 on the day clocks jump) must be refused.
 */
import { describe, expect, test } from 'vitest';
import { api, prisma } from '../test/api';

const form = {
  title: 'Team lunch',
  description: 'Pick a day',
  organizer_name: 'Ada',
  timezone: 'America/New_York',
  dates: ['2027-03-10'],
  startTime: '09:00',
  endTime: '17:00',
};

/** The saved event, with its windows as [start, end] UTC text, earliest first. */
async function saved(id: string) {
  const event = await prisma.events.findUniqueOrThrow({
    where: { id },
    include: { event_windows: { orderBy: { starts_at: 'asc' } } },
  });
  return {
    ...event,
    windows: event.event_windows.map((w) => [w.starts_at.toISOString(), w.ends_at.toISOString()]),
  };
}

describe('POST /api/events: valid forms → 201 and saved', () => {
  test.each([
    {
      case: 'one date in New York (UTC-5 in early March)',
      input: form,
      windows: [['2027-03-10T14:00:00.000Z', '2027-03-10T22:00:00.000Z']],
    },
    {
      case: 'dates sent out of order are saved in order',
      input: { ...form, dates: ['2027-03-12', '2027-03-10'] },
      windows: [
        ['2027-03-10T14:00:00.000Z', '2027-03-10T22:00:00.000Z'],
        ['2027-03-12T14:00:00.000Z', '2027-03-12T22:00:00.000Z'],
      ],
    },
    {
      case: 'a date after the daylight-saving change (UTC-4)',
      input: { ...form, dates: ['2027-03-15'] },
      windows: [['2027-03-15T13:00:00.000Z', '2027-03-15T21:00:00.000Z']],
    },
    {
      case: 'end time 24:00 ends at midnight after the date',
      input: { ...form, timezone: 'UTC', startTime: '20:00', endTime: '24:00' },
      windows: [['2027-03-10T20:00:00.000Z', '2027-03-11T00:00:00.000Z']],
    },
    {
      case: 'weekly event on Wednesday and Monday uses the fixed week of January 2000',
      input: { ...form, schedule_mode: 'weekdays', dates: [], weekdays: [3, 1] },
      windows: [
        ['2000-01-03T09:00:00.000Z', '2000-01-03T17:00:00.000Z'],
        ['2000-01-05T09:00:00.000Z', '2000-01-05T17:00:00.000Z'],
      ],
    },
  ])('$case', async ({ input, windows }) => {
    const res = await api().post('/api/events', input);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(String) });
    expect((await saved(res.body.id)).windows).toEqual(windows);
  });

  test('spaces around the title, description and organizer name are removed', async () => {
    const res = await api().post('/api/events', {
      ...form,
      title: '  Lunch ',
      description: ' Bring food ',
      organizer_name: ' Ada ',
    });

    expect(res.status).toBe(201);
    const event = await saved(res.body.id);
    expect([event.title, event.description, event.organizer_name]).toEqual([
      'Lunch',
      'Bring food',
      'Ada',
    ]);
  });

  test('no description and no organizer name are saved as empty text', async () => {
    const res = await api().post('/api/events', {
      ...form,
      description: undefined,
      organizer_name: undefined,
    });

    expect(res.status).toBe(201);
    const event = await saved(res.body.id);
    expect([event.description, event.organizer_name]).toEqual(['', '']);
  });
});

describe('POST /api/events: invalid input → 400, nothing saved', () => {
  test.each([
    { case: 'title longer than 100 characters', input: { ...form, title: 'x'.repeat(101) } },
    { case: 'empty title', input: { ...form, title: '' } },
    { case: 'title of only spaces', input: { ...form, title: '   ' } },
    { case: 'no title', input: { ...form, title: undefined } },
    { case: 'title is a number', input: { ...form, title: 42 } },
    {
      case: 'description longer than 1000 characters',
      input: { ...form, description: 'x'.repeat(1001) },
    },
    {
      case: 'organizer name longer than 60 characters',
      input: { ...form, organizer_name: 'x'.repeat(61) },
    },
    { case: 'unknown time zone', input: { ...form, timezone: 'Mars/Olympus_Mons' } },
    { case: 'no time zone', input: { ...form, timezone: undefined } },
    { case: 'no dates field', input: { ...form, dates: undefined } },
    { case: 'dates is not a list', input: { ...form, dates: '2027-03-10' } },
    { case: 'an empty list of dates', input: { ...form, dates: [] } },
    { case: '32 dates (the limit is 31)', input: { ...form, dates: daysFrom('2027-03-01', 32) } },
    { case: 'a date that does not exist', input: { ...form, dates: ['2027-02-30'] } },
    { case: 'a date in the past', input: { ...form, dates: ['2020-01-01'] } },
    { case: 'the same date twice', input: { ...form, dates: ['2027-03-10', '2027-03-10'] } },
    { case: 'a date after the year 9999', input: { ...form, dates: ['10000-01-01'] } },
    { case: 'unknown schedule mode', input: { ...form, schedule_mode: 'monthly' } },
    {
      case: 'weekly event without weekdays',
      input: { ...form, schedule_mode: 'weekdays', weekdays: undefined },
    },
    {
      case: 'weekday 8 (only 1–7 exist)',
      input: { ...form, schedule_mode: 'weekdays', weekdays: [8] },
    },
    {
      case: 'weekday 0 (only 1–7 exist)',
      input: { ...form, schedule_mode: 'weekdays', weekdays: [0] },
    },
    {
      case: 'end time before start time',
      input: { ...form, startTime: '17:00', endTime: '09:00' },
    },
    {
      case: 'end time equal to start time',
      input: { ...form, startTime: '09:00', endTime: '09:00' },
    },
    { case: 'start time 25:00', input: { ...form, startTime: '25:00' } },
    { case: 'start time not a time', input: { ...form, startTime: 'morning' } },
    {
      case: 'start time skipped by the daylight-saving change (02:30 on 14 March 2027)',
      input: { ...form, dates: ['2027-03-14'], startTime: '02:30' },
    },
    {
      case: 'end time repeated by the daylight-saving change (01:30 on 7 November 2027)',
      input: { ...form, dates: ['2027-11-07'], startTime: '00:00', endTime: '01:30' },
    },
    { case: 'body is a JSON list instead of an object', input: [form] },
    { case: 'body is the JSON value null', input: null },
  ])('$case', async ({ input }) => {
    const res = await api().post('/api/events', input);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(await prisma.events.count()).toBe(0);
  });

  test('body is not valid JSON', async () => {
    const res = await api()
      .post('/api/events')
      .set('Content-Type', 'application/json')
      .send('{"title":');

    expect(res.status).toBe(400);
    expect(await prisma.events.count()).toBe(0);
  });
});

describe('POST /api/events: not from the Whenkin website → 403, nothing saved', () => {
  test.each([
    { case: 'no Origin header', origin: null },
    { case: 'another website', origin: 'https://evil.example' },
    { case: 'the right site over plain http', origin: 'http://whenkin.test' },
  ])('$case', async ({ origin }) => {
    const res = await api({ origin }).post('/api/events', form);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Please make changes from the Whenkin website.');
    expect(await prisma.events.count()).toBe(0);
  });
});

describe('POST /api/events: write limit', () => {
  // 31 requests in a row take longer than Vitest's default 5 seconds.
  test('30 changes in a minute are fine; the 31st → 429', async () => {
    const client = api({ rateLimit: true });
    for (let i = 0; i < 30; i++) {
      expect((await client.post('/api/events', form)).status).toBe(201);
    }

    const res = await client.post('/api/events', form);

    expect(res.status).toBe(429);
    expect(await prisma.events.count()).toBe(30);
  }, 30_000);
});

/** `count` consecutive "YYYY-MM-DD" days starting at `first`. */
function daysFrom(first: string, count: number) {
  const start = Date.parse(first + 'T00:00:00Z');
  return Array.from({ length: count }, (_, i) =>
    new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  );
}
