import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addDays, dow, isoDate, parseISO, todayKST } from '../src/engine/core.js';
import { buildChart } from '../src/engine/chart.js';
import { day, CATS } from '../src/engine/fortune.js';
import { editions, editionIds, otherEditions } from '../src/content/editions.js';
import { editionPlan, worksheet, monthNotes } from '../src/domain/editions.js';
import { yearMonths } from '../src/engine/fortune.js';
import { careerBook, laterMoveSummary } from '../src/server/career-book.js';
import { timingDays, topDates, compareDates } from '../src/domain/timing.js';
import { publishedDay } from '../src/domain/published-day.js';
import { comparisonThrough } from '../src/domain/timing-window.js';
import { createOrderStore, createCommerceService, createCommerceRouter } from '../src/server/fortune-commerce.js';
import { nicepayConfig, sha256 } from '../src/server/nicepay.js';
import { bundleId, bundleExtras, fortuneProduct, forSale, matchesNewOrder, matchesPayment } from '../src/domain/fortune-products.js';
import { bundleYear } from '../src/domain/book-edition.js';
import { createSite } from '../src/site/render.js';

test('Railway 운영의 새 상품은 명시적 중단과 기존 판매 복구 설정을 우선한다', () => {
  const prod = { RAILWAY_ENVIRONMENT_NAME: 'production' };
  assert.equal(nicepayConfig({}).questions, false);
  assert.equal(nicepayConfig(prod).questions, true);
  assert.equal(nicepayConfig(prod).enabled, false);
  assert.equal(nicepayConfig({ ...prod, FORTUNE_QUESTION_PRODUCTS: '0' }).questions, false);
  assert.equal(nicepayConfig({ ...prod, FORTUNE_QUESTION_PRODUCTS: '1', FORTUNE_PAID_READINGS: '0' }).questions, false);
});

const person = { name: '여름', calendar: 'solar', y: 1991, m: 4, d: 22, gender: 'M', noTime: true };
const chart = buildChart({ ...person, time: null });
const start = { y: 2026, m: 12, d: 26 };
const input = (productId, confirmedAmount, today = start) => ({
  productId,
  confirmedAmount,
  start: isoDate(today),
  targetYear: bundleYear(today),
  people: [person],
  privacyConsent: true,
  purchaseConsent: true,
});

test('동의한 주문 조건은 제공된 항목을 대조하고 결제 준비 번호와 금액은 모두 필수다', () => {
  const input = {productId:'bundle',quantity:20,targetYear:2027,tojeongYear:2026};
  const order = {id:'mock',status:'PENDING',credits:true,...input,amount:15840};
  assert.ok(matchesNewOrder(order,input,15840));
  assert.ok(matchesNewOrder({id:'old',status:'PENDING'},input,15840));
  for(const patch of [{id:''},{quantity:16},{credits:false},{productId:'career'},{amount:990},{targetYear:2026},
    {tojeongYear:2027},{canPay:false},{status:'REVIEW'},{status:'CANCELLED'},{status:'PAID'}]){
    assert.equal(matchesNewOrder({...order,...patch},input,15840),false);
  }
  const payment = {orderId:order.id,amount:order.amount};
  assert.ok(matchesPayment(payment,order.id,order.amount));
  for (const patch of [{orderId:'other'},{orderId:null},{amount:undefined},{amount:0},{amount:'15840'},{amount:16830}]) {
    assert.equal(matchesPayment({...payment,...patch},order.id,order.amount),false);
  }
});

test('두 날은 저장일과 이른 날짜를 모두 포함해 30일 이내에만 다시 비교한다', () => {
  const first = '2026-12-26', second = '2026-12-27';
  for (const today of [first, '2027-01-23', '2027-01-24']) {
    assert.equal(comparisonThrough(today, first, second), '2027-01-24');
    assert.equal(comparisonThrough(today, second, first), '2027-01-24');
  }
  assert.equal(comparisonThrough('2027-01-25', first, second), null);
  assert.equal(comparisonThrough('2028-02-29','2028-01-31','2028-02-01'), '2028-02-29');
  assert.equal(comparisonThrough('2028-03-01','2028-01-31','2028-02-01'), null);
  assert.equal(comparisonThrough('2027-01-31','2027-02-01','2027-03-01'), '2027-03-01');
  for (const d of ['2027-03-02','2027-02-29','2027-02-01','']) {
    assert.equal(comparisonThrough('2027-01-31','2027-02-01',d), null);
  }
});

test('날짜 비교의 장면과 이유는 선택일의 나이를 반영한 일간 발행본과 같다', () => {
  const start = { y: 2026, m: 12, d: 31 };
  const chart = buildChart({ ...person, y: 1950, m: 3, d: 14, gender: 'F', time: null });
  const picks = topDates(timingDays(chart, start), 'study');
  for (const pick of picks) {
    const date = parseISO(pick.date);
    const report = day(chart, date, 'dated');
    const story = publishedDay(chart, report, 'dated')[CATS.indexOf('study')];
    assert.equal(pick.areas.study.reason, story.reason);
    assert.equal(pick.areas.study.outlook, story.scene);
    assert.doesNotMatch(pick.areas.study.reason, /시험 운도 따릅니다/);
  }
});

