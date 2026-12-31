import test from 'node:test';
import assert from 'node:assert/strict';
import { studentTojeongLine } from '../src/content/student-book.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { tojeongPlain } from '../src/domain/tojeong-plain.js';
import { studentEdition } from '../src/content/student-editions.js';
import { editionIds } from '../src/content/editions.js';
import { buildChart } from '../src/engine/chart.js';
import { editionComparison } from '../src/domain/edition-comparison.js';
import { editionPlan, worksheet } from '../src/domain/editions.js';
import { editionSheets } from '../src/site/questions.js';
import { createFortuneReport, renderReading } from '../src/server/fortune-report.js';
import { personalSample, dailyQuestions } from '../src/client/questions.js';

const today = { y: 2027, m: 6, d: 30 };
const person = { y: 2018, m: 12, d: 30, gender: 'F', calendar: 'solar', name: '진아', timeMode: 'exact', time: '14:30' };
const read = (productId, profile = person) => createFortuneReport({
  productId, people: [profile], privacyConsent: true, targetYear: 2027, tojeongYear: 2027,
}, today);
const adult = /이직|취업|직원|납품|급여|의뢰|정산|거래처|부업|퇴근|월급|계약|이력서|연봉|월세|업무|매출|주문|단가|세금|공과금|출근|상사|결혼|재혼|연인|술자리|대출|undefined|NaN/;
const clean = html => html.replace(/<style[^]*?<\/style>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');

test('학생의 일곱 무료 비교와 강화판은 질문·근거·행동과 실제 점수를 공유한다', t => {
  t.mock.method(Date, 'now', () => Date.UTC(2027, 5, 30));
  const chart = buildChart(person), offers = [];
  dailyQuestions({ querySelector: () => ({ insertAdjacentHTML: (_, offer) => offers.push(offer) }) }, chart, today);
  for (const id of editionIds) {
    const { reports: { book }, normalized, summary } = read(id);
    const target = {}, spec = studentEdition(id);
    personalSample({ querySelector: () => target }, id, person);
    assert.equal(renderReading(normalized, today, undefined, true).summary, summary);
    const comparison = editionComparison(id, chart, today);
    assert.ok(offers.some(html => html.includes(spec.title)), id);
    assert.ok(book.includes('data-student') && book.includes(spec.title), id);
    for (const line of [...spec.pair, comparison.cause, comparison.advice]) {
      assert.ok(target.innerHTML.includes(line) && book.includes(line), id + ' ' + line);
    }
    assert.doesNotMatch(clean(book + summary + target.innerHTML), adult, id);
    if (id === 'career') {
      assert.equal(book.split('class="d-map">')[1].split('</section>')[0].match(/<div class=/g).length, 24);
      continue;
    }
    const rows = JSON.parse(book.match(/data-windows="([^"]+)"/)[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
    assert.deepEqual(rows.map(x => x.scores), editionPlan(id, chart, today).months.map(x => x.scores));
    assert.doesNotMatch(JSON.stringify(rows), adult, id);
    assert.equal(book.match(/<article data-case>/g).length, 3);
    for (const [label] of spec.stages) assert.ok(book.includes(label), label);
  }
});

test('학생 가상 견본은 같은 생일로 산 책에서 가져온다', () => {
  const sample = { calendar: 'solar', y: today.y - 12, m: 4, d: 22, gender: 'M', noTime: true };
  for (const id of editionIds) {
    const book = read(id, sample).reports.book;
    const [[, flow], [, note]] = editionSheets(id, today, true);
    const passages = [...(flow + note).matchAll(/<(p|blockquote|li)\b[^>]*>([^<]+)<\/\1>/g)].map(m => m[2]);
    assert.ok(passages.length >= 5, id);
    for (const text of passages) assert.ok(book.includes(text), id + ' ' + text);
  }
});

test('학생판의 용돈·차비 도구와 스무 번째 생일 경계', () => {
  const money = (...values) => worksheet('money', values, '', studentEdition('money'));
  assert.match(money(10000, 3000, 7)[1], /하루에 1,000원/);
  assert.match(money(100, 300, 2)[0], /200원 부족/);
  assert.equal(money(100, 30, 0), null);
  assert.equal(money(100, 30, 1.5), null);
  assert.deepEqual(worksheet('move', [5000, 4000, 20, 25, 10], '', studentEdition('move')),
    ['한 달 차비가 1,000원 줄어요', '한 달 이동 시간이 50분 늘어요']);
  assert.ok(read('money', { ...person, y: 2007, m: 7, d: 1 }).reports.book.includes('data-student'));
  assert.ok(!read('money', { ...person, y: 2007, m: 6, d: 30 }).reports.book.includes('data-student'));
});

test('학생 운세책에는 용돈과 친구 이야기를 싣고 현재의 일정을 직장 생활로 해석하지 않는다', () => {
  const parts = read('bundle').reports.book.split('id="part-');
  assert.ok(parts[0].includes('data-student'));
  assert.match(clean(parts[1]), /용돈/);
  assert.match(clean(parts[1]), /친구와 마음 나누기/);
  assert.doesNotMatch(clean(parts[1] + parts[3]), adult);
  assert.match(clean(parts[3]), /6월 30일부터 연말까지/);
});


test('학생 토정비결은 144괘의 문장과 뜻을 구별하고 이익이 없는 달을 수익으로 뒤집지 않는다', () => {
  const translated = new Map();
  for (const [code, reading] of Object.entries(READINGS)) {
    const original = tojeongPlain({ code, period: { start: {}, end: {} } }, reading);
    const months = original.months.map(m => studentTojeongLine(m.line));
    assert.equal(new Set(months).size, 12);
    for (const text of [...original.summary, ...original.months.map(m => m.line), ...original.themes.map(t => t.text)]) {
      const lines = text.split(/(?<=[.!?])\s+/);
      const result = studentTojeongLine(text).split(/(?<=[.!?])\s+/);
      assert.equal(lines.length, result.length, code);
      for (const [i, line] of result.entries()) {
        assert.ok(line && (!translated.has(line) || translated.get(line) === lines[i]), line);
        assert.doesNotMatch(line, /수입|납품|정산|거래|직원|세금|대출|운전|계약|할부|입금|승진/);
        translated.set(line, lines[i]);
      }
    }
    if (code === '261') assert.doesNotMatch(months[5], /이득이 생기|돈이 들어|돈이 늘/);
  }
});
