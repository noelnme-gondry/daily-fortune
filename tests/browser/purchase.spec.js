import { test, expect } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { DESIGN_KEY } from './helpers/design.js';
import { NICEPAY_PAYMENT_METHODS } from '../../src/domain/payment-methods.js';

const orderId = 'fortune_00000000-0000-4000-8000-000000000001';
const methods = NICEPAY_PAYMENT_METHODS.map(m => m.id);
test.beforeEach(async ({ page }) => {
  // 회귀 검증이 실제 결제 상점 설정에 영향을 주지 않도록 공개 설정만 고정한다.
  await page.route('**/api/commerce/config', route => route.fulfill({ json: { enabled: false, mode: 'sandbox', methods } }));
});
async function mockCheckout(page, enabledMethods = methods) {
  await page.route('**/api/commerce/config', route => route.fulfill({ json: { enabled: true, mode: 'sandbox', methods: enabledMethods } }));
  await page.addInitScript(() => {
    window.AUTHNICE = { requestPay(p) { window.__nicepayRequested = { method: p.method, amount: p.amount, orderId: p.orderId }; p.fnError(); } };
  });
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({ json: { id: orderId, status: 'PENDING', canPay: true } }));
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: { id: orderId, status: 'PENDING', amount: 990 } }));
  await page.route(`**/api/commerce/orders/${orderId}/payment`, route => route.fulfill({ json: { clientId: 'S2_browser_test', method: route.request().postDataJSON().method, amount: 990, orderId, goodsName: '운세 평생 사주', returnUrl: 'http://127.0.0.1:4176/api/commerce/nicepay/return' } }));
}
async function fillPerson(page, who, year = '1990') {
  await page.locator(`#${who}-y`).fill(year);
  await page.locator(`#${who}-m`).selectOption('5');
  await page.locator(`#${who}-d`).selectOption('17');
  const gender = page.locator(`[name="${who}-gender"][value="F"]`);
  if (await gender.count()) await gender.check();
}
test('홈 상품군은 두 개이고 각각 990원 단건 구매 경로로 연결된다', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('.home-purchases .fortune-product');
  await expect(cards).toHaveCount(2);
  for (const id of ['bundle', 'compatibility']) await expect(page.locator(`.home-purchases a[href="/shop/${id}/"]`)).toBeVisible();
  await page.locator('.home-purchases a[href="/shop/bundle/"]').click();
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('.shop-order-summary')).toContainText('990원');
});
test('B 주문 확인은 활성 설정에서 결제 수단을 노출하고 실제 결제 전 멈춘다', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
  await mockCheckout(page);
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await fillPerson(page, 'a');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('#purchase-method option')).toHaveText(NICEPAY_PAYMENT_METHODS.map(m => m.label));
  await expect(page.locator('#purchase-method option[value="samsungpayCard"]')).toHaveText('삼성페이(카드)');
  await expect(page.locator('#purchase-method option[value="bank"]')).toHaveText('계좌이체');
  await expect(page.locator('[data-purchase-pay]')).toBeEnabled();
  await expect(page.locator('[data-purchase-status]')).toContainText('테스트 결제');
});

test('B 운세책 미리보기는 동의 후 직장운 최고 달과 풀이를 보여주고 수정 시 초기화한다', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await fillPerson(page, 'a');
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await page.locator('[data-preview-options] summary').click();
  await page.locator('[data-preview-request]').click();
  const frame = page.frameLocator('[data-preview-summary] iframe');
  await expect(frame.locator('.book-month-card')).toHaveCount(1);
  await expect(frame.locator('.book-month-areas')).toContainText(/직장운 \d+점/);
  await expect(frame.locator('.book-month-bars span')).toHaveCount(7);
  await expect(page.locator('.shop-order-summary, .fortune-shop .shop-nav, .purchase-method:visible')).toHaveCount(0);
  await expect(page.locator('[data-purchase-status]')).toContainText('지금은 결제할 수 없어요');
  await expect(page.locator('[data-preview-request]')).toBeHidden();
  await page.locator('[data-purchase-edit]').click();
  await expect(page.locator('[data-preview-summary]')).toBeEmpty();
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await page.locator('[data-preview-options] summary').click();
  await expect(page.locator('[data-preview-request]')).toBeVisible();
});

