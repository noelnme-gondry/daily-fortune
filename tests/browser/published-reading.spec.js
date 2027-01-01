import { test, expect } from '@playwright/test';
import { buildChart, CATS, day } from '../../src/engine/index.js';
import { januarySite } from '../helpers/january.js';
test.use({storageState:{cookies:[], origins:[]}});

test.beforeEach(async ({context}) => context.route('https://**/*',r=>r.abort()));

test('320px 일간 요약은 두 줄의 점수를 가리지 않고 총운에 근거를 보존한다', async ({page,baseURL})=>{
  const at = '2027-01-01T12:00:00+09:00';
  const site = januarySite({site:baseURL,at});
  await page.clock.setFixedTime(new Date(at));
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route(baseURL + '/today/',route=>route.fulfill({contentType:'text/html',body:site.render('/today/')}));
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  const profile = {name:'가상봄',y:1993,m:6,d:7,gender:'F',calendar:'solar',noTime:true};
  await page.fill('#a-name',profile.name);
  await page.fill('#a-y',String(profile.y));
  for (const key of ['m','d']) await page.selectOption('#a-'+key,String(profile[key]));
  await page.check('[name=a-gender][value=F]');
  await page.check('#a-notime');
  await page.click('#tool-form [type=submit]');
  const picks = page.locator('.seven-picks a');
  await expect(picks).toHaveCount(8);
  await page.evaluate(()=>document.fonts.ready);
  expect(await picks.evaluateAll(links=>{
    const bottom = document.querySelector('.m-bottom').getBoundingClientRect().top;
    return links.every(link=>{
      const r = link.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && r.bottom <= bottom &&
        link.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    });
  })).toBe(true);
  const { overall } = day(buildChart(profile),{y:2027,m:1,d:1});
  await expect(page.locator('#reading-summary h2[data-result-heading]')).toHaveText(overall.headline);
  await picks.first().click();
  const lines = page.locator('#reading-summary .report-text > p, #daily-overall .overall-basis p:not([data-overall-basis])');
  expect((await lines.allTextContents()).join(' ')).toBe(overall.outlook);
  await expect(page.locator('#daily-overall [data-overall-basis]')).toHaveText(overall.text);
});

test('분야 선택, 월별 풀이와 모바일 복귀', async ({page})=>{
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await page.fill('#a-y','1990');
  await page.selectOption('#a-m','3');
  await page.selectOption('#a-d','13');
  await page.check('[name="a-gender"][value="M"]');
  await page.fill('#a-time','14:30');
  await page.click('#tool-form [type=submit]');
  const tiles = page.locator('.seven-picks a');
  await expect(tiles).toHaveCount(8);
  for(const width of [320,390,768,1024,1512]){
    await page.setViewportSize({width,height:900});
    const sizes = await tiles.evaluateAll(nodes=>nodes.map(n=>[n.offsetWidth,n.offsetHeight,n.scrollWidth]));
    expect(Math.max(...sizes.map(s=>s[0]))-Math.min(...sizes.map(s=>s[0]))).toBeLessThanOrEqual(1);
    expect(new Set(sizes.map(s=>s[1])).size).toBe(1);
    for(const [w,h,scroll] of sizes) {
      expect(scroll).toBeLessThanOrEqual(w+1);
      expect(Math.min(w,h)).toBeGreaterThanOrEqual(44);
    }
    const summary = await page.locator('#reading-summary .report-head').boundingBox();
    expect(summary.y + summary.height).toBeLessThanOrEqual((await tiles.first().boundingBox()).y);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  }
  await page.setViewportSize({width:390,height:844});
  for (const key of CATS) {
    const link = page.locator('.seven-picks [href="#reading-'+key+'"]');
    await link.click();
    await expect(page.locator('.seven-readings article:visible.daily-cat')).toHaveCount(1);
    const reading = page.locator('#reading-'+key);
    await expect(reading).toBeVisible();
    await expect(reading.locator('[data-daily-outlook]')).toHaveText(await link.locator('span').innerText());
    await expect(reading).not.toContainText(/함께 먹|끼니|메뉴를|주근거|골라 봐|undefined/);
    await expect(page.locator('#month-offer')).toHaveAttribute('data-reading-offer',key);
    await expect(page.locator('.three-months section')).toHaveCount(3);
    await expect(page.locator('.three-months .is-peak')).toHaveCount(1);
  }
  await page.goBack();
  await expect(page.locator('#reading-social')).toBeVisible();
  const social = page.locator('#reading-social');
  await expect(social.locator('[data-daily-action]')).toBeVisible();
  const basis = social.locator('[data-daily-basis]');
  await expect(basis).toBeHidden();
  await social.locator('.daily-evidence summary').press('Enter');
  await expect(basis).toBeVisible();
  if(process.env.FORTUNE_REVIEW_DIR) {
    await page.locator('.seven-picks a[href="#reading-love"]').click();
    await page.locator('.seven-readings').screenshot({style:'.site-head{visibility:hidden}',path:process.env.FORTUNE_REVIEW_DIR+'/mobile.png'});
    await page.setViewportSize({width:1512,height:950});
    await page.locator('.seven-readings').screenshot({style:'.site-head{visibility:hidden}',path:process.env.FORTUNE_REVIEW_DIR+'/desktop.png'});
  }
});

test('띠 페이지에서 저장한 사람을 바꾼 뒤 같은 화면과 7일 흐름을 유지한다',async ({page})=>{
  await page.goto('/tti/today/');
  await page.click('.profiles-tab');
  await page.click('[data-add-person]');
  await page.fill('#person-name','하늘');
  await page.fill('#person-y','1993');
  await page.selectOption('#person-m','5');
  await page.selectOption('#person-d','15');
  await page.check('[name="person-gender"][value="M"]');
  await page.check('#person-notime');
  await page.click('#person-editor [type=submit]');
  await page.click('[data-use-person]');
  await expect(page.locator('[data-active-reader]')).toContainText('하늘 · 닭띠');
  await expect(page).toHaveURL(/\/tti\/today\/$/);
  await page.click('[data-my-sign] a');
  await expect(page).toHaveURL(/\/tti\/today\/rooster\/$/);
  await expect(page.locator('.tti-daily-field')).toHaveCount(7);
  await expect(page.locator('.tti-week-list li')).toHaveCount(7);
  await page.goto('/tti/2027/rooster/');
  await expect(page.locator('[data-cohort]')).toHaveValue('1993');
  await expect(page.locator('[data-cohort-compare] tbody tr')).toHaveCount(12);
  await page.locator('[data-cohort]').selectOption('');
  await expect(page.locator('[data-cohort-compare]')).toBeHidden();
});
