/**
 * End to end: the rest of the site: time zones, sharing, language, links that go nowhere,
 * and the information pages.
 *
 * EXPECTED
 *   - Choosing another time zone on an event page shows the same offered moments in that zone's
 *     time (9:00 AM in New York is 11:00 PM in Tokyo in winter), with nothing added or lost.
 *   - "Share Event" shows the event's own address; "Copy Event Link" copies exactly that and
 *     says "Link Copied".
 *   - Choosing 简体中文 switches the page to Chinese.
 *   - A link to an event that does not exist says "This event has expired or could not be
 *     found."; an unknown address says "That Page Is a Little Off-Grid."
 *   - "How It Works", "Terms of Use" and "Privacy Policy" open their pages.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - Copying may fail without clipboard permission; then the page must say how to copy by hand.
 */
import { expect, test } from '@playwright/test';
import { block, createEvent } from './helpers';

test('choosing Tokyo shows the same moments in Tokyo time', async ({ page }) => {
  await createEvent(page, 'Team lunch', [10]);
  const nineInNewYork = Number(await block(page, 10, '9:00 AM').getAttribute('data-stamp'));
  const count = await page.locator('.time-cell[data-stamp]').count();

  await page.getByRole('button', { name: /^Choose your time zone:/ }).click();
  await page.getByRole('searchbox').fill('tokyo');
  await page.getByRole('button', { name: /^Tokyo/ }).click();

  // The same moment, written as Tokyo writes it (11:00 PM in winter, 10:00 PM in summer).
  const tokyo = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', ...options }).format(nineInNewYork);

  const label = `${tokyo({ weekday: 'short', month: 'short', day: 'numeric' })}, ${tokyo({
    hour: 'numeric',
    minute: '2-digit',
  })}–`;
  await expect(page.locator(`.time-cell[data-stamp="${nineInNewYork}"]`)).toHaveAttribute(
    'aria-label',
    new RegExp('^' + label),
  );
  await expect(page.locator('.time-cell[data-stamp]')).toHaveCount(count);
});

test('Share Event shows this page’s address and copies exactly that', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const link = await createEvent(page, 'Team lunch');

  await page.getByRole('button', { name: 'Share Event' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share Event' });
  await expect(dialog.getByRole('textbox', { name: 'Event Link' })).toHaveValue(link);
  await dialog.getByRole('button', { name: 'Copy Event Link' }).click();

  await expect(dialog.getByRole('button', { name: 'Link Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
});

test('choosing 简体中文 switches the page to Chinese', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh');

  await expect(page.getByRole('heading', { name: '创建你的活动' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: '语言' })).toHaveValue('zh');
});

test('a link to an event that does not exist', async ({ page }) => {
  await page.goto('/e/00000000-0000-4000-8000-000000000000');

  await expect(
    page.getByRole('heading', { name: 'This event has expired or could not be found.' }),
  ).toBeVisible();
});

test('an unknown address', async ({ page }) => {
  await page.goto('/no-such-page');

  await expect(
    page.getByRole('heading', { name: 'That Page Is a Little Off-Grid.' }),
  ).toBeVisible();
});

for (const { link, path, heading } of [
  { link: 'How It Works', path: '/how-it-works', heading: 'How It Works' },
  { link: 'Terms of Use', path: '/terms', heading: 'Terms of Use' },
  { link: 'Privacy Policy', path: '/privacy', heading: 'Privacy Policy' },
]) {
  test(`the "${link}" link opens ${path}`, async ({ page }) => {
    await page.goto('/');

    await page.getByRole('link', { name: link }).first().click();

    await expect(page).toHaveURL(new RegExp(path + '$'));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  });
}
