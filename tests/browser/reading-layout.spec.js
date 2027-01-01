import { test, expect } from '@playwright/test';
import { DESIGN_KEY } from './helpers/design.js';
import { todayKST } from '../../src/engine/index.js';

test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
});

for (const prefix of ['', '/en']) {
  test(`${prefix || 'ko'} · 본문 너비, 백과 정렬과 가이드 이동, 공유 및 띠별 연간 표`, async ({ page }) => {
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      await page.goto(prefix + '/privacy/');
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(page.locator('#fortune-purchase h3')).toHaveText(prefix ? [
        'Details used for readings', 'Saved date comparisons', 'Payments and orders',
        'Cookies and report access', 'Optional tools and referral channels', 'Delivery, cancellations and refunds',
      ] : [
        '풀이에 사용하는 정보', '이 기기에 저장한 비교', '결제와 주문 기록',
        '쿠키와 구매 보관함', '선택 기능과 방문 경로', '상품 제공과 취소·환불',
      ]);
      const terms = page.locator('#fortune-purchase #order-terms');
      await expect(terms).toBeVisible();
      await expect(terms).toContainText(prefix ? 'Unused credits' : '미사용 선택권');
      await expect(terms).toContainText(prefix ? 'no automatic deletion date' : '자동 삭제 기한');
      await page.goto(prefix + '/saju/');
      const card = page.locator('main > .cards a.link-card').first();
      await expect(card).toBeVisible();
      const [title, text] = await Promise.all([card.locator('b').first().boundingBox(), card.locator(':scope > span').boundingBox()]);
      expect(Math.abs(title.x - text.x)).toBeLessThan(1);
      expect(text.y - title.y - title.height).toBeGreaterThan(2);
      await page.goto(prefix + '/guides/');
      const topics = page.locator('.guide-category-nav a');
      const counts = await topics.locator('.guide-count').allTextContents();
      expect(counts.reduce((sum, n) => sum + parseInt(n, 10), 0)).toBe(await page.locator('main .reading-guide-cards a').count());
      const first = topics.first();
      const id = await first.getAttribute('href');
      await first.press('Enter');
      await expect(page.locator(id + ' h2')).toBeInViewport();
      const buttons = page.locator('[data-share-page] .sbtn:visible');
      await expect(buttons).toHaveCount(4);
      const heights = await buttons.evaluateAll(els => els.map(el => el.getBoundingClientRect().top));
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(2);
      await page.goto(prefix + '/tti/' + todayKST().y + '/');
      const table = page.locator('.zodiac-year-table');
      await expect(table.getByRole('columnheader')).toHaveCount(4);
      await expect(table.getByRole('rowheader')).toHaveCount(12);
      await expect(table.getByRole('link')).toHaveCount(12);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
}