test('30일 달력은 연말을 넘어도 무료 일간 점수와 같고 동점은 빠른 날짜부터 보여준다', () => {
  const days = timingDays(chart, start);
  assert.equal(days.length, 30);
  assert.equal(days.at(-1).date, '2027-01-24');
  for (const [i, row] of days.entries()) {
    for (const cat of day(chart, addDays(start, i)).cats) {
      assert.equal(row.areas[cat.key].score, cat.score);
      assert.ok(row.areas[cat.key].outlook);
    }
  }
  for (const key of CATS) {
    const picks = topDates(days, key);
    assert.equal(picks.length, 3);
    assert.equal(picks[0].areas[key].score, Math.max(...days.map((d) => d.areas[key].score)));
    assert.match(compareDates(days[0], days[0], key), /두 날 모두/);
  }
});

test('직장운은 24절기 구간과 평일 12개를 순서대로 제공하고 서로 다른 판단을 구분한다', () => {
  for (let i = 0; i < 36; i++) {
    const today = addDays(start, i * 13);
    const c = buildChart({
      ...person,
      y: 1963 + i,
      m: (i % 12) + 1,
      gender: i % 2 ? 'F' : 'M',
      time: i % 3 ? null : '17:20',
    });
    const { r, html } = careerBook(c, { name: '<img>' }, today);
    assert.doesNotMatch(html, /undefined|NaN|<img>/);
    assert.match(html, /&lt;img&gt;/);
    assert.equal(r.months.length, 24);
    assert.equal(r.picks[0], r.main);
    assert.ok(r.stay.every((m) => m.move < 62 && m.rise >= 58));
    assert.ok(r.avoid.every((m) => m.move < 58 && m.rise < 58));
    assert.ok(r.months.every((m, j) => !j || isoDate(m.start) === isoDate(addDays(r.months[j - 1].end, 1))));
    let last = isoDate(today);
    for (const group of Object.values(r.days)) {
      assert.equal(group.length, 3);
      const dates = group.map(({ d }) => isoDate(d));
      assert.equal(new Set(dates).size, 3);
      assert.ok(dates.every((date) => date > last));
      assert.ok(group.every(({ d }) => dow(d) > 0 && dow(d) < 6));
      last = dates.sort().at(-1);
    }
  }
});

