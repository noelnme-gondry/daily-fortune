import { test, expect } from '@playwright/test';
import { createSite } from '../../src/site/render.js';
import { bundleId } from '../../src/domain/fortune-products.js';
import { NICEPAY_PAYMENT_METHODS } from '../../src/domain/payment-methods.js';

const methods = NICEPAY_PAYMENT_METHODS.map(m => m.id);
const id = 'fortune_00000000-0000-4000-8000-000000000104';
const resultPath = '/shop/result/?orderId=' + id;
test.describe.configure({ timeout: 120000 });
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });

// 렌더러·브라우저 동작과 모의 결제창만 사용한다. 외부 SDK와 실상점에는 요청을 보내지 않는다.
async function fixture(page, baseURL, userAgent = '') {
  const original = { ...process.env };
  let site;
  try {
    process.env.FORTUNE_QUESTION_PRODUCTS = process.env.FORTUNE_PAID_READINGS = '1';
    process.env.ADSENSE_CLIENT = 'off';
    site = createSite({ site:baseURL, assets:{ css:'/src/styles/main.css', js:'/src/client/main.js' } });
  } finally {
    for (const key of ['FORTUNE_QUESTION_PRODUCTS','FORTUNE_PAID_READINGS','ADSENSE_CLIENT']) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
  const state = {
    loads:0, requests:[], windows:[], errors:[],
    order:{ id, productId:'bundle', amount:990, quantity:1, status:'PENDING', canPay:true, title:'내 운세책', targetYear:2027, tojeongYear:2027 },
  };
  page.on('pageerror', e => state.errors.push(e.message));
  await page.addInitScript(ua => {
    if (ua) Object.defineProperty(navigator, 'userAgent', { value:ua });
    window.metrics = [];
    window.gtag = (kind,name,params) => { if (kind === 'event') window.metrics.push({ name, ...params }); };
    window.payments = [];
    window.cancelCode = 'I002';
  }, userAgent);
  const intercept = url => url.origin !== baseURL || url.pathname.startsWith('/api/commerce/') || url.pathname.startsWith('/shop/');
  await page.route(intercept, route => {
    const request = route.request(), url = new URL(request.url());
    if (url.href === 'https://pay.nicepay.co.kr/v1/js/') {
      state.loads++;
      return route.fulfill({ contentType:'text/javascript', body:`window.AUTHNICE = { requestPay(p) {
        window.payments.push({method:p.method, amount:p.amount});
        p.fnError({errorCode:window.cancelCode});
      } };` });
    }
    if (url.origin !== baseURL) return route.abort();
    if (request.isNavigationRequest()) return route.fulfill({ contentType:'text/html', body:site.render(url.pathname) });
    if (!url.pathname.startsWith('/api/commerce/')) return route.fallback();
    const path = url.pathname.slice('/api/commerce'.length);
    if (path === '/config') return route.fulfill({ json:{ enabled:true, mode:'sandbox', methods } });
    if (path === '/orders/' + id) return route.fulfill({ json:state.order });
    if (path === '/orders' && request.method() === 'GET') return route.fulfill({ json:[state.order] });
    if (path === '/orders' && request.method() === 'POST') {
      const input = request.postDataJSON();
      state.requests.push(input);
      const amount = input.confirmedAmount ?? 990 * (input.quantity ?? 1);
      state.order = { ...state.order, productId:input.productId, quantity:input.quantity ?? 1, amount };
      return route.fulfill({ json:{ id, productId:input.productId, amount, status:'PENDING', canPay:true } });
    }
    if (path === '/orders/' + id + '/payment') {
      const { method } = request.postDataJSON();
      state.windows.push(method);
      return route.fulfill({ json:{ orderId:id, amount:state.order.amount, method } });
    }
    state.errors.push(path);
    return route.abort();
  });
  return state;
}

async function orderFormReady(page) {
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true', { timeout:30000 });
}

async function submitPerson(page) {
  await orderFormReady(page);
  await page.locator('#a-y').fill('1993');
  await page.locator('#a-m').selectOption('6');
  await page.locator('#a-d').selectOption('7');
  await page.locator('[name=a-gender][value=F]').check();
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-purchase-pay]')).toBeEnabled();
}

