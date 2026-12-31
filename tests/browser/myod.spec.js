import { test, expect } from '@playwright/test';
import { buildChart, day, yearMonths, week, todayKST, isoDate, addDays } from '../../src/engine/index.js';
import { bookPromotion } from '../../src/site/book-promotion.js';
import { DESIGN_KEY } from './helpers/design.js';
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
async function expectLuckyTitles(root, title) {
  const notes = root.locator('.daily-cat:visible .letter-notes:not([open]) > summary');
  if (await notes.count()) await notes.click();
  await expect(root.getByRole('complementary', { name: title, exact: true })).toHaveCount(await root.locator('.seven-picks').count() ? 1 : 7);
  await expect(root.locator('.m-symbols strong')).toHaveText(Array(7).fill('✦ ' + title));
}

test('B 개인 운세는 탭 임시 입력, 일곱 가지 상황과 실제 운세책 한 페이지를 이어 준다', async ({ page }) => {
  await seed(page, 'B');
  await page.goto('/today/');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('a[href="#today-birth-time-comparison"]')).toBeVisible();
  const inputLead = page.locator('.calculator-intro .lead');
  await expect(inputLead).toHaveText('생년월일로 오늘의 총운과 일곱 분야를 살펴보세요.');
  await expect(inputLead).toBeVisible();
  const form = page.locator('#tool-form');
  await expect(form.locator('.m-remember')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.result-empty, .info-panels:visible, [data-delete-profile]:visible')).toHaveCount(0);
  await page.locator('.m-reading-info > summary').click();
  await expect(page.locator('.info-panels')).toBeVisible();
  await page.locator('.m-reading-info > summary').click();
  await expect(form.locator('#save-device')).not.toBeChecked();
  await form.locator('#a-y').fill('1990');
  await form.locator('#a-m').selectOption('5');
  await form.locator('#a-d').selectOption('8');
  await form.locator('[name="a-gender"][value="M"]').check();
  await form.locator('#a-time').fill('14:30');
  await form.locator('#a-name').fill('하늘');
  await form.locator('[type=submit]').click();
  await expect(page.locator('#result .seven-picks a')).toHaveCount(8);
  await expect(page.locator('.seven-readings > .daily-cat:visible')).toHaveCount(1);
  await expect(inputLead).toBeHidden();
  await expect(page.locator('.m-public-reading')).not.toHaveAttribute('open', '');
  await expect(page.locator('#public-example')).toBeHidden();
  await expect(page.locator('#today-birth-time-comparison')).toBeHidden();
  await page.locator('.m-public-reading > summary').click();
  await expect(page.locator('#public-example')).toBeVisible();
  await expect(page.locator('#today-birth-time-comparison')).toBeVisible();
  await page.locator('.m-public-reading > summary').click();
  await expectLuckyTitles(page.locator('#result'), '오늘의 행운 조합');
  await expect(page.locator('#result .m-symbols dt')).toHaveCount(21);
  await expect(page.locator('#result .m-daily-advice[data-daily-action]')).toHaveCount(7);
  await expect(page.locator('#result .m-tickets b')).toHaveCount(14);
  expect(await page.locator('#result .m-symbols').evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth))).toBe(true);
  await expect(page.locator('#result .reading-controls, #result [data-save-result], #result .chart-relations')).toHaveCount(0);
  await expect(page.locator('.m-profile-actions button')).toHaveCount(2);
  const active = page.locator('.seven-picks [aria-current]');
  await expect(active).toHaveCSS('text-decoration-line', 'none');
  await expect(active).toHaveCSS('background-color', 'rgb(40, 72, 221)');
  await expect(form).toBeHidden();
  const banner = page.locator('.seven-readings + [data-reading-offer]');
  await expect(banner).toHaveCount(1);
  await expect(page.locator('[data-reading-offer]')).toHaveCount(1);
  await expect(banner.locator('.strip-bars button:visible')).toHaveCount(12);
  await expect(banner.locator('details, dialog')).toHaveCount(0);
  await expect(banner.locator('[data-compare]')).toHaveAttribute('href', '/shop/bundle/#book-contents');
  const chartForDay = buildChart({y:1990,m:5,d:8,time:'14:30',timeMode:'exact',calendar:'solar',gender:'M',leap:false});
  const best = day(chartForDay, todayKST()).cats.reduce((a,b) => a.score >= b.score ? a : b);
  await expect(banner).toHaveAttribute('data-reading-offer', best.key);
  const months = yearMonths(chartForDay, Number(await page.locator('template[data-daily-premium]').getAttribute('data-daily-premium')), { areaReadings: true });
  for (const key of new Set([best.key, 'money', 'health', 'study'])) {
    if (key !== best.key) await page.locator(`.seven-picks a[href="#reading-${key}"]`).click();
    const rows = months.map(m => m.cats.find(c => c.key === key));
    const peak = rows.reduce((a,b) => a.score >= b.score ? a : b);
    await expect(banner).toHaveAttribute('data-reading-offer', key);
    await expect(banner.locator('[data-month-reading]')).toHaveText(peak.text);
    await expect(banner.locator('.strip-bars [aria-pressed=true] strong')).toHaveText(String(peak.score));
    // 최고 달이 아닌 달은 한 문장만 보여 주고 책으로 잇는다.
    const other = rows.indexOf(peak) === 0 ? 1 : 0;
    await banner.locator(`.strip-bars [data-month="${other + 1}"]`).click();
    await expect(banner.locator('.month-lock a')).toHaveAttribute('href', '/shop/bundle/#report-start');
    await expect(banner.locator('[data-month-reading]')).toHaveText(rows[other].text.split(/(?<=[.!?]) /)[1]);
    await banner.locator(`.strip-bars [data-month="${rows.indexOf(peak) + 1}"]`).click();
    await expect(banner.locator('.month-lock')).toHaveCount(0);
    await expect(banner.locator('.strip-bars [aria-pressed=true]')).toHaveAttribute('data-month',String(rows.indexOf(peak)+1));
  }
  await expect(page.locator('.m-chart .evidence-grid article')).toHaveCount(4);
  await expect(page.locator('.m-pillars table').first()).toBeHidden();
  await page.locator('.m-pillars summary').first().click();
  await expect(page.locator('.m-pillars table').first()).toBeVisible();
  for (const width of [320, 390, 1050]) {
    await page.setViewportSize({ width, height: 870 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await banner.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const rows = await page.locator('.m-chart .evidence-grid article').evaluateAll(nodes => nodes.map(n => n.offsetTop));
    expect(rows[0]).toBe(rows[1]);
    expect(rows[2]).toBe(rows[3]);
    expect(rows[2]).toBeGreaterThan(rows[0]);
  }
  await page.goto('/today/?example#today-birth-time-comparison');
  await expect(page.locator('#tool')).toHaveClass(/has-result/);
  await expect(page.locator('#today-birth-time-comparison')).toBeVisible();
  await expect(page.locator('#public-example')).toBeVisible();
  const currentArea = await active.getAttribute('href');
  const tomorrowLink = page.locator('.period-switch a[href*="/tomorrow/"]');
  await expect(tomorrowLink).toHaveAttribute('href', '/tomorrow/' + currentArea);
  await tomorrowLink.click();
  await expect(active).toHaveAttribute('href', currentArea);
  await expect(page.locator('#m-page-title')).toContainText('하늘의 운세책');
  await expectLuckyTitles(page.locator('#result'), '내일의 행운 조합');
  await expect(form).toBeHidden();
  await expect(page.locator('.calculator-intro .m-input-lead')).toHaveCount(0);
  await page.locator('.m-profile-actions [data-edit-profile]').click();
  await expect(form.locator('#a-saved-person')).toHaveValue('recent');
  await form.locator('#a-saved-person').selectOption('');
  await form.locator('#a-saved-person').selectOption('recent');
  await expect(form.locator('#a-name')).toHaveValue('하늘');
  await expect(form.locator('#a-d')).toHaveValue('8');
  await form.locator('#a-name').fill('열매');
  await form.locator('.m-remember').click();
  await expect(form.locator('.m-remember')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#result')).toBeHidden();
  await form.locator('[type=submit]').click();
  await expect(page.locator('#m-page-title')).toContainText('열매의 운세책');
  await expect(page.locator('[data-profile-coach]')).toBeVisible();
  await page.locator('[data-dismiss-profile-guide]').click();
  await page.locator('.m-profile-actions [data-manage-profiles]').click();
  await expect(page.locator('#profile-manager')).toContainText('열매');
  await expect(page.locator('#profile-manager .m-orders')).toHaveAttribute('href', '/shop/orders/');
  await expect(page.locator('.profiles-tab')).toHaveText('마이페이지');
  await page.keyboard.press('Escape');
  for (const period of ['week', 'month']) {
    await page.goto('/' + period + '/');
    if (period === 'week') {
      const readings = page.locator('#result .cats .cat > p:not(.muted, [data-life-stage])');
      await expect(readings).toHaveCount(7);
      const today=todayKST();
      const chart=buildChart({y:1990,m:5,d:8,time:'14:30',timeMode:'exact',calendar:'solar',gender:'M',leap:false});
      const expected=week(chart,today,{published:true,today});
      const dates=await page.locator('#result .week [data-reading-date]').evaluateAll(nodes=>nodes.map(n=>n.dataset.readingDate));
      const day=new Date(Date.UTC(today.y,today.m-1,today.d)).getUTCDay();
      const monday=addDays(today,-((day+6)%7));
      expect(dates).toEqual(Array.from({length:7},(_,i)=>isoDate(addDays(monday,i))));
      const cards=page.locator('#result .cats .cat');
      await expect(cards.locator('h3')).toHaveText(expected.cats.map(c=>c.name));
      await expect(cards.locator('.num')).toHaveText(expected.cats.map(c=>String(c.score)));
      await expect(readings).toHaveText(expected.cats.map(c=>c.text));
      const scoreLines=page.locator('#result .cats .cat > p.muted');
      await expect(scoreLines).toHaveCount(7);
      const scoreTexts=await scoreLines.allTextContents();
      for (const [i,reading] of (await readings.allTextContents()).entries()) {
        const line=scoreTexts[i];
        const values=expected.days.map(d=>d.cats[i]);
        expect(reading).toMatch(/요\.|니다\./);
        expect(reading).not.toMatch(/해 봐\.|끼니|메뉴|undefined|NaN/);
        for (const extreme of new Set([Math.min(...values),Math.max(...values)])) {
          expect(line).toContain(extreme+'점');
          if (Math.min(...values)!==Math.max(...values)) {
            const names=expected.days.filter((_,j)=>values[j]===extreme).map(d=>d.label+'요일');
            expect(line).toContain(names.join('·'));
          }
        }
      }
    }
    const dates = page.locator('#result [data-reading-date]');
    for (const button of [dates.first(), dates.last()]) {
      const [, m, d] = (await button.getAttribute('data-reading-date')).split('-').map(Number);
      await button.click();
      await expectLuckyTitles(page.locator('#calendar-day-detail'), `${m}월 ${d}일 행운 조합`);
    }
  }
  await page.goto('/today/');
  await expect(page.locator('#result .seven-picks a')).toHaveCount(8);
  await expect(page.locator('.seven-readings > .daily-cat:visible')).toHaveCount(1);
  await expect(inputLead).toBeHidden();
  await page.locator('.m-profile-actions [data-edit-profile]').click();
  await expect(inputLead).toBeVisible();
  await page.goto('/');
  await expect(page.locator('#result .recipient')).toContainText('열매');
  await expect(page.locator('[data-active-reader]')).toContainText('열매');
  await expect(page.locator('#tool-form')).toBeHidden();
  expect(JSON.stringify(await page.evaluate(() => window.events))).not.toMatch(/하늘|열매|1990/);
});

for(const variant of ['A','B']) test(`기존 ${variant} 방문자도 M.Y.O.D를 보고 실험 데이터는 보내지 않는다`,async ({page})=>{
  await page.addInitScript(value=>localStorage.setItem('myod:design:myod_v1',value),variant);
  await page.goto('/');
  await expect(page.locator('.m-home')).toBeVisible();
  await expect(page.locator('#tool-form')).toBeHidden();
  expect(await page.evaluate(()=>localStorage.getItem('myod:design:myod_v1'))).toBeNull();
  await page.goto('/en/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await expect(page.locator('.calculator-intro .lead')).toHaveText('Explore today through your birth chart.');
  await expect(page.locator('html')).toHaveAttribute('data-design','B');
  await page.locator('#a-y').fill('1990');
  const events = await page.evaluate(()=>window.events);
  expect(events.filter(e=>e.name==='design_exposure')).toHaveLength(0);
  expect(events.some(e=>e.name==='calc_start')).toBeTruthy();
  expect(JSON.stringify(events)).not.toMatch(/design_variant|design_experiment/);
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
  const pick = prefix ? 'career' : await page.locator('.m-sample').getAttribute('data-pick');
  await expect(page.locator(`.m-featured-area [data-example-area-score="${pick}"]`)).toBeVisible();
  await expect(page.locator('.m-questions p:visible')).toHaveCount(0);
  const faq = page.locator('.m-questions summary').first();
  await faq.press('Enter');
  await expect(page.locator('.m-questions p').first()).toBeVisible();
  expect(await page.locator('.m-questions p').allTextContents()).toEqual(answers);
  await faq.press('Space');
  expect(await page.evaluate(()=>window.events.filter(e=>e.name==='faq_open').length)).toBe(1);
  for (const part of ['.m-sample','.m-resources','.m-directory']) await page.locator(part+' summary').press('Enter');
  await expect(page.locator('.m-sample dd:visible')).toHaveCount(7);
  if (prefix) expect(await values()).toEqual(original);
  else {
    // Only the selected area's prose changes. All scores and remaining areas stay intact.
    const featured = await page.locator('.m-featured-area .num').innerText();
    const featuredIndex = ['career','money','love','move','health','social','study'].indexOf(pick);
    expect(featured).toBe(original[1 + 2 * featuredIndex]);
    original.splice(1 + 2 * featuredIndex, 2);
    const [overall, , copy, ...rest] = await values();
    expect([overall, ...rest]).toEqual(original);
    expect(copy).toEqual(await page.locator('.m-sample').getAttribute('data-pick-copy'));
  }
  const visible = await page.locator('main a:visible, .site-foot a:visible').evaluateAll(nodes=>nodes.map(a=>a.href));
  await expect(page.locator('.site-foot a[href$="/shop/orders/"]')).toHaveCount(0);
  await page.locator('.profiles-tab').click();
  const orders = page.locator('#profile-manager .m-orders');
  await expect(orders).toBeVisible();
  await expect(orders).toHaveAttribute('href', prefix + '/shop/orders/');
  expect([...visible, await orders.evaluate(a => a.href)]).toEqual(expect.arrayContaining(links));
  await orders.press('Escape');
  await expect(page.locator('#profile-manager')).toBeHidden();
  for (const width of [320,390,768,1024]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.locator('.m-sample-start').click();
  await expect(page).toHaveURL(new RegExp(prefix + '/today/$'));
  await expect(page.locator('#tool-form')).toBeVisible();
});
test('저장 거부 시 M.Y.O.D을 사용하고 실험 노출로 기록하지 않는다',async ({page})=>{
  await page.addInitScript(()=>{ Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked');}}); });
  await page.goto('/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true');
  await expect(page.locator('.m-home')).toBeVisible();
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

test('한국어 홈에선 유효한 저장 정보가 있을 때만 두 진입 버튼에서 바로 열기', async ({ page }) => {
  await seed(page, 'B');
  const labels = page.locator('[data-start-label]');
  const defaultTitle = '내 생일로 오늘 운세 열기';
  await expect(labels).toHaveText([defaultTitle, defaultTitle]);
  const person = { y: 1990, m: 5, d: 17, calendar: 'solar', gender: 'M', noTime: true };
  await page.evaluate(async p => {
    const { save } = await import('/src/client/profile.js');
    await save('a', p);
    sessionStorage.removeItem('ohaeng:profile');
  }, person);
  await page.reload();
  await expect(labels).toHaveText(['내 운세 바로 보기', '내 운세 바로 보기']);
  await expect(page.locator('.m-hero')).toBeHidden();
  await expect(page.locator('.m-profile-actions')).toBeVisible();
  await expect(page.locator('#result .seven-picks')).toBeVisible();
  await page.evaluate(p => {
    sessionStorage.setItem('ohaeng:profile', JSON.stringify({ ...p, m: 2, d: 31 }));
    document.dispatchEvent(new window.CustomEvent('profiles-changed'));
  }, person);
  await expect(labels).toHaveText([defaultTitle, defaultTitle]);
});

test('푸터 링크와 운영 정보는 좁은 화면에서도 항목 단위로 정렬한다', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('.site-foot');
  const links = footer.locator('.m-site-links a');
  await expect(links).toHaveCount(5);
  await expect(footer.locator('.foot-meta a')).toHaveAttribute('href', /^mailto:/);
  for (const width of [320, 360, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const rows = await links.evaluateAll(items => items.map(item => item.offsetTop));
    expect(new Set(rows).size).toBe(width < 600 ? 2 : 1);
    expect(await footer.locator('.m-site-links a, .foot-meta > *').evaluateAll(items =>
      items.every(item => item.offsetHeight < 2 * parseFloat(window.getComputedStyle(item).lineHeight) &&
        item.getBoundingClientRect().right <= window.innerWidth))).toBe(true);
  }
});

test('운세책 시즌 문구에서 같은 상품과 주문 단계로 연결된다', async ({ page }) => {
  const { menu, title, description } = bookPromotion(todayKST());
  await page.goto('/');
  const banner = page.locator('.m-banner');
  await expect(banner.locator('b')).toHaveText(title);
  await expect(banner).toContainText(description.split('<br>')[0]);
  await page.setViewportSize({ width: 861, height: 900 });
  const link = page.locator('.m-top [data-premium-menu]');
  await expect(link).toBeVisible();
  await expect(link).toHaveText(menu);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(861);
  await link.click();
  await expect(page).toHaveURL(/\/shop\/bundle\/$/);
  await page.goto('/shop/');
  const book = page.locator('.m-book-link[href="/shop/bundle/"]');
  await expect(book).toHaveText(title);
  await book.click();
  await expect(page.locator('.book-product-title h1')).toHaveText(title);
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('link', { name: '주문서 작성하기 · 990원', exact: true }).click();
  await expect(page.locator('#purchase-form')).toBeVisible();
});

test('홈 하단 전체 보기와 복구 모드 상품 목차, 선택 경로', async ({ page }) => {
  await seed(page, 'B');
  await expect(page.locator('.m-picks small span + em')).toHaveText('예시');
  await expect(page.locator('.m-picks')).not.toContainText('↗');
  await expect(page.locator('.m-zodiac [data-rank]').first()).toBeVisible();
  await expect(page.locator('.m-banner')).toHaveAttribute('href', '/shop/bundle/');
  const all = page.locator('.m-link[href="/shop/"]');
  await expect(all).toHaveAttribute('data-ga-cta', 'card');
  await expect(all).toHaveAccessibleName('운세책 · 궁합 전체 보기');
  await all.press('Enter');
  await expect(page.locator('h1')).toHaveText('운세책 · 궁합');
  await expect(page.locator('.m-catalog-card details')).toHaveCount(0);
  for (const width of [320, 360, 390, 430, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator('.m-contents li p:visible')).toHaveCount(11);
    const boxes = await page.locator('.m-catalog-card').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
    expect(boxes[0].y === boxes[1].y).toBe(width > 740);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByRole('link', { name: '궁합', exact: true }).and(page.locator('.m-book-link')).press('Enter');
  await expect(page).toHaveURL(/\/shop\/compatibility\/$/);
  await expect(page.locator('.m-contents li:visible')).toHaveCount(7);
  await expect(page.locator('details.shop-contents')).toHaveCount(0);
});

test('공개 방문자는 개인 입력 없이 날짜별 계산 근거와 예시를 읽을 수 있다', async ({ page }) => {
  for (const prefix of ['', '/en']) {
    for (const path of ['/today/', '/tomorrow/', '/week/', '/month/', `/year/${todayKST().y}/`]) {
      await page.goto(prefix + path);
      await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
      await expect(page.locator('#tool-form')).toBeVisible();
      await expect(page.locator('#public-example')).toBeVisible();
      await expect(page.locator('main .daybox')).toBeVisible();
      if (path === '/today/') {
        await expect(page.locator('#today-birth-time-comparison')).toBeVisible();
        await expect(page.locator('main a[href="#today-birth-time-comparison"]')).toBeVisible();
      }
      if (path === '/tomorrow/') {
        await expect(page.locator('#tomorrow-zodiac-comparison')).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  }
});
