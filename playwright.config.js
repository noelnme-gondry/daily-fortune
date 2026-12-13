import { defineConfig } from '@playwright/test';
import { DESIGN_KEY } from './src/domain/design-experiment.js';

// 기본은 Playwright 번들 Chromium(`npx playwright install chromium`).
// 미리 설치된 브라우저를 쓰려면 PLAYWRIGHT_CHROMIUM_PATH에 실행 파일 경로를 넣는다.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
export default defineConfig({
  testDir: './tests/browser', testIgnore: ['**/premium-ux.spec.js', '**/premium-reading.spec.js', '**/premium-funnel.spec.js'], workers: 1, retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  // Keep the existing regression suite on the control. Experiment tests use fresh contexts.
  use: {
    storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:4176', localStorage: [{ name: DESIGN_KEY, value: 'A' }] }] },
    baseURL: 'http://127.0.0.1:4176', locale: 'ko-KR', headless: true, screenshot: 'only-on-failure', trace: 'retain-on-failure', launchOptions: { executablePath } },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4176', url: 'http://127.0.0.1:4176', reuseExistingServer: false, env: { ADSENSE_CLIENT: 'off', FORTUNE_PAID_READINGS: '0' } },
});
