import { expect, test } from '@playwright/test';
import { createSite } from '../../src/site/render.js';
import { POPUP_KEYS, HIDE_MS } from '../../src/domain/book-popup.js';

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 664 } });
const home = '[data-book-popup="home"]', mini = '[data-book-popup="zodiac"]';
const zodiac = '/tti/today/horse/';

async function setup(context, group = 'popup') {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(([key, group]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, group);
    window.hits = []; window.user = {};
    window.gtag = (op, name, params) => {
      if (op === 'event') window.hits.push([name, params]);
      if (op === 'set' && name === 'user_properties') Object.assign(window.user, params);
    };
  }, [POPUP_KEYS.group, group]);
}
const hits = (page, event) => page.evaluate(name => window.hits.filter(([e]) => e === name).map(([, p]) => p), event);
const readTo = (page, selector = '[data-zodiac-read-end], [data-book-read-end]') =>
  page.locator(selector).first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
const ready = page => expect(page.locator('[data-active-reader]')).toBeAttached();

test('홈 팝업은 첫 화면 안에 다 들어오고, 구매 버튼은 주문서로 이어지며 클릭이 집계된다', async ({ page, context }) => {
  await setup(context);
  await page.goto('/?name=private');
  const popup = page.locator(home);
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('heading')).toHaveText(/2027년 신년운세\s*\+ 평생 사주 \+ 토정비결/);
  await popup.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  const fit = await popup.evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, scroll: el.scrollHeight - el.clientHeight }; });
  expect(fit.top).toBeGreaterThanOrEqual(0);
  expect(fit.bottom).toBeLessThanOrEqual(664);
  expect(fit.scroll).toBeLessThanOrEqual(1);
  await expect.poll(() => hits(page, 'view_promotion')).toMatchObject([{ promotion_id: 'book_2027_home', creative_slot: 'home', items: [{ item_id: 'bundle', price: 990 }] }]);
  expect(await hits(page, 'popup_eligible')).toMatchObject([{ popup_id: 'home', popup_group: 'popup' }]);
  expect(await page.evaluate(() => window.user)).toEqual({ popup_group: 'popup' });
  expect(JSON.stringify(await page.evaluate(() => window.hits))).not.toContain('private');
  await page.evaluate(() => window.addEventListener('pagehide', () => sessionStorage.setItem('test:hits', JSON.stringify(window.hits))));
  await popup.locator('[data-popup-buy]').click();
  await expect(page).toHaveURL(/\/shop\/bundle\/#report-start$/);
  await expect(page.locator('#purchase-form')).toBeInViewport();
  const before = await page.evaluate(() => JSON.parse(sessionStorage.getItem('test:hits')).map(([n, p]) => [n, p.content_group]));
  expect(before.filter(([n]) => n === 'select_promotion')).toHaveLength(1);
  expect(before).toContainEqual(['premium_route_click', '/|popup|book']);
  await expect.poll(async () => (await hits(page, 'premium_entry')).map(p => p.content_group)).toEqual(['/|popup|book']);
  expect(await page.evaluate(() => window.user)).toEqual({ popup_group: 'popup' });
  // 주문서에서 뒤로 돌아와도 다시 가리지 않는다.
  await page.goBack();
  await ready(page);
  await page.waitForTimeout(1500);
  await expect(page.locator(home)).toBeHidden();
});

test('닫기는 이번 방문에만, 하루 동안 보지 않기는 24시간 동안 두 팝업을 모두 막는다', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 } });
  await setup(context);
  const first = await context.newPage();
  await first.goto('/');
  await first.locator(home).getByRole('button', { name: '닫기' }).click();
  await expect(first.locator(home)).toBeHidden();
  await expect.poll(() => hits(first, 'popup_close')).toMatchObject([{ popup_id: 'home', popup_action: 'close' }]);
  await first.reload();
  await first.waitForTimeout(1500);
  await expect(first.locator(home)).toBeHidden();
  // 새 방문에서는 다시 보인다.
  const second = await context.newPage();
  await second.goto('/');
  await second.locator(home).getByRole('button', { name: '하루 동안 보지 않기' }).click();
  await expect.poll(() => hits(second, 'popup_close')).toMatchObject([{ popup_action: 'hide_day' }]);
  const third = await context.newPage();
  await third.goto('/');
  await third.waitForTimeout(1500);
  await expect(third.locator(home)).toBeHidden();
  expect(await hits(third, 'popup_eligible')).toEqual([]);
  await third.goto(zodiac);
  await readTo(third);
  await third.waitForTimeout(500);
  await expect(third.locator(mini)).toBeHidden();
  await third.evaluate(([key, ms]) => localStorage.setItem(key, String(Date.now() - 1 + 0 * ms)), [POPUP_KEYS.until, HIDE_MS]);
  const fourth = await context.newPage();
  await fourth.goto('/');
  await expect(fourth.locator(home)).toBeVisible();
  await fourth.keyboard.press('Escape');
  await expect(fourth.locator(home)).toBeHidden();
  await expect.poll(() => hits(fourth, 'popup_close')).toMatchObject([{ popup_action: 'outside' }]);
  await context.close();
});

