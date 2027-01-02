import { test, expect } from '@playwright/test';
import { bundleYear } from '../../src/domain/book-edition.js';
import { todayKST } from '../../src/engine/core.js';

// Ctrl/⌘ 클릭으로 실제 백그라운드 탭을 여는 유입 검사는 Chromium의 전체 탭 수명주기를 사용한다.
test.use({ channel: 'chromium', storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(() => {
    window.hits = [];
    window.gtag = (op, name, params) => { if (op === 'event') window.hits.push([name, params]); };
  });
});
const hits = (page, event) => page.evaluate(name => window.hits.filter(([e]) => e === name).map(([,p]) => p.content_group), event);

const arrivals = page => page.evaluate(() => window.hits.filter(([name]) => name === 'premium_arrival').map(([,params]) => params));

test('모바일 운세책 메뉴에서 상점 진입만 집계하고 상품 이동, 갱신은 제외한다', async ({ page }) => {
  await page.goto('/today/?name=private#ignored');
  const link = page.locator('.m-bottom [data-premium-menu]');
  await expect(link).toBeVisible();
  await link.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page,'premium_nav_view')).toContain('/today/|bottom|shop');
  expect(await hits(page,'premium_route_view')).not.toContain('/today/|bottom|shop');
  await link.click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/today/|bottom|shop']);
  await page.locator('[data-commerce-item="bundle"] [data-commerce-select]').click();
  await expect(page).toHaveURL(/shop\/bundle\//);
  await expect(page.locator('[data-fortune-product]')).toBeVisible();
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
  expect(await arrivals(page)).toEqual([]);
  await page.reload();
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
  expect(await arrivals(page)).toEqual([]);
});

test('홈 배너는 상점 바로가기와 구분하며 새로고침, 재진입으로 부풀리지 않는다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.m-banner').click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/|banner|book']);
  expect(await arrivals(page)).toMatchObject([{ arrival_type: 'first', destination: 'book', content_group: '/|banner|book' }]);
  await page.goto('/');
  await page.locator('.m-link[href="/shop/"]').click();
  await expect(page).toHaveURL(/\/shop\/$/);
  await expect.poll(() => hits(page,'view_shop')).toHaveLength(1);
  expect(await arrivals(page)).toMatchObject([{ arrival_type: 'repeat', destination: 'shop' }]);
  expect(await hits(page,'premium_entry')).toEqual([]);
});

test('같은 홈 배너를 다시 눌러도 재진입만 따로 남긴다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.m-banner').click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/|banner|book']);
  await page.goto('/?name=private#ignored');
  await page.locator('.m-banner').click();
  await expect.poll(() => arrivals(page)).toMatchObject([{ arrival_type: 'repeat', destination: 'book', content_group: '/|banner|book' }]);
  expect(await hits(page,'premium_entry')).toEqual([]);
  expect(JSON.stringify(await arrivals(page))).not.toMatch(/private|ignored/);
});

test('직접 도달과 저장 거부는 내부 클릭으로 간주하지 않는다', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw Error('blocked'); } }));
  await page.goto('/shop/bundle/');
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await arrivals(page)).toMatchObject([{ arrival_type: 'direct', destination: 'book' }]);
  expect(await hits(page,'premium_entry')).toEqual([]);
  await page.goto('/');
  await page.locator('.m-banner').click();
  await expect(page).toHaveURL(/\/shop\/bundle\/$/);
  await expect.poll(() => hits(page,'view_bundle')).toHaveLength(1);
  expect(await hits(page,'premium_entry')).toEqual([]);
  expect(await arrivals(page)).toMatchObject([{ arrival_type: 'unattributed', destination: 'book' }]);
  expect((await arrivals(page))[0]).not.toHaveProperty('content_group');
});

test('새 탭의 상품 도착은 출발 버튼에 귀속하거나 원래 탭의 최초 도착으로 세지 않는다', async ({ page, context }) => {
  await page.goto('/?name=private');
  const banner = page.locator('.m-banner');
  await page.evaluate(() => document.fonts.ready);
  await banner.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page, 'premium_route_view')).toContain('/|banner|book');
  const [other] = await Promise.all([context.waitForEvent('page'), banner.click({ modifiers: ['ControlOrMeta'] })]);
  // 백그라운드 탭의 로드 이벤트에 의존하지 않고 도착 경로와 실제 상품을 확인한다.
  await other.bringToFront();
  await expect.poll(() => new URL(other.url()).pathname).toMatch(/^\/(?:en\/)?shop\/bundle\/$/);
  await expect(other.locator('[data-fortune-product="bundle"], [data-sale-product="bundle"]')).toBeVisible();
  await expect.poll(() => arrivals(other)).toMatchObject([{ arrival_type: 'unattributed', destination: 'book' }]);
  expect((await arrivals(other))[0]).not.toHaveProperty('content_group');
  expect(await hits(other,'premium_entry')).toEqual([]);
  expect(await page.evaluate(() => window.hits.find(([name]) => name === 'premium_route_click')[1].link_open)).toBe('separate');
  await other.close();
  await page.bringToFront();
  await banner.click();
  await expect(page.locator('[data-fortune-product="bundle"]')).toBeVisible();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/|banner|book']);
});

