import { test, expect } from '@playwright/test';
import { januarySite } from '../helpers/january.js';
import { POPUP_KEYS } from '../../src/domain/book-popup.js';

test.use({ viewport: { width: 360, height: 740 }, storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const site = januarySite({ site: baseURL });
  await page.clock.setFixedTime(new Date('2027-01-15T12:00:00+09:00'));
  await page.addInitScript(key => {
    localStorage.setItem(key, 'control');
    window.events = [];
    window.gtag = (op, event, data) => { if (op === 'event') window.events.push([event, data]); };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async url => { window.copied = url; } } });
  }, POPUP_KEYS.group);
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== baseURL || req.method() !== 'GET') return route.abort();
    if (url.pathname === '/api/commerce/config') {
      return route.fulfill({ json: { enabled: true, mode: 'sandbox', methods: ['card'] } });
    }
    if (url.pathname.endsWith('/share/')) {
      return route.fulfill({ contentType: 'text/html', body: site.renderShare(url.searchParams, url.pathname.startsWith('/en/') ? 'en' : 'ko') });
    }
    if (site.has(url.pathname)) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
    return route.fallback();
  });
});

const events = (page, kind) => page.evaluate(name => window.events.filter(([key]) => key === name).map(([,data]) => data), kind);

const fits = async page => {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
};

test('홈의 오늘·무료 연간·유료 PDF 경로가 분리되고 하단 메뉴에 가리지 않는다', async ({ page }) => {
  await page.goto('/');
  const annual = page.locator('.m-year-entry');
  await expect(annual).toHaveAttribute('href', '/year/2027/');
  await expect(annual).toContainText('2027년 무료로 보기');
  await expect(page.locator('.m-hero')).toHaveAttribute('href', '/today/');
  await expect(page.locator('.m-lead .quick-book')).toContainText('운세책 PDF 990원');
  await expect(page.locator('.m-lead .quick-book')).toHaveAttribute('href', '/shop/bundle/');
  for (const [width, height] of [[320,568], [360,740], [390,844], [1440,900]]) {
    await page.setViewportSize({ width,height });
    await fits(page);
    await expect(annual).toBeInViewport({ ratio: 1 });
    const overlap = await page.locator('.m-lead .paid-shortcuts').evaluate(el =>
      el.getBoundingClientRect().bottom - (document.querySelector('.m-bottom').getBoundingClientRect().top || window.innerHeight));
    expect(overlap, String(width)).toBeLessThanOrEqual(1);
  }
  await annual.click();
  await expect(page.locator('#tool')).toHaveAttribute('data-annual-tier','locked');
  await expect(page.locator('.year-scope')).toContainText('최고점인 분야와 달의 풀이는 무료');
});

