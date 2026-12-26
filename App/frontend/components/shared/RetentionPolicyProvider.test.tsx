/**
 * Expiry notice (RetentionPolicyProvider): calls GET /api/retention and shows how long event
 * links last, in the footer and on the "event expired" page. The API is faked.
 *
 * EXPECTED: WHAT IT SENDS
 *   GET /api/retention once when the page opens, and again whenever the browser tab gets focus.
 *
 * EXPECTED: WHAT IT SHOWS FROM THE ANSWER
 *   { value: n, unit: 'month' } with n from 1 to 1200 → "Links expire in …": whole years as years
 *   ("1 year", "2 years"), otherwise months ("1 month", "18 months").
 *   Anything else (an error, no connection, a value outside 1–1200, another unit) → the
 *   general wording "Link expiry follows the retention policy.", never a wrong number.
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - A failed second request (on focus) should not leave an old number on screen as if it were
 *     still known.
 *   - A slow first answer arriving after a fast second one must not overwrite it.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fakeApi } from '../../test/fake-api';
import { renderPage } from '../../test/render';

const GENERAL = 'Link expiry follows the retention policy.';

/** The footer's expiry text. */
const footerText = (screen: Awaited<ReturnType<typeof renderPage>>) =>
  screen.getByRole('contentinfo').getByText(/expire|expiry/);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Expiry notice: the first answer', () => {
  test.each([
    { answer: { body: { value: 1, unit: 'month' } }, shown: 'Links expire in 1 month' },
    { answer: { body: { value: 12, unit: 'month' } }, shown: 'Links expire in 1 year' },
    { answer: { body: { value: 18, unit: 'month' } }, shown: 'Links expire in 18 months' },
    { answer: { body: { value: 24, unit: 'month' } }, shown: 'Links expire in 2 years' },
    { answer: { body: { value: 0, unit: 'month' } }, shown: GENERAL },
    { answer: { body: { value: 1201, unit: 'month' } }, shown: GENERAL },
    { answer: { body: { value: 1, unit: 'year' } }, shown: GENERAL },
    { answer: { body: { value: '12', unit: 'month' } }, shown: GENERAL },
    {
      answer: { status: 503, body: { error: 'The retention policy is temporarily unavailable.' } },
      shown: GENERAL,
    },
    { answer: 'network' as const, shown: GENERAL },
  ])('answer $answer → "$shown"', async ({ answer, shown }) => {
    fakeApi({ 'GET /retention': answer });

    const screen = await renderPage(null);

    await expect.element(footerText(screen)).toHaveTextContent(shown);
    expect(window.fetch).toHaveBeenCalledWith('/api/retention', expect.anything());
  });
});

describe('Expiry notice: asking again on focus', () => {
  test.each([
    { second: { body: { value: 24, unit: 'month' } }, shown: 'Links expire in 2 years' },
    { second: 'network' as const, shown: GENERAL },
  ])('second answer $second → "$shown"', async ({ second, shown }) => {
    fakeApi({ 'GET /retention': [{ body: { value: 12, unit: 'month' } }, second] });
    const screen = await renderPage(null);
    await expect.element(footerText(screen)).toHaveTextContent('Links expire in 1 year');

    window.dispatchEvent(new Event('focus'));

    await expect.element(footerText(screen)).toHaveTextContent(shown);
    expect(vi.mocked(window.fetch)).toHaveBeenCalledTimes(2);
  });
});