test('전체 메뉴에서 궁합을 열면 메뉴와 푸터를 따로 센다', async ({ page }) => {
  await page.goto('/today/');
  await page.locator('.all-menu-button').click();
  const match = page.locator('.site-menu a[href="/compatibility/"]').first();
  await match.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page,'premium_nav_view')).toContain('/today/|menu|match');
  expect(await hits(page,'premium_route_view')).not.toContain('/today/|menu|match');
  await match.click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/today/|menu|match']);
});

test('영문 홈에서 상점으로 바로 이동하면 상품·개인정보와 구분한다', async ({ page }) => {
  await page.goto('/en/?name=private');
  await page.locator('.m-link[href="/en/shop/"]').click();
  await expect.poll(() => hits(page,'premium_entry')).toEqual(['/en/|all|shop']);
});

test('오늘 마지막 월별 풀이와 상품 버튼을 구분하고 실제 첫 도착까지 위치를 유지한다', async ({ page }) => {
  const group = '/today/|reading_end_month|book';
  await page.goto('/today/?name=private#reading-money');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="M"]').check();
  await page.locator('#tool-form [type=submit]').click();
  const offer = page.locator('.seven-readings + [data-reading-offer="money"]');
  await expect(offer).toHaveCount(1);
  expect(await hits(page, 'premium_month_view')).toEqual([]);
  const link = offer.locator('[data-all-chapters]');
  await offer.locator('[data-month-reading]').scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page, 'premium_month_view')).toEqual([group]);
  await link.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page, 'premium_route_view')).toContain(group);
  await page.locator('#reading-summary').scrollIntoViewIfNeeded();
  await link.scrollIntoViewIfNeeded();
  await link.evaluate(el => el.addEventListener('click', event => event.preventDefault(), { once:true }));
  await link.click();
  expect(await hits(page, 'premium_route_click')).toEqual([group]);
  expect(await page.evaluate(() => window.hits.find(([name]) => name === 'premium_route_click')[1].book_action)).toBe('contents');
  expect(await hits(page, 'premium_preview')).toEqual([]);
  expect(await hits(page, 'premium_month_view')).toEqual([group]);
  await offer.locator(':scope > [data-compare]').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(g => window.hits.filter(([e,p]) => e === 'premium_route_view' && p.content_group === g)
    .map(([,p]) => p.book_action).sort(), group)).toEqual(['compare','contents']);
  const commerce = await page.evaluate(() => window.hits.filter(([e]) => ['view_item_list', 'select_item'].includes(e)));
  expect(commerce.map(([e,p]) => [e,p.item_list_id,p.reading_area])).toEqual([
    ['view_item_list','reading_footer','money'], ['select_item','reading_footer','money'],
  ]);
  await expect(offer.locator(':scope > [data-compare] + .m-month-next')).toContainText('열두 달의 금전운 점수');
  await expect(link).toHaveText(/^[0-9]{4}년 운세책 목차 보기 →$/);
  await link.press('Enter');
  await expect(page).toHaveURL('/shop/bundle/#book-contents');
  await expect.poll(() => hits(page, 'premium_entry')).toEqual([group]);
  await expect(page.locator('#book-contents')).toBeInViewport();
  const chapter = page.locator('[data-book-chapter="year"]');
  await expect(chapter).toHaveClass(/book-from-today/);
  await expect(chapter).toContainText('금전운 등 일곱 분야');
  await chapter.click();
  await expect(page.locator('[data-sample-passage]:visible')).toHaveAttribute('data-sample-passage', 'annual-money');
  await page.reload();
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await expect(chapter).not.toHaveClass(/book-from-today/);
  expect(await hits(page, 'premium_entry')).toEqual([]);
  await page.goBack();
  await expect(offer).toBeInViewport();
});

