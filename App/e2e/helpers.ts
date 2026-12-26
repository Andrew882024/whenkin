/**
 * Steps several end-to-end tests share. Each step only does what a user can do in the
 * browser: type, click and read the screen.
 */
import { expect, type Page } from '@playwright/test';

// The days these tests offer: the 10th and 12th of next month, always in the future.
const now = new Date();
const next = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1, 12));

/** "YYYY-MM-DD" for day `n` of next month; the calendar's day buttons are named like this. */
export function day(n: number) {
  return new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), n, 12))
    .toISOString()
    .slice(0, 10);
}

/** How the grid names a day, e.g. "Wed, Mar 10", in the given time zone. */
export function gridDay(n: number, timeZone = 'America/New_York') {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(day(n) + 'T17:00:00Z'));
}

/** The grid block for day `n` starting at `time`, e.g. "10:00 AM". */
export function block(page: Page, n: number, time: string, timeZone?: string) {
  return page.getByRole('button', { name: new RegExp(`^${gridDay(n, timeZone)}, ${time}–`) });
}

/**
 * On the home page: create an event called `title` offering the given days of next month,
 * 9:00 AM–6:00 PM New York time, and wait for its event page.
 * @returns The event page's address.
 */
export async function createEvent(page: Page, title: string, days = [10, 12]) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Event Name' }).fill(title);
  await page.getByRole('button', { name: 'Next month' }).click();
  for (const n of days) {
    await page.getByRole('button', { name: day(n) }).click();
  }
  await page.getByRole('button', { name: 'Create Event & Get a Link' }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  return page.url();
}

/**
 * Drag across the grid from one block to another, like a mouse user. hover() waits until each
 * block is on screen and steady, which matters because the grid redraws after a reply loads.
 */
export async function drag(
  page: Page,
  from: ReturnType<typeof block>,
  to: ReturnType<typeof block>,
) {
  await from.hover();
  await page.mouse.down();
  await to.hover();
  await page.mouse.up();
}

/** Type a name, drag over blocks of day `n` from `fromTime` to `toTime`, and save. */
export async function reply(page: Page, name: string, n: number, fromTime: string, toTime: string) {
  await page.getByRole('textbox', { name: 'Your Name' }).fill(name);
  await drag(page, block(page, n, fromTime), block(page, n, toTime));
  await page.getByRole('button', { name: 'Save Availability' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
}
