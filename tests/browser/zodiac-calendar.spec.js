import { test, expect } from '@playwright/test';
import { todayKST } from '../../src/engine/core.js';
import { DESIGN_KEY } from './helpers/design.js';
import { useTheme } from './helpers/theme.js';

test.use({ viewport: { width: 320, height: 740 } });
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
});

for (const prefix of ['', '/en']) {
  const lang = prefix ? 'en' : 'ko';
  test(`${lang} · 일주일 선택, 연생별 점수와 궁합표가 현재 선택을 따라간다`, async ({ page }) => {
    await page.goto(prefix + '/tti/today/horse/');
    const days = page.locator('.tti-week-list button');
    await expect(days.first()).toHaveAttribute('aria-current', 'date');
    const handoff = page.locator('.tti-personal-next [data-reading-target=area]');
    await page.locator('[data-zodiac-area=money]').click();
    await expect(handoff).toHaveAttribute('data-zodiac-handoff', 'money');
    const originalTarget = await handoff.getAttribute('href');
    await days.first().press('ArrowRight');
    await expect(days.nth(1)).toBeFocused();
    await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-zodiac-handoff]')).toHaveCount(0);
    await expect(page.locator('.m-daily .lead')).toContainText(await days.nth(1).locator('.num').textContent());
    await expect(page.locator('.m-daily h1')).not.toContainText(/오늘|Today/);
    await days.nth(1).press('End');
    await expect(days.last()).toBeFocused();
    await days.last().press('Home');
    await expect(days.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(handoff).toHaveAttribute('href', originalTarget);
    await expect(page.locator('.tti-daily-field:has(#zodiac-horse-money) + .tti-personal-next')).toBeVisible();
    await page.locator('.tti-nav a[href$="/tti/tomorrow/"]').click();
    await page.locator('.sign-grid a[href$="/horse/"]').click();
    await expect(days).toHaveCount(7);
    await expect(days.first()).not.toHaveAttribute('aria-current', 'date');

    await page.goto(`${prefix}/tti/${todayKST().y}/horse/`);
    await page.locator('[data-cohort][data-ready]').selectOption({ index: 1 });
    await page.locator('.sign-months [data-month="1"]').press('End');
    const row = page.locator('[data-cohort-compare] tr[data-viewing]');
    await expect(row.locator('th')).toContainText('12');
    await expect(row.locator('td').nth(1)).toHaveText(await page.locator('.sign-months [data-month="12"] strong').textContent());

    await page.locator('.tti-nav a[href$="/tti/compatibility/"]').click();
    const pair = page.locator('[data-sign-match] select');
    await pair.last().selectOption('pig');
    const active = page.locator('.heat td[data-match]');
    expect(await active.evaluate(cell => {
      const frame = cell.closest('.table-wrap').getBoundingClientRect();
      const rect = cell.getBoundingClientRect();
      return rect.left >= frame.left && rect.right <= frame.right;
    })).toBe(true);
    await expect(page.locator('.heat th[data-match]')).toHaveCount(2);
    await expect(page.locator('.m-match > b')).toContainText(await active.textContent());
  });

  test(`${lang} · 만세력에서 오늘과 해당 달의 절입일로 바로 이동한다`, async ({ page }) => {
    await useTheme(page, 'dark');
    const { y,m,d } = todayKST();
    await page.goto(`${prefix}/manseryeok/${y}/`);
    const current = page.locator('.manse-months [aria-current="date"]');
    await expect(current).toHaveAttribute('href', `${prefix}/manseryeok/${y}/${m}/`);
    await current.click();
    await page.locator(`.manse-jumps a[href="#day-${d}"]`).click();
    await expect(page.locator('.manse :target')).toHaveAttribute('aria-current', 'date');
    await expect(page.locator('.manse :target')).toBeInViewport();
    expect(await page.locator('.manse').evaluate(table => table.scrollWidth <= table.parentElement.clientWidth)).toBe(true);
    await page.goto(`${prefix}/manseryeok/${y}/#manse-terms`);
    await page.locator('#manse-terms table a').first().click();
    await expect(page.locator('.manse :target + .manse-term')).toBeInViewport();
  });
}
