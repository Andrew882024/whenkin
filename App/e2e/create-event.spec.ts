/**
 * End to end: creating an event on the home page.
 *
 * EXPECTED
 *   A user types an event name, picks days (or weekdays), keeps or changes the hours, and
 *   clicks "Create Event & Get a Link". They land on the new event's page (/e/<id>) showing the
 *   name, and its grid offers exactly the picked days and hours.
 *   Without a name, or without a day, nothing is created and the page says what is missing.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - The grid must show the hours in the organizer's own time zone, unchanged.
 *   - A weekly event must show weekdays, not dates.
 */
import { expect, test } from '@playwright/test';
import { block, createEvent, day, gridDay } from './helpers';

test('a dated event: lands on its page with the picked days, 9:00 AM–6:00 PM', async ({ page }) => {
  await createEvent(page, 'Team lunch', [10, 12]);

  await expect(block(page, 10, '9:00 AM')).toBeVisible();
  await expect(block(page, 12, '5:30 PM')).toBeVisible();
  await expect(block(page, 11, '9:00 AM')).toHaveCount(0);
  await expect(block(page, 10, '6:00 PM')).toHaveCount(0);
  await expect(page.getByText(gridDay(10).split(', ')[1])).toBeVisible();
});

test('custom hours 10:00 AM–Midnight are what the grid offers', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Event Name' }).fill('Late study');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: day(10) }).click();
  await page.getByRole('combobox', { name: 'From' }).selectOption('10:00');
  await page.getByRole('combobox', { name: 'Until' }).selectOption('24:00');

  await page.getByRole('button', { name: 'Create Event & Get a Link' }).click();

  await expect(page.getByRole('heading', { name: 'Late study' })).toBeVisible();
  await expect(block(page, 10, '10:00 AM')).toBeVisible();
  await expect(block(page, 10, '11:30 PM')).toBeVisible();
  await expect(block(page, 10, '9:30 AM')).toHaveCount(0);
});

test('a weekly event on Monday and Wednesday: the grid shows those two weekdays', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Event Name' }).fill('Club meeting');
  await page.getByRole('button', { name: 'Days of the Week' }).click();
  await page.getByRole('button', { name: 'Monday' }).click();
  await page.getByRole('button', { name: 'Wednesday' }).click();

  await page.getByRole('button', { name: 'Create Event & Get a Link' }).click();

  await expect(page.getByRole('heading', { name: 'Club meeting' })).toBeVisible();
  await expect(page.locator('.day-heading')).toHaveText(['Mon', 'Wed']);
});

test('no event name: nothing is created, the reminder asks for one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: day(10) }).click();

  await page.getByRole('button', { name: 'Create Event & Get a Link' }).click();

  await expect(page.getByText('Enter an event name before creating your event.')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('no day picked: nothing is created, the page asks for a date', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Event Name' }).fill('Team lunch');

  await page.getByRole('button', { name: 'Create Event & Get a Link' }).click();

  await expect(page.getByRole('alert')).toHaveText('Choose at least one date on the calendar.');
  await expect(page).toHaveURL(/\/$/);
});
