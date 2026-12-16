import { test, expect } from '@playwright/test';
import { DESIGN_KEY } from '../../src/domain/design-experiment.js';
import { buildChart, lifeStory } from '../../src/engine/index.js';
import { characterCode, shareUrl } from '../../src/site/share-codec.js';
import { withLanguage } from '../../src/i18n/runtime.js';
import { myodCharacterTitle } from '../../src/content/myod-character-names.js';
import { EXAMPLE_INPUT } from '../../src/site/public-examples.js';

const person = { y:1990, m:5, d:14, calendar:'solar', gender:'F', time:'14:30', timeMode:'exact' };
const date = { y:2026, m:12, d:16 };
const { stages, arc } = lifeStory(buildChart(person), date);
const codes = stages.map(s => characterCode(s.character.adj,s.character.portrait)).join(',');
for (const [lang,variant] of [['ko','B'],['ko','A'],['en','B']]) {
  test(`인생 캐릭터 ${lang} ${variant} 카드, 상세, 예시와 기존 공유 주소`, async ({page}) => {
    const prefix = lang === 'ko' ? '' : '/en';
    const transform = lang === 'ko' && variant === 'B' ? myodCharacterTitle : undefined;
    const titles = p => withLanguage(lang, () => lifeStory(buildChart(p), date, transform).stages.map(s => s.character.full));
    const expected = titles(person);
    await page.route('https://**/*', route => route.abort());
    await page.addInitScript(([key,arm,p]) => {
      localStorage.setItem(key, arm);
      sessionStorage.setItem('ohaeng:profile', JSON.stringify(p));
    }, [DESIGN_KEY, variant, person]);
    await page.setViewportSize({width:320,height:840});
    await page.goto(prefix+'/life-story/');
    await expect(page.locator('.chapter-card b')).toHaveText(expected);
    await expect(page.locator('#public-example tbody td:nth-child(2)')).toHaveText(titles(EXAMPLE_INPUT));
    if (transform) {
      await page.locator('.chapter-card').first().press('Enter');
      await expect(page.locator('.character-dialog[open] h2')).toHaveText('태엽을 감는 꼬마 발명가');
      await expect(page.locator('.character-dialog[open] .chapter-story')).toContainText('태엽을 감는 꼬마 발명가');
      await page.keyboard.press('Escape');
    }
    const card = page.locator('.chapter-card').nth(1);
    await card.press('Enter');
    const dialog = page.locator('.character-dialog[open]');
    await expect(dialog.locator('h2')).toHaveText(expected[1]);
    await expect(dialog.locator('.chapter-story')).toContainText(expected[1]);
    await expect(dialog.locator('img').first()).toHaveAttribute('alt',new RegExp(expected[1]));
    if (transform) await expect(dialog.locator('.portrait-caption')).toHaveText('여정 · 번뜩이는 말솜씨');
    await page.keyboard.press('Escape');
    await page.goto(prefix+shareUrl('',{k:'story',a:arc.key,c:codes}));
    await expect(page.locator('.sc-lines dd')).toHaveText(expected);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
