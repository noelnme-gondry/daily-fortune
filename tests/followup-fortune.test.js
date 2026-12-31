import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { addDays, branchRels } from '../src/engine/core.js';
import { dayPillar } from '../src/engine/calendar.js';
import { compat } from '../src/engine/compat.js';
import { day, week, month, year, yearMonths } from '../src/engine/fortune.js';
import { publishedDay } from '../src/domain/published-day.js';
import { addStageNotes, laterMonths, stageNote } from '../src/domain/life-stage.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { sourceSlots, tojeongPlain } from '../src/domain/tojeong-plain.js';

const profile = { y: 1993, m: 6, d: 7, gender: 'F', calendar: 'solar', time: '14:30' };
const start = { y: 2027, m: 3, d: 7 };

test('주말이 얼마 남지 않아도 두 사람의 일지·연지와 충인 날짜는 추천하지 않는다', () => {
  const a = buildChart(profile), b = buildChart({ ...profile, y: 1990, d: 8, gender: 'M' });
  for (const [p, q] of [[a,b],[b,a]]) {
    const dec = { y: 2026, m: 12, d: 23 };
    assert.deepEqual(compat(p, q, dec).events.weddingDates.map(row => row.date.d), [27]);
    const dates = compat(p, q, { ...dec, m: 1 }).events.weddingDates;
    assert.equal(dates.length, 6);
    for (const row of dates) for (const person of [p, q]) for (const key of ['day', 'year']) {
      assert.ok(!branchRels(row.pillar.b, person.pillars[key].b).includes('충'));
    }
  }
});

test('원문의 이익 부정과 외출·노력에 딸린 반대 조건을 구분한다', () => {
  for (const [code, m] of [['261',6],['332',7]]) {
    const row = tojeongPlain({ code, targetYear: 2027, period: { start, end: start } }, READINGS[code]).months[m-1];
    assert.ok(row.themes.includes('재물'));
    assert.match(row.line, /남의 말.*실속을 얻기 어렵/);
    assert.doesNotMatch(row.line, /이득이 생기|수입을 늘|재물운이 좋은/);
  }
  assert.equal(sourceSlots(READINGS[212].months[9]).funds, 'outside');
  assert.equal(sourceSlots(READINGS[421].months[12]).funds, 'modest');
  assert.equal(sourceSlots('이익이 없지 않다.').funds, null);
  assert.equal(sourceSlots('이익이 없으면 그만두라.').funds, null);
});

test('학생의 금전운은 용돈과 준비물로 설명하고 점수·비교 날짜는 보존한다', () => {
  const chart = buildChart({ ...profile, y: 2021, m: 2, d: 20 });
  const reports = [day(chart, start), week(chart, start, { today: start, published: true }),
    month(chart, 2027, 3, { today: start, published: true }), year(chart, 2027, 'this', { today: start })];
  const adult = /거래처|거래|세금|공과금|급여|월급|납품|매출|직장 상사|직원|임대료|계약서/;
  for (const r of reports) {
    const scores = () => r.cats.map(cat => [cat.key, cat.score, cat.dates]);
    const before = scores();
    addStageNotes(chart, start, r);
    assert.deepEqual(scores(), before);
    assert.doesNotMatch(JSON.stringify(r.cats), adult);
  }
  const story = publishedDay(chart, reports[0]);
  assert.doesNotMatch(JSON.stringify(story), adult);
  assert.match(story[1].reason, /식신.*편관/);
  assert.match(story[1].headline, /용돈/);
  assert.ok(story.every(row => row.scene && row.action));
  assert.match(story[1].change, /52점/);
  for (const row of laterMonths(chart, start, yearMonths(chart, start.y))) assert.doesNotMatch(row.text, adult);
});

test('지지별 짧은 조언은 생일과 해의 경계를 넘어도 14일 이내 반복되지 않는다', () => {
  for (const y of [2015, 1955]) for (let dm = 0; dm < 10; dm++) {
    const chart = { dm, birth: { y, m: 1, d: 2 }, key: 'chart-' + dm };
    const seen = new Map();
    for (let i = 0; i < 60; i++) {
      const date = addDays({ y: 2026, m: 12, d: 12 }, i);
      const r = { kind: 'day', date, pillar: dayPillar(date), cats: ['career', 'money', 'love'].map(key => ({ key, score: i % 3 ? 55 : 65 })) };
      addStageNotes(chart, date, r);
      assert.equal(r.cats.filter(c => c.stage).length, y === 2015 ? 3 : 2);
      for (const { stage } of r.cats) if (stage) {
        assert.ok(!seen.has(stage.text) || i - seen.get(stage.text) > 14, stage.text);
        seen.set(stage.text, i);
      }
    }
  }
});

test('일요일의 주간 보조 문장은 이미 지난 날의 최고점 대신 일요일을 따른다', () => {
  const chart = buildChart({ ...profile, y: 1955 });
  const w = week(chart, start, { today: start, published: true });
  addStageNotes(chart, start, w);
  for (const cat of w.cats.filter(c => c.stage)) {
    assert.deepEqual(cat.stage, stageNote(chart, start, w.days.at(-1).pillar, cat.key, cat.score));
  }
});

test('토정비결은 반기 차이가 작거나 양쪽이 같은 경우에도 실제 분포를 설명한다', () => {
  const checked = new Set();
  for (const [code, reading] of Object.entries(READINGS)) {
    const { months, summary } = tojeongPlain({ code, targetYear: 2027, period: { start, end: start } }, reading);
    const diff = tone => months.reduce((n, row) => n + (row.tone === tone ? row.m > 6 ? 1 : -1 : 0), 0);
    const shift = diff('good') - diff('low');
    if (Math.abs(shift) > 1) continue;
    const expected = shift > 0 ? '하반기가 조금 더 수월' : shift < 0 ? '상반기가 조금 더 수월'
      : diff('good') === 0 ? '두 시기에 각각 같' : diff('good') > 0 ? '하반기에 좋은 달과' : '상반기에 좋은 달과';
    checked.add(expected);
    assert.ok(summary[1].includes(expected), code);
  }
  assert.equal(checked.size, 5);
});
