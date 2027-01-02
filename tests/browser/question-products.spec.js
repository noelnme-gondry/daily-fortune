import { test, expect } from '@playwright/test';
import { editionIds } from '../../src/content/editions.js';
import { bundleId, fortuneProduct, LEGACY_BUNDLE_READINGS, purchasePrice } from '../../src/domain/fortune-products.js';
import { POPUP_KEYS } from '../../src/domain/book-popup.js';
import { createSite } from '../../src/site/render.js';
import { createFortuneReport, normalizeReading, renderReading } from '../../src/server/fortune-report.js';
import { presentStoredReport } from '../../src/server/premium-report.js';
import { isoDate, parseISO, todayKST } from '../../src/engine/core.js';
import { buildChart, day } from '../../src/engine/index.js';
import { EXAMPLE_INPUT } from '../../src/site/public-examples.js';
import { timedRoster } from '../roster-times.js';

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

function questionSite(baseURL, paidReadings = true, now, questions = true) {
  const prev = { ...process.env };
  let site;
  try {
    process.env.FORTUNE_QUESTION_PRODUCTS = questions ? '1' : '0';
    process.env.FORTUNE_PAID_READINGS = paidReadings ? '1' : '0';
    process.env.ADSENSE_CLIENT = 'off';
    site = createSite({ site: baseURL, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' }, now });
  } finally {
    for (const key of ['FORTUNE_QUESTION_PRODUCTS', 'FORTUNE_PAID_READINGS', 'ADSENSE_CLIENT']) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  }
  return site;
}

async function openQuestionSite(page, baseURL, path, sandbox) {
  const site = questionSite(baseURL, sandbox?.paidReadings, sandbox?.now, sandbox?.questions);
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
    if (req.isNavigationRequest()) return route.fulfill({
      contentType: 'text/html', body: site.render(url.pathname),
      headers: sandbox?.noReferrer ? { 'Referrer-Policy': 'no-referrer' } : undefined,
    });
    return route.fallback();
  });
  await page.goto(path);
  return errors;
}

async function revealEdition(page, key) {
  const option = page.locator(`[data-edition-extra="${key}"]`);
  await expect(page.locator('[data-edition-options]')).toBeVisible();
  if (!await option.isVisible()) await page.locator('[data-more-editions] summary').press('Enter');
  await expect(option).toBeVisible();
  return option;
}

async function privacyPage(page, baseURL, path) {
  await page.setViewportSize({ width: 390, height: 844 });
  // 개인 결과 공유가 있는 무료 궁합 계산기는 기존 판매 복구 모드에서만 노출된다.
  const errors = await openQuestionSite(page, baseURL, path, {
    ...sandboxConfig(), paidReadings: !path.endsWith('/compatibility/'),
  });
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  return errors;
}
async function fillDaily(page, name) {
  await page.locator('#a-name').fill(name);
  await page.locator('#a-y').fill('1993');
  await page.locator('#a-m').selectOption('6');
  await page.locator('#a-d').selectOption('7');
  await page.locator('[name=a-gender][value=F]').check();
  await page.locator('#a-notime').check();
}
async function openReadingDialog(page, id, name) {
  const button = page.locator(`[data-dialog="tool-${id}"]`);
  if (name) {
    await expect(button).toHaveText(name);
    await expect(button).toHaveAccessibleName(name);
  }
  await button.press('Enter');
  const dialog = page.locator(`#tool-${id}`);
  await expect(dialog).toBeVisible();
  return dialog;
}

test('평생 운세 범위 · 두 언어와 두 모드의 검색·관련 카드·FAQ', async ({baseURL}) => {
  for (const paid of [true,false]) {
    const site = questionSite(baseURL,paid,Date.UTC(2026,11,26,3));
    for (const prefix of ['', '/en']) {
      const html = site.render(prefix+'/lifetime/');
      const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
      const desc = graph.find(node => node['@type']==='WebApplication').description;
      const faq = graph.find(node => node['@type']==='FAQPage').mainEntity;
      expect(html).toContain(`<meta name="description" content="${desc}"`);
      expect(desc).toMatch(prefix?/free/i:/무료/);
      expect(html.includes('data-preview="1"')).toBe(paid);
      const answers = faq.map(q=>q.acceptedAnswer.text);
      expect(html).toContain(answers[0]);
      if (paid) {
        expect(answers[0]).toBe(desc);
        expect(desc).toMatch(prefix?/Korean PDF/:/운세책 PDF/);
        expect(answers.join(' ')).not.toMatch(/15년|fifteen years/);
      } else {
        expect(answers[0]).toMatch(/15년|fifteen years/);
      }
      for (const path of ['/life-story/','/year/2026/','/saju-ranking/']) {
        const related = site.render(prefix+path).split('id="tool-related"')[1].split('</dialog>')[0];
        expect(related).toContain(`<span>${desc}</span>`);
      }
    }
  }
});

