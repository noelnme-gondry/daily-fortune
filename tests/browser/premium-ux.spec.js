import { bookPromotion } from '../../src/site/book-promotion.js';
import { test, expect } from '@playwright/test';
import { todayKST } from '../../src/engine/index.js';
import { calculateTojeong } from '../../src/domain/tojeong.js';

const first = { name: '첫 예시', gender: 'F', calendar: 'solar', y: 1990, m: 5, d: 17, timeMode: 'exact', time: '12:00', noTime: false };
const second = { ...first, name: '다음 예시', y: 1985, m: 12, d: 31 };
const ready = async page => expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
async function seed(page) {
  await page.goto('/today/'); await ready(page);
  const ids = await page.evaluate(async ({ first, second }) => {
    const p = await import('/src/client/profile.js');
    const a = await p.save('a', first), b = await p.savePerson(second);
    await p.consumeProfileGuide();
    return [a.profileId, b.id];
  }, { first, second });
  await page.reload(); await ready(page);
  return ids;
}
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**/*', route => route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
for (const width of [320, 390, 768, 1440]) test(`${width}px: 사람 선택·직접 입력은 기존 결과를 유지하고 보기 버튼으로 적용·접기·스크롤한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  const [, id] = await seed(page);
  const result = page.locator('#result');
  await expect(page.locator('#tool-form')).toBeHidden();
  await expect(result.locator('.applied-profile')).toContainText(first.name);
  const original = await result.textContent();
  await result.locator('[data-edit-profile]').click();
  await page.locator('#a-saved-person').selectOption(id);
  await expect(page.locator('#a-y')).toHaveValue(String(second.y));
  expect(await result.textContent()).toBe(original);
  expect(await page.evaluate(async () => (await import('/src/client/profile.js')).sessionLoad('a').y)).toBe(first.y);
  await page.locator('#a-saved-person').selectOption('');
  await expect(page.locator('#a-y')).toHaveValue('');
  expect(await result.textContent()).toBe(original);
  await page.locator('#a-saved-person').selectOption(id);
  await expect(page.locator('#a-y')).toHaveValue(String(second.y));
  await page.locator('#a-y').fill('1986');
  expect(await result.textContent()).toBe(original);
  await page.locator('#tool-form [type=submit]').click();
  await expect(result.locator('.applied-profile')).toContainText('1986.12.31');
  await expect(result.locator('.applied-profile')).not.toContainText(first.name);
  await expect(page.locator('#tool-form')).toBeHidden();
  await expect(page.locator('#reading-summary')).toBeFocused();
  await expect(page.locator('#reading-summary')).toBeInViewport();
  const sizes = await page.locator('#tool').evaluate(tool => ({ tool: tool.clientWidth, result: tool.querySelector('#result').clientWidth }));
  expect(sizes.result).toBeGreaterThanOrEqual(sizes.tool - 2);
  await result.locator('[data-edit-profile]').click();
  await expect(page.locator('#a-y')).toBeFocused();
  await expect(page.locator('#a-y')).toHaveValue('1986');
});
test('홈에서 사람을 바꿔도 운세가 실행되거나 화면 구성이 바뀌지 않는다', async ({ page }) => {
  const [, id] = await seed(page);
  await page.goto('/'); await ready(page);
  await page.locator('[data-saved-entry] [data-edit-profile]').click();
  const classes = await page.locator('#tool').getAttribute('class');
  await page.locator('#a-saved-person').selectOption(id);
  await expect(page.locator('#a-y')).toHaveValue(String(second.y));
  await expect(page.locator('#tool')).toHaveAttribute('class', classes);
  await expect(page.locator('#result .report-head')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page).toHaveURL(/\/today\/$/);
  await expect(page.locator('#reading-summary')).toBeFocused();
  await expect(page.locator('#reading-summary')).toBeInViewport();
  await expect(page.locator('.applied-profile')).toContainText(second.name);
});
test('목록 관리에서 사람을 선택해도 기존 결과는 제출할 때까지 유지한다', async ({ page }) => {
  const [, id] = await seed(page);
  const original = await page.locator('#result').textContent();
  await page.locator('.profiles-tab').click();
  await page.locator(`[data-use-person="${id}"]`).click();
  await expect(page.locator('#tool-form')).toBeVisible();
  await expect(page.locator('#a-y')).toHaveValue(String(second.y));
  expect(await page.locator('#result').textContent()).toBe(original);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('.applied-profile')).toContainText(second.name);
});
for (const width of [320, 390, 768, 1440]) test(`날짜 입력의 연·월·일은 글자와 화살표가 겹치지 않는다 · ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  for (const path of ['/year/2026/', '/shop/lifetime/', '/shop/compatibility/']) {
    await page.goto(path);
    await page.locator('#a-y').fill('1990');
    await page.locator('#a-m').selectOption('12'); await page.locator('#a-d').selectOption('31');
    const fields = await page.locator('#a-m,#a-d').evaluateAll(inputs => inputs.map(el => {
      const style = window.getComputedStyle(el), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); ctx.font = style.font;
      return { width: el.clientWidth, needed: ctx.measureText(el.selectedOptions[0].text).width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 18 };
    }));
    for (const field of fields) expect(field.width, `${path} at ${width}`).toBeGreaterThanOrEqual(field.needed);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }
});
test('전체 메뉴의 무료·프리미엄 분류와 기간 이름이 일관되고 묶음과 궁합으로 연결된다', async ({ page }) => {
  await page.goto('/'); await page.locator('button[data-dialog="site-menu"]').click();
  const menu = page.locator('#site-menu');
  const premium = menu.locator('section').filter({ has: page.getByRole('heading', { name: '프리미엄 운세', exact: true }) });
  await expect(premium).toContainText('각 990원 · 한 번 결제 · PDF로 받기');
  for (const [id, label] of [['shop/bundle', bookPromotion(todayKST()).menu], ['compatibility', '궁합']]) await expect(premium.locator(`a[href="/${id}/"]`)).toHaveText(`${label} · 990원`);
  const free = menu.locator('section').filter({ has: page.getByRole('heading', { name: '무료 운세', exact: true }) });
  await expect(free.locator('a')).toHaveText(['오늘의 운세', '내일의 운세', '이번 주 운세', '이달의 운세', `${todayKST().y}년 운세`, '띠별 운세']);
  await expect(menu).not.toContainText('무료 토정비결');
  await premium.locator('a[href="/shop/bundle/"]').click();
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
});
for (const width of [1024, 1440]) test(`${width}px: 상단 프리미엄 운세는 상품 목록을 열고 각 상품에서 목록으로 돌아온다`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  const premium = page.getByRole('navigation', { name: '주요 메뉴', exact: true }).getByRole('link', { name: /프리미엄 운세/ });
  await premium.click();
  await expect(page).toHaveURL(/\/shop\/$/);
  await expect(page.locator('h1')).toHaveText('프리미엄 운세');
  await expect(premium).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.fortune-products .fortune-product')).toHaveCount(2);
  await expect(page.locator('#purchase-form')).toHaveCount(0);
  for (const [id, name] of [['shop/bundle', '내 운세책'], ['compatibility', '궁합']]) {
    await page.getByRole('link', { name: `${name} 선택`, exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === `/${id}/`);
    await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
    await premium.click();
    await expect(page).toHaveURL(/\/shop\/$/);
    await expect(page.locator('.fortune-products .fortune-product')).toHaveCount(2);
  }
});
test('영문 상단 프리미엄 메뉴도 상품 목록 안내를 거쳐 한국어 상품 선택으로 이어진다', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/en/');
  const premium = page.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('link', { name: /Premium reports/ });
  await premium.click();
  await expect(page).toHaveURL(/\/en\/shop\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fortune bundle and compatibility');
  await expect(premium).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Continue in Korean', exact: true }).click();
  await expect(page).toHaveURL(/\/shop\/$/);
  await expect(page.locator('.fortune-products .fortune-product')).toHaveCount(2);
});
for (const [width, prefix, mode] of [[320, '', 'other'], [1440, '/en', 'delayed'], [320, '', 'same'], [1440, '/en', 'failure']]) {
  test(`토정비결 삭제 우선 · ${mode} · ${width}`, async ({ page, context }) => {
    const path = prefix + '/tojeong/';
    const open = async tab => {
      await tab.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await tab.goto(path);
      await expect(tab.locator('#tojeong-tool')).toHaveAttribute('data-ready', 'true');
    };
    const blank = async tab => {
      await expect(tab.locator('#tj-y')).toHaveValue('');
      await expect(tab.locator('#tj-save')).not.toBeChecked();
      await expect(tab.locator('#tojeong-result')).not.toHaveAttribute('aria-busy', 'true');
      await expect(tab.locator('.tojeong-summary')).toHaveCount(0);
      await expect(tab.locator('#tj-error')).toBeHidden();
      expect(await tab.evaluate(() => ['ohaeng:tojeong','ohaeng:tojeong-save'].map(key => sessionStorage.getItem(key)))).toEqual([null,null]);
    };
    const submit = () => page.locator('#tojeong-form [type=submit]').press('Enter');
    const save = async () => {
      for (const [k, v] of [['y','1990'],['m','9'],['d','19']]) await page.locator('#tj-'+k).selectOption(v);
      await page.locator('#tj-save').check();
      await submit();
      await expect(page.locator('#tj-storage-status')).toContainText(/이 기기에 저장했습니다|has been saved/);
    };
    await open(page);
    await save();
    const other = await context.newPage();
    await open(other);
    await expect(other.locator('.tojeong-summary')).toBeVisible();
    await expect(other.locator('#tj-save')).toBeChecked();
    if (mode === 'delayed') await page.addInitScript(() => {
      window.addEventListener('storage', e => e.stopImmediatePropagation(), true);
    });
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const request = page.waitForRequest(/\/data\/tojeong\/.*\.json/);
    await page.route('**/data/tojeong/**/*.json', async route => {
      await gate;
      if (mode === 'failure') await route.fulfill({ status: 503, body: '' });
      else await route.continue();
    }, { times: 1 });
    await page.reload();
    await request;
    await submit();
    const source = mode === 'same' ? page : other;
    try {
      await source.locator('[data-tojeong-delete]').press('Enter');
      await expect(source.locator('#tj-storage-status')).toContainText(/삭제했습니다|has been deleted/);
      await blank(source);
    } finally { release(); }
    await expect(page.locator('#tj-storage-status')).toContainText(/삭제|deleted/);
    await blank(page);
    const fresh = await context.newPage();
    await open(fresh);
    await blank(fresh);
    await open(page);
    await blank(page);
    await save();
    await open(fresh);
    await expect(fresh.locator('#tj-y')).toHaveValue('1990');
    await expect(fresh.locator('#tj-save')).toBeChecked();
    await expect(fresh.locator('.tojeong-summary')).toBeVisible();
  });
}