const events = (page, name) => page.evaluate(n => window.metrics.filter(e => e.name === n), name);

test('무료 견본 중단·시간 초과 후 남은 응답은 버리고 같은 견적으로 한 번만 결제한다', async ({ page, baseURL }) => {
  const state = await fixture(page, baseURL);
  await page.clock.install();
  await page.goto('/shop/bundle/?fresh=1#report-start');
  await submitPerson(page);
  await page.evaluate(() => {
    const fetch = window.fetch.bind(window);
    window.finish = [];
    window.fetch = (url, init) => {
      if (url !== '/api/commerce/preview') return fetch(url, init);
      if (window.offlinePreview) return Promise.reject(new TypeError('offline'));
      return new Promise(resolve => window.finish.push(() => resolve(window.Response.json({ summary:'늦게 도착한 견본' }))));
    };
  });
  const pay = page.locator('[data-purchase-pay]');
  const preview = page.locator('[data-preview-request]');
  await page.locator('[data-preview-options] summary').click();
  await preview.click();
  await expect(pay).toBeDisabled();
  await page.locator('[data-preview-stop]').click();
  await expect(pay).toBeEnabled();
  await preview.click();
  await page.clock.fastForward(10001);
  await expect(page.locator('[data-preview-progress]')).toContainText('10초');
  await expect(page.locator('[data-purchase-edit]')).toBeEnabled();
  await expect(pay).toBeEnabled();
  await page.evaluate(() => { window.offlinePreview = true; });
  await preview.click();
  await expect(page.locator('[data-purchase-error]')).toContainText('연결을 확인');
  await expect(pay).toBeEnabled();
  await page.evaluate(() => window.finish.forEach(fn => fn()));
  await expect(page.locator('[data-preview-summary]')).toBeEmpty();
  await expect(page.locator('[data-purchase-details]')).toContainText('1993');
  expect(state.loads).toBe(0);
  await pay.click();
  await expect(pay).toBeEnabled();
  expect(state.requests).toHaveLength(1);
  expect(state.windows).toHaveLength(1);
  expect(state.errors).toEqual([]);
});

for (const ua of ['iPhone Version/17.0 Safari/605.1', 'Android Chrome/130.0', 'iPhone NAVER', 'Android KAKAOTALK']) {
  test('모의 SDK 결제수단 5개 990원·1,490원과 복귀 안내 · ' + ua, async ({ page, baseURL }) => {
    const state = await fixture(page, baseURL, ua);
    await page.goto('/shop/bundle/?fresh=1#report-start');
    await submitPerson(page);
    const pay = page.locator('[data-purchase-pay]');
    const review = page.locator('[data-purchase-review]');
    await expect(review.locator('[data-method-choice]')).toHaveCount(5);
    await expect(page.locator('[data-app-storage]:visible')).toHaveCount(/NAVER|KAKAOTALK/.test(ua) ? 1 : 0);
    expect(state.loads).toBe(0);
    for (const amount of [990, 1490]) {
      if (amount === 1490) await review.locator('[data-edition-extra]:visible').first().check();
      await pay.scrollIntoViewIfNeeded();
      await expect.poll(() => events(page, 'quote_view')).toHaveLength(amount === 990 ? 1 : 2);
      for (const method of methods) {
        await review.locator(`[data-method-choice="${method}"]`).click();
        await page.evaluate(code => { window.cancelCode = code; }, amount === 990 ? 'I002' : 'I006');
        await pay.click();
        await expect(pay).toBeEnabled();
        await expect(page.locator('[data-purchase-error]')).toContainText(amount === 990 ? '취소' : '오류');
        expect(await page.evaluate(() => window.payments.at(-1))).toEqual({ method, amount });
      }
    }
    expect(state.loads).toBe(1);
    expect(state.windows).toHaveLength(10);
    const timings = await events(page, 'checkout_timing');
    expect(timings).toHaveLength(10);
    expect(timings.every(e => e.request_pay_ms >= Math.max(e.order_ready_ms, e.sdk_ready_ms))).toBe(true);
    expect(await events(page, 'quote_view')).toHaveLength(2);
    expect(await events(page, 'payment_window_cancel')).toHaveLength(5);
    expect(state.errors).toEqual([]);
  });
}

