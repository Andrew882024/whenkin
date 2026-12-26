/**
 * Event page (/e/:id): calls GET /api/events/:id, POST and PUT /api/events/:id/responses[/:rid]
 * and DELETE /api/events/:id/responses/:rid. The API is faked: each test chooses its answers
 * and checks exactly what the page sent.
 *
 * EXPECTED: WHAT THE PAGE SENDS
 *   On opening: GET /api/events/:id.
 *   Save Availability, for a new reply: POST /api/events/:id/responses with
 *     { name, timezone, ranges, schedule_revision }
 *     name      as typed in "Your Name"
 *     timezone  the zone shown in the time zone button (here America/New_York)
 *     ranges    the clicked grid blocks as UTC { start, end }; touching blocks are merged
 *     schedule_revision  the event's schedule_revision from the GET
 *   Save Availability, after "Edit <name>": PUT /api/events/:id/responses/:rid with the same
 *     fields plus the reply's revision; the timezone stays the reply's own, even if the page
 *     shows another zone.
 *   Delete <name> → Delete: DELETE /api/events/:id/responses/:rid with
 *     { revision, schedule_revision }
 *   After each successful save or delete: GET /api/events/:id again to refresh.
 *
 * EXPECTED: WHAT THE PAGE SHOWS FROM THE ANSWERS
 *   The event's title, description, responders and grid. "All changes saved" after a save.
 *   404 → "This event has expired or could not be found."; 410 → "This event link has expired."
 *   Other errors: the API's message.
 *
 * EXPECTED: NOTHING IS SENT WHEN
 *   there is no name (clicking the grid shows "Enter your name before editing availability."),
 *   or nothing changed (Save Availability is disabled).
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - After a 409 conflict the page blocks saving until the person is selected again; the user
 *     must understand why.
 *   - Double-clicking Save must send one request, not create two replies.
 *   - Changing the page's time zone must not change the time zone saved on someone else's reply.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fakeApi, type FakeAnswer } from '../test/fake-api';
import { renderPage } from '../test/render';
import type { MeetingEvent } from '../utils/types';
import EventPage from './EventPage';

// Wednesday 10 March 2027, offered 14:00–22:00 UTC, which is 9:00 AM–5:00 PM in New York.
// Grace (revision 1, New York) is free 15:00–16:00 UTC; Alan (revision 3, Tokyo) 16:00–17:00.
const grace = {
  id: 'g',
  name: 'Grace',
  timezone: 'America/New_York',
  revision: 1,
  ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T16:00:00.000Z' }],
};
const alan = {
  id: 'a',
  name: 'Alan',
  timezone: 'Asia/Tokyo',
  revision: 3,
  ranges: [{ start: '2027-03-10T16:00:00.000Z', end: '2027-03-10T17:00:00.000Z' }],
};
const event: MeetingEvent = {
  id: 'e1',
  title: 'Team lunch',
  description: 'Pick a time',
  organizer_name: 'Ada',
  timezone: 'America/New_York',
  schedule_mode: 'dates',
  slot_minutes: 30,
  schedule_revision: 1,
  created_at: '2026-12-01T00:00:00.000Z',
  expires_at: '2027-12-01T00:00:00.000Z',
  windows: [{ start: '2027-03-10T14:00:00.000Z', end: '2027-03-10T22:00:00.000Z' }],
  responses: [grace, alan],
  response_count: 2,
  candidates: [],
};

/** Open the event page for e1 with these API answers (the event loads by default). */
async function openPage(answers: Record<string, FakeAnswer | FakeAnswer[]> = {}) {
  const api = fakeApi({ 'GET /events/e1': { body: event }, ...answers });
  const screen = await renderPage(<EventPage id="e1" />, { eventPage: true });
  return { screen, api };
}

type Screen = Awaited<ReturnType<typeof openPage>>['screen'];

/** The grid block starting at this New York time on Wednesday 10 March. */
const block = (screen: Screen, time: string) =>
  screen.getByRole('button', { name: new RegExp(`^Wed, Mar 10, ${time}–`) });

