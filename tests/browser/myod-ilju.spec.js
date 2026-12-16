import { test, expect } from '@playwright/test';
import { DESIGN_KEY } from '../../src/domain/design-experiment.js';
import { ILJU_TAG } from '../../src/content/knowledge.js';

test('한국어 B안의 일주 별칭과 풀이가 랭킹·목록·상세·공유에서 이어진다', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'B'), DESIGN_KEY);
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('/saju/ilju-ranking/');
  const current = page.locator('.m-current a');
  await expect(current).toBeVisible();
  const select = page.locator('.m-find select');
  const links = page.locator('a[data-pillar]');
  const data = await links.evaluateAll(nodes => nodes.map(a => ({
    href: a.getAttribute('href'), name: a.dataset.label, score: a.closest('tr').cells[2].textContent,
  })));
  expect(data).toHaveLength(60);
  await expect(current.locator('.m-ilju-copy')).toHaveCSS('text-align', 'left');
  const seen = new Map();
  for (const [index, row] of data.entries()) {
    await select.selectOption(String(index));
    await expect(current).toHaveAttribute('href', row.href);
    const alias = await current.locator('.m-ilju-alias').textContent({ timeout: 2000 });
    expect(alias).not.toMatch(/사람$/);
    await expect(page.locator('.m-current > div')).toContainText(row.name);
    await expect(page.locator('.m-current > div')).toContainText(row.score + '점');
    seen.set(row.href, await current.locator('.m-ilju-copy').textContent());
  }
  await select.selectOption(String(data.findIndex(row => row.name === '갑자일주')));
  await expect(current).toContainText('지혜로 길을 여는 개척자');
  await current.click();
  await expect(page.locator('.page-hero .m-ilju-copy')).toHaveText(seen.get('/saju/ilju/gapja/'));
  await expect(page.locator('.page-hero')).toContainText('겨울 강가에 우뚝 선 큰 나무');
  await expect(page.locator('.page-hero')).toContainText('12운성');
  for (const path of ['/saju/ilju/', '/saju/ilgan/gap/']) {
    await page.goto(path);
    const items = page.locator('li:has(.m-ilju-copy)');
    await expect(items).toHaveCount(path.endsWith('gap/') ? 6 : 60);
    const list = await items.evaluateAll(nodes => nodes.map(li => [
      li.querySelector('a').getAttribute('href'), li.querySelector('.m-ilju-copy').textContent,
    ]));
    for (const [href, copy] of list) expect(copy).toBe(seen.get(href));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await page.goto('/share/?k=manse&i=gapja');
  await expect(page.locator('.share-card .m-ilju-copy')).toHaveText(seen.get('/saju/ilju/gapja/'));
});

test('한국어 A안과 영어 B안은 원래 일주 소개를 유지한다', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, location.pathname.startsWith('/en/') ? 'B' : 'A'), DESIGN_KEY);
  await page.goto('/saju/ilju/gapja/');
  await expect(page.locator('.page-hero')).toContainText(ILJU_TAG[0]);
  await page.goto('/en/saju/ilju-ranking/');
  await expect(page.locator('.m-current a')).toBeVisible();
  await expect(page.locator('.m-current a')).not.toContainText(/[가-힣]/);
  await expect(page.locator('.m-ilju-copy')).toHaveCount(0);
});