test('운세 안내 버튼 · 한글 8개 도구의 이름과 Enter·닫기 초점', async ({ page, baseURL }) => {
  test.setTimeout(75000);
  const paths = ['today','tomorrow','week','month','year/2026','lifetime','life-story','saju-ranking'];
  const sandbox = { ...sandboxConfig(), now: Date.UTC(2026,11,26,3) };
  const errors = await openQuestionSite(page,baseURL,'/today/',sandbox);
  for (const path of paths) {
    if (path !== 'today') await page.goto(`/${path}/`);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    const guide = page.locator('details:not([open]):has([data-dialog="tool-method"]) > summary');
    if (await guide.count()) await guide.press('Enter');
    const labels = { method:'계산 방법과 점수 기준 보기', related:'다른 운세 둘러보기' };
    if (['life-story','saju-ranking'].includes(path)) labels.more = '관련 운세와 더 알아보기';
    for (const [id, name] of Object.entries(labels)) {
      const dialog = await openReadingDialog(page,id,name);
      await dialog.locator('[data-close-dialog]').press('Enter');
      await expect(dialog).toBeHidden();
      await expect(page.locator(`[data-dialog="tool-${id}"]`)).toBeFocused();
    }
  }
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

for (const width of [320,1440]) for (const en of [false,true]) {
  test(`평생 운세 범위 · 관련 카드부터 계산과 운세책 견본까지 ${en?'en':'ko'} ${width}`, async ({ page,baseURL })=>{
    test.setTimeout(60000);
    await page.setViewportSize({ width, height: width===320?568:900 });
    const prefix = en ? '/en' : '';
    const sandbox = { ...sandboxConfig(), now: Date.UTC(2026,11,26,3) };
    await page.clock.setFixedTime(new Date(sandbox.now));
    const errors = await openQuestionSite(page,baseURL,prefix+'/life-story/',sandbox);
    const price = fortuneProduct('bundle').price;
    const amount = en ? `KRW ${price}` : `${price}원`;
    const lifetime = prefix+'/lifetime/';
    const entry = await openReadingDialog(page,'related');
    const card = entry.locator(`a[href="${lifetime}"]`);
    await expect(card).toContainText(amount);
    const description = await card.locator('span').innerText();
    expect(description).toContain(en?'current ten-year cycle':'지금 지나는 10년 대운');
    expect(description).toContain(en?'Korean PDF':'운세책 PDF');
    await card.press('Enter');
    await expect(page).toHaveURL(lifetime);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    await expect(page.locator('.calculator-intro .lead')).toHaveText(description);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content',description);
    for (const id of ['method','faq']) {
      const panel = await openReadingDialog(page,id);
      await expect(panel).toContainText(description);
      await expect(panel).not.toContainText(/15년|fifteen years|인생 전체의 리듬을 무료/);
      await page.keyboard.press('Escape');
      await expect(page.locator(`[data-dialog="tool-${id}"]`)).toBeFocused();
    }
    await fillDaily(page,'가상초록');
    await page.locator('#tool-form [type=submit]').press('Enter');
    const offer = page.locator('[data-life-locked]');
    await expect(offer).toContainText(en?'Korean PDF':'운세책 PDF');
    await expect(offer.locator('a')).toContainText(amount);
    await expect(page.locator('.life .daeun-list')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await offer.locator('a').press('Enter');
    await expect(page).toHaveURL(prefix+'/shop/bundle/');
    if (en) {
      const korean = page.locator('main a[data-set-language="ko"][href="/shop/bundle/"]');
      await expect(korean).not.toHaveAttribute('inert');
      await korean.press('Enter');
      await expect(page).toHaveURL('/shop/bundle/');
    }
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    const life = page.locator('[data-book-chapter=life]').first();
    await life.press('Enter');
    await expect(life).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('[data-book-panel]:visible').first()).toContainText('대운');
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

for (const prefix of ['', '/en']) test(`평생 운세 범위 · 무료 모드의 전체 결과 ${prefix}/lifetime/`, async ({page,baseURL})=>{
  const sandbox = { ...sandboxConfig(), paidReadings:false, now: Date.UTC(2026,11,26,3) };
  const errors = await openQuestionSite(page,baseURL,prefix+'/lifetime/',sandbox);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  const panel = await openReadingDialog(page,'method');
  await expect(panel).toContainText(prefix?'fifteen years':'15년');
  await page.keyboard.press('Escape');
  await fillDaily(page,'가상초록');
  await page.locator('#tool-form [type=submit]').press('Enter');
  await expect(page.locator('.life .daeun-list')).toBeVisible();
  await expect(page.locator('[data-life-locked]')).toHaveCount(0);
  await expect(page.locator('.life')).toContainText(prefix?'Wealth':'재물운');
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

async function openTojeongPreview(page, baseURL, prefix, year, paid = true) {
  const sandbox = { ...sandboxConfig(), paidReadings: paid, now: Date.UTC(2026,11,26,3) };
  await page.clock.setFixedTime(new Date(sandbox.now));
  const path = prefix + '/tojeong/' + (year === 2026 ? '' : year + '/');
  const errors = await openQuestionSite(page,baseURL,path,sandbox);
  await expect(page.locator('#tojeong-form')).not.toHaveAttribute('inert');
  await page.locator('#tj-y').selectOption('1993');
  await page.locator('#tj-m').selectOption('6');
  await page.locator('#tj-d').selectOption('7');
  await page.locator('#tj-name').fill('가상봄');
  await page.locator('#tj-save').uncheck();
  await page.locator('#tojeong-form [type=submit]').press('Enter');
  await expect(page.locator('#tj-month-1')).toBeVisible();
  if (year===2026) await expect(page.locator('.tojeong-code')).toHaveText('223');
  return () => { expect(sandbox.unexpected).toEqual([]); expect(errors).toEqual([]); };
}

for (const [prefix,width] of [['',320],['/en',1440]]) {
  for (const year of [2026,2027]) test(`토정비결 연결 · 주문 연도와 수동 변경 ${width} ${year}`, async ({page,baseURL})=>{
    test.setTimeout(60000);
    await page.setViewportSize({width,height:width===320?568:900});
    const verify=await openTojeongPreview(page,baseURL,prefix,year);
    const link=page.locator('.tojeong-locked a');
    const staticLink=page.locator('[data-tojeong-offer] a');
    const target=await link.getAttribute('href');
    await expect(staticLink).toHaveAttribute('href',target);
    await link.press('Enter');
    if (prefix) {
      await expect(page).toHaveURL(/\/en\/shop\/bundle\//);
      await expect(page.locator('.shop-guide')).toContainText(`Part 4 covers ${year} Tojeong. Part 3 is the 2027 annual reading.`);
      await page.locator('main a[data-set-language=ko]').press('Enter');
    }
    const form=page.locator('#purchase-form');
    const field=page.locator('#purchase-year');
    await expect(form).not.toHaveAttribute('inert');
    await expect(field).toHaveValue(String(year));
    await expect(page.locator('[data-year-label]')).toHaveText(year+'년');
    await expect(page.locator('[data-year-source]')).toContainText(year+'년');
    await expect(page.locator('[data-year-source]')).toContainText('주문할 사람의 생일');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect(new URL(page.url()).search).toBe('?tojeongYear='+year);
    expect(decodeURIComponent(page.url())).not.toMatch(/가상봄|1993|223/);
    await page.locator('[data-book-chapter=tojeong]').press('Enter');
    await page.locator('[data-start-purchase]').first().press('Enter');
    await fillDaily(page,'가상봄');
    if (year===2026) await expect(page.locator('[data-book-panel=tojeong]:visible')).toContainText('2026년 · 토정비결 223괘');
    const review=page.locator('[data-purchase-details]');
    async function checkYears(y) {
      await form.locator('[data-purchase-submit]').press('Enter');
      await expect(review.locator('div').filter({hasText:'토정비결'})).toHaveText('토정비결'+y+'년');
      await expect(review.locator('div').filter({hasText:'연간 운세'})).toHaveText('연간 운세2027년');
      await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
      await page.goBack();
      await expect(form).toBeVisible();
      await expect(field).toHaveValue(String(y));
    }
    await checkYears(year);
    const other=year===2026?2027:2026;
    await form.locator('[data-year-options] summary').press('Enter');
    await field.selectOption(String(other));
    await expect(page.locator('[data-year-source]')).toContainText(`4부 토정비결 ${other}년`);
    await checkYears(other);
    await form.locator('[data-purchase-submit]').press('Enter');
    await expect(page).toHaveURL(/#order-review$/);
    await page.reload();
    await expect(form).not.toHaveAttribute('inert');
    await expect(page).toHaveURL(/#report-start$/);
    await expect(field).toHaveValue(String(other));
    await expect(page.locator('#purchase-quantity')).toHaveValue('1');
    await expect(page.locator('[data-purchase-review]')).toBeHidden();
    await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,localStorage]))).not.toMatch(/가상봄|1993|readingReview|orderPrivacy|consent/i);
    await checkYears(other);
    await page.goto('/today/');
    await page.goBack();
    await expect(form).not.toHaveAttribute('inert');
    await expect(field).toHaveValue(String(other));
    await expect(page.locator('[data-year-label]')).toHaveText(other+'년');
    await page.goto('/shop/bundle/');
    await expect(form).not.toHaveAttribute('inert');
    await expect(field).toHaveValue('2027');
    await expect(page.locator('[data-year-source]')).toHaveCount(0);
    verify();
  });
  for (const paid of [true,false]) test(`토정비결 연결 · 월 버튼의 제어 대상 ${width} ${paid}`, async ({page,baseURL})=>{
    await page.setViewportSize({width,height:width===320?568:900});
    const verify=await openTojeongPreview(page,baseURL,prefix,2026,paid);
    const buttons=page.locator('[data-tojeong-month]');
    await expect(buttons).toHaveCount(12);
    await expect(page.locator('[data-tojeong-month][aria-controls]')).toHaveCount(paid?1:12);
    for (let i=0;i<12;i++) {
      const button=buttons.nth(i);
      if (paid && i) {
        await expect(button).toBeDisabled();
        await expect(button).toHaveAccessibleDescription(/990/);
      } else {
        await expect(button).toHaveAttribute('aria-controls','tj-month-'+(i+1));
        await button.press('Enter');
        const region=page.locator('#tj-month-'+(i+1));
        await expect(region).toHaveAttribute('aria-labelledby',await button.getAttribute('id'));
        await expect(region).toBeVisible();
        await expect(page.locator('.tojeong-month-detail [role=region]:visible')).toHaveCount(1);
      }
    }
    if (paid) {
      await page.keyboard.press('Tab');
      await expect(page.locator('.tojeong-locked a')).toBeFocused();
    }
    verify();
  });
}

for (const [width,query] of [[320,''],[1440,''],[320,'?tojeongYear=2025'],[1440,'?tojeongYear=2026&tojeongYear=2027']]) {
  test(`4부 수동 선택 · 주문서와 검토 새로고침 ${width} ${query || '직접'}`,async ({page,baseURL})=>{
    test.setTimeout(60000);
    await page.setViewportSize({width,height:width===320?568:900});
    const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
    await page.clock.setFixedTime(new Date(sandbox.now));
    const path='/shop/bundle/'+query;
    const errors=await openQuestionSite(page,baseURL,path,sandbox);
    const form=page.locator('#purchase-form'),year=form.locator('#purchase-year');
    const notice=form.locator('[data-year-source]');
    async function checkForm(value) {
      await expect(form).not.toHaveAttribute('inert');
      await expect(form).toBeVisible();
      await expect(year).toHaveValue(value);
      await expect(form.locator('[data-year-label]')).toHaveText(value+'년');
      await expect(form.locator('[data-purchase-submit]')).toContainText('990원');
      await expect(page.locator('[data-purchase-review]')).toBeHidden();
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      if (value==='2026') {
        await expect(notice).toContainText('3부 연간 운세 2027년 · 4부 토정비결 2026년');
        await expect(notice).not.toContainText('확인할 수 없어요');
      } else if (query) await expect(notice).toContainText('연도를 확인할 수 없어요');
      else await expect(notice).toHaveCount(0);
    }
    async function review() {
      await form.locator('[data-purchase-submit]').press('Enter');
      await expect(page).toHaveURL(/#order-review$/);
      const rows=page.locator('[data-purchase-details] div');
      await expect(rows.filter({hasText:'토정비결'})).toHaveText('토정비결2026년');
      await expect(rows.filter({hasText:'연간 운세'})).toHaveText('연간 운세2027년');
      await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
    }
    async function sample() {
      const button=page.locator('[data-book-chapter=tojeong]');
      if (await button.getAttribute('aria-expanded')!=='true') await button.press('Enter');
      await expect(page.locator('[data-book-panel=tojeong]:visible')).toContainText('2026년 · 토정비결 223괘');
    }
    await checkForm('2027');
    await page.locator('[data-start-purchase]').first().press('Enter');
    if (!await year.isVisible()) await form.locator('[data-year-options] summary').press('Enter');
    await year.selectOption('2026');
    await checkForm('2026');
    await page.reload();
    await checkForm('2026');
    await fillDaily(page,'가상봄');
    await sample();
    await review();
    await page.goBack();
    await checkForm('2026');
    await review();
    await page.reload();
    await checkForm('2026');
    await expect(page.locator('#a-y')).toHaveValue('1993');
    expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,localStorage]))).not.toMatch(/가상봄|1993|readingReview|consent|orderPrivacy/i);
    await sample();
    await review();
    await page.locator('[data-purchase-edit]').press('Enter');
    await checkForm('2026');
    if (!await page.locator('#a-name').isVisible()) await form.locator('[data-purchase-person=a] summary').first().press('Enter');
    await page.locator('#a-name').fill('가상여름');
    await sample();
    await review();
    await expect(page.locator('[data-purchase-details]')).toContainText('가상여름');
    await page.goto('/today/');
    await page.goto(path);
    await checkForm('2027');
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

test('4부 수동 선택 · 새 주문, 만료된 선택, 견본에서 주문서로 이동 후 새로고침', async ({page,baseURL})=>{
  test.setTimeout(60000);
  const sandbox = { ...sandboxConfig(),now:Date.UTC(2026,11,26,3) };
  const errors=await openQuestionSite(page,baseURL,'/shop/bundle/',sandbox);
  const year=page.locator('#purchase-year');
  const form=page.locator('#purchase-form');
  async function reloadYear(choice, expected) {
    await expect(form).not.toHaveAttribute('inert');
    if (choice) await page.evaluate(value=>history.replaceState({tojeongChoice:value},''),choice);
    await page.reload();
    await expect(form).not.toHaveAttribute('inert', {timeout:10000});
    await expect(year).toHaveValue(expected);
    await expect(form.locator('[data-year-label]')).toHaveText(expected+'년');
  }
  await reloadYear('2025','2027');
  await page.goto('/shop/bundle/?fresh=1&tojeongYear=2026');
  await reloadYear('2026','2027');
  await expect(form.locator('[data-year-source]')).toHaveCount(0);
  await page.goto('/shop/bundle/');
  await expect(form).not.toHaveAttribute('inert');
  await form.locator('[data-year-options] summary').press('Enter');
  await year.selectOption('2026');
  // 새 방문 항목이 만들어지자마자 새로고침해도 hashchange 타이밍에 의존하지 않는다.
  await page.evaluate(() => {
    window.addEventListener('popstate', () => { window.yearAtCheckout = history.state?.tojeongChoice; }, { once: true });
  });
  await page.locator('[data-start-purchase]').first().press('Enter');
  await expect(page).toHaveURL('/shop/bundle/#report-start');
  expect(await page.evaluate(() => window.yearAtCheckout)).toBe('2026');
  await reloadYear(null,'2026');
  await fillDaily(page,'가상봄');
  await page.locator('[data-book-chapter=tojeong]').press('Enter');
  const preview=page.locator('[data-book-panel=tojeong] .edition-preview');
  await expect(preview).toContainText('2026년 · 토정비결 223괘');
  await preview.locator('.lunar-grid button').last().press('Enter');
  await preview.locator('.month-lock a').press('Enter');
  await expect(page).toHaveURL('/shop/bundle/#report-start');
  await reloadYear(null,'2026');
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

for (const [width, prefix] of [[320,''],[1440,'/en']]) for (const from of [2026,2027]) {
  test(`4부 언어 전환 · 직접 고른 해를 판매 안내와 재확인에 유지 ${width} ${from}`, async ({page,baseURL}) => {
    test.setTimeout(60000);
    await page.setViewportSize({width, height:width===320?568:900});
    const verify = await openTojeongPreview(page,baseURL,prefix,from);
    await page.locator('#tj-book-note a').press('Enter');
    const korean = page.locator('main a[data-set-language=ko]');
    if (prefix) {
      await expect(korean).toHaveAttribute('href','/shop/bundle/?tojeongYear='+from);
      await expect(korean).not.toHaveAttribute('inert');
      await korean.press('Enter');
    }
    const field=page.locator('#purchase-year'), other=from===2026?'2027':'2026';
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(field).toHaveValue(String(from));
    await page.locator('[data-start-purchase]').first().press('Enter');
    await expect(page).toHaveURL(/#report-start$/);
    const options=page.locator('[data-year-options]');
    if (!await options.evaluate(el=>el.open)) await options.locator('summary').press('Enter');
    await expect(field).toBeVisible();
    await field.selectOption(other);
    await expect(page.locator('[data-year-label]')).toHaveText(other+'년');
    const english = page.locator('header a[data-set-language=en]');
    const expected = '/en/shop/bundle/?tojeongYear='+other+'#report-start';
    await expect(english).toHaveAttribute('href', expected);
    if (width===320) {
      await page.locator('button[data-dialog=site-menu]:visible').first().press('Enter');
      const menu = page.locator('#site-menu a[data-set-language=en]');
      await expect(menu).toHaveAttribute('href',expected);
      await menu.press('Enter');
    } else await english.press('Enter');
    await expect(page).toHaveURL(expected);
    await expect(page.locator('.shop-guide')).toContainText(`Part 4 covers ${other} Tojeong. Part 3 is the 2027 annual reading.`);
    await expect(korean).toHaveAttribute('href','/shop/bundle/?tojeongYear='+other+'#report-start');
    await korean.press('Enter');
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(field).toHaveValue(other);
    await expect(page.locator('[data-year-source]')).not.toContainText('에서 왔어요');
    await expect(page.locator('[data-year-source]')).toContainText('4부 토정비결 '+other+'년');
    await fillDaily(page,'가상봄');
    await page.locator('[data-purchase-submit]').press('Enter');
    await expect(page.locator('[data-purchase-details]')).toContainText('토정비결'+other+'년');
    await expect(page.locator('[data-purchase-details]')).toContainText('연간 운세2027년');
    await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
    await page.goBack(); await expect(field).toHaveValue(other);
    await page.goBack(); await expect(page.locator('.shop-guide')).toContainText('Part 4 covers '+other);
    await page.goBack(); await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(field).toHaveValue(other);
    await page.reload(); await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(field).toHaveValue(other);
    await expect(english).toHaveAttribute('href',expected);
    verify();
  });
}

test('4부 언어 전환 · 직접 진입, 무효·중복 링크, 새 주문은 선택과 주소 정보를 구분한다', async ({page,baseURL}) => {
  test.setTimeout(60000);
  const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
  const errors=await openQuestionSite(page,baseURL,'/shop/bundle/',sandbox);
  const english=page.locator('header a[data-set-language=en]');
  for (const query of ['', '?tojeongYear=2025', '?tojeongYear=2026&tojeongYear=2027','?fresh=1&tojeongYear=2026']) {
    if (query) await page.goto('/shop/bundle/'+query);
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(page.locator('#purchase-year')).toHaveValue('2027');
    expect(await english.getAttribute('href')).not.toMatch(/202[567]/);
    const details=page.locator('[data-year-options]');
    if (!await details.evaluate(el=>el.open)) await details.locator('summary').press('Enter');
    await page.locator('#purchase-year').selectOption('2026');
    const next=query.includes('fresh')?'?fresh=1':'?tojeongYear=2026';
    await expect(english).toHaveAttribute('href','/en/shop/bundle/'+next);
    await english.press('Enter');
    await expect(page.locator('main a[data-set-language=ko]')).toHaveAttribute('href','/shop/bundle/'+next);
    await page.locator('main a[data-set-language=ko]').press('Enter');
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(page.locator('#purchase-year')).toHaveValue('2026');
    await expect(page.locator('[data-year-source]')).toContainText('3부 연간 운세 2027년 · 4부 토정비결 2026년');
    await expect(page.locator('[data-year-source]')).not.toContainText('에서 왔어요');
    await expect(page.locator('[data-purchase-review]')).toBeHidden();
  }
  await page.goto('/shop/bundle/?extra=money&name=Alpha&tojeongYear=2026&consent=1&orderId=demo#report-start');
  await expect(english).toHaveAttribute('href','/en/shop/bundle/?tojeongYear=2026&extra=money#report-start');
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

for (const width of [320,1440]) test(`4부 언어 전환 · 새 주문에서 직접 고른 해만 같은 방문에 유지 ${width}`, async ({page,baseURL})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height:width===320?568:900});
  const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
  await page.clock.setFixedTime(new Date(sandbox.now));
  const fresh='/shop/bundle/?fresh=1#report-start';
  const errors=await openQuestionSite(page,baseURL,'/shop/bundle/?extra=love#report-start',sandbox);
  const ready=()=>expect(page.locator('#purchase-form')).not.toHaveAttribute('inert',{timeout:10000});
  const field=page.locator('#purchase-year');
  const blank=async year=>{
    await ready();
    await expect(field).toHaveValue(year);
    await expect(page.locator('#a-y')).toHaveValue('');
    await expect(page.locator('#a-name')).toHaveValue('');
    await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    await expect(page.locator('[data-extra-offer]')).toHaveCount(0);
    await expect(page.locator('[data-purchase-review]')).toBeHidden();
    expect(await page.evaluate(()=>JSON.stringify(history.state))).not.toMatch(/1993|가상봄|consent|privacy|love|readingReview/i);
  };
  await ready();
  await fillDaily(page,'가상봄');
  await page.locator('[data-purchase-submit]').press('Enter');
  await page.locator('[data-edition-extra][value=love]').check();
  await page.goto(fresh);
  await blank('2027');
  await page.locator('[data-year-options] summary').press('Enter');
  await field.selectOption('2026');
  await expect(page.locator('[data-year-source]')).toContainText('4부 토정비결 2026년');
  await page.locator('#a-name').fill('가상봄');
  const menu=width===320;
  if(menu) await page.locator('button[data-dialog=site-menu]:visible').first().press('Enter');
  const link=page.locator((menu?'#site-menu':'header')+' a[data-set-language=en]');
  await expect(link).toHaveAttribute('href','/en'+fresh);
  await link.press('Enter');
  await expect(page.locator('.shop-guide')).toContainText('Part 4 covers 2026 Tojeong. Part 3 is the 2027 annual reading.');
  await expect(page).toHaveURL('/en'+fresh);
  expect(await page.evaluate(()=>sessionStorage.getItem('myod:fresh-book-year'))).toBeNull();
  await page.reload();
  await expect(page.locator('.shop-guide')).toContainText('Part 4 covers 2026');
  await page.locator('main a[data-set-language=ko]').press('Enter');
  await blank('2026');
  await expect(page).toHaveURL(fresh);
  expect(await page.evaluate(()=>sessionStorage.getItem('myod:fresh-book-year'))).toBeNull();
  await fillDaily(page,'가상봄');
  await page.locator('[data-purchase-submit]').press('Enter');
  const review=page.locator('[data-purchase-details]');
  await expect(review).toContainText('토정비결2026년');
  await expect(review).toContainText('연간 운세2027년');
  await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
  await page.reload();
  await blank('2026');
  await page.goBack();
  await blank('2026');
  await page.goBack();
  await expect(page.locator('.shop-guide')).toContainText('Part 4 covers 2026');
  await page.goBack();
  await ready();
  await expect(field).toHaveValue('2026');
  await page.goto('/today/');
  await page.goto(fresh);
  await blank('2027');
  await page.goto('/en'+fresh);
  const korean=page.locator('main a[data-set-language=ko]');
  await expect(korean).not.toHaveAttribute('inert');
  await expect(page.locator('.shop-guide')).not.toContainText('Part 4 covers 2026');
  // 이전 탭 동작에서 소비하지 못한 오래된 전달값은 같은 출발지에서도 무효다.
  await page.evaluate(()=>sessionStorage.setItem('myod:fresh-book-year',JSON.stringify({
    from:location.pathname,to:'/shop/bundle/',fresh:true,at:Date.now()-180000,year:'2026'
  })));
  await korean.press('Enter');
  await blank('2027');
  expect(await page.evaluate(()=>sessionStorage.getItem('myod:fresh-book-year'))).toBeNull();
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

for (const width of [320,1440]) test(`4부 언어 전환 · 이전 주소 미제공 시 새 주문에서 재선택 안내 ${width}`, async ({page,baseURL})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height:width===320?568:900});
  const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3),noReferrer:true};
  const fresh='/shop/bundle/?fresh=1#report-start';
  const errors=await openQuestionSite(page,baseURL,fresh,sandbox);
  const field=page.locator('#purchase-year'), note=page.locator('[data-year-source]');
  const ready=()=>expect(page.locator('#purchase-form')).not.toHaveAttribute('inert',{timeout:10000});
  for (const direct of [false,true]) {
    if(direct) await page.goto('/shop/bundle/#report-start');
    await ready();
    await expect(note).toHaveCount(0);
    await page.locator('[data-year-options] summary').press('Enter');
    await field.selectOption('2026');
    if(width===320) await page.locator('button[data-dialog=site-menu]:visible').first().press('Enter');
    await page.locator((width===320?'#site-menu':'header')+' a[data-set-language=en]').press('Enter');
    await expect(page.locator('.shop-guide')).toContainText(direct?'Part 4 covers 2026':'Choose the Tojeong year again');
    expect(await page.evaluate(()=>document.referrer)).toBe('');
    await page.locator('main a[data-set-language=ko]').press('Enter');
    await ready();
    expect(await page.evaluate(()=>document.referrer)).toBe('');
    await expect(field).toHaveValue(direct?'2026':'2027');
    if (!direct) {
      await expect(page).toHaveURL(fresh);
      await expect(field).toBeVisible();
      await expect(field).toHaveAccessibleDescription(/기본값 2027년.*다시 선택/);
      await expect(page.locator('#a-y')).toHaveValue('');
      expect(await page.evaluate(()=>JSON.stringify(history.state))).not.toContain('2026');
      await page.reload();
      await ready();
      await expect(note).toContainText('다시 선택');
      await field.selectOption('2026');
      await expect(field).toHaveAccessibleDescription(/4부 토정비결 2026년/);
      await page.reload();
      await ready();
      await expect(field).toHaveValue('2026');
    }
    await expect(note).toContainText('3부 연간 운세 2027년 · 4부 토정비결 2026년');
    await expect(note).not.toContainText('다시 선택');
  }
  await page.goto(fresh);
  await ready();
  await expect(note).toHaveCount(0);
  await expect(field).toHaveValue('2027');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('토정비결 연결 · 정적 안내와 언어 전환에 연도만 전달', async ({page,baseURL})=>{
  const events=[];
  await page.exposeFunction('collectTestEvent',(name,fields)=>{ events.push({name,fields}); });
  await page.addInitScript(()=>{
    window.gtag=(kind,name,fields)=>{ if (kind==='event') window.collectTestEvent(name,fields); };
  });
  const verify=await openTojeongPreview(page,baseURL,'/en',2026);
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  await page.route('**/src/client/main.js*',async route=>{ await wait; await route.fallback(); });
  await page.locator('[data-tojeong-offer] a').press('Enter');
  await expect(page).toHaveURL('/en/shop/bundle/?tojeongYear=2026');
  const next = page.locator('main a[data-set-language=ko]');
  try {
    await expect(next).toHaveAttribute('inert','');
    await next.evaluate(link=>link.focus());
    await expect(next).not.toBeFocused();
  } finally { release(); }
  await expect(next).not.toHaveAttribute('inert');
  await next.press('Enter');
  await expect(page).toHaveURL('/shop/bundle/?tojeongYear=2026');
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  await expect(page.locator('#purchase-year')).toHaveValue('2026');
  await fillDaily(page,'가상봄');
  await page.locator('[data-purchase-submit]').press('Enter');
  await expect(page.locator('[data-purchase-review]')).toBeVisible();
  await expect.poll(()=>events.map(e=>e.name)).toContain('checkout_subject_confirm');
  expect(events.map(e=>e.name)).toContain('calc_complete');
  expect(events.map(e=>e.name)).not.toContain('payment_attempt');
  expect(decodeURIComponent(JSON.stringify(events))).not.toMatch(/가상봄|1993|\b223\b/);
  verify();
});

test('토정비결 연결 · 직접 진입과 범위 밖·중복·새 주문 구분', async ({page,baseURL})=>{
  const sandbox = { ...sandboxConfig(), now: Date.UTC(2026,11,26,3) };
  const errors=await openQuestionSite(page,baseURL,'/shop/bundle/',sandbox);
  for (const query of ['','?tojeongYear=2025','?tojeongYear=2028','?tojeongYear=2026&tojeongYear=2027','?fresh=1&tojeongYear=2026']) {
    if (query) await page.goto('/shop/bundle/'+query);
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(page.locator('#purchase-year')).toHaveValue('2027');
    const hint=page.locator('[data-year-source]');
    if (query.startsWith('?tojeongYear')) {
      await expect(hint).toContainText('연도를 확인할 수 없어요');
      await expect(page.locator('#purchase-year')).toBeVisible();
    } else await expect(hint).toHaveCount(0);
  }
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const width of [320,1440]) for (const prefix of ['', '/en']) {
  test(`궁합 카드와 안내 복귀 · 뒤로 두 번 ${width} ${prefix || 'ko'}`, async ({page,baseURL})=>{
    await page.setViewportSize({width,height:width===320?568:900});
    const sandbox={...sandboxConfig(), now:Date.UTC(2026,11,26,3)};
    const story=prefix+'/life-story/', life=prefix+'/lifetime/', pair=prefix+'/compatibility/';
    const errors=await openQuestionSite(page,baseURL,story,sandbox);
    const opener=page.locator('[data-dialog=tool-related]');
    for (const path of [life,pair]) {
      await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
      const dialog=await openReadingDialog(page,'related');
      await dialog.locator(`a[href="${path}"]`).press('Enter');
      await expect(page).toHaveURL(path);
    }
    for (const [path,forward] of [[life,false],[story,false],[life,true],[pair,true],[life,false],[story,false]]) {
      if (forward) await page.goForward(); else await page.goBack();
      await expect(page).toHaveURL(path);
      if (forward) continue;
      await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
      await expect(opener).toBeFocused();
      await expect(opener).toBeInViewport({ratio:1});
      await expect(page.locator('#tool-related')).toBeHidden();
      await expect(opener).toHaveAccessibleName(prefix?'Browse other readings':'다른 운세 둘러보기');
      await page.keyboard.press('Tab');
      await expect(page.locator('body')).not.toBeFocused();
      await expect(page.locator('a[href="#main"]:focus')).toHaveCount(0);
    }
    // 같은 화면에서 일반 링크로 나간 뒤에는 이전 카드의 복귀 표시가 남지 않는다.
    await page.locator(`a[href="${prefix}/today/"]:visible`).first().press('Enter');
    await expect(page).toHaveURL(prefix+'/today/');
    await page.goBack();
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    expect(await page.evaluate(()=>!!history.state?.relatedReturn)).toBe(false);
    await expect(opener).not.toBeFocused();
    await page.goto(life);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    await expect(opener).not.toBeFocused();
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

for (const width of [320,390]) for (const prefix of ['', '/en']) {
  test(`예시 링크 · 무료 링크 터치 영역과 Tab 가림 ${width} ${prefix || 'ko'}`,async ({page,baseURL})=>{
    await page.setViewportSize({width,height:width===320?568:844});
    const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
    const errors=await openQuestionSite(page,baseURL,prefix+'/lifetime/',sandbox);
    const dialog=await openReadingDialog(page,'related');
    const sample=dialog.locator(`a[href="${prefix}/compatibility/#public-example"]`);
    async function visibleHit(link) {
      await expect(link).toBeFocused();
      await expect.poll(()=>link.evaluate(el=>{
        const r=el.getBoundingClientRect();
        const center=r.left+r.width/2;
        return [r.top+3,r.top+r.height/2,r.bottom-3].every(y=>el.contains(document.elementFromPoint(center,y)));
      }),{timeout:2000}).toBe(true);
      await expect(link).toBeInViewport({ratio:1});
    }
    for (const link of [dialog.locator(`a[href="${prefix}/tti/compatibility/"]`),sample]) {
      for (let i=0; i<8 && !await link.evaluate(el=>el===document.activeElement); i++) await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      expect(await link.evaluate(el=>{
        const text=document.createRange();
        text.selectNodeContents(el);
        return text.getClientRects().length;
      })).toBe(1);
      expect.soft((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await visibleHit(link);
    }
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(prefix+'/compatibility/#public-example');
    await page.waitForLoadState('load');
    await expect(page.locator('#public-example:target')).toBeInViewport();
    if (!prefix) await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    const nav=page.locator('#public-example .example-nav a');
    for (const [key,i] of [['Tab',0],['Tab',1],['Shift+Tab',0]]) {
      await page.keyboard.press(key);
      await visibleHit(nav.nth(i));
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

test('궁합 카드와 안내 복귀 · 접힌 이용 안내와 로딩 중 직접 이동 구분', async ({page,baseURL})=>{
  const sandbox = { ...sandboxConfig(),now:Date.UTC(2026,11,26,3) };
  await page.setViewportSize({width:320,height:568});
  const errors=await openQuestionSite(page,baseURL,'/today/',sandbox);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  const opener=page.locator('[data-dialog=tool-related]');
  const guide=page.locator('details.m-reading-info');
  await guide.locator(':scope > summary').press('Enter');
  for (const interrupt of [false,true]) {
    const dialog=await openReadingDialog(page,'related');
    await dialog.locator('a[href="/life-story/"]').press('Enter');
    await expect(page).toHaveURL('/life-story/');
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    let release;
    const held=new Promise(resolve=>{release=resolve;});
    if (interrupt) await page.route('**/src/client/tool.js*',async route=>{await held; await route.fallback();});
    await page.goBack({waitUntil:'domcontentloaded'});
    try {
      if (interrupt) {
        await expect(page.locator('#tool')).not.toHaveAttribute('data-ready','true');
        await page.keyboard.press('Tab');
        await expect(page.locator('a.skip')).toBeFocused();
      }
    } finally { release(); }
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    if (interrupt) {
      await expect(page.locator('a.skip')).toBeFocused();
      await expect(guide).not.toHaveAttribute('open');
    } else {
      await expect(guide).toHaveAttribute('open','');
      await expect(opener).toBeFocused();
      await expect(opener).toBeInViewport({ratio:1});
    }
  }
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const prefix of ['', '/en']) test(`궁합 카드와 안내 복귀 · 두 사람의 유료 범위와 견본 ${prefix || 'ko'}`,async ({page,baseURL})=>{
  const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
  const errors=await openQuestionSite(page,baseURL,prefix+'/lifetime/',sandbox);
  await expect(page.locator('[data-dialog=tool-method]')).toHaveAccessibleName(prefix?'Open calculation method and score rules':'계산 방법과 점수 기준 보기');
  const dialog=await openReadingDialog(page,'related');
  const link=dialog.locator(`a[href="${prefix}/compatibility/"]`);
  const amount=fortuneProduct('compatibility').price;
  await expect(link).toContainText(prefix?'KRW '+amount:amount+'원');
  await expect(link).toContainText(prefix?/Korean/:/한국어/);
  await expect(link).toContainText('PDF');
  await expect(dialog.locator(`a[href="${prefix}/tti/compatibility/"]`)).toBeVisible();
  await dialog.locator(`a[href="${prefix}/tti/compatibility/"]`).press('Enter');
  await expect(page.locator('[data-sign-match]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-dialog=tool-related]')).toBeFocused();
  await openReadingDialog(page,'related');
  await dialog.locator(`a[href="${prefix}/compatibility/#public-example"]`).press('Enter');
  await expect(page.locator('#public-example')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-dialog=tool-related]')).toBeFocused();
  await openReadingDialog(page,'related');
  await link.press('Enter');
  if (prefix) {
    await expect(page.locator('[data-sale-product=compatibility]')).toContainText('KRW '+amount);
    await page.locator('main a[data-set-language=ko]').first().press('Enter');
  }
  await expect(page.locator('[data-purchase-submit]')).toContainText(amount+'원');
  await expect(page.locator('[data-purchase-person]')).toHaveCount(2);
  const full=questionSite(baseURL,false,sandbox.now).render(prefix+'/lifetime/').split('id="tool-related"')[1].split('</dialog>')[0];
  expect(full).toContain(`href="${prefix}/compatibility/"`);
  expect(full).not.toContain('PDF');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('오늘 월 미리보기 · 진입 직후 키보드로 고른 달에서 분야 본문으로 초점을 빼앗지 않는다', async ({page, baseURL}) => {
  const sandbox = { ...sandboxConfig(), now: Date.UTC(2026, 11, 26, 3) };
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(stamp => { Date.now = () => stamp; }, sandbox.now);
  const errors = await openQuestionSite(page, baseURL, '/today/', sandbox);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await fillDaily(page, '가상초록');
  await page.locator('#save-device').uncheck();
  await page.locator('#tool-form [type=submit]').press('Enter');
  await expect(page.locator('#month-offer')).toBeVisible();
  await page.goto('/');
  await page.goto('/today/#reading-love');
  await expect(page.locator('#reading-love')).toBeFocused();

  // 진입 위치를 맞추는 첫 프레임 전에 월 버튼으로 이동한 순서를 고정한다.
  await page.addInitScript(() => {
    const observer = new window.MutationObserver(() => {
      const month = document.querySelector('#tool[data-ready=true] #month-offer [data-month="9"]');
      if (!month) return;
      observer.disconnect();
      month.focus();
      requestAnimationFrame(() => requestAnimationFrame(() => { window.monthFrameDone = true; }));
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-ready'] });
  });
  await page.reload();
  await page.waitForFunction(() => window.monthFrameDone);
  const september = page.locator('#month-offer [data-month="9"]');
  await expect(september).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(september).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#month-offer .month-lock a')).toContainText('990원');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

const compareKey = 'myod:timing:bookmark:1';
for(const width of [320,1440]) test(`오늘 월 미리보기 복귀 · 주문과 두 달 비교, 가격·초점 ${width}`,async ({page,baseURL})=>{
  test.setTimeout(60000);
  const sandbox = {...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
  await page.setViewportSize({width,height:width===320?568:900});
  // 실제 뒤로 가기 유형을 확인하기 위해 성능 API는 그대로 둔다.
  await page.addInitScript(stamp=>{
    const today = Number(sessionStorage.getItem('test-day')) || stamp;
    Date.now = () => today;
  },sandbox.now);
  const errors=await openQuestionSite(page,baseURL,'/today/',sandbox);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await fillDaily(page,'가상초록');
  await page.locator('#save-device').uncheck();
  await page.locator('#tool-form [type=submit]').press('Enter');
  const offer=page.locator('#month-offer');
  const selected=offer.locator('[data-month][aria-pressed=true]');
  const locked=offer.locator('.month-lock a'),compare=offer.locator('[data-compare]');
  await expect(offer).toBeVisible();
  if(await offer.getAttribute('data-reading-offer')!=='love'){
    await page.locator('.area-switch a[href="#reading-love"]:visible').first().press('Enter');
  }
  await expect(offer).toHaveAttribute('data-reading-offer','love');
  await expect(selected).toHaveAttribute('data-month','12');
  for(const direct of [true,false]){
    await offer.locator('[data-month="9"]').press('Enter');
    const line=await offer.locator('.is-peak').innerText();
    await expect(locked).toContainText('990원');
    const trigger=direct?locked:compare;
    await trigger.press('Enter');
    await expect(page).toHaveURL('/shop/bundle/'+(direct?'#report-start':'#book-contents'));
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    if(!direct) await expect(page.locator('[data-book-field="annual-love"][aria-pressed=true]')).toBeVisible();
    await expect(page.locator('[data-purchase-submit]')).toContainText('990원');
    await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    await page.goBack();
    await expect(offer).toHaveAttribute('data-reading-offer','love');
    expect(await page.evaluate(()=>window.performance.getEntriesByType('navigation')[0].type)).toBe('back_forward');
    await expect(selected).toHaveAttribute('data-month','9');
    await expect(trigger).toBeFocused();
    await expect(trigger).toBeInViewport({ratio:1});
    expect(await offer.locator('.is-peak').innerText()).toBe(line);
    await page.keyboard.press('Tab');
    await expect(direct?compare:offer.locator('[data-all-chapters]')).toBeFocused();
    expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,localStorage]))).not.toMatch(/가상초록|1993/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  }
  await page.goto('/');
  await page.goto('/today/#reading-love');
  await expect(selected).toHaveAttribute('data-month','12');
  await offer.locator('[data-month="9"]').press('Enter');
  await locked.press('Enter');
  const form=page.locator('#purchase-form');
  await expect(form).not.toHaveAttribute('inert');
  if(!await form.locator('#a-name').isVisible()) await form.locator('[data-purchase-person=a] summary').first().press('Enter');
  await form.locator('#a-name').fill('가상파랑');
  await form.locator('[data-purchase-submit]').press('Enter');
  await expect(page).toHaveURL(/#order-review$/);
  await page.goBack();
  await expect(form).toBeVisible();
  await page.goBack();
  await expect(page.locator('#a-name')).toHaveValue('가상파랑');
  await expect(selected).toHaveAttribute('data-month','12');
  await offer.locator('[data-month="9"]').press('Enter');
  await locked.press('Enter');
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  const later = Date.UTC(width===320?2026:2027,11,27,3);
  const nextSite=questionSite(baseURL,true,later);
  await page.route('**/today/',route=>route.fulfill({contentType:'text/html',body:nextSite.render('/today/')}));
  await page.evaluate(stamp=>sessionStorage.setItem('test-day',String(stamp)),later);
  await page.goBack();
  const title=offer.locator('#daily-product-title');
  await expect(title).toContainText(width===320?'2027년':'2028년');
  const peak=(await title.innerText()).match(/(\d+)월/)[1];
  await expect(selected).toHaveAttribute('data-month',peak);
  await expect(locked).toHaveCount(0);
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

async function compareHome(page, baseURL, width) {
  const sandbox = {...sandboxConfig(), now: Date.UTC(2026,11,26,3)};
  await page.setViewportSize({width, height:width===320?568:900});
  await page.clock.setFixedTime(new Date(sandbox.now));
  const errors = await openQuestionSite(page,baseURL,'/',sandbox);
  return () => { expect(errors).toEqual([]); expect(sandbox.unexpected).toEqual([]); };
}
async function enterDates(page, resume = false) {
  await page.locator(resume ? '.q-resume a' : '.ed-free[href="/month/#compare"]').press('Enter');
  await expect(page).toHaveURL('/month/#compare');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
}
async function submitDates(page) {
  await page.locator('#a-y').pressSequentially('1993');
  await page.locator('#a-m').press('6');
  await page.locator('#a-d').press('7');
  await page.locator('[name=a-gender][value=F]').press('Space');
  await page.locator('#a-notime').press('Space');
  await page.locator('#tool-form [type=submit]').press('Enter');
  await expect(page.locator('#compare[open] select')).toHaveCount(4);
}
for (const width of [320,1440]) {
  test(`두 날짜 비교 진입 · 키보드·복원과 월간 언어 전환 ${width}`, async ({page,baseURL}) => {
    const done = await compareHome(page, baseURL, width);
    await enterDates(page);
    const note = page.locator('#compare-intro');
    await expect(note).toBeFocused();
    await expect(note).toBeInViewport({ratio:1});
    await page.locator('#tool-form [type=submit]').press('Enter');
    await expect(page.locator('#a-y')).toBeFocused();
    await submitDates(page);
    const verify = async () => {
      const summary = page.locator('#compare summary');
      await expect(summary).toBeFocused();
      await expect(summary).toBeInViewport({ratio:1});
      await expect(page.locator('#compare select').first()).toBeInViewport({ratio:1});
      await page.keyboard.press('Tab');
      await expect(page.locator('#compare select').first()).toBeFocused();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    };
    await verify();
    await page.locator('[data-pin-days]').press('Enter');
    await page.goto('/');
    await enterDates(page,true);
    await verify();
    await expect(page.locator('[data-set-language=en]').first()).toHaveAttribute('href','/en/month/');
    await page.locator('a[data-set-language=en]:visible').first().press('Enter');
    await expect(page).toHaveURL('/en/month/');
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    await page.goto('/month/');
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    await expect(note).toHaveCount(0);
    await expect(page.locator('#compare[open]')).toHaveCount(0);
    await page.locator('[data-edit-profile]:visible').first().press('Enter');
    await page.locator('#tool-form [type=submit]').press('Enter');
    await expect(page.locator('#reading-summary')).toBeFocused();
    done();
  });
  test(`두 날짜 비교 동기화 · 다른 탭의 삭제·교체와 지연 알림 ${width}`, async ({page,baseURL,context}) => {
    test.setTimeout(60000);
    const other = await context.newPage();
    await page.addInitScript(() => {
      window.addEventListener('storage',event=>{ if(window.delayBookmark) event.stopImmediatePropagation(); },true);
    });
    const done = await compareHome(page,baseURL,width);
    await enterDates(page);
    await submitDates(page);
    const selects = page.locator('#compare select');
    const pin = page.locator('[data-pin-days]');
    const value = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)),compareKey);
    const delay = flag => page.evaluate(flag=>{window.delayBookmark=flag;},flag);
    await selects.nth(0).selectOption('love');
    await selects.nth(1).selectOption('weekend');
    await selects.nth(2).selectOption('2026-12-26');
    await selects.nth(3).selectOption('2026-12-26');
    await expect(pin).toBeDisabled();
    await selects.nth(3).selectOption('2026-12-27');
    await pin.press('Enter');
    const saved = await value();
    expect(saved).toEqual({area:'love',first:'2026-12-26',second:'2026-12-27',through:'2027-01-24'});
    const finish = await compareHome(other,baseURL,width);
    await enterDates(other,true);
    await expect(other.locator('#compare-intro')).toBeFocused();
    await submitDates(other);
    await expect(other.locator('#compare summary')).toBeFocused();
    const second = other.locator('[data-pin-days]');
    await expect(second).toContainText('지우기');
    await second.press('Enter');
    await expect(pin).toContainText('저장하기');
    await expect(page.locator('.timing-bookmark [role=status]')).toContainText('지워');
    await second.press('Enter');
    await expect(pin).toContainText('지우기');
    // Space를 누른 채 다른 탭이 교체했다면 키를 뗄 때 원래 삭제 의도가 새 저장으로 바뀌지 않아야 한다.
    await pin.focus();
    await page.keyboard.down('Space');
    await other.locator('#compare select').first().selectOption('move');
    await second.press('Enter');
    await expect(pin).toContainText('바꾸기');
    await expect(page.locator('#compare-save-info')).toContainText('이동운');
    await page.keyboard.up('Space');
    expect(await value()).toEqual({...saved,area:'move'});
    await expect(page.locator('.timing-bookmark [role=status]')).toContainText('요청을 멈췄어요');
    await other.locator('#compare select').first().selectOption('love');
    await second.press('Enter');
    await expect(pin).toContainText('지우기');
    await delay(true);
    await second.press('Enter');
    await pin.press('Enter');
    expect(await value()).toBeNull();
    await expect(pin).toContainText('저장하기');
    await pin.press('Enter');
    await expect(second).toContainText('지우기');
    await other.locator('#compare select').first().selectOption('move');
    await second.press('Enter');
    await expect(pin).toContainText('지우기');
    await pin.press('Enter');
    expect(await value()).toEqual({...saved,area:'move'});
    await expect(pin).toContainText('바꾸기');
    await expect(selects.first()).toHaveValue('love');
    await expect(selects.nth(1)).toHaveValue('weekend');
    await pin.press('Enter');
    expect(await value()).toEqual(saved);
    await expect(second).toContainText('바꾸기');
    await second.press('Enter');
    await page.evaluate(()=>window.dispatchEvent(new window.PageTransitionEvent('pageshow',{persisted:true})));
    await expect(pin).toContainText('바꾸기');
    await delay(false);
    await other.goto('/');
    await other.locator('.q-resume button').press('Enter');
    await expect(pin).toContainText('저장하기');
    expect(await value()).toBeNull();
    await page.evaluate(key=>{
      const set = window.Storage.prototype.setItem;
      window.Storage.prototype.setItem = function(k,v){ if(k===key) throw Error('blocked'); return set.call(this,k,v); };
    },compareKey);
    await pin.press('Enter');
    await expect(page.locator('.timing-bookmark [role=status]')).toContainText('저장소');
    expect(await value()).toBeNull();
    done(); finish();
  });
}

async function returnOn(page, stamp) {
  await page.clock.setFixedTime(new Date(stamp + 'T00:01:00+09:00'));
  await page.evaluate(() => {
    window.dispatchEvent(new window.Event('focus'));
    document.dispatchEvent(new window.Event('visibilitychange'));
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', {persisted:true}));
  });
}
const readComparison = page => page.evaluate(key=>JSON.parse(localStorage.getItem(key)),compareKey);
async function savedWeekend(page,baseURL,width) {
  const done = await compareHome(page,baseURL,width);
  await enterDates(page);
  await submitDates(page);
  const fields = page.locator('#compare select');
  for (const [i,value] of ['love','weekend','2026-12-26','2026-12-27'].entries()) await fields.nth(i).selectOption(value);
  await page.locator('[data-pin-days]').press('Enter');
  return done;
}

for (const width of [320,1440]) {
  test(`두 날짜 비교 기한 · 기존 저장·마지막 날 교체·홈 복귀 ${width}`, async ({page,baseURL})=>{
    const done = await savedWeekend(page,baseURL,width);
    const saved = await readComparison(page);
    const fields = page.locator('#compare select');
    const pin = page.locator('[data-pin-days]');
    await page.goto('/');
    await returnOn(page,'2027-01-24');
    await enterDates(page,true);
    await expect(fields.first()).toHaveValue('love');
    await expect(fields.nth(2)).toHaveValue(saved.first);
    await expect(fields.nth(3)).toHaveValue(saved.second);
    await fields.first().selectOption('move');
    await pin.press('Enter');
    expect(await readComparison(page)).toEqual({...saved,area:'move'});
    await page.goto('/');
    await enterDates(page,true);
    await expect(fields.first()).toHaveValue('move');
    await expect(fields.nth(2)).toHaveValue(saved.first);
    await expect(fields.nth(3)).toHaveValue(saved.second);
    await page.goto('/');
    await page.locator('.q-resume a').focus();
    await returnOn(page,'2027-01-25');
    await expect(page.locator('.q-resume a')).toHaveCount(0);
    await expect(page.locator('[data-compare-expired]')).toContainText('기간');
    expect(await readComparison(page)).toBeNull();
    // 예전 빌드가 교체 시 잘못 연장한 저장분도 실제로 열 수 있는 기한에서 종료한다.
    await page.evaluate(([key,data])=>localStorage.setItem(key,JSON.stringify(data)),
      [compareKey,{...saved,through:'2027-02-22'}]);
    await page.goto('/month/#compare');
    await expect(page.locator('#compare [data-compare-notice]')).toContainText('기간');
    await expect(page.locator('#compare [data-compare-notice]')).toContainText('추천');
    await expect(pin).toContainText('저장하기');
    expect(await readComparison(page)).toBeNull();
    done();
  });

  test(`두 날짜 비교 자정 · 임시 선택과 초점, 일반 진입의 펼침, 범위 이탈 ${width}`, async ({page,baseURL})=>{
    const done = await savedWeekend(page,baseURL,width);
    const saved = await readComparison(page);
    const fields = page.locator('#compare select');
    const values = ()=>fields.evaluateAll(nodes=>nodes.map(field=>field.value));
    await fields.first().selectOption('move');
    await fields.nth(3).selectOption('2027-01-03');
    await fields.nth(3).focus();
    const draft = await values();
    const answer = await page.locator('#compare .answer').innerText();
    await returnOn(page,'2026-12-27');
    expect(await values()).toEqual(draft);
    await expect(fields.nth(3)).toBeFocused();
    await expect(fields.nth(3)).toBeInViewport();
    expect(await page.locator('#compare .answer').innerText()).toBe(answer);
    expect(await readComparison(page)).toEqual(saved);
    await page.goto('/month/');
    await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
    await expect(page.locator('#compare[open]')).toHaveCount(0);
    await page.locator('#compare summary').press('Enter');
    for (const [i,value] of ['move','weekday','2026-12-31','2027-01-04'].entries()) await fields.nth(i).selectOption(value);
    const future = await values();
    await fields.first().focus();
    await returnOn(page,'2026-12-28');
    await expect(page.locator('#compare[open]')).toBeVisible();
    await expect(fields.first()).toBeFocused();
    expect(await values()).toEqual(future);
    expect(await readComparison(page)).toEqual(saved);
    await fields.nth(2).focus();
    await returnOn(page,'2027-01-30');
    await expect(fields.nth(2)).toBeFocused();
    await expect(fields.nth(2)).toHaveValue('');
    await expect(fields.nth(3)).toHaveValue(future[3]);
    await expect(page.locator('#compare .answer')).toContainText('범위');
    await expect(page.locator('[data-pin-days]')).toBeDisabled();
    await fields.nth(2).selectOption('2027-02-01');
    await expect(page.locator('[data-pin-days]')).toBeEnabled();
    await expect(page.locator('#compare .answer')).not.toContainText('범위');
    await page.locator('#compare summary').press('Enter');
    await returnOn(page,'2027-01-31');
    await expect(page.locator('#compare[open]')).toHaveCount(0);
    await expect(page.locator('#compare summary')).toBeFocused();
    expect(await readComparison(page)).toBeNull();
    done();
  });

  test(`강화판 상세에서 운세책 · 유입 안내·키보드 선택과 해제 ${width}`,async ({page,baseURL})=>{
    const sandbox = sandboxConfig();
    await page.setViewportSize({width,height:width===320?568:900});
    const errors = await openQuestionSite(page,baseURL,width===320?'/shop/':'/en/shop/move/',sandbox);
    if (width===320) await page.locator('#read-move a').first().press('Enter');
    else await page.locator('a[data-set-language=ko]:visible').first().press('Enter');
    await page.locator('.rd-actions a[href="#reading-sample"]').press('Enter');
    await subject(page,'a');
    await page.locator('[data-purchase-submit]').press('Enter');
    const pay = page.locator('[data-purchase-pay]');
    await expect(pay).toContainText('990원');
    const link = page.locator('.rd-extra');
    await expect(link).toContainText('1,490원');
    await link.press('Enter');
    await expect(page).toHaveURL('/shop/bundle/?extra=move#report-start');
    const offer = page.locator('[data-extra-offer]');
    await expect(offer).toBeInViewport();
    for(const term of ['이동운','990원','+500원','1,490원']) await expect(offer).toContainText(term);
    await expect(page.locator('#a-name')).toHaveValue('가상하늘');
    await expect(page.locator('#a-y')).toHaveValue('1993');
    await page.locator('[data-purchase-submit]').press('Enter');
    await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    await expect(pay).toContainText('990원');
    const jump = page.locator('[data-extra-jump]');
    await expect(jump).toContainText('이동운');
    await jump.press('Enter');
    const option = page.locator('[data-edition-extra=move]');
    await expect(option).toBeFocused();
    await expect(option).toBeInViewport();
    await expect(option).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(pay).toContainText('1,490원');
    await page.keyboard.press('Space');
    await expect(pay).toContainText('990원');
    await page.goBack();
    await expect(offer).toBeVisible();
    await page.locator('.order-group > summary').filter({hasText:'가족 것까지'}).press('Enter');
    await page.locator('[data-quantity-increase]').press('Enter');
    await expect(offer).toBeHidden();
    await expect(page.locator('[data-purchase-submit]')).toContainText('1,980원');
    await page.locator('[data-quantity-decrease]').press('Enter');
    await expect(offer).toBeVisible();
    await checkScreen(page,'bundle','handoff');
    for(const url of ['/shop/bundle/','/shop/bundle/?extra=unknown#report-start','/shop/bundle/?extra=move#family','/shop/bundle/?extra=move&fresh=1#report-start']) {
      await page.goto(url);
      await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
      await expect(offer).toHaveCount(0);
      await expect(jump).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

for (const [width,area] of [[320,'love'],[390,'social'],[1440,'money'],[1440,'health']]) {
  test(`강화판 주문 확인 새로고침 · ${area} ${width} 안내와 재선택`, async ({page,baseURL}) => {
    const sandbox = {...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
    await page.setViewportSize({width,height:width===320?568:width===390?844:900});
    const english = area === 'social' || area === 'money';
    const errors = await openQuestionSite(page,baseURL,`${english?'/en':''}/shop/${area}/`,sandbox);
    if (english) await page.locator('a[data-set-language=ko]:visible').first().press('Enter');
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
    await page.locator('.rd-actions a[href="#reading-sample"]').press('Enter');
    await page.locator('[data-sample-index]').last().press('Enter');
    await expect(page.locator('[data-sample-index]').last()).toHaveAttribute('aria-pressed','true');
    await page.keyboard.press('Tab');
    await expect(page.locator('a.rd-extra')).toBeFocused();
    await page.keyboard.press('Enter');
    const url = `/shop/bundle/?extra=${area}`;
    const ready = () => expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
    const form = page.locator('#purchase-form');
    const note = form.locator('[data-extra-offer]');
    const year = form.locator('#purchase-year');
    const submit = form.locator('[data-purchase-submit]');
    const jump = page.locator('[data-extra-jump]');
    const pay = page.locator('[data-purchase-pay]');
    const option = page.locator(`[data-edition-extra="${area}"]`);
    const product = fortuneProduct(area).name;
    async function review() {
      await submit.press('Enter');
      await expect(page).toHaveURL(url+'#order-review');
      await expect(page.locator('[data-purchase-details]')).toContainText('토정비결2026년');
      await expect(page.locator('[data-purchase-details]')).toContainText('연간 운세2027년');
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      await expect(pay).toContainText('990원');
      await expect(jump).toContainText(product);
      await jump.press('Enter');
      await expect(option).toBeFocused();
      await expect(option).not.toBeChecked();
      await page.keyboard.press('Space');
      await expect(option).toBeChecked();
      await expect(pay).toContainText('1,490원');
    }
    await ready();
    await expect(note).toContainText(product);
    await form.locator('[data-year-options] summary').press('Enter');
    await year.selectOption('2026');
    await subject(page,'a');
    await review();
    await page.keyboard.press('Space');
    await expect(pay).toContainText('990원');
    await page.keyboard.press('Space');
    await expect(pay).toContainText('1,490원');
    await page.reload();
    await ready();
    await expect(page).toHaveURL(url+'#report-start');
    await expect(note).toBeVisible();
    for (const word of [product,'990원','+500원','1,490원','다시 선택']) await expect(note).toContainText(word);
    await expect(submit).toContainText('990원');
    await expect(year).toHaveValue('2026');
    await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,localStorage]))).not.toMatch(/가상하늘|1993|readingReview|orderPrivacy|consent/i);
    await review();
    await page.goBack();
    await expect(note).toBeVisible();
    await form.locator('.order-group > summary').filter({hasText:'가족 것까지'}).press('Enter');
    await form.locator('[data-quantity-increase]').press('Enter');
    await expect(note).toBeHidden();
    await expect(submit).toContainText('1,980원');
    await form.locator('[data-quantity-decrease]').press('Enter');
    await expect(note).toBeVisible();
    await expect(year).toHaveValue('2026');
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('강화판 주문 확인 새로고침 · 새 주문과 잘못된 출처, 조회 불가', async ({page,baseURL}) => {
  const sandbox = sandboxConfig();
  const errors = await openQuestionSite(page,baseURL,'/shop/',sandbox);
  const note = page.locator('[data-extra-offer]');
  const jump = page.locator('[data-extra-jump]');
  const ready = () => expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
  for (const query of ['fresh=1&extra=love','extra=money&extra=money','extra=unknown','extra=love&extra=study','extra=love']) {
    await page.goto('/shop/bundle/?'+query+'#order-review');
    await ready();
    await expect(note).toHaveCount(0);
    await expect(jump).toHaveCount(0);
  }
  const config = sandbox.config;
  for (const mode of ['disabled','error']) {
    // 같은 URL에서 해시만 바꾸면 직전 판매 중지 응답을 계속 사용하는 문서에 남는다.
    await page.goto('/shop/');
    await page.goto('/shop/bundle/?extra=study#report-start');
    await ready();
    if (mode === 'disabled') await subject(page,'a');
    else await expect(page.locator('#a-y')).toHaveValue('1993');
    await page.locator('[data-purchase-submit]').press('Enter');
    await expect(jump).toBeVisible();
    sandbox.configError = mode === 'error';
    sandbox.config = mode === 'disabled' ? {enabled:false,methods:[]} : config;
    await page.reload();
    await ready();
    await expect(note).toBeHidden();
    await page.locator('[data-purchase-submit]').press('Enter');
    await expect(jump).toBeHidden();
    await expect(page.locator('[data-purchase-pay]')).toBeDisabled();
    sandbox.config = config;
    sandbox.configError = false;
    if (mode === 'error') {
      await page.getByRole('button',{name:'결제수단 다시 불러오기'}).press('Enter');
      await expect(jump).toBeVisible();
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    }
  }
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [width,area,mode] of [[320,'social','retry'],[1440,'love','disabled'],[320,'health','slow']]) {
  test(`강화판 이동 링크와 결제수단 · ${mode} · ${width}`, async ({page,baseURL})=>{
    const sandbox = sandboxConfig();
    await page.setViewportSize({width,height:width===320?568:900});
    const errors = await openQuestionSite(page,baseURL,`/shop/${area}/`,sandbox);
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
    let release, recover;
    const response = new Promise(resolve=>{release=resolve;});
    const recovery = new Promise(resolve=>{recover=resolve;});
    let attempts = 0, previews = 0;
    await page.route(baseURL+'/api/commerce/config',async route=>{
      expect(route.request().method()).toBe('GET');
      if (++attempts===1) {
        await response;
        if (mode==='retry') return route.fulfill({status:503,json:{message:'점검'}});
        if (mode==='disabled') return route.fulfill({json:{enabled:false,methods:[]}});
      } else await recovery;
      return route.fulfill({json:sandbox.config});
    });
    await page.route(baseURL+'/api/commerce/preview',route=>{
      previews++;
      return route.fulfill({json:{summary:'가상의 한 쪽'}});
    });
    const jump = page.locator('[data-extra-jump]');
    const review = page.locator('[data-purchase-review]');
    const pay = page.locator('[data-purchase-pay]');
    const extras = review.locator('[data-edition-extra]:visible');
    const unavailable = async ()=>{
      await expect(jump).toBeHidden();
      await expect(review.getByRole('link',{name:/강화판 선택란/})).toHaveCount(0);
      await expect(extras).toHaveCount(0);
      await expect(pay).toBeDisabled();
      await expect(review.locator('[data-preview-options] summary')).toBeVisible();
    };
    try {
      await page.locator('.rd-extra').press('Enter');
      await expect(page).toHaveURL(`/shop/bundle/?extra=${area}#report-start`);
      await subject(page,'a');
      await expect(page.locator('[data-extra-offer]')).toBeHidden();
      await page.locator('[data-purchase-submit]').press('Enter');
      await expect(review).toBeVisible();
      await unavailable();
      await review.locator('[data-purchase-edit]').focus();
      await page.keyboard.press('Tab');
      await expect(review.locator('[data-preview-options] summary')).toBeFocused();
    } finally { release(); }
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
    if (mode!=='slow') {
      await unavailable();
      await review.locator('[data-preview-options] summary').press('Enter');
      await review.locator('[data-preview-request]').press('Enter');
      await expect(review.locator('[data-preview-summary]')).toHaveText('가상의 한 쪽');
      await expect(review).toHaveAttribute('aria-busy','false');
      expect(previews).toBe(1);
    }
    const retry = page.getByRole('button',{name:'결제수단 다시 불러오기'});
    if(mode==='retry'){
      try {
        await retry.press('Enter');
        await expect(retry).toBeDisabled();
        await page.keyboard.press('Enter');
        await unavailable();
      } finally { recover(); }
      await expect(retry).toHaveCount(0);
      await expect(jump).toBeFocused();
    }
    if (mode==='disabled') {
      await expect(retry).toHaveCount(0);
      await expect(page.locator('[data-purchase-status]')).toContainText('결제할 수 없어요');
      await unavailable();
    } else {
      await expect(extras).toHaveCount(1);
      const otherEditions = review.locator('[data-more-editions] summary');
      await otherEditions.press('Enter');
      await expect(extras).toHaveCount(editionIds.length);
      await otherEditions.press('Enter');
      await expect(jump).toBeVisible();
      await jump.press('Enter');
      await expect(page.locator(`[data-edition-extra=${area}]`)).toBeFocused();
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      await expect(pay).toContainText('990원');
    }
    expect(attempts).toBe(mode==='retry'?2:1);
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

test('강화판 상세에서 운세책 · 판매 복구 모드에서는 분야와 추가 선택을 노출하지 않는다', async ({page,baseURL})=>{
  const sandbox = {...sandboxConfig(),paidReadings:false};
  const errors = await openQuestionSite(page,baseURL,'/shop/bundle/?extra=move#report-start',sandbox);
  await expect(page.locator('#purchase-form')).toBeVisible();
  await expect(page.locator('[data-extra-offer],[data-extra-jump],[data-edition-extra]')).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

async function clearFromEnglish(page) {
  await page.locator('[data-manage-profiles]:visible').first().click();
  await page.locator('.m-manage-data summary').click();
  await page.locator('[data-clear-people]').click();
  await expect(page.locator('#profile-manager')).not.toBeVisible();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#a-y')).toHaveValue('');
}

test('탭 간 삭제 · 영문 모두 삭제 후 한국어 결과와 열린 주문, 새로고침과 새 동의', async ({ page, context, baseURL }) => {
  test.setTimeout(90000);
  const errors = await privacyPage(page, baseURL, '/today/');
  await fillDaily(page, '가상솔');
  await page.locator('.m-remember').click();
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('[data-storage-status]')).toContainText('저장했습니다');
  await page.evaluate(() => {
    sessionStorage.setItem('ohaeng:tojeong', '토정 보존');
    localStorage.setItem('myod:purchase:mock', 'sent');
  });
  const other = await context.newPage();
  const remoteErrors = await privacyPage(other, baseURL, '/en/today/');
  await expect(other.locator('#a-name')).toHaveValue('가상솔');
  const checkout = await context.newPage();
  const sandbox = sandboxConfig();
  const orderErrors = await openQuestionSite(checkout, baseURL, '/shop/bundle/', sandbox);
  await expect(checkout.locator('#a-y')).toHaveValue('1993');
  await checkout.locator('[data-purchase-submit]').click();
  await expect(checkout.locator('[data-purchase-details]')).toContainText('가상솔');
  await checkout.locator('[data-purchase-review] a[href="/privacy/#fortune-purchase"]').press('Enter');
  await expect(checkout.locator('#purchase-privacy')).toBeVisible();
  await clearFromEnglish(other);
  await expect(checkout.locator('#purchase-privacy')).toBeHidden();
  await expect(page.locator('#a-y')).toHaveValue('');
  await expect(page.locator('#a-name')).toHaveValue('');
  await expect(page.locator('#save-device')).not.toBeChecked();
  await expect(page.locator('#result .result-share')).toHaveCount(0);
  await expect(checkout.locator('#a-name')).toHaveValue('');
  await expect(checkout.locator('#a-y')).toHaveValue('');
  await expect(checkout.locator('[data-purchase-review]')).toBeHidden();
  await expect(checkout.locator('[data-purchase-details]')).not.toContainText('가상솔');
  await checkout.goBack();
  await checkout.goForward();
  await expect(checkout.locator('[data-purchase-review]')).toBeHidden();
  await expect(checkout.locator('#purchase-privacy')).toBeHidden();
  await expect(checkout.locator('#a-y')).toHaveValue('');
  await expect(checkout.locator('#a-name')).toHaveValue('');
  expect(sandbox.unexpected).toEqual([]);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('#result .result-share')).toHaveCount(0);
  expect(await page.evaluate(() => [sessionStorage.getItem('ohaeng:profile'), sessionStorage.getItem('ohaeng:save-device'),
    sessionStorage.getItem('ohaeng:tojeong'), localStorage.getItem('myod:purchase:mock')])).toEqual([null, null, '토정 보존', 'sent']);
  await page.reload();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#a-name')).toHaveValue('');
  await expect(page.locator('.m-remember')).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/shop/bundle/');
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  await expect(page.locator('#a-y')).toHaveValue('');
  await page.goBack();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#a-y')).toHaveValue('');
  await fillDaily(page, '새동의');
  await page.locator('.m-remember').click();
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('[data-storage-status]')).toContainText('저장했습니다');
  await other.reload();
  await expect(other.locator('#a-name')).toHaveValue('새동의');
  expect([...errors, ...orderErrors, ...remoteErrors, ...sandbox.unexpected]).toEqual([]);
});

test('탭 간 삭제 · 개별 삭제는 다른 사람과 새 입력을 지우지 않고 저장은 다시 동의받는다', async ({ page, context, baseURL }) => {
  await privacyPage(page, baseURL, '/today/');
  await page.evaluate(async () => {
    const { save } = await import('/src/client/profile.js');
    const p = { calendar: 'solar', y: 1993, m: 6, d: 7, gender: 'F', noTime: true };
    await save('b', { ...p, name: '가상별' });
    await save('a', { ...p, name: '가상솔' });
  });
  await page.reload();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  const other = await context.newPage();
  await privacyPage(other, baseURL, '/en/today/');
  await other.locator('[data-manage-profiles]:visible').first().click();
  const row = other.locator('.profile-list li').filter({ hasText: '가상솔' });
  await row.locator('[data-delete-person]').click();
  await row.locator('[data-confirm-delete]').click();
  await expect(page.locator('#a-name')).toHaveValue('');
  await expect(page.locator('#save-device')).not.toBeChecked();
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('ohaeng:partner')).name)).toBe('가상별');
  await fillDaily(page, '직접입력');
  await page.locator('.m-remember').click();
  await other.keyboard.press('Escape');
  await clearFromEnglish(other);
  await expect(page.locator('#save-device')).not.toBeChecked();
  await expect(page.locator('#a-name')).toHaveValue('직접입력');
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('#result .result-share')).toHaveCount(1);
  expect(await page.evaluate(async () => (await import('/src/client/profile.js')).listPeople())).toEqual([]);
});

test('탭 간 수정 · 같은 사람의 이름과 날짜 변경 후 이전 주문을 닫고 재확인한다', async ({ page, context, baseURL }) => {
  test.setTimeout(90000);
  const errors = await privacyPage(page, baseURL, '/today/');
  await fillDaily(page, '가상솔');
  await page.locator('.m-remember').click();
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('[data-storage-status]')).toContainText('저장했습니다');
  const other = await context.newPage();
  const otherErrors = await privacyPage(other, baseURL, '/en/today/');
  const buyer = await context.newPage();
  const sandbox = sandboxConfig();
  const buyerErrors = await openQuestionSite(buyer, baseURL, '/shop/bundle/', sandbox);
  const submit = buyer.locator('[data-purchase-submit]');
  const details = buyer.locator('[data-purchase-details]');
  await expect(buyer.locator('#a-name')).toHaveValue('가상솔');
  await submit.click();
  await expect(details).toContainText('1993.6.7');
  await other.locator('[data-manage-profiles]:visible').first().click();
  const edit = async (field, value) => {
    await other.locator('[data-edit-person]').click();
    await other.locator('#person-' + field).fill(value);
    await other.locator('#person-editor [type=submit]').click();
    await expect(other.locator('[data-edit-person]')).toBeVisible();
  };
  await edit('name', '가상수정');
  await expect(page.locator('#a-name')).toHaveValue('가상수정');
  await expect(page.locator('#result')).not.toContainText('가상솔');
  await expect(submit).toBeVisible();
  await expect(buyer.locator('[data-purchase-pay]')).toBeDisabled();
  await expect(details).toBeEmpty();
  await expect(buyer.locator('#a-name')).toHaveValue('가상수정');
  await submit.click();
  await expect(details).toContainText('가상수정');
  await edit('y', '1992');
  await expect(buyer.locator('#a-y')).toHaveValue('1992');
  await expect(submit).toBeVisible();
  await expect(buyer.locator('[data-purchase-review]')).toBeHidden();
  await submit.click();
  await expect(details).toContainText('1992.6.7');
  await expect(buyer.locator('[data-purchase-pay]')).toContainText('990원');
  await checkScreen(buyer, 'profile', 'review-updated');
  await buyer.goBack();
  await expect(buyer.locator('#a-y')).toHaveValue('1992');
  await page.reload();
  await expect(page.locator('#a-name')).toHaveValue('가상수정');
  await page.goto('/shop/bundle/#report-start');
  await expect(page.locator('#a-y')).toHaveValue('1992');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-purchase-details]')).toContainText('가상수정 · 양력 · 1992.6.7');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/가상솔|가상수정|1993-06|1992-06/);
  expect([...errors, ...otherErrors, ...buyerErrors, ...sandbox.unexpected]).toEqual([]);
});

test('탭 간 수정 · 궁합 상대와 수정 중인 초안 및 과거 구매 정보 분리', async ({ page, context, baseURL }) => {
  test.setTimeout(60000);
  const sandbox = sandboxConfig();
  const errors = await openQuestionSite(page, baseURL, '/', sandbox);
  const id = await page.evaluate(async () => {
    const { save } = await import('/src/client/profile.js');
    const birth = { calendar: 'solar', y: 1993, m: 6, d: 7, gender: 'F', noTime: true };
    await save('a', { ...birth, name: '가상솔' });
    return (await save('b', { ...birth, name: '가상별' })).profileId;
  });
  await page.goto('/compatibility/');
  await expect(page.locator('#b-name')).toHaveValue('가상별');
  const other = await context.newPage();
  await privacyPage(other, baseURL, '/en/today/');
  const change = name => other.evaluate(async ({ id, name }) => {
    const { savePerson } = await import('/src/client/profile.js');
    await savePerson({ name, calendar: 'solar', y: 1992, m: 6, d: 7, gender: 'F', noTime: true }, id);
  }, { id, name });
  const library = await context.newPage();
  const state = await openLibrary(library, baseURL, 390, '', { status: 'PAID', canPay: false, targetYear: 2027 });
  await library.locator('.purchase-order a').click();
  const frame = library.frameLocator('[data-purchase-report]').locator('main');
  await expect(frame).toHaveText('가상 운세책 본문');
  const reads = state.reads.slice();
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-purchase-details]')).toContainText('가상별');
  await change('수정별');
  await expect(page.locator('#b-name')).toHaveValue('수정별');
  await expect(page.locator('#b-y')).toHaveValue('1992');
  await expect(page.locator('#a-name')).toHaveValue('가상솔');
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  await page.locator('#b-name').fill('직접입력');
  await change('다른수정');
  await expect(page.locator('#b-saved-person')).toContainText('다른수정');
  await expect(page.locator('#b-name')).toHaveValue('직접입력');
  await expect(frame).toHaveText('가상 운세책 본문');
  expect(state.reads).toEqual(reads);
  expect([...errors, ...sandbox.unexpected, ...state.unexpected]).toEqual([]);
});

test('탭 간 수정 · 알림이 늦으면 이전 주문으로 진행하지 않고 새로고침에도 최신 정보를 쓴다', async ({ page, context, baseURL }) => {
  test.setTimeout(60000);
  await page.addInitScript(() => window.addEventListener('storage', event => event.stopImmediatePropagation(), true));
  const sandbox = sandboxConfig();
  const errors = await openQuestionSite(page, baseURL, '/', sandbox);
  const saved = await page.evaluate(async () => (await import('/src/client/profile.js')).save('a', {
    name: '가상솔', y: 1993, m: 6, d: 7, gender: 'F', calendar: 'solar', noTime: true,
  }));
  const other = await context.newPage();
  await privacyPage(other, baseURL, '/en/today/');
  await page.goto('/shop/bundle/');
  await expect(page.locator('#a-y')).toHaveValue('1993');
  await page.locator('[data-purchase-submit]').click();
  const pay = page.locator('[data-purchase-pay]');
  await expect(pay).toBeEnabled();
  const change = y => other.evaluate(async ({ y, saved }) => {
    await (await import('/src/client/profile.js')).savePerson({ ...saved, y }, saved.profileId);
  }, { y, saved });
  await change(1992);
  if (await pay.isVisible()) await pay.click();
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  await expect(page.locator('[data-purchase-error]')).toBeVisible();
  await expect(page.locator('#a-y')).toHaveValue('1992');
  await change(1991);
  await page.reload();
  await expect(page.locator('#a-y')).toHaveValue('1991');
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('[data-purchase-details]')).toContainText('1991.6.7');
  expect([...errors, ...sandbox.unexpected]).toEqual([]);
});

test('미리보기 직전 · 알림 지연 중 수정·삭제를 확인하고 늦은 응답과 이전 생일을 버린다', async ({ page, context, baseURL }) => {
  test.setTimeout(80000);
  const sandbox = sandboxConfig();
  await page.addInitScript(() => window.addEventListener('storage', event => event.stopImmediatePropagation(), true));
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openQuestionSite(page, baseURL, '/', sandbox);
  const saved = await page.evaluate(async () => (await import('/src/client/profile.js')).save('a', {
    name: '가상솔', y: 1993, m: 6, d: 7, gender: 'F', calendar: 'solar', noTime: true,
  }));
  const other = await context.newPage();
  await privacyPage(other, baseURL, '/en/today/');
  const editPerson = y => other.evaluate(async ({ saved, y }) => {
    const { savePerson, deletePerson } = await import('/src/client/profile.js');
    if (y) await savePerson({ ...saved, y }, saved.profileId);
    else await deletePerson(saved.profileId);
  }, { saved, y });
  const sent = [];
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route(baseURL + '/api/commerce/preview', async route => {
    const { people } = route.request().postDataJSON();
    sent.push(people[0].y);
    if (sent.length === 1) await hold;
    return route.fulfill({ json: { summary: people[0].y + '년 견본' } });
  });
  await page.goto('/shop/bundle/#report-start');
  const submit = page.locator('[data-purchase-submit]');
  const preview = page.locator('[data-preview-request]');
  const summary = page.locator('[data-preview-summary]');
  const review = async () => {
    await submit.click();
    await page.locator('[data-preview-options] summary').click();
    await expect(preview).toBeEnabled();
  };
  await expect(page.locator('#a-y')).toHaveValue('1993');
  try {
    await review();
    await editPerson(1992);
    await preview.click();
    await expect(submit).toBeVisible();
    expect(sent).toEqual([]);
    await expect(page.locator('#a-y')).toHaveValue('1992');
    await review();
    await preview.click();
    await expect.poll(() => sent).toEqual([1992]);
    await editPerson(1991);
  } finally { release(); }
  await expect(submit).toBeVisible();
  await expect(summary).toBeHidden();
  await expect(summary).not.toContainText('1992');
  await review();
  await preview.click();
  await expect(summary).toHaveText('1991년 견본');
  await page.locator('[data-purchase-edit]').click();
  await review();
  await editPerson(null);
  await preview.click();
  await expect(submit).toBeVisible();
  await expect(page.locator('#a-y')).toHaveValue('');
  expect(sent).toEqual([1992, 1991]);
  await subject(page, 'a');
  await page.locator('#a-y').fill('1989');
  await review();
  await other.evaluate(async () => {
    const { savePerson } = await import('/src/client/profile.js');
    const person = await savePerson({ name: '다른사람', y: 1990, m: 4, d: 7, gender: 'F', calendar: 'solar', noTime: true });
    await savePerson({ ...person.profile, name: '이름수정' }, person.id);
  });
  await preview.click();
  await expect(summary).toHaveText('1989년 견본');
  expect(sent).toEqual([1992, 1991, 1989]);
  expect([...errors, ...sandbox.unexpected]).toEqual([]);
});

test('탭 간 삭제 · 저장 알림이 지연된 탭도 재방문 시 이전 입력을 쓰지 않는다', async ({ page, context, baseURL }) => {
  await page.addInitScript(() => window.addEventListener('storage', e => e.stopImmediatePropagation(), true));
  await privacyPage(page, baseURL, '/today/');
  await fillDaily(page, '가상솔');
  await page.locator('.m-remember').click();
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('[data-storage-status]')).toContainText('저장했습니다');
  const other = await context.newPage();
  await privacyPage(other, baseURL, '/en/today/');
  await clearFromEnglish(other);
  await page.reload();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#a-y')).toHaveValue('');
  await expect(page.locator('#save-device')).not.toBeChecked();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/가상솔|1993/);
});

for (const [path, pair] of [['/today/', false], ['/en/today/', false], ['/compatibility/', true], ['/en/compatibility/', true]]) {
  test(`이름 없이 공유 · ${path} · 원본 보존 및 채널별 제외`, async ({ page, baseURL }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      window.sent = []; window.drawn = []; window.events = [];
      window.gtag = (...args) => window.events.push(args);
      window.open = url => window.sent.push(url);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async url => window.sent.push(url) } });
      Object.defineProperty(navigator, 'share', { value: async payload => window.sent.push(payload) });
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      const draw = window.CanvasRenderingContext2D.prototype.fillText;
      window.CanvasRenderingContext2D.prototype.fillText = function(...args) {
        window.drawn.push(args[0]); return draw.apply(this, args);
      };
    });
    const errors = await privacyPage(page, baseURL, path);
    await fillDaily(page, '가상솔');
    if (pair) {
      await page.locator('#b-name').fill('가상별');
      await page.locator('#b-y').fill('1994');
      await page.locator('#b-m').selectOption('8');
      await page.locator('#b-d').selectOption('9');
      await page.locator('[name=b-gender][value=M]').check();
      await page.locator('#b-notime').check();
    }
    await page.locator('#tool-form [type=submit]').click();
    const bar = page.locator('.result-share');
    const preview = bar.locator('[data-share-preview]');
    const toggle = bar.getByRole('checkbox', { name: path.startsWith('/en') ? 'Share without names' : '이름 없이 공유' });
    await expect(preview).toContainText('가상솔');
    if (pair) await expect(preview).toContainText('가상별');
    const original = await page.evaluate(() => [sessionStorage.getItem('ohaeng:profile'), sessionStorage.getItem('ohaeng:partner')]);
    const send = method => bar.locator(`[data-share="${method}"]`).click();
    await send('copy');
    const named = new URL(await page.evaluate(() => window.sent.pop()));
    expect(named.searchParams.get('n')).toBe('가상솔');
    if (pair) expect(named.searchParams.get('n2')).toBe('가상별');
    await toggle.press('Space');
    await expect(toggle).toBeChecked();
    await expect(preview).not.toContainText(/가상솔|가상별/);
    await bar.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await checkScreen(page, pair ? 'pair' : 'daily', path.startsWith('/en') ? 'anonymous-en' : 'anonymous-ko');
    for (const method of ['copy', 'native', 'x', 'facebook', 'image']) await send(method);
    await expect.poll(() => page.evaluate(() => window.sent.length)).toBe(5);
    const { sent, drawn, events } = await page.evaluate(() => ({ sent: window.sent, drawn: window.drawn, events: window.events }));
    expect(drawn.length).toBeGreaterThan(3);
    expect(sent[4].files).toHaveLength(1);
    for (const url of [sent[0], sent[1].url, new URL(sent[2]).searchParams.get('url'), new URL(sent[3]).searchParams.get('u')]) {
      const params = new URL(url).searchParams;
      expect(params.has('n') || params.has('n2')).toBe(false);
      expect(params.get('s')).toBe(named.searchParams.get('s'));
    }
    expect(decodeURIComponent(JSON.stringify([sent, drawn, events]))).not.toMatch(/가상솔|가상별|1993|1994/);
    expect(await page.evaluate(() => [sessionStorage.getItem('ohaeng:profile'), sessionStorage.getItem('ohaeng:partner')])).toEqual(original);
    await expect(page.locator('#a-name')).toHaveValue('가상솔');
    await toggle.uncheck();
    await expect(preview).toContainText('가상솔');
    expect(errors).toEqual([]);
  });
}

for (const prefix of ['', '/en']) {
  test(`만세력 공유 범위 · 일주만 담고 원국과 강약은 내 화면에 둔다 · ${prefix || 'ko'}`, async ({ page, baseURL }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      window.canvasText = [];
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async url => { window.copied = url; } } });
      const draw = window.CanvasRenderingContext2D.prototype.fillText;
      window.CanvasRenderingContext2D.prototype.fillText = function(...args) {
        window.canvasText.push(args[0]); return draw.apply(this, args);
      };
    });
    const path = prefix + '/manseryeok/';
    const errors = await privacyPage(page, baseURL, path);
    for (const time of ['14:30', null]) {
      const saved = await page.evaluate(async time => (await import('/src/client/profile.js')).save('a', {
        name: '가상솔', calendar: 'solar', y: 1993, m: 6, d: 7, gender: 'F', timeMode: 'exact', time, noTime: !time,
      }), time);
      await page.goto(path);
      const bar = page.locator('.result-share');
      await bar.getByRole('checkbox').press('Space');
      const download = page.waitForEvent('download');
      await bar.locator('[data-share=image]').click();
      await download;
      const drawn = await page.evaluate(() => window.canvasText.join(' '));
      expect(drawn).not.toMatch(/원국|강약|Birth chart|Day Master strength|辛未|戊午|癸酉|가상솔|1993|14:30/);
      await expect(bar).toContainText(prefix ? 'day pillar' : '일주');
      await expect(bar).toContainText(prefix ? 'full chart' : '전체 원국');
      await bar.locator('[data-share=copy]').click();
      const params = new URL(await page.evaluate(() => window.copied)).searchParams;
      expect(params.get('i')).toBeTruthy();
      expect(params.has('n')).toBe(false);
      expect(await page.evaluate(async () => (await import('/src/client/profile.js')).load('a'))).toEqual(saved);
      await bar.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (time) await checkScreen(page, 'manse', prefix ? 'en' : 'ko');
    }
    await page.goto(prefix + '/privacy/');
    await expect(page.locator('main')).toContainText(prefix ? 'full chart' : '전체 원국');
    expect(errors).toEqual([]);
  });
}

test('이름 없이 공유 · 미입력은 별도 선택 없이 이름을 제외한다', async ({ page, baseURL }) => {
  await privacyPage(page, baseURL, '/today/');
  await fillDaily(page, '');
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('.result-share [data-share-preview]')).toContainText('이름 제외');
  await expect(page.locator('.result-share label')).toBeHidden();
});

test('홈 맛보기는 저장한 사람과 무관한 가상 인물임을 첫 화면에서 밝힌다', async ({ page, baseURL }) => {
  await page.setViewportSize({width: 390, height: 844});
  const errors = await openQuestionSite(page, baseURL, '/', sandboxConfig());
  const sample = page.locator('.m-sample');
  for (const saved of [false, true]) {
    if (saved) await page.evaluate(async () => {
      const { save } = await import('/src/client/profile.js');
      await save('a', { y: 1993, m: 6, d: 7, gender: 'F', calendar: 'solar', noTime: true });
    });
    for (const prefix of ['', '/en']) {
      await page.goto(prefix + '/');
      await expect(sample).toBeVisible();
      const stamp = await sample.getAttribute('data-reading-example-date');
      const score = day(buildChart({ ...EXAMPLE_INPUT }), parseISO(stamp)).overall.score;
      await sample.scrollIntoViewIfNeeded();
      if (!saved) await checkScreen(page, prefix ? 'sample-en' : 'sample-ko', 'closed');
      const badge = sample.getByText(prefix ? 'Fictional example' : '가상 인물 예시', {exact: true});
      const action = sample.locator('.m-sample-start');
      await expect(action).toHaveAttribute('href', prefix + '/today/');
      if (!prefix) await expect(action).toContainText(saved ? '내 운세 바로 보기' : '내 생일로 오늘 운세 열기');
      for (const open of [false, true]) {
        if (open) await sample.locator('summary').press('Enter');
        await expect(badge).toBeVisible();
        await expect(sample.locator('header .note')).toHaveText(stamp);
        await expect(sample.locator('[data-example-score]')).toHaveText(String(score));
        await expect(sample.locator('.home-reading-input')).toBeVisible({ visible: open });
      }
    }
  }
  expect(errors).toEqual([]);
});

test('영어 보관함에서 한국어 구매 내역을 열고 돌아온다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openQuestionSite(page, baseURL, '/en/shop/orders/', sandbox);
  await page.route(baseURL + '/api/commerce/orders', route => route.request().method() === 'GET' ? route.fulfill({json: []}) : route.fallback());
  await checkScreen(page, 'orders-en', 'help');
  const guide = page.locator('main .shop-guide');
  await expect(guide).not.toContainText(/KRW|NICEPAY|% off/);
  await expect(guide).toContainText(/cookies/);
  await guide.getByRole('link', {name: 'Open my reports in Korean'}).click();
  await expect(page).toHaveURL('/shop/orders/');
  await expect(page.locator('[data-purchase-orders]')).toContainText('아직 구매한 운세가 없습니다');
  await page.goBack();
  await expect(page).toHaveURL('/en/shop/orders/');
  await expect(guide.getByRole('link', {name: 'Open my reports in Korean'})).toBeVisible();
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('빠른 메뉴의 현재 위치와 유료 운세 강조는 상세와 뒤로 가기에서도 구분된다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({width: 390, height: 844});
  const errors = await openQuestionSite(page, baseURL, '/', sandbox);
  await page.route(baseURL + '/api/commerce/orders', route => route.request().method() === 'GET' ? route.fulfill({json: []}) : route.fallback());
  const nav = page.locator('.m-bottom');
  const check = async (href, exact = false) => {
    const current = nav.locator('[aria-current]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('href', href);
    await expect(current).toHaveAttribute('aria-current', exact ? 'page' : 'location');
    await expect(current).toHaveCSS('text-decoration-line', 'underline');
    await expect(nav.locator('[data-dialog]')).not.toHaveAttribute('aria-current');
  };
  await checkScreen(page, 'nav', 'home');
  await check('/', true);
  for (const path of ['/tti/today/', '/today/', '/shop/']) {
    await nav.locator(`[href="${path}"]`).click();
    await check(path, true);
    if (path === '/tti/today/') {
      await page.locator('.tti-nav a[href="/tti/tomorrow/"]').click();
      await expect(page).toHaveURL('/tti/tomorrow/');
      await check('/tti/today/');
      await page.goBack();
      await check('/tti/today/', true);
    }
  }
  await page.locator('#read-career [data-commerce-select]').click();
  await check('/shop/');
  await page.goBack();
  await check('/shop/', true);
  await page.locator('.question-intro a').click();
  await check('/shop/');
  await page.goto('/compatibility/');
  await check('/shop/');
  await page.goto('/en/shop/orders/');
  await check('/en/shop/');
  expect(errors).toEqual([]);
  expect(sandbox.unexpected).toEqual([]);
});

test('강화판 가격 비교와 상품 바로가기에서 마지막 궁합까지 탐색한다', async ({page, baseURL}) => {
  await page.setViewportSize({width: 390, height: 844});
  const errors = await openQuestionSite(page, baseURL, '/shop/', sandboxConfig());
  const header = page.locator('.question-intro');
  for (const text of ['단품 990원', '+500원', '1,490원', '궁합']) await expect(header).toContainText(text);
  const index = page.locator('.print-index');
  const next = index.getByRole('button', { name: '다음 상품 보기' });
  const last = index.getByRole('link', {name: '궁합'});
  await expect(next).toBeVisible();
  await checkScreen(page, 'catalog', 'prices');
  await page.setViewportSize({width: 320, height: 740});
  await checkScreen(page, 'catalog', 'prices');
  await next.click();
  await expect(index.locator('a').first()).not.toBeInViewport();
  await index.locator('a').first().focus();
  for (let i = 1; i < await index.locator('a').count(); i++) await page.keyboard.press('Tab');
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ratio: 0.98});
  await last.press('Enter');
  await expect(last).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('#read-compatibility')).toBeInViewport();
  await checkScreen(page, 'catalog', 'last');
  await page.setViewportSize({width: 1280, height: 900});
  await expect(next).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  await checkScreen(page, 'catalog', 'prices');
  expect(errors).toEqual([]);
});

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

test.describe('상품 발견과 상세 도달', () => {
  test.describe.configure({ timeout: 60000 });
  const events = (page, name) => page.evaluate(name =>
    window.events.filter(e => e.name === name).map(e => e.params), name);
  const ready = page => expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true', { timeout:30000 });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.events = [];
      window.gtag = (op, name, params) => {
        if (op === 'event') window.events.push({ name, params });
      };
    });
  });

  test('주문서 스크립트를 기다리는 동안에도 상세는 한 번 집계한다', async ({ page, baseURL }) => {
    let release;
    const block = new Promise(resolve => { release = resolve; });
    await page.route('**/src/client/purchase.js*', async route => {
      await block;
      return route.continue();
    });
    const sandbox = sandboxConfig();
    try {
      await openQuestionSite(page, baseURL, '/shop/money/', sandbox);
      await expect(page.locator('.rd-hero h1')).toBeVisible();
      await expect(page.locator('#purchase-form')).toHaveAttribute('inert', '');
      await expect.poll(() => events(page, 'view_item')).toMatchObject([{
        currency: 'KRW', value: 990, commerce_version: '5',
        items: [{ item_id:'money', price:990, quantity:1 }],
      }]);
      expect(await events(page, 'checkout_ready')).toEqual([]);
    } finally { release(); }
    await ready(page);
    expect(await events(page, 'view_item')).toHaveLength(1);
    expect(await events(page, 'checkout_ready')).toMatchObject([{items:[{item_id:'money'}]}]);
    expect(sandbox.unexpected).toEqual([]);
  });

  test('비활성 탭에서는 열 때까지 기다리고 영어 안내와 검수 주소는 상세에서 제외한다', async ({page,baseURL}) => {
    const sandbox = sandboxConfig();
    await page.addInitScript(() => {
      if (location.pathname === '/shop/love/') Object.defineProperty(document, 'visibilityState', { value:'hidden', configurable:true });
    });
    await openQuestionSite(page, baseURL, '/shop/love/', sandbox);
    await ready(page);
    expect(await events(page, 'view_item')).toEqual([]);
    expect(await events(page, 'checkout_ready')).toEqual([]);
    await page.evaluate(() => {
      delete document.visibilityState;
      document.dispatchEvent(new window.Event('visibilitychange'));
      document.dispatchEvent(new window.Event('visibilitychange'));
    });
    for (const event of ['view_item','checkout_ready']) expect(await events(page,event)).toHaveLength(1);
    await page.goto('/en/shop/bundle/');
    await expect.poll(() => events(page, 'view_bundle')).toHaveLength(1);
    expect(await events(page, 'view_item')).toEqual([]);
    await page.goto('/shop/bundle/?popup=show');
    await ready(page);
    for (const event of ['view_item','checkout_ready']) expect(await events(page,event)).toEqual([]);
  });

  test('홈 추천은 실제로 본 강화판별로 한 번씩 노출과 선택을 기록한다', async ({page,baseURL}) => {
    await openQuestionSite(page,baseURL,'/',sandboxConfig());
    const shelf = page.locator('.ed-shelf');
    const guides = async name => (await events(page,name)).filter(e => e.item_list_id === 'home_guides').map(e => e.items[0].item_id);
    await shelf.locator('#featured-career a').scrollIntoViewIfNeeded();
    await expect.poll(() => guides('view_item_list')).toEqual(['career']);
    await shelf.locator('[data-pick-edition=money]').click();
    const selected = shelf.locator('#featured-money a');
    await selected.scrollIntoViewIfNeeded();
    await expect.poll(() => guides('view_item_list')).toEqual(['career','money']);
    await selected.evaluate(el => el.addEventListener('click', event => event.preventDefault(), {once:true}));
    await selected.click();
    expect(await guides('select_item')).toEqual(['money']);
    expect(await events(page,'view_item')).toEqual([]);
  });
});

for (const [width, height] of [[320,568], [390,844], [1169,824], [1440,900]]) {
  test.describe('개인 일간 풀이 ' + width, () => {
    const mobile = width < 600;
    test.use({ viewport: {width,height}, hasTouch: mobile, reducedMotion: 'reduce' });
    test('총운과 일곱 분야는 제자리에서 바뀌고 같은 탭의 무료 비교 뒤에 PDF 가격을 확인한다', async ({page,baseURL}) => {
      const sandbox = sandboxConfig();
      await page.addInitScript(() => {
        window.readingEvents = [];
        window.gtag = (op, name, params) => {
          if (op === 'event') window.readingEvents.push({name,params});
        };
      });
      const errors = await openQuestionSite(page, baseURL, '/today/', sandbox);
      await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
      await fillDaily(page,'가상봄');
      await page.locator('#tool-form [type=submit]').click();
      const picks = page.locator('.seven-picks');
      const rows = page.locator('.seven-readings > article:visible');
      await expect(picks.locator('a')).toHaveCount(8);
      await expect(page.locator('.letter-date [data-period-link]')).toHaveCount(5);
      await page.evaluate(() => document.fonts.ready);
      const position = () => picks.evaluate(n => [window.scrollY, n.getBoundingClientRect().top]);
      const choose = async key => {
        const link = picks.locator('[href="#reading-' + key + '"]');
        const before = await position();
        if (mobile) await link.tap();
        else await link.click();
        await expect(link).toHaveAttribute('aria-current','location');
        await expect(picks.locator('[aria-current]')).toHaveCount(1);
        await expect(rows).toHaveCount(1);
        await expect(rows).toHaveId(await link.getAttribute('aria-controls'));
        await expect(rows.locator('.daily-cat-head h3')).toHaveText(await link.locator('b').innerText());
        await expect(rows.locator('.daily-cat-head .num')).toHaveText(await link.locator('strong').innerText());
        await expect(page.locator('[data-period-link]').first()).toHaveAttribute('href','/today/#reading-' + key);
        expect(await position()).toEqual(before);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        if (!mobile) {
          const rect = await page.locator('#reading-summary').boundingBox();
          const right = await rows.boundingBox();
          const bottom = await page.locator('.daily-tools').boundingBox();
          expect(right.y).toBe(rect.y);
          expect(Math.abs(right.width - rect.width)).toBeLessThan(1);
          expect(Math.abs(right.y + right.height - bottom.y - bottom.height)).toBeLessThan(1);
        }
      };
      for (const key of ['summary',...editionIds,'summary','summary','money']) await choose(key);
      await page.goBack();
      await expect(rows).toHaveId('daily-overall');
      await expect(rows.locator('.lucky')).toBeVisible();
      await page.goForward();
      await expect(rows).toHaveId('reading-money');
      await page.selectOption('[data-reading-size]','large');
      const overall = picks.locator('[href="#reading-summary"]');
      await overall.press('Enter');
      await expect(overall).toBeFocused();
      await expect(rows).toHaveId('daily-overall');
      await expect(page.locator('.daily-overall [data-overall-basis]')).toBeVisible();
      const link = picks.locator('[href="#reading-love"]');
      await link.press('Enter');
      await expect(link).toBeFocused();
      await expect(rows).toHaveId('reading-love');
      const preview = rows.locator('[data-question-link=love]');
      await expect(preview).toContainText('무료');
      await expect(rows.locator('[data-question-area]')).not.toContainText(/PDF|[0-9]원/);
      await expect(preview.locator('small')).toHaveText(/만남 · \d+월 \d+점 → \d+월 \d+점/);
      await expect(page.locator('#month-offer')).toHaveAttribute('data-reading-offer','love');
      await preview.press('Enter');
      await expect(page).toHaveURL(baseURL + '/shop/love/#report-start');
      await expect.poll(() => page.evaluate(() => window.readingEvents.filter(e => e.name === 'premium_entry').map(e => e.params.content_group))).toEqual(['/today/|question_love|love']);
      await expect(page.locator('#a-y')).toHaveValue('1993');
      const submit = page.locator('[data-purchase-submit]');
      // 저장하지 않은 첫 방문자도 선택한 비교를 주문서 제출 전에 읽을 수 있다.
      const initial = page.locator('[data-initial-comparison]');
      await expect(page.locator('[data-person-caption]')).toBeInViewport();
      await expect(initial.locator('table')).toBeInViewport();
      await expect(initial.locator('td')).toHaveCount(4);
      await expect(initial).not.toContainText('990원');
      await expect(page.locator('[data-purchase-review]')).toBeHidden();
      await expect(submit).toHaveText('24개월 PDF 990원 · 주문 내용 확인');
      expect(await page.evaluate(() => window.readingEvents.map(e => e.name))).not.toContain('checkout_review');
      expect(sandbox.unexpected).toEqual([]);
      await submit.evaluate(el => el.scrollIntoView({ block:'center',behavior:'instant' }));
      await expect(submit).toBeInViewport({ratio:1});
      expect(await submit.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
      })).toBe(true);
      await submit.press('Enter');
      const periods = page.locator('[data-question-preview] table');
      await expect(periods.getByRole('rowheader')).toHaveText(['만남','깊어지기']);
      await expect(periods.getByRole('cell')).toHaveCount(4);
      await expect(periods.getByRole('columnheader')).toHaveCount(3);
      expect(await periods.evaluate(table=>table.scrollWidth<=table.clientWidth+1)).toBe(true);
      await expect(page.locator('[data-question-preview]')).toContainText('깊어지기');
      await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
      await expect(page.locator('[data-purchase-details]')).toContainText('가상봄');
      const events = await page.evaluate(() => JSON.stringify(window.readingEvents));
      expect(events).not.toMatch(/가상봄|1993/);
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('운영 V2 · 작은 화면과 계산기 준비', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  async function visibleAboveBar(page, control) {
    await expect.poll(() => control.evaluate(el => {
      const r = el.getBoundingClientRect();
      const bar = document.querySelector('.m-bottom').getBoundingClientRect();
      return r.bottom <= bar.top && [r.top + 2, r.bottom - 2].every(y =>
        el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    })).toBe(true);
  }

  test('홈 사진과 무료·유료 진입 버튼의 양 끝이 맞는다', async ({page, baseURL}) => {
    await openQuestionSite(page,baseURL,'/',sandboxConfig());
    for (const [width,height] of [[320,568],[390,844],[1440,900]]) {
      await page.setViewportSize({width,height});
      const photo = await page.locator('.m-lead .m-photo').boundingBox();
      for (const selector of ['.m-start','.paid-shortcuts']) {
        const button = await page.locator('.m-lead ' + selector).boundingBox();
        expect(Math.abs(button.x - photo.x)).toBeLessThan(1);
        expect(Math.abs(button.width - photo.width)).toBeLessThan(1);
      }
    }
  });

  test('상세의 첫 주문과 견본 버튼이 Tab과 역방향 이동에서 고정 메뉴 위에 보인다', async ({page,baseURL}) => {
    const sandbox = sandboxConfig();
    await openQuestionSite(page,baseURL,'/shop/bundle/',sandbox);
    for (const id of ['bundle','money']) {
      if (id !== 'bundle') await page.goto('/shop/' + id + '/');
      await expect(page.locator('.rd-page')).toHaveAttribute('data-ready','true');
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.rd-nav a').last().focus();
      const links = page.locator('.rd-actions a');
      for (const [key, index] of [['Tab',0],['Tab',1],['Shift+Tab',0]]) {
        await page.keyboard.press(key);
        await expect(links.nth(index)).toBeFocused();
        await visibleAboveBar(page,links.nth(index));
      }
    }
    expect(sandbox.unexpected).toEqual([]);
  });

  test('강화판 주문서로 이동하면 연도 입력과 초점 테두리가 가리지 않는다', async ({page,baseURL}) => {
    const sandbox = sandboxConfig();
    await openQuestionSite(page,baseURL,'/shop/career/',sandbox);
    await expect(page.locator('.rd-page')).toHaveAttribute('data-ready','true');
    await page.locator('[data-head-purchase]').press('Enter');
    await expect(page.locator('#report-start')).toBeFocused();
    const year = page.locator('#a-y');
    await visibleAboveBar(page,year);
    for (let i=0; i<6 && !await year.evaluate(e => e===document.activeElement); i++) await page.keyboard.press('Tab');
    await expect(year).toBeFocused();
    await visibleAboveBar(page,year);
    await year.fill('1993');
    await expect(year).toHaveValue('1993');
    expect(sandbox.unexpected).toEqual([]);
  });

  test('계산기 모듈을 받지 못하면 제출을 막고 새로고침 뒤에 복구한다', async ({page,baseURL}) => {
    const sandbox = sandboxConfig();
    await page.route('**/src/client/tool.js*', route => route.abort(), { times: 1 });
    await openQuestionSite(page,baseURL,'/manseryeok/',sandbox);
    const submit = page.locator('#tool-form [type=submit]');
    await expect(page.locator('[data-tool-loading]')).toContainText('새로고침');
    await expect(submit).toBeDisabled();
    await page.reload();
    await expect(submit).toBeEnabled();
    await expect(page.locator('[data-tool-loading]')).toBeHidden();
    expect(sandbox.unexpected).toEqual([]);
  });

  for (const path of ['/today/','/en/manseryeok/']) {
    test('계산기 준비 전 일반 제출 차단과 입력 유지 ' + path, async ({page,baseURL}) => {
      const sandbox = sandboxConfig();
      let release, loadingHeight;
      const held = new Promise(resolve => { release = resolve; });
      await page.route('**/src/client/tool.js*', async route => { await held; await route.fallback(); });
      const submit = page.locator('#tool-form [type=submit]');
      const requests = [];
      page.on('request', req => { if (req.isNavigationRequest()) requests.push(req.url()); });
      try {
        await openQuestionSite(page,baseURL,path,sandbox);
        await expect(submit).toBeDisabled({timeout:1500});
        await expect(page.locator('[data-tool-loading]')).toBeVisible();
        loadingHeight = (await page.locator('#tool-form .form-actions').boundingBox()).height;
        await fillDaily(page,'가상솔');
        await page.locator('#a-y').press('Enter');
        await submit.evaluate(button => button.click());
        expect(requests).toEqual([baseURL + path]);
      } finally { release(); }
      await expect(submit).toBeEnabled();
      await expect(page.locator('[data-tool-loading]')).toBeHidden();
      expect((await page.locator('#tool-form .form-actions').boundingBox()).height).toBe(loadingHeight);
      await expect(page.locator('#a-name')).toHaveValue('가상솔');
      await expect(page.locator('#a-y')).toHaveValue('1993');
      await submit.press('Enter');
      await expect(page.locator('.result-share')).toBeVisible();
      expect(requests).toEqual([baseURL + path]);
      expect(sandbox.unexpected).toEqual([]);
    });
  }
});

test.describe('운세책 목차에서 주문서로', () => {
  test.use({ hasTouch: true });
  async function book(page, baseURL, entry, prior, {questions=true,width=320}={}) {
    const sandbox = { ...sandboxConfig(), questions, now: Date.UTC(2026, 11, 26, 3) };
    await page.clock.setFixedTime(new Date(sandbox.now));
    await page.setViewportSize({ width, height: width===320?568:900 });
    const errors = await openQuestionSite(page, baseURL, prior ? '/today/' : entry, sandbox);
    if (prior) {
      await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
      await page.locator('#a-y').fill('1986');
      await page.locator('#a-m').selectOption('2');
      await page.locator('#a-d').selectOption('16');
      await page.locator('[name=a-gender][value=M]').check();
      await page.locator('#a-notime').check();
      await page.locator('#a-name').fill('가상가');
      await page.locator('#tool-form [type=submit]').click();
      await expect(page.locator('#result')).toBeVisible();
      await page.goto(entry);
    }
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await expect(page.locator('#book-contents .edition-preview')).toHaveCount(1);
    const panel = page.locator('[data-purchase-person=a]');
    if (!(await panel.locator('#a-y').isVisible())) await panel.locator('summary').press('Enter');
    await page.locator('#a-y').fill('1991');
    await page.locator('#a-m').selectOption('6');
    await page.locator('#a-d').selectOption('7');
    await page.locator('[name=a-gender][value=F]').check();
    await page.locator('#a-notime').check();
    await page.locator('#a-name').fill('가상나');
    return { errors, sandbox };
  }

  test('무료 전문에서 주문서로 이동하고 선택한 분야와 달로 돌아온다', async ({page,baseURL})=>{
    const entry='/shop/bundle/#sample-annual-money';
    const {errors,sandbox}=await book(page,baseURL,entry,false);
    const host=page.locator('#book-contents .edition-preview');
    await expect(host.locator('.sample-caption')).toContainText('무료 운세책 미리보기');
    const month=host.locator('[data-month][aria-pressed=true]');
    const selected=await month.getAttribute('data-month');
    const order=host.locator('[data-sample-order]');
    await expect(order).toContainText('990원');
    await order.press('Enter');
    await expect(page.locator('#report-start')).toBeFocused();
    await page.locator('[data-purchase-submit]').press('Enter');
    const review=page.locator('[data-purchase-review]');
    await expect(review.locator('[data-order-price]')).toHaveText('990원');
    await expect(review.locator('[data-purchase-pay]')).toHaveAccessibleDescription(/출생 정보를 서버에서 처리/);
    await page.goBack();
    await expect(page.locator('#report-start')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(entry);
    await expect(order).toBeFocused();
    await expect(host.locator('.sample-caption')).toContainText('금전운');
    await expect(month).toHaveAttribute('data-month',selected);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });

  for (const width of [320,1440]) for (const questions of [false,true]) for (const lunar of [false,true]) {
    test(`견본 직접 진입과 주문 확인 이력 · ${questions?'질문형':'기본형'} ${lunar?'음력 12월':'금전운 8월'} ${width}`, async ({page,baseURL})=>{
      test.setTimeout(60000);
      const entry='/shop/bundle/#sample-'+(lunar?'tojeong-1':'annual-money');
      const {errors,sandbox}=await book(page,baseURL,entry,false,{questions,width});
      await page.locator('#a-y').fill('1993');
      await page.locator('[data-year-options] summary').press('Enter');
      const year=page.locator('#purchase-year');
      await year.selectOption('2026');
      const host=page.locator('#book-contents .edition-preview');
      const month=lunar?host.locator('.lunar-grid button').last():host.locator('[data-month="8"]');
      const link=host.locator('.month-lock a');
      const form=page.locator('#purchase-form'),review=page.locator('[data-purchase-review]');
      const pay=page.locator('[data-purchase-pay]'),checkout=page.locator('#report-start');
      async function atForm() {
        await expect(page).toHaveURL(/#report-start$/);
        await expect(form).toBeVisible();
        await expect(review).toBeHidden();
        await expect(pay).toBeDisabled();
        await expect(checkout).toBeFocused();
        await expect(year).toHaveValue('2026');
        await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      }
      await month.press('Enter');
      await link.press('Enter');
      await atForm();
      await page.locator('[data-purchase-submit]').press('Enter');
      await expect(page).toHaveURL(/#order-review$/);
      await expect(review).toBeVisible();
      await expect(review).toContainText('1993.6.7');
      if (questions) await (await revealEdition(page, 'money')).check();
      const privacy=review.getByRole('link',{name:'개인정보 처리 안내'});
      await privacy.press('Enter');
      await expect(page.locator('#purchase-privacy')).toBeVisible();
      await page.goBack();
      await expect(privacy).toBeFocused();
      await expect(review).toBeVisible();
      await expect(pay).toContainText(questions?'1,490원':'990원');
      await page.goBack();
      await atForm();
      await page.goBack();
      await expect(page).toHaveURL(entry);
      await expect(link).toBeFocused();
      await expect(month).toHaveAttribute('aria-pressed','true');
      await expect(review).toBeHidden();
      await page.goForward();
      await atForm();
      await page.goForward();
      await atForm();
      const state=await page.evaluate(()=>window.history.state);
      expect(state?.readingReview).toBeFalsy();
      expect(JSON.stringify(state)).not.toMatch(/가상나|1993|consent|payment|money/i);
      await expect(page.locator('#purchase-privacy')).toBeHidden();
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  for (const width of [320,1440]) for (const lunar of [false,true]) {
    test(`견본 인원 수정 · ${lunar?'4부 음력 12월':'3부 금전운'} ${width}`, async ({page,baseURL})=>{
      test.setTimeout(60000);
      const {errors,sandbox}=await book(page,baseURL,'/shop/bundle/#report-start',false,{width});
      await page.locator('#a-y').fill('1993');
      await page.locator('[data-year-options] summary').press('Enter');
      const year=page.locator('#purchase-year');
      await year.selectOption('2026');
      await page.locator('.order-group:has(#purchase-quantity)>summary').press('Enter');
      const qty=page.locator('#purchase-quantity'), issue=page.locator('#purchase-issue');
      const sample=page.locator('#book-contents .edition-preview');
      const link=sample.locator('.month-lock a');
      // 수량을 잘못 입력하고 연 견본과 이미 보고 있던 견본을 모두 확인한다.
      await qty.fill('0');
      await page.locator(lunar?'[data-book-chapter=tojeong]':'[data-book-chapter=year]').press('Enter');
      if (!lunar) await page.locator('[data-book-field=annual-money]').press('Enter');
      const month=lunar?sample.locator('.lunar-grid button').last():sample.locator('[data-month="8"]');
      await month.press('Enter');
      if(lunar)await expect(sample).toContainText('2026년 · 토정비결 223괘');
      const before=await page.evaluate(()=>window.history.length);
      for (const value of ['0','','1.5','101']) {
        if(value!=='0') await qty.fill(value);
        await expect(link).toHaveAccessibleName('인원 수정하기');
        if(width===320 && value==='')await link.tap();
        else await link.press('Enter');
        await expect(qty).toBeFocused();
        await expect(qty).toHaveAttribute('aria-invalid','true');
        await expect(qty).toHaveAttribute('aria-errormessage','purchase-issue');
        await expect(issue).toContainText('1~100명');
        await expect(issue).toBeInViewport({ratio:1});
        expect(await page.evaluate(()=>window.history.length)).toBe(before);
        await qty.fill('1');
        await expect(issue).toBeHidden();
        await expect(month).toHaveAttribute('aria-pressed','true');
        await expect(link).toHaveAccessibleName(lunar ? '열두 달 모두 읽기 · 990원' : '월별 점수와 주요 풀이 보기 · 990원');
      }
      await link.press('Enter');
      await expect(page.locator('#report-start')).toBeFocused();
      await page.goBack();
      await expect(link).toBeFocused();
      await expect(month).toHaveAttribute('aria-pressed','true');
      await expect(year).toHaveValue('2026');
      await expect(page.locator('#a-y')).toHaveValue('1993');
      await qty.fill('20');
      await expect(sample).toBeHidden();
      await expect(page.locator('[data-purchase-submit]')).toContainText('15,840원');
      await expect(page.locator('[data-head-purchase]')).toHaveAccessibleName('20명 주문서 · 15,840원');
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  for (const [entry, prior, lunar] of [
    ['/year/2027/premium/', true, false], ['/year/2027/premium/', false, true],
    ['/shop/bundle/?fresh=1', true, false], ['/shop/bundle/', true, true],
  ]) test(`${entry} · ${lunar ? '토정비결 터치' : '금전운 Enter'} 후 대상과 초점을 유지한다`, async ({ page, baseURL }) => {
    const { errors, sandbox } = await book(page, baseURL, entry, prior);
    const year = page.locator('#purchase-year');
    if (lunar) {
      await page.locator('[data-year-options] summary').click();
      await year.selectOption('2026');
      await page.locator('#a-notime').uncheck();
      await page.locator('#a-time').fill('14:30');
    }
    const selectedYear = await year.inputValue();
    const chapter = page.locator(lunar ? '[data-book-chapter=tojeong]' : '[data-book-chapter=year]');
    await chapter.press('Enter');
    const preview = page.locator('#book-contents .edition-preview');
    if (!lunar) await page.locator('[data-book-field=annual-money]').press('Enter');
    const button = lunar ? preview.locator('.lunar-grid button').last() : preview.locator('[data-month="8"]');
    await button.press('Enter');
    await expect(preview.locator('.sample-caption')).toContainText('가상나');
    const link = preview.locator('.month-lock a');
    const content = await preview.innerText();
    await expect(link).toBeVisible();
    let documents = 0;
    page.on('request', req => { if (req.isNavigationRequest()) documents++; });
    const order = async () => {
      if (lunar) await link.tap();
      else await link.press('Enter');
      await page.waitForURL(url => url.hash === '#report-start');
      expect(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash).toBe(entry + '#report-start');
      await expect(page.locator('#report-start')).toBeFocused();
      await expect(page.locator('#a-name')).toHaveValue('가상나');
      await expect(page.locator('#a-y')).toHaveValue('1991');
      await expect(year).toHaveValue(selectedYear);
    };
    await order();
    await page.goBack();
    await expect(link).toBeFocused();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(await preview.innerText()).toBe(content);
    await order();
    await page.locator('[data-purchase-submit]').click();
    const details = page.locator('[data-purchase-details]');
    await expect(details).toContainText('가상나 · 양력 · 1991.6.7 · 여성 · ' + (lunar ? '14:30' : '시간 모름'));
    await expect(details).toContainText(selectedYear + '년');
    await expect(details).not.toContainText('가상가');
    await (await revealEdition(page, 'money')).check();
    await expect(page.locator('[data-purchase-pay]')).toContainText('1,490원');
    await page.goBack();
    await expect(page.locator('#a-name')).toHaveValue('가상나');
    await page.goBack();
    await expect(link).toBeFocused();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(await preview.innerText()).toBe(content);
    expect(documents).toBe(0);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });

  for (const [width, path] of [[320, '/year/2027/premium/'], [1440, '/shop/bundle/']]) {
    test(`토정비결 표시 이름 입력 직후 첫 선택 ${width}`, async ({ page, baseURL }) => {
      const { errors, sandbox } = await book(page, baseURL, path, false);
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.locator('#a-name').fill('');
      const year = page.locator('#purchase-year');
      if (await year.inputValue() !== '2027') {
        await page.locator('[data-year-options] summary').click();
        await year.selectOption('2027');
      }
      const urls = [];
      page.on('request', request => {
        if (request.url().includes('/data/tojeong/')) urls.push(new URL(request.url()).pathname);
      });
      await page.locator('[data-book-chapter=tojeong]').press('Enter');
      const preview = page.locator('#book-contents .edition-preview');
      await expect(preview).toContainText('862괘');
      const button = preview.locator('.lunar-grid button').last();
      await page.locator('#a-name').pressSequentially('가상나');
      await expect(preview.locator('.sample-caption')).toContainText('가상나');
      if (width === 320) await button.tap();
      else await button.click();
      await expect.soft(button).toHaveAttribute('aria-pressed', 'true', { timeout: 900 });
      expect.soft(urls).toEqual(['/data/tojeong/862.json']);
      await page.locator('#a-name').fill('가상다');
      await expect(preview.locator('.sample-caption')).toContainText('가상다');
      await expect.soft(button).toHaveAttribute('aria-pressed', 'true', { timeout: 900 });
      await page.locator('#a-y').fill('1993');
      await expect(preview).toContainText('662괘');
      expect(urls).toEqual(['/data/tojeong/862.json', '/data/tojeong/662.json']);
      expect(errors).toEqual([]);
      expect(sandbox.unexpected).toEqual([]);
    });
  }

  test('토정비결 503 뒤 재시도와 늦은 이전 응답을 구분한다', async ({ page, baseURL }) => {
    const { errors, sandbox } = await book(page, baseURL, '/year/2027/premium/', false);
    let calls = 0, release;
    const hold = new Promise(resolve => { release = resolve; });
    await page.route('**/data/tojeong/862.json', async route => {
      calls++;
      if (calls === 1) return route.fulfill({ status: 503, body: 'unavailable' });
      return route.fallback();
    });
    const toggle = page.locator('[data-book-chapter=tojeong]');
    const host = page.locator('[data-book-samples] .edition-preview');
    await toggle.press('Enter');
    await expect(host.getByRole('alert')).toContainText('토정비결');
    expect(await page.locator('[data-book-samples]').innerText()).not.toContain('161괘');
    await expect(page.locator('#a-name')).toHaveValue('가상나');
    await host.getByRole('button', { name: '다시 시도' }).press('Enter');
    await expect(host).toContainText('862괘');
    await expect(host.locator('.lunar-grid button')).toHaveCount(12);
    let pending = false;
    await page.route('**/data/tojeong/422.json', async route => {
      pending = true;
      await hold;
      return route.fallback();
    });
    await page.locator('[data-year-options] summary').click();
    await page.locator('#purchase-year').selectOption('2026');
    await expect.poll(() => pending).toBe(true);
    try {
      await page.locator('#a-y').fill('1993');
      await expect(host).toContainText('223괘');
    } finally { release(); }
    await page.waitForLoadState('networkidle');
    await expect(host).toContainText('223괘');
    await expect(host).not.toContainText('422괘');
    expect(calls).toBe(2);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });

  for (const [width, entry] of [[320, '/shop/bundle/?fresh=1'], [320, '/shop/tojeong/'], [1440, '/year/2027/premium/']]) {
    test(`결제 전 개인정보 안내 왕복 · ${entry} ${width}`, async ({ page, baseURL }) => {
      const { errors, sandbox } = await book(page, baseURL, entry, false);
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.locator('[data-year-options] summary').click();
      await page.locator('#purchase-year').selectOption('2026');
      await page.locator('[data-book-chapter=year]').press('Enter');
      await page.locator('[data-book-field=annual-money]').press('Enter');
      const host = page.locator('#book-contents .edition-preview');
      await host.locator('[data-month="8"]').press('Enter');
      await host.locator('.month-lock a').press('Enter');
      await page.locator('[data-purchase-submit]').click();
      for (const key of ['money','move']) await (await revealEdition(page, key)).check();
      const review = page.locator('[data-purchase-review]');
      const link = review.getByRole('link', {name:'개인정보 처리 안내'});
      const modal = page.locator('#purchase-privacy');
      const pay = page.locator('[data-purchase-pay]');
      await expect(pay).toContainText('1,990원');
      const original = await review.innerText();
      expect(original).toContain('가상나');
      expect(original).toContain('1991');
      expect(original).toContain('2026년');
      expect(original).toContain('2027년');
      let navigations = 0;
      page.on('request', req => { if (req.isNavigationRequest()) navigations++; });
      const verify = async () => {
        await expect(modal).toBeHidden();
        await expect(link).toBeFocused();
        await expect(link).toBeInViewport();
        await expect(page).toHaveURL(entry + '#order-review');
        await expect(review).toBeVisible();
        await expect(pay).toBeEnabled();
        await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(2);
        expect(await review.innerText()).toBe(original);
        expect(navigations).toBe(0);
      };
      await link.press('Enter');
      await expect(modal).toBeVisible();
      await expect(modal).toContainText('fortune_buyer');
      expect(await modal.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/가상나|1991|money|move/);
      await page.goBack();
      await verify();
      await page.goForward();
      await expect(modal).toBeVisible();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => history.state?.readingReview && !history.state?.orderPrivacy);
      await verify();
      await link.press('Enter');
      await modal.getByRole('button', { name: '닫기' }).press('Enter');
      await page.waitForFunction(() => !history.state?.orderPrivacy);
      await verify();
      await page.goBack();
      await expect(review).toBeHidden();
      await expect(page.locator('#a-y')).toHaveValue('1991');
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  for (const [width, path, lunar] of [[320, '/shop/bundle/?fresh=1', false], [1440, '/year/2027/premium/', true]]) {
    test(`처리 중 뒤로 간 다음 주문 실패와 복구 ${width}`, async ({ page, baseURL }) => {
      const { errors, sandbox } = await book(page, baseURL, path, false);
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.locator(lunar ? '[data-book-chapter=tojeong]' : '[data-book-chapter=year]').press('Enter');
      if (!lunar) await page.locator('[data-book-field=annual-money]').press('Enter');
      const host = page.locator('#book-contents .edition-preview');
      const button = lunar ? host.locator('.lunar-grid button').last() : host.locator('[data-month="8"]');
      await button.press('Enter');
      await host.locator('.month-lock a').press('Enter');
      await page.locator('[data-purchase-submit]').click();
      for (const key of ['money','move']) await (await revealEdition(page, key)).check();
      const pay = page.locator('[data-purchase-pay]');
      const review = page.locator('[data-purchase-review]');
      const issue = page.locator('[data-purchase-error]');
      await expect(pay).toContainText('1,990원');
      let release;
      const pending = new Promise(resolve => { release = resolve; });
      const amounts = [];
      await page.route('**/api/commerce/orders', async route => {
        const request = route.request();
        if (request.method() !== 'POST') return route.abort();
        amounts.push(request.postDataJSON().confirmedAmount);
        if (amounts.length === 1) await pending;
        return route.fulfill({ status: 409, json: { message: '가상 주문 실패 ' + amounts.length } });
      });
      if (width === 320) await pay.press('Enter');
      else await pay.click();
      await expect.poll(() => amounts.length).toBe(1);
      try {
        await page.goBack();
        await expect(pay).toBeDisabled();
        await expect(page.locator('[data-purchase-edit]')).toBeDisabled();
        await pay.evaluate(el => el.click());
        await page.goForward();
        await expect(pay).toBeDisabled();
        await page.goBack();
        expect(amounts).toHaveLength(1);
      } finally { release(); }
      await expect(issue).toContainText('가상 주문 실패 1');
      await expect(page).toHaveURL(url => url.hash === '#order-review', { timeout: 1200 });
      await expect(review).toBeVisible();
      await expect(pay).toBeEnabled();
      await expect(pay).toBeFocused();
      await expect(pay).toBeInViewport({ ratio: 1 });
      await expect(issue).toBeInViewport({ ratio: 1 });
      await expect(pay).toContainText('1,990원');
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(2);
      expect(amounts).toEqual([1990]);
      await page.keyboard.press('Enter');
      await expect(issue).toContainText('가상 주문 실패 2');
      await page.goBack();
      await expect(page.locator('#purchase-form')).toBeVisible();
      await expect(issue).toBeHidden();
      await page.goForward();
      await expect(review).toBeHidden();
      await expect(page.locator('#purchase-form')).toBeVisible();
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      expect(amounts).toEqual([1990, 1990]);
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });

    test(`4부 연도 변경과 독립된 목차 복원 ${width}`, async ({ page, baseURL }) => {
      const { errors, sandbox } = await book(page, baseURL, path, false);
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.locator('[data-year-options] summary').click();
      await page.locator('#purchase-year').selectOption('2027');
      await page.locator(lunar ? '[data-book-chapter=tojeong]' : '[data-book-chapter=year]').press('Enter');
      if (!lunar) await page.locator('[data-book-field=annual-money]').press('Enter');
      const host = page.locator('#book-contents .edition-preview');
      const button = lunar ? host.locator('.lunar-grid button').last() : host.locator('[data-month="8"]');
      await button.press('Enter');
      const before = await host.innerText();
      if (lunar) expect(before).toContain('862괘');
      const link = host.locator('.month-lock a');
      await link.press('Enter');
      await page.locator('#purchase-year').selectOption('2026');
      if (lunar) await expect(host).toContainText('422괘');
      else expect(await host.innerText()).toEqual(before);
      await page.locator('[data-purchase-submit]').click();
      await expect(page.locator('[data-purchase-details]')).toContainText('2026년');
      await page.goBack();
      await page.goBack();
      await expect(link).toBeFocused();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      if (lunar) {
        await expect(host).toContainText('422괘');
        await expect(host).not.toContainText('862괘');
      } else expect(await host.innerText()).toEqual(before);
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});

test.describe('궁합 공개 견본 선택 기록',()=>{
  test.use({hasTouch:true});
  for (const width of [320,390,1440]) for (const questions of [false,true]) {
    test(`${questions?'질문형':'기본형'} ${width}`,async({page,baseURL})=>{
      test.setTimeout(75000);
      const sandbox={...sandboxConfig(),questions};
      await page.setViewportSize({width,height:width===320?568:width===390?844:900});
      await page.addInitScript(()=>{
        window.sampleEvents=[];
        window.gtag=(kind,name,params)=>{
          if (kind==='event' && name==='product_sample_view') window.sampleEvents.push(params);
        };
      });
      const path='/shop/compatibility/';
      const errors=await openQuestionSite(page,baseURL,path+'#sample-compatibility-talk',sandbox);
      const choice=page.locator('[data-sample-choice]'),buy=page.locator('[data-start-purchase]');
      const ready=()=>expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:15000});
      const events=()=>page.evaluate(()=>window.sampleEvents);
      async function selected(key, linked) {
        await expect(page).toHaveURL(linked?path+'#sample-'+key:'/compatibility/');
        await expect(choice).toHaveValue(key);
        await expect(page.locator('[data-sample-passage]:visible')).toHaveAttribute('data-sample-passage',key);
      }
      async function change(key,linked,remember) {
        const historySize=await page.evaluate(()=>window.history.length);
        const count=(await events()).length;
        await choice.selectOption(key);
        await selected(key,linked);
        await expect(page.locator('header a[data-set-language=en]')).toHaveAttribute('href',linked?'/en'+path+'#sample-'+key:'/en/compatibility/');
        expect(await page.evaluate(()=>window.history.length)).toBe(historySize);
        expect(await page.evaluate(()=>window.history.state?.pairSample)).toBe(remember?key:undefined);
        const added=(await events()).slice(count);
        expect(added.map(e=>e.sample_reading)).toEqual([key]);
        expect(added[0].product_id).toBe('compatibility');
        expect(await page.evaluate(()=>JSON.stringify([window.location.href,window.history.state,window.sampleEvents]))).not.toMatch(/1993|가상첫째|birth|gender|consent/i);
      }
      await ready();
      await selected('compatibility-talk',true);
      await expect.poll(async()=>(await events()).length).toBeGreaterThan(0);
      await change('compatibility-love',true,true);
      await page.reload();
      await ready();
      await selected('compatibility-love',true);
      if (width<600) await buy.tap(); else await buy.press('Enter');
      await expect(page).toHaveURL(/#report-start$/);
      await page.goBack();
      await expect(choice).toBeFocused();
      await selected('compatibility-love',true);
      await change('compatibility-overview',true,true);
      await page.goForward();
      await expect(page).toHaveURL(/#report-start$/);
      await page.goBack();
      await selected('compatibility-overview',true);
      await page.reload();
      await ready();
      await selected('compatibility-overview',true);
      await page.goto('/compatibility/');
      await ready();
      await page.locator('[data-product-samples] summary').press('Enter');
      await expect.poll(async()=>(await events()).length).toBeGreaterThan(0);
      await page.locator('#a-y').fill('1993');
      await page.locator('#a-name').fill('가상첫째');
      await change('compatibility-love',false,false);
      await buy.press('Enter');
      await page.goBack();
      await expect(choice).toBeFocused();
      await change('compatibility-overview',false,true);
      await page.reload();
      await ready();
      await selected('compatibility-overview',false);
      await expect(page.locator('#a-name')).toHaveValue('');
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});

for (const width of [320,1440]) for (const questions of [false,true]) {
  test(`궁합 견본 언어 링크 복사와 키보드 왕복 · ${questions?'질문형':'기본형'} ${width}`,async({page,baseURL})=>{
    test.setTimeout(60000);
    const sandbox={...sandboxConfig(),questions};
    const viewport={width,height:width===320?568:900};
    const path='/shop/compatibility/#sample-compatibility-';
    await page.setViewportSize(viewport);
    const errors=await openQuestionSite(page,baseURL,path+'talk',sandbox);
    const choice=page.locator('[data-sample-choice]');
    await expect(choice).toHaveValue('compatibility-talk');
    await page.locator('#a-name').fill('가상첫째');
    await page.locator('#a-y').fill('1993');
    const length=await page.evaluate(()=>window.history.length);
    const english=page.locator('header a[data-set-language=en]');
    const backToSample=async(tab,key)=>{
      await expect(tab).toHaveURL('/en'+path+key);
      const link=tab.locator('main a[data-set-language=ko]:visible').first();
      await expect(link).toHaveAttribute('href',path+key);
      await link.press('Enter');
      await expect(tab).toHaveURL(path+key);
      await expect(tab.locator('[data-sample-choice]')).toHaveValue('compatibility-'+key);
      await expect(tab.locator('[data-sample-passage]:visible')).toHaveAttribute('data-sample-passage','compatibility-'+key);
    };
    await choice.selectOption('compatibility-love');
    await expect(english).toHaveAttribute('href','/en'+path+'love');
    const copied=await english.getAttribute('href');
    const other=await page.context().newPage();
    await other.setViewportSize(viewport);
    const otherErrors=await openQuestionSite(other,baseURL,copied,sandbox);
    await backToSample(other,'love');
    await expect(other.locator('#a-name')).toHaveValue('');
    await other.close();
    await choice.selectOption('compatibility-overview');
    await expect(english).toHaveAttribute('href','/en'+path+'overview');
    expect(await page.evaluate(()=>window.history.length)).toBe(length);
    expect(await page.evaluate(()=>JSON.stringify(window.history.state))).not.toMatch(/1993|가상첫째|birth|gender|consent/i);
    await expect(english).toBeVisible();
    await english.press('Enter');
    await backToSample(page,'overview');
    expect(sandbox.unexpected).toEqual([]);
    expect([...errors,...otherErrors]).toEqual([]);
  });
  for (const shop of [false,true]) test(`궁합 대상 수정 복귀 · ${questions?'질문형':'기본형'} ${shop?'상점':'궁합'} ${width}`,async({page,baseURL})=>{
    test.setTimeout(75000);
    const sandbox={...sandboxConfig(),questions};
    await page.setViewportSize({width,height:width===320?568:900});
    const path=(shop?'/shop':'')+'/compatibility/'+(questions?'':'#sample-compatibility-talk');
    const errors=await openQuestionSite(page,baseURL,path,sandbox);
    const box=page.locator('[data-product-samples]'), choice=page.locator('[data-sample-choice]');
    const review=page.locator('[data-purchase-review]'), first=page.locator('[data-purchase-person=a] > summary');
    const privacy=review.getByRole('link',{name:'개인정보 처리 안내'});
    const form=page.locator('#purchase-form');
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:15000});
    if(!await box.evaluate(el=>el.open))await box.locator('summary').press('Enter');
    if(!questions)await expect(choice).toHaveValue('compatibility-talk');
    await choice.selectOption('compatibility-love');
    await page.locator('[data-start-purchase]').press('Enter');
    const people=[['a','1993','F','가상첫째'],['b','1991','M','가상둘째']];
    for(const [slot,year,gender,name] of people) {
      await page.locator(`#${slot}-y`).fill(year);
      await page.locator(`#${slot}-m`).selectOption('6');
      await page.locator(`#${slot}-d`).selectOption('7');
      await page.locator(`[name=${slot}-gender][value=${gender}]`).check();
      await page.locator(`#${slot}-notime`).check();
      await page.locator(`#${slot}-name`).fill(name);
    }
    const safe=async()=>expect(await page.evaluate(()=>JSON.stringify([window.location.href,window.history.state])))
      .not.toMatch(/가상|1993|1991|birth|gender|consent|orderId/i);
    async function exposed(control) {
      await expect(control).toBeFocused();
      // 네이티브 스크롤 복원이 끝난 뒤에도 다음 Tab으로 화면을 다시 옮기지 않고 보여야 한다.
      await expect.poll(()=>control.evaluate(async el=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const control=el.closest('.seg label') || el;
        return document.activeElement===el && [...control.getClientRects()].every(r=>
          r.height>0 && [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>
            control.contains(document.elementFromPoint(r.left+r.width/2,y))));
      })).toBe(true);
    }
    for(const withPrivacy of [true,false]) {
      await page.locator('[data-purchase-submit]').press('Enter');
      await expect(page).toHaveURL(/#order-review$/);
      await expect(review).toContainText(withPrivacy?'가상둘째':'다시입력');
      await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
      await safe();
      if(withPrivacy) {
        await privacy.press('Enter');
        await expect(page.locator('#purchase-privacy')).toBeVisible();
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>window.history.state?.readingReview&&!window.history.state?.orderPrivacy);
        await exposed(privacy);
      }
      if(shop===withPrivacy)await page.locator('[data-purchase-edit]').press('Enter');
      else await page.goBack();
      await expect(page).toHaveURL(/#report-start$/);
      await expect(review).toBeHidden();
      await exposed(first);
      await page.keyboard.press('Tab');
      const next=form.locator('[data-purchase-person=a] [name=a-cal]:focus');
      await expect(next).toHaveCount(1);
      await expect(first).not.toBeFocused();
      await exposed(next);
      for(const [slot,year,gender,name] of people) {
        await expect(page.locator(`#${slot}-y`)).toHaveValue(year);
        await expect(page.locator(`[name=${slot}-gender][value=${gender}]`)).toBeChecked();
        await expect(page.locator(`#${slot}-notime`)).toBeChecked();
        await expect(page.locator(`#${slot}-name`)).toHaveValue(slot==='b'&&!withPrivacy?'다시입력':name);
      }
      if(withPrivacy)await page.locator('#b-name').fill('다시입력');
    }
    await page.goBack();
    await expect(choice).toHaveValue('compatibility-love');
    await expect(page.locator('[data-sample-passage=compatibility-love]')).toBeVisible();
    await exposed(choice);
    await safe();
    await page.goForward();
    await exposed(first);
    await page.goForward();
    await expect(page).toHaveURL(/#report-start$/);
    await expect(review).toBeHidden();
    await expect(page.locator('[data-purchase-pay]')).toBeDisabled();
    await exposed(first);
    await safe();
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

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
        await expect(form.locator('.rd-step small')).toHaveText(id === 'career' ? '두 절기 무료 비교' : '두 달 무료 비교');
        await expect(form).not.toContainText('990원');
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
        await (await revealEdition(page, 'money')).check();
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
      for (const name of ['select_item', 'view_item', 'checkout_ready', 'checkout_input_start', 'checkout_subject_confirm']) {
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

test('궁합 같은 정보 · 직접 입력과 저장한 사람, 수정과 뒤로 가기에도 정확히 일치할 때만 알린다', async ({ page, baseURL }) => {
  test.setTimeout(75000);
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 320, height: 810 });
  const errors = await openQuestionSite(page, baseURL, '/compatibility/', sandbox);
  const submit = page.locator('[data-purchase-submit]');
  const note = page.locator('[data-pair-match]');
  const pay = page.locator('[data-purchase-pay]');
  const edit = page.locator('[data-purchase-edit]');
  for (const slot of ['a', 'b']) {
    await subject(page, slot);
    await page.locator(`#${slot}-name`).fill('가상솔');
    await page.locator(`#${slot}-y`).fill('1993');
    await page.locator(`[name=${slot}-gender][value=F]`).check();
  }
  const review = async match => {
    await submit.click();
    await expect(pay).toBeEnabled();
    await expect(pay).toContainText('990원');
    if (match) {
      await expect(note).toBeVisible();
      await expect(note).toContainText('대상 수정');
      const [alertBox, editBox] = await Promise.all([note.boundingBox(), edit.boundingBox()]);
      expect(Math.abs(alertBox.y + alertBox.height / 2 - editBox.y - editBox.height / 2)).toBeLessThan(2);
      await expect(pay).toHaveAccessibleDescription(/같/);
    } else {
      await expect(note).toBeHidden();
      await expect(pay).not.toHaveAttribute('aria-describedby', /pair-match/);
    }
  };
  await review(true);
  await note.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await checkScreen(page, 'pair', 'same');
  await edit.press('Enter');
  await page.locator('#b-name').fill('가상별');
  await review(false);
  await page.goBack();
  await page.locator('#b-name').fill('가상솔');
  await page.locator('#b-y').fill('1994');
  await review(false);
  await edit.click();
  await page.locator('#b-y').fill('1993');
  await page.locator('[name=b-gender][value=M]').check();
  await review(false);
  await edit.click();
  await page.locator('[name=b-gender][value=F]').check();
  await page.locator('#b-notime').uncheck();
  await page.locator('#b-time').fill('14:30');
  await review(false);
  const id = await page.evaluate(async () => (await (await import('/src/client/profile.js')).savePerson({
    name: '가상솔', calendar: 'solar', y: 1993, m: 6, d: 7, gender: 'F', noTime: true,
  })).id);
  await page.goto('/compatibility/');
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  for (const slot of ['a','b']) {
    const panel = page.locator(`[data-purchase-person="${slot}"]`);
    if (!(await panel.evaluate(el => el.open))) await panel.locator('summary').click();
    await panel.locator('[data-profile-picker]').selectOption(id);
  }
  await review(true);
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [width, area] of [[320,'study'],[1440,'health']]) {
  test(`가족 주문 · 준비 중 수량·연도 고정, 취소·장애·금액 불일치 후 복구 ${width}`, async ({ page, baseURL })=>{
    test.setTimeout(60000);
    const sandbox = {...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
    await page.clock.setFixedTime(new Date(sandbox.now));
    await page.setViewportSize({width,height:width===320?568:900});
    await page.addInitScript(()=>{
      window.mockAmounts=[];
      window.AUTHNICE={requestPay({amount,fnError}){
        window.mockAmounts.push(amount);
        const modal = document.createElement('dialog');
        modal.textContent = String(amount);
        document.body.append(modal);
        modal.addEventListener('cancel',()=>{ modal.remove(); fnError({errorCode:'I002'}); });
        modal.showModal();
      }};
    });
    const errors = await openQuestionSite(page,baseURL,`/shop/${area}/`,sandbox);
    const attempts = [], prepared = [], orders = new Map();
    let release, failure;
    const response = new Promise(resolve=>{release=resolve;});
    await page.route(baseURL+'/api/commerce/orders',async route=>{
      const input = route.request().postDataJSON();
      attempts.push(input);
      if (attempts.length===1) await response;
      if (failure==='order') return route.fulfill({status:503,json:{message:'mock 503'}});
      const id = 'family_20261224_'+attempts.length;
      const {quantity,tojeongYear} = input;
      const amount = purchasePrice(fortuneProduct('bundle'),quantity).total;
      const order = {id,quantity,amount,tojeongYear,targetYear:failure==='annual'?2026:input.targetYear,status:'PENDING',canPay:true};
      orders.set(id,order);
      return route.fulfill({json:order});
    });
    await page.route('**/api/commerce/orders/family_*/payment',route=>{
      const id = new URL(route.request().url()).pathname.split('/').at(-2);
      const {amount} = orders.get(id);
      prepared.push(id);
      if(failure==='prepare') return route.fulfill({status:503,json:{message:'mock 503'}});
      return route.fulfill({json:{orderId:id,amount:failure==='price'?amount+1:amount}});
    });
    await page.route('**/api/commerce/orders/family_*',route=>{
      const id = new URL(route.request().url()).pathname.split('/').at(-1);
      return route.fulfill({json:orders.get(id)});
    });
    await page.locator('.rd-extra').press('Enter');
    await expect(page.locator('[data-extra-offer]')).toBeVisible();
    const form=page.locator('#purchase-form');
    const family=form.locator('details.order-group').filter({has:page.locator('#purchase-quantity')});
    const toggle=family.locator(':scope > summary');
    const quantity=form.locator('#purchase-quantity');
    const year=form.locator('#purchase-year');
    const submit=form.locator('[data-purchase-submit]');
    const issue=page.locator('#purchase-issue');
    const increase=form.locator('[data-quantity-increase]');
    const decrease=form.locator('[data-quantity-decrease]');
    const returned=async(text)=>{
      await expect(submit).toBeEnabled();
      await expect(submit).toBeFocused();
      await expect(submit).toHaveAccessibleDescription(text);
      await expect(issue).toBeInViewport({ratio:1});
      await expect(submit).toBeInViewport({ratio:1});
      await expect(quantity).toBeEnabled();
      await expect(year).toBeEnabled();
    };
    const cancel=async (amount,text)=>{
      await expect(page.locator('dialog[open]')).toHaveText(String(amount));
      await page.keyboard.press('Escape');
      await returned(text);
    };
    await toggle.press('Enter');
    await quantity.fill('19');
    await form.locator('[data-year-options] summary').press('Enter');
    await year.selectOption('2026');
    try {
      await submit.press('Enter');
      await expect.poll(()=>attempts.length).toBe(1);
      for(const field of [quantity,year,increase,decrease,submit]) await expect(field).toBeDisabled();
      await expect(toggle).toHaveAttribute('aria-disabled','true');
      await toggle.press('Enter');
      await expect(quantity).toBeVisible();
      await expect(quantity).toHaveValue('19');
      await expect(submit).toContainText('18,810원');
      await form.evaluate(f=>f.requestSubmit());
      expect(attempts).toHaveLength(1);
    } finally { release(); }
    await cancel(18810,/19명.*18,810원.*취소.*다시 시도/);
    await submit.press('Enter');
    await cancel(18810,/19명.*18,810원.*취소/);
    expect(attempts).toHaveLength(1);
    expect(prepared[0]).toBe(prepared[1]);
    await increase.press('Enter');
    await expect(issue).toBeHidden();
    await expect(submit).toContainText('15,840원');
    failure='order';
    await submit.press('Enter');
    await returned(/20명.*15,840원.*다시 시도/);
    failure='annual';
    await submit.press('Enter');
    await returned(/20명.*15,840원.*결제창을 열지/);
    expect(prepared).toHaveLength(2);
    failure='prepare';
    await submit.press('Enter');
    await returned(/20명.*15,840원.*다시 시도/);
    failure='price';
    await submit.press('Enter');
    await returned(/20명.*15,840원.*결제창을 열지/);
    expect(await page.evaluate(()=>window.mockAmounts)).toEqual([18810,18810]);
    failure=null;
    await submit.press('Enter');
    await cancel(15840,/20명.*15,840원.*취소/);
    expect(new Set(prepared.slice(2)).size).toBe(1);
    await year.selectOption('2027');
    await expect(issue).toBeHidden();
    await submit.press('Enter');
    await cancel(15840,/20명.*15,840원.*취소/);
    await quantity.fill('2');
    await submit.press('Enter');
    await expect(page.locator('dialog[open]')).toBeVisible();
    await expect(decrease).toBeDisabled();
    await cancel(1980,/2명.*1,980원.*취소/);
    await decrease.press('Enter');
    await expect(quantity).toHaveValue('1');
    await expect(issue).toBeHidden();
    await expect(submit).toContainText('990원');
    await quantity.fill('19');
    await toggle.press('Enter');
    await expect(quantity).toHaveValue('1');
    await expect(submit).toContainText('990원');
    await subject(page,'a');
    await submit.press('Enter');
    await expect(page.locator('[data-purchase-pay]')).toContainText('990원');
    await expect(page.locator('[data-extra-jump]')).toBeVisible();
    expect(attempts.map(row=>[row.quantity,row.tojeongYear])).toEqual([[19,2026],[20,2026],[20,2026],[20,2026],[20,2027],[2,2027]]);
    expect(attempts.every(row=>!row.people)).toBe(true);
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

for (const width of [320,1440]) {
  test(`운세책 연도 보관 · 단권·강화판·구판과 대기 주문 변경 차단 ${width}`, async ({page,baseURL}) => {
    test.setTimeout(75000);
    const sandbox = sandboxConfig();
    await page.setViewportSize({width,height:width===320?568:900});
    const errors = await openQuestionSite(page,baseURL,'/',sandbox);
    const extra = bundleId(['study','love']);
    const products = ['bundle','bundle',extra,extra,'bundle','study'];
    const orders = products.map((productId,i) => ({
      productId, id:'mock_year_2026_0000000'+i, title:'내 운세책 · 2027년', amount:fortuneProduct(productId).price,
      targetYear:2027, ...(i<4 ? {tojeongYear:i%2?2027:2026} : {}), quantity:1, status:'PENDING',
      canPay:true, createdAt:Date.UTC(2026,11,26,3,15,4),
    }));
    const posts = [];
    await page.route('**/api/commerce/orders**',route => {
      const req = route.request();
      if (req.method() !== 'GET') { posts.push(req.method()); return route.abort(); }
      const key = new URL(req.url()).pathname.split('/').at(-1);
      if (key === 'report') return route.fulfill({contentType:'text/html',body:'<main class="fortune-book" data-book-version="1">합성 운세책</main>'});
      return route.fulfill({json:key === 'orders' ? orders : orders.find(o => o.id === key)});
    });
    for (const paid of [false,true]) {
      if (paid) for (const order of orders) Object.assign(order,{status:'PAID',canPay:false});
      await page.goto('/shop/orders/');
      const rows = page.locator('.purchase-order');
      await expect(rows).toHaveCount(6);
      await expect(rows.last()).not.toContainText('토정비결');
      for (const [i,order] of orders.slice(0,5).entries()) {
        const year = order.tojeongYear;
        const text = `3부 연간 운세 2027년 · 4부 토정비결 ${year ? year+'년' : '연도 확인 불가'}`;
        const row = rows.nth(i), link = row.getByRole('link');
        await expect(row).toContainText(text);
        await expect(row).toContainText(i===2||i===3?'1,990원':'990원');
        await expect(link).toHaveAccessibleName(new RegExp(text+'.*'+order.id.slice(-8)));
        await link.press('Enter');
        const details = page.locator('#order-credit-terms');
        await expect(details).toHaveText(text);
        if (paid) {
          await expect(page.locator('[data-purchase-download]')).toBeVisible();
          await expect(details).toBeVisible();
          await expect(page.locator('[data-order-confirm]')).toHaveCount(0);
          await expect(page.locator('[data-purchase-result-title]')).not.toContainText('undefined');
        } else {
          const confirm = page.locator('[data-order-confirm]');
          const retry = page.getByRole('button',{name:/결제 다시 시도/});
          await expect(retry).toBeDisabled();
          await expect(retry).toHaveAccessibleDescription(text);
          await expect(confirm).toHaveAccessibleDescription(new RegExp(text));
          await expect(confirm).toHaveAccessibleName(year ? /3부.*4부/ : /확인 가능한/);
          await confirm.press('Space');
          await expect(retry).toBeEnabled();
          if (year) {
            order.tojeongYear = year===2026?2027:2026;
            await retry.press('Enter');
            await expect(page.locator('[data-purchase-result-status]')).toContainText('바뀌었어요');
            await expect(retry).toHaveCount(0);
            order.tojeongYear = year;
          }
        }
        expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.goBack();
        await expect(row).toContainText(text);
      }
    }
    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });

  test(`가족 주문 식별 · 같은 금액의 다른 수량과 연도, 구판·재시도·등록 ${width}`, async ({page,baseURL})=>{
    test.setTimeout(60000);
    const sandbox=sandboxConfig();
    await page.setViewportSize({width,height:width===320?568:900});
    const errors=await openQuestionSite(page,baseURL,'/',sandbox);
    const orders=[[20,2027,2026],[20,2027,2027],[16,2027,2026],[16]].map(([quantity,targetYear,tojeongYear],i)=>({
      id:`family_test_20261226_0000000${i}`, credits:true, productId:'bundle', title:`내 운세책 · ${quantity}명`,
      status:'PENDING',createdAt:Date.UTC(2026,11,26,3,15,4),canPay:true,
      quantity,targetYear,tojeongYear,amount:purchasePrice(fortuneProduct('bundle'),quantity).total,
    }));
    const terms=[
      '20명 · 연간 운세 2027년 · 토정비결 2026년',
      '20명 · 연간 운세 2027년 · 토정비결 2027년',
      '16명 · 연간 운세 2027년 · 토정비결 2026년',
      '16명 · 연간 운세 연도 확인 불가 · 토정비결 연도 확인 불가',
    ];
    const posts=[];
    await page.route('**/api/commerce/orders**',route=>{
      const req=route.request();
      if(req.method()!=='GET') {posts.push(req.method());return route.abort();}
      const key=new URL(req.url()).pathname.split('/').at(-1);
      return route.fulfill({json:key==='orders'?orders:orders.find(o=>o.id===key)});
    });
    for(const paid of [false,true]){
      if(paid) for(const order of orders) Object.assign(order,{status:'PAID',canPay:false,remaining:order.quantity,used:0,members:[]});
      await page.goto('/shop/orders/');
      const rows=page.locator('.purchase-order');
      await expect(rows).toHaveCount(4);
      for(const [i,term] of terms.entries()){
        const row=rows.nth(i);
        await expect(row).toContainText('15,840원');
        await expect(row.locator('[data-credit-terms]')).toHaveText(term);
        const link=row.getByRole('link');
        await expect(link).toHaveAccessibleName(new RegExp(term+'.*'+orders[i].id.slice(-8)));
        await link.press('Enter');
        await expect(page.locator('#order-credit-terms')).toHaveText(term,{timeout:15000});
        if(paid){
          await expect(page.locator('[data-credits-remaining]')).toHaveText(String(orders[i].quantity));
          for (const selector of ['[data-consent=person] input','[data-consent=file] input','[data-credit-submit]','[data-credit-upload]']){
            await expect(page.locator(selector)).toHaveAccessibleDescription(new RegExp(term));
          }
          await expect(page.locator('#credit-person-terms')).toBeVisible();
          await expect(page.locator('#credit-file-terms')).toHaveText(term);
        } else {
          const confirm=page.locator('[data-order-confirm]');
          const retry=page.getByRole('button',{name:'15,840원 결제 다시 시도'});
          await expect(retry).toBeDisabled();
          await expect(confirm).toHaveAccessibleDescription(new RegExp(term));
          await expect(retry).toHaveAccessibleDescription(term);
          await confirm.press('Space');
          await expect(retry).toBeEnabled();
          if (i===0) {
            orders[i].tojeongYear=2027;
            await retry.press('Enter');
            await expect(page.locator('[data-purchase-result-status]')).toContainText('바뀌었어요');
            await expect(retry).toHaveCount(0);
            orders[i].tojeongYear=2026;
          }
        }
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
        await page.goBack();
        await expect(row.locator('[data-credit-terms]')).toHaveText(term);
      }
    }
    expect(posts).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const width of [320,1440]) {
  test(`주문 조건 대조 · 1인·추가판·단품·선택권 재시도·기존 구매 ${width}`,async ({page,baseURL})=>{
    test.setTimeout(75000);
    const sandbox = {...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
    await page.clock.setFixedTime(new Date(sandbox.now));
    await page.setViewportSize({width,height:width===320?568:900});
    const dialogs=[],requests=[],prepared=[];
    await page.exposeFunction('seeDialog',(id,amount)=>dialogs.push([id,amount]));
    await page.addInitScript(()=>{
      window.AUTHNICE={requestPay({orderId,amount,fnError}){
        window.seeDialog(orderId,amount).then(()=>fnError({errorCode:'I002'}));
      }};
    });
    const errors=await openQuestionSite(page,baseURL,'/shop/bundle/#report-start',sandbox);
    const id='mock_order_25';
    const base=baseURL+'/api/commerce/orders';
    let order, mismatch='', paid=false;
    await page.route(base,route=>{
      const req=route.request();
      if(req.method()==='GET') return route.fulfill({json:[order]});
      const input=req.postDataJSON();
      requests.push(input.productId);
      const product=fortuneProduct(input.productId);
      order={id,productId:input.productId,quantity:1,status:'PENDING',canPay:true,
        title:product.name,amount:product.price,targetYear:input.targetYear};
      if(mismatch==='product') order.productId='money';
      if(mismatch==='quantity') order.quantity=2;
      if(mismatch==='annual') order.targetYear=2026;
      if(mismatch==='quote') order.amount+=990;
      if(paid) Object.assign(order,{productId:'bundle_move',amount:1490,status:'PAID',canPay:false});
      return route.fulfill({json:order});
    });
    await page.route(base+'/'+id,route=>route.fulfill({json:order}));
    await page.route(base+'/'+id+'/payment',route=>{
      prepared.push(mismatch);
      return route.fulfill({json:{orderId:mismatch==='reference'?id+'x':id,amount:order.amount+(mismatch==='amount'?990:0)}});
    });
    await page.route(base+'/'+id+'/report**',route=>route.fulfill({contentType:'text/html',
      body:'<main class="download-report" data-reading-version="2"><h1>다시 연 합성 보고서</h1></main>'}));
    const error = page.locator('[data-purchase-error]');
    async function tryPayment(button,amount,checks){
      const count=dialogs.length;
      for(const mode of checks){
        mismatch=mode;
        const prior=prepared.length;
        await button.press('Enter');
        await expect(button).toBeEnabled();
        await expect(error).toContainText('결제창을 열지');
        await expect(error.locator('a')).toHaveAttribute('href','/shop/orders/');
        await expect(error).toBeInViewport();
        expect(prepared.length-prior).toBe(['amount','reference'].includes(mode)?1:0);
        expect(dialogs).toHaveLength(count);
      }
      mismatch='';
      await button.press('Enter');
      await expect(error).toContainText('취소했어요');
      await expect(button).toBeEnabled();
      expect(dialogs).toHaveLength(count+1);
      expect(dialogs.at(-1)).toEqual([id,amount]);
    }
    const pay=page.locator('[data-purchase-pay]');
    await subject(page,'a');
    await page.locator('[data-purchase-submit]').press('Enter');
    await tryPayment(pay,990,['amount','reference','quote','product','quantity','annual']);
    await (await revealEdition(page, 'move')).press('Space');
    await tryPayment(pay,1490,['amount','reference','product']);
    await page.goto('/shop/move/');
    await expect(page.locator('#a-name')).toHaveValue('가상하늘');
    await expect(page.locator('#a-y')).toHaveValue('1993');
    await page.locator('[data-purchase-submit]').press('Enter');
    await tryPayment(pay,990,['amount','reference']);
    order={id,productId:'bundle',credits:true,status:'PENDING',canPay:true,amount:15840,title:'합성 20명',quantity:20,targetYear:2027,tojeongYear:2026};
    await page.goto('/shop/orders/');
    await page.locator('.purchase-order a').press('Enter');
    await tryPayment(page.getByRole('button',{name:'15,840원 결제 다시 시도'}),15840,['amount','reference']);
    await page.goto('/shop/move/');
    await expect(page.locator('#a-name')).toHaveValue('가상하늘');
    await expect(page.locator('#a-y')).toHaveValue('1993');
    await page.locator('[data-purchase-submit]').press('Enter');
    paid=true;
    const before=prepared.length;
    await pay.press('Enter');
    await expect(page).toHaveURL('/shop/result/?orderId='+id+'&reading=move');
    expect(prepared).toHaveLength(before);
    expect(dialogs).toHaveLength(4);
    expect(requests.at(-1)).toBe('move');
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

for (const [width,height] of [[320,568],[390,844],[1440,900]]) test.describe('강화판 견본 다음 가격', () => {
  test.use({viewport:{width,height}, isMobile:width < 600, hasTouch:width < 600});
  test(`세 장과 가격 카드 왕복, 운세책 연결 ${width}`, async ({page,baseURL}) => {
    test.setTimeout(90000);
    const sandbox = sandboxConfig();
    const errors = await openQuestionSite(page,baseURL,'/shop/',sandbox);
    const card = page.locator('a.rd-extra');
    const key = k => page.keyboard.press(k);
    for (const id of editionIds) {
      await page.goto(`/shop/${id}/`);
      await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
      await page.locator('.rd-actions a[href="#reading-sample"]').press('Enter');
      await expect(page.locator('#reading-sample')).toBeFocused();
      await key('Tab');
      await expect(page.locator('[data-sample-stage]')).toBeFocused();
      for (let i=0; i<3; i++) {
        await key('Tab');
        const button = page.locator('[data-sample-index]').nth(i);
        await expect(button).toBeFocused();
        await key('Enter');
        await expect(button).toHaveAttribute('aria-pressed','true');
        await expect(page.locator('[data-sample-sheet]').nth(i)).toBeVisible();
      }
      if (id === 'move') {
        await key('Tab');
        await expect(page.locator('[data-exercise] summary')).toBeFocused();
      }
      const path = `/shop/bundle/?extra=${id}#report-start`;
      for (const direction of ['Tab','Shift+Tab']) {
        if (direction === 'Shift+Tab') await key('Tab');
        const before = await card.evaluate(el => {
          const r = el.getBoundingClientRect();
          return [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)))
            ? window.scrollY : null;
        });
        await key(direction);
        await expect(card).toBeFocused();
        const check = await card.evaluate(async el => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const r = el.getBoundingClientRect();
          const links = {};
          const text = document.createTreeWalker(el,window.NodeFilter.SHOW_TEXT);
          for (let node = text.nextNode(); node; node = text.nextNode()) {
            for (const price of ['+500','990','1,490']) {
              const start = node.textContent.indexOf(price);
              if (start < 0) continue;
              const range = document.createRange();
              range.setStart(node,start);
              range.setEnd(node,start+price.length);
              const box = range.getBoundingClientRect();
              links[price] = document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)?.closest('a')?.getAttribute('href');
            }
          }
          const clear = [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)));
          return {links,clear,scroll:window.scrollY};
        });
        expect(check.links,`${id} ${direction}`).toEqual({'+500':path,'990':path,'1,490':path});
        expect(check.clear).toBe(true);
        if (before !== null) expect(check.scroll).toBe(before);
      }
      await key('Enter');
      await expect(page).toHaveURL(path);
      // 주소가 먼저 바뀌어도 새 주문서가 준비된 후에 유입 분야와 금액을 검사한다.
      await page.locator('[data-fortune-product="bundle"][data-ready="true"]').waitFor();
      await expect(page.locator('[data-extra-offer]')).toHaveAttribute('data-extra-offer', id);
      await expect(page.locator('[data-extra-offer]')).toContainText('1,490원');
      await expect(page.locator('[data-purchase-submit]')).toContainText('990원');
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
});

for (const [width,height] of [[320,568],[390,844],[1440,900]]) test.describe('가족 접기 후 주문 확인', () => {
  test.use({viewport:{width,height}, isMobile:width < 600, hasTouch:width < 600});
  test(`조회 복구와 1인 확인 버튼 키보드 왕복 ${width}`, async ({page,baseURL}) => {
    test.setTimeout(60000);
    const sandbox = {...sandboxConfig(),now:Date.UTC(2026,11,26,3)};
    const errors = await openQuestionSite(page,baseURL,'/shop/bundle/?extra=money#report-start',sandbox);
    const form = page.locator('#purchase-form');
    const ready = () => expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
    const submit = form.locator('[data-purchase-submit]');
    const group = form.locator('.order-group:has(#purchase-quantity) > summary');
    const qty = form.locator('#purchase-quantity');
    const key = k => page.keyboard.press(k);
    const spot = () => submit.evaluate(async button => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const r = button.getBoundingClientRect();
      const hits = [r.top+2,r.top+r.height/2,r.bottom-2].map(y => {
        const hit = document.elementFromPoint(r.left+r.width/2,y);
        return button.contains(hit) ? 'button' : hit?.closest('a')?.getAttribute('href');
      });
      return {hits,scroll:window.scrollY};
    });
    await ready();
    await form.locator('[data-year-options] summary').press('Enter');
    await form.locator('#purchase-year').selectOption('2026');
    await subject(page,'a');
    for (const fault of [false,true]) {
      await submit.press('Enter');
      await page.locator('[data-extra-jump]').press('Enter');
      await key('Space');
      await expect(page.locator('[data-purchase-pay]')).toContainText('1,490원');
      sandbox.configError = fault;
      await page.reload();
      await ready();
      await group.press('Enter');
      await qty.fill('20');
      await expect(form.locator('[data-quantity-price]')).toContainText('15,840원');
      if (fault) {
        sandbox.configError = false;
        await page.getByRole('button',{name:'결제수단 다시 불러오기'}).press('Enter');
        await expect(submit).toBeEnabled();
      }
      for (let i=0; i<9 && !await group.evaluate(el=>document.activeElement===el); i++) await key('Shift+Tab');
      await expect(group).toBeFocused();
      await key('Enter');
      await expect(qty).toHaveValue('1');
      await expect(submit).toContainText('990원');
      for (let i=0;i<2;i++) {
        const before = await spot();
        await key('Tab');
        await expect(submit).toBeFocused();
        const after = await spot();
        expect(after.hits).toEqual(['button','button','button']);
        if (before.hits.every(h=>h==='button')) expect(after.scroll).toBe(before.scroll);
        await key('Shift+Tab');
        await expect(group).toBeFocused();
      }
      await expect(form.locator('[data-extra-offer]')).toContainText('금전운');
      await expect(form.locator('#purchase-year')).toHaveValue('2026');
      await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
      await expect(page.locator('[data-purchase-review]')).toBeHidden();
    }
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
});

for (const [width,height] of [[320,568],[390,844],[1440,900]]) test.describe('가족 수량 가시성', () => {
  test.use({ viewport:{width,height}, isMobile:width < 600, hasTouch:width < 600 });
  for (const [entry,path] of [['직접','/shop/bundle/#report-start'],['학업','/shop/study/'],['가족','/shop/bundle/#family']]) {
    test(`${entry} ${width}`, async ({page, baseURL}) => {
      const sandbox = sandboxConfig();
      const errors = await openQuestionSite(page,baseURL,path,sandbox);
      if (entry === '학업') {
        await page.locator('a.rd-extra').press('Enter');
        await expect(page).toHaveURL(/bundle\/.+extra=study#report-start/);
      }
      await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true');
      const qty = page.locator('#purchase-quantity');
      const minus = page.locator('[data-quantity-decrease]');
      const plus = page.locator('[data-quantity-increase]');
      const summary = page.locator('.order-group:has(#purchase-quantity) > summary');
      const key = k => page.keyboard.press(k);
      async function type(value) {
        await key('ControlOrMeta+a');
        await page.keyboard.type(String(value));
      }
      async function visible(n, focused) {
        await expect(qty).toHaveValue(String(n));
        if (focused) await expect(focused).toBeFocused();
        if (n) {
          const quote = purchasePrice(fortuneProduct('bundle'),n);
          await expect(page.locator('[data-quantity-price]')).toContainText('= ' + quote.total.toLocaleString('ko-KR') + '원');
        }
        // Tab이나 locator.click()으로 검사 대상이 다시 스크롤되기 전에 실제 가림을 확인한다.
        const positions = await page.evaluate(async () => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          return ['[data-quantity-decrease]','#purchase-quantity','[data-quantity-increase]',
            document.querySelector('[data-quantity-price]').hidden ? '#purchase-issue' : '[data-quantity-price]'].map(selector => {
            const el = document.querySelector(selector);
            const r = el.getBoundingClientRect();
            const visible = r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight &&
              [r.top + 2, r.top + r.height / 2, r.bottom - 2].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2,y)));
            return {selector, y:Math.round(r.top), visible};
          });
        });
        expect(positions.filter(p => !p.visible), `${n}명`).toEqual([]);
      }
      await expect(qty).not.toBeFocused();
      if (entry === '가족') {
        await visible(2);
        await summary.focus();
      } else await summary.press('Enter');
      await key('Tab');
      if (entry === '가족') await key('Tab');
      await expect(qty).toBeFocused();
      if (entry !== '가족') {
        await key('ArrowUp');
        await visible(2,qty);
      }
      await key('ArrowDown');
      await visible(1,qty);
      await type(0);
      await key('Enter');
      await expect(qty).toHaveAttribute('aria-errormessage','purchase-issue');
      await visible(0,qty);
      await type(2);
      await expect(qty).not.toHaveAttribute('aria-invalid');
      await visible(2,qty);
      const scroll = await page.evaluate(() => window.scrollY);
      await key('Tab');
      await key('Enter');
      await visible(3,plus);
      expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
      await key('Shift+Tab');
      await type(1);
      await visible(1,qty);
      await key('ArrowUp');
      await key('Shift+Tab');
      await key('Enter');
      await visible(1,qty);
      if (width < 600) {
        await plus.tap();
        await visible(2);
        await minus.tap();
        await visible(1);
      }
      await qty.focus();
      for (const n of [16,17,19,20,100]) {
        await type(n);
        await visible(n,qty);
      }
      expect(sandbox.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});

for (const width of [320,1440]) test.describe(`가족 견적 복원 ${width}`,()=>{
  test.use({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320});
  test('인원 수정하기 · 표지와 목차에서 잘못된 수량으로 바로 복귀',async ({page,baseURL})=>{
    test.setTimeout(60000);
    const sandbox={...sandboxConfig(),questions:width!==320};
    const errors=await openQuestionSite(page,baseURL,'/shop/bundle/#family',sandbox);
    const qty=page.locator('#purchase-quantity'),issue=page.locator('#purchase-issue');
    const links=page.locator('[data-head-purchase], [data-start-purchase]');
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:10000});
    for (const [value,index,keyboard] of [['0',0,true],['',1,true],['1.5',1,false],['101',0,false]]) {
      if(value==='1.5')await page.locator('[data-year-options] summary').press('Enter');
      await qty.fill(value);
      await qty.press('Tab');
      const link=links.nth(index);
      await expect(link).toHaveAccessibleName('인원 수정하기');
      if (keyboard) await link.press('Enter');
      else if (width===320) await link.tap();
      else await link.click();
      await expect(page).toHaveURL(/#family$/);
      await expect(qty).toBeFocused();
      await expect(qty).toHaveAttribute('aria-invalid','true');
      await expect(qty).toHaveAttribute('aria-errormessage','purchase-issue');
      await expect(issue).toHaveRole('alert');
      await expect(issue).toContainText(/1~100명 사이의 정수/);
      await expect(page.locator('[data-purchase-review]')).toBeHidden();
      for (const el of [qty,issue]) {
        await expect.poll(()=>el.evaluate(node=>{
          const r=node.getBoundingClientRect();
          return r.height>0 && [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>
            node.contains(document.elementFromPoint(r.left+r.width/2,y)));
        })).toBe(true);
      }
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('20');
      await expect(qty).toHaveValue('20');
      await expect(qty).not.toHaveAttribute('aria-invalid');
      await expect(qty).not.toHaveAttribute('aria-errormessage');
      await expect(issue).toBeHidden();
      await expect(page.locator('[data-quantity-price]')).toContainText('15,840원');
      await expect(links).toHaveText([/20명 주문서 · 15,840원/,/20명 주문서 · 15,840원/]);
    }
    await links.last().press('Enter');
    await expect(page).toHaveURL(/#report-start$/);
    await expect(page.locator('#report-start')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/#family$/);
    await expect(qty).toHaveValue('20');
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
  for (const questions of [false,true]) test(`가족 주문서 위치 이동 · ${questions?'목차':'표지'}`, async ({page,baseURL})=>{
    test.setTimeout(60000);
    const sandbox={...sandboxConfig(),questions,now:Date.UTC(2026,11,26,3)};
    const errors=await openQuestionSite(page,baseURL,'/shop/bundle/#family',sandbox);
    const qty=page.locator('#purchase-quantity');
    const links=page.locator('[data-head-purchase], [data-start-purchase]');
    const initial=questions?20:19, target=questions?19:20;
    async function verify(n) {
      await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:10000});
      const amount=purchasePrice(fortuneProduct('bundle'),n).total.toLocaleString('ko-KR')+'원';
      await expect(qty).toHaveValue(String(n));
      await expect.poll(()=>page.evaluate(()=>history.state?.bookGroup?.quantity)).toBe(n);
      await expect(page.locator('[data-quantity-price]')).toContainText('= '+amount);
      await expect(page.locator('[data-purchase-submit]')).toContainText(amount);
      await expect(page.locator('.book-product-price, [data-book-price]')).toContainText(amount);
      if(n===1) {
        await expect(links.first()).toContainText(questions?'내 운세책 주문하기':'990원에 받기');
        await expect(links.last()).toHaveText('주문서 작성하기 · 990원');
        await expect(qty).toBeHidden();
        return;
      }
      await expect(qty).toBeVisible();
      await expect(links).toHaveCount(2);
      for (const link of await links.all()) {
        await expect(link).toHaveAccessibleName(`${n}명 주문서 · ${amount}`);
        await expect(link).toHaveAttribute('href','#report-start');
        expect(await link.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1)).toBe(true);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    }
    await verify(2);
    await links.first().press('Enter');
    await page.reload();
    await verify(2);
    await page.goto('/shop/bundle/#family');
    await qty.fill(String(initial));
    await qty.press('Tab');
    await verify(initial);
    await links.nth(questions?1:0).press('Enter');
    await expect(page.locator('#report-start')).toBeFocused();
    await page.locator(questions?'[data-quantity-decrease]':'[data-quantity-increase]').press('Enter');
    await verify(target);
    await page.goBack();
    await expect(page).toHaveURL(/#family$/);
    await verify(target);
    await page.goForward();
    await expect(page).toHaveURL(/#report-start$/);
    await verify(target);
    await page.goBack();
    if (questions) await page.reload();
    else {
      if(width===320)await page.locator('button[data-dialog=site-menu]:visible').first().press('Enter');
      await page.locator((width===320?'#site-menu':'header')+' a[data-set-language=en]').first().press('Enter');
      await expect(page.locator('.shop-guide')).toContainText('20 people · KRW 15,840');
      await page.locator('main a[data-set-language=ko]:not([inert])').press('Enter');
    }
    await verify(target);
    await links.first().press('Enter');
    await qty.fill('101');
    await expect(links).toHaveText([/인원 수정하기/,/인원 수정하기/]);
    await expect(links.filter({hasText:/\d+원/})).toHaveCount(0);
    await page.locator('.order-group:has(#purchase-quantity)>summary').press('Enter');
    await verify(1);
    await page.goBack();
    await verify(1);
    await page.reload();
    await verify(1);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
  for (const scenario of ['family','manual','invalid']) test(scenario,async ({page,baseURL})=>{
    test.setTimeout(60000);
    const family=scenario==='family', invalid=scenario==='invalid';
    const path='/shop/bundle/'+(family?'#family':invalid?'?fresh=1#report-start':'?tojeongYear=2027#report-start');
    const sandbox={...sandboxConfig(),now:Date.UTC(2026,11,26,3),noReferrer:invalid};
    await page.clock.setFixedTime(new Date(sandbox.now));
    const errors=await openQuestionSite(page,baseURL,path,sandbox);
    const qty=page.locator('#purchase-quantity'),year=page.locator('#purchase-year');
    const group=page.locator('.order-group:has(#purchase-quantity)');
    const toggle=group.locator(':scope > summary');
    const formula=page.locator('[data-quantity-price]'),submit=page.locator('[data-purchase-submit]');
    const ready=()=>expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:10000});
    const money=n=>n.toLocaleString('ko-KR')+'원';
    async function check(count,open=true) {
      await ready();
      const quote=purchasePrice(fortuneProduct('bundle'),count);
      await expect(qty).toHaveValue(String(count));
      await expect(group).toHaveJSProperty('open',open);
      await expect(formula).toBeVisible({visible:open});
      await expect(formula).toHaveText(`${count}명 × ${money(quote.unit)}${quote.discount?' ('+quote.discount+'% 할인)':''} = ${money(quote.total)}`);
      await expect(submit).toHaveText(count===1?'990원 · 주문 내용 확인':'동의하고 '+money(quote.total)+' 결제하기');
      await expect(page.locator('[data-bundle-checkout]')).toBeVisible({visible:count>1});
      if(count>1)await expect(page.locator('[data-bundle-credits-note]')).toContainText(`선택권 ${count}개`);
      await expect(page.locator('[data-quantity-saving]')).toBeVisible({visible:count===19});
      await expect(page.locator('[data-purchase-review]')).toBeHidden();
    }
    await check(family?2:1,family);
    if(!family)await toggle.press('Enter');
    await page.locator('[data-year-options] summary').press('Enter');
    await year.selectOption('2026');
    const chosen=family?20:3;
    await qty.fill(String(chosen));
    await qty.press('Tab');
    await check(chosen);
    const separate=await page.context().newPage();
    try {
      const copyErrors=await openQuestionSite(separate,baseURL,page.url(),sandbox);
      await expect(separate.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:10000});
      await expect(separate.locator('#purchase-quantity')).toHaveValue(family?'2':'1');
      await expect(separate.locator('#purchase-year')).toHaveValue('2027');
      expect(copyErrors).toEqual([]);
    } finally { await separate.close(); }
    await page.reload();
    await check(chosen);
    await expect(year).toHaveValue('2026');
    if(width===320)await page.locator('button[data-dialog=site-menu]:visible').first().press('Enter');
    const en=page.locator((width===320?'#site-menu':'header')+' a[data-set-language=en]');
    await expect(en).not.toHaveAttribute('href',/quantity|bookGroup|orderId|consent|name=/);
    await en.press('Enter');
    const ko=page.locator('main a[data-set-language=ko]:not([inert])');
    await expect(page.locator('.shop-guide')).toContainText(invalid?'Enter the quantity again':family?'20 people · KRW 15,840':'3 people · KRW 2,970');
    await ko.press('Enter');
    if(invalid){
      await ready();
      await expect(qty).toHaveValue('');
      await expect(qty).toHaveAccessibleDescription(/인원을 확인할 수 없어요/);
      await expect(submit).toHaveText('구매 수량 확인');
      await submit.press('Enter');
      await expect(qty).toBeFocused();
      for(const value of ['0','1.5','101','']) {
        await qty.fill(value);
        await expect(submit).toHaveText('구매 수량 확인');
      }
      await page.reload();
      await ready();
      await expect(qty).toHaveValue('');
      await expect(qty).toBeVisible();
      await qty.fill('19');
      await check(19);
      await expect(page.locator('[data-quantity-saving]')).toContainText('2,970원');
      await page.reload();
      await check(19);
      await page.locator('[data-quantity-increase]').press('Enter');
      await check(20);
    } else {
      await check(chosen);
      await expect(year).toHaveValue('2026');
      await page.goBack();await expect(ko).toBeVisible();await page.goBack();
      await check(chosen);
      await page.goForward();await expect(ko).toBeVisible();await page.goForward();
      await check(chosen);
      await expect(year).toHaveValue('2026');
      await qty.fill('1');
      await page.reload();await check(1);
      await qty.fill('3');
    }
    await toggle.press('Enter');
    await check(1,false);
    await page.reload();await check(1,false);
    await page.goto('/today/');
    await page.goto(path);
    await check(family?2:1,family);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test('가족 주문 · 할인 시작 인원이 더 쌀 때만 차액을 표시하고 취소 후 수량을 지킨다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.addInitScript(() => {
    window.mockAmounts = [];
    window.AUTHNICE = { requestPay({ amount, fnError }) {
      window.mockAmounts.push(amount);
      fnError({ errorCode: 'I002' });
    } };
  });
  const errors = await openQuestionSite(page, baseURL, '/shop/bundle/#family', sandbox);
  const id = 'fortune_00000000-0000-4000-8000-000000000019';
  const requests = [];
  await page.route(baseURL + '/api/commerce/orders', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { id, status: 'PENDING', canPay: true } });
  });
  await page.route(baseURL + '/api/commerce/orders/' + id + '/payment', route =>
    route.fulfill({ json: { orderId: id, amount: 18810 } }));
  await page.route(baseURL + '/api/commerce/orders/' + id, route =>
    route.fulfill({ json: { id, status: 'PENDING', canPay: true, quantity: 19, amount: 18810 } }));
  const quantity = page.locator('#purchase-quantity');
  const saving = page.locator('[data-quantity-saving]');
  const submit = page.locator('[data-purchase-submit]');
  for (const [count, total, diff] of [[16, '15,840'], [17, '16,830', '990'], [18, '17,820', '1,980'],
    [20, '15,840'], [21, '16,632'], [1, '990'], [19, '18,810', '2,970']]) {
    await quantity.fill(String(count));
    await expect(submit).toContainText(total + '원');
    await expect(page.locator('[data-quantity-price]')).toContainText(total + '원');
    if (diff) {
      await expect(saving).toBeVisible();
      await expect(saving).toContainText('20명');
      await expect(saving).toContainText('15,840원');
      await expect(saving).toContainText(diff + '원');
    } else await expect(saving).toBeHidden();
    await expect(quantity).toHaveValue(String(count));
  }
  await saving.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(saving).toBeInViewport();
  await checkScreen(page, 'family', 'discount');
  for (let attempt = 1; attempt <= 2; attempt++) {
    await submit.click();
    await expect.poll(() => page.evaluate(() => window.mockAmounts)).toEqual(Array(attempt).fill(18810));
    await expect(submit).toBeEnabled();
    await expect(quantity).toHaveValue('19');
    await expect(submit).toContainText('18,810원');
    await expect(saving).toContainText('2,970원');
  }
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ productId: 'bundle', quantity: 19 });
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
    await (await revealEdition(page, key)).check();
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
  const retry = page.getByRole('button', { name: '비교 화면 다시 불러오기' });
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

for (const prefix of ['/', '/en/']) for (const mode of ['today', 'month', 'week']) {
  test(`공유 기간 및 복귀 · ${prefix}${mode}/`, async ({ page, baseURL }) => {
    test.setTimeout(50000);
    const en = prefix === '/en/';
    const date = mode === 'month' ? '2026-12-31' : '2026-12-26';
    const next = mode === 'month' ? '2027-01-01' : mode === 'week' ? '2026-12-28' : '2026-12-27';
    const clock = stamp => page.clock.setFixedTime(new Date(stamp + 'T12:00:00+09:00'));
    await clock(date);
    await page.addInitScript(() => {
      window.copies = []; window.drawn = []; window.calculations = [];
      window.gtag = (type, event, params) => { if (event === 'calc_result') window.calculations.push(params); };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async link => window.copies.push(link) } });
      Object.defineProperty(navigator, 'share', { value: async () => {} });
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      const draw = window.CanvasRenderingContext2D.prototype.fillText;
      window.CanvasRenderingContext2D.prototype.fillText = function(...args) {
        window.drawn.push(args[0]); return draw.apply(this, args);
      };
    });
    const errors = await privacyPage(page, baseURL, prefix + mode + '/');
    await page.setViewportSize({ width: mode === 'today' ? 1440 : 320, height: 844 });
    await fillDaily(page, '가상솔');
    await page.locator('#tool-form [type=submit]').click();
    const anonymous = page.locator('.result-share .share-anonymous input');
    await anonymous.press('Space');
    const copy = page.locator('#result [data-share=copy]');
    const copyLink = async () => {
      await copy.press('Enter');
      const link = new URL(await page.evaluate(() => window.copies.at(-1)));
      expect(link.searchParams.has('n')).toBe(false);
      return link;
    };
    const first = await copyLink();
    if (mode === 'month') await page.locator('[data-reading-date="2026-12-31"]').press('Enter');
    if (mode === 'today') {
      await page.locator('[data-manage-profiles]:visible').first().press('Enter');
      await expect(page.locator('#profile-manager')).toBeVisible();
    }
    await clock(next);
    const resume = () => page.evaluate(() => {
      window.dispatchEvent(new window.Event('pageshow'));
      document.dispatchEvent(new window.Event('visibilitychange'));
      window.dispatchEvent(new window.Event('focus'));
    });
    await resume();
    if (mode !== 'week') {
      await expect(page.locator('#tool')).toHaveAttribute('data-date', date);
      if (mode === 'month') await page.locator('[data-close-day]').press('Enter');
      else await page.keyboard.press('Escape');
    }
    await expect(page.locator('#tool')).toHaveAttribute('data-date', next);
    await expect(anonymous).toBeChecked();
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    await resume();
    const current = await copyLink();
    expect(await page.evaluate(() => [window.copies.length, window.calculations.length])).toEqual([2, 2]);
    expect(current.searchParams.get('d')).toBe(next);
    expect(current.searchParams.get('s')).not.toBe(first.searchParams.get('s'));
    if (mode !== 'today') {
      const period = mode === 'week' ? '2026-12-28 – 2027-01-03' : en ? '2027-01' : '2027년 1월';
      await expect(page.locator('[data-share-preview]')).toContainText(period);
      await page.locator('#result [data-share=image]').press('Enter');
      await expect.poll(() => page.evaluate(() => window.drawn.join(' '))).toContain(period);
      const site = questionSite(baseURL);
      await page.route(/\/share\/\?/, route => {
        const url = new URL(route.request().url());
        return route.fulfill({ contentType: 'text/html', body: site.renderShare(url.searchParams, url.pathname.startsWith('/en/') ? 'en' : 'ko') });
      });
      await clock('2027-04-05');
      await page.goto(first.href);
      const oldPeriod = mode === 'week' ? '2026-12-21 – 2026-12-27' : en ? '2026-12' : '2026년 12월';
      await expect(page.locator('.sc-kicker')).toContainText(oldPeriod);
      await expect(page.locator('.sc-big')).toContainText(first.searchParams.get('s'));
      await expect(page.locator('.sc-title')).toHaveText(first.searchParams.get('h'));
      await expect(page.locator('.share-cta [data-ga-cta]')).toHaveAttribute('href', prefix + mode + '/');
      if (en) await expect(page.locator('.sc-kicker')).toHaveText(/^My /);
      await page.goto(current.href);
      await expect(page.locator('.sc-kicker')).toContainText(period);
      await expect(page.locator('.sc-big')).toContainText(current.searchParams.get('s'));
      expect(await page.title()).toContain(period);
      const other = en ? 'ko' : 'en';
      await page.locator(`[data-set-language="${other}"]:visible`).first().click();
      await expect(page.locator('.sc-big')).toContainText(current.searchParams.get('s'));
      await expect(page.locator('.share-cta [data-ga-cta]')).toHaveAttribute('href', (en ? '/' : '/en/') + mode + '/');
      await expect(page.locator('.sc-kicker')).toContainText(mode === 'week' ? period : en ? '2027년 1월' : '2027-01');
    }
    expect(errors).toEqual([]);
  });
}

async function openLibrary(page, baseURL, width, failed = '', overrides = {}) {
  const sandbox = sandboxConfig();
  const order = { id: 'fortune_00000000-0000-4000-8000-000000000045', productId: 'bundle_career',
    title: fortuneProduct('bundle_career').name, amount: 1490, quantity: 1, status: 'PENDING', canPay: true, mode: 'sandbox', ...overrides };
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
      return route.fulfill({ contentType: 'text/html', body: '<main class="fortune-book" data-book-version="1">가상 운세책 본문</main>' });
    }
    if (path === 'config') return route.fulfill({ json: sandbox.config });
    return route.fallback();
  });
  await page.getByRole('button', { name: '전체 메뉴', exact: true }).click();
  await page.locator('#site-menu .fm-library').click();
  await expect(page).toHaveURL('/shop/orders/');
  return state;
}

test('보관함 복구 · 가족 주문 취소가 확인되면 수량을 유지하고 다음 주문을 새로 만든다', async ({page,baseURL}) => {
  test.setTimeout(65000);
  const sandbox = sandboxConfig();
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(() => {
    window.dialogs = [];
    window.AUTHNICE = { requestPay({orderId,fnError}) {
      window.dialogs.push(orderId);
      fnError({ errorCode:'I002' });
    } };
  });
  const errors = await openQuestionSite(page,baseURL,'/shop/bundle/#family',sandbox);
  const attempts = [];
  await page.route(baseURL+'/api/commerce/orders',route => {
    attempts.push(route.request().postDataJSON());
    return route.fulfill({json:{id:'family_cancel_'+attempts.length,status:'PENDING',canPay:true,quantity:2,amount:1980}});
  });
  await page.route('**/api/commerce/orders/family_cancel_*/payment',route =>
    route.fulfill({json:{orderId:'family_cancel_'+attempts.length,amount:1980}}));
  await page.route('**/api/commerce/orders/family_cancel_*',route =>
    route.fulfill({json:{id:'family_cancel_'+attempts.length,status:'CANCELLED',canPay:false}}));
  const quantity = page.locator('#purchase-quantity');
  const submit = page.locator('[data-purchase-submit]');
  await quantity.fill('2');
  await expect(page.locator('[data-bundle-checkout] a[href$="#order-terms"]')).toBeVisible();
  for (let count = 1; count <= 2; count++) {
    await submit.click();
    await expect(page.locator('#purchase-issue a')).toHaveText('새 주문 시작');
    await expect(submit).toBeEnabled();
    await expect(quantity).toBeEditable();
    await expect(quantity).toHaveValue('2');
    expect(attempts).toHaveLength(count);
  }
  expect(await page.evaluate(() => window.dialogs)).toEqual(['family_cancel_1','family_cancel_2']);
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const stage of ['order','payment']) {
  test('보관함 복구 · 주문 응답 시간 초과 시 자동 재결제 없이 확인 경로만 연다 '+stage, async ({page,baseURL}) => {
    test.setTimeout(65000);
    const sandbox = sandboxConfig();
    await page.addInitScript(stage => {
      const original = window.fetch;
      window.requests = [];
      window.AUTHNICE = { requestPay() { window.requests.push('SDK'); } };
      const timeout = AbortSignal.timeout.bind(AbortSignal);
      AbortSignal.timeout = ms => timeout(ms === 20000 ? 100 : ms);
      window.fetch = (url,options) => {
        if (options?.method !== 'POST') return original(url,options);
        window.requests.push(url);
        if (stage === 'order' || url.endsWith('/payment')) {
          return new Promise((resolve,reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)));
        }
        return Promise.resolve(window.Response.json({id:'family_timeout_1',status:'PENDING',canPay:true,amount:1980,quantity:2}));
      };
    },stage);
    const errors = await openQuestionSite(page,baseURL,'/shop/bundle/#family',sandbox);
    await page.locator('#purchase-quantity').fill('2');
    const submit = page.locator('[data-purchase-submit]');
    await submit.click();
    const link = page.getByRole('link',{name:stage==='order'?'구매 보관함에서 주문 확인':'이 주문 상태 확인'});
    await expect(link).toHaveAttribute('href',stage==='order'?'/shop/orders/':'/shop/result/?orderId=family_timeout_1');
    await expect(link).toBeFocused();
    await expect(submit).toBeDisabled();
    await page.locator('#purchase-form').evaluate(form=>form.requestSubmit());
    const path = '/api/commerce/orders';
    expect(await page.evaluate(()=>window.requests)).toEqual(stage==='order'?[path]:[path,path+'/family_timeout_1/payment']);
    expect(errors).toEqual([]);
    expect(sandbox.unexpected).toEqual([]);
  });
}

test('보관함 복구 · 만료만 새 주문 허용, 거래 검토와 구판·판매 점검은 각각 구분한다', async ({page,baseURL}) => {
  test.setTimeout(120000);
  const state = await openLibrary(page,baseURL,390,'',{canPay:false});
  const detail = '/shop/result/?orderId='+state.order.id;
  const note = page.locator('[data-purchase-result-note]');
  const status = page.locator('[data-purchase-result-status]');
  const retry = page.getByRole('button',{name:/결제 다시 시도/});
  for (const [reason,text] of [['date_changed','자정'],['year_changed','연도'],['expired','24시간']]) {
    state.order.reason = reason;
    await page.goto(detail);
    await expect(note).toContainText(text);
    await expect(note.getByRole('link',{name:'오늘 기준으로 다시 보기'})).toHaveAttribute('href','/shop/bundle/?fresh=1#report-start');
    await expect(retry).toHaveCount(0);
  }
  for (const reason of ['sale_paused','payment_review','refund_review']) {
    Object.assign(state.order,{reason,status:reason==='refund_review'?'REVIEW':'PENDING'});
    await page.goto(detail);
    if (reason === 'sale_paused') await expect(note).toContainText('판매가 재개');
    else await expect(status).toContainText(reason==='payment_review'?'승인 결과':'부분 취소');
    await expect(note.getByText('오늘 기준으로 다시 보기')).toHaveCount(0);
    await expect(retry).toHaveCount(0);
  }
  Object.assign(state.order,{reason:'retired_annual',status:'PENDING',productId:'annual',targetYear:2027,freeAnnual:true});
  await page.goto(detail);
  await expect(note.getByRole('link',{name:'2027년 총운과 점수 무료로 보기'})).toHaveAttribute('href','/year/2027/');
  await expect(note.getByRole('link',{name:/990원/})).toHaveAttribute('href','/shop/bundle/');
  await expect(retry).toHaveCount(0);
  Object.assign(state.order,{reason:'shop_changed',status:'REVIEW',freeAnnual:false});
  await page.goto('/shop/orders/');
  await expect(page.locator('.purchase-order')).toContainText('결제 상점 확인 필요');
  await page.route(baseURL+'/api/commerce/orders/'+state.order.id,route=>route.fulfill({status:409,json:{reason:'shop_changed'}}));
  await page.locator('.purchase-order a').click();
  await expect(status).toContainText('결제 상점이 바뀌어');
  await expect(note.getByRole('link',{name:'구매 문의'})).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('보관함 복구 · 부분 취소 후 남은 인원과 PDF, 주문번호 복사', async ({page,baseURL}) => {
  test.setTimeout(65000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText(value){window.copied=value;}}}));
  const state = await openLibrary(page,baseURL,320,'',{
    productId:'bundle',title:'내 운세책',quantity:3,credits:true,amount:2970,partialRefund:true,
    balanceAmount:1980,usableQuantity:2,used:1,remaining:1,canPay:false,status:'PAID',
    members:[{index:1,name:'가상'}],targetYear:2027,tojeongYear:2027,
  });
  await expect(page.locator('.purchase-order')).toContainText('부분 취소 후 1,980원');
  await expect(page.locator('.credit-line')).toContainText('2개 중 1개 사용');
  await page.locator('.purchase-order a').click();
  await expect(page.locator('[data-copy-order]')).toBeVisible({timeout:20000});
  await expect(page.locator('[data-credits-remaining]')).toHaveText('1');
  await expect(page.locator('[data-credits-used]')).toHaveText('선택권 2개 중 1개 사용');
  await expect(page.locator('[data-member-pdf]')).toHaveAttribute('href',/members\/1\/pdf$/);
  await page.locator('[data-copy-order]').click();
  await expect(page.locator('.receipt-help')).toContainText('끝 8자리');
  expect(await page.evaluate(()=>window.copied)).toBe(state.order.id);
  expect(await page.evaluate(()=>window.audit)).not.toContain('purchase');
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('결제수단 다시 불러오기 · 저장소 점검 후 주문서와 환불 안내를 유지한다', async ({page,baseURL}) => {
  test.setTimeout(65000);
  const sandbox = sandboxConfig();
  const available = sandbox.config;
  sandbox.config = {enabled:false,reason:'storage_unavailable'};
  const errors = await openQuestionSite(page,baseURL,'/shop/bundle/#family',sandbox);
  await page.locator('#purchase-quantity').fill('2');
  await expect(page.locator('[data-purchase-status]')).toContainText('주문 저장소를 점검');
  await expect(page.locator('[data-purchase-status] a')).toHaveAttribute('href','/shop/orders/');
  await expect(page.locator('[data-purchase-submit]')).toBeHidden();
  sandbox.config = available;
  await page.getByRole('button',{name:'결제수단 다시 불러오기'}).click();
  await expect(page.locator('[data-purchase-submit]')).toContainText('1,980원');
  await expect(page.locator('[data-purchase-submit]')).toBeEnabled();
  await page.locator('[data-bundle-checkout] [data-dialog]').click();
  await expect(page.locator('dialog #order-terms')).toContainText('미사용 선택권');
  await expect(page.locator('dialog #order-terms')).toContainText('자동 삭제 기한');
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const width of [320, 1440]) {
  test(`빈 보관함의 결제 확인 왕복은 언어와 확인 상태만 유지한다 ${width}`, async ({ page, baseURL }) => {
    test.setTimeout(65000);
    const state = await openLibrary(page,baseURL,width);
    await page.setViewportSize({width,height:width === 320 ? 568 : 900});
    await page.route(baseURL + '/api/commerce/orders', route => route.request().method() === 'GET'
      ? route.fulfill({json:[]}) : route.fallback());
    const notice = page.locator('[data-payment-check]');
    const help = page.locator('#order-help');
    const privacy = page.locator('#fortune-purchase');
    const orders = '/shop/orders/?payment=check';
    for (const prefix of ['', '/en']) {
      const archive = prefix + orders;
      await page.goto(archive + '&orderId=mock&returnTo=https%3A%2F%2Fexample.invalid%2F&name=sample#unused');
      await expect(notice).toBeFocused();
      await expect(notice.locator('a')).toHaveAttribute('href',prefix+'/contact/?payment=check#order-help');
      await notice.locator('a').press('Enter');
      await expect(page).toHaveURL(prefix+'/contact/?payment=check#order-help');
      await expect(help).toBeFocused();
      await expect(help.locator('h2')).toBeInViewport({ratio:1});
      await page.keyboard.press('Tab');
      await expect(help.locator('a').first()).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(archive);
      await expect(notice).toBeFocused();
      await expect(notice).toBeInViewport({ratio:1});
      await page.locator('main a[href$="#fortune-purchase"]').first().press('Enter');
      await expect(page).toHaveURL(prefix+'/privacy/?payment=check#fortune-purchase');
      await expect(privacy).toBeFocused();
      await privacy.locator('a[href$="#order-help"]').press('Enter');
      await expect(help).toBeFocused();
      await help.locator('a').first().press('Enter');
      await expect(page).toHaveURL(archive);
      await expect(notice).toBeFocused();
      if (prefix) {
        await page.getByRole('link',{name:'Open my reports in Korean'}).press('Enter');
        await expect(page).toHaveURL(orders);
        await expect(notice).toBeFocused();
      }
      await expect(page.locator('[data-purchase-orders]')).toContainText('아직 구매한 운세가 없습니다');
      await page.goto(prefix+'/contact/#order-help');
      await expect(help.locator('a').first()).toHaveAttribute('href',prefix+'/shop/orders/');
      await help.locator('a').first().press('Enter');
      await expect(page).toHaveURL(prefix+'/shop/orders/');
      await expect(notice).toBeHidden();
      await page.goto(archive+'&payment=other');
      await page.waitForLoadState('load');
      await expect(notice).toBeHidden();
      await expect(page.locator('main a[href$="#fortune-purchase"]').first()).toHaveAttribute('href',prefix+'/privacy/#fortune-purchase');
    }
    expect([...state.errors,...state.unexpected]).toEqual([]);
  });

  test(`구매 문의 경로와 주문 미조회 안내 ${width}`, async ({ page, baseURL }) => {
    test.setTimeout(60000);
    const state = await openLibrary(page, baseURL, width);
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    for (const prefix of ['', '/en']) {
      await page.goto(prefix + '/shop/orders/?payment=check');
      await expect(page.locator('[data-payment-check]')).toBeFocused();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(prefix + '/contact/?payment=check#order-help');
      const help = page.locator('#order-help');
      await expect(help).toBeFocused();
      await expect(help.locator('h2')).toBeInViewport({ratio:1});
      await expect(help.locator('li')).toHaveCount(3);
      await expect(help).toContainText(prefix ? 'last few characters' : '끝자리');
      await expect(help).toContainText(prefix ? 'Do not pay again' : '다시 결제하지 마세요');
      await expect(help).toContainText(prefix ? 'cannot guarantee recovery' : '복구를 보장할 수는 없습니다');
      await expect(help).toContainText(prefix ? 'full result URL' : '전체 결과 주소');
      await expect(page.locator('#device-data')).toContainText(prefix ? 'Download any PDFs' : '필요한 PDF');
      await expect(page.locator('#device-data')).toContainText(prefix ? 'Delete all' : '모두 삭제');
      await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await help.locator('a[href$="#fortune-purchase"]').press('Enter');
      await expect(page).toHaveURL(prefix + '/privacy/?payment=check#fortune-purchase');
      await page.waitForLoadState('load');
      await expect(page.locator('#fortune-purchase')).toBeFocused();
      await page.locator('#fortune-purchase a[href$="#order-help"]').press('Enter');
      await expect(page).toHaveURL(prefix + '/contact/?payment=check#order-help');
      await page.waitForLoadState('load');
      await expect(help).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(help.locator('a[href$="/shop/orders/?payment=check"]')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(prefix + '/shop/orders/?payment=check');
      await expect(page.locator('[data-payment-check]')).toBeFocused();
      await expect(page.locator('[data-payment-check]')).toBeInViewport({ratio:1});
      await page.goto(prefix + '/shop/result/');
      const info = page.locator(prefix ? 'main .shop-guide' : '[data-purchase-result-note]');
      await expect(info).toContainText(prefix ? 'No order number' : '주문번호가 없어도');
      await expect(info).toContainText(prefix ? 'do not pay again' : '다시 결제하지');
      await expect(info.locator('a[href$="/shop/orders/"]')).toBeVisible();
      await info.locator('a[href$="/contact/"]').press('Enter');
      await expect(page).toHaveURL(prefix + '/contact/');
    }
    const path = '/shop/result/?orderId=' + state.order.id;
    let failure;
    await page.route(baseURL + '/api/commerce/orders/' + state.order.id, route => route.request().method() === 'GET'
      ? route.fulfill(failure) : route.fallback());
    const note = page.locator('[data-purchase-result-note]');
    const retry = page.getByRole('button', { name:'주문 상태 다시 확인' });
    for (const [index, code] of [404,404,503,503].entries()) {
      failure = index % 2 ? { status: code, json: { message: 'internal error' } } : { status: code, body: 'internal error' };
      if (index === 3) await retry.press('Enter');
      else await page.goto(path);
      await expect(page.locator('[data-purchase-error]')).toBeVisible();
      await expect(page.locator('main')).not.toContainText(/internal error|Unexpected token/);
      if (code === 404) await expect(page.locator('[data-purchase-error]')).toContainText('주문을 찾지 못했어요');
      await expect(note).toContainText('기기와 브라우저');
      await expect(note).toContainText('다시 결제하지');
      await expect(note.locator('a[href="/shop/orders/"]')).toHaveCount(1);
      await expect(note.locator('a[href="/contact/"]')).toHaveCount(1);
      await expect(retry).toHaveCount(code === 404 ? 0 : 1);
      await expect(page.locator('[data-purchase-download]')).toBeHidden();
    }
    await note.locator('a[href="/contact/"]').press('Enter');
    await expect(page).toHaveURL('/contact/');
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test('영문 주문 결과와 별도로 7개 강화판과 궁합의 한국어 입력 경로를 유지한다', async ({ page, baseURL }) => {
  test.setTimeout(75000);
  const sandbox = sandboxConfig();
  const errors = await openQuestionSite(page, baseURL, '/en/shop/result/', sandbox);
  for (const id of [...editionIds, 'compatibility']) {
    const path = id === 'compatibility' ? '/compatibility/' : '/shop/' + id + '/';
    await page.goto('/en' + path);
    const guide = page.locator(`[data-sale-product="${id}"]`);
    await expect(guide).toContainText('KRW ' + fortuneProduct(id).price);
    await guide.locator('a[data-set-language=ko]').first().press('Enter');
    await expect(page.locator(`[data-fortune-product="${id}"] #purchase-form`)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(path);
  }
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const width of [320, 1440]) {
  test(`결제 확인 안내는 보관함 조회와 분리하고 한영 첫 화면에 유지한다 ${width}`, async ({ page, baseURL }) => {
    const state = await openLibrary(page, baseURL, width);
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    const notice = page.locator('[data-payment-check]');
    const issue = page.locator('[data-purchase-error]');
    await expect(notice).toBeHidden();
    let failure = true;
    let orders = Array.from({length: 6}, (_, i) => ({
      ...state.order, id: state.order.id + i, status: i === 4 ? 'REVIEW' : 'PENDING',
    }));
    await page.route(baseURL + '/api/commerce/orders', route => route.request().method() === 'GET'
      ? route.fulfill(failure ? { status: 503, json: {} } : { json: orders }) : route.fallback());
    const archive = '/shop/orders/?payment=check';
    const check = async () => {
      await expect(notice).toBeInViewport({ ratio: 1 });
      await expect(notice).toBeFocused();
      expect(await notice.evaluate(el => el.previousElementSibling.tagName)).toBe('H1');
      await expect(notice.locator('a')).toHaveAttribute('href', /\/contact\/\?payment=check#order-help$/);
    };
    await page.goto(archive);
    await expect(issue).toBeVisible();
    await check();
    failure = false;
    await page.getByRole('button', {name:'구매 내역 다시 불러오기'}).press('Enter');
    await expect(page.locator('.purchase-order')).toHaveCount(6);
    await expect(page.locator('[data-purchase-orders]')).toContainText('결제 확인 필요');
    await expect(issue).toBeHidden();
    await check();
    expect(await page.evaluate(() => window.audit.filter(name => name === 'purchase_error'))).toHaveLength(1);
    orders = [];
    await page.goto('/en' + archive);
    await check();
    await expect(notice).toContainText('Do not pay again');
    await page.getByRole('link', {name:'Open my reports in Korean'}).press('Enter');
    await expect(page).toHaveURL(archive);
    await expect(page.locator('[data-purchase-orders]')).toContainText('아직 구매한 운세가 없습니다');
    await check();
    await page.goBack();
    await check();
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });

  test(`결제 확인 복귀 시 첫·마지막 주문 뒤로와 지연 중 직접 이동 ${width}`, async ({ page, baseURL }) => {
    const state = await openLibrary(page, baseURL, width, '', { status: 'REVIEW', canPay: false });
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    const notice = page.locator('[data-payment-check]');
    const orders = Array.from({ length: 6 }, (_, i) => ({ ...state.order, id: state.order.id.slice(0, -1) + i }));
    let release, wait;
    await page.route(baseURL + '/api/commerce/orders*', async route => {
      if (route.request().method() !== 'GET') return route.fallback();
      if (wait) await wait;
      return route.fulfill({ json: orders });
    });
    await page.route(baseURL + '/api/commerce/orders/*', route => {
      const order = orders.find(o => route.request().url().endsWith('/' + o.id));
      return order && route.request().method() === 'GET' ? route.fulfill({ json: order }) : route.fallback();
    });
    const check = async () => {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
      await expect(notice).toBeFocused();
      await expect(notice).toBeInViewport({ ratio: 1 });
    };
    await page.goto('/shop/orders/?payment=check');
    const rows = page.locator('.purchase-order a');
    for (const index of [0, 5, 5]) {
      await expect(rows).toHaveCount(6);
      await rows.nth(index).focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-purchase-result-status]')).toContainText('승인 결과');
      if (index === 5 && !release) wait = new Promise(done => { release = done; });
      await page.goBack();
      try {
        await check();
        if (wait) {
          await page.keyboard.press('Tab');
          await expect(notice.locator('a')).toBeFocused();
        }
      } finally { if (wait) release(); }
      await expect(rows).toHaveCount(6);
      if (wait) {
        await expect(notice.locator('a')).toBeFocused();
        wait = null;
      } else await check();
    }
    await rows.last().focus();
    await page.evaluate(() => {
      window.dispatchEvent(new window.PageTransitionEvent('pagehide', { persisted: true }));
      window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
    });
    await check();
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });

  test(`영문 주문 결과는 상태 확인과 같은 주문으로만 연결한다 ${width}`, async ({ page, baseURL }) => {
    const state = await openLibrary(page, baseURL, width, '', { status: 'REVIEW', canPay: false });
    const path = '/shop/result/?orderId=' + state.order.id + '&reading=career';
    await page.goto(path);
    await expect(page.locator('[data-purchase-result-status]')).toContainText('다시 결제하지 마세요');
    await page.goto('/en' + path);
    const guide = page.locator('main .shop-guide');
    await expect(guide).toContainText('Order status');
    await expect(guide).not.toContainText(/990|KRW|20%|Your purchased reading|NICEPAY/);
    await expect(page.locator('[data-share-page]')).toHaveCount(0);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(guide.locator('a[href="/en/shop/orders/"]')).toBeVisible();
    await expect(guide.locator('a[href="/en/contact/"]')).toBeVisible();
    await guide.getByRole('link', {name:'Check this order in Korean'}).press('Enter');
    await expect(page).toHaveURL(path);
    await expect(page.locator('[data-purchase-result-status]')).toContainText('다시 결제하지 마세요');
    await page.goto('/en/shop/result/');
    await expect(guide.locator('[data-order-language]')).toBeHidden();
    await expect(guide.locator('a[href="/en/shop/orders/"]')).toBeVisible();
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });

  for (const scenario of ['402', '점검 안내']) test(`본문 검증 실패 · ${scenario} 후 주문과 판본 유지 ${width}`, async ({ page, baseURL }) => {
    const product = fortuneProduct(bundleId(['money', 'move']));
    // 모의 응답의 계측 조건만 충족시킨다. gtag는 로컬 배열, 결제창과 외부 통신은 차단한다.
    const state = await openLibrary(page, baseURL, width, '', {
      productId: product.id, title: product.name, amount: product.price, mode: 'live', status: 'PAID', canPay: false, targetYear: 2027,
    });
    const { order } = state;
    const path = '/shop/result/?orderId=' + order.id + '&reading=money';
    const reports = [];
    const html = presentStoredReport({ html: createFortuneReport({ productId: 'money', people: [person], privacyConsent: true }, { y: 2026, m: 12, d: 26 }).reports.book });
    let success = false;
    await page.route('**/orders/' + order.id + '/report?*', route => {
      if (route.request().method() !== 'GET') return route.fallback();
      reports.push(new URL(route.request().url()).searchParams.get('reading'));
      if (!success && scenario === '402') return route.fulfill({ status: 402, json: { message: 'internal authorization error' } });
      return route.fulfill({ contentType: 'text/html', body: success ? html : '<main><h1>잠시 점검 중입니다</h1><p>서비스를 준비하고 있습니다</p></main>' });
    });
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    const issue = page.locator('[data-purchase-error]');
    const status = page.locator('[data-purchase-result-status]');
    const recheck = page.getByRole('button', { name: '주문 상태 다시 확인' });
    const retry = page.getByRole('button', { name: '본문 다시 불러오기' });
    const reads = () => state.reads.filter(path => path === 'orders/' + order.id).length;
    const events = () => page.evaluate(() => window.audit.filter(name => ['payment_attempt', 'purchase'].includes(name)));
    const blocked = async () => {
      await expect(status).toContainText('다시 결제하지 마세요');
      await expect(page.locator('[data-purchase-download],[data-purchase-report],.reading-entry,.q-download,#purchase-method').filter({visible:true})).toHaveCount(0);
      await expect(page.locator('main')).not.toContainText(/internal|구매가 완료되었습니다|결제 다시 시도/);
      expect(await events()).toEqual([]);
    };
    await page.goto(path);
    await expect(issue).toBeVisible();
    await blocked();
    if (scenario === '402') {
      await expect(status).not.toContainText('결제가 확인됐어요');
      await expect(issue).toHaveText('결제 확인이 필요합니다.');
      await expect(page.locator('[data-purchase-result-note] a[href="/shop/orders/"]')).toBeVisible();
      await expect(page.locator('[data-purchase-result-note] a[href="/contact/"]')).toBeVisible();
      await expect(retry).toHaveCount(0);
      for (const next of ['REVIEW', 'PENDING']) {
        order.status = next;
        order.canPay = next === 'PENDING';
        await recheck.press('Enter');
        await expect(status).toContainText('승인 결과');
        await blocked();
      }
      order.status = 'CANCELLED';
      order.canPay = false;
      await recheck.press('Enter');
      await expect(page.locator('[data-purchase-result-note]')).toContainText('취소된 주문');
      await expect(recheck).toHaveCount(0);
      expect(await events()).toEqual([]);
      expect(reports).toEqual(['money']);
      expect(reads()).toBe(4);
      order.status = 'PAID';
      await page.reload();
      await expect(recheck).toBeEnabled();
      success = true;
      await recheck.press('Enter');
    } else {
      await expect(issue).toContainText('본문을 불러오지 못했어요');
      await expect(recheck).toHaveCount(0);
      success = true;
      await retry.press('Enter');
    }
    await expect(page.frameLocator('[data-purchase-report]').locator('main[data-edition=money]')).toBeVisible();
    await expect(page.locator('[data-purchase-download]')).toHaveAttribute('href', /reading=money$/);
    await expect(page.locator('.reading-entry')).toHaveCount(1);
    await expect(page.locator('.q-download')).toHaveCount(1);
    await expect(page).toHaveURL(path);
    expect(reads()).toBe(scenario === '402' ? 6 : 1);
    expect(reports).toEqual(Array(scenario === '402' ? 3 : 2).fill('money'));
    expect(await events()).toEqual(['purchase']);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });

  test(`가족 명단 복귀 · 동명 19·20번, 목록 링크와 뒤로, 직접 진입과 등록 우선 ${width}`, async ({ page, baseURL }) => {
    const members = Array.from({ length:20 }, (_, i) => ({ index:i+1, name:'가상봄' }));
    const { order, errors, unexpected } = await openLibrary(page, baseURL, width, '', {
      productId:'bundle', title:'내 운세책 · 20명', credits:true, members, quantity:20, remaining:0,
      status:'PAID', canPay:false, amount:15840, targetYear:2027, tojeongYear:2026,
    });
    await page.setViewportSize({ width, height:width === 320 ? 568 : 900 });
    const read = n => page.getByRole('link', { name:`풀이 보기 · ${n}번 가상봄`, exact:true });
    const back = page.locator('.credit-member-bar a');
    const path = '/shop/result/?orderId=' + order.id;
    await page.locator('.purchase-order a').press('Enter');
    await expect(read(20)).toBeVisible();
    await expect(read(20)).not.toBeFocused();
    for (const [n, history] of [[19,false], [20,false], [20,true], [19,true]]) {
      await read(n).press('Enter');
      await expect(back).toBeVisible();
      await expect(page).toHaveURL(path + '&member=' + n);
      if (history) await page.goBack();
      else await back.press('Enter');
      await expect(read(n)).toBeFocused();
      await expect.poll(() => read(n).evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
      })).toBe(true);
      expect(await page.evaluate(() => JSON.stringify([history.state,location.href]))).not.toContain('가상봄');
      await page.keyboard.press('Tab');
      await expect(page.locator(`[data-member-pdf="${n}"]`)).toBeFocused();
    }
    await page.goto(path);
    await expect(read(19)).toBeVisible();
    await expect(read(19)).not.toBeFocused();
    order.members = members.slice(0,19);
    order.remaining = 1;
    await page.goto(path + '&member=19');
    await expect(back).toHaveText(/다른 사람 등록하기/);
    await back.press('Enter');
    await expect(page).toHaveURL(path);
    await expect(page.locator('[data-credit-actions]')).toBeVisible();
    await expect(read(19)).not.toBeFocused();
    expect([...errors, ...unexpected]).toEqual([]);
  });

  test(`본문 검증 실패 · 가족 구성원 재확인과 구판·현행 재열람 ${width}`, async ({ page, baseURL }) => {
    const { order, errors, unexpected } = await openLibrary(page, baseURL, width, '', {
      productId: 'bundle', title: '가상 가족 운세책', amount: 1980, quantity: 2, credits: true, remaining: 0,
      status: 'PAID', canPay: false, targetYear: 2027, members: [{ index: 1, name: '가상가' }, { index: 2, name: '가상나' }],
    });
    const path = '/shop/result/?orderId=' + order.id + '&member=2&reading=lifetime';
    const reads = [];
    const old = presentStoredReport({ productId: 'lifetime', title: '구판', html: '<main class="download-report"><header>풀이 기준일 2026-11-16</header><p>구매한 가상나 풀이</p></main>' });
    const book = createFortuneReport({ productId: 'bundle', targetYear: 2027, people: [{ ...person, name: '가상나' }], privacyConsent: true }, { y: 2026, m: 12, d: 26 });
    await page.route('**/orders/' + order.id + '/report?*', route => {
      if (route.request().method() !== 'GET') return route.fallback();
      reads.push(new URL(route.request().url()).search);
      if (reads.length === 1) return route.fulfill({ status: 503, body: '' });
      if (reads.length === 2) return route.fulfill({ status: 402, body: '' });
      return route.fulfill({ contentType: 'text/html', body: reads.length === 3 ? old : presentStoredReport({ html: book.reports.book }) });
    });
    await page.goto(path);
    const retry = page.getByRole('button', { name: '본문 다시 불러오기' });
    await retry.press('Enter');
    const check = page.getByRole('button', { name: '주문 상태 다시 확인' });
    await expect(check).toBeEnabled();
    await expect(retry).toHaveCount(0);
    await expect(page.locator('.credit-member-bar')).toHaveCount(0);
    await expect(page.locator('[data-bundle-credits]')).toBeHidden();
    await check.press('Enter');
    const frame = page.frameLocator('[data-purchase-report]');
    await expect(frame.locator('.reading-legacy')).toContainText('구매한 가상나 풀이');
    await expect(page.locator('.credit-member-bar')).toHaveCount(1);
    await expect(page.locator('.reading-entry [aria-current]')).toHaveText('평생 사주');
    await expect(page.locator('[data-purchase-download]')).toHaveAttribute('href', '/api/commerce/orders/' + order.id + '/members/2/pdf');
    await page.reload();
    await expect(frame.locator('main.fortune-book h1').first()).toContainText('가상나');
    await expect(page.locator('.reading-entry')).toHaveCount(0);
    await expect(page.locator('.credit-member-bar')).toHaveCount(1);
    await expect(page.locator('[data-purchase-download]')).toHaveText('가상나 PDF 받기');
    expect(reads).toEqual(Array(4).fill('?reading=lifetime&member=2'));
    expect(errors).toEqual([]);
    expect(unexpected).toEqual([]);
  });

  test(`승인된 판본의 본문 재시도와 PDF 한 세트 ${width}`, async ({ page, baseURL }) => {
    test.setTimeout(60000);
    const product = fortuneProduct(bundleId(['money','move']));
    const state = await openLibrary(page, baseURL, width, '', {
      productId: product.id, amount: product.price, title: product.name, status:'PAID', canPay:false, targetYear:2027,
    });
    const path = '/shop/result/?orderId=' + state.order.id + '&reading=money';
    const reports = [];
    let release;
    const waiting = new Promise(resolve => { release = resolve; });
    await page.route('**/orders/' + state.order.id + '/report?*', async route => {
      if (route.request().method() !== 'GET') return route.fallback();
      const selected = new URL(route.request().url()).searchParams.get('reading');
      reports.push(selected);
      switch (reports.length) {
        case 1: return route.fulfill({ status:502, contentType:'text/html', body:'<p>internal gateway</p>' });
        case 2: return route.abort();
        case 3: return route.fulfill({ status:503, json:{ message:'internal JSON' } });
        case 4: return route.fulfill({ status:204, body:'' });
        case 5: return route.fulfill({ status:200, contentType:'text/html', body:'   ' });
        case 6: return route.fulfill({ status:200, contentType:'text/html', body:'<main> </main>' });
        case 7: await waiting; break;
      }
      return route.fulfill({ contentType: 'text/html', body: `<main class="fortune-book ed-book" data-book-version="edition-1">검수용 ${selected}</main>` });
    });
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    await page.goto(path);
    const retry = page.getByRole('button', {name:'본문 다시 불러오기'});
    const issue = page.locator('[data-purchase-error]');
    const download = page.locator('[data-purchase-download]');
    const frame = page.locator('[data-purchase-report]');
    for (let i = 1; i <= 6; i++) {
      await expect.poll(() => reports.length).toBe(i);
      await expect(retry).toBeEnabled();
      if (i > 1) await expect(retry).toBeFocused();
      await expect(page.locator('[data-purchase-result-status]')).toContainText('다시 결제하지 마세요');
      await expect(issue).toContainText('본문을 불러오지 못했어요');
      await expect(page.locator('main')).not.toContainText(/internal|Unexpected token|Failed to fetch|not valid JSON/);
      await expect(page.locator('[data-purchase-result-note] a[href="/contact/"]')).toBeVisible();
      await expect(frame).toBeHidden();
      await expect(download).toBeHidden();
      await expect(page.locator('.reading-entry,.q-download')).toHaveCount(0);
      await retry.press('Enter');
    }
    try {
      await expect.poll(() => reports.length).toBe(7);
      await expect(retry).toBeDisabled();
      await retry.evaluate(button => button.click());
      expect(reports).toEqual(Array(7).fill('money'));
    } finally { release(); }
    await expect(page.frameLocator('[data-purchase-report]').locator('main')).toHaveText('검수용 money');
    await expect(page.locator('.reading-entry [aria-current=page]')).toBeFocused();
    await expect(page.locator('.reading-entry')).toHaveCount(1);
    await expect(page.locator('.q-download')).toHaveCount(1);
    await expect(download).toHaveAttribute('href', /reading=money$/);
    await expect(issue).toBeHidden();
    await expect(retry).toHaveCount(0);
    await page.locator('.reading-entry a[href$="reading=move"]').press('Enter');
    await expect(page.frameLocator('[data-purchase-report]').locator('main')).toHaveText('검수용 move');
    await expect(download).toHaveAttribute('href', /reading=move$/);
    expect(reports).toEqual([...Array(7).fill('money'), 'move']);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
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

test('보관함 복구 · 같은 분에 생긴 대기 주문의 구분과 재확인, 새 입력', async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const state = await openLibrary(page, baseURL, 320, '', {
    productId: 'bundle', amount: 990, title: '내 운세책 · 2027년', createdAt: Date.UTC(2026, 11, 26, 15, 0, 1),
  });
  const orders = ['PENDING', 'PENDING', 'CANCELLED', 'PAID'].map((status, i) => ({
    ...state.order, status, id: state.order.id.slice(0, -1) + i, canPay: status === 'PENDING', createdAt: state.order.createdAt + i * 1000,
  }));
  await page.route(baseURL + '/api/commerce/orders', route => route.fulfill({ json: orders }));
  for (const order of orders) await page.route(baseURL + '/api/commerce/orders/' + order.id, route => route.fulfill({ json: order }));
  await page.evaluate(async () => (await import('/src/client/profile.js')).save('a', {
    name: '지금인물', calendar: 'solar', y: 1993, m: 6, d: 7, gender: 'F', noTime: true,
  }));
  await page.goto('/en/shop/orders/');
  await page.locator('.shop-guide [data-set-language=ko]').click();
  const rows = page.locator('.purchase-order');
  await expect(rows).toHaveCount(4);
  await checkScreen(page, 'orders', 'pending-list');
  for (const [i, order] of orders.slice(0, 2).entries()) {
    const stamp = `2026.12.27 00:00:0${i + 1} KST`;
    const row = rows.nth(i);
    const link = row.getByRole('link');
    await expect(row).toContainText(stamp);
    await expect(row).not.toContainText(/지금인물|1993/);
    await expect(link).toHaveAccessibleName(new RegExp('주문 상태 확인.*' + order.id.slice(-8)));
    await link.press('Enter');
    await expect(page.locator('[data-order-reference]')).toContainText(stamp);
    await expect(page.locator('[data-order-reference]')).toContainText(order.id.slice(-8));
    const retry = page.getByRole('button', { name: '990원 결제 다시 시도' });
    await expect(retry).toBeDisabled();
    const confirm = page.locator('[data-order-confirm]');
    await expect(confirm).toBeVisible();
    await checkScreen(page, 'orders', 'retry-' + i);
    await confirm.press('Space');
    await expect(retry).toBeEnabled();
    if (i === 0) await page.goBack();
    else await page.getByRole('link', { name: '새로 입력하기' }).press('Enter');
  }
  await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
  await expect(page.locator('#a-y')).toHaveValue('');
  await expect(page.locator('#a-name')).toHaveValue('');
  orders[0].title = orders[1].title = '가상솔의 운세책';
  await page.goto('/shop/result/?orderId=' + orders[0].id);
  await expect(page.locator('[data-order-confirm]')).toBeVisible();
  await expect(page.getByRole('button', { name: '990원 결제 다시 시도' })).toBeDisabled();
  orders[1].status = 'CANCELLED';
  await page.goto('/shop/result/?orderId=' + orders[0].id);
  await expect(page.getByRole('button', { name: '990원 결제 다시 시도' })).toBeEnabled();
  await expect(page.locator('[data-order-confirm]')).toHaveCount(0);
  expect([...state.errors, ...state.unexpected]).toEqual([]);
});

for (const width of [320, 1280]) test(`보관함 복구 · 재시도 직전 대기 목록 변경과 조회 실패 · ${width}px`, async ({ page, context, baseURL }) => {
  test.setTimeout(60000);
  const state = await openLibrary(page, baseURL, width, '', {
    productId: 'bundle', title: '내 운세책 · 2027년', amount: 990, createdAt: Date.UTC(2026, 11, 26, 9),
  });
  const { order } = state;
  const peer = n => ({ ...order, id: order.id.slice(0, -1) + n, createdAt: order.createdAt + n * 1000 });
  const orders = [order, { ...peer(1), status: 'PAID' }, { ...peer(2), amount: 1980 }, { ...peer(3), productId: 'career' }];
  let fail = false, lists = 0;
  const list = route => {
    lists++;
    return fail ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: orders });
  };
  await page.route(baseURL + '/api/commerce/orders', list);
  const payments = [];
  await page.route(baseURL + '/api/commerce/orders/' + order.id + '/payment', route => {
    payments.push(route.request().postDataJSON().method);
    return route.fulfill({ json: { orderId: order.id, amount: order.amount } });
  });
  await page.getByRole('link', { name: new RegExp('주문 상태 확인.*' + order.id.slice(-8)) }).press('Enter');
  const retry = page.getByRole('button', { name: '990원 결제 다시 시도' });
  const confirm = page.locator('[data-order-confirm]');
  const method = page.locator('#purchase-method');
  await method.selectOption('card');
  await page.evaluate(() => {
    window.mockWindows = [];
    window.AUTHNICE.requestPay = ({ orderId, fnError }) => {
      window.mockWindows.push(orderId);
      fnError({ errorCode: 'I002' });
    };
  });
  const audit = () => page.evaluate(() => ({
    windows: window.mockWindows, attempts: window.audit.filter(name => name === 'payment_attempt').length,
  }));
  const expectBlocked = async (count, message) => {
    const before = lists;
    await retry.press('Enter');
    await expect(confirm).toBeFocused();
    await expect(confirm).not.toBeChecked();
    await expect(confirm).toHaveAccessibleDescription(message);
    await expect(retry).toBeDisabled();
    await expect(method).toHaveValue('card');
    expect(lists).toBe(before + 1);
    expect(payments).toHaveLength(count);
    expect(await audit()).toEqual({ windows: Array(count).fill(order.id), attempts: count });
    await confirm.press('Space');
    await expect(retry).toBeEnabled();
  };
  await retry.press('Enter');
  await expect.poll(audit).toEqual({ windows: [order.id], attempts: 1 });
  await expect(retry).toBeEnabled();
  orders.push(peer(4));
  const other = await context.newPage();
  await openQuestionSite(other, baseURL, '/', sandboxConfig());
  await other.route(baseURL + '/api/commerce/orders', list);
  await other.goto('/shop/orders/');
  await expect(other.locator('.purchase-order')).toHaveCount(orders.length);
  await page.bringToFront();
  await expectBlocked(1, /여러 건/);
  await checkScreen(page, 'orders', 'retry-new-pending');
  await page.keyboard.press('Tab');
  await expect(method).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(retry).toBeFocused();
  await expect.poll(() => retry.evaluate(button => {
    const rect = button.getBoundingClientRect();
    return document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 4) === button;
  })).toBe(true);
  await checkScreen(page, 'orders', 'retry-focused');
  orders[orders.length - 1] = peer(6);
  await expectBlocked(1, /여러 건/);
  orders.reverse();
  await retry.press('Enter');
  await expect.poll(audit).toEqual({ windows: [order.id, order.id], attempts: 2 });
  await expect(confirm).toBeEnabled();
  await expect(confirm).not.toBeChecked();
  await confirm.press('Space');
  fail = true;
  await expectBlocked(2, /확인하지 못/);
  fail = false;
  await expectBlocked(2, /여러 건/);
  orders[0].status = 'CANCELLED';
  await retry.press('Enter');
  await expect.poll(audit).toEqual({ windows: Array(3).fill(order.id), attempts: 3 });
  await expect(confirm).toHaveCount(0);
  expect(payments).toEqual(['card', 'card', 'card']);
  fail = true;
  await page.reload();
  await expect(confirm).toHaveAccessibleDescription(/확인하지 못/);
  await expect(retry).toBeDisabled();
  expect(await page.evaluate(() => window.audit.includes('payment_attempt'))).toBe(false);
  expect([...state.errors, ...state.unexpected]).toEqual([]);
});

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

for (const width of [320, 1280]) {
  test(`구매한 PDF · 두 권 모두 바로 받기와 키보드로 읽는 책 전환 · ${width}px`, async ({ page, baseURL }) => {
    test.setTimeout(75000);
    const state = await openLibrary(page, baseURL, width, '', { status: 'PAID', canPay: false, targetYear: 2027 });
    const { order } = state;
    const base = '/api/commerce/orders/' + order.id;
    await page.route(baseURL + base + '/pdf*', route => route.fulfill({
      contentType: 'application/pdf', headers: { 'Content-Disposition': 'attachment; filename="mock.pdf"' }, body: 'mock',
    }));
    await page.route(baseURL + base + '/report?*', route => route.fulfill({
      contentType: 'text/html', body: '<main class="fortune-book" data-book-version="1">' + (route.request().url().endsWith('=career') ? '직장운' : '운세책') + '</main>',
    }));
    await page.locator(`.purchase-order a[href="/shop/result/?orderId=${order.id}"]`).click();
    const links = page.locator('.q-download a');
    const frame = page.frameLocator('[data-purchase-report]').locator('main');
    const verify = async (current, other) => {
      await expect(frame).toHaveText(current);
      await checkScreen(page, 'pdf', current);
      await expect(links).toHaveCount(2);
      await expect(links.first()).toHaveText(current + ' PDF 받기');
      await expect(links.last()).toBeVisible();
      await expect(links.last()).toHaveText(other + ' PDF 받기');
      await expect(page.locator('.q-download summary')).toHaveCount(0);
      for (const [link, name] of [[links.first(), current], [links.last(), other]]) {
        const url = baseURL + base + '/pdf' + (name === '직장운' ? '?reading=career' : '');
        await expect(link).toHaveAttribute('href', url);
        if (name === current) await link.focus();
        else await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        const download = page.waitForEvent('download');
        await page.keyboard.press('Enter');
        expect((await download).url()).toBe(url);
      }
    };
    await verify('운세책', '직장운');
    await page.getByRole('navigation', { name: '구매한 풀이 2권' }).getByRole('link', { name: /직장운/ }).press('Enter');
    await verify('직장운', '운세책');
    await page.goBack();
    await expect(frame).toHaveText('운세책');
    await expect(links.first()).toHaveAttribute('href', baseURL + base + '/pdf');
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

for (const width of [320,1440]) for (const prefix of ['', '/en']) {
  test(`무료 띠 궁합부터 두 사람 결제 취소·뒤로 복귀 ${prefix}/ ${width}`, async ({page,baseURL}) => {
    const sandbox = sandboxConfig();
    const product = fortuneProduct('compatibility');
    const pending = { id:'fortune_00000000-0000-4000-8000-000000000047', productId:product.id, status:'PENDING', canPay:true, amount:product.price, mode:'sandbox' };
    const posts = [], methods = [];
    await page.setViewportSize({width, height:width === 320 ? 568 : 900});
    await page.addInitScript(() => {
      window.mockCharges = [];
      window.AUTHNICE = {requestPay(options) {
        window.mockCharges.push(options.amount);
        options.fnError({errorCode:'I002'});
      }};
    });
    const errors = await openQuestionSite(page,baseURL,prefix + '/tti/compatibility/',sandbox);
    const api = baseURL + '/api/commerce/orders';
    await page.route(api, route => {
      posts.push(route.request().postDataJSON());
      return route.fulfill({json:pending});
    });
    await page.route(api+'/'+pending.id,route => route.fulfill({json:pending}));
    await page.route(api+'/'+pending.id+'/payment',route => {
      methods.push(route.request().postDataJSON().method);
      return route.fulfill({json:{orderId:pending.id,amount:product.price,method:methods.at(-1)}});
    });
    const signs = page.locator('.m-pair select');
    await signs.first().selectOption('tiger');
    await signs.last().selectOption('monkey');
    await expect(page.locator('.m-match[aria-live=polite] b').first()).toContainText('44');
    const offer = page.locator('[data-pair-offer]');
    await expect(offer).toContainText(prefix ? 'KRW '+product.price : product.price+'원');
    await offer.locator('a[href$="#public-example"]').press('Enter');
    await expect(page.locator('#public-example')).toBeVisible();
    await page.locator('#public-example [data-ga-cta=public_example]').click();
    if (prefix) await page.locator('[data-sale-product=compatibility] [data-set-language=ko]').click();
    await expect(page.locator('#purchase-form')).not.toHaveAttribute('inert');
    await subject(page,'a');
    await subject(page,'b');
    const submit = page.locator('[data-purchase-submit]');
    const pay = page.locator('[data-purchase-pay]');
    const verify = async () => {
      await expect(page.locator('[data-purchase-details]')).toContainText('가상하늘');
      await expect(page.locator('[data-purchase-details]')).toContainText('가상바다');
      await expect(pay).toContainText(product.price+'원');
      await expect(pay).toBeEnabled();
      expect(page.url()).not.toMatch(/1993|1994|%EA%B0%80/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    };
    await submit.press('Enter');
    await verify();
    expect(posts).toHaveLength(0);
    await page.locator('[data-method-choice=card]').click();
    await pay.press('Enter');
    await expect(page.locator('[data-purchase-error]')).toContainText('취소');
    await verify();
    await page.goBack();
    await expect(page.locator('#purchase-form')).toBeVisible();
    for (const [slot,name,year] of [['a','가상하늘','1993'],['b','가상바다','1994']]) {
      await expect(page.locator('#'+slot+'-name')).toHaveValue(name);
      await expect(page.locator('#'+slot+'-y')).toHaveValue(year);
    }
    await submit.press('Enter');
    await verify();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({productId:product.id,people:[{name:'가상하늘',y:1993},{name:'가상바다',y:1994}]});
    expect(methods).toEqual(['card']);
    expect(await page.evaluate(()=>window.mockCharges)).toEqual([product.price]);
    expect(sandbox.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const width of [320,1440]) {
  test(`연속 구간 ZIP · 4~5번 재시도 후 6번 자동 요청과 초안 보존 ${width}`,async ({page,baseURL})=>{
    test.setTimeout(45000);
    const members=['가','나','다'].map((name,i)=>({index:i+1,name}));
    const state=await openLibrary(page,baseURL,width,'',{productId:'bundle',status:'PAID',canPay:false,credits:true,
      title:'가상 가족',members,remaining:5,quantity:8,used:3,amount:7920});
    await page.setViewportSize({width,height:width===320?568:900});
    const base=baseURL+'/api/commerce/orders/'+state.order.id;
    let release;
    const hold=new Promise(resolve=>{release=resolve;});
    const registrations=[],downloads=[];
    await page.route(base+'/members',route=>{
      const input=route.request().postDataJSON();
      registrations.push(input.firstIndex);
      const added=input.people.map((p,i)=>({name:p.name,index:input.firstIndex+i}));
      state.order.members.push(...added);
      state.order.remaining-=added.length;
      return route.fulfill({json:{added,remaining:state.order.remaining,quantity:8}});
    });
    await page.route(base+'/pdf-zip*',async route=>{
      const range=new URL(route.request().url()).search;
      downloads.push(range);
      if (downloads.length===1) return route.fulfill({status:404,contentType:'text/html',body:'missing'});
      if (downloads.length===2 && width===1440) {
        await hold;
        return route.fulfill({status:502,contentType:'text/html',body:'late'});
      }
      if (downloads.length===3) return route.fulfill({status:502,contentType:'text/html',body:'gateway'});
      return route.fulfill({headers:{'Content-Disposition':'attachment; filename="slice.zip"'},body:'PK-synthetic'});
    });
    await page.locator('.purchase-order a').press('Enter');
    await page.locator('#r-name').fill('다른 초안');
    const link=page.locator('[data-credit-batch-zip]');
    const file=page.locator('#credit-file');
    const select=async rows=>{
      await file.setInputFiles({name:'명단.csv',mimeType:'text/csv',buffer:Buffer.from(
        ['이름,생년월일,양력/음력,윤달,성별,태어난 시각',...rows].join('\n'))});
    };
    const submit=async names=>{
      await select(names.map(n=>n+',1993-06-07,양력,,여,모름'));
      await page.locator('[data-consent=file] input').check();
      await page.locator('[data-credit-upload]').press('Enter');
    };
    const first='?from=4&to=5',second='?from=6&to=6';
    await submit(['가상별','가상솔']);
    await expect(link).toHaveAccessibleDescription(/ZIP 파일을 받지/);
    await expect(link).toBeFocused();
    const attachment=width===320?page.waitForEvent('download',{timeout:8000}):null;
    try {
      await link.press('Enter');
      await expect.poll(()=>downloads.length).toBe(2);
      await page.keyboard.press('Enter');
      if (attachment) await attachment;
      await expect(link).toHaveAttribute('aria-disabled','true');
      await submit(['가상꽃']);
      await expect.poll(()=>downloads).toEqual([first,first,second]);
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport();
      await expect(link).toContainText('6번');
      await expect(link).toHaveAccessibleDescription(/ZIP 파일을 받지/);
    } finally { release(); }
    await select(['잘못된날,1993-02-29,양력,,여,모름']);
    await expect(page.locator('[data-credit-upload]')).toBeDisabled();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href',new URL(base).pathname+'/pdf-zip'+second);
    await expect(page.locator('[data-credit-status]')).toContainText('6번');
    const retry=page.waitForEvent('download',{timeout:8000});
    await link.press('Enter');
    await retry;
    await expect(page.locator('iframe[title="선택권 파일 다운로드"]')).toHaveCount(0);
    await expect(page.locator('.credit-download-message.form-error')).toHaveCount(0);
    await expect(page.locator('#r-name')).toHaveValue('다른 초안');
    await expect(page.locator('[data-credits-remaining]')).toHaveText('2');
    expect(registrations).toEqual([4,6]);
    expect(downloads).toEqual([first,first,second,second]);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });

  test(`보관함 취소 초점 · 재시도와 중복 대기 재잠금, 연도 미상 ${width}`,async ({page,baseURL})=>{
    const state=await openLibrary(page,baseURL,width,'',{productId:'bundle',title:'가족 20명',amount:15840,credits:true,quantity:20,
      targetYear:2027,tojeongYear:2026,createdAt:Date.UTC(2026,11,26,3)});
    await page.setViewportSize({width,height:width===320?568:900});
    const order=state.order, rows=[order], payments=[];
    const base=baseURL+'/api/commerce/orders';
    await page.route(base,route=>route.fulfill({json:rows}));
    await page.route(base+'/'+order.id+'/payment',route=>{
      payments.push(route.request().postDataJSON().method);
      return route.fulfill({json:{orderId:order.id,amount:order.amount}});
    });
    for(const mode of ['single','multiple','legacy']){
      if(mode==='multiple') rows.push({...order,id:order.id+'b'});
      if(mode==='legacy') delete order.tojeongYear;
      await page.goto('/shop/orders/');
      await page.locator('.purchase-order a').first().press('Enter');
      await page.evaluate(()=>{
        window.AUTHNICE={requestPay({fnError}){
          const modal=document.createElement('dialog');
          modal.textContent='모의 결제';
          document.body.append(modal);
          modal.addEventListener('cancel',()=>{modal.remove();fnError({errorCode:'I002'});});
          modal.showModal();
        }};
      });
      const retry=page.getByRole('button',{name:'15,840원 결제 다시 시도'});
      const confirm=page.locator('[data-order-confirm]');
      const method=page.locator('#purchase-method');
      await method.selectOption('card');
      if(mode==='legacy'){
        await expect(confirm).toHaveAccessibleName(/확인 가능한/);
        await expect(confirm).toHaveAccessibleDescription(/연도 확인 불가/);
      }
      if(mode!=='single') await confirm.press('Space');
      const n=payments.length;
      await retry.press('Enter');
      await expect(page.locator('dialog[open]')).toBeVisible();
      await page.keyboard.press('Escape');
      const target=mode==='single'?retry:confirm;
      await expect(target).toBeFocused();
      await expect(target).toHaveAccessibleDescription(/취소했어요/);
      await expect(target).toBeInViewport({ratio:1});
      await expect(page.locator('[data-purchase-error]')).toBeInViewport({ratio:1});
      await expect(method).toHaveValue('card');
      if(mode!=='single'){
        await expect(retry).toBeDisabled();
        await expect(confirm).not.toBeChecked();
        await confirm.press('Space');
      }
      await expect(retry).toBeEnabled();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(()=>document.activeElement===document.body)).toBe(false);
      expect(payments.length).toBe(n+1);
    }
    expect(payments).toEqual(['card','card','card']);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

for (const [width,height] of [[320,568],[390,844],[1440,900]]) test.describe('묶음 PDF 초점', () => {
  test.use({isMobile:width<600, hasTouch:width<600});
  test(`현재·다른 두 권과 본문 선택을 양방향으로 확인 ${width}`,async ({page,baseURL})=>{
    const state = await openLibrary(page,baseURL,width,'',{productId:bundleId(['study','love']), status:'PAID',
      canPay:false, targetYear:2027, tojeongYear:2026, amount:1990, title:'합성 운세책과 추가판'});
    await page.setViewportSize({width,height});
    await page.locator('.purchase-order a').press('Enter');
    const tabs = page.locator('.reading-entry a');
    await page.locator('.reading-entry a[href$="reading=love"]').press('Enter');
    const group = page.locator('.q-download');
    const current = group.locator(':scope > a');
    await expect(current).toHaveText('연애운 PDF 받기');
    const base = baseURL+'/api/commerce/orders/'+state.order.id+'/pdf';
    expect(await group.locator('a').evaluateAll(links=>links.map(a=>a.href))).toEqual([base+'?reading=love',base,base+'?reading=study']);
    const summary = group.locator('summary');
    const order = [current,summary,group.locator('details a').first(),group.locator('details a').last(),
      tabs.nth(0),tabs.nth(1),tabs.nth(2)];
    const check = async control => {
      await expect(control).toBeFocused();
      const hits = await control.evaluate(async el=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const r=el.getBoundingClientRect();
        return [r.top+2,r.top+r.height/2,r.bottom-2].map(y=>{
          const hit=document.elementFromPoint(r.left+r.width/2,y);
          return el.contains(hit)?'ok':hit?.closest('a')?.getAttribute('href');
        });
      });
      expect(hits).toEqual(['ok','ok','ok']);
    };
    await current.focus();
    for (const control of order.slice(1)) {
      await page.keyboard.press('Tab');
      await check(control);
      if (control === summary) {
        await page.keyboard.press('Enter');
        await check(control);
      }
    }
    for (const control of order.slice(0,-1).reverse()) {
      await page.keyboard.press('Shift+Tab');
      await check(control);
    }
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });
});

async function openStoredBook(page, baseURL, width, family, tojeongYear = 2027, {targetYear = 2027, oldCalendar = false} = {}) {
  const input = { ...person, name:'가상봄',timeMode:'branch',timeBranch:'n0' };
  const saved = createFortuneReport({productId:'bundle',people:[input],targetYear,tojeongYear,privacyConsent:true},
    {y:targetYear-1,m:12,d:26}).reports.book;
  const html = presentStoredReport({html:oldCalendar ? saved.replace(/ role="img" aria-label="\d+월 \d+일 · [^"]+"/g,'') : saved});
  const state = await openLibrary(page,baseURL,width,'',{
    productId:'bundle',status:'PAID',canPay:false,amount:family ? 1980 : 990,targetYear,tojeongYear,
    ...(family ? {credits:true,quantity:2,remaining:0,members:[1,2].map(index => ({index,name:input.name}))} : {}),
  });
  await page.setViewportSize({width,height:width===320?568:width===390?844:900});
  await page.route(baseURL+'/api/commerce/orders/'+state.order.id+'/report**', route => {
    const member = new URL(route.request().url()).searchParams.get('member');
    if (route.request().method() !== 'GET' || member !== (family?'2':null)) return route.abort();
    return route.fulfill({contentType:'text/html',body:html});
  });
  await page.locator('.purchase-order a').press('Enter');
  if (family) await page.getByRole('link',{name:'풀이 보기 · 2번 가상봄'}).press('Enter');
  const reader = page.frameLocator('[data-purchase-report]');
  await expect(reader.locator('#toc')).toBeVisible();
  await reader.locator('main').evaluate(el => el.ownerDocument.fonts.ready.then(() => true));
  return { ...state, reader, html };
}

for (const [targetYear, oldCalendar] of [[2027,false],[2028,false],[2027,true]]) {
  test(`구매한 책의 좋은 날 달력 · ${targetYear}년 ${oldCalendar?'이전':'신규'} 날짜 의미와 강제 색상`, async ({page,baseURL}) => {
    const {reader,html,errors,unexpected} = await openStoredBook(page,baseURL,320,true,2027,{targetYear,oldCalendar});
    const cal = reader.locator('#year-calendar');
    const grid = cal.locator('.book-cals');
    const leap = targetYear===2028;
    expect(html.includes('aria-label="1월 1일 ·')).toBe(!oldCalendar && !leap);
    await expect(reader.locator('#toc a[href="#year-calendar"]')).toContainText(targetYear+'년 '+(leap?366:365)+'일');
    await expect(grid.locator('.book-cal span')).toHaveCount(leap?366:365);
    await expect(grid.locator('.book-cal').nth(1).locator('span').last()).toHaveText(leap?'29':'28');
    await expect(grid.locator('a,button,[tabindex]')).toHaveCount(0);
    const names = await grid.evaluate(el=>Array.from(el.querySelectorAll('.book-cal span[class]'),cell =>
      cell.closest('.book-cal').querySelector('b').textContent+' '+cell.textContent+'일 · '+
      (cell.classList.contains('is-good')?'힘이 실리는 날':'쉬어 갈 날')));
    expect(names).toHaveLength(leap?118:113);
    for (const width of [320,1440]) for (const forcedColors of ['none','active']) {
      await page.setViewportSize({width,height:width===320?568:900});
      await page.emulateMedia({forcedColors});
      await reader.locator('#toc a[href="#year-calendar"]').press('Enter');
      await expect(cal).toBeFocused();
      const tree = await grid.ariaSnapshot();
      expect(Array.from(tree.matchAll(/img "([^"]+)"/g),m=>m[1])).toEqual(names);
      const result = await cal.evaluate(el=>{
        const style = selector=>el.ownerDocument.defaultView.getComputedStyle(el.querySelector(selector));
        const low = style('.book-cal .is-low');
        const light = rgb=>{
          const [r,g,b]=rgb.match(/\d+/g).slice(0,3).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
          return .2126*r+.7152*g+.0722*b;
        };
        const contrast = (light(low.backgroundColor)+.05)/(light(low.color)+.05);
        const cells = [...el.querySelectorAll('.book-cal span,.book-cal-key span,.book-cals')];
        const fits = cells.every(c=>c.scrollWidth<=c.clientWidth+1 && c.getBoundingClientRect().right<=el.ownerDocument.documentElement.clientWidth+1);
        const signs = ['.book-cal ','.book-cal-key '].every(s=>style(s+'.is-low').textDecorationLine.includes('underline') &&
          style(s+'.is-good').outlineStyle==='solid' && parseFloat(style(s+'.is-good').outlineWidth)>=1);
        return {contrast,fits,signs};
      });
      console.log('calendar',targetYear,oldCalendar,width,forcedColors,JSON.stringify(result));
      expect(result.fits && result.signs).toBe(true);
      if (forcedColors==='none') expect(result.contrast).toBeGreaterThanOrEqual(4.5);
      if (leap && process.env.FORTUNE_QA_SHOTS) await page.screenshot({path:`${process.env.FORTUNE_QA_SHOTS}/calendar-${width}-${forcedColors}.png`});
    }
    expect(await page.locator('[data-purchase-report]').getAttribute('srcdoc')).toBe(html);
    expect([...errors,...unexpected]).toEqual([]);
  });
}

test('구매한 책의 함께 읽기 표 · 저장 원문, 모바일 해석 폭, 큰 화면과 인쇄', async ({page,baseURL}) => {
  test.setTimeout(60000);
  const { reader,html,errors,unexpected } = await openStoredBook(page,baseURL,320,true);
  const table = reader.locator('.book-together');
  await expect(table.locator('tbody tr')).toHaveCount(12);
  const original = await page.evaluate(source => {
    const doc = new DOMParser().parseFromString(source,'text/html');
    return Array.from(doc.querySelectorAll('.book-together tbody tr'), r => [r.className,...Array.from(r.cells,c=>c.textContent)]);
  },html);
  for (const width of [320,360,390,412,768,1440]) {
    await page.setViewportSize({width,height:width===320?568:900});
    await reader.locator('#toc a[href="#tojeong-together"]').press('Enter');
    await expect(reader.locator('#tojeong-together')).toBeFocused();
    await page.evaluate(() => new Promise(done => window.requestAnimationFrame(() => window.requestAnimationFrame(done))));
    const result = await table.evaluate(el => {
      const doc = el.ownerDocument, win = doc.defaultView;
      const rect = el.getBoundingClientRect(), rows = Array.from(el.tBodies[0].rows);
      const bad = [], widths = [];
      for (const row of rows) {
        const cell = row.cells[3];
        const area = cell.getBoundingClientRect();
        widths.push(area.width);
        if (Array.from(row.cells).some(c=> c.scrollWidth > c.clientWidth+1)) bad.push('cell overflow');
        for (const text of cell.querySelectorAll('b,span')) {
          const range = doc.createRange();
          range.selectNodeContents(text);
          const lines = Array.from(range.getClientRects());
          if (lines.some(line => line.right>area.right+1 || line.left<area.left-1 || line.right>win.innerWidth+1)) bad.push('text outside');
          if (lines.length>3 && lines.slice(0,-1).some(line=>line.width<18)) bad.push('one letter');
        }
      }
      return { table:rect.width,height:rect.height, min:Math.min(...widths),bad:bad.length,
        data:rows.map(r=>[r.className,...Array.from(r.cells,c=>c.textContent)]),
        columns:Array.from(rows[0].cells,c=>Math.round(c.getBoundingClientRect().width)) };
    });
    const {data,...measure} = result;
    if (process.env.FORTUNE_QA_SHOTS) console.log('book-table',width,JSON.stringify(measure));
    expect(data).toEqual(original);
    expect.soft(result.bad).toBe(0);
    if (width<=412) {
      expect.soft(result.min).toBeGreaterThanOrEqual(result.table-4);
      expect.soft(result.height).toBeLessThan(5000);
    } else expect(result.columns.slice(0,3)).toEqual([64,92,104]);
    if ([320,1440].includes(width) && process.env.FORTUNE_QA_SHOTS) {
      await table.locator('tbody tr').first().evaluate(row=>row.scrollIntoView({block:'center'}));
      await page.screenshot({path:`${process.env.FORTUNE_QA_SHOTS}/table-${width}.png`});
    }
    await expect(table.getByRole('columnheader')).toHaveCount(4);
    await expect(table.getByRole('row')).toHaveCount(13);
  }
  await page.setViewportSize({width:320,height:568});
  await expect(table.getByRole('rowheader')).toHaveCount(12);
  await expect(table.getByRole('cell')).toHaveCount(36);
  expect(await table.evaluate(el => Array.from(el.tBodies[0].rows).every((row,i) =>
    row.cells[0].matches('th[scope=row]') && row.cells[0].textContent === (i+1)+'월' && Array.from(row.cells).every((cell,j) =>
      cell.headers.split(' ').includes(el.tHead.rows[0].cells[j].id) && (!j || cell.headers.split(' ').includes(row.cells[0].id)))))).toBe(true);
  await page.emulateMedia({media:'print'});
  await expect(table).toHaveCSS('display','table');
  await expect(table.locator('tbody tr').first()).toHaveCSS('display','table-row');
  await expect(reader.locator('.book-month-return:visible')).toHaveCount(0);
  expect([...errors,...unexpected]).toEqual([]);
});

for (const [width,family] of [[320,true],[390,false],[1440,true]]) test(`구매한 책의 월 복귀 · 양력과 음력, 목록과 목차 ${width}`, async ({page,baseURL})=>{
  test.setTimeout(60000);
  const {reader,html,errors,unexpected} = await openStoredBook(page,baseURL,width,family,family?2027:2026);
  const url = page.url();
  const visible = async target => expect.poll(()=>target.evaluate(el=>{
    const frame = el.ownerDocument.defaultView.frameElement;
    const f = frame.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x = f.left+r.left+r.width/2;
    return [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>frame.ownerDocument.elementFromPoint(x,f.top+y)===frame);
  })).toBe(true);
  await expect(reader.locator('.book-together')).toHaveCount(family?1:0);
  const toc = reader.locator('#toc');
  for (const [id,calendar,part] of [['solar','양력','year-months'],['lunar','음력','tojeong-months']]) {
    const nav = reader.locator('#'+part+' .book-jump');
    await reader.locator(`.book-nav a[href="#${part}"]`).press('Enter');
    for (const n of [12,1]) {
      const hash = `#${id}-month-${n}`;
      const link = nav.locator(`a[href="${hash}"]`);
      const card = reader.locator(hash);
      await link.press('Enter');
      await expect(card).toBeFocused();
      await visible(card.locator('h4').first());
      await page.keyboard.press('Tab');
      const buttons = card.locator('.book-month-return a');
      await expect(buttons).toHaveCount(2);
      await expect(buttons.first()).toBeFocused();
      await expect(buttons.first()).toHaveAccessibleName(new RegExp(calendar+'.*'+n+'월'));
      await visible(buttons.first());
      if (width===320 && n===12 && process.env.FORTUNE_QA_SHOTS) {
        await page.screenshot({path:`${process.env.FORTUNE_QA_SHOTS}/month-${id}.png`});
      }
      await page.keyboard.press('Enter');
      await expect(link).toBeFocused();
      await visible(link);
      await page.keyboard.press('Enter');
      await expect(card).toBeFocused();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(buttons.last()).toBeFocused();
      await visible(buttons.last());
      await page.keyboard.press('Enter');
      await expect(toc).toBeFocused();
      await visible(toc.locator('h2'));
      await expect(page).toHaveURL(url);
    }
  }
  expect(await page.locator('[data-purchase-report]').getAttribute('srcdoc')).toBe(html);
  await expect(page.locator('[data-purchase-download]')).toHaveAttribute('href',family?/members\/2\/pdf$/:/\/pdf$/);
  if (family) {
    await page.goBack();
    await expect(page.getByRole('link',{name:'풀이 보기 · 2번 가상봄'})).toBeFocused();
  }
  expect([...errors,...unexpected]).toEqual([]);
});

for (const width of [320,1440]) test(`구판 신년운세 · 세 풀이·목차와 PDF 보존 ${width}`, async ({page,baseURL}) => {
  const state = await openLibrary(page,baseURL,width,'',{productId:'bundle', status:'PAID', title:'구판 세 풀이',
    amount:990, canPay:false, ...(width===320?{targetYear:2027}:{legacyBundle:true})});
  const base = baseURL+'/api/commerce/orders/'+state.order.id;
  const reads = [];
  await page.route(base+'/report**',route=>{
    const productId = new URL(route.request().url()).searchParams.get('reading');
    reads.push(productId);
    const html = `<main class="download-report"><header>풀이 기준일 2026-11-16</header><p>보관 원문 ${productId} 72점</p></main>`;
    try { return route.fulfill({contentType:'text/html',body:presentStoredReport({productId,html})}); }
    catch { return route.fulfill({status:500,body:'error'}); }
  });
  const row = page.locator('.purchase-order');
  if (state.order.legacyBundle) {
    await expect(row).toContainText('신년운세 연도 확인 불가');
    await expect(row).not.toContainText(/3부|4부/);
  }
  await row.locator('a').press('Enter');
  const nav = page.getByRole('navigation',{name:'구매한 풀이 선택'});
  const frame = page.frameLocator('[data-purchase-report]');
  for (const [i,{id}] of LEGACY_BUNDLE_READINGS.entries()) {
    if (i) await nav.locator('a').nth(i).press('Enter');
    await expect(frame.locator('#reading-original')).toContainText(`보관 원문 ${id} 72점`);
    await expect(frame.locator('#reading-closing')).toHaveCount(1);
    await expect(frame.locator('.reading-toc a')).toHaveCount(2);
    await expect(nav.locator('a')).toHaveCount(3);
    await expect(nav.locator('a').nth(i)).toHaveAttribute('aria-current','page');
    await expect(nav).not.toContainText('undefined');
    const terms = page.locator('#order-credit-terms');
    await expect(terms).toContainText('토정비결 연도 확인 불가');
    await expect(terms).toContainText(width===320?'신년운세 2027년':'신년운세 연도 확인 불가');
    await expect(terms).not.toContainText(/3부|4부/);
    await expect(page.locator('[data-purchase-download]')).toBeVisible();
    expect(await page.locator('[data-purchase-download]').evaluate(el=>el.href)).toBe(base+'/pdf');
  }
  expect(reads).toEqual(LEGACY_BUNDLE_READINGS.map(item=>item.id));
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test('가족 파일 수명 · 4초 이후 오류와 재시도, 반복 첨부 뒤 프레임 정리', async ({page,baseURL}) => {
  const state = await openLibrary(page,baseURL,320,'',{productId:'bundle', status:'PAID', canPay:false,
    credits:true, quantity:2, members:[{index:1,name:'가상별'}], used:1, remaining:1, amount:1980});
  await page.locator('.purchase-order a').press('Enter');
  const all = page.locator('[data-credit-zip]');
  const draft = page.locator('#r-name');
  const frames = page.locator('iframe[title="선택권 파일 다운로드"]');
  await draft.fill('작성중');
  let releaseError, calls = 0;
  const holdError = new Promise(resolve => { releaseError = resolve; });
  const size = 8 * 1024 * 1024;
  await page.route(baseURL + '/api/commerce/orders/' + state.order.id + '/pdf-zip', async route => {
    if (++calls === 1) {
      await holdError;
      return route.fulfill({status:502,contentType:'text/html',body:'gateway'});
    }
    return route.fulfill({headers:{'Content-Disposition':'attachment; filename="mock.zip"'},
      contentType:'application/zip',body:Buffer.alloc(size)});
  });
  try {
    await all.press('Enter');
    await expect(all).toHaveAttribute('aria-disabled','true');
    await page.keyboard.press('Enter');
    await expect(all).not.toHaveAttribute('aria-disabled',{timeout:7000});
    await expect(frames).toHaveCount(1);
    expect(calls).toBe(1);
  } finally { releaseError(); }
  await expect(all).toHaveAccessibleDescription(/ZIP 파일을 받지 못했어요/);
  await expect(frames).toHaveCount(0);
  for (let count = 2; count <= 3; count++) {
    const download = page.waitForEvent('download',{timeout:8000});
    await page.keyboard.press('Enter');
    const file = await download;
    await expect(frames).toHaveCount(0);
    let bytes = 0;
    for await (const chunk of await file.createReadStream()) bytes += chunk.length;
    expect(bytes).toBe(size);
    expect(calls).toBe(count);
    await expect(all).toBeFocused();
    await expect(draft).toHaveValue('작성중');
    await expect(all).not.toHaveAttribute('aria-disabled',{timeout:7000});
  }
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

for (const width of [320,1440]) test(`가족 파일 복구 · 동명 PDF·전체와 신규 ZIP, 초안 및 초점 ${width}`, async ({page,baseURL})=>{
  test.setTimeout(60000);
  const members = ['가상별','가상별','가상달'].map((name,i)=>({index:i+1,name}));
  const state=await openLibrary(page,baseURL,width,'',{productId:'bundle',status:'PAID',canPay:false,credits:true,
    title:'가상 가족',members,remaining:1,quantity:4,used:3,amount:3960});
  await page.setViewportSize({width,height:width===320?568:900});
  const base=baseURL+'/api/commerce/orders/'+state.order.id;
  const calls=[],files=[];
  let failure,release,hold,registrations=0;
  page.on('download',item=>files.push(item.suggestedFilename()));
  const download=async route=>{
    const req=route.request();
    const url=req.url().slice(base.length);
    calls.push([req.method(),url]);
    if (hold) await hold;
    if (failure) return route.fulfill({status:failure,contentType:'text/html',
      body:failure===404?'<h1>PDF를 만들지 못했습니다</h1>':'<h1>Bad Gateway</h1>'});
    const pdf=url.endsWith('/pdf');
    return route.fulfill({headers:{'Content-Disposition':`attachment; filename="mock.${pdf?'pdf':'zip'}"`},
      contentType:pdf?'application/pdf':'application/zip',body:pdf?'%PDF-fake':'PK-fake'});
  };
  await page.route(base+'/members/*/pdf',download);
  await page.route(base+'/pdf-zip*',download);
  await page.route(base+'/members',route=>{
    registrations++;
    return route.fulfill({json:{added:[{index:4,name:'가상꽃'}],remaining:0,quantity:4}});
  });
  await page.locator('.purchase-order a').press('Enter');
  const initial=page.url();
  const name=page.locator('#r-name');
  await name.fill('작성중초안');
  await page.locator('#r-y').fill('1993');
  const pdf=page.getByRole('link',{name:'PDF 다운로드 · 2번 가상별'});
  const all=page.locator('[data-credit-zip]');
  const message=page.locator('.credit-download-message.form-error');
  const checkDraft=async ()=>{
    expect(page.url()).toBe(initial);
    await expect(name).toHaveValue('작성중초안');
    await expect(page.locator('#r-y')).toHaveValue('1993');
    await expect(page.locator('[data-credits-remaining]')).toHaveText('1');
    await expect(page.locator('[data-credit-members] li')).toHaveCount(3);
    expect(await page.evaluate(()=>[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join(' '))).not.toContain('작성중초안');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  };
  const receive=async(link,file)=>{
    const pending=page.waitForEvent('download',{timeout:8000});
    await link.press('Enter');
    expect((await pending).suggestedFilename()).toBe(file);
    await expect(message).toHaveCount(0);
    await expect(page.locator('iframe[title="선택권 파일 다운로드"]')).toHaveCount(0);
  };
  for (const [link,path,file] of [[pdf,'/members/2/pdf','mock.pdf'],[all,'/pdf-zip','mock.zip']]){
    failure=404;
    const before=calls.length;
    hold=new Promise(resolve=>{release=resolve;});
    try {
      await link.press('Enter');
      await expect.poll(()=>calls.length).toBe(before+1);
      await page.keyboard.press('Enter');
      await expect(link).toHaveAttribute('aria-disabled','true');
    } finally { release(); hold=null; }
    await expect(link).toHaveAccessibleDescription(/받지 못했어요/);
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport();
    await expect(message).toBeInViewport();
    await checkDraft();
    failure=502;
    await link.press('Enter');
    await expect(link).toHaveAccessibleDescription(/다시 시도/);
    await checkDraft();
    failure=null;
    await receive(link,file);
    await checkDraft();
    expect(calls.slice(before)).toEqual(Array(3).fill(['GET',path]));
  }
  failure=404;
  await page.locator('#credit-file').setInputFiles({name:'가상.csv',mimeType:'text/csv',
    buffer:Buffer.from('이름,생년월일,양력/음력,윤달,성별,태어난 시각\n가상꽃,1993-06-07,양력,,여,모름')});
  await page.locator('[data-consent=file] input').check();
  await page.locator('[data-credit-upload]').press('Enter');
  const batch=page.locator('[data-credit-batch-zip]');
  await expect(batch).toHaveAccessibleDescription(/ZIP 파일을 받지 못했어요/);
  await expect(batch).toBeFocused();
  failure=502;
  await batch.press('Enter');
  await expect(batch).toHaveAccessibleDescription(/ZIP 파일을 받지 못했어요/);
  await expect(batch).toBeFocused();
  failure=null;
  await receive(batch,'mock.zip');
  expect(calls.slice(-3)).toEqual(Array(3).fill(['GET','/pdf-zip?from=4&to=4']));
  expect(registrations).toBe(1);
  expect(files).toEqual(['mock.pdf','mock.zip','mock.zip']);
  await page.goBack();
  await expect(page).toHaveURL('/shop/orders/');
  await page.locator('.purchase-order a').press('Enter');
  await expect(pdf).toBeVisible();
  await expect(pdf).not.toBeFocused();
  await expect(message).toHaveCount(0);
  await expect(name).toHaveValue('');
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

for (const width of [320, 1440]) test(`두 탭 가족 명단 등록 · 같은 순번과 오래된 명단 차단 ${width}`, async ({page, context, baseURL}) => {
  const other = await context.newPage();
  const targets = [page, other];
  const states = [];
  const order = { status:'PAID', canPay:false, productId:'bundle', credits:true, members:[], quantity:5, remaining:5, amount:4950 };
  const attempts = [];
  let release;
  const pending = new Promise(done => { release = done; });
  for (const tab of targets) {
    const state = await openLibrary(tab, baseURL, width, '', order);
    states.push(state);
    const base = baseURL + '/api/commerce/orders/' + state.order.id;
    await tab.route(base, route => route.fulfill({ json:{ ...state.order, ...order } }));
    await tab.route(base + '/members', async route => {
      const body = route.request().postDataJSON();
      attempts.push(body.firstIndex);
      if (attempts.length === 1) await pending;
      if (body.firstIndex !== order.members.length + 1) return route.fulfill({status:409,json:{}});
      const added = [{name:body.people[0].name, index:body.firstIndex}];
      order.members.push(...added);
      order.remaining--;
      return route.fulfill({json:{added,remaining:order.remaining,quantity:5}});
    });
    await tab.route(base + '/pdf-zip*', route => route.fulfill({headers:{'Content-Disposition':'attachment; filename="mock.zip"'},body:'mock'}));
    await tab.locator('.purchase-order a').press('Enter');
    const file = tab.locator('#credit-file');
    await expect(file).toBeVisible();
    await file.setInputFiles({name:'가상.csv',mimeType:'text/csv',buffer:Buffer.from('가상별,1993-06-07,양력,,여,모름')});
    await tab.locator('[data-consent=file] input').check();
  }
  const upload = tab => tab.locator('[data-credit-upload]');
  try {
    await upload(page).press('Enter');
    await expect.poll(()=>attempts.length).toBe(1);
    await expect(upload(page)).toBeDisabled();
    await upload(other).press('Enter');
    await expect(other.locator('[data-credits-remaining]')).toHaveText('4');
  } finally { release(); }
  await expect(page.locator('#credit-file-error')).toBeFocused();
  await expect(page.locator('[data-credits-remaining]')).toHaveText('4');
  await expect(upload(page)).toBeDisabled();
  expect(order.members).toHaveLength(1);
  expect(attempts).toEqual([1,1]);
  await page.locator('[data-consent=file] input').check();
  order.members.push({name:'가상솔',index:2});
  order.remaining--;
  await upload(page).press('Enter');
  await expect(page.locator('[data-credits-remaining]')).toHaveText('3');
  await expect(upload(page)).toBeDisabled();
  expect(attempts).toEqual([1,1]);
  for (const state of states) {
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  }
});

for (const [width,height] of [[320,568], [390,844], [1440,900]]) test(`잔여 선택권 등록 복귀와 키보드 가림 · ${width}`, async ({page, baseURL}) => {
  const members = Array.from({ length:19 }, (_, i) => ({ index:i+1, name:'가상봄' }));
  const { order, errors, unexpected } = await openLibrary(page, baseURL, width, '', {
    productId:'bundle', title:'내 운세책 · 20명', credits:true, members, quantity:20, remaining:1,
    status:'PAID', canPay:false, amount:15840, targetYear:2027, tojeongYear:2026,
  });
  await page.setViewportSize({ width, height });
  await page.locator('.purchase-order a').press('Enter');
  const start = page.locator('#credit-form > h2');
  await expect(start).toBeVisible();
  await expect(start).not.toBeFocused();
  await page.getByRole('link', { name:'풀이 보기 · 19번 가상봄' }).press('Enter');
  await page.locator('.credit-member-bar a').press('Enter');
  await expect(page).toHaveURL('/shop/result/?orderId=' + order.id);
  await expect(start).toBeFocused();
  await expect(start).toHaveAccessibleDescription(/등록하면 선택권 1개/);
  const checked = async () => page.evaluate(async () => {
    await new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
    const el = document.activeElement;
    if (!el.closest('[data-credit-actions]')) return null;
    const box = el.closest('label') || el;
    const rect = box.getBoundingClientRect();
    const spots = Array.from(box.getClientRects()).flatMap(r => [r.top+2, r.top+r.height/2, r.bottom-2]
      .map(y => document.elementFromPoint(r.left+r.width/2, y)));
    const key = el.id || el.name || (el.matches('input') && el.closest('[data-consent]')?.dataset.consent) ||
      (el.matches('[data-credit-upload]') ? 'upload' : el.matches('[data-credit-submit]') ? 'submit' : el.textContent.trim());
    return { key, top:rect.top, bottom:rect.bottom, hits:spots.every(point => box.contains(point)) };
  });
  const check = data => {
    expect.soft(data.hits && data.top >= 4 && data.bottom <= height - 4, JSON.stringify(data)).toBe(true);
  };
  check(await checked());
  const file = page.locator('#credit-file');
  for (const key of ['Tab', 'Shift+Tab']) {
    const seen = new Set();
    for (let i=0; i<42; i++) {
      await page.keyboard.press(key);
      const current = await checked();
      if (key === 'Tab' && !i) expect(current?.key).toBe('r-cal');
      expect(current).not.toBeNull();
      seen.add(current.key);
      check(current);
      if (current.key === 'credit-file' && key === 'Tab') {
        await file.setInputFiles({ name:'가상.csv', mimeType:'text/csv', buffer:Buffer.from(
          '이름,생년월일,양력/음력,윤달,성별,태어난 시각\n가상여름,1993-06-07,양력,,여,모름') });
        await expect(page.locator('[data-consent=file] input')).toBeEnabled();
      }
      if (current.key === 'file' && key === 'Tab') {
        await page.keyboard.press('Space');
        await expect(page.locator('[data-credit-upload]')).toBeEnabled();
      }
      if (current.key === (key === 'Tab' ? 'upload' : 'r-cal')) break;
    }
    const required = ['r-cal','r-y','r-m','r-d','r-gender','r-tmode','r-time','r-notime','r-name','person','submit','credit-file','file'];
    if (key === 'Tab') required.push('upload');
    expect([...seen]).toEqual(expect.arrayContaining(required));
  }
  await page.locator('[data-credit-submit]').press('Enter');
  await expect(page.locator('#r-name')).toBeFocused();
  await expect(page.locator('#credit-input-error')).toBeInViewport();
  check(await checked());
  expect([...errors,...unexpected]).toEqual([]);
});

for (const width of [320, 1440]) test(`가족 입력 오류 전환과 설명 복구 ${width}`, async ({page, baseURL}) => {
  const state = await openLibrary(page, baseURL, width, '', {
    productId:'bundle', credits:true, status:'PAID', canPay:false, quantity:5, members:[], remaining:5, amount:4950,
  });
  await page.setViewportSize({width, height:width === 320 ? 568 : 900});
  await page.locator('.purchase-order a').press('Enter');
  await expect(page.locator('[data-bundle-credits]')).toBeVisible();
  const form = page.locator('#credit-form');
  const submit = form.locator('[data-credit-submit]');
  const name = form.locator('#r-name'), year = form.locator('#r-y');
  const desc = await name.getAttribute('aria-describedby');
  const error = form.locator('#credit-input-error');
  await name.fill('가상별');
  await submit.press('Enter');
  await expect(year).toBeFocused();
  await expect(year).toHaveAttribute('aria-invalid','true');
  await name.fill('');
  await submit.press('Enter');
  await expect.soft(error).toHaveCount(1, {timeout:900});
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-describedby', desc+' credit-input-error');
  await expect.soft(year).not.toHaveAttribute('aria-invalid','true',{timeout:900});
  await name.fill('가상별');
  await expect(name).toHaveAttribute('aria-describedby',desc);
  await submit.press('Enter');
  await form.locator('#r-m').selectOption('6');
  await expect.soft(error).toHaveCount(0,{timeout:900});
  await year.fill('1993');
  await form.locator('#r-d').selectOption('7');
  await submit.press('Enter');
  const gender = form.locator('[name=r-gender]');
  await expect(gender.first()).toBeFocused();
  await expect(error).toContainText('성별');
  await expect(error).toBeInViewport();
  await gender.last().check();
  await expect.soft(error).toHaveCount(0,{timeout:900});
  await expect.soft(form.locator('[aria-invalid=true],[aria-describedby~="credit-input-error"]')).toHaveCount(0,{timeout:900});
  await submit.press('Enter');
  await expect(form.locator('[data-consent=person] input')).toBeFocused();
  await expect(form.locator('#credit-person-error')).toContainText('동의');
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

for (const width of [320, 1440]) for (const kind of ['file', 'person']) {
  test(`가족 등록 복구 · ${width} ${kind} · 응답 유실과 최신 잔여, 의도한 동명이인`, async ({ page, baseURL }) => {
    const state = await openLibrary(page, baseURL, width, '', {
      productId: 'bundle', title: '내 운세책 · 5명', status:'PAID', canPay:false, targetYear:2027,
      amount:4950, credits:true, quantity:5, remaining:4, members:[{index:1, name:'가상별'}],
    });
    const { order } = state;
    const path = baseURL + '/api/commerce/orders/' + order.id;
    const posts = [];
    const add = name => { order.members.push({ name, index: order.members.length + 1 }); order.remaining--; };
    await page.route(path + '/members', async route => {
      const body = route.request().postDataJSON();
      posts.push(body);
      if (posts.length === 1) {
        add('가상별');
        state.failed = 'orders/' + order.id;
        return route.abort();
      }
      if (posts.length === 2) return route.abort();
      if (posts.length === 3) {
        add('가상별'); add('가상구름');
        return route.fulfill({ status:409, json:{message:'internal race'} });
      }
      if (posts.length === 4) return route.fulfill({ status:502, contentType:'text/html', body:'<main>internal outage</main>' });
      add(body.people[0].name);
      return route.fulfill({json:{ added:order.members.slice(-1), remaining:order.remaining, quantity:5 }});
    });
    await page.route(path + '/pdf-zip*', route => route.fulfill({
      headers:{'Content-Disposition':'attachment; filename="mock.zip"'}, body:'mock',
    }));
    await page.setViewportSize({width, height: width === 320 ? 568 : 900});
    await page.locator('.purchase-order a').press('Enter');
    await expect(page.locator('[data-bundle-credits]')).toBeVisible();
    await expect(page.locator('[data-credits-remaining]')).toHaveText('4');
    const section = page.locator(`[data-consent=${kind}]`);
    const consent = section.getByRole('checkbox');
    const refresh = section.locator('[data-credit-refresh]');
    const alert = section.getByRole('alert');
    const single = kind === 'person';
    const button = page.locator(single ? '[data-credit-submit]' : '[data-credit-upload]');
    const file = async count => {
      await page.locator('#credit-file').setInputFiles({ name:'가상.csv', mimeType:'text/csv', buffer:Buffer.from(
        ['이름,생년월일,양력/음력,윤달,성별,태어난 시각','가상별,1993-06-07,양력,,여,모름','가상솔,1992-06-07,양력,,여,모름'].slice(0,count+1).join('\n')) });
      await expect(page.locator('[data-credit-file-status]')).toContainText(`등록할 사람 ${count}명`);
    };
    if (single) {
      await button.press('Enter');
      await expect(page.locator('#r-name')).toBeFocused();
      await expect(page.locator('#credit-input-error')).toBeInViewport();
      await page.locator('#r-name').fill('가상별');
      await page.locator('#r-y').fill('1993');
      await page.locator('#r-m').selectOption('6');
      await page.locator('#r-d').selectOption('7');
      await page.locator('[name=r-gender][value=F]').check();
      await page.locator('#r-notime').check();
      await button.press('Enter');
      await expect(consent).toBeFocused();
      await consent.check();
      await page.locator('#r-y').fill('1992');
      await expect(consent).not.toBeChecked();
    } else {
      await file(1);
      await expect(button).toBeDisabled();
    }
    await expect(section).toContainText('서버');
    await expect(section).toContainText('수정할 수 없어요');
    await expect(section).toContainText('공용 기기');
    await expect(section.locator('a')).toHaveAttribute('href','/privacy/#fortune-purchase');
    expect(posts).toHaveLength(0);
    const submit = async () => {
      await consent.check();
      await button.press('Enter');
    };
    const verify = async (text, remaining) => {
      await expect(alert).toContainText(text);
      await expect(alert).toBeFocused();
      await expect(alert).toBeInViewport({ ratio:1 });
      await expect(consent).not.toBeChecked();
      await expect(page.locator('[data-credits-remaining]')).toHaveText(String(remaining));
      await expect(page.locator('main')).not.toContainText(/internal|Failed to fetch|Unexpected token/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    };
    await submit();
    await expect(refresh).toBeVisible();
    await expect(button).toBeDisabled();
    await expect(page.locator('[data-credit-submit]')).toBeDisabled();
    expect(posts).toHaveLength(1);
    state.failed = '';
    await refresh.press('Enter');
    await verify('2번부터 1명',3);
    await button.evaluate(el => el.click());
    expect(posts).toHaveLength(1);
    await submit();
    await verify('새로 등록된 사람이 없습니다',3);
    expect(posts).toHaveLength(2);
    if (!single) await file(2);
    await submit();
    await verify('3번부터 2명',1);
    const list = page.locator('[data-credit-members]');
    for (const i of [1,2,3]) {
      const read = list.getByRole('link',{name:`풀이 보기 · ${i}번 가상별`,exact:true});
      await read.focus();
      await expect(read).toHaveAttribute('href',`?orderId=${order.id}&member=${i}`);
      await page.keyboard.press('Tab');
      await expect(list.getByRole('link',{name:`PDF 다운로드 · ${i}번 가상별`,exact:true})).toBeFocused();
    }
    if (!single) {
      await expect(page.locator('[data-credit-file-status]')).toContainText('남은 선택권 1개');
      await expect(button).toBeDisabled();
      await file(1);
    }
    await submit();
    await verify('새로 등록된 사람이 없습니다',1);
    await submit();
    if (single) await expect(page).toHaveURL(/member=5$/);
    else await expect(page.locator('[data-credits-remaining]')).toHaveText('0');
    expect(posts.map(body=>body.firstIndex)).toEqual([2,3,3,5,5]);
    expect(posts.every(body=>body.privacyConsent===true)).toBe(true);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

for (const [width,height] of [[320,568],[390,844],[1440,900]]) test(`명단 시진 · 해시와 자시 선택, 평달·윤달과 동의 초기화 ${width}`, async ({page,baseURL}) => {
  const state = await openLibrary(page,baseURL,width,'',{
    productId:'bundle',status:'PAID',credits:true,quantity:20,remaining:20,members:[],
    amount:15840,canPay:false,targetYear:2027,tojeongYear:2026,
  });
  await page.setViewportSize({width,height});
  await page.locator('.purchase-order a').press('Enter');
  const file = page.locator('#credit-file');
  const preview = page.locator('[data-credit-preview]');
  const rows = preview.locator('li');
  const errors = page.locator('[data-credit-file-errors]');
  const confirm = page.locator('[data-credit-duplicates] input');
  const consent = page.locator('[data-consent=file] input');
  const upload = page.locator('[data-credit-upload]');
  await expect(file).toBeVisible();
  const csv = text => file.setInputFiles({name:'명단.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
  const excel = data => file.setInputFiles({name:'명단.xlsx',
    mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(data.xlsx)});
  const fits = () => expect(page.evaluate(() => ['[data-credit-preview]','[data-credit-file-errors]','html'].every(selector => {
    const el = document.querySelector(selector);
    return el.scrollWidth <= el.clientWidth + 1;
  }))).resolves.toBe(true);
  await csv(timedRoster(['묘시','진시']).csv);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('묘시 · 05:30~07:30');
  await expect(rows.last()).toContainText('진시 · 07:30~09:30');
  await consent.press('Space');
  await expect(upload).toBeEnabled();
  await csv(timedRoster(['해시'],5,'1988-07-01').csv);
  await expect(errors).toContainText(/2행 .*이른 해시.*00:00~00:30.*전날 일주.*늦은 해시.*22:30~24:00/);
  await expect(errors).not.toContainText('자시');
  await expect(consent).not.toBeChecked();
  await expect(upload).toBeDisabled();
  await fits();
  await excel(timedRoster(['이른 해시','늦은 해시','모름'],6,'1988-07-01'));
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('이른 해시 · 00:00~00:30 (전날 일주)');
  await expect(rows.nth(1)).toContainText('늦은 해시 · 22:30~24:00');
  await expect(rows.last()).toContainText('시간 모름');
  await expect(confirm).toBeHidden();
  expect(await rows.evaluateAll(items => items.map(li => li.value))).toEqual([2,3,4]);
  await fits();
  await excel(timedRoster(['이른 자시','늦은 자시','이른 자시']));
  await expect(rows.first()).toContainText('이른 자시 · 00:00~01:30');
  await expect(rows.nth(1)).toContainText('늦은 자시 · 23:30~24:00 (다음 날 일주)');
  await expect(page.locator('#credit-duplicate-lines')).toContainText('2행, 4행');
  await expect(consent).toBeDisabled();
  await confirm.press('Space');
  await consent.press('Space');
  await expect(upload).toBeEnabled();
  await csv(timedRoster(['묘시','묘시'],6,'2023-02-01').csv.replaceAll('양력,,','음력,,'));
  const choices = page.locator('[data-credit-months] select');
  await expect(choices).toHaveCount(2);
  await expect(consent).not.toBeChecked();
  await choices.first().selectOption('false');
  await choices.last().selectOption('false');
  await expect(confirm).not.toBeChecked();
  await confirm.press('Space');
  await consent.press('Space');
  await expect(upload).toBeEnabled();
  await choices.last().selectOption('true');
  await expect(consent).not.toBeChecked();
  await expect(confirm).toBeHidden();
  await expect(upload).toBeDisabled();
  await expect(rows.first()).toContainText(/음력 평달.*묘시 · 05:30~07:30/);
  await expect(rows.last()).toContainText(/음력 윤달.*묘시 · 05:30~07:30/);
  await fits();
  expect([...state.errors,...state.unexpected]).toEqual([]);
});

for (const [width,height] of [[320,568],[390,844],[1440,900]]) test(`엑셀 숫자 시각 · 자정 전 혼합 셀과 중복 확인 ${width}`, async ({page,baseURL}) => {
  const state = await openLibrary(page,baseURL,width,'',{
    status:'PAID', canPay:false, productId:'bundle', credits:true, members:[], quantity:20,
    remaining:20, amount:15840, title:'내 운세책 · 20명', targetYear:2027, tojeongYear:2026,
  });
  await page.setViewportSize({width,height});
  await page.locator('.purchase-order a').press('Enter');
  const file = page.locator('#credit-file');
  const upload = page.locator('[data-credit-upload]');
  const notice = page.locator('[data-credit-duplicates]');
  const confirm = notice.getByRole('checkbox');
  const consent = page.locator('[data-consent=file] input');
  const rows = page.locator('[data-credit-preview] li');
  const pick = async (times,cols) => file.setInputFiles({
    name:'가상.xlsx', mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer:Buffer.from(timedRoster(times,cols).xlsx),
  });
  await expect(file).toBeVisible();
  for (const [clock,seconds,cols] of [['23:59:59',86399,5],['01:29:45',5385,6],['14:30:00',52200,5]]) {
    await pick([clock,seconds/86400],cols);
    const hhmm = clock.slice(0,5);
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText(hhmm);
    await expect(rows.last()).toContainText(hhmm);
    await expect(notice).toContainText('2행, 3행');
    await expect(confirm).not.toBeChecked();
    await expect(consent).toBeDisabled();
    await expect(upload).toBeDisabled();
    await confirm.press('Space');
    await expect(consent).not.toBeChecked();
    await expect(upload).toBeDisabled();
    await consent.press('Space');
    await expect(upload).toBeEnabled();
    await expect(upload).toContainText('선택권 2개 사용');
  }
  await pick(['23:59:59',0],6);
  await expect(rows.last()).toContainText('00:00');
  await expect(notice).toBeHidden();
  await expect(consent).not.toBeChecked();
  await pick([1],5);
  await expect(page.locator('[data-credit-file-errors]')).toContainText(/2행 .*HH:MM/);
  await expect(upload).toBeDisabled();
  expect([...state.errors,...state.unexpected]).toEqual([]);
});

test('가족 주문 · 중복 명단은 원본 행과 차감 수를 확인한 뒤에만 등록한다', async ({ page, baseURL }) => {
  test.setTimeout(75000);
  const state = await openLibrary(page, baseURL, 320, '', {
    status: 'PAID', canPay: false, productId: 'bundle', credits: true, members: [], quantity: 20, remaining: 20,
    amount: 15840, title: '내 운세책 · 20명', targetYear: 2027,
  });
  const base = baseURL + '/api/commerce/orders/' + state.order.id;
  const posts = [];
  await page.route(base + '/members', route => {
    const { people } = route.request().postDataJSON();
    posts.push(people);
    return route.fulfill({ json: { added: people.map((p, i) => ({ name: p.name, index: i + 1 })), remaining: 20 - people.length } });
  });
  await page.route(base + '/pdf-zip*', route => route.fulfill({
    headers: { 'Content-Disposition': 'attachment; filename="mock.zip"' }, body: 'mock',
  }));
  await page.locator('.purchase-order a').click();
  const file = page.locator('#credit-file');
  await expect(file).toBeVisible();
  const upload = page.locator('[data-credit-upload]');
  const notice = page.locator('[data-credit-duplicates]');
  const confirm = notice.getByRole('checkbox');
  const agree = page.locator('[data-consent=file] input');
  const line = '가상하늘,1993-06-07,양력,,여,모름';
  const moon = '가상달,2023-02-01,음력,,여,모름';
  const setRows = async rows => {
    await file.setInputFiles({ name: '명단.csv', mimeType: 'text/csv', buffer: Buffer.from([
      '이름,생년월일,양력/음력,윤달,성별,태어난 시각', ...rows,
    ].join('\n')) });
    await expect(page.locator('[data-credit-file-status]')).toContainText('등록할 사람');
  };
  await setRows([line, line]);
  await upload.scrollIntoViewIfNeeded();
  await checkScreen(page, 'family', 'duplicates');
  await expect(upload).toBeDisabled();
  await expect(notice).toContainText('2행, 3행');
  await expect(notice).toContainText('선택권 2개');
  await upload.dispatchEvent('click');
  await confirm.press('Space');
  await expect(upload).toBeDisabled();
  await agree.check();
  await expect(upload).toBeEnabled();
  await setRows([line, line, '예시) 김하늘,1990-05-17,양력,,여,14:30', moon]);
  const choice = page.locator('[data-credit-months] select');
  await expect(choice).toBeVisible();
  await expect(confirm).not.toBeChecked();
  await expect(upload).toBeDisabled();
  await choice.selectOption('false');
  await confirm.check();
  await agree.check();
  await expect(upload).toBeEnabled();
  await choice.selectOption('true');
  await expect(agree).not.toBeChecked();
  await expect(confirm).not.toBeChecked();
  await expect(upload).toBeDisabled();
  await setRows([line, line, line.replace('06-07', '02-29')]);
  await expect(page.locator('[data-credit-file-errors]')).toContainText('4행');
  await expect(upload).toBeDisabled();
  await setRows(Array(21).fill(line));
  await expect(page.locator('[data-credit-file-errors]')).toContainText('1명 많습니다');
  await expect(upload).toBeDisabled();
  await setRows([line, line.replace('06-07', '06-08'), line.replace('하늘', '구름')]);
  await expect(notice).toBeHidden();
  await agree.check();
  await expect(upload).toBeEnabled();
  await setRows([line, '', line.replace('여,모름', 'F,미상')]);
  await expect(notice).toContainText('2행, 4행');
  expect(await page.locator('[data-credit-preview] li').evaluateAll(rows => rows.map(row => row.value))).toEqual([2, 4]);
  await expect(confirm).not.toBeChecked();
  await expect(upload).toBeDisabled();
  expect(posts).toHaveLength(0);
  await confirm.check();
  await agree.check();
  const download = page.waitForEvent('download');
  await upload.click();
  await download;
  expect(posts).toHaveLength(1);
  expect(posts[0]).toHaveLength(2);
  expect(posts[0][0]).toEqual(posts[0][1]);
  await expect(page.locator('[data-credits-remaining]')).toHaveText('18');
  await expect(notice).toBeHidden();
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('구매한 PDF · 전권의 나머지 제목과 권수, 본문 조회 실패 시 비노출', async ({ page, baseURL }) => {
  const product = fortuneProduct(bundleId(editionIds));
  const state = await openLibrary(page, baseURL, 320, '', {
    status: 'PAID', canPay: false, targetYear: 2027, productId: product.id, amount: product.price, title: product.name,
  });
  const url = '/shop/result/?orderId=' + state.order.id + '&reading=career';
  state.failed = 'orders/' + state.order.id + '/report';
  await page.goto(url);
  await expect(page.locator('[data-purchase-error]')).toContainText('본문을 불러오지 못했어요');
  await expect(page.locator('[data-purchase-error]')).not.toContainText('목 조회 오류');
  await expect(page.locator('[data-purchase-download]')).toBeHidden();
  await expect(page.locator('.q-download')).toHaveCount(0);
  state.failed = '';
  await page.getByRole('button', { name: '본문 다시 불러오기' }).press('Enter');
  const group = page.locator('.q-download');
  const summary = group.locator('summary');
  await expect(summary).toBeVisible();
  await checkScreen(page, 'pdf', 'all');
  await expect(group).toContainText('지금 읽는 책');
  await expect(summary).toContainText(`다른 책 ${editionIds.length}권`);
  await expect(summary).not.toContainText('직장운');
  const others = ['운세책', ...editionIds.filter(id => id !== 'career').map(id => fortuneProduct(id).name.replace(' 강화판', ''))];
  for (const name of others) await expect(summary).toContainText(name);
  await summary.press('Enter');
  await page.keyboard.press('Tab');
  await expect(group.locator('details a').first()).toBeFocused();
  await expect(group.locator('details a')).toHaveText(others.map(name => name + ' PDF 받기'));
  await checkScreen(page, 'pdf', 'expanded');
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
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
  await expect(page.locator('[data-edition-extra]:visible')).toHaveCount(1);
  await page.locator('[data-more-editions] summary').press('Enter');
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
  await expect(page.locator('[data-purchase-download]')).toHaveText('연애운 PDF 받기');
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

test('모바일 띠 궁합과 수량, 결과 공유에서 나란히 쓰는 조작의 위치를 유지한다', async ({ page, baseURL }) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width: 320, height: 640 });
  const errors = await openQuestionSite(page, baseURL, '/tti/compatibility/', sandbox);
  const summary = page.locator('#tti-rat').getByText('쥐띠와 열두 띠의 관계 풀이', { exact: true });
  await summary.press('Enter');
  await expect(page.locator('#tti-rat tbody tr')).toHaveCount(12);
  await expect(page.locator('#tti-rat tbody tr').last()).toBeVisible();
  await summary.press('Enter');
  await expect(page.locator('#tti-rat tbody tr').first()).toBeHidden();
  await page.goto('/shop/bundle/#family');
  const input = page.locator('#purchase-quantity');
  await input.fill('19');
  await page.locator('[data-quantity-increase]').press('Enter');
  await expect(input).toHaveValue('20');
  await expect(page.locator('#purchase-quantity-total')).toContainText('15,840');
  const centers = await page.locator('.purchase-quantity > *').evaluateAll(nodes => nodes.map(el => {
    const box = el.getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  }));
  expect(centers).toHaveLength(3);
  expect(Math.abs((centers[0][0] + centers[2][0]) / 2 - centers[1][0])).toBeLessThan(1);
  expect(centers[0][1]).toBe(centers[1][1]);
  expect(centers[1][1]).toBe(centers[2][1]);

  await page.goto('/manseryeok/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await fillDaily(page, '가상봄');
  await page.locator('#tool-form [type=submit]').press('Enter');
  const bar = page.locator('.result-share');
  await expect(bar).toBeVisible();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    // 결과로 자동 스크롤하는 도중에도 같은 프레임 안에서 두 위치를 비교한다.
    const [copy, image] = await bar.evaluate(el => ['copy', 'image'].map(key =>
      el.querySelector(`[data-share="${key}"]`).getBoundingClientRect().toJSON()));
    expect(image.y).toBe(copy.y);
    expect(image.height).toBe(copy.height);
    expect(Math.abs(image.width - copy.width)).toBeLessThan(1);
    expect(image.x).toBeGreaterThan(copy.x + copy.width);
    expect(await bar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const width of [320, 1440]) test(`관심 분야 견본과 합계, 기보유 주문의 확인과 단품 복구 ${width}`, async ({page,baseURL}) => {
  const sandbox = sandboxConfig();
  await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
  const errors = await openQuestionSite(page,baseURL,'/shop/bundle/?extra=move#report-start',sandbox);
  const attempts = [];
  await page.evaluate(() => {
    window.steps = [];
    window.gtag = (kind, name, data) => { if (kind === 'event') window.steps.push({ name, data }); };
  });
  await page.route('**/api/commerce/preview', route => {
    const input = route.request().postDataJSON();
    expect(input.previewArea).toBe('move');
    const day = todayKST(sandbox.now);
    const result = renderReading(normalizeReading(input,day),day,input.previewArea,true);
    return route.fulfill({json:{summary:result.areaPreview, excerpt:result.excerpt}});
  });
  await page.route('**/api/commerce/orders', route => {
    const request = route.request().postDataJSON();
    attempts.push([request.productId,request.differentPerson === true]);
    const ownership = attempts.length === 1 ? { kind:'similar',missing:[] } : { kind:'partial',missing:['money'] };
    return route.fulfill({ status:409, json:{ message:'구매한 책을 확인하세요.',ownership } });
  });
  await subject(page,'a');
  await page.locator('[data-purchase-submit]').click();
  const review = page.locator('[data-purchase-review]');
  const preview = review.locator('[data-preview-options] summary');
  await expect(preview).toContainText('이동운');
  const pay = review.locator('[data-purchase-pay]');
  await expect(pay).toContainText('990원');
  const previewBox = await preview.boundingBox();
  expect(previewBox.y).toBeLessThan((await pay.boundingBox()).y);
  await page.locator('[data-extra-jump]').press('Enter');
  await page.keyboard.press('Space');
  await expect(pay).toContainText('1,490원');
  await review.locator('[data-more-editions] summary').press('Enter');
  await review.locator('[data-edition-extra=money]').check();
  await review.locator('[data-more-editions] summary').press('Enter');
  await expect(review.locator('[data-selected-books]')).toHaveText('금전운 · 이동운');
  await expect(pay).toContainText('1,990원');
  await pay.press('Enter');
  const owned = page.getByRole('link',{name:'구매한 책 열기'});
  await expect(owned).toBeFocused();
  await expect(owned).toBeInViewport();
  await expect(pay).toBeDisabled();
  await preview.press('Enter');
  await review.locator('[data-preview-request]').press('Enter');
  const excerpt = review.frameLocator('[data-preview-summary] iframe');
  await expect(excerpt.locator('.book-month-score')).toContainText('이동운');
  const dimensions = await excerpt.locator('html').evaluate(el=>[el.scrollWidth, el.clientWidth]);
  expect(dimensions[0]).toBe(dimensions[1]);
  await review.locator('#purchase-method').dispatchEvent('change');
  await expect(pay).toBeDisabled();
  await owned.focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-different-person]')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(pay).toBeEnabled();
  expect(attempts).toEqual([['bundle_money_move',false]]);
  await pay.press('Enter');
  await expect(page.locator('.order-recovery a').last()).toHaveAttribute('href','/shop/money/');
  await expect(page.locator('.order-recovery a').last()).toContainText('990원');
  await expect(pay).toBeDisabled();
  expect(attempts).toEqual([['bundle_money_move',false],['bundle_money_move',true]]);
  const events = await page.evaluate(() => window.steps);
  expect(events.filter(e => e.name === 'report_preview_ready')).toMatchObject([{ data:{ area:'move' } }]);
  expect(events.filter(e => e.name === 'checkout_ownership_notice').map(e=>e.data.kind)).toEqual(['similar','partial']);
  expect(JSON.stringify(events)).not.toMatch(/1993|가상하늘|fortune_[a-f0-9-]{36}/);
  expect(events.some(e => ['purchase','add_payment_info','order_paid_verified','purchased_report_open'].includes(e.name))).toBe(false);
  await review.locator('[data-purchase-edit]').click();
  await page.locator('[data-purchase-submit]').click();
  await expect(pay).toBeEnabled();
  await expect(pay).toContainText('990원');
  await expect(owned).toHaveCount(0);
  expect(sandbox.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});
