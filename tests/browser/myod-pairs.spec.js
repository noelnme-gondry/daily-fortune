import { test, expect } from '@playwright/test';
import { DESIGN_KEY } from '../../src/domain/design-experiment.js';
import { ANIMAL_SLUG, ttiCompat } from '../../src/engine/index.js';
import { animalName } from '../../src/i18n/terms.js';
import { pairStories } from '../../src/content/myod-pairs.js';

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
});
