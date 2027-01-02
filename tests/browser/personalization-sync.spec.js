import { test, expect } from '@playwright/test';
import { createSite } from '../../src/site/render.js';
import { POPUP_KEYS } from '../../src/domain/book-popup.js';
import { buildChart, day, yearMonths } from '../../src/engine/index.js';
import { ttiDay } from '../../src/engine/tti.js';

// 여러 페이지를 새로 불러오거나 두 탭의 저장소 동기화를 확인한다.
test.describe.configure({ timeout: 120000 });
test.use({ storageState: { cookies: [], origins: [] } });

const first = { name: '가람', y: 1992, m: 6, d: 20, gender: 'M', calendar: 'solar', noTime: true };
const second = { ...first, name: '나래', y: 1950, m: 3, d: 14, gender: 'F' };
const ready = page => expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
const checkout = page => expect(page.locator('[data-fortune-product]')).toHaveAttribute('data-ready', 'true', { timeout: 30000 });

async function prepare({ page, context, baseURL }, { paid = true, date = '2026-12-29', profile = first } = {}) {
  const now = Date.parse(date + 'T03:00:00Z');
  await page.clock.setFixedTime(new Date(now));
  const flags = { FORTUNE_QUESTION_PRODUCTS: paid ? '1' : '0', FORTUNE_PAID_READINGS: paid ? '1' : '0', ADSENSE_CLIENT: 'off' };
  const previous = { ...process.env };
  let site;
  try {
    Object.assign(process.env, flags);
    site = createSite({ site: baseURL, now, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  } finally {
    for (const key of Object.keys(flags)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
  await context.route('https://**/*', route => route.abort());
  await context.route('**/api/commerce/**', route => route.abort());
  await context.route('**/api/commerce/config', route => route.fulfill({ json: { enabled: true, methods: ['card'] } }));
  await context.route(url => url.origin === baseURL && url.pathname.endsWith('/'), route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ contentType: 'text/html', body: path === '/about/' ? '<!doctype html><title>setup</title>' : site.render(path) });
  });
  await page.goto('/about/');
  return page.evaluate(async ({ profile, popup }) => {
    localStorage.setItem(popup, 'control');
    const m = await import('/src/client/profile.js');
    const saved = await m.save('a', profile);
    await m.consumeProfileGuide();
    sessionStorage.setItem('ohaeng:save-device', 'false');
    return saved.profileId;
  }, { profile, popup: POPUP_KEYS.group });
}

test('다른 사람 즉시 선택은 이 탭에만 적용되고 기간 이동과 주문서에서도 유지된다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL });
  const id = await page.evaluate(async p => (await (await import('/src/client/profile.js')).savePerson(p)).id, second);
  await page.goto('/today/');
  await ready(page);
  await page.locator('.applied-profile [data-manage-profiles]').click();
  await page.locator('[data-use-person="' + id + '"]').click();
  const applied = page.locator('.applied-profile p');
  await expect(applied).toContainText(second.name);
  await page.locator('.seven-picks a[href="#reading-study"]').click();
  await page.locator('#reading-study [data-question-link="study"]').click();
  await checkout(page);
  await expect(page.locator('#a-y')).toHaveValue('1950');
  for (const path of ['/week/', '/month/']) {
    await page.goto(path);
    await ready(page);
    await expect(applied).toContainText(second.name);
  }
  await page.reload();
  await ready(page);
  await expect(applied).toContainText(second.name);
  await expect(page.locator('#save-device')).not.toBeChecked();
  expect(await page.evaluate(async () => (await (await import('/src/client/profile.js')).load('a')).name)).toBe(first.name);
});

test('주문 요청 중 다른 탭에서 모두 삭제하면 실패한 주문의 대상과 동의는 다시 쓰지 않는다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL });
  const other = await context.newPage();
  await other.goto('/about/');
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const requests = [];
  await page.route('**/api/commerce/orders', async route => {
    requests.push(route.request().postDataJSON());
    await held;
    return route.fulfill({ status: 503, json: { message: '이전 요청' } });
  });
  await page.goto('/shop/bundle/');
  await checkout(page);
  const submit = page.locator('[data-purchase-submit]'), pay = page.locator('[data-purchase-pay]');
  await submit.click();
  await pay.click();
  try {
    await expect.poll(() => requests.length).toBe(1);
    await other.evaluate(async () => (await import('/src/client/profile.js')).removeSaved());
    await expect(page.locator('[data-purchase-review]')).toBeHidden();
    await expect(page.locator('[data-purchase-details]')).toBeEmpty();
    await expect(page.locator('#a-name')).toHaveValue('');
  } finally { release(); }
  await expect(submit).toBeEnabled();
  await expect(pay).toBeDisabled();
  await pay.dispatchEvent('click');
  await submit.click();
  await expect(page.locator('#a-y')).toHaveAttribute('aria-invalid', 'true');
  expect(requests).toHaveLength(1);
});

