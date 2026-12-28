import { test, expect } from '@playwright/test';
import { DESIGN_KEY } from './helpers/design.js';
import { ANIMAL_SLUG, ttiCompat } from '../../src/engine/index.js';
import { animalName } from '../../src/i18n/terms.js';
import { pairStories } from '../../src/content/myod-pairs.js';
import { createSite } from '../../src/site/render.js';
import { fortuneProduct } from '../../src/domain/fortune-products.js';

test.use({ viewport: { width: 320, height: 844 } });
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.abort());
  await context.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
});

test('B 띠 궁합 · 78쌍의 해석과 144방향의 주체·점수·근거를 대조한다', async ({ page }) => {
  await page.goto('/tti/compatibility/');
  const selectors = page.locator('.m-pair select');
  await expect(selectors).toHaveCount(2);
  const results = await page.evaluate(() => {
    const [a,b] = document.querySelectorAll('.m-pair select');
    const root = document.querySelector('.m-match');
    const rows = [];
    for (const x of a.options) {
      a.value = x.value;
      a.dispatchEvent(new window.Event('change', { bubbles:true }));
      for (const y of b.options) {
        b.value = y.value;
        b.dispatchEvent(new window.Event('change', { bubbles:true }));
        rows.push({ parts:[...root.children].map(el => el.innerText), overflow:document.documentElement.scrollWidth > window.innerWidth + 1 });
      }
    }
    return rows;
  });
  expect(results).toHaveLength(144);
  const unique = new Set();
  for (const [index, { parts, overflow }] of results.entries()) {
    const a = Math.floor(index / 12), b = index % 12;
    const key = [Math.min(a,b), Math.max(a,b)].map(i => ANIMAL_SLUG[i]).join('-');
    const r = ttiCompat(a,b);
    expect(parts[0]).toBe(`${animalName(a)}띠 × ${animalName(b)}띠 · ${r.score}점`);
    expect(parts.slice(1,3)).toEqual(pairStories[key]);
    expect(parts[3]).toContain(r.basis);
    expect(parts.slice(1)).toEqual(results[b * 12 + a].parts.slice(1));
    expect(overflow).toBe(false);
    unique.add(parts[1]);
  }
  expect(unique.size).toBe(78);
  await selectors.first().selectOption('horse');
  await selectors.last().selectOption('sheep');
  await expect(page.locator('.m-pair-story')).toContainText('말문을 열면');
  await expect(page.locator('.m-pair-basis')).toContainText('말띠의 화 기운이 양띠의 토 기운을');
});

test('B 영어 띠 궁합에는 기존 해설을 유지한다', async ({ page }) => {
  await page.goto('/en/tti/compatibility/');
  await expect(page.locator('.m-match p')).toBeVisible();
  await expect(page.locator('.m-match')).not.toContainText(/[가-힣]/);
  const pairs = await page.evaluate(() => {
    const [a, b] = document.querySelectorAll('.m-pair select');
    const rows = [];
    for (const x of a.options) for (const y of b.options) {
      a.value = x.value;
      b.value = y.value;
      b.dispatchEvent(new window.Event('change', { bubbles: true }));
      rows.push([document.querySelector('.m-match b').textContent, document.querySelector('.m-match p').textContent]);
    }
    return rows;
  });
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
    expect(pairs[12*i+j][0]).toContain(ttiCompat(i, j).score + ' pts');
    expect(pairs[12*i+j][1]).toEqual(pairs[12*j+i][1]);
  }
});

for (const prefix of ['', '/en']) test(`띠 궁합 뒤로 가기와 유료 견본 · ${prefix}/tti/compatibility/`, async ({ page, baseURL }) => {
  test.setTimeout(45000);
  const previous = process.env.FORTUNE_PAID_READINGS;
  let site;
  try {
    process.env.FORTUNE_PAID_READINGS = '1';
    site = createSite({ site: baseURL, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  } finally {
    if (previous === undefined) delete process.env.FORTUNE_PAID_READINGS;
    else process.env.FORTUNE_PAID_READINGS = previous;
  }
  const writes = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (route.request().method() !== 'GET') { writes.push(url.pathname); return route.abort(); }
    if (url.pathname === '/api/commerce/config') return route.fulfill({ json: { enabled: false, methods: [] } });
    if (url.pathname.endsWith('/')) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
    return route.fallback();
  });
  const path = prefix + '/tti/compatibility/';
  await page.goto(path);
  const signs = page.locator('.m-pair select');
  for (const [i, steps] of [[0, 2], [1, 8]]) {
    const sign = signs.nth(i);
    await sign.focus();
    await sign.selectOption(ANIMAL_SLUG[steps]);
    await expect(sign).toHaveValue(ANIMAL_SLUG[steps]);
  }
  const match = page.locator('.m-match[aria-live=polite]');
  await expect(match.locator('b')).toContainText('44');
  const initial = await match.textContent();
  const checkPair = async () => {
    await expect(signs.first()).toHaveValue('tiger');
    await expect(signs.last()).toHaveValue('monkey');
    await expect(page.locator('.m-pair img').first()).toHaveAttribute('src', /tiger\.webp/);
    await expect(page.locator('.m-pair img').last()).toHaveAttribute('src', /monkey\.webp/);
    await expect(match).toHaveText(initial);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  };
  const destination = page.locator(`main .cta a[href="${prefix}/compatibility/"]`).first();
  await destination.press('Enter');
  await expect(page).toHaveURL(prefix + '/compatibility/');
  await page.goBack();
  await checkPair();
  await page.locator(`.tti-nav a[href="${prefix}/tti/samjae/"]`).press('Enter');
  await expect(page).toHaveURL(prefix + '/tti/samjae/');
  await page.goBack();
  await checkPair();
  const offer = page.locator('[data-pair-offer]');
  const price = fortuneProduct('compatibility').price;
  await expect(offer).toContainText(prefix ? 'KRW ' + price : price + '원');
  await expect(offer).toContainText(prefix ? 'Korean' : '두 사람');
  await expect(page.locator('[data-tti-content]')).not.toContainText('더 정확한 궁합');
  await offer.locator('a[href$="#public-example"]').press('Enter');
  await expect(page).toHaveURL(prefix + '/compatibility/#public-example');
  await expect(page.locator('#public-example')).toBeVisible();
  await page.locator('#public-example [data-ga-cta=public_example]').click();
  if (prefix) {
    const guide = page.locator('[data-sale-product="compatibility"]');
    await expect(guide).toContainText('KRW ' + price);
    await expect(guide).toContainText('PDF');
    await expect(guide).not.toContainText(/bundle|discount|fortune book/i);
    await guide.locator('[data-set-language=ko]').click();
    await expect(page).toHaveURL('/compatibility/#report-start');
  }
  await expect(page.locator('[data-fortune-product=compatibility]')).toBeVisible();
  await expect(page.locator('#purchase-form [data-purchase-person]')).toHaveCount(2);
  expect(writes).toEqual([]);
});

test('띠 궁합 · 복구 모드는 무료 개인 계산기로 연결한다', async ({ page }) => {
  await page.goto('/tti/compatibility/');
  await expect(page.locator('[data-pair-offer]')).toHaveCount(0);
  await page.locator('main .cta a[href="/compatibility/"]').first().click();
  await expect(page.locator('#tool-form')).toBeVisible();
});
