import { test, expect } from '@playwright/test';

const background = page => page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);

test('기기가 다크 모드여도 기본은 밝게이고, 메뉴에서 고른 어둡게를 기억한다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/tti/today/');
  const light = await background(page);
  expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f4f1ea');

  await page.locator('button[data-dialog="site-menu"]').click();
  const menu = page.locator('#site-menu');
  await expect(menu.locator('[data-set-theme="light"]')).toHaveAttribute('aria-pressed', 'true');
  await menu.locator('[data-set-theme="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(menu.locator('[data-set-theme="dark"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(menu.locator('[data-set-theme="light"]')).toHaveAttribute('aria-pressed', 'false');
  const dark = await background(page);
  expect(dark).not.toBe(light);

  await page.goto('/en/today/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await background(page)).toBe(dark);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#171614');
  await page.locator('button[data-dialog="site-menu"]').click();
  await expect(page.locator('#site-menu [data-set-theme="dark"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#site-menu [data-set-theme="light"]').click();
  expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('ohaeng:theme'))).toBeNull();

  await page.reload();
  expect(await background(page)).toBe(light);
});
