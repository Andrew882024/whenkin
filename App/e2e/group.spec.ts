/**
 * End to end: seeing when everyone is free.
 *
 * EXPECTED
 *   After two people answer, "Group Availability" shows for each block how many are free
 *   ("2 of 2 available" where they overlap). "When Everyone Is Free" counts the shared periods,
 *   and "Highlight Everyone’s Free Times" marks them on the grid ("Cancel Highlight" undoes it).
 *   Hovering a block shows who is free then.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - Free times that only touch (one ends when the other starts) are not shared time.
 */
import { expect, test } from '@playwright/test';
import { block, createEvent, reply } from './helpers';

test('two overlapping answers → one shared period, highlighted on request', async ({ page }) => {
  await createEvent(page, 'Team lunch');
  await reply(page, 'Grace', 10, '10:00 AM', '11:30 AM');
  await page.reload();
  await reply(page, 'Alan', 10, '11:00 AM', '12:30 PM');

  await expect(page.getByRole('heading', { name: 'Responders 2' })).toBeVisible();
  await expect(page.getByText('1 shared time period')).toBeVisible();
  await page.getByRole('button', { name: 'Group Availability' }).click();
  await expect(block(page, 10, '11:00 AM')).toHaveAccessibleName(/2 of 2 available$/);
  await expect(block(page, 10, '10:00 AM')).toHaveAccessibleName(/1 of 2 available$/);
  await expect(block(page, 10, '1:00 PM')).toHaveAccessibleName(/0 of 2 available$/);

  await page.getByRole('button', { name: 'Highlight Everyone’s Free Times' }).click();
  await expect(page.locator('.time-cell.highlighted')).toHaveCount(2);
  await page.getByRole('button', { name: 'Cancel Highlight' }).click();
  await expect(page.locator('.time-cell.highlighted')).toHaveCount(0);
});

test('hovering a block in the group view shows who is free then', async ({ page }) => {
  await createEvent(page, 'Team lunch');
  await reply(page, 'Grace', 10, '10:00 AM', '10:30 AM');
  await page.getByRole('button', { name: 'Group Availability' }).click();

  await block(page, 10, '10:00 AM').hover();

  const details = page.getByRole('dialog', { name: 'Availability at This Time' });
  await expect(details).toContainText('1 of 1 available');
  await expect(details).toContainText('Grace');
});

test('free times that only touch are not shared time', async ({ page }) => {
  await createEvent(page, 'Team lunch');
  await reply(page, 'Grace', 10, '10:00 AM', '10:30 AM');
  await page.reload();
  await reply(page, 'Alan', 10, '11:00 AM', '11:30 AM');

  await expect(page.getByText('No shared free time yet.')).toBeVisible();
});
