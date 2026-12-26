/**
 * End to end: answering an event, changing the answer, and deleting it.
 *
 * EXPECTED
 *   On an event page a user types their name, drags across the blocks when they are free,
 *   and clicks "Save Availability". The page says "All changes saved" and lists them under
 *   Responders. After reloading the page their answer is still there; "Edit <name>" loads it
 *   back with the same blocks marked. Changing it and saving keeps the change. "Delete <name>"
 *   and confirming removes them.
 *   Without a name, touching the grid shows "Enter your name before editing availability."
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - Dragging must mark every block between start and end, not just the two ends.
 *   - Two people editing the same answer at once: the second save must be refused with a
 *     message, not silently overwrite the first.
 */
import { expect, test } from '@playwright/test';
import { block, createEvent, drag, reply } from './helpers';

test('answer, reload, and the answer is still there with the same blocks', async ({ page }) => {
  await createEvent(page, 'Team lunch');

  await reply(page, 'Grace', 10, '10:00 AM', '11:30 AM');

  await expect(page.getByRole('heading', { name: 'Responders 1' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Edit Grace' }).click();
  await expect(page.getByRole('textbox', { name: 'Your Name' })).toHaveValue('Grace');
  for (const time of ['10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM']) {
    await expect(block(page, 10, time)).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(block(page, 10, '12:00 PM')).toHaveAttribute('aria-pressed', 'false');
});

test('without a name, touching the grid shows the reminder and marks nothing', async ({ page }) => {
  await createEvent(page, 'Team lunch');

  await block(page, 10, '10:00 AM').click({ force: true });

  await expect(page.getByText('Enter your name before editing availability.')).toBeVisible();
  await expect(block(page, 10, '10:00 AM')).toHaveAttribute('aria-pressed', 'false');
});

test('change an answer: the change is kept after a reload', async ({ page }) => {
  await createEvent(page, 'Team lunch');
  await reply(page, 'Grace', 10, '10:00 AM', '10:30 AM');

  await drag(page, block(page, 10, '2:00 PM'), block(page, 10, '2:30 PM'));
  await page.getByRole('button', { name: 'Save Availability' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Edit Grace' }).click();
  await expect(block(page, 10, '2:30 PM')).toHaveAttribute('aria-pressed', 'true');
  await expect(block(page, 10, '10:00 AM')).toHaveAttribute('aria-pressed', 'true');
});

test('delete an answer: confirming removes the person', async ({ page }) => {
  await createEvent(page, 'Team lunch');
  await reply(page, 'Grace', 10, '10:00 AM', '10:30 AM');

  await page.getByRole('button', { name: 'Delete Grace' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Responders 0' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Edit Grace' })).toHaveCount(0);
});

test('two people edit the same answer: the second save is refused with a message', async ({
  page,
  browser,
}) => {
  const link = await createEvent(page, 'Team lunch');
  await reply(page, 'Grace', 10, '10:00 AM', '10:30 AM');
  const other = await (await browser.newContext({ timezoneId: 'America/New_York' })).newPage();
  await other.goto(link);
  await other.getByRole('button', { name: 'Edit Grace' }).click();
  await expect(other.getByRole('textbox', { name: 'Your Name' })).toHaveValue('Grace');
  // Loading her answer is finished when the button can be pressed again.
  await expect(other.getByRole('button', { name: 'Edit Grace' })).toBeEnabled();

  // The first tab (still editing Grace after saving) saves a change, then the second tab
  // saves its own, based on the older copy.
  await drag(page, block(page, 10, '1:00 PM'), block(page, 10, '1:00 PM'));
  await page.getByRole('button', { name: 'Save Availability' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await drag(other, block(other, 10, '4:00 PM'), block(other, 10, '4:00 PM'));
  await other.getByRole('button', { name: 'Save Availability' }).click();

  await expect(other.getByRole('alert')).toContainText('This response changed');
});
