import { test, expect } from '@playwright/test';
import { completeProfile } from './helpers/profile.js';
import { DESIGN_KEY } from './helpers/design.js';
import { createFortuneReport } from '../../src/server/fortune-report.js';
import { READING_CHAPTERS } from '../../src/domain/premium-reading.js';
import { presentStoredReport } from '../../src/server/premium-report.js';
import { lifeView } from '../../src/client/life-tool.js';
import { buildChart, lifetime, todayKST } from '../../src/engine/index.js';

const today = { y: 2026, m: 11, d: 16 };
const person = { name: '구매 검증', calendar: 'solar', y: 1990, m: 5, d: 17, gender: 'M', noTime: true, timeMode: 'exact' };
const ids = ['tojeong', 'lifetime', 'compatibility', 'annual'];
const report = id => createFortuneReport({ productId: id, people: id === 'compatibility' ? [person, { ...person, name: '두 번째', gender: 'F', y: 1991 }] : [person], targetYear: id === 'annual' ? today.y + 1 : 2026, privacyConsent: true }, today);
async function mockOrder(page, productId, { status = 'PAID', mode = 'live', reportStatus = 200, html } = {}) {
  const r = report(productId), id = `fortune_00000000-0000-4000-8000-00000000000${ids.indexOf(productId) + 1}`;
  const order = { id, productId, status, mode, amount: 990, targetYear: r.normalized.targetYear, title: r.title, canPay: false };
  await page.route(`**/api/commerce/orders/${id}`, route => route.fulfill({ json: order }));
  await page.route(`**/api/commerce/orders/${id}/report`, route => route.fulfill(reportStatus === 200 ? { contentType: 'text/html', body: html || r.html } : { status: reportStatus, json: { message: '결제 확인이 필요합니다.' } }));
  await page.goto(`/shop/result/?orderId=${id}`);
  return id;
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(() => { window.commerceEvents = []; window.gtag = (...args) => window.commerceEvents.push(args); });
});
for (const productId of ids) for (const colorScheme of ['light', 'dark']) test(`${productId} ${colorScheme}: 실제 구매 화면·박스 구성·목차·펼침·높이·오프라인·GA`, async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme });
  await page.goto(productId === 'annual' ? `/year/${todayKST().y + 1}/premium/` : `/shop/${productId}/`);
  const chapters = productId === 'compatibility' ? '.shop-contents .reading-contents-cell' : '#book-contents [data-book-chapter]';
  await expect(page.locator(chapters)).toHaveCount(READING_CHAPTERS[productId === 'compatibility' ? productId : 'bundle'].length);
  const orderId = await mockOrder(page, productId);
  await expect(page.locator('[data-purchase-result-status]')).toHaveText('구매가 완료되었습니다.');
  const frame = page.frameLocator('[data-purchase-report]');
  await expect(frame.locator('body')).toHaveClass('report-embedded');
  await expect(frame.locator('.reading-cover')).toBeHidden();
  await expect(frame.locator('.reading-chapter')).toHaveCount(READING_CHAPTERS[productId].length);
  const colors = await page.locator('[data-purchase-report]').evaluate(el => ({ outer: window.getComputedStyle(document.body).backgroundColor, inner: el.contentWindow.getComputedStyle(el.contentDocument.body).backgroundColor }));
  expect(colors.inner).toBe(colors.outer);
  const fold = frame.locator('.reading-fold').nth(await frame.locator('.reading-fold').evaluateAll(els => els.findIndex(el => !el.open)));
  const before = await page.locator('[data-purchase-report]').evaluate(el => el.clientHeight);
  await fold.locator('summary').click();
  await expect(fold).toHaveAttribute('open', '');
  await expect.poll(() => page.locator('[data-purchase-report]').evaluate(el => el.clientHeight)).toBeGreaterThan(before + 20);
  await fold.locator('summary').click();
  await expect.poll(() => page.locator('[data-purchase-report]').evaluate(el => el.clientHeight)).toBeLessThan(before + 20);
  await frame.getByRole('link', { name: '풀이를 읽고 난 뒤', exact: true }).click();
  await expect(frame.locator('#reading-closing')).toBeFocused();
  const top = await page.locator('[data-purchase-report]').evaluate(el => el.getBoundingClientRect().top + el.contentDocument.querySelector('#reading-closing').getBoundingClientRect().top);
  expect(Math.abs(top - 16)).toBeLessThan(4);
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(await frame.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    if (width === 320) {
      expect(await frame.locator('.download-report').evaluate(el => parseFloat(window.getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(18);
      for (const link of await frame.locator('.reading-toc a').all()) {
        expect(await link.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
        expect(await link.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      if (productId === 'compatibility') {
        await frame.locator('#reading-years .reading-fold > summary').first().click();
        const table = frame.locator('.reading-table-wrap[role="region"]');
        await table.scrollIntoViewIfNeeded();
        const firstColumn = table.locator('tbody th').first();
        const beforeX = (await firstColumn.boundingBox()).x;
        await table.focus();
        await table.press('ArrowRight', { delay: 150 });
        await expect.poll(() => table.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
        expect(Math.abs((await firstColumn.boundingBox()).x - beforeX)).toBeLessThan(2);
      }
    }
  }
  const events = await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase'));
  expect(events).toHaveLength(1);
  const specific = await page.evaluate(id => window.commerceEvents.filter(e => e[1] === `purchase_${id}`), productId);
  expect(specific).toHaveLength(1);
  expect(specific[0][2]).not.toHaveProperty('value');
  if (productId === 'annual') expect(specific[0][2].reading_year).toBe(today.y + 1);
  expect(JSON.stringify(events)).not.toContain(orderId);
  expect(events[0][2]).toMatchObject({ transaction_id: expect.stringMatching(/^tx_[0-9a-f]{64}$/), value: 990, currency: 'KRW', items: [{ item_id: productId, quantity: 1 }] });
  expect(JSON.stringify(events)).not.toContain(person.name);
  await page.reload();
  await expect(page.locator('[data-purchase-download]')).toBeVisible();
  expect(await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase'))).toHaveLength(0);
  // HTML 파일은 서버나 스크립트 없이도 목차와 상세 해설을 제공한다.
  const offline = await context.newPage();
  await offline.setContent(report(productId).html);
  await expect(offline.locator('.reading-cover')).toBeVisible();
  const detail = offline.locator('.reading-fold').nth(await offline.locator('.reading-fold').evaluateAll(els => els.findIndex(el => !el.open)));
  await detail.locator('summary').click(); await expect(detail).toHaveAttribute('open', '');
  await offline.close();
});
for (const status of ['PENDING', 'REVIEW', 'CANCELLED']) test(`${status}: 결과 화면에서 구매 이벤트와 본문을 열지 않는다`, async ({ page }) => {
  await mockOrder(page, 'lifetime', { status });
  await expect(page.locator('[data-purchase-report]')).toBeHidden();
  await expect(page.locator('[data-purchase-result-status]')).toHaveText(status === 'REVIEW'
    ? '승인 결과를 확인하고 있습니다. 같은 주문을 다시 결제하지 마세요.'
    : '결제가 완료되지 않았습니다.');
  if (status === 'REVIEW' || status === 'CANCELLED') {
    await expect(page.getByRole('button', { name: /다시 시도/ })).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase'))).toHaveLength(0);
});
test('테스트 결제와 보고서 권한 재검증 실패는 매출로 기록하지 않는다', async ({ page }) => {
  await mockOrder(page, 'tojeong', { mode: 'sandbox' });
  await expect(page.locator('[data-purchase-download]')).toBeVisible();
  expect(await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase'))).toHaveLength(0);
  await mockOrder(page, 'lifetime', { reportStatus: 402 });
  await expect(page.locator('[data-purchase-error]')).toHaveText('결제 확인이 필요합니다.');
  await expect(page.locator('[data-purchase-download]')).toBeHidden();
  expect(await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase'))).toHaveLength(0);
});
test('기존 사주 구매: 숨겨졌던 연도별 근거가 실제 읽기 화면에서 열린다', async ({ page }) => {
  const c = buildChart(person), body = lifeView(lifetime(c, today), c, today);
  const html = presentStoredReport({ productId: 'lifetime', title: '기존 구매', html: `<html><main class="download-report"><header>풀이 기준일 2026-11-16</header>${body}</main></html>` });
  await mockOrder(page, 'lifetime', { html });
  const frame = page.frameLocator('[data-purchase-report]');
  const detail = frame.locator('details[id^="life-event-"]').first();
  await detail.locator('summary').click();
  await expect(detail).toContainText('목록에 표시된 이유');
  await expect(detail.locator('.life-event-body')).toBeVisible();
  await expect(frame.locator('#reading-closing')).toContainText('신강·신약');
});

for (const [width, prefix] of [[320,''],[1440,'/en']]) test(`랭킹 공유 수신 · 익명 언어 전환과 토정비결 무료 맛보기 ${width}`, async ({page,baseURL}) => {
  await page.setViewportSize({width,height:width===320?568:900});
  await page.addInitScript(key => {
    localStorage.removeItem(key);
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.sharedRank=text;}}});
  },DESIGN_KEY);
  await page.route('**/*',route => {
    const req=route.request();
    return req.method()==='GET' && new URL(req.url()).origin===baseURL ? route.continue() : route.abort();
  });
  await page.goto(prefix+'/saju-ranking/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await page.locator('#a-y').fill('1993');
  await page.locator('#a-m').selectOption('1');
  await page.locator('#a-d').selectOption('28');
  if (width===320) {
    await page.locator('input[name=a-tmode][value=exact]').check();
    await page.locator('#a-time').fill('03:40');
  } else await page.locator('#a-notime').check();
  await completeProfile(page);
  await page.locator('#tool-form button[type=submit]').first().press('Enter');
  await page.locator('[data-rank-reveal]').first().press('Enter');
  await page.locator('#rank-share [data-share=copy]').press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.sharedRank)).toBeTruthy();
  const url=new URL(await page.evaluate(()=>window.sharedRank));
  expect(url.searchParams.get('k')).toBe('rank');
  expect(url.searchParams.has('n')).toBe(false);
  expect(url.searchParams.get('w')).toBe(width===320?'1':'0');
  const rank=Number(url.searchParams.get('r')).toLocaleString('en-US');
  const pool=width===320?'518,400':'43,200';
  await page.goto(url.pathname+url.search);
  for (const lang of [prefix,prefix?'':'/en']) {
    if (lang!==prefix) {
      await page.locator('a[data-set-language]:visible').filter({hasText:lang?'English':'한국어'}).first().press('Enter');
      await expect(page.locator('html')).toHaveAttribute('lang',lang?'en':'ko');
    }
    const label=lang?'My Saju Ranking':'나의 사주 랭킹';
    await expect(page.locator('.sc-kicker')).toHaveText(label);
    await expect(page.locator('.sc-big')).toContainText(rank);
    await expect(page.locator('.sc-lines')).toContainText(pool);
    await expect(page.locator('.sc-lines')).toContainText(url.searchParams.get('s'));
    await expect(page).toHaveTitle(new RegExp(label));
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content',new RegExp(label));
    const link=page.locator(`.share-cta a[href="${lang}/tojeong/"]`);
    await expect(link.locator('b')).toHaveText(/무료|Free/);
    await expect(link.locator('span')).toHaveText(/990/);
    if (lang!==prefix) {
      await link.press('Enter');
      await expect(page.locator('#tojeong-tool')).toHaveAttribute('data-preview','1');
      await expect(page.locator('[data-tojeong-offer]')).toContainText('990');
    }
  }
});

test('운세책 공개 PDF 견본 · 표지와 실제 요약·달력 이미지의 연도를 확인한다', async ({ page }) => {
  await page.goto('/shop/bundle/');
  const preview = page.locator('.book-pages');
  await expect(preview.locator('figcaption')).toContainText('2027년판');
  const sheets = preview.locator('img');
  await expect(sheets).toHaveCount(3);
  for (const sheet of await sheets.all()) {
    await sheet.scrollIntoViewIfNeeded();
    await expect(sheet).toHaveAttribute('alt', /2027년판/);
    await expect.poll(() => sheet.evaluate(img => [img.naturalWidth, img.naturalHeight])).toEqual([480, 679]);
  }
  await expect(sheets.nth(0)).toHaveAttribute('src', /^\/myod\/book-sheet-cover\.webp\?v=\d+$/);
  await expect(sheets.nth(1)).toHaveAttribute('src', /^\/myod\/book-sheet-summary-2027\.webp\?v=\d+$/);
  await expect(sheets.nth(2)).toHaveAttribute('src', /^\/myod\/book-sheet-calendar-2027\.webp\?v=\d+$/);
});

test('운세책 한 권을 탭 없이 열고 PDF로 받으며 구매 매출은 한 번만 기록한다', async ({ page }) => {
  const id = 'fortune_00000000-0000-4000-8000-000000000066';
  const result = createFortuneReport({ productId: 'bundle', people: [person], targetYear: 2027, privacyConsent: true }, today);
  await page.route(`**/api/commerce/orders/${id}`, route => route.fulfill({ json: {
    id, productId: 'bundle', title: result.title, targetYear: 2027, amount: 990, status: 'PAID', mode: 'live',
  } }));
  await page.route(`**/orders/${id}/report?*`, route => route.fulfill({ contentType: 'text/html', body: result.reports.book }));
  await page.goto(`/shop/result/?orderId=${id}`);
  const book = page.frameLocator('[data-purchase-report]');
  await expect(book.locator('h1').first()).toContainText('의 운세');
  await expect(book.getByRole('navigation', { name: '목차' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '구매한 풀이 선택' })).toHaveCount(0);
  await expect(page.locator('[data-purchase-download]')).toHaveText('PDF 받기');
  await expect(page.locator('[data-purchase-download]')).toHaveAttribute('href', `/api/commerce/orders/${id}/pdf`);
  await expect(page.getByRole('link', { name: /HTML/ })).toHaveCount(0);
  // 책 안의 목차 링크는 해당 파트로 이동한다.
  await book.locator('.book-toc a[href="#part-3"]').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  const purchases = await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase').map(e => e[2]));
  expect(purchases).toMatchObject([{ value: 990, currency: 'KRW', items: [{ item_id: 'bundle', quantity: 1 }] }]);
});


test('구매한 2027년판 재열람 · 한국 날짜가 맞을 때만 양력 카드로 이동하고 원본을 보존한다', async ({ page }) => {
  const id = 'fortune_00000000-0000-4000-8000-000000000067';
  const result = createFortuneReport({ productId: 'bundle', people: [person], targetYear: 2027, privacyConsent: true }, today);
  await page.route('**/orders/' + id, route => route.fulfill({ json: {
    id, productId: 'bundle', title: result.title, targetYear: 2027, amount: 990, status: 'PAID', mode: 'sandbox',
  } }));
  await page.route('**/orders/' + id + '/report?*', route => route.fulfill({ contentType: 'text/html', body: result.reports.book }));
  const book = page.frameLocator('[data-purchase-report]');
  const button = page.getByRole('button', { name: /이번 달 바로 읽기/ });
  for (const [instant, month] of [['2026-12-31T14:59:59Z', null], ['2026-12-31T15:00:00Z', 1], ['2027-12-01T00:00:00Z', 12], ['2027-12-31T15:00:00Z', null]]) {
    await page.clock.setFixedTime(new Date(instant));
    await page.goto('/shop/result/?orderId=' + id);
    await expect(book.locator('body')).toHaveClass('report-embedded');
    await expect(page.locator('[data-purchase-download]')).toHaveAttribute('href', '/api/commerce/orders/' + id + '/pdf');
    expect(await page.locator('[data-purchase-report]').getAttribute('srcdoc')).toBe(result.reports.book);
    if (!month) { await expect(button).toHaveCount(0); continue; }
    await expect(button).toHaveText('이번 달 바로 읽기 · 양력 ' + month + '월');
    await button.press('Enter');
    await expect(book.locator('#year-months .book-month-card:focus h4')).toHaveText(month + '월');
    expect(await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'purchase'))).toEqual([]);
    if (month === 12) {
      await button.focus();
      await page.clock.setFixedTime(new Date('2027-12-31T15:00:00Z'));
      await page.evaluate(() => window.dispatchEvent(new window.Event('focus')));
      await expect(button).toHaveCount(0);
      await expect(page.locator('[data-purchase-result-note]')).toBeFocused();
      expect(await page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'book_month_jump').length)).toBe(1);
    }
  }
});

