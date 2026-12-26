/**
 * GET /api/retention: how long events are kept, shown in the site's expiry notices.
 *
 * EXPECTED INPUT
 *   nothing
 *
 * EXPECTED OUTPUT
 *   200 { value: <months>, unit: 'month' }  the saved policy (12 by default, allowed 1–1200)
 *   503 { error }                           the policy cannot be read (its row is missing)
 *
 * EDGE CASES AND SUSPECTED WEAK SPOTS
 *   - The policy is one database row; if it is deleted, every event read also fails, so this
 *     API must answer clearly rather than crash.
 *   - It is public and read-only: a write method on the same path must not change anything.
 */
import { describe, expect, test } from 'vitest';
import { api, prisma } from '../test/api';

describe('GET /api/retention', () => {
  test.each([
    { case: 'the default policy', months: 12 },
    { case: 'the shortest allowed policy', months: 1 },
    { case: 'the longest allowed policy', months: 1200 },
    { case: 'a policy that is not whole years', months: 18 },
  ])('$case: $months months', async ({ months }) => {
    await prisma.event_retention_config.update({ where: { singleton: true }, data: { months } });

    const res = await api().get('/api/retention');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ value: months, unit: 'month' });
  });

  test('no saved policy → 503', async () => {
    await prisma.event_retention_config.deleteMany();

    const res = await api().get('/api/retention');

    expect(res.status).toBe(503);
    expect(res.body.error).toBe('The retention policy is temporarily unavailable.');
  });

  test('POST to the same path → 404, and the policy is unchanged', async () => {
    const res = await api().post('/api/retention', { value: 1, unit: 'month' });

    expect(res.status).toBe(404);
    const policy = await prisma.event_retention_config.findUniqueOrThrow({
      where: { singleton: true },
    });
    expect(policy.months).toBe(12);
  });
});
