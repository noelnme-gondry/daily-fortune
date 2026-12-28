import { completeProfile, editProfile } from './helpers/profile.js';
import { test, expect } from '@playwright/test';
import { todayKST } from '../../src/engine/core.js';
import { calculateTojeong } from '../../src/domain/tojeong.js';
import { createSite } from '../../src/site/render.js';
import { readFileSync } from 'node:fs';

test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', (route) => route.abort());
});
async function ready(page, path = '/tojeong/') {
  await page.goto(path);
  await expect(page.locator('#tojeong-tool')).toHaveAttribute('data-ready', 'true');
}
async function enter(page) {
  await page.locator('#tj-name').fill('검증');
  await page.locator('#tj-y').selectOption('1993');
  await page.locator('#tj-m').selectOption('6');
  await page.locator('#tj-d').selectOption('21');
}

async function serveTojeong(page, baseURL, year, paid) {
  const previous = process.env.FORTUNE_PAID_READINGS;
  let site;
  try {
    process.env.FORTUNE_PAID_READINGS = paid ? '1' : '0';
    site = createSite({ site: baseURL, now: Date.UTC(year, 0, 3), assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  } finally {
    if (previous === undefined) delete process.env.FORTUNE_PAID_READINGS;
    else process.env.FORTUNE_PAID_READINGS = previous;
  }
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() !== 'GET' || url.origin !== baseURL) return route.abort();
    if (!req.isNavigationRequest()) return route.continue();
    const body = url.pathname.endsWith('/share/') ? site.renderShare(url.searchParams, url.pathname.startsWith('/en/') ? 'en' : 'ko') : site.render(url.pathname);
    return route.fulfill({ contentType: 'text/html', body });
  });
}

for (const [width,prefix] of [[320,''], [1440,'/en']]) for (const year of [2026,2027]) {
  test(`토정비결 가이드 · 예시에서 계산기와 책까지 2027년 유지 ${width} 기준 ${year}`, async ({page,baseURL}) => {
    await page.setViewportSize({width,height:width===320?568:900});
    await serveTojeong(page,baseURL,year,true);
    await page.goto(prefix+'/guides/tojeong/');
    const link = page.locator('[data-guide-return]').first();
    await expect(page.locator('#difference table')).toContainText('161');
    await expect(link).toContainText('2027');
    await link.press('Enter');
    await expect(page.locator('#tojeong-tool')).toHaveAttribute('data-year','2027');
    await expect(page.locator('#tojeong-tool')).toHaveAttribute('data-ready','true');
    await expect(page.locator('#tj-y')).toHaveValue('');
    for (const [k,v] of [['y','1990'],['m','5'],['d','17']]) await page.locator('#tj-'+k).selectOption(v);
    await page.locator('#tojeong-form [type=submit]').press('Enter');
    await expect(page.locator('.tojeong-code')).toHaveText('161');
    await page.locator('#tj-book-note a').press('Enter');
    expect(new URL(page.url()).search).toBe('?tojeongYear=2027');
    if (prefix) await expect(page.locator('.shop-guide')).toContainText('Part 4 covers 2027');
    else await expect(page.locator('#purchase-year')).toHaveValue('2027');
    await page.goBack(); await page.goBack();
    await expect(link).toBeFocused();
  });
}

