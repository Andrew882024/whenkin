/**
 * Create event page (/): the form that calls GET /api/health and POST /api/events.
 * The API is faked: each test chooses its answers and checks exactly what the page sent.
 *
 * EXPECTED: WHAT THE PAGE SENDS
 *   On opening: GET /api/health. Create is enabled only when it answers { ready: true }.
 *   On "Create Event & Get a Link", one POST /api/events with
 *     { title, description, timezone, schedule_mode, dates, weekdays, startTime, endTime }
 *     title          as typed in "Event Name"
 *     description    the "Add a Note" text, or "" without a note
 *     timezone       the chosen zone (the browser's zone by default; here America/New_York)
 *     schedule_mode  "dates" or "weekdays" ("Specific Dates" / "Days of the Week")
 *     dates          the picked days as "YYYY-MM-DD", sorted (only in "dates" mode)
 *     weekdays       the picked weekdays as 1 = Monday … 7 = Sunday (only in "weekdays" mode)
 *     startTime/endTime  "HH:mm" from From/Until ("24:00" for midnight); default 09:00–18:00
 *
 * EXPECTED: WHAT THE PAGE SHOWS FROM THE ANSWER
 *   While waiting: "Creating your event…", button disabled. (On success the page moves to the
 *   new event; that is checked in the end-to-end tests, because it leaves this page.)
 *   An error answer: the API's message, and the button works again.
 *   Health { ready: false }: "Event creation is still being set up."; no connection:
 *   "We can’t reach event saving right now." with "Retry Connection".
 *
 * EXPECTED: NOTHING IS SENT WHEN
 *   the name is empty or only spaces (reminder "Enter an event name before creating your
 *   event."), no day is picked, or the end time is not after the start time.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - The page sends both dates and weekdays every time; days picked in the other mode may leak
 *     into the request.
 *   - The page does not send an organizer name; the form has no field for it.
 *   - Double-clicking Create must send one request, not two events.
 */
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fakeApi, type FakeAnswer } from '../test/fake-api';
import { renderPage } from '../test/render';
import CreateEventPage from './CreateEventPage';

const READY = { body: { ready: true } };

// The days picked in these tests: the 10th and 12th of next month (always in the future).
const now = new Date();
const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

const two = (n: number) => String(n).padStart(2, '0');

const day = (n: number) => `${nextMonth.getFullYear()}-${two(nextMonth.getMonth() + 1)}-${two(n)}`;

/** Open the create page with these API answers. */
async function openPage(answers: Record<string, FakeAnswer | FakeAnswer[]> = {}) {
  const api = fakeApi({ 'GET /health': READY, 'POST /events': 'never', ...answers });
  const screen = await renderPage(<CreateEventPage />);
  return { screen, api };
}

type Screen = Awaited<ReturnType<typeof openPage>>['screen'];

/** Type an event name, pick the 10th and 12th of next month. */
async function fillForm(screen: Screen, title = 'Team lunch') {
  await screen.getByRole('textbox', { name: 'Event Name' }).fill(title);
  await screen.getByRole('button', { name: 'Next month' }).click();
  await screen.getByRole('button', { name: day(10) }).click();
  await screen.getByRole('button', { name: day(12) }).click();
}