test('토정비결과 자동 선택된 띠 출생 연도는 다른 탭에서 수정한 생일을 따른다', async ({ page, context, baseURL }) => {
  const id = await prepare({ page, context, baseURL }, { paid: false });
  const tj = await context.newPage(), zodiac = await context.newPage();
  await tj.goto('/tojeong/2027/');
  await tj.locator('#tj-saved-person').selectOption(id);
  await expect(tj.locator('.tojeong-code')).toHaveText('731');
  await tj.locator('#tojeong-tool form [type=submit]').click();
  await expect(tj.locator('#tj-storage-status')).toContainText('현재 탭');
  await tj.reload();
  await expect(tj.locator('#tj-saved-person')).toHaveValue(id);
  await expect(tj.locator('.tojeong-code')).toHaveText('731');
  await zodiac.goto('/tti/2027/monkey/');
  const cohort = zodiac.locator('[data-cohort]');
  await expect(cohort).toHaveValue('1992');
  const revise = y => page.evaluate(async ({ id, profile }) => {
    await (await import('/src/client/profile.js')).savePerson(profile, id);
  }, { id, profile: { ...first, y } });
  await revise(1993);
  await expect(tj.locator('#tj-saved-person option:checked')).toContainText('1993');
  await expect(tj.locator('#tj-y')).toHaveValue('1993');
  await expect(tj.locator('.tojeong-code')).toHaveText('632');
  expect(await tj.evaluate(() => JSON.parse(sessionStorage.getItem('ohaeng:tojeong')).y)).toBe(1993);
  await expect(zodiac.locator('[data-active-reader]')).toContainText('닭띠');
  await expect(cohort).toHaveValue('');
  await cohort.selectOption('1980');
  await revise(1992);
  await expect(zodiac.locator('[data-active-reader]')).toContainText('원숭이띠');
  await expect(cohort).toHaveValue('1980');
  await expect(tj.locator('#tj-y')).toHaveValue('1992');
  await tj.locator('#tj-y').selectOption('1991');
  await tj.locator('#tojeong-tool form [type=submit]').click();
  await expect(tj.locator('#tj-storage-status')).toContainText('현재 탭');
  await revise(1993);
  await expect(tj.locator('#tj-saved-person option[value="' + id + '"]')).toContainText('1993');
  await expect(tj.locator('#tj-saved-person')).toHaveValue('');
  await expect(tj.locator('#tj-y')).toHaveValue('1991');
});

test('같은 탭의 저장 인물 수정이 열린 풀이와 자동 선택된 띠에 함께 반영된다', async ({ page, context, baseURL }) => {
  const id = await prepare({ page, context, baseURL }, { paid: false });
  const changeYear = async (opener, year) => {
    await opener.click();
    const edit = page.locator('[data-edit-person="' + id + '"]');
    await edit.click();
    await page.locator('#person-y').fill(year);
    await page.locator('#person-editor [type=submit]').click();
    await expect(edit).toBeVisible();
    await page.keyboard.press('Escape');
  };
  await page.goto('/today/');
  await ready(page);
  const applied = page.locator('.applied-profile');
  await expect(applied).toContainText('1992.6.20');
  await changeYear(applied.locator('[data-manage-profiles]'), '1993');
  await expect(applied).toContainText('1993.6.20');
  await expect(page.locator('[data-active-reader]')).toContainText('닭띠');
  await expect(page.locator('#a-y')).toHaveValue('1993');
  const chart = buildChart({ ...first, y: 1993, time: null });
  const score = day(chart, { y: 2026, m: 12, d: 29 }).overall.score;
  await expect(page.locator('#daily-overall .num').first()).toHaveText(score + '점');
  await page.goto('/tti/2027/rooster/');
  await expect(page.locator('[data-cohort]')).toHaveValue('1993');
  await changeYear(page.locator('[data-active-reader]'), '1992');
  await expect(page.locator('[data-active-reader]')).toContainText('원숭이띠');
  await expect(page.locator('[data-cohort]')).toHaveValue('');
});