for (const product of ['bundle', 'compatibility']) test(`${product}: 정보 입력에서 서버 미리보기·주문 확인까지, 결제 미설정 시 구매 차단`, async ({ page }) => {
  await page.goto(`/shop/${product}/`);
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await fillPerson(page, 'a');
  if (product === 'compatibility') await fillPerson(page, 'b', '1991');
  if (product === 'bundle') {
    await expect(page.locator('#purchase-year')).toBeHidden();
    await page.locator('[data-year-options] > summary').click();
    await expect(page.locator('#purchase-year')).toBeVisible();
  }
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await expect(page.locator('[data-purchase-review]')).toBeVisible();
  await page.locator('[data-preview-options] summary').click();
  await page.locator('[data-preview-request]').click();
  await expect(page.locator('[data-preview-summary]')).not.toBeEmpty();
  await expect(page.locator('#purchase-form')).toBeHidden();
  await expect(page.locator('[data-purchase-download]')).toHaveCount(0);
  await expect(page.locator('[data-purchase-pay]')).toBeDisabled();
  await page.getByRole('button', { name: '대상 수정' }).click();
  await expect(page.locator('#a-y')).toHaveValue('1990');
  await expect(page.locator('[data-purchase-person="a"] summary').first()).toBeFocused();
});
test('누락·존재하지 않는 날짜는 대상 확정 전에 안내한다', async ({ page }) => {
  await page.goto('/shop/lifetime/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await expect(page.locator('[data-purchase-error]')).toContainText('생년월일');
  await fillPerson(page, 'a'); await page.locator('#a-m').selectOption('2'); await page.locator('#a-d').selectOption('31');
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  await expect(page.locator('[data-purchase-error]')).toContainText('없습니다');
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
});
test('모의 승인: 서버가 돌려준 풀이만 결과에 표시하고 PDF로 내려받는다', async ({ page }) => {
  const html = '<!doctype html><html lang="ko"><title>구매 운세</title><main class="download-report" data-reading-version="2"><h1>검증된 상세 풀이</h1><p>음력 12월 풀이</p></main></html>';
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({ json: { id: orderId, status: 'PAID', title: '구매 운세', amount: 990 } }));
  await page.route(`**/api/commerce/orders/${orderId}/report*`, route => route.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await page.route(`**/api/commerce/orders/${orderId}/pdf`, route => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="fortune-test.pdf"' }, body: '%PDF-1.4' }));
  await page.goto(`/shop/result/?orderId=${orderId}`);
  await expect(page.locator('[data-purchase-result-status]')).toContainText('구매가 완료');
  await expect(page.frameLocator('[data-purchase-report]').getByRole('heading', { name: '검증된 상세 풀이' })).toBeVisible();
  await expect(page.locator('[data-purchase-download]')).toHaveText('PDF 받기');
  const downloaded = page.waitForEvent('download'); await page.locator('[data-purchase-download]').click();
  expect((await downloaded).suggestedFilename()).toBe('fortune-test.pdf');
});

test('미승인 주문에는 상세 풀이와 다운로드 버튼을 열지 않는다', async ({ page }) => {
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({ json: { id: orderId, status: 'PENDING', title: '승인 대기', amount: 990, canPay: false } }));
  await page.goto(`/shop/result/?orderId=${orderId}`);
  await expect(page.locator('[data-purchase-result-status]')).toContainText('완료되지');
  await expect(page.locator('[data-purchase-download]')).toBeHidden();
  await expect(page.locator('[data-purchase-report]')).toBeHidden();
});
test('320px에서도 상품 선택과 궁합 입력이 가로로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const url of ['/shop/', '/shop/compatibility/']) {
    await page.goto(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

for (const method of methods) test(`${method}: 선택한 결제수단이 서버 요청과 NICEPAY 호출까지 유지된다`, async ({ page }) => {
  await page.addInitScript(() => {
    window.paymentSteps = [];
    window.gtag = (cmd, event, data) => {
      if (cmd === 'event' && ['payment_attempt', 'add_payment_info'].includes(event)) window.paymentSteps.push([event, data.payment_type]);
    };
  });
  await mockCheckout(page);
  await page.goto('/shop/lifetime/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await fillPerson(page, 'a');
  await page.getByRole('button', { name: /주문 내용 확인/ }).click();
  const select = page.locator('[data-purchase-review]').getByLabel('결제수단', { exact: true });
  await expect(select.locator('option')).toHaveCount(methods.length);
  await select.selectOption(method);
  const button = page.getByRole('button', { name: '동의하고 990원 결제하기', exact: true });
  await expect(button).toBeEnabled();
  const requested = page.waitForRequest(r => r.url().endsWith(`/orders/${orderId}/payment`));
  await button.click();
  expect((await requested).postDataJSON()).toEqual({ method });
  await expect.poll(() => page.evaluate(() => window.__nicepayRequested)).toEqual({ method, amount: 990, orderId });
  expect(await page.evaluate(() => window.paymentSteps)).toEqual([['payment_attempt', method], ['add_payment_info', method]]);
  await expect(button).toBeEnabled();
});

for (const [initial, next] of [['kakaopay', 'naverpayCard'], ['samsungpayCard', 'bank']]) test(`미결제 주문도 설정된 수단만 표시하고 ${initial}에서 ${next}로 변경할 수 있다`, async ({ page }) => {
  await mockCheckout(page, [initial, next]);
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({ json: { id: orderId, status: 'PENDING', amount: 990, title: '평생 사주', canPay: true } }));
  await page.goto(`/shop/result/?orderId=${orderId}`);
  const select = page.getByLabel('결제수단', { exact: true });
  await expect(select.locator('option')).toHaveCount(2);
  await expect(select).toHaveValue(initial);
  await select.selectOption(next);
  await page.getByRole('button', { name: '990원 결제 다시 시도', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__nicepayRequested)).toEqual({ method: next, amount: 990, orderId });
  await expect(select).toBeEnabled();
});

test('묶음 2명 이상은 수량만 고르고 출생 정보 없이 바로 결제한다', async ({ page }) => {
  await mockCheckout(page);
  const requests = [];
  await page.route('**/api/commerce/orders', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: orderId, status: 'PENDING', amount: 15840 } });
  });
  await page.route('**/api/commerce/orders/*/payment', route => route.fulfill({ json: { amount: 15840, method: route.request().postDataJSON().method, orderId, goodsName: '내 운세책 · 20명' } }));
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  const quantity = page.getByRole('spinbutton', { name: '구매 수량 (명)' });
  await expect(quantity).toHaveValue('1');
  await expect(page.locator('[data-purchase-person="a"]')).toBeVisible();
  await page.getByRole('button', { name: '수량 늘리기' }).click();
  await expect(quantity).toHaveValue('2');
  await expect(page.locator('[data-purchase-person="a"]')).toBeHidden();
  await expect(page.getByRole('button', { name: '동의하고 1,980원 결제하기' })).toBeVisible();
  await expect(page.locator('[data-bundle-checkout]')).toContainText('선택권 2개');
  await page.getByRole('button', { name: '수량 줄이기' }).click();
  await expect(page.getByRole('button', { name: /주문 내용 확인/ })).toBeVisible();
  for (const [q, total] of [[19, '18,810'], [21, '16,632'], [30, '23,760'], [20, '15,840']]) {
    await quantity.fill(String(q));
    await expect(page.locator('[data-quantity-price]')).toContainText(total + '원');
  }
  await quantity.fill('101');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-purchase-error]')).toContainText('1~100명');
  expect(requests).toHaveLength(0);
  await quantity.fill('20');
  await page.locator('[data-bundle-checkout]').getByLabel('결제수단', { exact: true }).selectOption('kakaopay');
  await page.getByRole('button', { name: '동의하고 15,840원 결제하기' }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toMatchObject({ productId: 'bundle', quantity: 20, purchaseConsent: true });
  expect(requests[0].people).toBeUndefined();
  await expect.poll(() => page.evaluate(() => window.__nicepayRequested)).toEqual({ method: 'kakaopay', amount: 15840, orderId });
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  const retry = page.getByRole('button', { name: '동의하고 15,840원 결제하기' });
  await expect(retry).toBeEnabled();
  const next = page.waitForRequest(r => r.url().endsWith(`/orders/${orderId}/payment`));
  await retry.click();
  await next;
  expect(requests).toHaveLength(1);
});

