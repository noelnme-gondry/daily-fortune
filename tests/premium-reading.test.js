import { bundleYear } from '../src/domain/book-edition.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { presentStoredReport, tojeongPremium } from '../src/server/premium-report.js';
import { READING_CHAPTERS, READING_TOPICS, topicEvidence, monthPractices } from '../src/domain/premium-reading.js';
import { calculateTojeong } from '../src/domain/tojeong.js';
import { buildChart, lifetime, compat } from '../src/engine/index.js';
import { lifeView } from '../src/client/life-tool.js';
import { tojeongView } from '../src/client/tojeong-view.js';
import { compatView } from '../src/client/compat-tool.js';
import { trackPurchase, trackCommerceStep } from '../src/client/purchase-analytics.js';

const today = { y: 2026, m: 11, d: 16 };
const person = { name: '가나다', calendar: 'solar', y: 1990, m: 5, d: 17, gender: 'M', noTime: true, timeMode: 'exact' };
const partner = { ...person, name: '라마바', gender: 'F', y: 1991 };
const input = id => ({ productId: id, people: id === 'compatibility' ? [person, partner] : [person], targetYear: id === 'annual' ? 2027 : 2026, privacyConsent: true });
const readings = JSON.parse(readFileSync(new URL('../src/content/tojeong-144.json', import.meta.url), 'utf8'));
for (const id of ['annual', 'tojeong', 'lifetime', 'compatibility']) test(`${id}: 판매 목차 모두 실제 해설로 제공하고 도움말·오프라인 펼침을 포함한다`, () => {
  const { html } = createFortuneReport(input(id), today);
  for (const chapter of READING_CHAPTERS[id]) assert.equal(html.split(`id="reading-${chapter.id}"`).length - 1, 1);
  assert.match(html, /좋지 않은 풀이가 마음에 남을 때/);
  assert.match(html, /이번 풀이와 함께 살펴볼 점/);
  assert.match(html, /<details class="reading-fold"/);
  assert.doesNotMatch(html, /<script\b|<dialog\b|<iframe\b/);
  assert.match(html, /fonts.googleapis.com/);
  assert.doesNotMatch(html, /:root\{color-scheme:light/);
});
test('보강된 사주·궁합 점수는 기존 엔진과 같고 전체 연도와 계산 근거를 읽을 수 있다', () => {
  const a = buildChart(person), b = buildChart(partner), life = lifetime(a, today), comp = compat(a, b, today);
  const l = createFortuneReport(input('lifetime'), today).html;
  for (const cycle of life.daeun) assert.ok(l.includes(`종합 ${cycle.score}점`));
  for (let y = 2026; y <= 2040; y++) assert.ok(l.includes(`<th scope="row">${y}</th>`));
  assert.match(l, /강약을 계산한 과정/); assert.match(l, /대운 시작과 방향/);
  const c = createFortuneReport(input('compatibility'), today).html;
  for (const cat of comp.cats) assert.ok(c.includes(`<strong>${cat.score}</strong>점`));
  assert.match(c, /출생 시각을 몰라 시주를 제외/);
  assert.doesNotMatch(c, /undefined|NaN/);
});
test('토정비결 분야 해설은 실제 원문을 인용하고, 없는 주제에 길흉을 만들지 않는다', () => {
  for (const reading of Object.values(readings)) for (const topic of READING_TOPICS) {
    for (const evidence of topicEvidence(reading, topic)) assert.ok([reading.chongun, ...Object.values(reading.months)].some(text => text.includes(evidence.text)));
  }
  assert.deepEqual(topicEvidence({ chongun: '푸른 하늘.', months: { 1: '밝은 달.' } }, READING_TOPICS[0]), []);
  const r = calculateTojeong(person, 2026);
  const html = tojeongPremium(r, readings['532']);
  assert.match(html, /이번 풀이와 함께 살펴볼 점/);
  assert.match(html, /확인할 수 있는 일정·약속·부담/);
  assert.match(html, /기대하는 돈과 이미 확보한 돈을 구분/);
  for (let m = 1; m <= 12; m++) assert.ok(html.includes(`id="tj-month-${m}"`));
});
for (const id of ['tojeong', 'lifetime', 'compatibility']) test(`${id}: 기존 주문 원본을 보존하며 테마·숨겨진 설명·마무리 안내를 갱신한다`, () => {
  const a = buildChart(person), b = buildChart(partner), r = calculateTojeong(person, 2026);
  const body = id === 'tojeong' ? tojeongView(r, readings[r.code], person.name) : id === 'lifetime' ? lifeView(lifetime(a, today), a, today) : compatView(compat(a, b, today), a, b, today);
  const order = { productId: id, title: '기존 구매', html: `<!doctype html><html><style>:root{color-scheme:light}</style><main class="download-report"><header>풀이 기준일 2026-11-16</header>${body}<footer>기존 안내</footer></main></html>` };
  const original = order.html, result = presentStoredReport(order);
  assert.equal(order.html, original);
  assert.match(result, /data-reading-version="2"/);
  assert.match(result, /풀이를 읽고 난 뒤/);
  assert.doesNotMatch(result, /:root\{color-scheme:light|<dialog\b/);
  if (id === 'lifetime') assert.match(result, /<details class="reading-fold" id="life-event-/);
  if (id === 'tojeong') assert.match(result, /생활 속 여섯 가지 이야기/);
  assert.equal(presentStoredReport({ ...order, html: result }), result);
});
test('궁합의 표지 그림과 자동 쪽수는 원본을 바꾸지 않고 열람할 때 한 번만 적용한다', () => {
  const body = '<main class="download-report" data-reading-version="2"><section id="reading-together">원문 $&</section></main>';
  const html = `<html><style>old{}</style><body>${body}</body></html>`;
  const order = Object.freeze({productId:'compatibility', html});
  const next = presentStoredReport(order);
  assert.equal(order.html, html);
  assert.ok(next.includes(body));
  assert.match(next, /--pair-art:url\(data:image\/webp/);
  assert.match(next, /counter\(pages,/);
  assert.equal(presentStoredReport({...order, html:next}), next);
});

test('구판 신년운세와 세 풀이를 다시 표시해도 구매 당시 본문과 목차 연결을 유지한다', () => {
  for (const {id} of READING_CHAPTERS.bundleLegacy) {
    const original = `<article><h2>${id} 원문</h2><p>합성 기준값 72점</p></article>`;
    const html = `<main class="download-report"><header>풀이 기준일 2026-11-16</header>${original}</main>`;
    for (const title of ['구판 단품',undefined]) {
      const order = Object.freeze({productId:id, html, title});
      const result = presentStoredReport(order);
      assert.equal(order.html,html);
      assert.ok(result.includes(original));
      assert.match(result,/풀이 기준일 2026-11-16/);
      assert.doesNotMatch(result,/<(?:title|h1)>undefined</);
      const toc = result.match(/<nav class="reading-toc"[^>]*>(.*?)<\/nav>/s)[1];
      const anchors = [...toc.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
      assert.deepEqual(anchors,['reading-original','reading-closing']);
      for (const anchor of anchors) assert.equal(result.split(`id="${anchor}"`).length,2);
      assert.equal(presentStoredReport({...order,html:result}),result);
    }
  }
});

test('구매 제목·이름은 해설과 문서에서 HTML로 실행되지 않는다', () => {
  const r = createFortuneReport({ ...input('compatibility'), people: [{ ...person, name: '<img src=x>' }, { ...partner, name: '<script>x' }] }, today);
  assert.doesNotMatch(r.html, /<img src=x>|<script>x/);
  assert.match(r.html, /&lt;img src=x&gt;/);
});
test('GA 구매: 승인된 실결제만 금액·통화·상품으로 기록하고 재방문·저장 차단·GA 미연결을 처리한다', async t => {
  const events = [], storage = new Map(), oldWindow = globalThis.window, oldStorage = globalThis.localStorage;
  t.after(() => { globalThis.window = oldWindow; globalThis.localStorage = oldStorage; });
  globalThis.window = { gtag: (...args) => events.push(args) };
  globalThis.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) };
  const order = { id: 'fortune_00000000-0000-4000-8000-000000000001', productId: 'lifetime', title: '개인 이름의 사주', mode: 'live', status: 'PAID', amount: 990 };
  for (const changed of [{ mode: 'sandbox' }, { status: 'PENDING' }, { status: 'REVIEW' }, { status: 'CANCELLED' }, { amount: 1 }, { id: '' }]) assert.equal(await trackPurchase({ ...order, ...changed }), false);
  assert.equal(await trackPurchase({...order,partialRefund:true}), false);
  const legacyKey = 'myod:purchase:' + order.id;
  storage.set(legacyKey, 'sent');
  assert.equal(await trackPurchase(order), false);
  storage.delete(legacyKey);
  assert.equal(await trackPurchase(order), true); assert.equal(await trackPurchase(order), false);
  assert.deepEqual(events.map(e => e[1]), ['purchase', 'purchase_lifetime']);
  assert.equal(events[1][2].value, undefined);
  assert.equal(events[0][1], 'purchase'); assert.equal(events[0][2].value, 990); assert.equal(events[0][2].currency, 'KRW');
  assert.equal(events[0][2].items[0].item_name, '평생 사주');
  assert.ok(!JSON.stringify(events).includes('개인 이름'));
  assert.match(events[0][2].transaction_id, /^tx_[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(events).includes(order.id));
  assert.equal(storage.has(legacyKey), false);
  window.gtag = undefined;
  const next = { ...order, id: 'fortune_00000000-0000-4000-8000-000000000002' };
  assert.equal(await trackPurchase(next), false);
  window.gtag = (...args) => events.push(args);
  localStorage.getItem = () => { throw new Error('blocked'); }; localStorage.setItem = () => { throw new Error('blocked'); };
  assert.equal(await trackPurchase(next), true); assert.equal(await trackPurchase(next), false);
  const bundle = { ...order, productId: 'bundle_money_love', amount: 1990, id: 'fortune_00000000-0000-4000-8000-000000000003' };
  assert.equal(await trackPurchase(bundle), true);
  assert.equal(await trackPurchase(bundle), false);
  assert.equal(events.at(-2)[2].value, 1990);
  assert.deepEqual(events.at(-2)[2].items.map(i => [i.item_id, i.price]), [['bundle', 990], ['money', 500], ['love', 500]]);
  assert.equal(events.at(-1)[1], 'purchase_bundle_editions');
  trackCommerceStep('view_item', 'tojeong'); trackCommerceStep('begin_checkout', 'compatibility');
  assert.deepEqual(events.slice(-2).map(e => e[1]), ['view_item', 'begin_checkout']);
});


test('토정 144괘의 월별 행동은 해당 달 원문의 표현에만 연결된다', () => {
  for (const [code, reading] of Object.entries(readings)) {
    const practices = monthPractices(reading, code);
    practices.forEach((choice, i) => {
      if (choice) assert.ok(choice.action && reading.months[i + 1].includes(choice.source));
    });
  }
  const sample = { months: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, i < 3 ? '재물을 살핀다.' : '푸른 하늘.'])) };
  const choices = monthPractices(sample, '111');
  assert.equal(new Set(choices.slice(0, 3).map(choice => choice.action)).size, 3);
  assert.ok(choices.slice(3).every(choice => choice === null));
});

test('가상 사례의 발췌는 같은 입력으로 구매한 문단과 일치하며 해가 바뀌면 다시 계산한다', async () => {
  const { bookContents, compatibilitySamples } = await import('../src/site/product-samples.js');
  const { passageBody } = await import('../src/server/reading-passages.js');
  const { fortuneProduct } = await import('../src/domain/fortune-products.js');
  const first = { ...person, name: '가상 인물', time: '14:30', noTime: false };
  const second = { ...first, name: '가상 상대', gender: 'F', y: 1994, m: 9, d: 12, time: '10:00' };
  for (const date of [today, { y: 2027, m: 1, d: 1 }]) {
    for (const productId of ['tojeong', 'annual', 'lifetime', 'compatibility']) {
      const order = createFortuneReport({ productId, privacyConsent: true, targetYear: bundleYear(date),
        people: productId === 'compatibility' ? [first, second] : [first] }, productId === 'annual' ? { ...date, y: bundleYear(date) - 1 } : date);
      const storefront = productId === 'compatibility' ? compatibilitySamples(date) : bookContents(fortuneProduct('bundle'), date);
      if (productId === 'compatibility') assert.equal(order.title, '가상 인물과 가상 상대의 궁합');
      const excerpts = order.passages.filter(p => storefront.includes(`data-sample-passage="${p.id}"`));
      assert.ok(excerpts.length > 0);
      for (const p of excerpts) {
        assert.ok(storefront.includes(passageBody(p)));
        assert.ok(order.html.includes(passageBody(p)));
      }
    }
  }
});

test('144괘의 분기 발췌는 서로 다른 두 음력 달의 실제 연속 원문을 인용한다', async () => {
  const { tojeongPassages } = await import('../src/server/reading-passages.js');
  for (const [code, reading] of Object.entries(readings)) {
    const passages = tojeongPassages({ code, targetYear: 2027 }, reading);
    for (const [i, passage] of passages.entries()) {
      const month = Number(passage.title.match(/음력 (\d+)월/)[1]);
      const [otherTitle, excerpt] = passage.sections[1];
      const otherMonth = Number(otherTitle.match(/음력 (\d+)월/)[1]);
      for (const m of [month, otherMonth]) assert.equal(Math.floor((m - 1) / 3), i);
      assert.notEqual(month, otherMonth);
      assert.ok(reading.months[month].includes(passage.intro.match(/“(.+)”$/s)[1]));
      assert.ok(reading.months[otherMonth].includes(excerpt.slice(1, -1)));
    }
  }
});

test('세 해의 일과 돈은 각각의 실제 연간 해설을 함께 제공한다', async () => {
  const { year } = await import('../src/engine/index.js');
  const r = createFortuneReport(input('lifetime'), today);
  const c = buildChart(person);
  const { sections } = r.passages.find(p => p.id === 'lifetime-years');
  for (const [i, [, work, money]] of sections.entries()) {
    const { cats } = year(c, today.y + i);
    assert.equal(work, '일 · ' + cats.find(c => c.key === 'career').text);
    assert.equal(money, '돈 · ' + cats.find(c => c.key === 'money').text);
  }
});

test('같은 점수의 달과 연초·연말의 최고점에서 실제로 있는 이웃 달만 비교한다', async () => {
  const { annualPassages } = await import('../src/server/reading-passages.js');
  const area = { name: '금전운', key: 'money', score: 61, text: '연간 풀이' };
  const annual = { year: 2027, cats: [area] };
  const sample = scores => annualPassages(annual, scores.map((score, index) => ({
    m: index + 1, cats: [{ ...area, score, text: (index + 1) + '월 풀이' }],
  })))[0];
  const tied = sample([80, 80, ...Array(10).fill(50)]).sections;
  assert.match(tied[0][0], /1월·2월/);
  assert.match(tied[2][1], /2월에도/);
  assert.doesNotMatch(tied[2][1], /0월/);
  const last = sample([...Array(11).fill(50), 80]).sections[2][1];
  assert.match(last, /11월 50점에서 12월 80점/);
  assert.doesNotMatch(last, /13월/);
  assert.equal(sample(Array(12).fill(64)).sections.length, 1);
});

test('두 사람의 순서를 바꾸면 각자 상대를 보는 십신도 자리를 바꾼다', () => {
  const report = people => createFortuneReport({ ...input('compatibility'), people }, today);
  const basis = r => r.passages.find(p => p.id === 'compatibility-personality').sections[0].slice(1);
  const first = report([person, partner]), second = report([partner, person]);
  assert.deepEqual(basis(first), basis(second).reverse());
  assert.match(first.passages.find(p => p.id === 'compatibility-family').sections[0][2], /출생 시각/);
});

test('일곱 분야 비교 예시의 84개 점수와 발췌가 가상 인물의 3부 원본에 있다', async () => {
  const { publicSamplePassages } = await import('../src/site/product-samples.js');
  const example = { ...person, name: '가상 인물', noTime: false, time: '14:30' };
  for (const date of [today, { y: 2027, m: 7, d: 1 }]) {
    const year = bundleYear(date);
    const { reports } = createFortuneReport({ productId: 'bundle', people: [example], targetYear: year, privacyConsent: true }, date);
    const samples = publicSamplePassages('annual', date);
    assert.equal(samples.length, 7);
    const monthly = reports.book.split('id="year-months"')[1].split('id="part-4"')[0];
    for (const { comparison: { rows, selected } } of samples) {
      assert.equal(rows.length, 12);
      if (year === 2027) assert.equal(selected.length, 2);
      for (const row of rows) {
        const card = monthly.split('<h4>' + row.m + '월</h4>')[1].split('</article>')[0];
        assert.ok(card.includes('<em>' + row.name.replace(/운$/, '') + '</em><b>' + row.score + '</b>'));
        if (selected.includes(row)) assert.ok(monthly.includes(row.text));
      }
    }
  }
});