const saveButton = (screen: Screen) => screen.getByRole('button', { name: 'Save Availability' });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Event page: opening', () => {
  test('GET /api/events/e1 → shows the title, note and responders', async () => {
    const { screen, api } = await openPage();

    await expect.element(screen.getByRole('heading', { name: 'Team lunch' })).toBeVisible();
    await expect.element(screen.getByText('Pick a time')).toBeVisible();
    await expect.element(screen.getByRole('heading', { name: 'Responders 2' })).toBeVisible();
    expect(api.requests('GET', '/events/e1').length).toBeGreaterThanOrEqual(1);
  });

  test.each([
    {
      case: '404',
      answer: {
        status: 404,
        body: { error: 'This event could not be found. It may have expired.' },
      },
      shown: 'This event has expired or could not be found.',
    },
    {
      case: '410',
      answer: { status: 410, body: { error: 'This event has expired.' } },
      shown: 'This event link has expired.',
    },
    {
      case: '503',
      answer: {
        status: 503,
        body: { error: 'Your change could not be saved. Please try again in a moment.' },
      },
      shown: 'We Couldn’t Open That Event.',
    },
    { case: 'no connection', answer: 'network' as const, shown: 'We Couldn’t Open That Event.' },
  ])('GET answers $case → "$shown"', async ({ answer, shown }) => {
    const { screen } = await openPage({ 'GET /events/e1': answer });

    await expect.element(screen.getByRole('heading', { name: shown })).toBeVisible();
  });
});

