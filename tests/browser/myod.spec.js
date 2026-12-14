import { test, expect } from '@playwright/test';
import { DESIGN_KEY, DESIGN_ID } from '../../src/domain/design-experiment.js';
import { contrastRatios } from './helpers/contrast.js';

test.use({ storageState: { cookies: [], origins: [] }, viewport: {width:390,height:844} });
test.beforeEach(async ({context}) => {
  await context.route('https://**/*', r=>r.abort());
  await context.addInitScript(() => {
    window.events = [];
    window.gtag = (op,name,params) => { if(op==='event') window.events.push({name,params}); };
  });
});
async function seed(page, variant) {
  await page.goto('/');
  await page.evaluate(([key,value])=>localStorage.setItem(key,value),[DESIGN_KEY,variant]);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design',variant);
}
for(const variant of ['A','B']) test(`디자인 ${variant} 유지와 기본 이벤트의 실험군 전송`,async ({page})=>{
  await seed(page,variant);
  await expect(page.locator(variant==='A' ? '#tool-form' : '.m-home')).toBeVisible();
  await expect(page.locator(variant==='A' ? '.m-home' : '#tool-form')).toBeHidden();
  await page.goto('/en/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await expect(page.locator('html')).toHaveAttribute('data-design',variant);
  await page.locator('#a-y').fill('1990');
  const events = await page.evaluate(()=>window.events);
  expect(events.filter(e=>e.name==='design_exposure')).toHaveLength(1);
  expect(events.some(e=>e.name==='calc_start')).toBeTruthy();
  for(const {params} of events) expect(params).toMatchObject({design_variant:variant,design_experiment:DESIGN_ID});
  expect(JSON.stringify(events)).not.toContain('1990');
});
for (const prefix of ['', '/en']) test(`M.Y.O.D 홈 맛보기와 접힌 안내에서 기존 풀이와 링크 유지 ${prefix || 'ko'}`, async ({page})=>{
  await seed(page,'A');
  await page.goto(prefix + '/');
  await expect(page.locator('.home-reading dd:visible')).toHaveCount(7);
  await expect(page.locator('.home-intro')).toBeVisible();
  const values = () => page.locator('.home-reading [data-example-score], .home-reading [data-example-area-score], .home-reading dd').allTextContents();
  const original = await values();
  const answers = await page.locator('.faq-item p').allTextContents();
  const links = await page.locator('.home-services a,.reading-guides a,.reading-guide-links a,.foot-groups a').evaluateAll(nodes=>nodes.map(a=>a.href));
  await page.evaluate(key=>localStorage.setItem(key,'B'),DESIGN_KEY);
  await page.reload();
  await expect(page.locator('.m-sample')).toBeVisible();
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('.m-sample dd:visible')).toHaveCount(1);
  await expect(page.locator('.m-sample [data-example-area-score="career"]')).toBeVisible();
  await expect(page.locator('.m-questions p:visible')).toHaveCount(0);
  const faq = page.locator('.m-questions summary').first();
  await faq.press('Enter');
  await expect(page.locator('.m-questions p').first()).toBeVisible();
  expect(await page.locator('.m-questions p').allTextContents()).toEqual(answers);
  await faq.press('Space');
  expect(await page.evaluate(()=>window.events.filter(e=>e.name==='faq_open' && e.params.design_variant==='B').length)).toBe(1);
  for (const part of ['.m-sample','.m-resources','.m-directory']) await page.locator(part+' summary').press('Enter');
  await expect(page.locator('.m-sample dd:visible')).toHaveCount(7);
  expect(await values()).toEqual(original);
  const visible = await page.locator('main a:visible, .site-foot a:visible').evaluateAll(nodes=>nodes.map(a=>a.href));
  expect(visible).toEqual(expect.arrayContaining(links));
  for (const width of [320,390,768,1024]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.locator('.m-sample-start').click();
  await expect(page).toHaveURL(new RegExp(prefix + '/today/$'));
  await expect(page.locator('#tool-form')).toBeVisible();
});
test('저장 거부 시 원본을 사용하고 실험 노출로 기록하지 않는다',async ({page})=>{
  await page.addInitScript(()=>{ Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked');}}); });
  await page.goto('/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await expect(page.locator('#tool-form')).toBeVisible();
  expect(await page.evaluate(()=>window.events.some(e=>e.name==='design_exposure'))).toBe(false);
});
test('띠별 상세의 모듈 로딩 전에 궁합으로 이동해도 선택한 띠가 유지된다',async ({page})=>{
  await seed(page,'B');
  const blockModules = route => route.request().resourceType()==='script' ? route.abort() : route.fallback();
  await page.route('**/*',blockModules);
  await page.goto('/tti/today/tiger/');
  await page.unroute('**/*',blockModules);
  await page.locator('.tti-nav a[href="/tti/compatibility/"]').click();
  await expect(page.locator('.m-pair select').first()).toHaveValue('tiger');
});
test('M.Y.O.D 홈, 띠별 상세, 궁합, 운세책과 목차',async ({page})=>{
  await seed(page,'B');
  await expect(page.locator('.m-zodiac a')).toHaveCount(12);
  await expect(page.locator('.m-picks a')).toHaveCount(4);
  await page.locator('.m-zodiac a[href$="/tiger/"]').click();
  await expect(page.locator('.m-daily')).toHaveAttribute('data-sign','tiger');
  await page.locator('.tti-nav a[href="/tti/compatibility/"]').click();
  await expect(page.locator('.m-pair select').first()).toHaveValue('tiger');
  await page.locator('.m-pair select').last().selectOption('pig');
  await expect(page.locator('.m-match')).toContainText('호랑이띠 × 돼지띠');
  await page.locator('.brand').click();
  await page.locator('.m-banner').click();
  await expect(page.locator('.book-chapters button')).toHaveCount(4);
  expect((await contrastRatios(page.locator('.book-product-head h1')))[0]).toBeGreaterThan(4.5);
  await page.locator('[data-book-chapter="year"]').click();
  await expect(page.locator('[data-book-samples]')).toBeVisible();
});
test('랭킹 공개, 실제 저장 일주, 공동 순위와 60개 항목, 인생 캐릭터',async ({page})=>{
  await seed(page,'B');
  await page.locator('.m-ranks a').first().click();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await page.locator('#a-y').fill('1990');
  await page.locator('#a-m').selectOption('5');
  await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="M"]').check();
  await page.locator('#a-time').fill('14:30');
  await page.locator('#tool-form [type=submit]').click();
  await page.locator('[data-rank-reveal]').click();
  await expect(page.locator('.rank-identity img')).toHaveAttribute('src',/myod\/cast/);
  await expect(page.locator('.m-cat-score')).toHaveCount(5);
  await page.locator('.m-ilju-link').click();
  await expect(page.locator('.m-current')).toContainText('임오일주');
  await expect(page.locator('.m-current')).toContainText('23위');
  await expect(page.locator('.m-rows')).toContainText('공동 7위');
  for(let i=0;i<6;i++){
    await page.locator('.m-pages button').nth(i).click();
    await expect(page.locator('.m-rows button')).toHaveCount(10);
    await expect(page.locator('.m-rows button').first()).toHaveAttribute('data-choose',String(i*10));
  }
  await page.locator('.m-find button').click();
  await expect(page.locator('.m-rows [aria-pressed=true]')).toContainText('임오일주');
  await page.goto('/life-story/');
  await expect(page.locator('.chapter-grid img[src*="/myod/cast/"]')).toHaveCount(9);
});