for (const [width, year] of [[320, 2027], [1440, 2028]]) {
  test(`무료 토정비결 지난 연도 · 공유 → 과거 → 올해 → 내년 → 뒤로 ${width}`, async ({page, baseURL}) => {
    await page.setViewportSize({width, height: width === 320 ? 568 : 900});
    await serveTojeong(page, baseURL, year, false);
    for (const prefix of ['', '/en']) {
      await page.goto(prefix + '/share/?k=tojeong&y=2026&g=223');
      await page.locator('[data-ga-cta=share_landing]').press('Enter');
      const verify = async y => {
        await expect(page.locator('#tojeong-tool')).toHaveAttribute('data-year', String(y));
        await expect(page.locator('.tojeong-years [aria-current=page]')).toContainText(String(y));
        await expect(page).toHaveTitle(new RegExp(String(y)));
        if (y < year) {
          await expect(page).not.toHaveTitle(/올해|내년|this year|next year/i);
          await expect(page.locator('#tojeong-form .form-title')).toContainText(String(y));
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      };
      await verify(2026);
      await page.locator(`.tojeong-years a[href="${prefix}/tojeong/"]`).press('Enter');
      await verify(year);
      await page.locator(`.tojeong-years a[href="${prefix}/tojeong/${year+1}/"]`).press('Enter');
      await verify(year+1);
      await page.goBack(); await verify(year);
      await page.goBack(); await verify(2026);
    }
  });
}

for (const width of [320, 1440]) test(`토정비결 공유 문장 · 한영 원문, PNG와 수신 카드 ${width}`, async ({page, baseURL}) => {
  await page.setViewportSize({width, height: width === 320 ? 568 : 900});
  await serveTojeong(page, baseURL, 2026, true);
  await page.addInitScript(() => {
    window.ink = [];
    const proto = window.CanvasRenderingContext2D.prototype, original = proto.fillText;
    proto.fillText = function (text, x, y, ...args) {
      if (this.canvas.width === 1080) {
        const box = this.measureText(text);
        window.ink.push({ text, x, width: box.width, top: y - box.actualBoundingBoxAscent, bottom: y + box.actualBoundingBoxDescent });
      }
      return original.call(this, text, x, y, ...args);
    };
    Object.defineProperty(navigator, 'canShare', {value: () => true});
    Object.defineProperty(navigator, 'share', {value: async ({text, url, files}) => {
      if (!files) { window.sent = {text, url}; return; }
      const image = await window.createImageBitmap(files[0]);
      window.png = [files[0].type, image.width, image.height];
      image.close();
    }});
  });
  for (const prefix of ['/en', '']) {
    const data = JSON.parse(readFileSync(`src/content/tojeong-144${prefix ? '.en' : ''}.json`));
    const titles = Object.fromEntries(Object.entries(data).map(([code, r]) => [code, r.chongun.split(/(?<=[.!?])\s+/)[0].trim()]));
    for (const [y,m,d,code] of [[1990,9,19,'122'],[1996,2,22,'361']]) {
      await ready(page, prefix + '/tojeong/2027/');
      for (const [k,v] of Object.entries({y,m,d})) await page.locator('#tj-'+k).selectOption(String(v));
      await page.locator('#tojeong-form [type=submit]').press('Enter');
      await expect(page.locator('.tojeong-code')).toHaveText(code);
      await page.locator('#tojeong-result [data-share=native]').press('Enter');
      await page.locator('#tojeong-result [data-share=image]').press('Enter');
      await page.waitForFunction(() => window.png && window.sent);
      const {sent, png, ink} = await page.evaluate(() => ({sent: window.sent, png: window.png, ink: window.ink}));
      expect(png).toEqual(['image/png',1080,1350]);
      expect(sent.text).toBe(titles[code]);
      const first = ink.findIndex(line => line.text === (prefix ? code : code+'괘')) + 1;
      const end = ink.findIndex(line => line.text === (prefix ? 'Upper · Middle · Lower' : '상괘 · 중괘 · 하괘'));
      expect(ink.slice(first,end).map(line => line.text).join(' ')).toBe(sent.text);
      for (let i=first; i<end; i++) {
        expect(ink[i].x + ink[i].width).toBeLessThanOrEqual(952);
        expect(ink[i+1].top - ink[i].bottom).toBeGreaterThan(5);
      }
      expect(ink[end].top - ink[end-1].bottom).toBeGreaterThan(40);
      if (code === '122') {
        const failed = await page.evaluate(async titles => {
          const {cardTitleLines} = await import('/src/client/card.js');
          const ctx = document.createElement('canvas').getContext('2d');
          const rows = text => cardTitleLines(ctx, text, 824, 'tojeong');
          const failures = Object.entries(titles).filter(([,title]) => {
            const lines = rows(title);
            return lines.join(' ') !== title || lines.some(line => ctx.measureText(line).width > 824);
          });
          const long = 'Testing complete words '.repeat(60).trim(), compact = rows(long).join(' ');
          if (!compact.endsWith('…') || !long.startsWith(compact.slice(0,-1)+' ')) failures.push('ellipsis');
          return failures.map(([id]) => id);
        }, titles);
        expect(failed).toEqual([]);
      }
      await page.goto(sent.url);
      await expect(page.locator('h1.sc-title')).toHaveText(sent.text);
      for (const meta of ['[name=description]', '[property="og:description"]']) {
        expect((await page.locator('meta'+meta).getAttribute('content')).startsWith(sent.text)).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    }
  }
});

for (const [width, prefix] of [[320, ''], [1440, '/en']]) test(`토정비결 풀이 대기 · 이전 공유와 구매 차단, 입력 수정과 재시도 ${width}`, async ({page, baseURL}) => {
  await page.setViewportSize({width,height:width===320?568:900});
  await serveTojeong(page, baseURL, 2026, true);
  await page.addInitScript(() => {
    window.sent = [];
    Object.defineProperty(navigator, 'clipboard', {value:{writeText: async text => window.sent.push(text)}});
    Object.defineProperty(navigator, 'share', {value:async () => window.sent.push('native')});
    Object.defineProperty(navigator, 'canShare', {value:() => true});
    window.open = () => window.sent.push('external');
    const proto = window.HTMLCanvasElement.prototype, original = proto.toBlob;
    proto.toBlob = function (callback, ...args) {
      if (this.width !== 1080) return original.call(this, callback, ...args);
      window.releaseImage = () => original.call(this, blob => { callback(blob); window.drawn = true; }, ...args);
    };
  });
  await ready(page, prefix + '/tojeong/2027/');
  const fill = async (name,y,m,d) => {
    for (const [k,v] of Object.entries({y,m,d})) await page.locator('#tj-'+k).selectOption(String(v));
    await page.locator('#tj-name').fill(name);
  };
  const submit = () => page.locator('#tojeong-form [type=submit]').press('Enter');
  const out = page.locator('#tojeong-result'), code = out.locator('.tojeong-code');
  const inactive = async () => {
    await expect(out.locator('.tojeong-summary, [data-share], #tj-book-note a')).toHaveCount(0);
    await expect(page.locator('[data-tojeong-offer] a')).not.toBeVisible();
  };
  await fill('Alpha',1993,6,7);
  await submit(); await expect(code).toHaveText('662');
  await out.locator('[data-share=image]').press('Enter');
  await page.waitForFunction(() => !!window.releaseImage);
  await out.locator('.share-anonymous input').press('Space');
  await fill('Beta',1990,9,19);
  let release;
  const gate = new Promise(ok => { release = ok; });
  const delayed = page.waitForResponse(/\/122\.json$/);
  await page.route('**/122.json', async route => { await gate; await route.fallback(); }, {times:1});
  await submit();
  try {
    await expect(out).toHaveAttribute('aria-busy','true');
    await inactive();
    await expect(page.locator('#tj-reading-status')).toContainText(/불러오고|Loading/);
    await page.evaluate(() => window.releaseImage());
    await page.waitForFunction(() => window.drawn);
    await page.locator('#tj-name').fill('Gamma');
    await expect(out).not.toHaveAttribute('aria-busy');
    await expect(page.locator('#tj-reading-status')).toContainText(/다시|again/);
    await fill('Gamma',1988,3,11);
  } finally { release(); }
  await (await delayed).finished();
  await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await inactive();
  expect(await page.evaluate(() => window.sent)).toEqual([]);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('ohaeng:tojeong')).name)).toBe('Alpha');
  await page.route('**/361.json', route => route.fulfill({status:503, body:'offline'}), {times:1});
  await submit();
  await expect(page.locator('#tj-error')).toContainText(/다시|again/i);
  await expect(out).not.toHaveAttribute('aria-busy');
  await inactive();
  await expect(page.locator('#tj-name')).toHaveValue('Gamma');
  await submit();
  await expect(code).toHaveText('361');
  await expect(out.locator('#tj-book-note a')).toHaveAttribute('href',/tojeongYear=2027/);
  await expect(out.locator('.share-anonymous input')).toBeChecked();
  await out.locator('[data-share=copy]').press('Enter');
  const url = new URL(await page.evaluate(() => window.sent[0]));
  expect(url.searchParams.get('g')).toBe('361');
  expect(url.searchParams.get('n')).toBeFalsy();
  await page.locator('#tj-y').selectOption('');
  await submit(); await inactive();
  await expect(page.locator('#tj-y')).toBeFocused();
});

