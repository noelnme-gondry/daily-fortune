import { test, expect } from '@playwright/test';
import { editionIds } from '../../src/content/editions.js';
import { fortuneProduct } from '../../src/domain/fortune-products.js';
import { POPUP_KEYS } from '../../src/domain/book-popup.js';
import { createSite } from '../../src/site/render.js';
import { createFortuneReport } from '../../src/server/fortune-report.js';
import { presentStoredReport } from '../../src/server/premium-report.js';
import { isoDate, todayKST } from '../../src/engine/core.js';

const person = {
  name: '하늘',
  gender: 'F',
  calendar: 'solar',
  y: 1993,
  m: 6,
  d: 7,
  timeMode: 'exact',
  time: '12:00',
  noTime: false,
};
test.use({ storageState: { cookies: [], origins: [] } });

function questionSite(baseURL) {
  const prev = { ...process.env };
  let site;
  try {
    process.env.FORTUNE_QUESTION_PRODUCTS = '1';
    process.env.FORTUNE_PAID_READINGS = '1';
    process.env.ADSENSE_CLIENT = 'off';
    site = createSite({ site: baseURL, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  } finally {
    for (const key of ['FORTUNE_QUESTION_PRODUCTS', 'FORTUNE_PAID_READINGS', 'ADSENSE_CLIENT']) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  }
  return site;
}

async function openQuestionSite(page, baseURL, path, sandbox) {
  const site = questionSite(baseURL);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== baseURL) return route.abort();
    if (sandbox && url.pathname.startsWith('/api/commerce/')) {
      if (url.pathname === '/api/commerce/config' && req.method() === 'GET') {
        if (sandbox.configError) return route.fulfill({ status: 503, json: { message: '모의 연결 오류' } });
        return route.fulfill({ json: sandbox.config });
      }
      sandbox.unexpected.push(req.method() + ' ' + url.pathname);
      return route.abort();
    }
    if (req.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
    return route.fallback();
  });
  await page.goto(path);
  return errors;
}