function xlsx(rows) {
  const cell = (v, c, r) => `<c r="${String.fromCharCode(65 + c)}${r}" t="inlineStr"><is><t>${v}</t></is></c>`;
  return Buffer.from(zipSync({
    'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="명단" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, c, r + 1)).join('')}</row>`).join('')}</sheetData></worksheet>`),
  }));
}
test('선택권 묶음: 한 사람씩 입력하면 선택권이 줄고, 명단 파일을 올리면 그 인원의 PDF를 내려받는다', async ({ page }) => {
  const order = { id: orderId, status: 'PAID', productId: 'bundle', credits: true, quantity: 3, remaining: 3, members: [], title: '내 운세책 · 3명', amount: 2970, targetYear: 2027, mode: 'sandbox' };
  const posted = [];
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({ json: order }));
  await page.route(`**/api/commerce/orders/${orderId}/members`, route => {
    const { people, privacyConsent } = route.request().postDataJSON();
    posted.push(people);
    if (!privacyConsent || people.length > order.remaining) return route.fulfill({ status: 409, json: { message: '남은 선택권을 확인해 주세요.' } });
    const added = people.map((p, i) => ({ index: order.members.length + i + 1, name: p.name }));
    order.members = [...order.members, ...added]; order.remaining -= added.length;
    return route.fulfill({ status: 201, json: { added, quantity: 3, remaining: order.remaining } });
  });
  await page.route(`**/api/commerce/orders/${orderId}/report*`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ko"><main class="download-report" data-reading-version="2"><h1>엄마의 평생 사주</h1></main></html>' }));
  const zips = [];
  await page.route(`**/api/commerce/orders/${orderId}/pdf-zip*`, route => { zips.push(new URL(route.request().url()).search); return route.fulfill({ contentType: 'application/zip', headers: { 'content-disposition': 'attachment; filename="fortune-bundle.zip"' }, body: Buffer.from(zipSync({ '2. 아빠.pdf': strToU8('%PDF-') })) }); });

  await page.goto(`/shop/result/?orderId=${orderId}`);
  await expect(page.locator('[data-credits-remaining]')).toHaveText('3');
  await expect(page.locator('[data-purchase-report]')).toBeHidden();
  await expect(page.getByRole('link', { name: '엑셀 템플릿 받기' })).toHaveAttribute('href', '/api/commerce/roster-template.xlsx');
  const template = await page.request.get('/api/commerce/roster-template.xlsx');
  expect(template.headers()['content-disposition']).toContain('xlsx');

  // 한 사람 입력: 이름이 없으면 등록하지 않는다.
  await fillPerson(page, 'r');
  await page.getByRole('button', { name: '선택권 1개 쓰고 운세 열기' }).click();
  await expect(page.locator('#credit-input-error')).toContainText('이름을 입력');
  await expect(page.locator('#r-name')).toBeFocused();
  expect(posted).toHaveLength(0);
  await page.locator('#r-name').fill('엄마');
  await page.locator('[data-consent=person] input').check();
  await page.getByRole('button', { name: '선택권 1개 쓰고 운세 열기' }).click();
  await expect(page).toHaveURL(/member=1/);
  expect(posted[0]).toEqual([expect.objectContaining({ name: '엄마', y: 1990, m: 5, d: 17, gender: 'F' })]);
  await expect(page.locator('[data-purchase-result-title]')).toHaveText('1. 엄마의 운세책');
  await expect(page.frameLocator('[data-purchase-report]').getByRole('heading', { name: '엄마의 평생 사주' })).toBeVisible();
  await expect(page.getByRole('link', { name: '엄마 PDF 받기' })).toHaveAttribute('href', `/api/commerce/orders/${orderId}/members/1/pdf`);
  await page.getByRole('link', { name: '← 선택권 2개 남음 · 다른 사람 등록하기' }).click();
  await expect(page.locator('[data-credits-remaining]')).toHaveText('2');

  // 명단 파일: 예시 줄은 빼고, 남은 선택권보다 많으면 막는다.
  const header = ['이름', '생년월일', '양력/음력', '윤달(선택)', '성별', '태어난 시각'];
  const example = ['예시) 김하늘', '1990-05-17', '양력', '', '여', '14:30'];
  const rows = [['아빠', '1960-01-02', '양력', '', '남', '모름'], ['동생', '1994-03-09', '음력', '', '여', '묘시'], ['넷째', '1999-09-09', '양력', '', '남', '07:10']];
  await page.getByLabel('작성한 명단 파일 (.xlsx, .csv)').setInputFiles({ name: '명단.xlsx', mimeType: 'application/octet-stream', buffer: xlsx([header, example, ...rows]) });
  await expect(page.locator('[data-credit-file-status]')).toContainText('등록할 사람 3명 · 오류 0줄 · 예시 1줄 제외 · 남은 선택권 2개');
  await expect(page.locator('[data-credit-file-errors]')).toContainText('1명 많습니다');
  await expect(page.locator('[data-credit-upload]')).toBeDisabled();
  // 새 다섯 열 양식의 같은 이름 두 줄을 화면에서 각각 확정한다.
  const newHeader = header.filter((_, i) => i !== 3);
  const lunarRow = ['같은이름', '2023-02-01', '음력', '남', '묘시'];
  await page.locator('#credit-file').setInputFiles({ name: '명단.xlsx', mimeType: 'application/octet-stream', buffer: xlsx([newHeader, lunarRow, lunarRow]) });
  await expect(page.locator('[data-credit-file-status]')).toContainText('생일 선택 필요 2명');
  const first = page.getByLabel('2행 · 같은이름님의 생일');
  await expect(first).toContainText('2023-02-20');
  await expect(first).toContainText('2023-03-22');
  await first.selectOption('false');
  await expect(page.locator('[data-credit-upload]')).toBeDisabled();
  await page.getByLabel('3행 · 같은이름님의 생일').selectOption('true');
  const agree = page.locator('[data-consent=file] input');
  await agree.check();
  await expect(page.locator('[data-credit-upload]')).toBeEnabled();
  await expect(page.locator('[data-credit-preview] li')).toHaveText([
    '같은이름 · 음력 평달 2023.2.1 · 남 · 묘시 · 05:30~07:30',
    '같은이름 · 음력 윤달 2023.2.1 · 남 · 묘시 · 05:30~07:30',
  ]);
  await first.selectOption('');
  await expect(page.locator('[data-credit-upload]')).toBeDisabled();
  await page.getByLabel('작성한 명단 파일 (.xlsx, .csv)').setInputFiles({ name: '명단.csv', mimeType: 'text/csv', buffer: Buffer.from('﻿' + [header, example, ...rows.slice(0, 2)].map(r => r.join(',')).join('\r\n')) });
  const upload = page.getByRole('button', { name: '2명 등록하고 PDF 만들기 (선택권 2개 사용)' });
  await expect(agree).not.toBeChecked();
  await agree.check();
  await expect(upload).toBeEnabled();
  await expect(page.locator('[data-credit-preview] li')).toHaveText([
    '아빠 · 양력 1960.1.2 · 남 · 시간 모름',
    '동생 · 음력 평달 1994.3.9 · 여 · 묘시 · 05:30~07:30',
  ]);
  const download = page.waitForEvent('download');
  await upload.click();
  expect((await download).suggestedFilename()).toBe('fortune-bundle.zip');
  expect(posted[1].map(p => p.name)).toEqual(['아빠', '동생']);
  expect(zips).toEqual(['?from=2&to=3']);
  await expect(page.locator('[data-credits-remaining]')).toHaveText('0');
  await expect(page.locator('[data-credit-actions]')).toBeHidden();
  await expect(page.locator('[data-credit-members] li')).toHaveCount(3);
  await expect(page.getByRole('link', { name: '전체 3명 PDF 다운로드 (ZIP)' })).toHaveAttribute('href', `/api/commerce/orders/${orderId}/pdf-zip`);
  await expect(page.getByRole('link', { name: '방금 등록한 2명 PDF 다운로드 (ZIP)' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('구매 보관함은 선택권 주문의 남은 수량과 등록 화면을 보여 준다', async ({ page }) => {
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: [{ id: orderId, status: 'PAID', productId: 'bundle', credits: true, quantity: 20, used: 3, remaining: 17, title: '내 운세책 · 20명', amount: 15840 }] }));
  await page.goto('/shop/orders/');
  await expect(page.locator('.purchase-order')).toContainText('남은 선택권 17개 · 20개 중 3개 사용');
  await expect(page.getByRole('link', { name: '사람 등록·PDF 받기' })).toHaveAttribute('href', `/shop/result/?orderId=${orderId}`);
});

test('확인 중인 선택권은 새 결제창 대신 기존 주문을 안내한다', async ({ page }) => {
  await mockCheckout(page);
  await page.route('**/api/commerce/orders', route => route.fulfill({status:409, json:{
    message:'기존 주문을 확인해 주세요.', creditOrder:orderId,
  }}));
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '수량 늘리기' }).click();
  await page.getByRole('button', {name:'동의하고 1,980원 결제하기'}).click();
  await expect(page.getByRole('link', {name:'기존 선택권 주문 확인하기'})).toHaveAttribute('href', '/shop/result/?orderId=' + orderId);
  expect(await page.evaluate(() => window.__nicepayRequested)).toBeUndefined();
});