const createButton = (screen: Screen) => screen.getByRole('button', { name: /^Create Event/ });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Create page: what it sends', () => {
  test('the basic form → POST /api/events with the typed name, picked days and times', async () => {
    const { screen, api } = await openPage();
    await fillForm(screen);
    await screen.getByRole('combobox', { name: 'From' }).selectOptions('10:00');
    await screen.getByRole('combobox', { name: 'Until' }).selectOptions('15:00');

    await createButton(screen).click();

    expect(api.requests('POST', '/events').map((r) => r.body)).toEqual([
      {
        title: 'Team lunch',
        description: '',
        timezone: 'America/New_York',
        schedule_mode: 'dates',
        dates: [day(10), day(12)],
        weekdays: [],
        startTime: '10:00',
        endTime: '15:00',
      },
    ]);
  });

  test.each([
    { case: 'default hours', act: async () => {}, sent: { startTime: '09:00', endTime: '18:00' } },
    {
      case: 'midnight as the end',
      act: (screen: Screen) =>
        screen.getByRole('combobox', { name: 'Until' }).selectOptions('24:00'),
      sent: { endTime: '24:00' },
    },
    {
      case: 'a note',
      act: async (screen: Screen) => {
        await screen.getByRole('button', { name: 'Add a Note' }).click();
        await screen.getByRole('textbox', { name: /Note/ }).fill('Bring food');
      },
      sent: { description: 'Bring food' },
    },
    {
      case: 'another time zone (Tokyo)',
      act: async (screen: Screen) => {
        await screen.getByRole('button', { name: /^Choose your time zone:/ }).click();
        await screen.getByRole('searchbox').fill('tokyo');
        await screen.getByRole('button', { name: /^Tokyo/ }).click();
      },
      sent: { timezone: 'Asia/Tokyo' },
    },
  ])('with $case → sends $sent', async ({ act, sent }) => {
    const { screen, api } = await openPage();
    await fillForm(screen);
    await act(screen);

    await createButton(screen).click();

    expect(api.requests('POST', '/events')[0]?.body).toMatchObject(sent);
  });

  test('a weekly event → schedule_mode "weekdays" with Monday = 1 and Wednesday = 3', async () => {
    const { screen, api } = await openPage();
    await screen.getByRole('textbox', { name: 'Event Name' }).fill('Club meeting');
    await screen.getByRole('button', { name: 'Days of the Week' }).click();
    await screen.getByRole('button', { name: 'Wednesday' }).click();
    await screen.getByRole('button', { name: 'Monday' }).click();

    await createButton(screen).click();

    expect(api.requests('POST', '/events')[0]?.body).toMatchObject({
      title: 'Club meeting',
      schedule_mode: 'weekdays',
      weekdays: [1, 3],
    });
  });

  test('days picked on the calendar before switching to weekly are not sent', async () => {
    const { screen, api } = await openPage();
    await fillForm(screen);
    await screen.getByRole('button', { name: 'Days of the Week' }).click();
    await screen.getByRole('button', { name: 'Monday' }).click();

    await createButton(screen).click();

    expect(api.requests('POST', '/events')[0]?.body).toMatchObject({
      schedule_mode: 'weekdays',
      dates: [],
    });
  });

  test('pressing Enter in the event name submits the form', async () => {
    const { screen, api } = await openPage();
    await fillForm(screen);

    await screen.getByRole('textbox', { name: 'Event Name' }).click();
    await userEvent.keyboard('{Enter}');

    expect(api.requests('POST', '/events')).toHaveLength(1);
  });

  test('double-clicking Create sends one request', async () => {
    const { screen, api } = await openPage();
    await fillForm(screen);

    await createButton(screen).dblClick();

    expect(api.requests('POST', '/events')).toHaveLength(1);
  });
});

describe('Create page: nothing is sent', () => {
  test.each([
    {
      case: 'no event name',
      fill: async (screen: Screen) => {
        await screen.getByRole('button', { name: 'Next month' }).click();
        await screen.getByRole('button', { name: day(10) }).click();
      },
      message: 'Enter an event name before creating your event.',
    },
    {
      case: 'an event name of only spaces',
      fill: (screen: Screen) => fillForm(screen, '   '),
      message: 'Enter an event name before creating your event.',
    },
    {
      case: 'no day picked',
      fill: (screen: Screen) => screen.getByRole('textbox', { name: 'Event Name' }).fill('Lunch'),
      message: 'Choose at least one date on the calendar.',
    },
    {
      case: 'weekly event with no weekday picked',
      fill: async (screen: Screen) => {
        await screen.getByRole('textbox', { name: 'Event Name' }).fill('Lunch');
        await screen.getByRole('button', { name: 'Days of the Week' }).click();
      },
      message: 'Choose at least one day of the week.',
    },
    {
      case: 'end time before start time',
      fill: async (screen: Screen) => {
        await fillForm(screen);
        await screen.getByRole('combobox', { name: 'From' }).selectOptions('15:00');
        await screen.getByRole('combobox', { name: 'Until' }).selectOptions('10:00');
      },
      message: 'Choose an end time after the start time.',
    },
    {
      case: 'end time equal to start time',
      fill: async (screen: Screen) => {
        await fillForm(screen);
        await screen.getByRole('combobox', { name: 'From' }).selectOptions('10:00');
        await screen.getByRole('combobox', { name: 'Until' }).selectOptions('10:00');
      },
      message: 'Choose an end time after the start time.',
    },
  ])('$case → "$message"', async ({ fill, message }) => {
    const { screen, api } = await openPage();
    await fill(screen);

    await createButton(screen).click();

    await expect.element(screen.getByText(message)).toBeVisible();
    expect(api.requests('POST', '/events')).toEqual([]);
  });
});

