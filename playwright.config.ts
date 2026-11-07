import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.js', workers: 1,
  use: { channel: 'msedge', headless: true, viewport: { width: 1000, height: 600 } },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 1428', url: 'http://127.0.0.1:1428', reuseExistingServer: false },
});