test('다른 탭의 선택권 결제는 기존 주문을 안내하고 취소가 확인된 뒤에만 새 주문을 만든다', async ({page}) => {
  await mockCheckout(page);
  let created = 0, prepared = 0;
  const nextId = orderId.replace(/1$/, '2');
  await page.route('**/api/commerce/orders', route => route.fulfill({json:{
    id: ++created === 1 ? orderId : nextId, status:'PENDING', amount:1980,
  }}));
  await page.route('**/api/commerce/orders/*/payment', route => {
    if (++prepared === 1) return route.fulfill({status:503, json:{}});
    return route.fulfill({status:409, json:{creditOrder: prepared === 4 ? nextId : orderId,
      message:['', '', '기존 결제 확인 중', '기존 주문 취소됨', '새 주문 확인 중'][prepared], creditCancelled:prepared === 3}});
  });
  await page.goto('/shop/bundle/');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name:'수량 늘리기' }).click();
  const submit = page.getByRole('button', {name:'동의하고 1,980원 결제하기'});
  for (const message of ['결제를 준비하지 못했어요', '기존 결제 확인 중', '기존 주문 취소됨', '새 주문 확인 중']) {
    await submit.click();
    await expect(page.locator('[data-purchase-error]')).toContainText(message);
    expect(created).toBe(prepared === 4 ? 2 : 1);
    if (prepared > 1) await expect(page.getByRole('link', {name:'기존 선택권 주문 확인하기'}))
      .toHaveAttribute('href', '/shop/result/?orderId=' + (prepared === 4 ? nextId : orderId));
  }
  expect(await page.evaluate(() => window.__nicepayRequested)).toBeUndefined();
});