test('비교군·구매자·저장 차단·영문·해시 진입에는 띄우지 않는다', async ({ browser, baseURL }) => {
  const cases = [
    ['비교군', '/', 'control', null],
    ['구매자', '/', 'popup', key => localStorage.setItem(key, '1')],
    ['이전 구매 기록', '/', 'popup', () => localStorage.setItem('myod:purchase:fortune_old', 'sent')],
    ['영문', '/en/', 'popup', null],
    ['해시', '/#tool', 'popup', null],
    ['저장 차단', '/', 'popup', () => { window.Storage.prototype.setItem = () => { throw Error('blocked'); }; }],
  ];
  for (const [name, path, group, script] of cases) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 } });
    await setup(context, group);
    if (script) await context.addInitScript(script, POPUP_KEYS.bought);
    const page = await context.newPage();
    await page.goto(path);
    await page.waitForTimeout(1500);
    expect(await page.locator('dialog[open]').count(), name).toBe(0);
    expect((await hits(page, 'popup_eligible')).length, name).toBe(name === '비교군' ? 1 : 0);
    expect(await hits(page, 'view_promotion'), name).toEqual([]);
    await context.close();
  }
});

test('띠별 카드는 본문을 다 읽은 뒤에만 뜨고 개인 운세 버튼을 가리지 않는다', async ({ page, context }) => {
  await setup(context);
  await page.goto(zodiac);
  await ready(page);
  await page.waitForTimeout(800);
  await expect(page.locator(mini)).toBeHidden();
  await readTo(page);
  await expect(page.locator(mini)).toBeVisible();
  await expect.poll(() => hits(page, 'view_promotion')).toMatchObject([{ promotion_id: 'book_2027_zodiac', creative_slot: 'zodiac' }]);
  await page.locator('[data-zodiac-handoff]').first().evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().bottom - window.innerHeight + 90, behavior: 'instant' }));
  await expect(page.locator(mini)).toHaveCSS('visibility', 'hidden');
  await readTo(page);
  await expect(page.locator(mini)).toHaveCSS('visibility', 'visible');
  await page.locator(mini).getByRole('button', { name: '닫기' }).click();
  await expect(page.locator(mini)).toBeHidden();
  expect(await hits(page, 'popup_close')).toMatchObject([{ popup_id: 'zodiac', popup_action: 'close' }]);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--book-mini-inset'))).toBe('');
});

test('띠별 화면 안에서 이동하면 접었다가 새 본문 끝에서 다시 보이고 주문서로 이어진다', async ({ page, context }) => {
  await setup(context);
  await page.goto('/tti/2027/');
  await ready(page);
  await readTo(page);
  await expect(page.locator(mini)).toBeVisible();
  await page.locator('.tti-nav a[href="/tti/today/"]').click();
  await expect(page).toHaveURL(/\/tti\/today\/$/);
  await expect(page.locator('h1')).toContainText('오늘');
  // 이전 카드가 접힌 동안 스크롤·리사이즈가 일어나도 빈 카드 높이를 하단 여백으로 잡지 않는다.
  const inset = await page.evaluate(async () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    window.dispatchEvent(new window.Event('resize'));
    await new Promise(done => window.requestAnimationFrame(() => window.requestAnimationFrame(done)));
    return document.documentElement.style.getPropertyValue('--book-mini-inset');
  });
  await expect(page.locator(mini)).toBeHidden();
  expect(inset).toBe('');
  await readTo(page);
  await expect(page.locator(mini)).toBeVisible();
  expect(await hits(page, 'view_promotion')).toHaveLength(1);
  await page.locator(mini).locator('[data-popup-buy]').click();
  await expect(page).toHaveURL(/\/shop\/bundle\/#report-start$/);
  await expect.poll(async () => (await hits(page, 'premium_entry')).map(p => p.content_group)).toEqual(['/tti/today/|popup_mini|book']);
});