test('직장운 마지막 장은 추천한 해 이후 옮기기 최고점과 두 축의 분류를 구분한다', () => {
  const input = { ...person, y: 1993, m: 6, d: 7, gender: 'F', time: null };
  const { r, html } = careerBook(buildChart(input), input, start);
  assert.equal(r.main.start.y, 2027);
  assert.deepEqual(r.years.map(({ y, move, rise }) => [y, move, rise]), [
    [2027, 57, 67], [2028, 69, 65], [2029, 69, 76], [2030, 63, 55], [2031, 86, 85], [2032, 88, 80],
  ]);
  const last = html.slice(html.indexOf('id="years"')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(last, /2029년 69 76 옮겨서 크는 해/);
  assert.match(last, /옮겨서 크는 해.*옮기기와 인정받기.*함께 높/);
  assert.match(last, /2027년 이후.*표에서 옮기기 점수가 가장 높은 해는 2032년\(88점\)/);
  assert.doesNotMatch(last, /다음으로 눈여겨볼/);
});

test('추천 연도는 비교에서 빼고 공동 최고점, 60점 경계와 마지막 해를 구별한다', () => {
  const years = [{ y: 2027, move: 97 }, { y: 2028, move: 60 }, { y: 2029, move: 59 }, { y: 2030, move: 60 }];
  const tied = laterMoveSummary(years, 2027);
  assert.match(tied, /2028년·2030년\(공동 60점\)/);
  assert.doesNotMatch(tied, /97점|없습니다/);
  const low = laterMoveSummary(years.slice(0, 3), 2028);
  assert.match(low, /2029년\(59점\).*뚜렷한 해가 없습니다/);
  const last = laterMoveSummary(years, 2030);
  assert.match(last, /표의 마지막 해/);
  assert.doesNotMatch(last, /최고점|가장 높은|undefined|NaN/);
});

test('새 상품은 기본 비공개이며 계정 설정을 켜면 한영 메뉴, 대표 주소와 사이트맵에 들어간다', (t) => {
  const before = process.env.FORTUNE_QUESTION_PRODUCTS,
    paid = process.env.FORTUNE_PAID_READINGS;
  t.after(() => {
    for (const [k, v] of [
      ['FORTUNE_QUESTION_PRODUCTS', before],
      ['FORTUNE_PAID_READINGS', paid],
    ]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const site = () => createSite({ site: 'https://fortune.example', assets: { js: '/script.js', css: '/styles.css' } });
  process.env.FORTUNE_QUESTION_PRODUCTS = '0';
  assert.ok(!site().render('/shop/timing/'));
  process.env.FORTUNE_QUESTION_PRODUCTS = '1';
  process.env.FORTUNE_PAID_READINGS = '1';
  const open = site();
  assert.ok(!open.render('/shop/timing/'));
  assert.ok(!open.sitemap().includes('/shop/timing/'));
  assert.match(open.render('/'), /class="m-photo"/);
  assert.equal(open.render('/').match(/data-pick-edition=/g).length, 7);
  for (const key of editionIds) {
    const detail = open.render('/shop/' + key + '/');
    assert.ok(detail.includes(`href="/shop/bundle/?extra=${key}#report-start"`));
    assert.ok(detail.includes(`두 권 합계 ${fortuneProduct(bundleId([key])).price.toLocaleString('ko-KR')}원`));
    for (const prefix of ['', '/en']) {
      const path = prefix + '/shop/' + key + '/';
      assert.ok(open.sitemap().includes(path));
      assert.ok(open.render(path).includes('https://fortune.example' + path));
      assert.ok(open.render(prefix + '/shop/').includes(path));
    }
  }
  process.env.FORTUNE_PAID_READINGS = '0';
  assert.ok(!site().render('/shop/career/'));
});

test('여섯 권의 월별 흐름·순서·일간 점수가 기존 운세 및 표시 날짜와 일치한다', () => {
  const annual = yearMonths(chart, start.y);
  for (const id of otherEditions) {
    const plan = editionPlan(id, chart, start);
    assert.equal(plan.months.length, 24);
    assert.equal(plan.months.at(-1).through, '2028-11-30');
    if (editions[id].axes)
      assert.deepEqual(
        plan.months[0].scores,
        editions[id].axes.map((axis) => annual.at(-1).cats.find((c) => c.key === axis).score),
      );
    plan.peaks.forEach((p, i) => assert.equal(p.scores[i], Math.max(...plan.months.map((m) => m.scores[i]))));
    plan.steps.forEach(({ key, picks }, i) => {
      for (const pick of picks) {
        const [y, m, d] = pick.date.split('-').map(Number);
        assert.equal(pick.score, day(chart, { y, m, d }).cats.find((c) => c.key === key).score);
        assert.ok(pick.date >= isoDate(addDays(start, i * 7 + 1)) && pick.date <= isoDate(addDays(start, i * 7 + 7)));
      }
    });
  }
});
test('실전 노트는 빈값과 분모 0을 거부하고 비용·시간 차이와 윤년을 정확히 계산한다', () => {
  assert.equal(worksheet('money', ['', 2, 2]), null);
  assert.equal(worksheet('money', [200, 2, 0]), null);
  assert.equal(worksheet('money', [100000, 10000, 3])[1], '시간당 30,000원');
  assert.deepEqual(worksheet('move', [500000, 490000, 70, 90, 20]), [
    '월비용이 10,000원 줄어요',
    '월 통근 시간이 400분 늘어요',
  ]);
  assert.match(worksheet('study', ['2028-03-01'], '2028-01-01').at(-1), /2028-02-29/);
  assert.equal(worksheet('study', ['2027-02-29'], '2027-01-01'), null);
  assert.match(worksheet('health', [4, 20, 90])[0], /10분 더/);
  for (const id of ['love', 'social']) assert.equal(worksheet(id, ['1'])[1], editions[id].cases[1][2]);
});

test('비슷한 달을 비교할 때 반복된 근거 대신 두 점수의 실제 공동 순위를 보여준다', () => {
  const a = { reading: '12월은 정산을 확인해요. 시간도 적어 보세요.', scores: [81,75] };
  const b = { reading: '2월은 정산을 확인해요. 시간도 적어 보세요.', scores: [81,76] };
  const [, note] = monthNotes(editions.money,[a,b],a,b);
  assert.doesNotMatch(note.text,/정산을 확인해요/);
  assert.match(note.summary,/81점\(1위\)/);
});

test('운세책과 강화판 7종의 128가지 조합은 선택 순서와 무관하고 한 권에 500원이다', () => {
  assert.equal(editionIds.length, 7);
  for (let mask = 0; mask < (1 << editionIds.length); mask++) {
    const chosen = editionIds.filter((_, i) => mask & (1 << i));
    const id = bundleId(chosen.slice().reverse());
    assert.deepEqual(bundleExtras(id), chosen);
    assert.equal(fortuneProduct(id).price, 990 + 500 * chosen.length);
    assert.equal(forSale(id, true), true);
    assert.equal(forSale(id, false), !chosen.length);
  }
  assert.equal(bundleId(['career', 'career']), null);
  for (const id of ['bundle_money_career', 'bundle_move_move', 'bundle_', 'bundle_x', 'bundle_timing']) {
    assert.equal(fortuneProduct(id), null);
    assert.equal(forSale(id, true), false);
  }
});

test('모든 강화판과 기본 책은 한 번만 결제하고 각 권을 다시 열 수 있다', async t => {
  const { service, owner, approve } = await fixture(t);
  const id = bundleId(editionIds);
  await assert.rejects(service.create(input(id, 1490), owner), { status: 409 });
  await assert.rejects(service.create({ ...input(id, 4490), quantity: 2 }, owner), { status: 400 });
  const order = await service.create(input(id, 4490), owner);
  assert.equal((await service.payment(order.id, owner)).amount, 4490);
  await approve(order);
  const result = await service.get(order.id, owner, true);
  assert.deepEqual(Object.keys(result.reports), ['book', ...editionIds]);
  assert.equal(new Set(Object.values(result.reports)).size, 8);
  for (const key of ['bundle', ...editionIds]) assert.equal((await service.create(input(key, 990), owner)).id, order.id);
  assert.equal((await service.create(input('bundle_money_love', 1990), owner)).id, order.id);
  assert.equal((await service.list(owner)).length, 1);
});

test('직장운 없이 고른 강화판도 중복 결제를 막고 결제 전에 주문을 재검사한다', async t => {
  const { service, owner, approve } = await fixture(t);
  const pending = await service.create(input('bundle_money_study', 1990), owner);
  const paid = await service.create(input('study', 990), owner);
  await approve(paid);
  await assert.rejects(service.payment(pending.id, owner), /이미 학업/);
  await assert.rejects(service.create(input('bundle_study_love', 1990), owner), /이미 학업/);
  const clean = await service.create(input('bundle_money_love', 1990), owner);
  assert.equal((await service.payment(clean.id, owner)).amount, 1990);
});

test('운세책 연도 보관 · 단권과 추가판의 토정비결 연도는 주문별로 보존하고 구판은 추측하지 않는다', async t => {
  const {service,store,owner} = await fixture(t);
  const ids = new Set();
  for (const productId of ['bundle',bundleId(['love','study'])]) {
    const {price} = fortuneProduct(productId);
    for (const tojeongYear of [2026,2027]) {
      const request = {...input(productId,price), tojeongYear};
      const order = await service.create(request,owner);
      const stored = await store.get(order.id);
      ids.add(order.id);
      assert.equal(stored.targetYear,2027);
      assert.equal(stored.tojeongYear,tojeongYear);
      assert.equal(order.amount,price);
      assert.equal((await service.create(request,owner)).id,order.id);
      const listed = (await service.list(owner)).find(o=>o.id === order.id);
      for (const visible of [listed,await service.get(order.id,owner)]) {
        assert.equal(visible.targetYear,2027);
        assert.equal(visible.tojeongYear,tojeongYear);
        assert.equal(visible.productId,productId);
        for (const key of ['people','owner','reports','scope','fingerprint']) assert.ok(!(key in visible));
      }
    }
  }
  assert.equal(ids.size,4);
  const legacy = await store.get([...ids][0]);
  delete legacy.tojeongYear;
  await store.put(legacy);
  assert.equal((await service.get(legacy.id,owner)).tojeongYear,undefined);
  assert.equal((await service.get(legacy.id,owner)).legacyBundle,undefined);
  legacy.reports = {annual:'구판 신년운세',tojeong:'구판 토정비결',lifetime:'구판 평생 사주'};
  await store.put(legacy);
  const old = (await service.list(owner)).find(o=>o.id===legacy.id);
  assert.equal(old.legacyBundle,true);
  assert.equal((await service.get(legacy.id,owner)).legacyBundle,true);
  assert.equal(old.reports,undefined);
  assert.equal(old.tojeongYear,undefined);
  const single = await service.create(input('love',990),owner);
  assert.ok(!('tojeongYear' in await service.get(single.id,owner)));
});

async function fixture(t, initial = '2026-12-26T12:00:00+09:00') {
  const dir = await mkdtemp(join(tmpdir(), 'fortune-questions-'));
  const store = createOrderStore(dir);
  const config = {
    enabled: true,
    questions: true,
    mode: 'sandbox',
    origin: 'http://localhost',
    clientId: 'sandbox',
    secretKey: 'test-only',
  };
  const owner = sha256('a'.repeat(64));
  let now = Date.parse(initial);
  const payments = new Map();
  const gateway = {
    lookup: async (tid) => payments.get(tid),
    approve: async (tid) => payments.get(tid),
  };
  const service = createCommerceService({ store, config, gateway, now: () => now });
  const second = createCommerceService({ store: createOrderStore(dir), config, gateway, now: () => now });
  async function approve(order, server = service) {
    const tid = 'T' + payments.size,
      amount = order.amount,
      ediDate = 'test-date';
    payments.set(tid, {
      status: 'paid',
      amount,
      balanceAmt: amount,
      tid,
      ediDate,
      currency: 'KRW',
      orderId: order.id,
      signature: sha256(tid + amount + ediDate + config.secretKey),
    });
    await server.callback(
      {
        orderId: order.id,
        authToken: 'test',
        authResultCode: '0000',
        clientId: config.clientId,
        tid,
        amount,
        signature: sha256('test' + config.clientId + amount + config.secretKey),
      },
      order.state,
    );
  }
  t.after(() => rm(dir, { recursive: true, force: true }));
  return {
    config,
    store,
    service,
    owner,
    gateway,
    approve,
    second,
    advance(days) {
      now += days * 86400000;
      return todayKST(now);
    },
  };
}

test('가격·기준일·수량 검증, 달력 판매 차단, 같은 강화판 재열람과 다른 책 구분', async (t) => {
  const { config, service, owner, approve, advance } = await fixture(t);
  const request = input('money', 990);
  await assert.rejects(service.create(input('timing', 500), owner), { status: 409 });
  config.questions = false;
  await assert.rejects(service.create(request, owner), { status: 409 });
  config.questions = true;
  await assert.rejects(service.create({ ...request, confirmedAmount: 1 }, owner), { status: 409 });
  await assert.rejects(service.create({ ...request, quantity: 2 }, owner), { status: 400 });
  const order = await service.create({ ...request, amount: 1 }, owner);
  assert.equal((await service.payment(order.id, owner)).amount, 990);
  await assert.rejects(service.get(order.id, owner, true), { status: 402 });
  await approve(order);
  const next = advance(1);
  await assert.rejects(service.create(request, owner), { status: 409 });
  await assert.rejects(service.create(
    { ...input('money', 990, next), people: [{ ...person, name: '다른 이름' }] },
    owner,
  ), e => e.status === 409 && e.ownership?.kind === 'similar');
  const repeat = await service.create(input('money', 990, next), owner);
  assert.equal(repeat.id, order.id);
  assert.equal(repeat.status, 'PAID');
  assert.ok(!('scope' in (await service.get(order.id, owner))));
  const another = await service.create(input('study', 990, next), owner);
  assert.notEqual(another.id, order.id);
  const fresh = await service.create(input('money', 990, advance(732)), owner);
  assert.notEqual(fresh.id, order.id);
});

test('한 번에 산 두 권은 각각 읽을 수 있고 단독 재결제와 다른 브라우저의 접근을 막는다', async (t) => {
  const { config, service, owner, store, gateway, approve } = await fixture(t);
  const order = await service.create(input('bundle_career', 1490), owner);
  assert.equal((await service.payment(order.id, owner)).amount, 1490);
  const server = createCommerceRouter({ config, store, gateway }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const read = (reading, token = 'a') =>
    fetch(`http://127.0.0.1:${server.address().port}/orders/${order.id}/report?reading=${reading}`, {
      headers: { cookie: 'fortune_buyer=' + token.repeat(64) },
    });
  assert.equal((await read('career')).status, 402);
  await approve(order);
  assert.equal((await read('career', 'b')).status, 404);
  assert.equal((await read('other')).status, 404);
  assert.equal((await read('money')).status, 404);
  const pdf = await fetch(`http://127.0.0.1:${server.address().port}/orders/${order.id}/pdf?reading=money`,
    { headers: { cookie: 'fortune_buyer=' + 'a'.repeat(64) } });
  assert.equal(pdf.status, 404);
  assert.match(await (await read('career')).text(), /24개월 지도/);
  assert.match(await (await read('book')).text(), /id="part-3"/);
  assert.equal((await service.create(input('bundle', 990), owner)).id, order.id);
  assert.equal((await service.create(input('career', 990), owner)).id, order.id);
});

test('기존 한 권 보유자는 합본 주문으로 같은 풀이를 두 번 사지 않는다', async (t) => {
  const { service, owner, approve } = await fixture(t);
  const single = await service.create(input('career', 990), owner);
  await approve(single);
  await assert.rejects(service.create(input('bundle_career', 1490), owner), /이미 직장운/);
});

test('출생 시각 모름의 입력 방식은 무시하고, 이름만 바뀌면 본인 확인 후 분리한다', async t => {
  for (const [id, amount] of [['bundle',990],['money',990],['bundle_money',1490]]) {
    const { service, owner, approve } = await fixture(t);
    const request = input(id, amount);
    const original = await service.create(request, owner);
    await approve(original);
    const repeat = await service.create({ ...request, people: [{ ...person, timeMode: 'branch' }] }, owner);
    assert.equal(repeat.id, original.id);
    const renamed = { ...request, people: [{ ...person, name: '가을' }] };
    await assert.rejects(service.create(renamed, owner), e => e.status === 409 && e.ownership?.kind === 'similar');
    assert.equal((await service.list(owner)).length, 1);
    const other = await service.create({ ...renamed, differentPerson: true }, owner);
    assert.notEqual(other.id, original.id);
    assert.equal((await service.payment(other.id, owner)).amount, amount);
    await approve(other);
    assert.equal((await service.create(renamed, owner)).id, other.id);
    assert.equal((await service.create({ ...request, differentPerson: true }, owner)).id, original.id);
  }
});

test('이미 산 책을 뺄 수 없는 묶음은 빠진 단품만 안내하고 판매 중단 중 기존 승인만 열람한다', async t => {
  const { service, owner, config, approve } = await fixture(t);
  const original = await service.create(input('bundle',990), owner);
  await approve(original);
  await assert.rejects(service.create(input('bundle_money',1490),owner), e =>
    e.status === 409 && e.ownership?.kind === 'partial' && e.ownership.missing.join() === 'money');
  config.enabled = false;
  assert.equal((await service.list(owner)).length, 1);
  assert.equal((await service.get(original.id,owner,true)).status, 'PAID');
  await assert.rejects(service.get(original.id,'unknown',true), { status:404 });
  await assert.rejects(service.create(input('money',990),owner), { status:503 });
  await assert.rejects(service.payment(original.id,owner), { status:503 });
  config.clientId = 'other';
  await assert.rejects(service.get(original.id,owner,true), { status:409 });
});

test('판매 9종은 구매 전 발췌만 생성하고 본문의 같은 요약을 유지한다', async () => {
  const { normalizeReading, renderReading, createFortuneReport } = await import('../src/server/fortune-report.js');
  for (const id of ['bundle', ...editionIds, 'compatibility']) {
    const request = { ...input(id, 990), previewArea:'move' };
    if (id === 'compatibility') request.people = [person, { ...person, gender:'F', y:1992 }];
    const preview = renderReading(normalizeReading(request,start),start,'move',true);
    const book = createFortuneReport(request,start);
    assert.equal(preview.summary,book.summary,id);
    assert.equal(preview.excerpt,book.excerpt,id);
    assert.equal(preview.areaPreview,book.areaPreview,id);
    assert.ok(!preview.reports && !preview.html);
  }
});

test('결제 대기 중 같은 출생 정보의 다른 이름으로 구매했다면 재확인 전에는 준비를 막는다', async t => {
  const { service, owner, approve } = await fixture(t);
  const request = input('bundle',990);
  const pending = await service.create(request,owner);
  const named = await service.create({ ...request, people:[{...person,name:'다른 이름'}] },owner);
  await approve(named);
  await assert.rejects(service.payment(pending.id,owner), e=>e.ownership?.kind==='similar');
  await assert.rejects(service.create(request,owner), e=>e.ownership?.kind==='similar');
  const retry = { ...request,differentPerson:true };
  const other = await service.create(retry,owner);
  assert.notEqual(other.id, pending.id);
  assert.equal((await service.create(retry,owner)).id,other.id);
  assert.equal((await service.payment(other.id,owner)).amount,990);
});

test('판매 중단에서도 승인 확인 정보가 없거나 검증에 실패하면 원문을 차단한다', async t => {
  const { service, owner, approve, config, gateway } = await fixture(t);
  const paid = await service.create(input('money',990),owner);
  await approve(paid);
  config.enabled = false;
  config.canRead = false;
  await assert.rejects(service.list(owner),{status:503});
  await assert.rejects(service.get(paid.id,owner,true),{status:503});
  config.canRead = true;
  gateway.lookup = async () => ({});
  await assert.rejects(service.get(paid.id,owner,true),{status:409});
});

test('독립된 두 서버에서 이미 열린 단품과 묶음 결제창을 동시에 승인해도 겹치는 권리는 한 번만 청구한다', async t => {
  const { service, second, owner, approve, gateway, store } = await fixture(t);
  const single = await service.create(input('love', 990), owner);
  const pack = await second.create(input('bundle_love', 1490), owner);
  await service.payment(single.id, owner);
  await second.payment(pack.id, owner);
  let charges = 0;
  const pay = gateway.approve;
  gateway.approve = tid => { charges++; return pay(tid); };
  const attempts = await Promise.allSettled([approve(single), approve(pack, second)]);
  assert.equal(charges, 1);
  assert.deepEqual(attempts.filter(a => a.status === 'rejected').map(a => a.reason.status), [409]);
  const orders = await store.own(owner);
  assert.equal(orders.filter(o => o.status === 'PAID').length, 1);
  assert.equal(orders.filter(o => o.tid).length, 1);
});

test('승인 응답이 불확실할 때도 같은 권리는 다시 청구하지 않고 거래 조회를 기다린다', async t => {
  const { service, owner, approve, store } = await fixture(t);
  const single = await service.create(input('study', 990), owner);
  const pack = await service.create(input('bundle_study', 1490), owner);
  for (const status of ['PENDING', 'REVIEW']) {
    await store.put({ ...single, status, tid: 'FIRST' });
    await assert.rejects(service.payment(pack.id, owner), { status: 409 });
    await assert.rejects(approve(pack), { status: 409 });
    assert.ok(!(await store.get(pack.id)).tid);
  }
  await store.put({ ...single, status: 'CANCELLED', tid: 'FIRST' });
  await approve(pack);
  assert.equal((await store.get(pack.id)).status, 'PAID');
});

test('한국 자정을 넘긴 강화판은 결제창을 먼저 열었어도 승인을 중단하고 기존 거래는 조회로 복구한다', async t => {
  const { service, owner, store, approve, gateway, advance } = await fixture(t, '2026-12-31T23:59:55+09:00');
  const today = { y: 2026, m: 12, d: 31 };
  const original = await service.create(input('money', 990, today), owner);
  const started = await service.create(input('study', 990, today), owner);
  await service.payment(original.id, owner);
  await store.put({ ...started, tid: 'T1' });
  advance(6 / 86400);
  let charges = 0;
  gateway.approve = () => { charges++; };
  await assert.rejects(service.payment(original.id, owner), { status: 409, refreshReading: true });
  await assert.rejects(approve(original), { status: 409, refreshReading: true });
  assert.ok(!(await store.get(original.id)).tid);
  await approve(started);
  assert.equal((await store.get(started.id)).status, 'PAID');
  assert.equal(charges, 0);
});

test('출생 정보가 같아도 다른 사람으로 확인했다면 먼저 산 사람의 조언으로 원고를 바꾸지 않는다', async t => {
  const { service, owner, approve, store } = await fixture(t, '2026-12-31T12:00:00+09:00');
  const today = { y: 2026, m: 12, d: 31 };
  const a = { ...person, y: 1990, m: 5, d: 17, name: '가' };
  const b = { ...a, name: '나' };
  const first = await service.create({ ...input('love', 990, today), people: [a] }, owner);
  await approve(first);
  const next = { ...input('bundle_love', 1490, today), people: [b] };
  await assert.rejects(service.create(next, owner), e => e.ownership?.kind === 'similar');
  const separate = await service.create({ ...next, differentPerson: true }, owner);
  const fresh = await service.create(next, 'other-browser');
  assert.deepEqual(separate.reports, fresh.reports);
  assert.equal(separate.adviceHistory, fresh.adviceHistory);
  assert.equal((await service.payment(separate.id, owner)).amount, 1490);
  const legacy = { ...separate, reports: { book: '구판' } };
  delete legacy.adviceHistory;
  await store.put(legacy);
  await assert.rejects(service.payment(legacy.id, owner), { status: 409, refreshReading: true });
  const restored = await service.create({ ...next, differentPerson: true }, owner);
  assert.equal(restored.id, separate.id);
  assert.deepEqual(restored.reports, fresh.reports);
  assert.equal((await service.payment(restored.id, owner)).amount, 1490);
});

test('선택권 승인 응답과 망취소가 유실되면 기존 거래부터 확인하고 별도 주문 승인도 막는다', async t => {
  const { service, second, owner, approve, gateway, store } = await fixture(t);
  const buy = { productId:'bundle', quantity:2, targetYear:2027, tojeongYear:2027, purchaseConsent:true };
  const first = await service.create(buy, owner);
  const other = { ...first, id:'fortune_' + '9'.repeat(36) };
  await store.put(other);
  await second.payment(other.id, owner);
  const lookup = gateway.lookup;
  let approvals = 0;
  gateway.approve = async () => { approvals++; throw Error('승인 응답 유실'); };
  gateway.lookup = gateway.netCancel = async () => { throw Error('조회 지연'); };
  await assert.rejects(approve(first), /승인 응답 유실/);
  assert.equal((await store.get(first.id)).status, 'REVIEW');
  const prior = { status:409, creditOrder:first.id };
  await assert.rejects(second.payment(first.id, owner), prior);
  await assert.rejects(second.create(buy, owner), prior);
  await assert.rejects(second.payment(other.id, owner), prior);
  await assert.rejects(approve(other, second), prior);
  assert.equal(approvals, 1);
  assert.equal((await store.get(other.id)).tid, undefined);
  assert.equal((await second.create({ ...buy, quantity:3 }, owner)).amount, 2970);
  assert.equal((await second.create({ ...buy, tojeongYear:2026 }, owner)).amount, 1980);
  gateway.lookup = lookup;
  await assert.rejects(second.create(buy, owner), prior);
  assert.equal((await store.get(first.id)).status, 'PAID');
  await assert.rejects(second.payment(first.id, owner), prior);
  assert.equal(approvals, 1);
  assert.equal((await second.create(buy, owner)).id, other.id);
  assert.equal((await second.payment(other.id, owner)).amount, 1980);
  gateway.lookup = async tid => ({ ...await lookup(tid), status:'cancelled', balanceAmt:0 });
  assert.equal((await second.get(first.id, owner)).status, 'CANCELLED');
  await assert.rejects(second.payment(first.id, owner), { ...prior, creditCancelled: true });
  assert.equal(approvals, 1);
});

test('같은 양력·음력 생일은 구판과 대기 중에도 한 번만 승인하고 이름·시각 차이는 유지한다', async t => {
  const { service, second, owner, store, approve } = await fixture(t);
  const solar = { ...person, y:1990, m:5, d:17 };
  const lunar = { ...solar, calendar:'lunar', m:4, d:23, leap:false };
  const love = { ...input('love', 990), people:[solar] };
  const first = await service.create(love, owner);
  const alternate = { ...input('bundle_love', 1490), people:[lunar] };
  const competing = await second.create(alternate, owner);
  await second.payment(competing.id, owner);
  delete first.scope.alias;
  await store.put(first);
  await approve(first);
  await assert.rejects(approve(competing, second), {status:409});
  assert.equal((await second.create({ ...love, people:[lunar] }, owner)).id, first.id);
  const rename = { ...love, people:[{ ...lunar, name:'다른이' }] };
  await assert.rejects(second.create(rename, owner), e => e.ownership?.kind === 'similar');
  const distinct = await second.create({ ...rename, differentPerson:true }, owner);
  assert.equal((await second.payment(distinct.id, owner)).amount, 990);
  const known = await second.create({ ...love, people:[{ ...lunar, noTime:false, time:'15:31' }] }, owner);
  assert.notEqual(known.id, first.id);
  const book = { ...input('bundle',990), people:[lunar] };
  const purchased = await second.create(book, owner);
  assert.ok(purchased.adviceHistory);
  await approve(purchased, second);
  assert.equal((await service.create({ ...book, people:[solar] }, owner)).id, purchased.id);
  const pair = { ...input('compatibility',990), people:[lunar,person] };
  const pairOrder = await service.create(pair, owner);
  await approve(pairOrder);
  assert.equal((await second.create({ ...pair, people:[solar,person] }, owner)).id, pairOrder.id);
});

test('새해에 지난 토정비결 연도를 담은 운세책과 선택권은 새로 승인하지 않고 이미 산 선택권은 유지한다', async t => {
  const { service, owner, approve, advance } = await fixture(t, '2026-12-31T23:59:55+09:00');
  const request = { ...input('bundle',990), tojeongYear:2026 };
  const paid = await service.create({ ...request, quantity:2 }, owner);
  await approve(paid);
  const pending = await Promise.all([1,2].map(quantity => service.create({ ...request, quantity }, owner)));
  for (const o of pending) await service.payment(o.id, owner);
  advance(6 / 86400);
  for (const o of pending) {
    assert.equal((await service.get(o.id,owner)).canPay, false);
    await assert.rejects(service.payment(o.id,owner), {status:409,refreshReading:true});
    await assert.rejects(approve(o), {status:409,refreshReading:true});
  }
  const added = await service.addMembers(paid.id, owner, {people:[person], firstIndex:1, privacyConsent:true});
  assert.equal(added.remaining, 1);
  assert.equal((await service.member(paid,1)).tojeongYear, 2026);
});

test('판매 중단 중 선택권은 결제 조회가 유효할 때만 차감하고 이전 음력 등록을 다시 확인한다', async t => {
  const { service, config, owner, gateway, approve, store } = await fixture(t);
  const request = { productId:'bundle', quantity:3, targetYear:2027, purchaseConsent:true };
  const order = await service.create(request,owner);
  await approve(order);
  config.enabled = false;
  config.canRead = true;
  const single = { firstIndex:1, privacyConsent:true, people:[{ ...person, y:1990, m:4, d:23, calendar:'lunar', leap:false }] };
  await assert.rejects(service.create(request, owner),{status:503});
  assert.equal((await service.addMembers(order.id,owner,single)).remaining,2);
  const repeat = { ...single, firstIndex:2, people:[{ ...person, y:1990, m:5, d:17 }] };
  await assert.rejects(service.addMembers(order.id,owner,repeat), e => e.status === 409 && e.repeatMembers.positions[0] === 1);
  config.canRead = false;
  await assert.rejects(service.addMembers(order.id,owner,repeat),{status:503});
  config.canRead = true;
  const lookup = gateway.lookup;
  gateway.lookup = async () => { throw Error('조회 실패'); };
  await assert.rejects(service.addMembers(order.id,owner,repeat),/조회 실패/);
  gateway.lookup = async tid => ({ ...await lookup(tid), status:'cancelled', balanceAmt:0 });
  await assert.rejects(service.addMembers(order.id,owner,repeat),{status:402});
  assert.equal((await store.members(order.id)).length,1);
});
