import { test, expect } from '@playwright/test';
import { completeProfile, editProfile, openFormMore } from './helpers/profile.js';
import { HOME_ACCESS } from '../../src/content/pages.js';
import { withLanguage } from '../../src/i18n/runtime.js';

test.beforeEach(async ({ context }) => { await context.route('https://**/*', route => route.abort()); });

for (const lang of ['ko', 'en']) {
  const prefix = lang === 'en' ? '/en' : '';
  test(`${lang}: 홈에서 출생 정보 없이 내 띠의 오늘 풀이를 연다`, async ({ page }) => {
    await page.addInitScript(() => {
      window.gtag = (command, name, params) => {
        if (command !== 'event') return;
        const events = JSON.parse(sessionStorage.getItem('zodiac-test-events') || '[]');
        sessionStorage.setItem('zodiac-test-events', JSON.stringify([...events, { name, params }]));
      };
    });
    const events = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('zodiac-test-events') || '[]'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${prefix}/`);
    // 모바일에서는 입력 칸 아래 '오늘의 띠별 운세' 머리글의 링크가 첫 화면 입구다.
    const entry = page.locator('[data-ga-cta="home_zodiac_entry"]:visible');
    await expect(entry).toHaveCount(1);
    await expect(entry).toBeInViewport();
    await entry.click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/tti/today/$`));
    // The server also provides a working detail link before the dialog module loads.
    // This scenario exercises the enhanced dialog, so wait for the destination document.
    await page.waitForLoadState('load');
    const signs = page.locator('main .tti-row');
    await expect(signs).toHaveCount(12);
    expect((await events()).filter(e => e.name === 'zodiac_quick_view')).toHaveLength(0);
    await signs.first().getByRole('link').press('Enter');
    const reading = page.getByRole('dialog');
    await expect(reading).toBeVisible();
    expect((await events()).filter(e => e.name === 'zodiac_quick_view')).toMatchObject([{ params: { tool: 'zodiac', entry_point: 'zodiac_today' } }]);
    await reading.locator('a.btn.ghost').click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/tti/today/[^/]+/$`));
    await expect(page.locator('h1')).toBeVisible();
    expect((await events()).filter(e => e.name === 'select_content' && e.params.content_type === 'zodiac_week_detail')).toHaveLength(1);
    const todayUrl = page.url();
    await page.locator('[data-ga-cta="zodiac_other_day"]').click();
    await expect(page).toHaveURL(todayUrl.replace('/today/', '/tomorrow/'));
    await page.locator('[data-ga-cta="zodiac_other_day"]').click();
    await expect(page).toHaveURL(todayUrl);
  });
  test(`${lang}: 무료운세 홈의 서비스 탐색·오늘 입력·저장 복원·띠별 선택을 유지한다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${prefix}/`);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('.home-services')).toContainText(withLanguage(lang, () => HOME_ACCESS.a));
    const order = await page.evaluate(() => ['.home-services', '.reading-guides', '.reading-guide-links'].map(s => document.querySelector(s).getBoundingClientRect().top));
    expect(order.slice(1).every(top => top > order[0])).toBe(true);
    expect(await page.locator('.home-features').evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(order[0]);
    await expect(page.locator('.home-purpose-groups > section')).toHaveCount(5);
    const button = page.locator('#tool-form [type="submit"]');
    await expect(button).toHaveText(lang === 'ko' ? '오늘의 운세 보기' : 'See today’s fortune');
    await expect(button).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const name = page.locator('#a-name');
    // 모바일 첫 화면은 입력 아래 둘러보기가 보이도록 이름·저장 칸을 접어 둔다.
    await expect(name).toBeHidden();
    await expect(page.locator('#explore-tti-title')).toBeInViewport();
    await openFormMore(page);
    await expect(name).toBeVisible();
    await completeProfile(page);
    await page.locator('#a-name').focus();
    const nickname = lang === 'ko' ? '운세 예시' : 'Saju sample';
    await name.fill(nickname);
    await page.locator('#save-device').check();
    await button.click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/today/$`));
    await expect(page.locator('#result .daily-cat')).toHaveCount(7);
    await expect(page.locator('#reading-summary')).toBeFocused();
    await expect(page.locator('#result [data-result-heading]')).toBeInViewport();
    await expect(name).toHaveValue(nickname);
    await page.goto(`${prefix}/`);
    await expect(page.locator('[data-saved-entry]')).toBeVisible();
    await expect(page.locator('#tool-form')).toBeHidden();
    await page.locator('[data-saved-result]').click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/$`));
    await expect(page.locator('#result .daily-cat')).toHaveCount(7);
    await page.goto(`${prefix}/today/`);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    for (const period of ['today', 'tomorrow']) {
      await page.goto(`${prefix}/${period}/`);
      await expect(page.locator('#tool')).toHaveAttribute('data-tool', period);
      await expect(page.locator('main .tti-row, main [data-zodiac-period], main .reading-entry')).toHaveCount(0);
    }
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/', '/today/']) {
        await page.goto(`${prefix}${path}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
        expect(await page.evaluate(() => [...document.querySelectorAll('[aria-controls]')].every(el => document.querySelectorAll(`[id="${el.getAttribute('aria-controls')}"]`).length === 1))).toBe(true);
      }
    }
  });

  test(`${lang}: 좁은 홈에서 생일 오류를 입력 옆에서 확인하고 시각 공란으로 계산한다`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`${prefix}/`);
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    const submit = page.locator('#tool-form [type="submit"]');
    await submit.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#a-y')).toBeFocused();
    await expect(page.locator('.field-birth').getByRole('alert')).toBeInViewport();
    await expect(page.locator('#a-y')).toHaveAttribute('aria-errormessage', 'tool-form-error');
    await completeProfile(page);
    await page.locator('#a-time').fill('');
    await submit.click();
    await expect(page.locator('#result .daily-cat')).toHaveCount(7);
    await expect(page.locator('#reading-summary')).toBeFocused();
    await expect(page.locator('#result [data-result-heading]')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test(`${lang}: 가이드 허브와 두 문맥 링크는 개인·띠별 결과에 정확히 연결된다`, async ({ page }) => {
    await page.goto(`${prefix}/guides/`);
    await page.locator(`.guide-tool-nav a[href="${prefix}/"]`).click();
    await expect(page.locator('.home-services')).toBeVisible();
    await page.goto(`${prefix}/guides/`);
    await page.locator(`.guide-tool-nav a[href="${prefix}/today/"]`).click();
    await expect(page.locator('#tool-form')).toBeVisible();
    await page.goto(`${prefix}/guides/fortune-scores/`);
    await page.locator(`#comparison a[href="${prefix}/today/"]`).click();
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    await page.goto(`${prefix}/guides/zodiac-samjae/`);
    await page.locator(`#section-1 a[href="${prefix}/today/"]`).click();
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    await page.goto(`${prefix}/guides/zodiac-samjae/`);
    await page.locator(`#section-1 a[href="${prefix}/tti/"]`).click();
    await page.locator(`.tti-nav a[href="${prefix}/tti/today/"]`).click();
    await expect(page.locator('main .tti-row')).toHaveCount(12);
  });
}