for (const width of [320, 1440]) test(`열린 운세책 · 한국 월말과 연말에 같은 문서에서 이번 달로 이동 ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
  const id = 'fortune_00000000-0000-4000-8000-000000000068';
  const { reports, title } = createFortuneReport({ productId: 'bundle', people: [person], targetYear: 2027, tojeongYear: 2026, privacyConsent: true }, today);
  const order = { id, productId: 'bundle', title, targetYear: 2027, tojeongYear: 2026, amount: 1980, status: 'PAID', mode: 'sandbox',
    credits: true, quantity: 2, remaining: 0, members: [1, 2].map(index => ({ index, name: person.name })) };
  const requests = [];
  await page.route('**/api/commerce/**', route => {
    const req = route.request(), url = new URL(req.url());
    requests.push([req.method(), url.pathname.split('/').pop(), url.searchParams.get('member')]);
    if (req.method() === 'GET' && url.pathname.endsWith('/' + id)) return route.fulfill({ json: order });
    if (req.method() === 'GET' && url.pathname.endsWith('/report')) return route.fulfill({ contentType: 'text/html', body: reports.book });
    return route.abort();
  });
  const clock = iso => page.clock.setFixedTime(new Date(iso + '+09:00'));
  const button = page.getByRole('button', { name: /이번 달 바로 읽기/ });
  const back = page.locator('.credit-member-bar a');
  const frame = page.locator('[data-purchase-report]');
  const card = page.frameLocator('[data-purchase-report]').locator('#year-months .book-month-card:focus h4');
  const jumps = () => page.evaluate(() => window.commerceEvents.filter(e => e[1] === 'book_month_jump').map(e => e[2].product_id));
  await clock('2026-12-31T23:59:59');
  await page.goto('/shop/result/?orderId=' + id + '&member=2');
  await expect(page.frameLocator('[data-purchase-report]').locator('body')).toHaveClass('report-embedded');
  await expect(button).toHaveCount(0);
  await back.focus();
  await clock('2027-01-01T00:00:03');
  await page.evaluate(() => window.dispatchEvent(new window.Event('pageshow')));
  await expect(button).toHaveText('이번 달 바로 읽기 · 양력 1월');
  await expect(back).toBeFocused();
  await clock('2027-01-31T23:59:59');
  await page.evaluate(() => window.dispatchEvent(new window.Event('focus')));
  await button.focus();
  await clock('2027-02-01T00:00:03');
  // 320은 이벤트 없는 자정, 1440은 탭 복귀로 갱신한다.
  if (width === 1440) await page.evaluate(() => document.dispatchEvent(new window.Event('visibilitychange')));
  await expect(button).toHaveText('이번 달 바로 읽기 · 양력 2월');
  await expect(button).toBeFocused();
  expect(await jumps()).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(card).toHaveText('2월');
  await button.focus();
  await clock('2027-03-01T00:00:00');
  await page.keyboard.press('Enter');
  await expect(card).toHaveText('3월');
  await expect(button).toHaveText('이번 달 바로 읽기 · 양력 3월');
  await clock('2027-12-31T23:59:59');
  await page.evaluate(() => window.dispatchEvent(new window.Event('focus')));
  await expect(button).toHaveText('이번 달 바로 읽기 · 양력 12월');
  await button.focus();
  await clock('2028-01-01T00:00:03');
  if (width === 320) await page.keyboard.press('Enter');
  else await page.evaluate(() => window.dispatchEvent(new window.Event('pageshow')));
  await expect(button).toHaveCount(0);
  await expect(back).toBeFocused();
  await expect(back).toBeInViewport({ ratio: 1 });
  expect(await back.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  })).toBe(true);
  expect(await jumps()).toEqual(['bundle', 'bundle']);
  expect(await frame.getAttribute('srcdoc')).toBe(reports.book);
  expect(requests).toEqual([['GET', id, null], ['GET', 'report', '2']]);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: '풀이 보기 · 2번 ' + person.name })).toBeFocused();
});