describe('Create page: what it shows from the answers', () => {
  test('while POST /api/events is running: "Creating your event…", button disabled', async () => {
    const { screen } = await openPage();
    await fillForm(screen);

    await createButton(screen).click();

    const busy = screen.getByRole('button', { name: 'Creating your event…' });
    await expect.element(busy).toBeDisabled();
  });

  test.each([
    {
      case: '400 with a message',
      answer: { status: 400, body: { error: 'Choose times within the supported year range.' } },
      shown: 'Choose times within the supported year range.',
    },
    {
      case: '503 with a message',
      answer: {
        status: 503,
        body: { error: 'Your change could not be saved. Please try again in a moment.' },
      },
      shown: 'Your change could not be saved. Please try again in a moment.',
    },
    {
      case: '429 too many changes',
      answer: {
        status: 429,
        body: { error: 'Too many changes at once. Please wait a minute and try again.' },
      },
      shown: 'Too many changes at once. Please wait a minute and try again.',
    },
    {
      case: 'no connection',
      answer: 'network' as const,
      shown: 'We couldn’t reach Whenkin. Please check your connection and try again.',
    },
  ])('POST answers $case → shows it, and Create works again', async ({ answer, shown }) => {
    const { screen, api } = await openPage({ 'POST /events': answer });
    await fillForm(screen);

    await createButton(screen).click();

    await expect.element(screen.getByRole('alert')).toHaveTextContent(shown);
    await expect.element(createButton(screen)).toBeEnabled();
    await createButton(screen).click();
    expect(api.requests('POST', '/events')).toHaveLength(2);
  });

  test.each([
    {
      case: 'health { ready: false }',
      health: { body: { ready: false } },
      shown: 'Event creation is still being set up.',
    },
    {
      case: 'health unreachable',
      health: 'network' as const,
      shown: 'We can’t reach event saving right now.',
    },
  ])('$case → "$shown", Create disabled', async ({ health, shown }) => {
    const { screen } = await openPage({ 'GET /health': health });

    await expect.element(screen.getByText(shown)).toBeVisible();
    await expect.element(createButton(screen)).toBeDisabled();
  });

  test('"Retry Connection" asks /api/health again; when ready, Create works', async () => {
    const { screen, api } = await openPage({ 'GET /health': ['network', READY] });
    await expect.element(screen.getByText('We can’t reach event saving right now.')).toBeVisible();

    await screen.getByRole('button', { name: 'Retry Connection' }).click();

    await expect.element(createButton(screen)).toBeEnabled();
    expect(api.requests('GET', '/health')).toHaveLength(2);
  });
});

describe('Create page: in Chinese', () => {
  test('an API error message with a translation is shown in Chinese', async () => {
    fakeApi({
      'GET /health': READY,
      'POST /events': {
        status: 400,
        body: { error: 'Choose times within the supported year range.' },
      },
    });
    const screen = await renderPage(<CreateEventPage />, { language: 'zh' });
    await screen.getByRole('textbox', { name: '活动名称' }).fill('午餐');
    await screen.getByRole('button', { name: '下个月' }).click();
    await screen.getByRole('button', { name: day(10) }).click();

    await screen.getByRole('button', { name: /^创建活动/ }).click();

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('请选择在支持年份范围内的时间。');
  });
});
