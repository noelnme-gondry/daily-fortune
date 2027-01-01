import { test, expect } from '@playwright/test';
import { createSite } from '../../src/site/render.js';

const now = Date.UTC(2026, 11, 26, 3);
test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(() => {
    window.testEvents = [];
    window.gtag = (type, event, data) => { if (type === 'event') window.testEvents.push([event, data]); };
  });
  const site = createSite({ site: baseURL, now, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL || route.request().method() !== 'GET') return route.abort();
    if (url.pathname.endsWith('/')) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
    return route.fallback();
  });
});

async function compute(page, birth) {
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.locator('#a-y').fill(String(birth));
  await page.locator('#a-m').selectOption('6');
  await page.locator('#a-d').selectOption('7');
  await page.locator('[name=a-gender][value=F]').check();
  await page.locator('#a-notime').check();
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('#result')).toBeVisible();
}

const period = (page, path) => page.locator(`#result [data-period-link][href*="/${path}/#"]`);
const button = (page, m) => page.locator(`.month-strip [data-month="${m}"]`);
const personal = '.personal-edition .edition-months';
const widthCheck = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

for (const prefix of ['', '/en']) {
  const path = prefix + '/year/2026/';
  for (const [birth, slug, width] of [[1991, 'sheep', 320], [1993, 'rooster', 1440]]) {
    test(`월 선택 복귀와 비교 기준 ${path} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.goto(`${prefix}/tti/2026/${slug}/`);
      const cohort = page.locator('[data-cohort][data-ready=true]');
      await cohort.selectOption(String(birth));
      await button(page, 12).press('Enter');
      const zodiac = page.locator('[data-monthly-flow] article:visible');
      const december = await zodiac.innerText();
      const cta = page.locator(`main .cta a[href="${path}"]`).first();
      await cta.press('Enter');
      await page.waitForURL('**' + path);
      await compute(page, birth);
      const panel = page.locator(personal);
      await panel.locator('[data-month="12"]').press('Enter');
      await expect(panel.locator('output')).toContainText('79');
      if (birth === 1991) {
        await expect(panel.locator('meter[aria-label*="연애"],meter[aria-label*="Love"]')).toHaveAttribute('value', '79');
        await expect(panel.locator('meter[aria-label*="금전"],meter[aria-label*="Money"]')).toHaveAttribute('value', '79');
      }
      const rule = page.locator('#result [data-period-basis]');
      const annualText = await rule.allTextContents();
      await expect(page.locator('.personal-edition [data-period-basis]')).toHaveCount(1);
      if (!prefix) {
        const tip = page.locator('#reading-summary .annual-takeaway');
        await expect(tip).toBeVisible();
        const lastLine = await tip.evaluate(el => el.lastChild.textContent);
        const best = await page.locator('#result .cats .cat').evaluateAll(areas => areas.reduce((a,b) =>
          Number(a.querySelector('.num').textContent) >= Number(b.querySelector('.num').textContent) ? a : b).querySelector('p').textContent);
        expect(best.endsWith(lastLine)).toBe(true);
      }
      await panel.locator('[data-month="4"]').press('Enter');
      await panel.locator('summary').press('Enter');
      const april = await panel.locator('[aria-live]').innerText();
      const link = period(page, 'month');
      await link.press('Enter');
      // 같은 12월은 연간 화면과 월간 화면에서 같은 점수다.
      await expect(page.locator('#reading-summary .recipient')).toContainText('79');
      if (birth === 1991) {
        await expect(page.locator('#reading-love .num')).toHaveText('79');
        await expect(page.locator('#reading-money .num')).toHaveText('79');
      }
      const monthlyText = await rule.allTextContents();
      const guide = await rule.locator('a').first().getAttribute('href');
      for (const value of [page.url(), await page.evaluate(() => JSON.stringify(window.testEvents))]) {
        expect(value).not.toMatch(/1991|1993|06-07|reading-visit|monthVisit/);
      }
      await page.goBack();
      await expect(panel).toBeVisible();
      expect(await page.evaluate(() => history.state?.monthVisit?.month)).toBe(4);
      await expect.soft(panel.locator('[aria-pressed=true]')).toHaveAttribute('data-month', '4', { timeout: 1000 });
      expect.soft(await panel.locator('[aria-live]').innerText()).toBe(april);
      await expect.soft(link).toBeFocused({ timeout: 500 });
      expect.soft(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/1991|1993|06-07/);
      await page.goBack();
      await expect(cohort).toHaveValue(String(birth));
      await expect.soft(button(page, 12)).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
      expect.soft(await zodiac.innerText()).toBe(december);
      await expect.soft(cta).toBeFocused({ timeout: 500 });
      for (const text of [annualText, monthlyText]) {
        for (const rate of [65, 35]) expect.soft(text.join(' ')).toContain(rate + '%');
        // 월간만 다른 비율로 계산하던 때의 설명이 남지 않아야 한다.
        expect.soft(text.join(' ')).not.toMatch(/60%|25%|15%/);
      }
      expect.soft(guide).toBe(prefix + '/guides/fortune-scores/#periods');
      await widthCheck(page);
      await page.goto(path);
      const fresh = page.locator(personal + ' [aria-pressed=true]');
      await expect(fresh).toBeVisible();
      const peak = await page.locator(personal + ' [data-month]').evaluateAll(buttons =>
        buttons.reduce((a, b) => Number(a.querySelector('strong').textContent) >= Number(b.querySelector('strong').textContent) ? a : b).dataset.month);
      await expect(fresh).toHaveAttribute('data-month', peak);
      await rule.locator('a').press('Enter');
      await expect(page.locator('#periods')).toBeVisible();
      await expect(page.locator('#periods')).toContainText('65%');
    });
  }
  test(`연간에서 나간 뒤 입력을 바꾸면 이전 사람의 월을 복원하지 않는다 ${path}`, async ({ page }) => {
    await page.goto(path);
    await compute(page, 1991);
    await button(page, 4).press('Enter');
    await period(page, 'month').press('Enter');
    await page.waitForURL('**/month/#reading-summary');
    await page.locator('#result [data-edit-profile]').first().click();
    await compute(page, 1993);
    await expect(page.locator('.applied-profile')).toContainText('1993');
    await page.goBack();
    await expect(page.locator('.applied-profile')).toContainText('1993');
    await expect(page.locator(personal + ' [aria-pressed=true]')).toBeVisible();
    await expect(button(page, 4)).toHaveAttribute('aria-pressed', 'false');
    await expect(period(page, 'month')).not.toBeFocused();
  });
  test(`큰 글자와 월 버튼 ${path} 320px`, async ({ page }) => {
    test.setTimeout(50000);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(path);
    await compute(page, 1991);
    const size = page.locator('#result [data-reading-size]');
    await size.selectOption('large');
    const paragraphs = page.locator('#result .mcard p');
    await expect(paragraphs).toHaveCount(12);
    const sizes = await paragraphs.evaluateAll(items => items.map(el => parseFloat(window.getComputedStyle(el).fontSize)));
    expect.soft(Math.min(...sizes)).toBeGreaterThanOrEqual(18);
    const panel = page.locator(personal);
    await expect(panel).toBeVisible();
    const bars = panel.locator('[data-month]');
    const metrics = await bars.evaluateAll(items => items.map((el, i) => {
      const r = el.getBoundingClientRect(), prev = items[i-1]?.getBoundingClientRect();
      return [r.width, r.height, prev && prev.top === r.top ? r.left - prev.right : 100,
        el.scrollWidth - el.clientWidth, parseFloat(window.getComputedStyle(el.querySelector('strong')).fontSize)];
    }));
    expect(metrics).toHaveLength(12);
    expect.soft(metrics.every(([w,h,gap,overflow,font]) => w >= 32 && h >= 44 && gap >= 3 && overflow <= 1 && font >= 14), JSON.stringify(metrics)).toBe(true);
    for (let n = 1; n <= 12; n++) {
      await bars.nth(n - 1).click();
      await expect(bars.nth(n - 1)).toHaveAttribute('aria-pressed', 'true');
    }
    await panel.locator('[data-step="1"]').press('Enter');
    await expect(bars.first()).toHaveAttribute('aria-pressed', 'true');
    await panel.locator('[data-step="-1"]').press('Enter');
    await expect(bars.last()).toHaveAttribute('aria-pressed', 'true');
    if (process.env.FORTUNE_QA_SHOTS) {
      await panel.locator('.month-strip').screenshot({ path: `${process.env.FORTUNE_QA_SHOTS}/320-large-${prefix ? 'en' : 'ko'}.png` });
    }
    await widthCheck(page);
    for (const mode of ['month', 'week', 'today', 'tomorrow']) {
      await period(page, mode).press('Enter');
      await page.waitForURL('**/' + mode + '/#reading-summary');
      await expect(size).toHaveValue('large');
      await widthCheck(page);
      if (mode === 'today' && !prefix) {
        const peak = page.locator('#result [data-month-reading]').first();
        await expect(peak).toBeVisible();
        expect.soft(await peak.evaluate(el => parseFloat(window.getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(18);
      }
    }
  });
}
