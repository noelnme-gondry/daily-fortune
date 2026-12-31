import { bundleYear } from '../../src/domain/book-edition.js';
import { bookPromotion } from '../../src/site/book-promotion.js';
import { test, expect } from '@playwright/test';
import { todayKST } from '../../src/engine/core.js';
import { DESIGN_KEY } from './helpers/design.js';

const orderId = 'fortune_00000000-0000-4000-8000-000000000011';

test('운세책 목차는 상품 상세 상단에서 넓으면 한 행, 모바일 목록과 상세에서는 2×2로 정렬된다', async ({ page }) => {
  for (const path of ['/shop/', '/shop/bundle/']) {
    await page.goto(path);
    const compact = path === '/shop/';
    const chapters = page.locator(compact ? '.reading-contents.is-bundle .reading-contents-cell' : '[data-book-chapter]');
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const cells = await chapters.evaluateAll(els => els.map(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height };
      }));
      expect(cells).toHaveLength(4);
      expect(new Set(cells.map(c => c.y)).size).toBe(!compact && width > 760 ? 1 : 2);
      expect(new Set(cells.map(c => c.x)).size).toBe(!compact && width > 760 ? 4 : 2);
      expect(Math.max(...cells.map(c => c.width)) - Math.min(...cells.map(c => c.width))).toBeLessThan(1);
      if (width > 760) expect(new Set(cells.map(c => c.height)).size).toBe(1);
    }
  }
});
const events = (page, name) => page.evaluate(name => window.funnelEvents.filter(e => e[1] === name).map(e => e[2]), name);
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    window.funnelEvents = [];
    window.gtag = (...args) => window.funnelEvents.push(args);
    window.AUTHNICE = { requestPay(p) { p.fnError({ message: 'private provider response' }); } };
  });
  await page.route('**/api/commerce/config', route => route.fulfill({ json: { enabled: true, mode: 'sandbox', methods: ['card'] } }));
});
// /tojeong/·/lifetime/은 무료 맛보기 계산기이므로 운세책 구매는 /shop/bundle/에서 연다.
async function preview(page, product = 'bundle') {
  await page.goto(product === 'annual' ? `/year/${todayKST().y + 1}/premium/` : product === 'compatibility' ? '/compatibility/' : '/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  for (const who of product === 'compatibility' ? ['a', 'b'] : ['a']) {
    const panel = page.locator(`[data-purchase-person="${who}"]`);
    if (await panel.getAttribute('open') === null) await panel.locator('summary').first().click();
    await page.locator(`#${who}-name`).fill('비공개테스트');
    await page.locator(`#${who}-y`).fill('1990');
    await page.locator(`#${who}-m`).selectOption('5');
    await page.locator(`#${who}-d`).selectOption('17');
    await page.locator(`[name="${who}-gender"][value="F"]`).check();
  }
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await page.locator('[data-preview-options] summary').click();
  await page.locator('[data-preview-request]').click();
  await expect(page.locator('[data-preview-summary]')).not.toBeEmpty();
  await expect(page.locator('[data-purchase-review]')).toBeVisible();
}
for (const width of [320, 390, 768, 1440]) test(`${width}px: 콘텐츠의 목차 박스는 관련 상품으로 연결되고 노출·선택을 구분한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  for (const [path, product] of [['/tti/today/rat/', 'bundle'], ['/tti/compatibility/', 'compatibility'], [`/tti/${todayKST().y}/rat/`, 'bundle'], ['/en/saju/ilju/eulchuk/', 'bundle']]) {
    await page.goto(path);
    const card = page.locator('.premium-entry'), link = card.locator('[data-commerce-select]');
    await expect(card).toHaveCount(1);
    await expect(card.locator('li')).toHaveCount(product === 'bundle' ? 4 : 3);
    await expect(link).toHaveAttribute('href', `${path.startsWith('/en/') ? '/en' : ''}/${product === 'bundle' ? 'shop/bundle' : product}/`);
    expect(await events(page, 'view_item_list')).toHaveLength(0);
    await link.scrollIntoViewIfNeeded();
    await expect.poll(() => events(page, 'view_item_list')).toHaveLength(1);
    await page.evaluate(async () => (await import('/src/client/purchase-analytics.js')).initCommerceLists());
    expect(await events(page, 'view_item_list')).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    // Preserve this page's event buffer while inspecting the click payload.
    await link.evaluate(el => el.addEventListener('click', e => e.preventDefault(), { once: true }));
    await link.click();
    expect(await events(page, 'select_item')).toMatchObject([{ item_list_id: 'reading_footer', items: [{ item_id: product, price: 990 }] }]);
    expect(JSON.stringify(await events(page, 'select_item'))).not.toContain('source');
  }
});
test('띠별 SPA 메뉴 이동에서도 추천 상품과 노출의 페이지 경로가 갱신된다', async ({ page }) => {
  await page.goto('/tti/today/rat/');
  await page.locator('.premium-entry [data-commerce-select]').scrollIntoViewIfNeeded();
  await expect.poll(() => events(page, 'view_item_list')).toHaveLength(1);
  await page.locator(`.tti-nav a[href="/tti/${todayKST().y}/"]`).click();
  await expect(page).toHaveURL(url => url.pathname === `/tti/${todayKST().y}/`);
  await expect(page.locator('.premium-entry')).toHaveAttribute('data-commerce-item', 'bundle');
  await page.locator('.premium-entry [data-commerce-select]').scrollIntoViewIfNeeded();
  await expect.poll(() => events(page, 'view_item_list')).toHaveLength(2);
  expect((await events(page, 'view_item_list'))[1].page_path).toBe(`/tti/${todayKST().y}/`);
});
test('모바일 상품 목록은 읽을 크기의 목차와 넓은 구매 버튼을 제공한다', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/shop/');
    for (const card of await page.locator('.fortune-product').all()) {
      const metrics = await card.evaluate(el => {
        const button = el.querySelector('.btn'), s = window.getComputedStyle(el), b = button.getBoundingClientRect();
        return { buttonWidth: b.width, buttonHeight: b.height, contentWidth: el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), size: parseFloat(window.getComputedStyle(el.querySelector('.reading-contents-cell strong')).fontSize) };
      });
      expect(metrics.buttonWidth).toBeCloseTo(metrics.contentWidth, 0);
      expect(metrics.buttonHeight).toBeGreaterThanOrEqual(52);
      expect(metrics.size).toBeGreaterThanOrEqual(16);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await preview(page);
    const pay = page.locator('[data-purchase-pay]');
    expect(await pay.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(52);
    expect(await pay.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
test('개인 무료 결과의 첫 해설과 다음 분야 사이에 운세책 안내를 한 번 제공한다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-reading-offer]')).toHaveCount(0);
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="F"]').check();
  await page.locator('#tool-form [type=submit]').click();
  const offer = page.locator('#reading-career + [data-reading-offer="career"]');
  await expect(offer).toHaveCount(1);
  await expect(page.locator('[data-reading-offer] + #reading-money')).toHaveCount(1);
  await expect(offer).toContainText('990원');
  await expect(offer).toContainText('내 운세책 3부 발췌');
  await expect(page.locator('#reading-summary')).toBeInViewport();
  await offer.getByRole('link').scrollIntoViewIfNeeded();
  await expect.poll(() => events(page, 'view_item_list')).toHaveLength(1);
  expect(await events(page, 'view_item_list')).toMatchObject([{ item_list_id: 'reading_footer', reading_area: 'career' }]);
  expect(await offer.getByRole('link').evaluate(el => el.offsetHeight)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await offer.getByRole('link').evaluate(el => el.addEventListener('click', event => event.preventDefault(), { once: true }));
  await offer.getByRole('link').click();
  expect(await events(page, 'select_item')).toMatchObject([{ item_list_id: 'reading_footer', reading_area: 'career', items: [{ item_id: 'bundle' }] }]);
});
for (const product of ['bundle', 'compatibility', 'annual']) test(`${product}: 미리보기·결제 시도·PG 전달·오류는 별개이고 매출을 만들지 않는다`, async ({ page }) => {
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({ json: { id: orderId, status: 'PENDING', canPay: true } }));
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: { id: orderId, status: 'PENDING' } }));
  await page.route(`**/api/commerce/orders/${orderId}/payment`, route => route.fulfill({ json: { orderId, method: 'card', amount: 990 } }));
  await preview(page, product);
  expect(await events(page, 'view_item')).toHaveLength(1);
  expect(await events(page, `view_${product === 'compatibility' ? product : 'bundle'}`)).toHaveLength(1);
  expect(await events(page, 'checkout_review')).toMatchObject([{ quantity_band: '1', value: 990 }]);
  expect(await events(page, 'begin_checkout')).toHaveLength(1);
  expect(await events(page, 'report_preview_ready')).toHaveLength(1);
  expect(await events(page, 'payment_attempt')).toHaveLength(0);
  expect(await events(page, 'add_payment_info')).toHaveLength(0);
  await page.locator('[data-purchase-pay]').click();
  await expect(page.locator('[data-purchase-error]')).toBeVisible();
  expect(await events(page, 'payment_attempt')).toMatchObject([{ preview_state: 'preview', quantity_band: '1', payment_type: 'card', items: [{ item_id: product === 'compatibility' ? product : 'bundle' }] }]);
  expect(await events(page, 'add_payment_info')).toHaveLength(1);
  expect(await events(page, 'purchase_error')).toMatchObject([{ checkout_stage: 'payment_window', error_code: 'provider_unknown' }]);
  expect(await events(page, 'purchase')).toHaveLength(0);
  expect(JSON.stringify(await page.evaluate(() => window.funnelEvents))).not.toMatch(/비공개테스트|private provider response|1990|fortune_000/);
});
for (const stage of ['order_create', 'payment_prepare']) test(`${stage}: HTTP 오류 단계는 한 번만 기록되고 SDK 전달 전에 멈춘다`, async ({ page }) => {
  await page.route('**/api/commerce/orders', route => route.fulfill(stage === 'order_create' ? { status: 503, json: { message: 'private order failure' } } : { json: { id: orderId, status: 'PENDING' } }));
  await page.route(`**/api/commerce/orders/${orderId}/payment`, route => route.fulfill({ status: 409, json: { message: 'private payment failure' } }));
  await preview(page);
  await page.locator('[data-purchase-pay]').click();
  await expect(page.locator('[data-purchase-error]')).toBeVisible();
  expect(await events(page, 'purchase_error')).toMatchObject([{ checkout_stage: stage, error_code: stage === 'order_create' ? 'http_5xx' : 'http_4xx' }]);
  expect(await events(page, 'purchase_error')).toHaveLength(1);
  expect(await events(page, 'add_payment_info')).toHaveLength(0);
});
test('PG 반환 후 확인이 필요한 주문은 결제 완료가 아닌 진단으로 기록한다', async ({ page }) => {
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: [] }));
  await page.goto('/shop/orders/?payment=check');
  await expect(page.locator('[data-payment-check]')).toBeVisible();
  await expect(page.locator('[data-payment-check]')).toContainText('결제를 반복하지 마세요');
  // 안내는 구매 모듈이 로드되기 전부터 보인다. 목록 응답까지 도착한 시점에 계측 건수를 확인한다.
  await expect(page.locator('[data-purchase-orders]')).toContainText('아직 구매한 운세가 없습니다');
  await expect(page.locator('[data-purchase-error]')).toBeHidden();
  expect(await events(page, 'purchase_error')).toMatchObject([{ checkout_stage: 'payment_return', error_code: 'provider_check_required' }]);
  expect(await events(page, 'purchase_error')).toHaveLength(1);
  expect(await events(page, 'purchase')).toHaveLength(0);
});
test('내부 계산 source를 획득 소스로 보내지 않고 정상 캠페인 값은 유지한다', async ({ page }) => {
  await page.goto('/today/');
  await page.evaluate(async () => {
    const { track } = await import('/src/client/analytics.js');
    for (const source of ['form', 'saved', 'sample', 'shared_result']) track('calc_result', { source });
    track('test_campaign', { source: 'newsletter' });
  });
  const result = await events(page, 'calc_result');
  expect(result).toHaveLength(4);
  for (const params of result) { expect(params).not.toHaveProperty('source'); expect(params).toHaveProperty('calc_origin'); }
  expect(await events(page, 'test_campaign')).toMatchObject([{ source: 'newsletter' }]);
});

test('무료 신년운세에서는 묶음 조회를 기록하지 않고 기존 구매 URL에서 한 번 기록한다', async ({ page }) => {
  const year = todayKST().y + 1;
  await page.goto('/shop/');
  await expect.poll(() => events(page, 'view_shop')).toHaveLength(1);
  expect((await page.goto(`/year/${year}/`)).status()).toBe(200);
  await expect(page.locator('#new-year-zodiac-comparison')).toBeVisible();
  expect(await events(page, 'view_bundle')).toEqual([]);
  await page.goto(`/year/${year}/premium/`);
  await expect.poll(() => events(page, 'view_bundle')).toMatchObject([{ reading_year: bundleYear(todayKST()) }]);
  expect(await events(page, 'view_shop')).toEqual([]);
});

for (const [width, product, saved] of [[375, 'bundle', false], [1280, 'bundle', true], [375, 'compatibility', true], [1280, 'compatibility', false]]) {
  test(`${width}px ${product} ${saved ? '저장' : '신규'}: 메뉴에서 미리보기 없이 정확한 대상으로 결제`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let previewRequests = 0;
    page.on('request', request => { if (request.url().endsWith('/api/commerce/preview')) previewRequests++; });
    await page.goto('/');
    if (saved) {
      await page.evaluate(async () => {
        const { save } = await import('/src/client/profile.js');
        for (const y of [1990, 1991]) await save(y === 1990 ? 'a' : 'b', { name: String(y), gender: 'F', calendar: 'solar', y, m: 5, d: 17, noTime: true });
      });
    }
    if (width < 760) {
      // 좁은 화면은 한 줄 헤더: 전체 메뉴 창의 프리미엄 묶음에서 상품을 고른다.
      await page.locator('button[data-dialog="site-menu"]').click();
      await page.locator(`#site-menu a[href="${product === 'bundle' ? '/shop/bundle/' : '/compatibility/'}"]`).click();
    } else {
      await page.locator('[data-premium-menu]').click();
      await page.locator(`[data-commerce-item="${product}"] [data-commerce-select]`).click();
    }
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
    const slots = product === 'compatibility' ? ['a', 'b'] : ['a'];
    for (const [i, who] of slots.entries()) {
      if (saved) {
        await expect(page.locator(`[data-purchase-person="${who}"] > summary`)).toContainText(String(1990 + i));
      } else {
        await page.locator(`#${who}-y`).fill(String(1990 + i));
        await page.locator(`#${who}-m`).selectOption('5');
        await page.locator(`#${who}-d`).selectOption('17');
        await page.locator(`[name="${who}-gender"][value="F"]`).check();
      }
      await expect(page.locator(`#${who}-y`)).toHaveValue(String(1990 + i));
    }
    await expect(page.locator('[data-purchase-pay]')).toBeHidden();
    await page.getByRole('button', { name: /주문 내용 확인/ }).click();
    await expect(page.locator('[data-purchase-details] dd').first()).toContainText('1990');
    if (slots.length === 2) await expect(page.locator('[data-purchase-details] dd').nth(1)).toContainText('1991');
    await page.route('**/api/commerce/orders', route => {
      const order = route.request().postDataJSON();
      expect(order.people.map(person => person.y)).toEqual(slots.map((_, i) => 1990 + i));
      if (saved) expect(order.people.map(person => person.name)).toEqual(slots.map((_, i) => String(1990 + i)));
      expect(order).toMatchObject({ productId: product === 'compatibility' ? product : 'bundle', purchaseConsent: true, privacyConsent: true });
      return route.fulfill({ json: { id: orderId, status: 'PENDING' } });
    });
    await page.route(`**/orders/${orderId}/payment`, route => route.fulfill({ json: { orderId, method: 'card', amount: 990 } }));
    await page.locator('[data-purchase-pay]').click();
    await expect.poll(() => events(page, 'add_payment_info')).toHaveLength(1);
    expect(await events(page, 'checkout_input_start')).toHaveLength(saved ? 0 : 1);
    expect(await events(page, 'checkout_subject_confirm')).toHaveLength(1);
    expect(await events(page, 'checkout_review')).toMatchObject([{ quantity_band: '1', value: 990 }]);
    expect(await events(page, 'payment_attempt')).toMatchObject([{ quantity_band: '1', preview_state: 'direct' }]);
    expect(await events(page, 'begin_checkout')).toHaveLength(0);
    expect(previewRequests).toBe(0);
  });
}

