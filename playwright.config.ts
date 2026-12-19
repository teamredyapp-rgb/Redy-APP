import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8096';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 1 : 2,
  timeout: process.env.CI ? 120_000 : 60_000,
  use: {
    baseURL,
    viewport: { width: 490, height: 930 },
    colorScheme: 'dark',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    actionTimeout: 8_000,
  },
  webServer: {
    command: 'npm run web -- --localhost --port 8096',
    url: baseURL + '/phone.html',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      BROWSER: 'none', CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1',
      EXPO_PUBLIC_DEV_EMAIL: '', EXPO_PUBLIC_DEV_PASSWORD: '',
    },
  },
});