test('가족 견적은 직접 전환만 허용하며 수량·가격·재노출 집계가 일치한다', async ({ page, baseURL }) => {
  const state = await fixture(page, baseURL);
  await page.goto('/shop/bundle/?fresh=1#report-start');
  await orderFormReady(page);
  const quantity = page.locator('#purchase-quantity');
  const submit = page.locator('[data-purchase-submit]');
  await page.locator('#a-y').fill('1990');
  await page.evaluate(() => { location.hash = 'family'; });
  await expect(quantity).toHaveValue('1');
  await page.locator('.order-group').filter({ has:quantity }).locator('summary').first().click();
  const switcher = page.locator('[data-family-quote]');
  page.once('dialog', dialog => dialog.dismiss());
  await switcher.click();
  await expect(quantity).toHaveValue('1');
  page.once('dialog', dialog => dialog.accept());
  await switcher.click();
  await expect(quantity).toHaveValue('2');
  await expect(submit).toContainText('1,980원');
  await submit.scrollIntoViewIfNeeded();
  await expect.poll(() => events(page, 'quote_view')).toMatchObject([{ quantity_band:'2_19', value:1980 }]);
  await quantity.fill('20');
  await submit.scrollIntoViewIfNeeded();
  await expect.poll(() => events(page, 'quote_view')).toHaveLength(2);
  expect((await events(page, 'quote_view')).at(-1)).toMatchObject({ quantity_band:'20_plus', value:15840 });
  await page.reload();
  await orderFormReady(page);
  await expect(submit).toContainText('15,840원');
  await submit.scrollIntoViewIfNeeded();
  expect(await events(page, 'quote_view')).toHaveLength(0);
  expect(state.requests).toHaveLength(0);
  expect(state.errors).toEqual([]);
});

test('만료 주문에서 구성만 복원하고 당일 견적·동의와 사용자를 새로 확인한다', async ({ page, baseURL }) => {
  const state = await fixture(page, baseURL);
  Object.assign(state.order, { canPay:false, reason:'date_changed', productId:bundleId(['love','money']), amount:1 });
  await page.goto(resultPath);
  const restore = page.getByRole('button', { name:'이전 구성 불러오기' });
  await restore.click();
  await orderFormReady(page);
  await expect(page.locator('[data-restored-items]')).toContainText('1,990원');
  await expect(page.locator('#a-y')).toHaveValue('');
  await submitPerson(page);
  await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(2);
  await expect(page.locator('[data-purchase-pay]')).toContainText('1,990원');
  await page.locator('[data-purchase-edit]').click();
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
  Object.assign(state.order, { productId:'bundle', quantity:20, credits:true, reason:'expired' });
  await page.goto(resultPath);
  await restore.click();
  await orderFormReady(page);
  await expect(page.locator('#purchase-quantity')).toHaveValue('20');
  await expect(page.locator('[data-purchase-submit]')).toContainText('15,840원');
  await expect(page.locator('#a-y')).toHaveValue('');
  state.order.reason = 'payment_review';
  await page.goto(resultPath);
  await expect(page.locator('[data-purchase-result-status]')).toContainText('승인 결과', { timeout:30000 });
  await expect(restore).toHaveCount(0);
  expect(state.loads).toBe(0);
  expect(state.requests).toHaveLength(0);
  expect(state.errors).toEqual([]);
});

test('원주문 재시도 견적은 신규와 구분하고 확인 중으로 바뀌면 창을 열지 않는다', async ({ page, baseURL }) => {
  const state = await fixture(page, baseURL, 'Android KAKAOTALK');
  await page.goto(resultPath);
  const retry = page.getByRole('button', { name:/결제 다시 시도/ });
  await expect(retry).toBeEnabled({ timeout:30000 });
  await retry.scrollIntoViewIfNeeded();
  await expect(page.locator('[data-app-storage]')).toBeVisible();
  await expect.poll(() => events(page, 'quote_view')).toMatchObject([{ checkout_type:'retry', value:990 }]);
  state.order.canPay = false;
  state.order.reason = 'payment_review';
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.locator('[data-purchase-result-status]')).toContainText('승인 결과', { timeout:30000 });
  expect(state.windows).toHaveLength(0);
  expect(state.errors).toEqual([]);
});