test('파일의 양력과 음력 중복은 원본 행을 확인하고 복귀 후 동의를 다시 받는다', async ({page}) => {
  const order = { id:orderId, productId:'bundle', credits:true, status:'PAID', title:'내 운세책', amount:2970,
    targetYear:2027, tojeongYear:2027, quantity:3, remaining:3, members:[] };
  const posts = [];
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({json:order}));
  await page.route(`**/api/commerce/orders/${orderId}/members`, route => {
    posts.push(route.request().postDataJSON());
    return route.fulfill({status:409,json:{message:'중복 확인', repeatMembers:{positions:[1,2], confirmation:'b'.repeat(64)}}});
  });
  await page.goto('/shop/result/?orderId=' + orderId);
  await expect(page.locator('[data-credits-remaining]')).toHaveText('3');
  await page.locator('#credit-file').setInputFiles({ name:'test.csv', mimeType:'text/csv',
    buffer:Buffer.from('이름,생년월일,양력/음력,윤달,성별,태어난 시각\n가람,1990-05-17,양력,,여,모름\n\n가람,1990-04-23,음력,평달,여,모름') });
  const duplicate = page.locator('[data-credit-duplicates] input');
  const consent = page.locator('[data-consent=file] input').first();
  const upload = page.locator('[data-credit-upload]');
  await expect(page.locator('#credit-duplicate-lines')).toContainText('2행, 4행');
  await expect(consent).toBeDisabled();
  await expect(upload).toBeDisabled();
  await duplicate.check();
  await consent.check();
  await upload.click();
  const repeat = page.locator('[data-credit-repeat]');
  await repeat.check();
  await expect(upload).toBeEnabled();
  expect(posts[0].confirmedDuplicates).toEqual([[1, 2]]);
  await page.evaluate(() => {
    window.dispatchEvent(new window.PageTransitionEvent('pagehide', { persisted:true }));
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted:true }));
  });
  await expect(duplicate).not.toBeChecked();
  await expect(consent).not.toBeChecked();
  await expect(repeat).toHaveCount(0);
  await expect(upload).toBeDisabled();
  expect(posts).toHaveLength(1);
});

