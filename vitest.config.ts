// Two kinds of Vitest tests; ./run-tests.sh runs both (and the end-to-end tests).
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          // One test file next to each API handler, run in Node against the test database.
          name: 'api',
          include: ['App/backend/**/*.test.ts'],
          environment: 'node',
          setupFiles: ['App/backend/test/setup.ts'],
          // All API test files share one database, so they run one after another.
          fileParallelism: false,
        },
      },
      {
        plugins: [react()],
        // Bundle these before the tests start; finding them mid-run can load React twice.
        optimizeDeps: {
          include: [
            'react',
            'react-dom',
            'react-dom/client',
            'lucide-react',
            '@js-temporal/polyfill',
            'vitest-browser-react',
          ],
        },
        test: {
          // One test file next to each frontend place that calls the API, run in a real Chromium
          // with the API answers faked. English, New York time and a desktop window, so dates
          // and layout read the same on every machine.
          name: 'pages',
          include: ['App/frontend/**/*.test.tsx'],
          setupFiles: ['App/frontend/test/setup.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({
              contextOptions: { locale: 'en-US', timezoneId: 'America/New_York' },
            }),
            instances: [{ browser: 'chromium' }],
            viewport: { width: 1280, height: 900 },
          },
        },
      },
    ],
  },
});