for (const [width,prefix] of [[320,''],[1440,'/en']]) for (const offset of [0,1]) {
  test(`토정비결 공유 연도 · 새 브라우저와 언어 전환, 운세책까지 ${width} · ${offset?'내년':'올해'}`, async ({page,browser,baseURL}) => {
    const viewport={width,height:width===320?568:900};
    await page.setViewportSize(viewport);
    const local = route => {
      const req=route.request();
      return req.method()==='GET' && new URL(req.url()).origin===baseURL ? route.continue() : route.abort();
    };
    await page.route('**/*',local);
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedLink=text;}}}));
    const current=todayKST().y, target=current+offset;
    const expected=calculateTojeong({calendar:'solar',y:1993,m:6,d:7},target).code;
    const path='/tojeong/'+(target===current?'':target+'/');
    const calculate=async tab=>{
      const form=tab.locator('#tojeong-tool');
      await expect(form).toHaveAttribute('data-year',String(target));
      await expect(form).toHaveAttribute('data-ready','true');
      for (const [field,value] of [['y','1993'],['m','6'],['d','7']]) await tab.locator('#tj-'+field).selectOption(value);
      await tab.locator('#tj-save').uncheck();
      await tab.locator('#tojeong-form [type=submit]').press('Enter');
      await expect(tab.locator('.tojeong-code')).toHaveText(expected);
      await expect(tab.locator('.tojeong-locked a')).toHaveAttribute('href',new RegExp(`/shop/bundle/\\?tojeongYear=${target}`));
    };
    await page.goto(prefix+path);
    await calculate(page);
    await page.locator('#tojeong-result [data-share=copy]').press('Enter');
    await expect.poll(()=>page.evaluate(()=>window.copiedLink)).toBeTruthy();
    const link=new URL(await page.evaluate(()=>window.copiedLink));
    expect(link.searchParams.get('y')).toBe(String(target));
    expect(link.searchParams.get('g')).toBe(expected);
    expect(link.search).not.toContain('1993');
    const receiver=await browser.newPage({viewport,baseURL,locale:prefix?'en-US':'ko-KR'});
    try {
      await receiver.route('**/*',local);
      await receiver.goto(link.pathname+link.search);
      const cta=receiver.locator('[data-ga-cta=share_landing]');
      const checkCard=async lang=>{
        await expect(cta).toHaveAttribute('href',lang+path);
        await expect(receiver.locator('link[rel=canonical]')).toHaveAttribute('href',new RegExp(lang+path+'$'));
        await expect(receiver.locator('.sc-kicker')).toContainText(String(target));
        await expect(receiver.locator('.sc-big')).toContainText(expected);
        await expect(receiver.locator('.share-cta .link-card[href*="/tojeong/"]')).toHaveCount(0);
        const headline=await receiver.locator('h1.sc-title').innerText();
        expect((await receiver.locator('meta[property="og:description"]').getAttribute('content')).startsWith(headline)).toBe(true);
        if (lang) expect(headline).not.toMatch(/[가-힣]/);
      };
      await checkCard(prefix);
      await cta.press('Enter');
      await calculate(receiver);
      await receiver.goBack();
      await checkCard(prefix);
      await receiver.locator('a[data-set-language]:visible').filter({hasText:prefix?'한국어':'English'}).first().press('Enter');
      await checkCard(prefix?'':'/en');
      await cta.press('Enter');
      await expect(receiver.locator('#tojeong-tool')).toHaveAttribute('data-year',String(target));
    } finally { await receiver.close(); }
  });
}