test('토정비결 풀이 대기 · 이전 응답이 뒤에 제출한 결과와 입력 오류를 바꾸지 않는다', async ({page, baseURL}) => {
  await serveTojeong(page, baseURL, 2026, true);
  for (const invalid of [false, true]) {
    await ready(page,'/tojeong/2027/');
    let release;
    const gate = new Promise(ok => { release = ok; });
    await page.route('**/122.json', async route => {
      await gate;
      if (invalid) await route.fallback();
      else await route.fulfill({status:503, body:''});
    }, {times:1});
    const submit = () => page.locator('#tojeong-form [type=submit]').press('Enter');
    const select = async (y,m,d) => {
      for (const [k,v] of Object.entries({y,m,d})) await page.locator('#tj-'+k).selectOption(String(v));
    };
    await select(1990,9,19);
    const started = page.waitForRequest(/\/122\.json$/), delayed = page.waitForResponse(/\/122\.json$/);
    await submit(); await started;
    const check = async () => {
      if (invalid) {
        await expect(page.locator('#tj-error')).toContainText('생년월일을 모두 선택');
        await expect(page.locator('#tojeong-result [data-share]')).toHaveCount(0);
      } else {
        await expect(page.locator('.tojeong-code')).toHaveText('361');
        await expect(page.locator('#tj-error')).toBeHidden();
      }
    };
    try {
      await select(invalid ? '' : 1988,3,11);
      await submit();
      await check();
    } finally { release(); }
    const response = await delayed;
    expect(response.status()).toBe(invalid ? 200 : 503);
    // 503은 본문을 읽지 않고 거절하므로 Chromium이 응답 스트림을 중단할 수 있다.
    if (response.ok()) await response.finished();
    await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    await check();
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('ohaeng:tojeong')).y)).toBe(1988);
  }
});