test('홈 첫 화면에서 운세책과 유료 운세로 이동하고 전체 메뉴에서 강화판을 바로 연다', async ({ page, baseURL }) => {
  await page.setViewportSize({width: 390, height: 844});
  const errors = await openQuestionSite(page, baseURL, '/');
  const open = page.getByRole('button', { name: '전체 메뉴', exact: true });
  const menu = page.locator('#site-menu');
  const shop = page.locator('.m-lead .quick-shop');
  const book = page.locator('.m-lead .quick-book');
  await expect(page.locator('.m-signs .m-picks')).toBeVisible();
  await expect(page.locator('.m-link[href="/shop/"]')).toHaveText('유료 운세전체 보기 ›');
  for (const width of [320, 390, 768, 861, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const fixed = page.locator(width > 860 ? '.m-top' : '.m-bottom');
    await expect(fixed.getByRole('link', { name: '유료 운세' })).toHaveAttribute('href', '/shop/');
    await expect(shop).toBeInViewport({ratio: 0.9});
    await expect(book).toBeInViewport({ratio: 0.9});
    const boxes = await page.locator('.m-lead .paid-shortcuts a').evaluateAll(links => links.map(a => a.getBoundingClientRect().top));
    expect(boxes[0]).toBe(boxes[1]);
    await open.click();
    await expect(menu.locator('[data-close-dialog]')).toBeFocused();
    await expect(menu.locator('.fm-topics a')).toHaveCount(8);
    await expect(menu.locator('.fm-library')).toHaveAttribute('href', '/shop/orders/');
    await expect(menu.locator('.quick-book')).toHaveAttribute('href', '/shop/bundle/');
    await expect(menu.locator('.quick-shop')).toHaveAttribute('href', '/shop/');
    await expect(menu.getByRole('link', { name: '오늘의 운세', exact: true })).toBeVisible();
    await expect(menu.locator('.fm-directory a')).toHaveCount(15);
    await expect(menu.locator('.fm-directory a img')).toHaveCount(7);
    await expect(menu.getByRole('link', { name: '띠 궁합', exact: true })).toHaveAttribute('href', '/tti/compatibility/');
    await expect(menu.getByRole('link', { name: '내 사주 랭킹' })).toHaveAttribute('href', '/saju-ranking/');
    await expect(menu.getByRole('link', { name: '용어 사전' })).toHaveAttribute('href', '/saju/glossary/');
    expect(await menu.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
  }
  await shop.click();
  await expect(page.locator('.question-intro h1')).toHaveText('유료 운세');
  await expect(page.locator('.question-list a')).toHaveCount(9);
  await page.setViewportSize({width: 390, height: 844});
  await open.click();
  await menu.locator('[data-set-theme=dark]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await menu.locator('[data-close-dialog]').click();
  await open.click();
  await expect(menu.locator('.quick-book')).toBeInViewport();
  await menu.locator('a[href="/shop/love/"]').click();
  await expect(page.locator('[data-question-title]')).toContainText('연락');
  await page.goto('/');
  await book.click();
  await expect(page.locator('[data-fortune-product=bundle]')).toBeVisible();
  await expect(page.locator('#a-y')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('유료 운세 아홉 권의 바로가기와 견본에서 해당 상품의 출생 입력까지 이어진다', async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const errors = await openQuestionSite(page, baseURL, '/shop/');
  const articles = page.locator('.question-list article');
  const index = page.getByRole('navigation', { name: '상품 바로가기' });
  await expect(articles).toHaveCount(9);
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({width, height: 844});
    expect(await articles.evaluateAll(nodes => document.documentElement.scrollWidth <= window.innerWidth &&
      nodes.every(n => n.clientWidth + 4 === n.parentElement.clientWidth && n.scrollWidth <= n.clientWidth))).toBe(true);
  }
  for (const article of await articles.all()) {
    const id = await article.getAttribute('id');
    const link = index.locator(`a[href="#${id}"]`);
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'location');
    await expect(article).toBeInViewport();
    const trigger = article.getByRole('button');
    const path = await article.getByRole('link').getAttribute('href');
    await trigger.click();
    const preview = page.getByRole('dialog');
    await expect(preview).toHaveAttribute('id', await trigger.getAttribute('aria-controls'));
    await expect(preview).toContainText('가상 인물 예시');
    await expect(preview.locator('.print-flow')).toContainText('점');
    await expect(preview.getByRole('link')).toHaveAttribute('href', path + '#report-start');
    expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  await index.getByRole('link', {name: '금전운'}).click();
  await page.locator('#read-money button').click();
  await page.getByRole('dialog').getByRole('link').click();
  await expect(page).toHaveURL('/shop/money/#report-start');
  await expect(page.locator('#a-y')).toBeInViewport();
  expect(errors).toEqual([]);
});

// 실결제 금지. 테스트 설정 외의 모든 주문 API와 외부 출처를 차단한다.
const sandboxConfig = () => ({
  config: { enabled: true, mode: 'sandbox', methods: ['kakaopay', 'naverpayCard', 'card', 'samsungpayCard'] },
  unexpected: [],
});

async function subject(page, slot) {
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  await page.locator(`#${slot}-y`).fill(slot === 'a' ? '1993' : '1994');
  await page.locator(`#${slot}-m`).selectOption('6');
  await page.locator(`#${slot}-d`).selectOption('7');
  await page.locator(`[name=${slot}-gender]`).first().check();
  await page.locator(`#${slot}-notime`).check();
  // 마지막 입력에서 초점을 옮기지 않고 제출한다. 궁합 견본이 잠시 사라지면 클릭이 유실된다.
  await page.locator(`#${slot}-name`).fill(slot === 'a' ? '가상하늘' : '가상바다');
}

async function checkScreen(page, id, phase) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), id + ' / ' + phase).toBe(true);
  const broken = await page.locator('.rd-page img:not([loading=lazy])').evaluateAll(nodes =>
    nodes.filter(n => n.getBoundingClientRect().width && n.complete && !n.naturalWidth).map(n => n.src));
  expect(broken).toEqual([]);
  if (process.env.FORTUNE_QA_SHOTS) await page.screenshot({
    path: `${process.env.FORTUNE_QA_SHOTS}/${page.viewportSize().width}-${id}-${phase}.png`, animations: 'disabled',
  });
}

for (const width of [390, 1280]) {
  for (const id of ['bundle', ...editionIds, 'compatibility']) {
    test(`결제 직전까지 · ${width}px · ${id}`, async ({ page, baseURL }) => {
      test.setTimeout(75000);
      const sandbox = sandboxConfig();
      const p = fortuneProduct(id);
      await page.setViewportSize({width, height: width === 390 ? 844 : 930});
      await page.addInitScript(() => {
        window.audit = JSON.parse(sessionStorage.getItem('audit') || '[]');
        window.gtag = (type, name, params) => {
          if (type !== 'event') return;
          window.audit.push({name, params});
          sessionStorage.setItem('audit', JSON.stringify(window.audit));
        };
      });
      const errors = await openQuestionSite(page, baseURL, '/shop/', sandbox);
      expect(await page.evaluate(() => window.innerWidth)).toBe(width);
      const poster = page.locator('#read-' + id);
      const path = id === 'compatibility' ? '/compatibility/' : `/shop/${id}/`;
      await expect(poster.locator('.print-label')).toContainText(p.name);
      await expect(poster.getByRole('link')).toContainText('990원');
      const image = id === 'bundle' ? null : await poster.locator('.print-photo').getAttribute('src');
      await poster.getByRole('link').click();
      await expect(page).toHaveURL(path);
      const detail = page.locator('.rd-page');
      await expect(detail).toHaveAttribute('data-fortune-product', id);
      await expect(detail.locator('.print-label')).toContainText(p.name);
      await expect(detail.locator('.print-label')).toContainText('990원');
      if (image) await expect(detail.locator('.print-photo')).toHaveAttribute('src', image);
      await checkScreen(page, id, 'detail');
      await detail.locator('[data-head-purchase]').click();
      const form = page.locator('#purchase-form');
      await expect(form).not.toHaveAttribute('inert');
      await expect(page.locator('[data-purchase-reload]')).toHaveCount(0);
      await expect(form.locator('[aria-current=step]')).toHaveText('출생 정보');
      await expect(form.locator('.rd-step b')).toHaveText(p.name);
      if (editionIds.includes(id)) {
        await expect(form.locator('.rd-step small')).toHaveText('미리보기 무료 · 단품 990원');
        await expect(form.locator('.rd-step small')).toBeInViewport();
        await expect(detail.locator('.rd-extra')).toContainText('운세책과 함께 사면' + p.name + ' +500원');
      }
      await expect(page.locator('#a-y')).toBeInViewport();
      await checkScreen(page, id, 'form');
      const submit = form.locator('[data-purchase-submit]');
      await submit.click();
      await expect(page.locator('[data-purchase-error]')).toBeVisible();
      await expect(page.locator('#a-y')).toBeFocused();
      await expect(page.locator('#a-y')).toHaveAttribute('aria-errormessage', 'purchase-issue');
      await subject(page, 'a');
      await expect(page.locator('#purchase-issue')).toBeHidden();
      if (id === 'compatibility') {
        await submit.click();
        await expect(page.locator('#b-y')).toBeFocused();
        await subject(page, 'b');
        await expect(form.locator('.edition-preview')).toBeVisible();
      }
      await submit.click();
      const review = page.locator('[data-purchase-review]');
      await expect(review).toBeFocused();
      await expect(review.locator('[aria-current=step]')).toHaveText('주문 확인');
      await expect(review.locator('[data-order-name]')).toHaveText(p.name);
      await expect(review.locator('[data-order-price]')).toHaveText('990원');
      await expect(review.locator('[data-purchase-details]')).toContainText('가상하늘');
      await checkScreen(page, id, 'review');
      if (id === 'bundle') {
        await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
        await page.locator('[data-edition-extra=money]').check();
        await page.locator('[data-edition-extra=love]').check();
        await expect(review.locator('[data-order-price]')).toHaveText('1,990원');
      }
      await review.locator('[data-method-choice=card]').click();
      await expect(review.locator('[data-method-choice=card]')).toHaveAttribute('aria-pressed', 'true');
      const pay = review.locator('[data-purchase-pay]');
      await expect(pay).toBeEnabled();
      await expect(pay).toContainText(id === 'bundle' ? '1,990원' : '990원');
      await pay.evaluate(el => el.scrollIntoView({block:'center'}));
      await checkScreen(page, id, 'payment');
      const audit = await page.evaluate(() => window.audit);
      for (const name of ['select_item', 'view_item', 'checkout_input_start', 'checkout_subject_confirm']) {
        expect(audit.find(e => e.name === name)?.params.items[0].item_id, name).toBe(id);
      }
      expect(JSON.stringify(audit)).not.toMatch(/가상하늘|가상바다|1993|1994|"purchase"|"payment_attempt"/);
      await page.goBack();
      await expect(form).toBeVisible();
      await expect(page.locator('#a-name')).toHaveValue('가상하늘');
      await expect(review).toBeHidden();
      await submit.click();
      await expect(pay).toContainText('990원');
      await review.locator('[data-purchase-edit]').click();
      await expect(form).toBeVisible();
      await detail.locator('.rd-nav a').first().click();
      await expect(poster).toBeInViewport();
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

for (const width of [390, 1280]) test(`직장운 미리보기에서 분야 변경과 주문 확인까지 · ${width}px`, async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width, height: width === 390 ? 844 : 930 });
  const errors = await openQuestionSite(page, baseURL, '/tomorrow/', sandbox);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name=a-gender][value=M]').check();
  await page.locator('#tool form button[type=submit]').first().click();
  const offer = page.locator('#result [data-reading-offer=career]');
  await expect(offer).toBeVisible();
  await offer.locator('[data-dialog=m-book-dialog]').click();
  await expect(page.locator('#m-book-dialog article')).toContainText('직장운');
  await checkScreen(page, 'career', 'tomorrow');
  await page.keyboard.press('Escape');
  // 모바일은 미리보기 모듈을 늦게 전달하고, 데스크톱은 로드가 끝난 뒤에 연다.
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  if (width === 390) await page.route('**/src/client/edition-preview.js*', async route => {
    await pending;
    await route.fallback();
  });
  await offer.locator('[data-commerce-select]').click();
  await expect(page).toHaveURL('/shop/bundle/#book-contents');
  const host = page.locator('[data-book-samples] .edition-preview');
  const year = page.locator('[data-book-chapter=year]');
  const active = page.locator('[data-book-field][aria-pressed=true]');
  try {
    await expect(page.locator('[data-book-chapters]')).not.toHaveAttribute('inert');
    await expect(host).toHaveCount(width === 390 ? 0 : 1);
    await year.click();
    await expect(active).toHaveAttribute('data-book-field', 'annual-career');
  } finally {
    release();
  }
  await expect(host.locator('.strip-caption')).toContainText('직장운');
  await expect(host.locator('.sample-caption')).toContainText('직장운');
  await expect(host.locator('.sample-pair section')).toHaveCount(2);
  await checkScreen(page, 'career', 'annual');
  await page.locator('[data-book-field=annual-money]').click();
  await expect(host.locator('.strip-caption')).toContainText('금전운');
  await year.click();
  await year.click();
  await expect(active).toHaveAttribute('data-book-field', 'annual-money');
  await expect(host.locator('.strip-caption')).toContainText('금전운');
  await expect(host.locator('.sample-caption')).toContainText('금전운');
  await checkScreen(page, 'money', 'reopen');
  await page.locator('[data-start-purchase]').click();
  await expect(page.locator('#a-y')).toHaveValue('1990');
  await page.locator('[data-purchase-submit]').click();
  const review = page.locator('[data-purchase-review]');
  await expect(review.locator('[data-preview-options] summary')).toContainText('금전운');
  await expect(review.locator('[data-order-price]')).toHaveText('990원');
  await expect(review.locator('[data-edition-extra]:checked')).toHaveCount(0);
  await expect(review.locator('[data-purchase-pay]')).toBeEnabled();
  await page.goBack();
  await expect(page.locator('#purchase-form')).toBeVisible();
  await expect(page.locator('#a-y')).toHaveValue('1990');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('직장운 무료 미리보기 오류 후 재시도 중 뒤로 가면 늦은 응답을 버린다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openQuestionSite(page, baseURL, '/shop/bundle/', sandbox);
  const requests = [];
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(baseURL + '/api/commerce/preview', async route => {
    const { productId, previewArea } = route.request().postDataJSON();
    requests.push([productId, previewArea]);
    if (requests.length === 1) return route.fulfill({ status: 503, json: { message: '모의 미리보기 오류' } });
    if (requests.length === 2) {
      await pending;
      return route.fulfill({ json: { summary: '수정 전 응답' } });
    }
    return route.fulfill({ json: { summary: '수정 후 응답' } });
  });
  await subject(page, 'a');
  const submit = page.locator('[data-purchase-submit]');
  await submit.click();
  await page.locator('[data-edition-extra=career]').check();
  const toggle = page.locator('[data-preview-options] summary');
  await toggle.click();
  const preview = page.locator('[data-preview-request]');
  const pay = page.locator('[data-purchase-pay]');
  await preview.click();
  await expect(page.locator('#purchase-issue')).toHaveText('모의 미리보기 오류');
  await expect(pay).toContainText('1,490원');
  await expect(preview).toBeEnabled();
  try {
    await preview.click();
    await expect.poll(() => requests.length).toBe(2);
    await expect(pay).toBeDisabled();
    await page.goBack();
    await checkScreen(page, 'bundle', 'preview-back');
    await expect(page.locator('#purchase-form')).toBeVisible();
    await expect(page.locator('#a-y')).toHaveValue('1993');
    await submit.click();
    await expect(pay).toContainText('990원');
    await expect(pay).toBeEnabled();
  } finally {
    release();
  }
  await toggle.click();
  await preview.click();
  await expect(page.locator('[data-preview-summary]')).toHaveText('수정 후 응답');
  expect(requests).toEqual(Array(3).fill(['bundle', 'career']));
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('운세책 수량 오류가 1인 주문으로 바뀌지 않고 할인과 입력을 복구한다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openQuestionSite(page, baseURL, '/shop/bundle/', sandbox);
  await subject(page, 'a');
  const quantity = page.locator('#purchase-quantity');
  const submit = page.locator('[data-purchase-submit]');
  const group = page.locator('.order-group').filter({ has: quantity });
  await group.locator('summary').first().click();
  for (const value of ['0', '', '-1', '0.5', '1.5', '101']) {
    await quantity.fill(value);
    await expect(page.locator('[data-quantity-price]')).toContainText('정수');
    await submit.click();
    if (value === '0') await checkScreen(page, 'bundle', 'quantity');
    await expect(page.locator('[data-purchase-review]')).toBeHidden();
    await expect(submit).not.toContainText('990원');
    await expect(quantity).toBeFocused();
    await expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await expect(quantity).toHaveAttribute('aria-errormessage', 'purchase-issue');
    await expect(page.locator('#purchase-issue')).toContainText('정수');
    await expect(page.locator('#purchase-issue')).toBeInViewport();
    await expect(page.locator('[data-bundle-checkout]')).toBeHidden();
  }
  for (const [value, amount] of [['2', '1,980원'], ['19', '18,810원'], ['20', '15,840원'], ['100', '79,200원']]) {
    await quantity.fill(value);
    await expect(quantity).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#purchase-issue')).toBeHidden();
    await expect(page.locator('.q-extra-note')).toBeHidden();
    await expect(page.locator('[data-quantity-price]')).toContainText(amount);
    await expect(submit).toContainText(amount);
    await expect(page.locator('[data-bundle-credits-note]')).toContainText(value + '개');
  }
  await group.locator('summary').first().click();
  await expect(quantity).toHaveValue('1');
  await expect(page.locator('.q-extra-note')).toBeVisible();
  await submit.click();
  await expect(page.locator('[data-order-price]')).toHaveText('990원');
  await expect(page.locator('[data-purchase-details]')).toContainText('가상하늘');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('운세책 강화판 선택과 주문 오류 복구 뒤 재시도 금액 및 뒤로 가기', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  const attempts = [];
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openQuestionSite(page, baseURL, '/shop/bundle/', sandbox);
  await page.route(baseURL + '/api/commerce/orders', route => {
    const { productId, confirmedAmount } = route.request().postDataJSON();
    attempts.push([productId, confirmedAmount]);
    return route.fulfill({ status: 409, json: { message: '모의 주문 오류' } });
  });
  await subject(page, 'a');
  const submit = page.locator('[data-purchase-submit]');
  await submit.click();
  const review = page.locator('[data-purchase-review]');
  const pay = review.locator('[data-purchase-pay]');
  const issue = page.locator('#purchase-issue');
  const method = review.locator('[data-method-choice=card]');
  await method.click();
  for (const [key, id, amount] of [['career', 'bundle_career', 1490], ['love', 'bundle_career_love', 1990]]) {
    await review.locator(`[data-edition-extra=${key}]`).check();
    await expect(issue).toBeHidden();
    await expect(method).toHaveAttribute('aria-pressed', 'true');
    const price = amount.toLocaleString('ko-KR') + '원';
    await expect(review.locator('[data-order-price]')).toHaveText(price);
    await expect(review.locator('[data-order-name]')).toHaveText(fortuneProduct(id).name);
    await expect(review.locator('[data-edition-total]')).toContainText(price);
    await expect(pay).toContainText(price);
    await pay.click();
    await expect(issue).toHaveText('모의 주문 오류');
    await expect(pay).toBeEnabled();
    await checkScreen(page, 'bundle', 'retry-' + amount);
    await expect(issue).toBeInViewport();
    expect(attempts.at(-1)).toEqual([id, amount]);
  }
  await page.goBack();
  await expect(page.locator('#a-y')).toHaveValue('1993');
  await expect(issue).toBeHidden();
  await page.goForward();
  await expect(page.locator('#purchase-form')).toBeVisible();
  await expect(review).toBeHidden();
  await submit.click();
  await expect(review.locator('[data-edition-extra]:checked')).toHaveCount(0);
  await expect(pay).toContainText('990원');
  expect(attempts).toHaveLength(2);
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('이동운 입력 스크립트가 끊겨도 주문 없이 입력 화면을 다시 연다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 1280, height: 930 });
  await page.context().route('**/src/client/main.js*', route => route.abort(), { times: 1 });
  const errors = await openQuestionSite(page, baseURL, '/shop/move/#report-start', sandbox);
  const retry = page.getByRole('button', { name: '주문서 다시 불러오기' });
  await expect(retry).toBeInViewport();
  await expect(page.locator('#purchase-form')).toBeHidden();
  await checkScreen(page, 'move', 'offline');
  await retry.click();
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  await expect(retry).toHaveCount(0);
  expect(errors).toEqual([]);
  await expect(page.locator('#a-y')).toBeInViewport();
  await subject(page, 'a');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-order-price]')).toHaveText('990원');
  expect(sandbox.unexpected).toEqual([]);
});

for (const width of [390, 1280]) test(`결제수단 다시 불러오기 · 주문 확인과 직장운 선택 · ${width}px`, async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  sandbox.configError = true;
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(() => {
    window.audit = [];
    window.gtag = (type, name, params) => {
      if (type === 'event') window.audit.push([name, params.checkout_stage]);
    };
  });
  const errors = await openQuestionSite(page, baseURL, '/shop/bundle/', sandbox);
  const status = page.locator('[data-purchase-status]');
  await expect(status).toContainText('결제 연결을 확인하지 못했');
  await subject(page, 'a');
  const submit = page.locator('[data-purchase-submit]');
  await submit.click();
  const review = page.locator('[data-purchase-review]');
  const pay = review.locator('[data-purchase-pay]');
  await expect(pay).toBeDisabled();
  await expect(review.locator('[data-edition-options]')).toBeHidden();
  await status.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await checkScreen(page, 'bundle', 'config-error');
  const retry = page.getByRole('button', { name: '결제수단 다시 불러오기' });
  await expect(retry).toBeVisible();
  let attempts = 0;
  let release;
  const response = new Promise(resolve => { release = resolve; });
  await page.route(baseURL + '/api/commerce/config', async route => {
    attempts++;
    await response;
    await route.fulfill({ json: sandbox.config });
  });
  await retry.press('Enter');
  try {
    await expect(retry).toBeDisabled();
    await expect(pay).toBeDisabled();
    await page.keyboard.press('Enter');
  } finally { release(); }
  await expect(retry).toHaveCount(0);
  await expect(status).toContainText('테스트 결제');
  await expect(review.locator('[data-purchase-details]')).toContainText('가상하늘');
  await expect(review.locator('[data-method-choice]')).toHaveCount(sandbox.config.methods.length);
  await expect(review.locator('[data-edition-extra]').first()).toBeFocused();
  await expect(review.locator('[data-order-price]')).toHaveText('990원');
  await review.locator('[data-edition-extra=career]').check();
  await review.locator('[data-method-choice=card]').click();
  await expect(pay).toBeEnabled();
  await expect(pay).toContainText('1,490원');
  await expect(review.locator('[data-order-price]')).toHaveText('1,490원');
  await pay.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await checkScreen(page, 'bundle', 'config-recovered');
  expect(attempts).toBe(1);
  expect(await page.evaluate(() => window.audit.filter(([name]) => name === 'purchase_error' || name === 'edition_extra_view')))
    .toEqual([['purchase_error', 'configuration'], ['edition_extra_view', undefined]]);
  await page.goBack();
  await expect(page.locator('#a-y')).toHaveValue('1993');
  await submit.click();
  await expect(review.locator('[data-edition-extra]:checked')).toHaveCount(0);
  await expect(pay).toContainText('990원');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('결제수단 다시 불러오기 · 반복 오류와 가족 주문 수량 복원', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  sandbox.configError = true;
  await page.setViewportSize({ width: 320, height: 740 });
  const errors = await openQuestionSite(page, baseURL, '/shop/bundle/#family', sandbox);
  const retry = page.getByRole('button', { name: '결제수단 다시 불러오기' });
  const submit = page.locator('[data-purchase-submit]');
  const quantity = page.locator('#purchase-quantity');
  await quantity.fill('20');
  await expect(submit).toBeDisabled();
  sandbox.configError = false;
  const methods = sandbox.config.methods;
  sandbox.config.methods = 'card';
  await retry.click();
  await expect(retry).toBeEnabled();
  await expect(submit).toBeDisabled();
  await checkScreen(page, 'family', 'config-error');
  await expect(page.locator('[data-bundle-checkout] .purchase-method')).toBeHidden();
  await expect(submit).toBeHidden();
  await quantity.fill('1');
  await expect(submit).toBeVisible();
  await expect(submit).toBeEnabled();
  await quantity.fill('20');
  await expect(submit).toBeHidden();
  sandbox.config.methods = methods;
  await retry.click();
  await expect(page.locator('[data-bundle-checkout] [data-method-choice]').first()).toBeFocused();
  await expect(quantity).toHaveValue('20');
  await expect(submit).toContainText('15,840원');
  await expect(submit).toBeVisible();
  await expect(submit).toBeEnabled();
  await checkScreen(page, 'family', 'config-recovered');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('결제수단 다시 불러오기 · 직장운 무료 견본과 판매 중단 안내 유지', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  sandbox.configError = true;
  const errors = await openQuestionSite(page, baseURL, '/shop/career/', sandbox);
  await subject(page, 'a');
  await page.locator('[data-purchase-submit]').click();
  const preview = page.locator('[data-question-preview]');
  await expect(preview).toContainText('인정받기');
  sandbox.configError = false;
  sandbox.config.enabled = false;
  const retry = page.getByRole('button', { name: '결제수단 다시 불러오기' });
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.locator('[data-purchase-status]')).toBeFocused();
  await expect(page.locator('[data-purchase-status]')).toContainText('결제 준비 중');
  await expect(page.locator('[data-purchase-pay]')).toBeDisabled();
  await expect(page.locator('[data-purchase-pay]')).toBeHidden();
  await expect(preview).toContainText('인정받기');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('잘못된 생일과 결제수단이 비어 있어도 잘못된 주문을 만들지 않는다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  sandbox.config.methods = [];
  await page.setViewportSize({width: 320, height: 740});
  const errors = await openQuestionSite(page, baseURL, '/shop/career/', sandbox);
  expect(await page.evaluate(() => window.innerWidth)).toBe(320);
  const submit = page.locator('[data-purchase-submit]');
  await subject(page, 'a');
  await page.locator('#a-y').fill('1800');
  await submit.click();
  await expect(page.locator('#purchase-issue')).toBeVisible();
  await expect(page.locator('#a-y')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('#a-y').fill('1993');
  await expect(page.locator('#a-y')).not.toHaveAttribute('aria-invalid', 'true');
  await submit.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-purchase-review]')).toBeFocused();
  await expect(page.locator('[data-question-preview]')).toContainText('인정받기');
  await expect(page.locator('[data-purchase-status]')).toContainText('결제 준비 중');
  await expect(page.getByRole('button', { name: '결제수단 다시 불러오기' })).toHaveCount(0);
  await expect(page.locator('[data-purchase-pay]')).toBeHidden();
  await expect(page.locator('[data-purchase-pay]')).toBeDisabled();
  await checkScreen(page, 'career', 'unavailable');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

async function openLibrary(page, baseURL, width, failed = '') {
  const sandbox = sandboxConfig();
  const order = { id: 'fortune_00000000-0000-4000-8000-000000000045', productId: 'bundle_career',
    title: fortuneProduct('bundle_career').name, amount: 1490, quantity: 1, status: 'PENDING', canPay: true, mode: 'sandbox' };
  const state = { order, failed, reads: [], errors: [], unexpected: sandbox.unexpected };
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(() => {
    window.audit = [];
    window.gtag = (type, name) => { if (type === 'event') window.audit.push(name); };
    window.AUTHNICE = { requestPay() { throw new Error('결제창 호출 금지'); } };
  });
  state.errors = await openQuestionSite(page, baseURL, '/', sandbox);
  await page.route(baseURL + '/api/commerce/**', route => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice('/api/commerce/'.length);
    if (req.method() !== 'GET') return route.fallback();
    state.reads.push(path);
    if (state.failed === path) return route.fulfill({ status: 503, json: { message: '목 조회 오류' } });
    if (path === 'orders') return route.fulfill({ json: [order] });
    if (path === 'orders/' + order.id) return route.fulfill({ json: order });
    if (path === 'orders/' + order.id + '/report' && order.status === 'PAID') {
      return route.fulfill({ contentType: 'text/html', body: '<main>가상 운세책 본문</main>' });
    }
    if (path === 'config') return route.fulfill({ json: sandbox.config });
    return route.fallback();
  });
  await page.getByRole('button', { name: '전체 메뉴', exact: true }).click();
  await page.locator('#site-menu .fm-library').click();
  await expect(page).toHaveURL('/shop/orders/');
  return state;
}

for (const width of [390, 1280]) {
  test(`보관함 복구 · 목록과 결제수단 조회 실패 · ${width}px`, async ({ page, baseURL }) => {
    const state = await openLibrary(page, baseURL, width, 'orders');
    const list = page.locator('[data-purchase-orders]');
    await expect(page.locator('[data-purchase-error]')).toBeVisible();
    await checkScreen(page, 'orders', 'list-error');
    await expect(list).not.toContainText('불러오는 중');
    state.failed = 'config';
    await page.getByRole('button', { name: '구매 내역 다시 불러오기' }).press('Enter');
    await expect(list).toContainText('1,490원');
    await list.getByRole('link', { name: '주문 상태 확인' }).click();
    await expect(page.locator('[data-purchase-error]')).toBeVisible();
    await checkScreen(page, 'orders', 'config-error');
    state.failed = '';
    state.order.status = 'REVIEW';
    state.order.canPay = false;
    await page.getByRole('button', { name: '주문 상태 다시 확인' }).press('Enter');
    await expect(page.locator('[data-purchase-result-status]')).toContainText('승인 결과를 확인');
    await expect(page.locator('[data-purchase-error]')).toBeHidden();
    await expect(page.getByRole('button', { name: /결제 다시 시도/ })).toHaveCount(0);
    expect(state.reads.filter(path => path === 'config')).toHaveLength(1);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });

  test(`보관함 복구 · 재결제 직전 승인 확인 중으로 변경 · ${width}px`, async ({ page, baseURL }) => {
    const state = await openLibrary(page, baseURL, width);
    await page.getByRole('link', { name: '주문 상태 확인' }).click();
    await page.locator('#purchase-method').selectOption('card');
    state.order.status = 'REVIEW';
    state.order.canPay = false;
    await page.getByRole('button', { name: '1,490원 결제 다시 시도' }).click();
    await expect(page.locator('[data-purchase-result-status]')).toContainText('승인 결과를 확인');
    await expect(page.getByRole('button', { name: /결제 다시 시도/ })).toHaveCount(0);
    await checkScreen(page, 'orders', 'review');
    await expect(page.locator('[data-purchase-result-status]')).toBeFocused();
    state.order.status = 'PAID';
    await page.getByRole('button', { name: '주문 상태 다시 확인' }).click();
    await expect(page.locator('[data-purchase-download]')).toBeVisible();
    await expect(page.frameLocator('[data-purchase-report]').locator('main')).toHaveText('가상 운세책 본문');
    await expect(page.getByRole('navigation', { name: '구매한 풀이 2권' }).getByRole('link')).toHaveCount(2);
    expect(state.unexpected).toEqual([]);
    expect(await page.evaluate(() => window.audit.filter(name => ['payment_attempt', 'purchase'].includes(name)))).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test('보관함 복구 · 주문 조회 오류와 금액 변경 뒤 취소 시 결제하지 않는다', async ({ page, baseURL }) => {
  const state = await openLibrary(page, baseURL, 320);
  await page.getByRole('link', { name: '주문 상태 확인' }).click();
  const method = page.locator('#purchase-method');
  await method.selectOption('card');
  const retry = page.getByRole('button', { name: '1,490원 결제 다시 시도' });
  const check = page.getByRole('button', { name: '주문 상태 다시 확인' });
  state.failed = 'orders/' + state.order.id;
  await retry.click();
  await expect(page.locator('[data-purchase-error]')).toContainText('다시 결제하지');
  await expect(retry).toHaveCount(0);
  state.failed = '';
  await check.click();
  await expect(method).toHaveValue('card');
  state.order.amount = 1990;
  await retry.click();
  await expect(page.locator('[data-purchase-result-status]')).toContainText('주문 내용이 바뀌었어요');
  await expect(page.getByRole('button', { name: /결제 다시 시도/ })).toHaveCount(0);
  await checkScreen(page, 'orders', 'changed');
  state.order.status = 'CANCELLED';
  state.order.canPay = false;
  await check.click();
  await expect(page.locator('[data-purchase-result-note]')).toContainText('취소된 주문');
  await expect(method).toHaveCount(0);
  await expect(page.getByRole('button', { name: /결제 다시 시도/ })).toHaveCount(0);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(await page.evaluate(() => window.audit.filter(name => ['payment_attempt', 'purchase'].includes(name)))).toEqual([]);
});

test('오늘 보던 질문으로 진입해 비교하고, 추가 선택한 강화판들을 구분해서 읽는다', async ({ page, baseURL }) => {
  test.setTimeout(100000);
  const site = questionSite(baseURL);
  await page.setViewportSize({ width: 320, height: 810 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const orders = [];
  let paid, report;
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (url.origin !== baseURL) return route.abort();
    if (
      req.isNavigationRequest() &&
      (path === '/' || path === '/today/' || path === '/month/' || path.startsWith('/shop/'))
    ) {
      return route.fulfill({ contentType: 'text/html', body: site.render(path) });
    }
    if (path === '/api/commerce/config')
      return route.fulfill({ json: { enabled: true, mode: 'sandbox', methods: ['card'] } });
    if (path === '/api/commerce/orders' && req.method() === 'POST') {
      const input = req.postDataJSON();
      if (paid?.productId === 'bundle_career_love' && input.productId === 'career') return route.fulfill({ json: paid });
      orders.push(input);
      report = createFortuneReport(input);
      paid = {
        id: 'fortune_00000000-0000-0000-0000-000000000001',
        productId: input.productId,
        status: 'PAID',
        mode: 'sandbox',
        title: report.title,
        amount: report.product.price,
        quantity: 1,
      };
      return route.fulfill({ json: paid });
    }
    if (paid && path === '/api/commerce/orders/' + paid.id) return route.fulfill({ json: paid });
    if (paid && path === '/api/commerce/orders/' + paid.id + '/report')
      return route.fulfill({
        contentType: 'text/html',
        body: presentStoredReport({ html: report.reports[url.searchParams.get('reading') || 'book'] }),
      });
    return route.continue();
  });
  await page.goto('/today/');
  await page.evaluate(async (p) => {
    const profiles = await import('/src/client/profile.js');
    await profiles.save('a', p);
    await profiles.consumeProfileGuide();
  }, person);
  await page.evaluate(key => localStorage.setItem(key, 'popup'), POPUP_KEYS.group);
  await page.goto('/');
  await expect(page.locator('.ed-shelf')).toBeVisible();
  await expect(page.locator('[data-book-popup="home"]')).not.toBeVisible();
  await expect(page.locator('.m-photo')).toHaveCSS('background-image', /hero.webp/);
  await expect(page.locator('.m-zodiac a')).toHaveCount(12);
  await page.locator('[data-pick-edition=money]').click();
  await page.locator('#featured-money a').click();
  await expect(page.locator('[data-question-title]')).toContainText('단가');
  await page.locator('[data-purchase-submit]').click();
  const pay = page.locator('[data-purchase-pay]');
  await expect(pay).toContainText('990원');
  await pay.click();
  const frame = page.frameLocator('[data-purchase-report]');
  await expect(frame.locator('.ed-period')).toHaveCount(24);
  const otherMonth = frame.locator('[data-windows] select').nth(1);
  await otherMonth.selectOption('0');
  await expect(frame.locator('.ed-comparison')).toContainText('같은 달');
  await otherMonth.selectOption('23');
  await expect(frame.locator('.ed-comparison article')).toHaveCount(2);
  const fields = frame.locator('[data-worksheet] input');
  for (const [i, v] of ['100000', '10000', '3'].entries()) await fields.nth(i).fill(v);
  await frame.locator('[data-worksheet] button').click();
  await expect(frame.locator('output')).toContainText('30,000원');
  await expect(page.locator('[data-after-purchase] [data-question-link]')).toContainText('이직');
  await page.goto('/month/#compare');
  const selects = page.locator('[data-timing-compare] select');
  await selects.nth(1).selectOption('weekend');
  await selects.nth(0).selectOption('love');
  await expect(page.locator('.timing .answer')).toContainText('연애운');
  await expect(page.locator('.timing .answer')).toContainText(/\(토\)|\(일\)/);
  const first = await selects.nth(2).inputValue();
  await page.locator('[data-pin-days]').click();
  await page.goto('/');
  await page.locator('.q-resume a').click();
  await expect(selects.nth(2)).toHaveValue(first);
  await expect(selects.nth(0)).toHaveValue('love');
  await page.locator('[data-pin-days]').click();
  await page.goto('/today/');
  await page.locator('.seven-picks a[href="#reading-love"]').click();
  await page.locator('#reading-love [data-question-link="love"]').click();
  await expect(page.locator('[data-question-title]')).toContainText('연락');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-question-preview]')).toContainText('깊어지기');
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ productId: 'money', confirmedAmount: 990, start: isoDate(todayKST()) });
  await page.goto('/shop/career/');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-question-preview]')).toContainText('인정받기');
  await expect(pay).toContainText('990원');
  await page.goto('/shop/bundle/');
  await page.locator('[data-purchase-submit]').click();
  const extra = page.locator('[data-career-extra]');
  await expect(extra).not.toBeChecked();
  await extra.check();
  await expect(pay).toContainText('1,490원');
  await page.locator('[data-purchase-edit]').click();
  await page.locator('[data-purchase-submit]').click();
  await expect(extra).not.toBeChecked();
  await expect(pay).toContainText('990원');
  const allExtras = page.locator('[data-edition-extra]');
  await expect(allExtras).toHaveCount(7);
  for (const checkbox of await allExtras.all()) await checkbox.check();
  await expect(pay).toContainText('4,490원');
  await expect(page.locator('[data-edition-total]')).toContainText('7권 3,500원');
  for (const checkbox of await allExtras.all()) await checkbox.uncheck();
  await expect(pay).toContainText('990원');
  await page.locator('[data-edition-extra=love]').check();
  await expect(pay).toContainText('1,490원');
  await extra.check();
  await expect(pay).toContainText('1,990원');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await pay.click();
  await expect(frame.locator('#part-3')).toBeAttached();
  expect(orders[1]).toMatchObject({ productId: 'bundle_career_love', confirmedAmount: 1990 });
  await expect(page.locator('.q-download a')).toHaveCount(3);
  await page.locator('a[href*="&reading=love"]').click();
  await expect(frame.locator('body')).toContainText('연애운');
  await expect(page.locator('[data-purchase-download]')).toHaveText('연애운 PDF');
  await expect(page.locator('[data-purchase-download]')).toHaveAttribute('href', /reading=love$/);
  await page.locator('.q-download summary').click();
  await expect(page.locator('.q-download details a')).toHaveCount(2);
  await page.locator('a[href*="&reading=career"]').click();
  await expect(frame.locator('#map .d-map > div')).toHaveCount(24);
  expect(await frame.locator('body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.goto('/shop/career/');
  await page.locator('[data-purchase-submit]').click();
  await pay.click();
  await expect(frame.locator('#map .d-map > div')).toHaveCount(24);
  expect(orders).toHaveLength(2);
  expect(errors).toEqual([]);
});