test('상품 선택과 가족 비교를 키보드로 열고 두 권 견적을 그대로 받는다', async ({ page }) => {
  await page.goto('/shop/');
  const nav = page.locator('.catalog-paths');
  const family = page.locator('.catalog-two');
  await expect(page.locator('.print-prices p').first()).toBeHidden();
  await expect(nav.getByRole('link', { name: /한 해 전체/ })).toHaveAttribute('href', '/shop/bundle/');
  await expect(nav.getByRole('link', { name: /둘의 궁합/ })).toHaveAttribute('href', '/compatibility/');
  const enlarged = await page.addStyleTag({ content: 'html { font-size: 150% !important; }' });
  await fits(page);
  await expect(nav).toBeInViewport({ ratio: 1 });
  expect(await nav.evaluate(el => el.getBoundingClientRect().bottom < document.querySelector('.m-bottom').getBoundingClientRect().top)).toBe(true);
  await enlarged.evaluate(el => el.remove());
  await nav.locator('summary').press('Enter');
  await expect(nav.locator('.catalog-topics a')).toHaveCount(7);
  for (const [width,height] of [[320,568],[390,844],[1280,900]]) {
    await page.setViewportSize({ width,height });
    await fits(page);
    await expect(nav.locator('.catalog-topics a').first()).toBeVisible();
  }
  await nav.locator('summary').press('Enter');
  await page.setViewportSize({ width: 320, height: 568 });
  await family.locator('summary').press('Enter');
  await expect(family).toContainText('구매한 브라우저의 보관함');
  await expect(family.getByRole('link', { name: /둘의 관계/ })).toContainText('합계 990원');
  await fits(page);
  await family.getByRole('link', { name: /각자 한 권/ }).press('Enter');
  await expect(page).toHaveURL(/\/shop\/bundle\/#family$/);
  await expect(page.locator('#purchase-quantity')).toHaveValue('2');
  await expect(page.locator('[data-quantity-price]')).toContainText('1,980원');
});

test('연생을 고른 뒤에만 개인 운세를 안내하고 돌아오면 보던 달과 연생을 복원한다', async ({ page }) => {
  await page.goto('/tti/2027/horse/');
  const cohort = page.locator('[data-cohort]');
  const link = page.locator('[data-cohort-personal] a');
  await expect(cohort).toHaveAttribute('data-ready', 'true');
  await expect(link).toBeHidden();
  await cohort.selectOption('1990');
  await page.locator('.sign-months [data-month="5"]').click();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/year/2027/');
  await fits(page);
  const choices = await events(page,'zodiac_cohort_selected');
  expect(choices).toHaveLength(1);
  expect(JSON.stringify(choices)).not.toContain('1990');
  await link.click();
  await expect(page).toHaveURL(/\/year\/2027\/$/);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true', { timeout: 15000 });
  await page.fill('#a-y', '1990');
  await expect.poll(() => events(page, 'calc_start')).toMatchObject([{ entry_source: 'zodiac_annual' }]);
  await page.goBack();
  await expect(cohort).toHaveValue('1990');
  await expect(page.locator('.sign-months [data-month="5"]')).toHaveAttribute('aria-pressed','true');
  await cohort.selectOption('');
  await expect(link).toBeHidden();
});

for (const prefix of ['', '/en']) test(`띠 궁합 공유 범위를 열고 선택한 조합만 전달한다 · ${prefix}/`, async ({ page }) => {
  await page.goto(prefix + '/tti/compatibility/?name=not-for-sharing&birth=1990-01-01');
  const pair = page.locator('.m-pair select');
  await pair.first().selectOption('horse');
  await pair.last().selectOption('rat');
  const controls = page.locator('.zodiac-share');
  const copy = controls.locator('[data-share="copy"]');
  await expect(copy).toBeHidden();
  await controls.locator('summary').press('Enter');
  await expect(controls.locator('p')).toContainText('PDF');
  await pair.last().selectOption('sheep');
  await expect(copy).toBeHidden();
  await controls.locator('summary').press('Enter');
  await fits(page);
  await copy.click();
  const url = new URL(await page.evaluate(() => window.copied));
  expect(url.pathname).toBe(prefix + '/share/');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    k: 'zodiac', a: 'horse', b: 'sheep', utm_source: 'copy', utm_medium: 'share', utm_campaign: 'zodiac',
  });
  await page.goto(url.href);
  await expect.poll(() => events(page, 'share_landing_view')).toMatchObject([{ share_kind: 'zodiac', share_origin: 'recent_sender' }]);
  const action = page.locator('[data-ga-cta="share_landing"]');
  await expect(action).toHaveText(prefix ? 'Try our signs' : '우리 띠로 다시 보기');
  await expect(action).toHaveAttribute('href', prefix + '/tti/compatibility/');
  await action.click();
  await expect(pair).toHaveCount(2);
  expect(await events(page, 'zodiac_pair_result')).toHaveLength(0);
  await pair.first().selectOption('tiger');
  await pair.last().selectOption('dog');
  const measured = await events(page, 'zodiac_pair_result');
  expect(measured).toMatchObject([{ share_kind: 'zodiac', share_origin: 'recent_sender', entry_source: 'shared_result' }]);
  expect(JSON.stringify(measured)).not.toMatch(/tiger|dog|horse|sheep|not-for-sharing|1990/);
});

test('전체 메뉴를 키보드로 닫고 출생 달력을 바꾸면 초점과 선택이 함께 보인다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/today/');
  const menu = page.locator('.head-row [data-dialog="site-menu"]');
  const close = page.locator('#site-menu [data-close-dialog]');
  await menu.press('Enter');
  await expect(close).toBeFocused();
  await expect(page.locator('#site-menu')).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveCSS('outline-style', 'solid');

  const calendar = page.locator('#tool-form [name$="-cal"]');
  await calendar.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(calendar.last()).toBeChecked();
  await expect(calendar.last()).toBeFocused();
  await expect(page.locator('#tool-form [name$="-cal"]:checked + span')).toHaveCSS('outline-style','solid');
  await expect(page.locator('.m-bottom a[aria-current]')).toHaveAttribute('href','/today/');
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 760 });
    await fits(page);
    const heights = await page.locator('.m-bottom a, #tool-form .seg span, #tool-form .input:visible, .head-row .all-menu-button')
      .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
    expect(Math.min(...heights), String(width)).toBeGreaterThanOrEqual(44);
  }
});

test('이름이 길어도 작은 화면의 마이페이지와 언어 메뉴가 겹치지 않는다', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const profiles = await import('/src/client/profile.js');
    await profiles.save('a', { name:'테스트입니다김가람', calendar:'solar', y:1992, m:6, d:20, gender:'F', noTime:true });
    await profiles.consumeProfileGuide();
  });
  await page.goto('/today/');
  await expect(page.locator('.head-row [data-active-reader]')).toHaveAccessibleName(/테스트입니다김가람/);
  for (const width of [320, 360, 390, 861]) {
    await page.setViewportSize({ width, height: 740 });
    await fits(page);
    const tabs = page.locator('.head-row > .profiles-tab, .head-row .language-switch');
    expect(await tabs.evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)), String(width)).toBe(true);
  }
});