for (const [width,prefix] of [[320,''],[1440,'/en']]) test(`토정비결 복사 지연 · 이름 범위와 재복사, 거절 및 편집 ${width}`, async ({page, baseURL}) => {
  await serveTojeong(page, baseURL, 2026, true);
  await page.setViewportSize({width,height:width===320?568:900});
  await page.addInitScript(() => {
    window.writes = [];
    window.prompts = 0;
    window.prompt = () => { window.prompts++; };
    Object.defineProperty(navigator,'clipboard',{value:{writeText: text => new Promise((resolve,reject) => {
      window.writes.push(text);
      window.finishWrite = ok => { if (ok) { window.copied = text; resolve(); } else reject(new Error('denied')); };
    })}});
  });
  await ready(page,prefix+'/tojeong/2027/');
  await enter(page);
  await page.locator('#tj-d').selectOption('7');
  await page.locator('#tj-name').fill('Alpha');
  await page.locator('#tojeong-form [type=submit]').press('Enter');
  const share = page.locator('#tojeong-result .result-share'), copy = share.locator('[data-share=copy]');
  const toast = share.locator('.toast'), toggle = share.locator('.share-anonymous input');
  const finish = ok => page.evaluate(ok => window.finishWrite(ok),ok);
  const count = () => page.evaluate(() => window.writes.length);
  await expect(toast).toHaveAttribute('role','status');
  await copy.press('Enter');
  await page.keyboard.press('Enter');
  await toggle.press('Space');
  await finish(true);
  await expect(toast).toContainText(prefix ? 'includes the name' : '이름이 포함');
  await expect(toast).toContainText(prefix ? 'Copy again' : '다시 복사');
  await expect(toggle).toBeFocused();
  expect(await count()).toBe(1);
  expect(new URL(await page.evaluate(() => window.copied)).searchParams.get('n')).toBe('Alpha');
  await copy.press('Enter'); await finish(true);
  await expect(toast).toHaveText(prefix ? 'Link copied.' : '링크를 복사했습니다.');
  expect(new URL(await page.evaluate(() => window.copied)).searchParams.get('n')).toBeFalsy();
  await copy.press('Enter'); await toggle.press('Space'); await finish(true);
  await expect(toast).toContainText(prefix ? 'without names' : '이름 없이');
  await copy.press('Enter'); await toggle.press('Space'); await finish(false);
  await expect(toast).toContainText(prefix ? 'could not' : '복사하지 못');
  expect(await page.evaluate(() => window.prompts)).toBe(0);
  await copy.press('Enter'); await page.locator('#tj-name').fill('Beta'); await finish(true);
  await expect(share).toHaveCount(0);
  await page.locator('#tojeong-form [type=submit]').press('Enter');
  await expect(toast).toBeEmpty();
  expect(await count()).toBe(5);
});