for (const width of [320, 390, 1440]) test(`운세책 주문 안내 · ${width}px에서 열람·보관·동의와 1회 결제를 확인한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.route('**/api/commerce/config', route => route.fulfill({ json: { enabled: true, methods: ['card'], mode: 'sandbox' } }));
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('.book-from-today')).toHaveCount(0);
  await expect(page.locator('.book-full-example summary')).toHaveText('출생 정보로 계산한 운세책 전체 보기');
  await page.getByRole('link', { name: '주문서 작성하기 · 990원' }).click();
  await page.locator('#a-name').fill('하늘');
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="M"]').check();
  await page.locator('[data-purchase-submit]').click();
  const review = page.locator('[data-purchase-review]');
  await expect(review.locator('.m-payment-price')).toHaveText('PDF · 990원 1회 결제');
  await expect(review.locator('.book-delivery')).toContainText('이 브라우저의 구매 보관함');
  await expect(review.locator('a[href="/privacy/#fortune-purchase"]')).toBeVisible();
  await expect(review.locator('[data-purchase-pay]')).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(await hits(page, 'payment_attempt')).toHaveLength(0);
});

for (const key of ['move', 'health', 'study', 'social', 'career', 'money', 'love']) {
  test('오늘부터 3부 두 달 비교까지 같은 분야 · ' + key, async ({ page }) => {
    await page.goto('/today/#reading-' + key);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    await page.locator('#a-y').fill('1990');
    await page.locator('#a-m').selectOption('5');
    await page.locator('#a-d').selectOption('17');
    await page.locator('[name="a-gender"][value="M"]').check();
    await page.locator('#tool-form [type=submit]').click();
    await page.locator('[data-reading-offer="' + key + '"] [data-compare]').click();
    const year = page.locator('[data-book-chapter="year"]');
    await expect(year).toHaveClass(/book-from-today/);
    await expect(year).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => page.evaluate(() => window.hits.find(([name]) => name === 'premium_entry')?.[1].book_action)).toBe('compare');
    const panel = page.locator('[data-sample-passage]:visible');
    expect(await panel.getAttribute('data-sample-passage')).toBe('annual-' + key);
    await expect(panel.locator('.sample-caption')).toContainText('운세책 미리보기');
    await expect(page.locator('[data-book-field]')).toHaveCount(7);
    await expect(panel.locator('.edition-preview .strip-bars button')).toHaveCount(12);
    await expect(panel.locator('.sample-pair section')).toHaveCount(2);
    await expect.poll(() => page.evaluate(() => window.hits.find(([name]) => name === 'product_sample_view')?.[1].sample_open)).toBe('comparison');
    expect(await hits(page, 'product_sample_read')).toHaveLength(0);
    await panel.getByText(/^\d+월 풀이 전문 읽기$/).click();
    await expect.poll(() => hits(page, 'product_sample_read')).toHaveLength(1);
    await expect(panel.locator('.sample-original p:visible')).toHaveCount(1);
    await expect(page.locator('[data-book-field][aria-pressed="true"]')).toHaveAttribute('data-book-field', 'annual-' + key);
    await expect.poll(() => hits(page, 'product_sample_view')).toHaveLength(1);
  });
}

test('선택한 분야의 최고점으로 이동하고 돌아와도 결제 클릭 없이 선택 분야가 바뀐다', async ({ page }) => {
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="M"]').check();
  await page.locator('#tool-form [type=submit]').click();
  const jump = page.locator('.seven-readings .m-month-jump');
  const offer = page.locator('#month-offer');
  await expect(jump).toHaveCount(1);
  await jump.scrollIntoViewIfNeeded();
  await expect.poll(() => hits(page, 'premium_month_jump_view')).toHaveLength(1);
  await jump.press('Enter');
  await expect(offer).toBeFocused();
  await expect(offer.locator('[data-month-reading]')).toBeInViewport();
  expect(await hits(page, 'premium_month_jump')).toHaveLength(1);
  expect(await hits(page, 'premium_route_click')).toHaveLength(0);
  await offer.getByRole('button', { name: /이어 읽기/ }).press('Enter');
  await expect(jump).toBeFocused();
  await page.locator('.seven-picks a[href="#reading-study"]').click();
  await expect(jump).toContainText('학업·문서운');
  await expect(offer).toHaveAttribute('data-reading-offer', 'study');
  await jump.press('Space');
  await expect(offer).toBeFocused();
  await expect.poll(() => hits(page, 'premium_month_view')).toHaveLength(1);
  expect(await hits(page, 'select_item')).toHaveLength(0);
});

for (const mode of ['blocked', 'expired', 'unknown', 'mismatch']) {
  test('분야 전달 실패 시 직장운을 임의로 열지 않고 직접 선택 · ' + mode, async ({ page }) => {
    await page.addInitScript(({ mode, year }) => {
      if (mode === 'blocked') Object.defineProperty(window, 'sessionStorage', { get() { throw Error('blocked'); } });
      else sessionStorage.setItem('myod:book-approach', JSON.stringify({
        from: mode === 'mismatch' ? '/tomorrow/' : '/today/',
        area: mode === 'unknown' ? 'missing' : 'health', compare: true,
        year,
        at: Date.now() - (mode === 'expired' ? 130000 : 0),
      }));
    }, { mode, year: bundleYear(todayKST()) });
    await page.goto('/shop/bundle/#book-contents', { referer: new URL('/today/', test.info().project.use.baseURL).href });
    await expect(page.locator('[data-pick-field]')).toBeVisible();
    await expect(page.locator('[data-book-field]:visible')).toHaveCount(7);
    await expect(page.locator('[data-book-panel]:visible')).toHaveCount(0);
    expect(await hits(page, 'product_sample_view')).toHaveLength(0);
    await page.getByRole('button', { name: '이동운', exact: true }).press('Enter');
    await expect(page.locator('[data-sample-passage="annual-move"]')).toBeVisible();
    await expect(page.locator('[data-book-samples]')).toBeFocused();
  });
}