test('점수 안내는 한국 날짜 변경 후 탭 복귀 시 개인·띠 점수를 함께 바꾸고 초점을 보존한다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL }, { paid: false });
  const chart = buildChart({ ...first, time: null });
  const scores = d => {
    const date = { y: 2026, m: 12, d };
    return [day(chart, date).overall.score, ttiDay(chart.pillars.year.b, date).score].map(String);
  };
  await page.goto('/guides/fortune-scores/');
  const guide = page.locator('[data-score-guide]');
  const values = guide.locator('.score-example strong');
  await expect(values).toHaveText(scores(29));
  const active = guide.locator('a').first();
  await active.focus();
  await page.clock.setFixedTime(new Date('2026-12-30T15:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new window.Event('visibilitychange')));
  await expect(values).toHaveText(scores(31));
  await expect(active).toBeFocused();
});

test('월말에는 오늘부터 남은 모든 날짜를 월 전체 순위와 별도로 보여 준다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL }, { paid: false });
  await page.goto('/month/');
  await ready(page);
  const remaining = page.locator('#result [data-remaining-days]');
  await expect(remaining.locator('.chip')).toHaveCount(3);
  for (const date of [29, 30, 31]) await expect(remaining).toContainText('12/' + date);
  await page.clock.setFixedTime(new Date('2026-12-31T03:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new window.Event('visibilitychange')));
  await expect(remaining.locator('.chip')).toHaveCount(1);
  await expect(remaining).toContainText('12/31');
  await expect(remaining).toContainText('이달의 마지막 날');
});

test('주간·월간 상세에 선택일의 연령 풀이를 적용하고 과거 날짜를 오늘로 부르지 않는다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL }, { profile: second });
  for (const path of ['/week/', '/month/']) {
    await page.goto(path);
    await ready(page);
    await page.locator('[data-reading-date="2026-12-29"]').click();
    const detail = page.locator('#calendar-day-detail');
    await expect(detail.locator('[data-life-stage]')).toHaveCount(2);
    await expect(detail.locator('.report-head')).not.toContainText('공부와 시험');
    await page.locator('[data-reading-date="2026-12-28"]').click();
    await expect(detail.locator('[data-overall-basis]')).not.toContainText('오늘은');
  }
});

for (const paid of [false, true]) test('월별 리더는 안내와 판매 설정에 맞게 표시한다 · ' + (paid ? '판매' : '무료'), async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL }, { paid, date: '2027-01-15' });
  await page.goto('/year/2027/');
  await expect(page.locator('#tool')).toHaveAttribute('data-annual-tier', paid ? 'locked' : 'full');
  const reader = page.locator('.personal-edition');
  await expect(reader).toContainText('월운 65%와 세운 35%');
  await reader.locator('[data-month][aria-pressed=false]').first().click();
  await expect(reader.locator('.month-lock')).toHaveCount(paid ? 1 : 0);
});

test('1930년 이전 생일은 운세책 확인 단계 전에 거부하고 선택권의 범위를 결제 전에 알린다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL }, { profile: { ...first, y: 1929 } });
  await page.goto('/shop/bundle/');
  await checkout(page);
  await page.locator('[data-purchase-submit]').click();
  await expect(page.locator('#a-y')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-purchase-error]')).toContainText('1930');
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  await page.locator('#purchase-quantity').evaluate(el => { el.value = '2'; el.dispatchEvent(new window.Event('input', { bubbles:true })); });
  await expect(page.locator('[data-bundle-checkout]')).toContainText('1930');
});

test('결제 재개 시 풀이 갱신이 필요하면 대상 입력으로 연결하고 복귀 안내도 표시한다', async ({ page, context, baseURL }) => {
  await prepare({ page, context, baseURL });
  const order = { id: 'test-study', title: '학업운', productId: 'study', amount: 990, status: 'PENDING', canPay: true };
  await page.addInitScript(() => { window.AUTHNICE = {}; });
  await page.route('**/api/commerce/orders', route => route.fulfill({ json: [order] }));
  await page.route('**/api/commerce/orders/test-study', route => route.fulfill({ json: order }));
  await page.route('**/api/commerce/orders/test-study/payment', route => route.fulfill({
    status: 409, json: { refreshReading: true, message: '풀이 기준이 바뀌었어요.' },
  }));
  await page.goto('/shop/result/?orderId=test-study');
  const retry = page.getByRole('button', { name: /결제 다시 시도/ });
  await retry.click();
  await expect(page.locator('[data-purchase-error] a')).toHaveAttribute('href', '/shop/study/?fresh=1#report-start');
  await expect(retry).toHaveCount(0);
  await page.goto('/shop/orders/?payment=refresh');
  await expect(page.locator('[data-payment-check]')).toContainText('미결제라면');
});