test('입력을 고치면 이전 미리보기와 구매 확인을 지우고 잘못된 대상은 주문하지 않는다', async ({ page }) => {
  await preview(page);
  await page.locator('[data-purchase-edit]').click();
  await page.locator('#a-y').fill('');
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  await expect(page.locator('[data-purchase-pay]')).toBeHidden();
  let orders = 0;
  page.on('request', request => { if (request.url().endsWith('/api/commerce/orders')) orders++; });
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await expect(page.locator('[data-purchase-error]')).toContainText('생년월일');
  expect(await events(page, 'purchase_error')).toMatchObject([{ checkout_stage: 'input', error_code: 'invalid_input' }]);
  expect(orders).toBe(0);
});

test('상단 메뉴 클릭만 상품 목록 진입 이벤트로 구분한다', async ({ page }) => {
  await page.goto('/');
  const menu = page.locator('[data-premium-menu]');
  await menu.evaluate(el => el.addEventListener('click', event => event.preventDefault(), { once: true }));
  await menu.click();
  expect(await events(page, 'premium_menu_click')).toMatchObject([{ commerce_version: '5' }]);
});

test('토정비결은 최근 사람·확정한 연도를 표시하고 수정 후 동의한 값만 주문한다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.evaluate(async () => {
    const { sessionSave } = await import('/src/client/profile.js');
    sessionSave('tojeong', { name: '이전', calendar: 'solar', y: 1987, m: 1, d: 12 });
    sessionSave('a', { name: '최근', calendar: 'solar', y: 1992, m: 3, d: 17, noTime: true, gender: 'M' });
  });
  const calls = [];
  page.on('request', request => { if (request.method() === 'POST' && request.url().includes('/api/commerce/')) calls.push(request); });
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-purchase-person="a"] > summary')).toContainText('최근');
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await expect(page.locator('[data-purchase-details]')).toContainText('1992.3.17');
  await page.getByRole('button', { name: '대상 수정' }).click();
  const year = todayKST().y + 1;
  await page.locator('[data-year-options] > summary').click();
  await page.locator('#purchase-year').selectOption(String(year));
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await expect(page.locator('[data-purchase-details]')).toContainText(year + '년');
  expect(calls).toHaveLength(0);
  await page.route('**/api/commerce/orders', route => route.fulfill({status: 503, json: {message: '모의 중단'}}));
  await page.getByRole('button', { name: '동의하고 990원 결제하기' }).click();
  await expect(page.locator('[data-purchase-error]')).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0].postDataJSON()).toMatchObject({ targetYear: bundleYear(todayKST()), people: [{ name: '최근', y: 1992 }], privacyConsent: true, purchaseConsent: true });
});