for (const [width, height] of [[320, 568], [360, 740], [768, 1024], [844, 390], [1280, 800]]) {
  test(`${width}×${height} 화면에서 닫기와 구매 버튼을 모두 누를 수 있다`, async ({ page, context }) => {
    await setup(context);
    await page.setViewportSize({ width, height });
    await page.goto('/?popup=show');
    const popup = page.locator(home);
    await expect(popup).toBeVisible();
    await popup.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    await expect(popup.locator('[data-popup-close]')).toBeInViewport({ ratio: 1 });
    await expect(popup.locator('[data-popup-buy]')).toBeInViewport({ ratio: 1 });
    expect(await popup.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    // 확인용 주소는 통계에 넣지 않는다.
    expect(await page.evaluate(() => window.hits.filter(([n]) => /promotion|^popup/.test(n)).length)).toBe(0);
  });
}

test('검수용 포스터는 실제 노출·클릭·도착과 숨김 기록에 영향을 주지 않는다', async ({ page, context }) => {
  await setup(context, 'control');
  await page.goto('/?popup=show');
  await page.locator('[data-popup-day]').click();
  expect(await page.evaluate(key => localStorage.getItem(key), POPUP_KEYS.until)).toBeNull();
  await page.reload();
  const buy = page.locator('[data-popup-buy]');
  await buy.evaluate(el => el.addEventListener('click', e => e.preventDefault(), { once: true }));
  await buy.click();
  expect(await page.evaluate(() => window.hits.filter(([n]) => /promotion|^popup|^premium_route|^select_item|^view_item_list/.test(n)))).toEqual([]);
  await buy.click();
  await expect.poll(() => hits(page, 'view_bundle')).toHaveLength(1);
  for (const name of ['premium_entry', 'premium_arrival']) expect(await hits(page, name)).toEqual([]);
  await page.goto('/');
  await page.locator('.m-banner').click();
  await expect.poll(() => hits(page, 'premium_entry')).toMatchObject([{ content_group: '/|banner|book' }]);
});

test('1월 일반 강화판 홈은 포스터 대신 배너를 구분해 기록한다', async ({ page, context, baseURL }) => {
  await setup(context);
  const env = process.env;
  let html;
  try {
    process.env = { ...env, FORTUNE_QUESTION_PRODUCTS: '1', FORTUNE_PAID_READINGS: '1', ADSENSE_CLIENT: 'off' };
    html = createSite({ site: baseURL, now: Date.parse('2027-01-15T03:00:00Z'), assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } }).render('/');
  } finally { process.env = env; }
  await page.route(url => url.origin === baseURL && url.pathname === '/', route => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('/');
  await expect(page.locator('body[data-questions]')).toBeAttached();
  const banner = page.locator('.m-banner');
  await expect(banner).toBeVisible();
  await banner.scrollIntoViewIfNeeded();
  const campaign = { promotion_id: 'book_2027_banner', creative_slot: 'banner', item_list_id: 'home_reports' };
  await expect.poll(() => hits(page, 'view_item_list')).toContainEqual(expect.objectContaining(campaign));
  await banner.evaluate(el => el.addEventListener('click', e => e.preventDefault(), { once: true }));
  await banner.click();
  expect(await hits(page, 'select_item')).toMatchObject([campaign]);
  for (const name of ['popup_eligible', 'view_promotion']) expect(await hits(page, name)).toEqual([]);
  expect(await page.evaluate(key => sessionStorage.getItem(key + 'home'), POPUP_KEYS.seen)).toBeNull();
  await expect(page.locator(home)).toBeHidden();
});

test('같은 해 운세책 주문은 보관함으로 연결하고 취소 시 구매 링크를 복원한다', async ({ page, context }) => {
  await setup(context, 'control');
  const banner = page.locator('.m-banner');
  let orders = [{ id: 'old', status: 'PAID', title: '운세책', productId: 'bundle', targetYear: 2026, amount: 990 },
    { id: 'other', status: 'PAID', title: '궁합', productId: 'compatibility', targetYear: 2027, amount: 990 }];
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: orders }));
  const library = async () => {
    await page.goto('/shop/orders/');
    await expect(page.locator('.purchase-order')).toHaveCount(orders.length);
    await page.goto('/');
    await ready(page);
  };
  await library();
  await expect(banner).toHaveAttribute('data-commerce-select', '');
  orders.push({ id: 'current', status: 'PAID', title: '운세책과 강화판', productId: 'bundle_money', targetYear: 2027, amount: 1490 });
  await library();
  await expect(banner).toHaveAttribute('href', '/shop/orders/');
  await expect(banner).toContainText('구매 보관함');
  await expect(banner).not.toContainText('990원');
  await banner.scrollIntoViewIfNeeded();
  expect(await hits(page, 'view_item_list')).not.toContainEqual(expect.objectContaining({ creative_slot: 'banner' }));
  orders = orders.map(o => ({ ...o, status: 'CANCELLED' }));
  await banner.click();
  await expect(page).toHaveURL(/\/shop\/orders\/$/);
  await expect(page.locator('.purchase-order')).toHaveCount(orders.length);
  await page.goto('/');
  await ready(page);
  await expect(banner).toHaveAttribute('data-commerce-select', '');
});

test('확인된 다른 상품이나 지난 연도 구매는 올해 운세책 팝업 대상에서 빼지 않는다', async ({ page, context }) => {
  await setup(context);
  await page.addInitScript(key => {
    localStorage.setItem('myod:purchase:fortune_old', 'sent');
    localStorage.setItem(key, '[2026]');
  }, POPUP_KEYS.bought);
  await page.goto('/');
  await expect(page.locator(home)).toBeVisible();
  await page.locator('[data-popup-day]').click();
  await page.goto(zodiac);
  await readTo(page);
  await expect(page.locator(mini)).toBeHidden();
  expect(await hits(page, 'popup_eligible')).toEqual([]);
});