test('1월 금전운에서 주문 확인까지 해설 범위와 선택을 유지하고 추가 상품은 고르지 않는다', async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare({ page, context, baseURL }, { date: '2027-01-15', profile: { ...first, gender: 'F' } });
  const previews = [];
  await page.route('**/api/commerce/preview', route => {
    previews.push(route.request().postDataJSON().previewArea);
    return route.fulfill({ json: { summary: '11월 금전운' } });
  });
  await page.goto('/today/#reading-money');
  await ready(page);
  const offer = page.locator('#month-offer');
  const lock = offer.locator('.month-lock');
  await offer.locator('[data-month="2"]').click();
  await expect(lock).toContainText('운세책 3부에 2월 금전운 해설이 실려요.');
  await expect(lock.locator('a')).toHaveAccessibleName('2월 금전운과 연간 흐름 보기 · 990원');
  await offer.locator('[data-month="1"]').click();
  await expect(lock).toContainText('1월 금전운은 65점으로, 별도 해설은 없어요. 책에는 1월 건강운, 학업·문서운 해설이 실려요.');
  await expect(lock.locator('a')).toHaveAccessibleName('월별 점수와 주요 풀이 보기 · 990원');
  await lock.locator('a').click();
  await checkout(page);
  await expect(page).toHaveURL('/shop/bundle/#report-start');
  expect(await page.evaluate(() => sessionStorage.getItem('myod:book-approach'))).toBeNull();
  const chapter = page.locator('[data-book-chapter=year]');
  await expect(chapter).toHaveAttribute('data-book-default', 'annual-money');
  await page.locator('[data-purchase-submit]').click();
  const review = page.locator('[data-purchase-review]');
  await expect(review.locator('[data-edition-extra=money]')).toBeVisible();
  await expect(review.locator('.q-featured small')).toHaveText([
    '단가를 올릴까, 부업을 시작할까?', '24개월 비교 · 단가를 말하는 법과 부업 계산표 · 직접 입력은 웹에서만',
  ]);
  await expect(review.locator('.q-extra-row:has([data-edition-extra=move])')).toContainText('같은 달의 이동운·금전운 점수는 기본 책과 같아요.');
  await expect(review.locator('[data-edition-extra]:checked')).toHaveCount(0);
  await expect(review.locator('[data-order-price]')).toHaveText('990원');
  const preview = review.locator('[data-preview-options] summary');
  await expect(preview).toHaveText('1월 금전운 선택 · 최고점인 달 무료로 보기');
  expect(previews).toEqual([]);
  await preview.click();
  await review.locator('[data-preview-request]').click();
  await expect(review.locator('[data-preview-summary]')).toHaveText('11월 금전운');
  expect(previews).toEqual(['money']);
  await page.goBack();
  await chapter.click();
  const sample = page.locator('#book-contents .edition-preview');
  await expect(sample.locator('[data-month="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(sample.locator('.month-lock')).toContainText('별도 해설은 없어요');
  await sample.locator('[data-month="2"]').click();
  await expect(sample.locator('.month-lock')).toContainText('2월 금전운 해설이 실려요.');
  await sample.locator('.month-lock a').click();
  await page.locator('[data-purchase-submit]').click();
  await expect(preview).toHaveText('2월 금전운 선택 · 최고점인 달 무료로 보기');
});

test('신년운세 월별 주문 링크에서 돌아오면 선택한 달과 일곱 분야 펼침, 초점이 돌아온다', async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await prepare({ page, context, baseURL }, { date: '2027-01-15', profile: { ...first, gender: 'F' } });
  await page.goto('/year/2027/');
  await ready(page);
  const reader = page.locator('.personal-edition');
  const january = reader.locator('[data-month="1"]');
  const link = reader.locator('.month-lock a');
  await january.click();
  await reader.locator('[data-month-scores] summary').click();
  await expect(reader.locator('.month-lock')).toContainText('1월 건강운, 학업·문서운 해설');
  await link.press('Enter');
  await checkout(page);
  await expect(page).toHaveURL('/shop/bundle/#report-start');
  await expect(page.locator('[data-book-chapter=year]')).toHaveAttribute('data-book-default', 'annual-health');
  await page.goBack();
  await ready(page);
  await expect(january).toHaveAttribute('aria-pressed', 'true');
  await expect(reader.locator('[data-month-scores]')).toHaveAttribute('open', '');
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  // 돌아오는 사이 다른 사람으로 바꾸면 앞서 열어 둔 월과 초점을 넘기지 않는다.
  await link.press('Enter');
  await checkout(page);
  await page.evaluate(async p => (await import('/src/client/profile.js')).save('a', p), second);
  await page.goBack();
  await ready(page);
  await expect(page.locator('.applied-profile p')).toContainText(second.name);
  await expect(reader.locator('[data-month-scores]')).not.toHaveAttribute('open', '');
  await expect(reader.locator('[data-month="6"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(link).toHaveCount(0);
});

test('1월 구매 여정 · 선택한 달과 같은 분야 해설이 있는 달을 견본까지 잇는다', async ({ page, context, baseURL }) => {
  await page.setViewportSize({width: 320, height: 780});
  await prepare({page, context, baseURL}, {date:'2027-01-15', profile: {...first, gender:'F'}});
  await page.goto('/today/#reading-money');
  await ready(page);
  const offer = page.locator('#month-offer');
  await offer.locator('[data-month="1"]').click();
  await expect(offer.locator('[data-jump-month]')).toContainText('2월 금전운 해설 미리보기');
  await offer.locator('[data-jump-month]').click();
  await expect(offer.locator('[data-month="2"]')).toBeFocused();
  await offer.locator('[data-month="1"]').click();
  await expect(offer.locator('[data-compare]')).toContainText('1월과 11월');
  await offer.locator('[data-compare]').click();
  await checkout(page);
  const reader = page.locator('.edition-preview .edition-months');
  await expect(reader.locator('.sample-pair h4')).toHaveText(['1월 · 65점', '11월 · 84점']);
  await expect(reader.locator('.sample-original summary')).toHaveText('11월 풀이 전문 읽기');
  await reader.locator('[data-month="12"]').click();
  await expect(reader.locator('.sample-pair h4').first()).toContainText('12월');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('1월 구매 여정 · 명시한 같은 탭의 무료 비교만 열고 변경·재방문 때는 다시 확인한다', async ({ page,context,baseURL }) => {
  await prepare({page,context,baseURL}, {date:'2027-01-15'});
  const posts = [];
  page.on('request', request => { if (request.method()==='POST') posts.push(request.url()); });
  await page.evaluate(() => sessionStorage.setItem('ohaeng:save-device','true'));
  await page.goto('/today/#reading-money');
  await ready(page);
  await page.locator('[data-question-link=money]').first().click();
  await checkout(page);
  const early = page.locator('[data-initial-comparison]');
  await expect(early.locator('table')).toBeVisible();
  await expect(page.locator('#purchase-form [aria-current=step]')).toHaveText('점수 비교');
  await expect(early).not.toContainText(/원\s*·|주문 확인|990원/);
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  await expect(page.locator('[data-purchase-submit]')).toContainText('주문 내용 확인');
  expect(posts).toEqual([]);
  await page.locator('[data-purchase-person=a] summary').click();
  await page.locator('#a-y').fill('1995');
  await expect(early).toHaveCount(0);
  await page.reload();
  await checkout(page);
  await expect(early).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem('ohaeng:save-device','false'));
  await page.goto('/month/#compare');
  await ready(page);
  const answer = page.locator('[data-timing-compare] .answer');
  await page.locator('[data-timing-compare] select').first().selectOption('career');
  await expect(answer.locator('a')).toHaveText('지원할 때와 평가받을 때, 두 절기 무료 비교 →');
  await answer.locator('a').click();
  await checkout(page);
  await expect(early).toHaveCount(0);
  expect(posts).toEqual([]);
});

test('1월 구매 여정 · 연간 한 쪽과 보관함, 내일 견본 안의 목차 링크', async ({page,context,baseURL}) => {
  await prepare({page,context,baseURL}, {date:'2027-01-15'});
  await page.goto('/year/2027/');
  await ready(page);
  const sample = page.locator('.annual-sample');
  await sample.locator('summary').click();
  await expect(sample.locator('a')).toHaveAttribute('href','/shop/bundle/#book-contents');
  await expect(sample.locator('a')).toContainText('무료로 보기');
  await expect(sample).toContainText('4부 토정비결');
  await page.evaluate(key => localStorage.setItem(key,'[2027]'), POPUP_KEYS.bought);
  await page.reload();
  await sample.locator('summary').click();
  await expect(sample.locator('a')).toHaveAttribute('href','/shop/orders/');
  await page.evaluate(key => localStorage.removeItem(key), POPUP_KEYS.bought);
  await page.goto('/tomorrow/#reading-money');
  await ready(page);
  const open = page.locator('[data-dialog=m-book-dialog]');
  await open.press('Enter');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await open.press('Enter');
  const link = page.locator('#m-book-dialog a');
  const area = await page.locator('[data-reading-offer]').first().getAttribute('data-reading-offer');
  await expect(link).toContainText('990원');
  await link.press('Enter');
  await checkout(page);
  await expect(page.locator('[data-book-field][aria-pressed=true]')).toHaveAttribute('data-book-field','annual-' + area);
});

test('1월 구매 여정 · 4부 음력 견본과 연령별 이동운 가상 비교표', async ({page,context,baseURL}) => {
  await page.setViewportSize({width:320,height:800});
  await prepare({page,context,baseURL}, {date:'2027-01-15', profile:second});
  await page.goto('/shop/bundle/?tojeongYear=2028');
  await checkout(page);
  const lunar = page.locator('[data-lunar-entry]');
  await expect(lunar).toContainText('3부 연간 운세 · 2027년');
  await expect(lunar).toContainText('4부 토정비결 · 2028년');
  await expect(lunar).toContainText('음력 1월');
  await page.locator('[data-purchase-submit]').click();
  await page.locator('.lunar-review summary').click();
  await expect(page.locator('.lunar-review')).toContainText('4부 토정비결 · 2028년');
  await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
  await page.goto('/shop/move/');
  await checkout(page);
  const picker = page.locator('[data-sample-stage]');
  await picker.selectOption('later');
  const exercise = page.locator('[data-exercise]');
  await exercise.locator('summary').click();
  await expect(exercise.locator('output')).toContainText('900분 줄어요');
  await exercise.locator('input').last().fill('10');
  await expect(exercise.locator('output')).toContainText('450분 줄어요');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await picker.selectOption('student');
  await expect(exercise.locator('summary')).toContainText('두 길의 시간과 차비');
  await picker.selectOption('adult');
  await expect(exercise.locator('summary')).toContainText('생활비와 통근');
});

test('두 가지 운 · 연간 조합을 열면 점수와 이유를 보고 같은 달 무료 견본으로 이동한다', async ({page, context, baseURL}) => {
  await prepare({page, context, baseURL}, {date:'2027-01-18',profile:{...first,gender:'F'}});
  await page.setViewportSize({width:390, height:844});
  await page.addInitScript(() => {
    window.duoEvents = [];
    window.gtag = (type, name, params) => { if (type === 'event') window.duoEvents.push([name,params]); };
  });
  const requests = [];
  page.on('request', req => { if (req.method() === 'POST') requests.push(req.url()); });
  await page.goto('/year/2027/');
  await ready(page);
  const chart = page.locator('.personal-edition .month-strip');
  const panel = chart.locator('.month-duo');
  const result = page.locator('.personal-edition .month-pair-result');
  await expect(page.locator('.month-duo')).toHaveCount(1);
  await expect(result).toHaveCount(0);
  const toggle = panel.locator('summary');
  await expect(toggle).toHaveText('연애운과 금전운이 함께 좋은 달은?');
  await chart.locator('[data-month="3"]').press('Enter');
  await toggle.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.duoEvents.filter(([n]) => n === 'month_pair_view').length)).toBe(1);
  await toggle.press('Enter');
  await expect(result.getByRole('heading')).toHaveText('12월보다 금전운이 7점 높아요');
  await expect(chart.locator('.strip-caption')).toContainText('2027년 두 분야 비교');
  await expect(chart.locator('output')).toHaveAccessibleName('추천한 달 11월 연애운 86점, 금전운 84점');
  await expect(panel.locator('.pair-fields b')).toHaveText(['86점','84점']);
  await expect(result).toContainText('연애운은 12월에 92점으로 가장 높지만, 그달 금전운은 77점이에요.');
  const lines = chart.locator('svg[aria-hidden=true] polyline');
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toHaveAttribute('stroke-dasharray','4 5');
  await expect(lines.first()).toHaveCSS('stroke-linecap','round');
  await expect(lines.last()).toHaveCSS('stroke-dasharray','none');
  const scores = await lines.evaluateAll(paths => paths.map(path =>
    Array.from(path.points, point => 100 - point.y)));
  const months = yearMonths(buildChart({...first, gender:'F',time:null}),2027,{areaReadings:true});
  for (const [i, key] of ['money','love'].entries()) {
    expect(scores[i]).toEqual(months.map(m => m.cats.find(field => field.key === key).score));
  }
  await expect(result.locator('[data-duo-order]')).toHaveText(/990원/);
  await chart.locator('[data-step="1"]').press('Enter');
  await expect(chart.locator('output')).toHaveAccessibleName('선택한 달 12월 연애운 92점, 금전운 77점');
  await expect(chart.locator('[data-recommended]')).toHaveAttribute('data-month','11');
  await expect(result.getByRole('heading')).toHaveText('추천한 11월과 비교하면');
  await expect(result).toContainText('12월에는 연애운이 6점 높고 금전운이 7점 낮아요.');
  await expect(chart.locator('[data-step="1"]')).toBeFocused();
  await expect(panel.locator('.pair-fields b')).toHaveText(['92점','77점']);
  await expect(chart.locator('[data-month="12"]')).toHaveAttribute('aria-label','12월 연애운 92점, 금전운 77점');
  await expect(result.locator('[data-compare]')).toContainText('12월');
  const recommended = chart.locator('[data-month="11"]');
  await chart.getByRole('button',{name:'추천 11월로 돌아가기'}).press('Enter');
  await expect(recommended).toBeFocused();
  await expect(recommended).toHaveAttribute('aria-pressed','true');
  await expect(chart.locator('.pair-return')).toBeHidden();
  await recommended.press('ArrowRight');
  await expect(chart.locator('[data-month="12"]')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(chart.locator('[data-month="1"]')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  await expect(recommended).toBeFocused();
  const plot = chart.locator('.strip-bars');
  await expect(plot).toHaveCSS('touch-action','pan-y pinch-zoom');
  await plot.scrollIntoViewIfNeeded();
  const {x,y,width,height} = await plot.boundingBox();
  await page.mouse.move(x + width * 10.5/12, y + height/2);
  await page.mouse.down();
  await page.mouse.move(x + width * 5.5/12, y + height/2, {steps:5});
  await expect(result.locator('[data-compare]')).toContainText('6월');
  await page.mouse.up();
  await expect(chart.locator('[data-month="6"]')).toHaveAttribute('aria-pressed','true');
  await recommended.click();
  await expect(result.locator('[data-compare]')).toContainText('11월');
  await toggle.press('Space');
  await expect(result).toHaveCount(0);
  await expect(chart.locator('[data-recommended]')).toHaveCount(0);
  await expect(chart.locator('.strip-caption')).toContainText('2027년 월별 총운');
  await expect(chart.locator('output')).toHaveAccessibleName('3월 60점');
  await expect(lines).toHaveCount(0);
  await expect(chart.locator('[data-month="12"]')).toHaveAttribute('aria-label','12월 88점');
  await expect(page.locator('.personal-edition [data-month-scores]')).toBeVisible();
  await toggle.click();
  await panel.getByLabel('첫 번째 운세').selectOption('career');
  await panel.getByLabel('두 번째 운세').selectOption('social');
  await expect(result).toContainText('두 운이 나란히 최고점');
  await panel.getByLabel('첫 번째 운세').selectOption('love');
  await panel.getByLabel('두 번째 운세').selectOption('money');
  expect(await page.evaluate(() => window.duoEvents.some(([n]) => n === 'reading_detail_open'))).toBe(false);
  const events = await page.evaluate(() => window.duoEvents.filter(([n]) => n.startsWith('month_pair_')));
  expect(events.map(([name]) => name)).toEqual(['month_pair_view','month_pair_reveal']);
  expect(events.map(([,params]) => params.tool)).toEqual(['year','year']);
  expect(JSON.stringify(events)).not.toMatch(/가람|1992|금전|연애|love|money|86점|11월/);
  expect(page.url()).toBe(baseURL+'/year/2027/');
  expect(requests).toEqual([]);
  await result.getByRole('link',{ name:/11월 연애운 무료 견본/ }).click();
  await checkout(page);
  await expect(page).toHaveURL(baseURL+'/shop/bundle/#book-contents');
  await expect(page.locator('[data-book-field][aria-pressed=true]')).toHaveAttribute('data-book-field','annual-love');
  await expect(page.locator('.edition-preview .sample-pair h4').first()).toHaveText('11월 · 86점');
  await expect.poll(() => page.evaluate(() => window.duoEvents.find(([n]) => n === 'premium_entry')?.[1].content_group)).toBe('/year/2027/|month_pair|book');
  expect(requests).toEqual([]);
});

test('두 가지 운 · 오늘 결과의 직접 조합은 작은 화면과 큰 글자에서도 같은 달의 주문서로 이어진다', async ({page,context,baseURL}) => {
  await prepare({page,context,baseURL}, {date:'2027-01-18'});
  await page.setViewportSize({width:320, height:568});
  await page.goto('/today/');
  await ready(page);
  await page.locator('[data-reading-size]').selectOption('large');
  const offer = page.locator('#month-offer');
  const panel = offer.locator('.month-strip .month-duo');
  const result = offer.locator('.month-pair-result');
  const toggle = panel.locator('summary');
  await page.locator('.seven-picks [href="#reading-love"]').click();
  await expect(toggle).toContainText('연애운과 금전운');
  await toggle.press('Enter');
  await expect(offer.locator(':scope > [data-compare]:visible')).toHaveCount(0);
  const first = panel.getByLabel('첫 번째 운세'), second = panel.getByLabel('두 번째 운세');
  await first.selectOption('money');
  await expect(second).toHaveValue('love');
  await expect(second.locator('[value=money]')).toBeDisabled();
  await second.selectOption('study');
  await expect(offer.locator('output')).toHaveAccessibleName(/금전운 \d+점, 학업·문서운 \d+점/);
  await first.selectOption('move');
  await second.selectOption('money');
  await expect(offer.locator('output')).toHaveAccessibleName('추천한 달 9월 이동운 76점, 금전운 83점');
  await expect(offer.locator('output b')).toHaveText('9월');
  await expect(panel.locator('.pair-fields b')).toHaveText(['76점','83점']);
  await expect(offer.locator('.strip-caption')).toContainText('2027년 두 분야 비교');
  await expect(offer.locator('#daily-product-title')).toContainText('9월');
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(result.getByRole('heading')).toBeInViewport();
  await page.locator('.m-month-jump').press('Enter');
  await expect(result).toHaveCount(0);
  await expect(offer.locator('.strip-caption')).toContainText('2027년 연애운');
  await expect(offer).toBeFocused();
  await expect(offer.locator('[data-month-reading]')).toBeInViewport();
  await toggle.press('Enter');
  await result.locator('[data-duo-order]').click();
  await checkout(page);
  await expect(page).toHaveURL(baseURL+'/shop/bundle/#report-start');
  await expect(page.locator('#a-name')).toHaveValue('가람');
  await expect(page.locator('[data-purchase-review]')).toBeHidden();
  await expect(page.locator('[data-book-field=annual-move]')).toHaveAttribute('data-book-month','9');
  await expect(page.locator('[data-edition-extra]:checked')).toHaveCount(0);
});

test('두 가지 운 · 이미 가진 책, 사용자 교체, 미성년과 지난 연도는 신규 구매로 유도하지 않는다', async ({page,context,baseURL}) => {
  await prepare({page,context,baseURL}, {date:'2027-01-18'});
  await page.evaluate(key => localStorage.setItem(key,'[2027]'),POPUP_KEYS.bought);
  await page.addInitScript(() => {
    window.reveals = 0;
    window.gtag = (type, name) => { if (type === 'event' && name === 'month_pair_reveal') window.reveals++; };
  });
  await page.goto('/today/');
  await ready(page);
  const panel = page.locator('.month-duo');
  const result = page.locator('.month-pair-result');
  await panel.locator('summary').click();
  await panel.getByLabel('첫 번째 운세').selectOption('love');
  await panel.getByLabel('두 번째 운세').selectOption('money');
  await expect(page.locator('#month-offer output')).toHaveAccessibleName('추천한 달 9월 연애운 81점, 금전운 83점');
  await expect(result.getByRole('link')).toHaveAttribute('href','/shop/orders/');
  await expect(result).not.toContainText('990원');
  const other = await page.evaluate(async ({profile, key}) => {
    localStorage.removeItem(key);
    return (await (await import('/src/client/profile.js')).savePerson(profile)).id;
  }, {profile:{...second,y:2012}, key:POPUP_KEYS.bought});
  await page.locator('.applied-profile [data-manage-profiles]').click();
  await page.locator('[data-use-person="'+other+'"]').click();
  await expect(result).toHaveCount(0);
  await expect(panel).not.toHaveAttribute('open','');
  await panel.locator('summary').click();
  await expect(result.getByRole('heading')).toBeVisible();
  await expect(result.getByRole('link')).toHaveCount(0);
  expect(await page.evaluate(() => window.reveals)).toBe(1);
  await page.goto('/year/2026/');
  await ready(page);
  await expect(page.locator('.personal-edition .month-strip')).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test('일곱 분야의 무료 비교는 가격 없이 첫 화면에 보이고 같은 탭의 마지막 선택만 이어진다', async ({ page,context,baseURL }) => {
  await page.setViewportSize({width:360,height:740});
  await prepare({page,context,baseURL}, { date:'2027-01-02' });
  await page.evaluate(() => sessionStorage.setItem('ohaeng:save-device','true'));
  await page.addInitScript(() => {
    window.areas = [];
    window.gtag = (op,name,params) => { if (op==='event') window.areas.push({name,params}); };
  });
  const open = async url => { await page.goto(url); await ready(page); };
  await open('/today/');
  await page.evaluate(() => document.fonts.ready);
  const picks = page.locator('.seven-picks');
  const choose = key => picks.locator('[href="#reading-'+key+'"]').click();
  const actual = page.locator('[data-question-area]:visible a');
  const selected = page.locator('.seven-picks [aria-current]');
  const initial = await selected.getAttribute('href');
  const options = ['career','money','love','study','social','health','move'];
  for (const key of options) {
    await choose(key);
    await expect(actual).toHaveAttribute('data-question-link',key);
    await expect(actual).toContainText('무료 비교');
    await expect(actual).not.toHaveText(/PDF|[0-9]원/);
    expect(await actual.evaluate(a=>{
      const b=a.getBoundingClientRect();
      return b.bottom<=document.querySelector('.m-bottom').getBoundingClientRect().top &&
        a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    })).toBe(true);
    await expect.poll(()=>page.evaluate(area=>window.areas.filter(e=>e.name==='premium_route_view' &&
      e.params.content_group==='/today/|question_'+area+'|'+area).length,key)).toBe(1);
  }
  const other = initial === '#reading-money' ? 'love' : 'money';
  await choose(other);
  expect(await page.evaluate(()=>window.areas.filter(e=>e.name==='premium_route_view' && e.params.content_group.includes('|bottom|')))).toHaveLength(0);
  expect(await page.evaluate(()=>Object.keys(JSON.parse(sessionStorage.getItem('myod:reading-area'))).sort())).toEqual(['area','at','visit']);
  await open('/today/');
  await expect(selected).toHaveAttribute('href','#reading-'+other);
  await expect(page.locator('#month-offer')).toHaveAttribute('data-reading-offer',other);
  await open('/today/#reading-career');
  await expect(selected).toHaveAttribute('href','#reading-career');
  await page.evaluate(()=>sessionStorage.setItem('ohaeng:save-device','false'));
  await open('/today/');
  await expect(selected).toHaveAttribute('href',initial);
  await choose(other);
  expect(await page.evaluate(()=>sessionStorage.getItem('myod:reading-area'))).toBeNull();
  await page.evaluate(()=>sessionStorage.setItem('ohaeng:save-device','true'));
  await choose(other);
  await page.evaluate(async p=>(await import('/src/client/profile.js')).sessionSave('a',p), second);
  await open('/today/');
  expect(await page.evaluate(()=>sessionStorage.getItem('myod:reading-area'))).toBeNull();
});