describe('Event page: a new reply', () => {
  test.each([
    {
      case: 'one block (10:00 AM)',
      blocks: ['10:00 AM'],
      ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T15:30:00.000Z' }],
    },
    {
      case: 'two touching blocks become one range',
      blocks: ['10:00 AM', '10:30 AM'],
      ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T16:00:00.000Z' }],
    },
    {
      case: 'two separate blocks become two ranges',
      blocks: ['10:00 AM', '1:00 PM'],
      ranges: [
        { start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T15:30:00.000Z' },
        { start: '2027-03-10T18:00:00.000Z', end: '2027-03-10T18:30:00.000Z' },
      ],
    },
    {
      case: 'a block clicked twice is removed again',
      blocks: ['10:00 AM', '1:00 PM', '1:00 PM'],
      ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T15:30:00.000Z' }],
    },
  ])('$case → POST with those ranges', async ({ blocks, ranges }) => {
    const { screen, api } = await openPage({
      'POST /events/e1/responses': { status: 201, body: { id: 'n', revision: 1 } },
    });
    await screen.getByRole('textbox', { name: 'Your Name' }).fill('Linus');
    for (const time of blocks) {
      await block(screen, time).click();
    }

    await saveButton(screen).click();

    const sent = api.requests('POST', '/events/e1/responses');
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({
      name: 'Linus',
      timezone: 'America/New_York',
      ranges,
      schedule_revision: 1,
    });
  });

  test('after the save: GET again, and "All changes saved"', async () => {
    const saved = {
      ...event,
      responses: [...event.responses, { ...grace, id: 'n', name: 'Linus' }],
    };
    const { screen, api } = await openPage({
      'GET /events/e1': [{ body: event }, { body: saved }],
      'POST /events/e1/responses': { status: 201, body: { id: 'n', revision: 1 } },
    });
    await screen.getByRole('textbox', { name: 'Your Name' }).fill('Linus');
    await block(screen, '10:00 AM').click();

    await saveButton(screen).click();

    await expect.element(screen.getByText('All changes saved')).toBeVisible();
    await expect.element(screen.getByRole('heading', { name: 'Responders 3' })).toBeVisible();
    expect(api.requests('GET', '/events/e1').length).toBeGreaterThanOrEqual(2);
  });

  test('the page shows Tokyo time → the new reply is saved with timezone Asia/Tokyo', async () => {
    const { screen, api } = await openPage({
      'POST /events/e1/responses': { status: 201, body: { id: 'n', revision: 1 } },
    });
    await screen.getByRole('button', { name: /^Choose your time zone:/ }).click();
    await screen.getByRole('searchbox').fill('tokyo');
    await screen.getByRole('button', { name: /^Tokyo/ }).click();
    await screen.getByRole('textbox', { name: 'Your Name' }).fill('Linus');
    // 15:00 UTC is 12:00 AM on Thursday 11 March in Tokyo.
    await screen.getByRole('button', { name: /^Thu, Mar 11, 12:00 AM–/ }).click();

    await saveButton(screen).click();

    expect(api.requests('POST', '/events/e1/responses')[0]?.body).toMatchObject({
      timezone: 'Asia/Tokyo',
      ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T15:30:00.000Z' }],
    });
  });

  test('no name → clicking the grid shows the reminder, nothing is sent', async () => {
    const { screen, api } = await openPage();

    // The block is marked aria-disabled without a name. Browsers still let people click it,
    // but Playwright refuses unless forced.
    await block(screen, '10:00 AM').click({ force: true });

    await expect
      .element(screen.getByText('Enter your name before editing availability.'))
      .toBeVisible();
    await expect.element(saveButton(screen)).toBeDisabled();
    expect(api.requests('POST', '/events/e1/responses')).toEqual([]);
  });

  test('a name but no change yet → Save Availability is disabled', async () => {
    const { screen } = await openPage();

    await expect.element(saveButton(screen)).toBeDisabled();
  });

  test('double-clicking Save sends one request', async () => {
    const { screen, api } = await openPage({ 'POST /events/e1/responses': 'never' });
    await screen.getByRole('textbox', { name: 'Your Name' }).fill('Linus');
    await block(screen, '10:00 AM').click();

    await saveButton(screen).dblClick();

    expect(api.requests('POST', '/events/e1/responses')).toHaveLength(1);
  });

  test.each([
    {
      case: '410 expired',
      answer: { status: 410, body: { error: 'This event has expired.' } },
      shown: 'This event link has expired.',
    },
    {
      case: '409 schedule changed',
      answer: {
        status: 409,
        body: { error: 'The event schedule changed. Reload before saving your changes.' },
      },
      shown: 'The event schedule changed. Reload before saving your changes.',
    },
    {
      case: 'no connection',
      answer: 'network' as const,
      shown: 'We couldn’t reach Whenkin. Please check your connection and try again.',
    },
  ])('POST answers $case → "$shown"', async ({ answer, shown }) => {
    const { screen } = await openPage({ 'POST /events/e1/responses': answer });
    await screen.getByRole('textbox', { name: 'Your Name' }).fill('Linus');
    await block(screen, '10:00 AM').click();

    await saveButton(screen).click();

    await expect.element(screen.getByText(shown)).toBeVisible();
  });
});

describe('Event page: changing a saved reply', () => {
  test('Edit Grace → her name and blocks load; adding 11:00 AM → PUT with revision 1', async () => {
    const { screen, api } = await openPage({
      'PUT /events/e1/responses/g': { body: { id: 'g', revision: 2 } },
    });
    await screen.getByRole('button', { name: 'Edit Grace' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Your Name' })).toHaveValue('Grace');
    await expect.element(block(screen, '10:00 AM')).toHaveAttribute('aria-pressed', 'true');

    await block(screen, '11:00 AM').click();
    await saveButton(screen).click();

    expect(api.requests('PUT', '/events/e1/responses/g').map((r) => r.body)).toEqual([
      {
        name: 'Grace',
        timezone: 'America/New_York',
        ranges: [{ start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T16:30:00.000Z' }],
        revision: 1,
        schedule_revision: 1,
      },
    ]);
  });

  test('Edit Alan (Tokyo) while the page shows New York → PUT keeps Asia/Tokyo', async () => {
    const { screen, api } = await openPage({
      'PUT /events/e1/responses/a': { body: { id: 'a', revision: 4 } },
    });
    await screen.getByRole('button', { name: 'Edit Alan' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Your Name' })).toHaveValue('Alan');

    await block(screen, '9:00 AM').click();
    await saveButton(screen).click();

    expect(api.requests('PUT', '/events/e1/responses/a')[0]?.body).toMatchObject({
      timezone: 'Asia/Tokyo',
      revision: 3,
    });
  });

  test('PUT answers 409 → the message is shown and Save is blocked until reselecting', async () => {
    const conflict = {
      status: 409,
      body: {
        error:
          'This response changed. Select the person again to load the latest version ' +
          'before saving.',
      },
    };
    const { screen, api } = await openPage({ 'PUT /events/e1/responses/g': conflict });
    await screen.getByRole('button', { name: 'Edit Grace' }).click();
    await block(screen, '11:00 AM').click();

    await saveButton(screen).click();

    await expect.element(screen.getByText(/This response changed/)).toBeVisible();
    await block(screen, '11:30 AM').click();
    await expect.element(saveButton(screen)).toBeDisabled();
    expect(api.requests('PUT', '/events/e1/responses/g')).toHaveLength(1);
  });
});

describe('Event page: deleting a reply', () => {
  test('Delete Alan → Delete → DELETE with his revision; he disappears', async () => {
    const withoutAlan = { ...event, responses: [grace], response_count: 1 };
    const { screen, api } = await openPage({
      'GET /events/e1': [{ body: event }, { body: withoutAlan }],
      'DELETE /events/e1/responses/a': { body: { id: 'a' } },
    });
    await screen.getByRole('button', { name: 'Delete Alan' }).click();

    await screen.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();

    expect(api.requests('DELETE', '/events/e1/responses/a').map((r) => r.body)).toEqual([
      { revision: 3, schedule_revision: 1 },
    ]);
    await expect.element(screen.getByRole('heading', { name: 'Responders 1' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit Alan' }).query()).toBeNull();
  });

  test('Cancel → nothing is sent', async () => {
    const { screen, api } = await openPage();
    await screen.getByRole('button', { name: 'Delete Alan' }).click();

    await screen.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

    expect(api.requests('DELETE', '/events/e1/responses/a')).toEqual([]);
  });

  test('DELETE answers 409 → the message is shown and Alan stays', async () => {
    const { screen } = await openPage({
      'DELETE /events/e1/responses/a': {
        status: 409,
        body: { error: 'This response changed. Review it before deleting.' },
      },
    });
    await screen.getByRole('button', { name: 'Delete Alan' }).click();

    await screen.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('This response changed. Review it before deleting.');
    await expect.element(screen.getByRole('button', { name: 'Edit Alan' })).toBeVisible();
  });

  test('DELETE answers 404 but a fresh GET shows Alan is gone → treated as deleted', async () => {
    const withoutAlan = { ...event, responses: [grace], response_count: 1 };
    const { screen } = await openPage({
      'GET /events/e1': [{ body: event }, { body: withoutAlan }],
      'DELETE /events/e1/responses/a': {
        status: 404,
        body: { error: 'This response could not be found. Refresh the group and try again.' },
      },
    });
    await screen.getByRole('button', { name: 'Delete Alan' }).click();

    await screen.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();

    await expect.element(screen.getByRole('heading', { name: 'Responders 1' })).toBeVisible();
    expect(screen.getByRole('alert').query()).toBeNull();
  });
});

describe('Event page: showing the group results from the GET', () => {
  test('Group Availability → each block says how many are free', async () => {
    const { screen } = await openPage();

    await screen.getByRole('button', { name: 'Group Availability' }).click();

    await expect.element(block(screen, '10:00 AM')).toHaveAccessibleName(/1 of 2 available$/);
    await expect.element(block(screen, '9:00 AM')).toHaveAccessibleName(/0 of 2 available$/);
  });

  test.each([
    { candidates: [], shown: 'No shared free time yet.' },
    {
      candidates: [
        { start: '2027-03-10T15:00:00.000Z', end: '2027-03-10T16:00:00.000Z', available: ['g'] },
      ],
      shown: '1 shared time period',
    },
  ])('$candidates.length shared periods → "$shown"', async ({ candidates, shown }) => {
    const { screen } = await openPage({ 'GET /events/e1': { body: { ...event, candidates } } });

    await expect.element(screen.getByText(shown)).toBeVisible();
  });
});
