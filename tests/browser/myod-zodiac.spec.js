import { test, expect } from '@playwright/test';
import { DESIGN_KEY } from './helpers/design.js';
import { ANIMAL_SLUG, todayKST, ttiDay, addDays } from '../../src/engine/index.js';
import { withLanguage } from '../../src/i18n/runtime.js';
import { myodZodiacDetail } from '../../src/domain/myod-zodiac.js';
import { zodiacDayDetail } from '../../src/domain/zodiac-day-detail.js';

test.use({ viewport: { width: 320, height: 844 } });
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
});

test('B 한국어 · 오늘과 내일 12띠 목록, 팝업, 상세, 개인 풀이 연결', async ({ page }) => {
  const today = todayKST();
  for (const period of ['today', 'tomorrow']) {
    const date = period === 'today' ? today : addDays(today, 1);
    const readings = ANIMAL_SLUG.map((_, sign) => myodZodiacDetail(ttiDay(sign, date), date, period));
    await page.goto('/tti/' + period + '/');
    await expect(page.locator('.tti-list .tti-reading-headline')).toHaveText(readings.map(x => x.title));
    for (const [i, r] of readings.entries()) {
      await expect(page.locator('.tti-list .tti-row').nth(i)).toContainText(r.outlook);
    }
    await page.locator('.tti-list .tti-name').nth(6).click();
    await expect(page.locator('main .tti-week-list li')).toHaveCount(7);
    await expect(page.locator('main .tti-story')).toHaveText(readings[6].story);
    await expect(page.locator('main .tti-daily-field p')).toHaveText(Object.values(readings[6].areas));
    await expect(page.locator('main .tti-day-context')).toHaveText(readings[6].context);
    await expect(page.locator('main .tti-daily-field [data-zodiac-handoff]')).toHaveCount(0);
    const offer = page.locator('main .tti-story + .tti-personal-next');
    await expect(offer.locator('[data-reading-target=area]')).toHaveAttribute('data-reading-period', period);
    await expect(page.locator('.tti-week-list button')).toHaveCount(7);
    expect(await offer.evaluate(el => el.getBoundingClientRect().bottom <= document.querySelector('.tti-week').getBoundingClientRect().top)).toBe(true);
    await expect(page.locator('[data-zodiac-handoff]')).toHaveCount(2);
    await expect(offer).not.toContainText(/원|PDF/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.locator(`main .chips a[href="/tti/${period}/rat/"]`).first().click();
    await expect(page.locator('main .tti-story')).toHaveText(readings[0].story);
  }
});

test('B 영어 · 기존 일곱 분야와 본문 유지', async ({ page }) => {
  await page.goto('/en/tti/today/horse/');
  const expected = withLanguage('en', () => zodiacDayDetail(ttiDay(6, todayKST())));
  await expect(page.locator('main .tti-story')).toHaveText(expected.story);
  await expect(page.locator('main .tti-daily-field p')).toHaveText(expected.areas.map(x => x.text));
});
