import { test, expect } from '@playwright/test';
import { myodZodiacDetail } from '../../src/domain/myod-zodiac.js';
import { zodiacDayDetail } from '../../src/domain/zodiac-day-detail.js';
import { ttiDay, ttiYear, ttiMonths, todayKST, addDays } from '../../src/engine/index.js';
import { withLanguage } from '../../src/i18n/runtime.js';

test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 900 } });
test.beforeEach(async ({ context }) => { await context.route('https://**/*', (route) => route.abort()); });

for (const lang of ['ko', 'en']) {
  const prefix = lang === 'en' ? '/en' : '';
  test(`${lang}: JS 없이도 연간 강점·주의점과 내일의 생활 해설을 읽고 근거를 읽는다`, async ({ page }) => {
    const today = todayKST();
    const annual = withLanguage(lang, () => ttiYear(0, today.y));
    await page.goto(`${prefix}/tti/${today.y}/rat/`);
    await expect(page.locator('.zodiac-hero')).toContainText(annual.summary);
    await expect(page.locator('.cats-static .cat > p')).toHaveText(annual.cats.map((c) => c.text));
    await expect(page.locator('.cats-static .cat-top .num')).toHaveText(annual.cats.map((c) => String(c.score)));
    const annualBasis = page.locator('main .tti-reading-basis').filter({hasText:annual.basis});
    await expect(annualBasis.locator('p').first()).toBeVisible();
    await expect(annualBasis.locator('p').first()).toHaveText(annual.basis);
    await expect(annualBasis.locator('p').first()).toBeVisible();
    const months = withLanguage(lang, () => ttiMonths(0, today.y));
    await expect(page.locator('[data-monthly-flow] article > p')).toHaveText(months.map((m) => m.text));
    const monthBasis = page.locator('[data-monthly-flow] .tti-reading-basis').first();
    await expect(monthBasis.locator('p')).toBeVisible();
    await expect(monthBasis.locator('p')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

    const tomorrow = withLanguage(lang, () => ttiDay(0, addDays(today, 1)));
    await page.goto(`${prefix}/tti/tomorrow/rat/`);
    const detail = lang==='ko' ? myodZodiacDetail(tomorrow,addDays(today,1),'tomorrow')
      : withLanguage(lang, () => zodiacDayDetail(tomorrow));
    await expect(page.locator('.tti-story')).toHaveText(detail.story);
    await expect(page.locator('.tti-daily-field p')).toHaveText(lang==='ko' ? Object.values(detail.areas) : detail.areas.map(area => area.text));
    await page.locator('.tti-daily-fields nav a[href="#zodiac-rat-love"]').click();
    await expect(page.locator('#zodiac-rat-love')).toBeInViewport();
    const dailyBasis = page.locator('main .tti-reading-basis');
    await dailyBasis.locator('summary').click();
    await expect(dailyBasis.locator('.tti-factors')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}
