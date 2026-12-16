import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(() => {
    window.hits = [];
    window.gtag = (op, name, params) => { if (op === 'event') window.hits.push([name, params]); };
  });
});
const hits = (page, event) => page.evaluate(name => window.hits.filter(([e]) => e === name).map(([,p]) => p.content_group), event);

test('모바일 운세책 메뉴에서 상점 진입만 집계하고 상품 이동, 갱신은 제외한다', async ({ page }) => {
  await page.goto('/today/?name=private#ignored');
  const link = page.locator('.m-bottom [data-premium-menu]');
  await expect(link).toBeVisible();
  await link.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page,'premium_route_view')).toContain('/today/|bottom|shop');
  await link.click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/today/|bottom|shop']);
  await page.locator('[data-commerce-item="bundle"] [data-commerce-select]').click();
  await expect(page).toHaveURL(/shop\/bundle\//);
  await expect(page.locator('[data-fortune-product]')).toBeVisible();
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
  await page.reload();
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
});

test('홈 배너는 상점 바로가기와 구분하며 새로고침, 재진입으로 부풀리지 않는다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.m-banner').click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/|banner|book']);
  await page.goto('/');
  await page.locator('.m-link[href="/shop/"]').click();
  await expect(page).toHaveURL(/\/shop\/$/);
  await expect.poll(() => hits(page,'view_shop')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
});

test('직접 도달과 저장 거부는 내부 클릭으로 간주하지 않는다', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw Error('blocked'); } }));
  await page.goto('/shop/bundle/');
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
  await page.goto('/');
  await page.locator('.m-banner').click();
  await expect(page).toHaveURL(/\/shop\/bundle\/$/);
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
});

test('전체 메뉴에서 궁합을 열면 메뉴와 푸터를 따로 센다', async ({ page }) => {
  await page.goto('/today/');
  await page.locator('.all-menu-button').click();
  const match = page.locator('.site-menu a[href="/compatibility/"]').first();
  await match.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page,'premium_route_view')).toContain('/today/|menu|match');
  await match.click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/today/|menu|match']);
});

test('영문 홈에서 상점으로 바로 이동하면 상품·개인정보와 구분한다', async ({ page }) => {
  await page.goto('/en/?name=private');
  await page.locator('.m-link[href="/en/shop/"]').click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/en/|all|shop']);
});
