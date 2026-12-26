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
      if (url.pathname === '/api/commerce/config' && req.method() === 'GET') return route.fulfill({ json: sandbox.config });
      sandbox.unexpected.push(req.method() + ' ' + url.pathname);
      return route.abort();
    }
    if (req.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
    return route.continue();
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
      await expect(form.locator('[aria-current=step]')).toHaveText('출생 정보');
      await expect(form.locator('.rd-step b')).toHaveText(p.name);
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
  await expect(page.locator('[data-purchase-pay]')).toBeHidden();
  await expect(page.locator('[data-purchase-pay]')).toBeDisabled();
  await checkScreen(page, 'career', 'unavailable');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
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
