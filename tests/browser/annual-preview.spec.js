import { test, expect } from '@playwright/test';
import { createSite } from '../../src/site/render.js';
import { POPUP_KEYS } from '../../src/domain/book-popup.js';

test.describe.configure({ timeout: 90000 });
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 360, height: 740 } });
const link = '[data-annual-preview]';
const birth = { y: 1990, m: 6, d: 20, name: '가람', gender: 'M', calendar: 'solar', noTime: true };

async function setup(page, baseURL, paid = true, profile = birth) {
  const now = Date.UTC(2027, 0, 15, 3);
  await page.clock.setFixedTime(new Date(now));
  const previous = process.env.FORTUNE_PAID_READINGS;
  let site;
  try {
    process.env.FORTUNE_PAID_READINGS = paid ? '1' : '0';
    site = createSite({ site: baseURL, now, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  } finally {
    if (previous === undefined) delete process.env.FORTUNE_PAID_READINGS;
    else process.env.FORTUNE_PAID_READINGS = previous;
  }
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/api/commerce/config') return route.fulfill({ json: { enabled: true, methods: ['card'] } });
    if (url.pathname.endsWith('/')) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
    return route.fallback();
  });
  await page.addInitScript(profile => {
    if (!sessionStorage.getItem('ohaeng:profile')) sessionStorage.setItem('ohaeng:profile', JSON.stringify(profile));
    window.previewEvents = [];
    window.gtag = (type, name, params) => { if (type === 'event') window.previewEvents.push([name, params]); };
  }, profile);
}

async function openYear(page, path = '/year/2027/') {
  await page.goto(path);
  await expect(page.locator('.personal-edition .month-strip')).toBeVisible({ timeout: 30000 });
}

test('신년운세 첫 요약에서 분야 최고점인 달의 개인 풀이로 바로 이어진다', async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await openYear(page);
  const preview = page.locator('#reading-summary .annual-takeaway ' + link);
  // 이 생일의 총운 최고점은 8월, 건강운 최고점은 5월이다.
  await expect(page.locator('.personal-edition [data-month="8"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toContainText('5월 건강운 풀이 무료로 보기');
  await expect(preview).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#reading-summary')).not.toContainText('990원');
  await expect.poll(() => page.evaluate(() => window.previewEvents.filter(([name, params]) =>
    name === 'premium_route_view' && params.content_group === '/year/2027/|annual_preview|book').length)).toBe(1);
  await preview.press('Enter');
  await expect(page).toHaveURL(baseURL + '/shop/bundle/#book-contents');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
  const sample = page.locator('.edition-preview');
  await expect(sample.locator('.sample-caption')).toContainText('가람 · 무료 운세책 미리보기 · 건강운');
  await expect(sample.locator('[data-month="5"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(sample.locator('[data-full-months] h4')).toHaveText('5월 건강운');
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  expect(await page.evaluate(() => JSON.stringify(window.previewEvents))).not.toMatch(/가람|1990|06-20/);
  await page.goBack();
  await expect(preview).toBeFocused({ timeout: 30000 });
});

test('구매 보관함과 판매 연도, 언어에 맞춰 첫 요약의 견본을 표시한다', async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await openYear(page, '/year/2026/');
  await expect(page.locator(link)).toHaveCount(0);
  await openYear(page, '/en/year/2027/');
  await expect(page.locator(link)).toHaveCount(0);
  await page.evaluate(key => localStorage.setItem(key, '[2027]'), POPUP_KEYS.bought);
  await openYear(page);
  await expect(page.locator(link)).toHaveAttribute('href', '/shop/orders/');
});

test('판매하지 않거나 출생 연령이 맞지 않으면 첫 견본을 제안하지 않는다', async ({ context, baseURL }) => {
  for (const [paid, y] of [[true, 2012], [true, 1929], [false, 1990]]) {
    const page = await context.newPage();
    await setup(page, baseURL, paid, { ...birth, y });
    await openYear(page);
    await expect(page.locator('.applied-profile')).toContainText(String(y));
    await expect(page.locator('#tool')).toHaveAttribute('data-annual-tier', paid ? 'locked' : 'full');
    await expect(page.locator(link)).toHaveCount(0);
    await page.close();
  }
});