for (const width of [320, 390, 1280]) test(`${width}px: 챕터 예시를 골라 읽은 뒤 구매 입력으로 이동한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
  await page.goto('/shop/bundle/');
  const preview = page.locator('[data-book-samples]');
  const buy = page.getByRole('link', { name: '주문서 작성하기 · 990원', exact: true });
  const year = page.locator('[data-book-chapter="year"]');
  await expect(preview).toBeHidden();
  await expect(buy).toBeVisible();
  // 목차 버튼은 스크립트가 준비될 때까지 inert라 그 전의 키 입력은 무시된다.
  await expect(page.locator('[data-book-chapters]')).not.toHaveAttribute('inert');
  await year.focus();
  await page.keyboard.press('Enter');
  await expect(year).toHaveAttribute('aria-expanded', 'true');
  await expect(preview.locator('.sample-caption:visible')).toContainText('운세책 미리보기');
  await preview.getByRole('button', { name: '금전운', exact: true }).click();
  await expect(preview.locator('[data-sample-passage]:visible')).toHaveAttribute('data-sample-passage', 'annual-money');
  await year.click();
  await expect(preview).toBeHidden();
  await buy.click();
  await expect(page).toHaveURL(/#report-start$/);
  await expect(page.locator('#report-start')).toBeFocused();
  expect(await events(page, 'product_sample_view')).toHaveLength(2);
  expect(await events(page, 'begin_checkout')).toHaveLength(0);
  expect(await events(page, 'payment_attempt')).toHaveLength(0);
});

for (const arm of ['A', 'B']) test(arm + ' 직장운 미리보기에서 운세책을 확인하고 뒤로 가면 무료 결과로 돌아온다', async ({ page }) => {
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [DESIGN_KEY, arm]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tomorrow/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="M"]').check();
  await page.locator('#tool form button[type="submit"]').first().click();
  const link = page.locator('#result [data-reading-offer="career"] [data-commerce-select]');
  const destination = arm === 'B' ? '/shop/bundle/#book-contents' : '/shop/bundle/#sample-annual-career';
  await expect(link).toHaveAttribute('href', destination);
  await expect(page.locator('#result [data-reading-offer]')).toHaveCount(1);
  let excerpt;
  if (arm === 'B') {
    const preview = page.locator('.m-book-page');
    await page.locator('[data-dialog="m-book-dialog"]').click();
    await expect(preview.locator('article')).toContainText('직장운');
    expect(await events(page, 'premium_preview')).toEqual([expect.objectContaining({ content_group: '/tomorrow/|after_career|book' })]);
    await expect(preview.locator('li')).toHaveCount(3);
    await preview.locator('[data-close-dialog]').click();
    await expect(page.locator('.daily-product-example')).toHaveCount(0);
  } else excerpt = await page.locator('.daily-product-example p').textContent();
  await link.click();
  await expect(page).toHaveURL(destination);
  if (arm === 'B') {
    await expect(page.locator('#book-contents')).toBeInViewport();
    await expect.poll(() => events(page, 'premium_entry')).toEqual([expect.objectContaining({ content_group: '/tomorrow/|after_career|book' })]);
    await expect(page.locator('[data-book-samples]')).toBeHidden();
    // inert일 때 누르면 Playwright가 스크롤하며 다시 시도해 도착 위치가 달라진다.
    await expect(page.locator('[data-book-chapters]')).not.toHaveAttribute('inert');
    // 지연 로드된 미리보기가 이미 준비된 상태에서도 같은 분야로 연결돼야 한다.
    await expect(page.locator('.open-edition')).not.toHaveAttribute('inert');
    await page.locator('#book-contents [data-book-chapter="year"]').click();
  }
  await expect(page.locator('.book-preview iframe')).toHaveAttribute('src', '/api/commerce/sample/book/');
  const sample = page.locator('[data-sample-passage="annual-career"]');
  if (arm === 'B') {
    await expect(sample.locator('.edition-preview .strip-bars button')).toHaveCount(12);
    await expect(sample.locator('.sample-pair section')).toHaveCount(2);
    await expect(sample.locator('.strip-caption')).toContainText('직장운');
    await expect(page.locator('[data-book-field][aria-pressed=true]')).toHaveAttribute('data-book-field', 'annual-career');
    await expect.poll(() => sample.getByRole('heading').first().evaluate(el =>
      el.getBoundingClientRect().bottom <= document.querySelector('.m-bottom').getBoundingClientRect().top
    )).toBe(true);
    if (process.env.FORTUNE_QA_SHOTS) await page.screenshot({path: `${process.env.FORTUNE_QA_SHOTS}/annual.png`});
  }
  await expect(sample.getByRole('heading').first()).toBeInViewport();
  await expect(sample.locator('.sample-caption')).toBeInViewport();
  await expect(page.locator('#book-contents [data-book-chapter="year"]')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#book-contents')).toBeInViewport();
  await expect(page.getByRole('heading', { name: bookPromotion(todayKST()).title, exact: true }).first()).toBeInViewport();
  if (arm === 'A') {
    await expect(page.locator('[data-book-chapter] span:visible')).toHaveCount(4);
    expect(await page.locator('[data-active-reader]').evaluate(el => window.getComputedStyle(el, '::before').content)).toBe('none');
  }
  if (arm === 'A' && todayKST().y === 2026) {
    await expect(sample.getByRole('heading', { name: '9월 · 75점', exact: true })).toBeVisible();
    await sample.getByText('풀이 근거와 월별 흐름 보기', { exact: true }).click();
    await expect(sample.getByRole('heading', { name: /9월 · 75점 .*가장 높은 달/ })).toBeVisible();
    await expect(sample.getByRole('heading', { name: /6월 · 42점/ })).toBeVisible();
    await expect(sample.getByText(/8월 59점에서/)).toBeVisible();
  }
  if (arm === 'A') await expect(sample).toContainText(excerpt.trim().replace(/^\d+월 · \d+점\s+/, ''));
  await expect.poll(() => events(page, 'product_sample_view')).toMatchObject([{ product_id: 'bundle', sample_reading: 'annual-career' }]);
  expect(await events(page, 'view_item')).toMatchObject([{ items: [{ item_id: 'bundle' }] }]);
  await page.goBack();
  await expect(link).toBeInViewport();
  await expect(link).toBeFocused();
});

test('전체 보기에서 실판매 상품을 열고 네 장의 질문과 생일 입력 경로를 확인한다', async ({page}) => {
  await page.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
  await page.goto('/shop/');
  const books = page.locator('[data-commerce-list="shop_catalog"]');
  await expect(books).toHaveCount(2);
  await expect(books.first().locator('li:visible')).toHaveCount(4);
  await expect(books.last().locator('li:visible')).toHaveCount(7);
  await expect(books.last().locator('[data-commerce-select]')).toHaveAttribute('href','/compatibility/');
  await books.first().locator('[data-commerce-select]').click();
  await expect(page).toHaveURL(/\/shop\/bundle\/$/);
  await expect(page.locator('[data-book-chapter] strong:visible')).toHaveCount(4);
  await expect(page.locator('.open-edition')).not.toHaveAttribute('inert');
  const questions = ['강점', '대운', '눈여겨볼 달', '음력'];
  const chapters = page.locator('[data-book-chapter]');
  for (const [index, question] of questions.entries()) {
    await chapters.nth(index).click();
    const preview = page.locator('[data-book-chapter][aria-expanded=true] + [data-book-samples] .edition-preview');
    await expect(preview).toBeVisible();
    await expect(preview.locator('h3')).toContainText(question);
    if (index === 2) {
      await expect(page.locator('[data-book-field][aria-pressed=true]')).toHaveCount(0);
      expect((await events(page, 'product_sample_view')).at(-1).sample_reading).toBe('annual-overall');
    }
    await expect(preview.getByRole('link', { name: /내 생일로 이 장 보기/ })).toHaveAttribute('href','#report-start');
  }
});

async function startRecovery(page, response) {
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: { id: orderId, status: 'PENDING' } }));
  await page.route(`**/orders/${orderId}/payment`, route => route.fulfill({ json: { orderId, method: 'card', amount: 990 } }));
  await page.route(`**/orders/${orderId}`, response);
  await preview(page);
  await page.evaluate(() => {
    window.requests = [];
    window.AUTHNICE.requestPay = p => window.requests.push(p);
  });
  const pay = page.locator('[data-purchase-pay]');
  await pay.evaluate(b => { b.click(); b.click(); });
  await expect.poll(() => page.evaluate(() => window.requests.length)).toBe(1);
  return pay;
}
test('결제 복귀 · 취소와 기술 오류를 구분하고 중복 콜백과 개인정보를 제외한다', async ({ page }) => {
  const pay = await startRecovery(page, route => route.fulfill({ json: { id: orderId, status: 'PENDING', canPay: true } }));
  for (const [i, code] of ['I002', 'I001', 'private response'].entries()) {
    if (i) await pay.click();
    await expect.poll(() => page.evaluate(() => window.requests.length)).toBe(i + 1);
    await page.evaluate(code => {
      const p = window.requests.at(-1);
      p.fnError({ errorCode: code, errorMsg: 'private response' });
      p.fnError({});
    }, code);
    await expect(pay).toBeEnabled();
    await expect(page.locator('[data-purchase-error]')).not.toContainText('private response');
  }
  const errors = await events(page, 'purchase_error');
  expect(errors.map(e => e.error_code)).toEqual(['provider_cancelled', 'provider_technical', 'provider_unknown']);
  expect(errors.map(e => e.error_kind)).toEqual(['cancel', 'failure', 'failure']);
  expect(await events(page, 'payment_window_cancel')).toEqual([expect.objectContaining({checkout_stage:'payment_window'})]);
  expect(JSON.stringify(errors)).not.toMatch(/private response|fortune_000/);
});
test('결제 복귀 · 무응답과 조회 실패 후 본인이 종료를 확인해야 재시도할 수 있다', async ({ page }) => {
  let reads = 0;
  const pay = await startRecovery(page, route => ++reads === 1 ? route.abort() : route.fulfill({ json: { id: orderId, status: 'PENDING', canPay: true } }));
  await page.evaluate(() => {
    const layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;z-index:99999';
    layer.append(document.createElement('form'));
    document.body.append(layer);
    document.body.style.overflow = 'hidden';
    Object.assign(window.AUTHNICE, { orderId: window.requests[0].orderId, newDivLayer: layer, removeIframe: () => layer.remove() });
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
  });
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
  await expect(page.locator('[data-purchase-error]')).toContainText('불러오지');
  await expect(pay).toBeDisabled();
  await page.getByText('주문 상태 다시 확인', { exact: true }).click();
  await expect(pay).toBeDisabled();
  await page.getByText(/결제창을 닫았어요/).click();
  await expect(pay).toBeEnabled();
  expect(reads).toBe(3);
  expect(await events(page, 'purchase_error')).toMatchObject([{ error_code: 'provider_unknown' }]);
  expect(await events(page, 'payment_attempt')).toHaveLength(1);
});
test('결제 복귀 · 대기 중 뒤늦게 승인되면 다시 청구하지 않고 결과로 이동한다', async ({ page }) => {
  await page.clock.install();
  let paid = false, attempts = 0;
  page.on('request', req => { if (req.url().endsWith('/payment')) attempts++; });
  await startRecovery(page, route => route.fulfill({ json: { id: orderId, productId: 'bundle', title: '테스트', status: paid ? 'PAID' : 'PENDING', canPay: !paid } }));
  await page.clock.fastForward(31000);
  await expect(page.getByText(/결제창을 닫았어요/)).toBeVisible();
  paid = true;
  await page.getByText(/결제창을 닫았어요/).click();
  await expect(page).toHaveURL(new RegExp('/shop/result/.*' + orderId));
  expect(attempts).toBe(1);
});
test('결제 복귀 · 확인 중이거나 기존 창이 열려 있으면 재결제를 막는다', async ({ page }) => {
  let review = false;
  const pay = await startRecovery(page, route => route.fulfill({ json: { id: orderId, status: review ? 'REVIEW' : 'PENDING', canPay: !review } }));
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.id = 'newPayIframe';
    document.body.append(frame);
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
  });
  await expect(page.locator('[data-purchase-error]')).toContainText('열려 있는');
  await expect(pay).toBeDisabled();
  review = true;
  await page.locator('#newPayIframe').evaluate(el => el.remove());
  await page.getByText('주문 상태 다시 확인', { exact: true }).click();
  await expect(page.locator('[data-purchase-error]')).toContainText('보관함');
  await expect(pay).toBeDisabled();
  expect(await events(page, 'payment_attempt')).toHaveLength(1);
});


test('선택권 주문 확인과 결제 시도는 수량 구간별로 기록하고 미리보기는 세지 않는다', async ({ page }) => {
  await page.route('**/api/commerce/orders', route => route.fulfill({ status: 400, json: { message: '모의 오류' } }));
  for (const [quantity, band, value] of [[2, '2_19', 1980], [20, '20_plus', 15840]]) {
    await page.goto('/shop/bundle/');
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
    await page.locator('#purchase-quantity').fill(String(quantity));
    await page.locator('[data-purchase-submit]').click();
    await expect.poll(() => events(page, 'checkout_review')).toMatchObject([{ quantity_band: band, value, items: [{ item_id: 'bundle', quantity }] }]);
    expect(await events(page, 'payment_attempt')).toMatchObject([{ quantity_band: band, value, preview_state: 'direct' }]);
    for (const name of ['begin_checkout', 'checkout_subject_confirm', 'purchase']) expect(await events(page, name)).toEqual([]);
  }
});
