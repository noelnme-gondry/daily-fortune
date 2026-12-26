import { defineConfig } from '@playwright/test';
import { DESIGN_KEY } from './tests/browser/helpers/design.js';

// 기본은 Playwright 번들 Chromium(`npx playwright install chromium`).
// 미리 설치된 브라우저를 쓰려면 PLAYWRIGHT_CHROMIUM_PATH에 실행 파일 경로를 넣는다.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
export default defineConfig({
  testDir: './tests/browser', testIgnore: ['**/premium-entry.spec.js', '**/premium-ux.spec.js', '**/premium-reading.spec.js', '**/premium-funnel.spec.js'], workers: 1, retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  // Keep old layout assertions on the test-only fixture. M.Y.O.D tests use unmodified pages.
  use: {
    storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:4176', localStorage: [{ name: DESIGN_KEY, value: 'A' }] }] },
    baseURL: 'http://127.0.0.1:4176', locale: 'ko-KR', headless: true, screenshot: 'only-on-failure', trace: 'retain-on-failure',
    // 로컬 서버와 Playwright가 대체하는 응답만 사용한다. 외부 광고·폰트의 로딩에 의존하지 않는다.
    launchOptions: { executablePath, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] } },
  webServer: { command: 'npm run dev -- --config tests/browser/helpers/vite.config.js --host 127.0.0.1 --port 4176', url: 'http://127.0.0.1:4176', reuseExistingServer: false, env: { ADSENSE_CLIENT: 'off', FORTUNE_PAID_READINGS: '0' } },
});