test('홈의 저장 정보를 수정하면 원래 카드가 접히고 제출한 생일로 계산한다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.locator('#save-device').check();
  await page.locator('#tool-form [type="submit"]').click();
  await expect(page).toHaveURL(/\/today\/$/);
  await page.goto('/');
  const saved = page.locator('[data-saved-entry]');
  await expect(saved.locator('[data-saved-summary]')).toContainText('1990.1.1');
  await saved.locator('[data-edit-profile]').click();
  await editProfile(page);
  await page.locator('#a-y').fill('1985');
  await expect(saved).toBeHidden();
  await expect(page.locator('#result .chart-card')).toHaveCount(0);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page).toHaveURL(/\/today\/$/);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#result .chart-head')).toContainText('1985.01.01');
  await expect(page.locator('#a-y')).toHaveValue('1985');
  expect(await page.evaluate(async () => (await import('/src/client/profile.js')).listPeople().then(people => people.map(person => person.profile.y)))).toEqual([1990, 1985]);
});

test('the zodiac link reaches the reading when JavaScript is unavailable', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.route('https://**/*', route => route.abort());
    for (const prefix of ['', '/en']) {
      await page.goto(`${prefix}/tti/today/`);
      await page.locator('main .tti-row a.tti-name').first().click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/tti/today/rat/$`));
      await expect(page.locator('main h1')).toBeVisible();
    }
  } finally {
    await page.close();
  }
});