test('/tojeong/: 내 괘·총운·음력 1월은 무료로 보고 나머지 달은 운세책으로 잇는다', async ({ page }) => {
  await page.goto('/tojeong/');
  await page.locator('#tj-y').selectOption('1990'); await page.locator('#tj-m').selectOption('5'); await page.locator('#tj-d').selectOption('17');
  await page.locator('#tojeong-form [type=submit]').click();
  await expect(page.locator('.tojeong-summary')).toBeVisible();
  await expect(page.locator('#tj-month-1')).toBeVisible();
  await expect(page.locator('#tj-month-2')).toHaveCount(0);
  await expect(page.locator('[data-tojeong-month="2"]')).toBeDisabled();
  const link = page.locator('.tojeong-locked a');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', `/shop/bundle/?tojeongYear=${await page.locator('#tojeong-tool').getAttribute('data-year')}`);
});
test('/lifetime/: 기질·오행·지금 대운은 무료로 보고 나머지는 운세책 안내로 잇는다', async ({ page }) => {
  await page.goto('/lifetime/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await page.locator('#a-y').fill('1990'); await page.locator('#a-m').selectOption('5'); await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="F"]').check();
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('[data-life-locked] a[href="/shop/bundle/"]')).toBeVisible();
  await expect(page.locator('#result .life h3').filter({ hasText: /^재물운$/ })).toHaveCount(0);
});
for (const path of ['/compatibility/']) test(`${path}: 기존 주소에서도 무료 전체 풀이 대신 990원 미리보기·구매 화면을 연다`, async ({ page }) => {
  await page.goto(path);
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#tool-form,#tojeong-form')).toHaveCount(0);
  await expect(page.locator('.shop-order-summary')).toContainText('990원');
  await page.locator('#a-y').fill('1990'); await page.locator('#a-m').selectOption('5'); await page.locator('#a-d').selectOption('17');
  await page.locator('[name="a-gender"][value="F"]').check();
  if (path === '/compatibility/') {
    await page.locator('#b-y').fill('1991'); await page.locator('#b-m').selectOption('8'); await page.locator('#b-d').selectOption('2');
    await page.locator('[name="b-gender"][value="M"]').check();
  }
  await page.locator('#purchase-form [type=submit]').click();
  await expect(page.locator('[data-purchase-review]')).toBeVisible();
  await expect(page.locator('#purchase-form')).toBeHidden();
  await expect(page.locator('[data-purchase-review]')).toContainText('1회 결제');
});
for (const product of ['tojeong', 'lifetime', 'compatibility']) test(`${product}: 저장한 사람을 선택해도 제출 전에는 서버 미리보기를 요청하지 않는다`, async ({ page }) => {
  const [, id] = await seed(page);
  let previews = 0;
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/commerce/preview') previews++; });
  await page.goto(`/shop/${product}/`);
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true');
  const personPanel = page.locator('[data-purchase-person="a"]');
  if (await personPanel.getAttribute('open') === null) await personPanel.locator('summary').first().click();
  await page.locator('#a-saved-person').selectOption(id);
  await expect(page.locator('#a-y')).toHaveValue(String(second.y));
  expect(previews).toBe(0);
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  if (product === 'compatibility') { await page.locator('#b-saved-person').selectOption(id); await expect(page.locator('#b-y')).toHaveValue(String(second.y)); }
  await page.locator('#purchase-form [type=submit]').click();
  await expect(page.locator('[data-purchase-review]')).toBeVisible();
  await expect(page.locator('[data-purchase-details]')).toContainText(second.name);
  expect(previews).toBe(0);
});

