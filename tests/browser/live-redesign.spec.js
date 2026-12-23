import { test, expect } from '@playwright/test';
import { todayKST } from '../../src/engine/core.js';

test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.route('**/api/commerce/config', route => route.fulfill({
    json: { enabled: true, methods: ['card', 'kakaopay'], mode: 'sandbox' },
  }));
});

async function fits(page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),page.url()).toBeLessThanOrEqual(1);
}
for (const width of [320, 390, 1366]) {
  test(`M.Y.O.D ${width} · 첫 방문부터 시진, 7일과 연간, 목차와 결제수단까지`, async ({page}) => {
    test.setTimeout(60000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({width,height:860});
    await page.goto('/');
    await expect(page.locator('.m-front .m-banner')).toHaveCount(0);
    await expect(page.locator('.m-front')).not.toContainText('무료 · 회원가입 없이 이 기기에서 계산해요');
    await fits(page);
    await page.locator('.m-hero[href*="today"]').first().click();
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true',{timeout:15000});
    await page.fill('#a-y','1993');
    await page.selectOption('#a-m','5');
    await page.selectOption('#a-d','7');
    await page.check('[name=a-gender][value=M]');
    await page.fill('#a-name','하늘');
    await page.check('[name=a-tmode][value=branch]');
    await page.selectOption('#a-branch',{index:3});
    await page.locator('#tool-form [type=submit]').click();
    await expect(page.locator('.recipient')).toContainText('하늘');
    await expect(page.locator('.seven-picks > *')).toHaveCount(8);
    await expect(page.locator('[data-active-reader]')).toContainText('닭띠');
    await fits(page);
    await page.goto('/');
    await expect(page.locator('#result .recipient')).toContainText('하늘');
    await fits(page);
    await page.goto('/tti/today/');
    await expect(page.locator('.sign-grid a')).toHaveCount(12);
    await page.locator('.sign-grid a[href*="rooster"]').click();
    const days = page.locator('.tti-week-list button');
    await expect(days).toHaveCount(7);
    await days.last().click();
    await expect(page.locator('.picked-day')).toContainText(await days.last().locator('.num').innerText());
    await days.first().click();
    await expect(page.locator('.picked-day')).toHaveCount(0);
    await fits(page);
    await page.goto(`/tti/${todayKST().y+1}/rooster/`);
    await page.selectOption('[data-cohort]', '1993');
    await page.locator('.strip-bars [data-month="9"]').click();
    await expect(page.locator('.sign-difference')).toContainText(/9월.*1993년생/);
    await expect(page.locator('[data-monthly-flow] > :visible')).toHaveCount(1);
    await fits(page);
    await page.goto('/guides/fortune-scores/');
    await expect(page.locator('.score-example strong')).toHaveCount(2);
    await page.goto('/shop/bundle/');
    await page.locator('.open-edition').click();
    for (const part of ['nature','life','year','tojeong']) {
      if (part !== 'nature') await page.locator(`[data-book-chapter="${part}"]`).click();
      const sample = page.locator(`[aria-expanded=true] + #book-samples .edition-preview[data-part="${part}"]`);
      await expect(sample).toBeVisible();
      await expect(sample).toContainText('하늘');
      expect(await sample.innerText()).not.toMatch(/undefined|NaN|null/);
      if (part === 'year') await sample.locator('[data-month="12"]').click();
      if (part === 'tojeong') await sample.locator('.lunar-grid button').last().click();
      await fits(page);
    }
    await expect(page.locator('#purchase-quantity')).not.toBeVisible();
    await page.locator('[data-purchase-submit]').click();
    await page.locator('[data-method-choice=kakaopay]:visible').click();
    await expect(page.locator('#purchase-method')).toHaveValue('kakaopay');
    await expect(page.locator('[data-purchase-pay]')).toBeEnabled();
    await fits(page);
    expect(errors).toEqual([]);
  });
}
