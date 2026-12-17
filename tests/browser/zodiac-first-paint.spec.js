import { test, expect } from '@playwright/test';
import { createSite } from '../../src/site/render.js';
import { ANIMAL_SLUG, ttiDay, fmtDate } from '../../src/engine/index.js';
import { myodZodiacDetail } from '../../src/domain/myod-zodiac.js';

const now = Date.parse('2026-12-17T12:00:00+09:00');
const date = {y:2026,m:12,d:17};
const site = createSite({site:'http://127.0.0.1:4176',now,assets:{css:'/src/styles/main.css',js:'/src/client/main.js'}});
const path = i => '/tti/today/'+ANIMAL_SLUG[i]+'/';
const fields = '.tti-reading-headline,.tti-story,.tti-day-context,.tti-daily-field p';

test.use({viewport:{width:390,height:844},timezoneId:'Asia/Seoul'});
for (const first of [0,4,8]) test('12월 17일 지연 중 공개 원문·화면·새로고침·띠 링크 '+first, async ({page})=>{
  await page.clock.setFixedTime(new Date(now));
  await page.route('https://**/*',r=>r.abort());
  await page.route('**/tti/today/*/',route=>route.fulfill({
    contentType:'text/html; charset=utf-8',body:site.render(new URL(route.request().url()).pathname),
  }));
  let gate;
  await page.route('**/src/client/main.js*',async r=>{await gate;await r.continue();});
  for(let i=first;i<first+4;i++){
    const reading=ttiDay(i,date);
    const copy=myodZodiacDetail(reading,date,'today');
    const expected=[copy.title,copy.story,copy.context,...Object.values(copy.areas)];

    const article=page.locator('main article').filter({has:page.locator('.tti-story')});
    const capture=()=>article.locator(fields).allInnerTexts();
    let release;
    gate=new Promise(resolve=>{release=resolve;});
    const response=await page.goto(path(i),{waitUntil:'commit'});
    let delayed,source;
    try {
      await expect(article.locator('.tti-story')).toBeVisible();
      await article.locator('.tti-story').scrollIntoViewIfNeeded();
      await expect(article.locator('.tti-story')).toBeInViewport();
      // Hold the actual entry request across multiple paints, even on a warm cache.
      await page.waitForTimeout(500);
      delayed=await capture();
      source=await page.evaluate(([html,selector])=>[...new DOMParser().parseFromString(html,'text/html').querySelector('main article .tti-story').closest('article').querySelectorAll(selector)].map(n=>n.textContent),[await response.text(),fields]);
    } finally {release();}
    await page.waitForLoadState('load');
    const ready=await capture();
    await page.reload();
    const reload=await capture();
    await page.goto(path((i+1)%12));
    await page.locator('main .chips a[href="'+path(i)+'"]').first().click();
    await expect(article.locator('.tti-story')).toHaveText(copy.story);
    const linked=await capture();
    await expect(page.locator('.m-daily')).toContainText(fmtDate(date)+' · '+reading.score+'점');
    if (process.env.ZODIAC_AUDIT) console.log('ZODIAC',JSON.stringify({i,score:reading.score,source,delayed,ready,reload,linked,expected}));
    for (const texts of [source,delayed,ready,reload,linked]) expect.soft(texts).toEqual(expected);
  }
});