test('평생·궁합 공개 예시에서 현재 언어의 상품 이용 단계로 돌아간다', async ({ page }) => {
  for (const lang of ['', '/en']) {
    for (const product of ['lifetime', 'compatibility']) {
      await page.goto(`${lang}/${product}/`);
      await page.locator('#public-example [data-ga-cta="public_example"]').click();
      const target = page.locator(':target');
      await expect(target).toBeInViewport();
      // 평생 사주는 무료 맛보기 계산기, 궁합은 구매 화면으로 돌아간다.
      await expect(target.locator(product === 'lifetime' ? '#tool-form' : lang ? '[data-set-language="ko"]' : '#purchase-form')).toBeVisible();
    }
  }
});

test('띠별 안내에서 오늘 목록으로 이동하고 돌아오면 현재 페이지 표시도 따른다', async ({ page }) => {
  for (const lang of ['', '/en']) {
    await page.goto(`${lang}/tti/`);
    const current = page.locator('.tti-nav [aria-current="page"]');
    await expect(current).toHaveCount(0);
    await page.locator(`.tti-nav a[href="${lang}/tti/today/"]`).click();
    await expect(current).toHaveAttribute('href', `${lang}/tti/today/`);
    await page.goBack();
    await expect(current).toHaveCount(0);
    await page.goto(`${lang}/tti/today/rat/`);
    const section = page.locator('.tti-nav [aria-current="location"]');
    await expect(section).toHaveAttribute('href', `${lang}/tti/today/`);
    await page.locator(`.tti-nav a[href="${lang}/tti/samjae/"]`).click();
    await expect(current).toHaveAttribute('href', `${lang}/tti/samjae/`);
    await page.goBack();
    await expect(section).toHaveAttribute('href', `${lang}/tti/today/`);
  }
});
