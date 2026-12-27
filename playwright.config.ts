// End-to-end tests: the real frontend and backend, with the throwaway test database that
// ./run-tests.sh starts. Playwright starts both servers on spare ports and stops them after.
import { defineConfig } from '@playwright/test';

const API_PORT = '3901';
const WEB_PORT = '5199';

export default defineConfig({
  testDir: 'App/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    locale: 'en-US',
    timezoneId: 'America/New_York',
    viewport: { width: 1280, height: 900 },
    // Keep a step-by-step replay of every failed test (open it with: npx playwright show-report).
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node --import tsx App/backend/server.ts',
      url: `http://127.0.0.1:${API_PORT}/api/retention`,
      env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', PORT: API_PORT },
      reuseExistingServer: false,
    },
    {
      // The built site, as in production. (The dev server cannot be used: its /api proxy also
      // catches the frontend's own source file /api/client.ts, so the page stays blank.)
      command:
        'node_modules/.bin/vite build && ' +
        `node_modules/.bin/vite preview --port ${WEB_PORT} --strictPort`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      env: { API_PORT },
      reuseExistingServer: false,
    },
  ],
});
