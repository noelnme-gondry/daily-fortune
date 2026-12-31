import { completeProfile } from './helpers/profile.js';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', (route) => route.abort());
});

test('상단 메뉴를 가로·세로로 이동해 내일 운세를 열고 키보드로 닫는다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const groups = page.locator('.nav-group');
  const menu = groups.first();
  const toggle = menu.locator('.nav-toggle');
  await expect(toggle).toBeVisible();
  for (const group of await groups.all()) {
    await group.locator('.nav-main').hover();
    await expect(group.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-links:visible')).toHaveCount(1);
  }
  await menu.locator('.nav-main').hover();
  const tomorrow = menu.getByRole('link', { name: '내일의 운세', exact: true });
  const box = await tomorrow.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await tomorrow.click();
  await expect(page).toHaveURL(/\/tomorrow\/$/);
  await page.mouse.move(0, 0);
  await expect(toggle).toBeVisible();
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(menu.locator('.nav-links a').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test.describe('터치 메뉴', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 760 } });
  test('영문 하위 링크가 화면 안에 열리고 탭으로 이동한다', async ({ page }) => {
    await page.goto('/en/today/');
    // 좁은 화면은 한 줄 헤더라 분류 메뉴 대신 전체 메뉴 창에서 고른다.
    await page.locator('button[data-dialog="site-menu"]').tap();
    const link = page.locator('#site-menu a[href="/en/tti/compatibility/"]');
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.tap();
    await expect(page).toHaveURL(/\/en\/tti\/compatibility\/$/);
  });
});

test('모바일 결과의 중복 운세 메뉴를 숨기고 상단 메뉴로 이동한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('#result .chart-card')).toBeAttached();
  await expect(page.getByRole('navigation', { name: '다른 운세 보기', includeHidden: true })).toBeHidden();
  await expect(page.locator('#reading-summary')).toBeFocused();
  await expect(page.locator('#reading-summary [data-result-heading]')).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 1700));
  await expect.poll(() => page.locator('.site-head').evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.scrollTo(0, 1550));
  await expect.poll(() => page.locator('.site-head').evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  await page.locator('button[data-dialog="site-menu"]').click();
  await page.getByRole('navigation', { name: '전체 메뉴', exact: true }).getByRole('link', { name: '내일의 운세', exact: true }).click();
  await expect(page).toHaveURL(/\/tomorrow\/$/);
  await expect(page.locator('#result .chart-card')).toBeAttached();
});

for (const width of [320, 768]) {
  test(`${width}px에서 로고와 주요 메뉴가 스크롤 방향에 따라 나타나고 숨는다`, async ({ page }) => {
    if (width === 320) await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/today/');
    const header = page.locator('.site-head');
    await expect(header).toHaveAttribute('data-scroll-header', '');
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(header).toHaveClass(/is-hidden/);
    await page.evaluate(() => window.scrollTo(0, 780));
    await expect.poll(() => header.evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
    await expect(page.locator('.brand')).toBeInViewport({ ratio: 1 });
    // 좁은 화면의 헤더는 한 줄(로고·저장한 사람·메뉴)이고 분류 메뉴는 전체 메뉴 창에 있다.
    const nav = width < 760 ? '.all-menu-button' : '.gnav';
    const navFocus = width < 760 ? '.all-menu-button' : '.gnav a';
    await expect(page.locator(nav)).toBeInViewport({ ratio: 1 });
    if (width < 760) await expect(page.locator('.gnav')).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(() => window.scrollTo(0, 950));
    await expect(header).toHaveClass(/is-hidden/);
    await page.locator(navFocus).first().focus();
    await expect(page.locator(navFocus).first()).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(header).not.toHaveClass(/is-hidden/);
    await expect(page.locator('.brand')).toBeInViewport({ ratio: 1 });
  });
}

test('데스크톱 메뉴는 기존 위치를 유지하고 모바일 전환 상태가 남지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(page.locator('.site-head')).toHaveClass(/is-hidden/);
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.locator('.site-head')).not.toHaveAttribute('data-scroll-header', '');
  expect(await page.locator('.site-head').evaluate((el) => window.getComputedStyle(el).position)).toBe('static');
  await completeProfile(page);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('#result .chart-card')).toBeAttached();
  await expect(page.getByRole('navigation', { name: '다른 운세 보기', includeHidden: true })).toBeHidden();
});

// main.js가 늦게 와도 먼저 보이는 버튼을 누를 수 있어야 한다.
async function openBeforeScript(page, path) {
  let release;
  const held = new Promise(done => { release = done; });
  await page.route('**/src/client/main.js*', async route => { await held; await route.continue(); });
  await page.goto(path, { waitUntil: 'commit' });
  await page.locator('footer').waitFor({ state: 'attached' });
  return async () => {
    release();
    // 클릭 처리는 모듈이 모두 도착한 뒤 확인한다. 다운로드 시간은 동작 대기에 포함하지 않는다.
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => !('takeEarlyClicks' in window));
  };
}

for (const path of ['/shop/', '/en/today/']) {
  test(`${path} 스크립트가 도착하기 전에도 전체 메뉴를 열고 닫고 화면 밝기를 고른다`, async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 390, height: 844 });
    const release = await openBeforeScript(page, path);
    const open = page.locator('button[data-dialog="site-menu"]');
    const menu = page.locator('#site-menu');
    await open.click();
    await expect(menu).toBeVisible();
    await menu.locator('[data-close-dialog]').click();
    await expect(menu).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await menu.locator('[data-set-theme=dark]').click();
    await release();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(menu).toBeVisible();
    // 넘겨받은 뒤에는 클릭 한 번이 한 번만 처리된다.
    expect(await page.evaluate(() => 'takeEarlyClicks' in window)).toBe(false);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await expect(menu).toBeVisible();
    await menu.locator('[data-close-dialog]').click();
    await expect(menu).toBeHidden();
  });
}

test('스크립트가 도착하기 전에 누른 저장한 사람은 준비된 뒤 열리고, 다른 곳을 누르면 열리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  test.setTimeout(60000);
  const people = page.locator('.site-head [data-manage-profiles]:visible').first();
  const dialog = page.locator('#profile-manager');
  let release = await openBeforeScript(page, '/today/');
  await people.click();
  await expect(dialog).toBeHidden();
  await release();
  await expect(dialog).toBeVisible({ timeout: 30000 });

  await page.unroute('**/src/client/main.js*');
  release = await openBeforeScript(page, '/month/');
  await people.click();
  await page.locator('h1').first().click();
  await release();
  await expect.poll(() => page.evaluate(() => 'takeEarlyClicks' in window)).toBe(false);
  await expect(dialog).toBeHidden();
});