test('홈에서 무료 토정비결 진입 · 12개월 키보드 선택 · 내년 복원', async ({ page }) => {
  await page.goto('/');
  await page.goto('/tojeong/'); // 명시적 복구 모드의 이전 계산기 회귀 검증
  await expect(page.locator('#tojeong-tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('input[type="time"], #a-time, input[name="a-gender"]')).toHaveCount(0);
  await enter(page);
  await completeProfile(page);
  await page.getByRole('button', { name: '무료 토정비결 보기', exact: true }).click();
  await expect(page.locator('.tojeong-code')).toHaveText(calculateTojeong({ calendar: 'solar', y: 1993, m: 6, d: 21 }, todayKST().y).code);
  await expect(page.locator('[data-tojeong-month]')).toHaveCount(12);
  const december = page.locator('[data-tojeong-month="12"]');
  await december.focus(); await page.keyboard.press('Enter');
  await expect(december).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#tj-month-12')).toBeVisible();
  await expect(page.locator('#tj-month-1')).toBeHidden();
  expect(await page.locator('[aria-controls]').evaluateAll((nodes) => nodes.every((node) => document.getElementById(node.getAttribute('aria-controls'))))).toBe(true);
  await page.locator(`.tojeong-years a[href="/tojeong/${todayKST().y + 1}/"]`).click();
  await expect(page.locator('#tj-name')).toHaveValue('검증');
  await expect(page.locator('.tojeong-code')).toBeVisible();
  await expect(page.locator('.tojeong-summary')).toContainText(`${todayKST().y + 1}년`);
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 960 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }
});

test('토정비결 기기 저장·다른 탭 복원·삭제는 사주 저장본을 보존한다', async ({ page, context }) => {
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await editProfile(page);
  await page.locator('#a-name').fill('사주 보존');
  await page.getByRole('radio', { name: '여성', exact: true }).check();
  await page.locator('#a-y').fill('1989');
  await page.locator('input[name="a-tmode"][value="branch"]').check();
  await page.locator('#a-branch').selectOption('3');
  await page.locator('#save-device').check();
  await completeProfile(page);
  await page.getByRole('button', { name: '오늘의 운세 보기', exact: true }).click();
  await expect(page.locator('[data-storage-status]')).toContainText('이 기기에 저장했습니다');
  await ready(page);
  await enter(page);
  await page.locator('#tj-save').check();
  await completeProfile(page);
  await page.getByRole('button', { name: '무료 토정비결 보기', exact: true }).click();
  await expect(page.locator('#tj-storage-status')).toContainText('이 기기에 저장했습니다');
  const next = await context.newPage();
  await ready(next);
  await expect(next.locator('#tj-name')).toHaveValue('검증');
  await expect(next.locator('#tj-save')).toBeChecked();
  await next.locator('[data-tojeong-delete]').click();
  await expect(next.locator('#tj-storage-status')).toContainText('삭제했습니다');
  await next.reload();
  await expect(next.locator('#tj-name')).toHaveValue('사주 보존');
  await expect(next.locator('#tj-save')).not.toBeChecked();
  await next.goto('/today/');
  await expect(next.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await editProfile(next);
  await expect(next.locator('#a-name')).toHaveValue('사주 보존');
  await expect(next.locator('#a-y')).toHaveValue('1989');
  await expect(next.locator('#a-branch')).toHaveValue('3');
  await expect(next.getByRole('radio', { name: '여성', exact: true })).toBeChecked();
});

test('토정비결 저장 직전 다른 탭 삭제 · 늦은 쓰기는 새 동의로 저장한 값도 바꾸지 않는다', async ({page, context}) => {
  await ready(page);
  await page.evaluate(async () => {
    const { tojeongRevision } = await import('/src/client/profile.js');
    window.previousConsent = tojeongRevision();
    sessionStorage.setItem('ohaeng:save-device', 'true');
  });
  const other = await context.newPage();
  await ready(other);
  await other.locator('[data-tojeong-delete]').press('Enter');
  await expect(page.locator('#tj-storage-status')).toContainText('삭제했습니다');
  const lateSave = () => page.evaluate(async () => {
    const {save, load} = await import('/src/client/profile.js');
    const accepted = await save('tojeong', {calendar:'solar', y:1990, m:9, d:19}, window.previousConsent);
    return [accepted, (await load('tojeong'))?.y ?? null, sessionStorage.getItem('ohaeng:save-device')];
  });
  expect(await lateSave()).toEqual([false, null, 'true']);
  await enter(other);
  await other.locator('#tj-save').check();
  await other.locator('#tojeong-form [type=submit]').press('Enter');
  await expect(other.locator('#tj-storage-status')).toContainText('이 기기에 저장했습니다');
  expect(await lateSave()).toEqual([false, 1993, 'true']);
});

test('토정비결의 윤달 조정 표시 · 잘못된 날짜 거부 · 저장 실패에도 계산', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await ready(page);
  await expect(page.locator('#tj-storage-status')).toContainText('저장소를 불러오지 못했습니다');
  await page.locator('#tj-y').selectOption('1993');
  await page.locator('#tj-m').selectOption('3');
  await page.locator('input[name="tj-calendar"][value="lunar"]').check();
  await page.locator('#tj-d').selectOption('1');
  await page.locator('#tj-leap').selectOption('true');
  await page.locator('#tj-save').check();
  await completeProfile(page);
  await page.getByRole('button', { name: '무료 토정비결 보기', exact: true }).click();
  await expect(page.locator('.tojeong-summary')).toContainText('윤달 생일을 같은 월의 평달로');
  await expect(page.locator('#tj-storage-status')).toContainText('기기 저장에 실패');
  await page.locator('#tj-y').selectOption('2021');
  await page.locator('#tj-m').selectOption('4');
  await expect(page.locator('#tj-leap')).toBeHidden();
  await page.locator('#tj-d').selectOption('31');
  await completeProfile(page);
  await page.getByRole('button', { name: '무료 토정비결 보기', exact: true }).click();
  await expect(page.locator('#tj-error')).toContainText('존재하지 않는 날짜');
  await expect(page.locator('.tojeong-code')).toHaveCount(0);
  expect(JSON.parse(await page.evaluate(() => sessionStorage.getItem('ohaeng:tojeong'))).y).toBe(1993);
  await page.locator('[data-tojeong-delete]').press('Enter');
  await expect(page.locator('#tj-storage-status')).toContainText('삭제에 실패');
  await expect(page.locator('#tj-save')).not.toBeChecked();
});

test('올해 연도 주소는 /tojeong/으로 이동 · 자기 괘 해설만 받기 · 결과 공유', async ({ page }) => {
  const data = [];
  page.on('request', (req) => { if (req.url().includes('/data/tojeong/')) data.push(new URL(req.url()).pathname); });
  await page.goto(`/tojeong/${todayKST().y}/`);
  expect(new URL(page.url()).pathname).toBe('/tojeong/');
  await ready(page, '/tojeong/');
  await expect(page.locator('.tojeong-year-table')).toContainText(`${todayKST().y}년 토정비결 작괘 기준표`);
  await enter(page);
  await completeProfile(page);
  await page.getByRole('button', { name: '무료 토정비결 보기', exact: true }).click();
  const code = calculateTojeong({ calendar: 'solar', y: 1993, m: 6, d: 21 }, todayKST().y).code;
  await expect(page.locator('.tojeong-code')).toHaveText(code);
  expect(data).toEqual([`/data/tojeong/${code}.json`]);
  await expect(page.locator('.result-share [data-share="copy"]')).toBeVisible();
  await page.evaluate(() => { window.shareOpened = []; window.open = (...args) => { window.shareOpened.push(args); return null; }; });
  await page.locator('.result-share [data-share="x"]').click();
  const href = await page.evaluate(() => window.shareOpened[0][0]);
  expect(decodeURIComponent(decodeURIComponent(href))).toContain(`k=tojeong&n=검증&y=${todayKST().y}&g=${code}`);
  await page.goto(`/share/?k=tojeong&n=검증&y=${todayKST().y}&g=${code}`);
  await expect(page.locator('.sc-big')).toHaveText(`${code}괘`);
});
