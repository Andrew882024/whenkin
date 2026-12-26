/**
 * A fake Whenkin API for frontend tests. Each test says how the API answers; every request the
 * page sends is recorded, so the test can check exactly what the page sent.
 */
import { vi } from 'vitest';

/** One request the page sent: method, path (without /api) and JSON body. */
export type SentRequest = { method: string; path: string; body: unknown };

/** How the fake API answers: a status and JSON body, or 'network' for a failed connection. */
export type FakeAnswer = { status?: number; body: unknown } | 'network' | 'never';

/**
 * Replace fetch. `answers` maps "METHOD /path" (for example "GET /events/abc") to an answer,
 * or to a list of answers used one after another (the last one repeats).
 * Unlisted requests answer 404, and GET /retention answers 12 months unless listed.
 */
export function fakeApi(answers: Record<string, FakeAnswer | FakeAnswer[]>) {
  const sent: SentRequest[] = [];
  const used = new Map<string, number>();
  vi.spyOn(window, 'fetch').mockImplementation(async (input, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const path = String(input).replace(/^\/api/, '');
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const key = `${method} ${path}`;
    if (key !== 'GET /retention') {
      sent.push({ method, path, body });
    }
    const listed =
      answers[key] ??
      (key === 'GET /retention' ? { body: { value: 12, unit: 'month' } } : undefined);
    const list = Array.isArray(listed) ? listed : [listed];
    const index = Math.min(used.get(key) ?? 0, list.length - 1);
    used.set(key, index + 1);
    const answer = list[index] ?? { status: 404, body: { error: 'Not in this fake API: ' + key } };
    if (answer === 'network') {
      throw new TypeError('Failed to fetch');
    }
    if (answer === 'never') {
      return new Promise<Response>(() => {});
    }
    return new Response(JSON.stringify(answer.body), {
      status: answer.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return {
    sent,
    /** The requests sent with this method and path. */
    requests: (method: string, path: string) =>
      sent.filter((request) => request.method === method && request.path === path),
  };
}