for (const batch of [false, true]) test(`등록된 사람 추가 차감은 다시 확인한다 · ${batch ? '파일' : '한 명'}`, async ({page}) => {
  const order = { id:orderId, productId:'bundle', credits:true, status:'PAID', title:'내 운세책', amount:2970,
    targetYear:2027, tojeongYear:2027, quantity:3, remaining:2, members:[{index:1,name:'가람'}] };
  const confirmation = 'd'.repeat(64), posts = [];
  await page.route(`**/api/commerce/orders/${orderId}`, route => route.fulfill({json:order}));
  await page.route(`**/api/commerce/orders/${orderId}/members`, route => {
    const data = route.request().postDataJSON();
    posts.push(data);
    if (!data.repeatConfirmation) return route.fulfill({status:409,json:{
      message:'추가 차감 확인', repeatMembers:{positions:[1], confirmation},
    }});
    return route.fulfill({status:201,json:{added:[{index:2,name:'가람'}], remaining:1}});
  });
  await page.goto('/shop/result/?orderId=' + orderId);
  await expect(page.locator('[data-credits-remaining]')).toHaveText('2');
  const section = page.locator(batch ? '[data-consent=file]' : '[data-consent=person]');
  const button = page.locator(batch ? '[data-credit-upload]' : '[data-credit-submit]');
  if (batch) {
    await page.locator('#credit-file').setInputFiles({ name:'test.csv', mimeType:'text/csv',
      buffer:Buffer.from('이름,생년월일,달력,성별,태어난 시각\n가람,1990-05-17,양력,여,모름') });
  } else {
    await fillPerson(page, 'r');
    await page.locator('#r-name').fill('가람');
  }
  await section.locator('input').first().check();
  await button.click();
  const check = section.locator('[data-credit-repeat]');
  await expect(check).toBeFocused();
  await expect(section).toContainText(batch ? '2행' : '가람');
  await expect(button).toBeDisabled();
  await expect(page.locator('[data-credits-remaining]')).toHaveText('2');
  if (!batch) {
    await page.locator('#r-name').fill('다른사람');
    await expect(check).toHaveCount(0);
    await page.locator('#r-name').fill('가람');
    await section.locator('input').first().check();
    await button.click();
    await expect(check).not.toBeChecked();
  }
  await check.check();
  await button.click();
  await expect.poll(() => posts.at(-1)?.repeatConfirmation).toBe(confirmation);
  expect(posts[0].repeatConfirmation).toBeUndefined();
});
