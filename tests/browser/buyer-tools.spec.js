import { test, expect } from '@playwright/test';
import { januarySite } from '../helpers/january.js';

test.use({ storageState:{ cookies:[], origins:[] } });
test.describe.configure({ timeout:90000 });
async function prepare({page,baseURL}) {
  const original = process.env.FORTUNE_FAMILY_INVITE;
  let site;
  try {
    process.env.FORTUNE_FAMILY_INVITE = '1';
    site = januarySite({ site:baseURL });
  } finally {
    if (original === undefined) delete process.env.FORTUNE_FAMILY_INVITE;
    else process.env.FORTUNE_FAMILY_INVITE = original;
  }
  await page.clock.setFixedTime(new Date('2027-01-15T03:00:00Z'));
  await page.addInitScript(() => {
    localStorage.setItem('myod:book-popup:group','control');
    sessionStorage.setItem('myod:sample-survey','show');
    window.events = [];
    window.gtag = (type, name, params) => window.events.push({ name, params });
  });
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== baseURL) return route.abort();
    if (req.isNavigationRequest()) return route.fulfill({ contentType:'text/html', body:site.render(url.pathname) });
    if (url.pathname === '/api/commerce/config') return route.fulfill({ json:{ enabled:true, mode:'sandbox', methods:['card'] } });
    if (url.pathname === '/api/commerce/orders') return route.fulfill({ json:[] });
    if (url.pathname === '/api/commerce/handoff/issue') return route.fulfill({ json:{ code:'a'.repeat(24) } });
    if (url.pathname === '/api/commerce/handoff/cancel') return route.fulfill({ json:{ cancelled:true } });
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
}

test('외부 유입 분류는 동의한 주문서에서만 쓰고 견본 설문은 버튼 선택만 기록한다', async ({page,baseURL}) => {
  await prepare({page,baseURL});
  await page.goto('/shop/bundle/?utm_campaign=jan27&utm_source=naver&utm_content=secret');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:30000});
  const selected = () => page.evaluate(async()=> (await import('/src/client/campaign.js')).campaignFields());
  expect(await selected()).toEqual({});
  const survey = page.locator('[data-sample-feedback]');
  await survey.locator('summary').click();
  await survey.getByText('최종 가격',{ exact:true }).click();
  const events = await page.evaluate(()=>window.events.filter(e=>e.name === 'sample_feedback'));
  expect(events).toHaveLength(1);
  expect(events[0].params.reason).toBe('price');
  expect(JSON.stringify(events)).not.toContain('secret');
  await page.locator('#a-y').fill('1993');
  await page.locator('#a-m').selectOption('6');
  await page.locator('#a-d').selectOption('7');
  await page.locator('[name=a-gender][value=F]').check();
  await page.locator('[data-purchase-submit]').click();
  const field = page.locator('[data-purchase-review] [data-channel-consent]');
  await expect(field).not.toBeChecked();
  await field.check();
  expect(await selected()).toEqual({ campaignConsent:true, campaignChannel:'naver' });
  await page.locator('[data-purchase-edit]').click();
  expect(await selected()).toEqual({});
});

test('저장된 사람의 무료 비교 이어보기는 선택한 뒤에만 나타나고 지우면 사라진다', async ({page,baseURL}) => {
  await prepare({page,baseURL});
  await page.goto('/about/');
  await page.evaluate(async () => {
    const m = await import('/src/client/profile.js');
    await m.save('a',{ name:'새해', y:1992, m:6, d:20, gender:'F', calendar:'solar', noTime:true });
    await m.consumeProfileGuide();
  });
  await page.goto('/shop/money/#report-start');
  await expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.locator('[data-purchase-submit]').click();
  await page.getByRole('button',{ name:'이 기기에 7일간 비교 저장' }).click();
  await expect(page.getByRole('button',{ name:'이어보기 지우기' })).toBeVisible();
  // 브라우저를 다시 연 경우처럼 IndexedDB만 남긴다.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/today/');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready','true',{timeout:30000});
  const item = page.locator('[data-resume-comparison]');
  await expect(item.locator('a')).toHaveAttribute('href','/shop/money/#report-start');
  await expect(page.locator('.seven-readings [data-resume-comparison]')).toHaveCount(0);
  await item.locator('a').click();
  await expect(page.locator('[data-initial-comparison] table')).toBeVisible({timeout:30000});
  await expect(page.locator('#a-name')).toHaveValue('새해');
  await page.goto('/today/');
  await item.getByRole('button').click();
  await expect(item).toHaveCount(0);
  const choices = await page.evaluate(async () => {
    const m=await import('/src/client/profile.js'), p=m.sessionLoad('a');
    const before=await m.comparisonFor(p);
    await m.comparisonFor(p,'money');
    const other=await m.savePerson({ ...p, name:'다른 사람' });
    const second={ ...p, name:'다른 사람', profileId:other.id };
    await m.comparisonFor(second, 'money');
    m.linkComparisonOrder('new',p);
    await m.clearPaidComparison({ id:'old', status:'PAID' },['money']);
    const kept=await m.comparisonFor(p);
    await m.clearPaidComparison({ id:'new', status:'PAID' },['money']);
    const paid=await m.comparisonFor(p);
    const separate=await m.comparisonFor(second);
    await m.comparisonFor(p,'money');
    await m.deletePerson(p.profileId);
    return [before,kept,paid,separate,await m.comparisonFor(p)];
  });
  expect(choices).toEqual([{choice:null},{choice:'money'},{choice:null},{choice:'money'},null]);
});

test('받는 기기의 초대 코드는 폼으로만 만들고 취소한다', async ({page,baseURL}) => {
  await prepare({page,baseURL});
  await page.goto('/shop/orders/');
  const root = page.locator('[data-handoff]');
  await root.locator('summary').click();
  await root.getByText('받을 기기 코드 만들기').click();
  await expect(root.locator('[data-code]')).toHaveValue('a'.repeat(24));
  await expect(root.locator('#g-name')).toBeVisible();
  await root.locator('#g-name').fill('지울 예시');
  expect(page.url()).not.toContain('a'.repeat(24));
  await root.getByText('코드 취소',{exact:true}).click();
  await expect(root.locator('[data-code]')).toHaveValue('');
  await expect(root.locator('#g-name')).toHaveCount(0);
  await root.getByText('받을 기기 코드 만들기').click();
  await expect(root.locator('#g-name')).toHaveValue('');
});
