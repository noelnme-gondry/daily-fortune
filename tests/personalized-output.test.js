import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { addDays, isoDate } from '../src/engine/core.js';
import { day, week, yearMonths } from '../src/engine/fortune.js';
import { publishedDay } from '../src/domain/published-day.js';
import { addStageNotes, laterMonths } from '../src/domain/life-stage.js';
import { counterGuards } from '../src/content/counter-guards.js';
import { tojeongPlain } from '../src/domain/tojeong-plain.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { createFortuneReport } from '../src/server/fortune-report.js';

const person = { calendar: 'solar', y: 1955, m: 6, d: 7, gender: 'F', time: '14:30' };
const march = { y: 2027, m: 3, d: 1 };

test('만 65세 이상 일간은 같은 카드와 앞뒤 14일의 장면·행동을 발행 직전에 구분한다', () => {
  const c = buildChart(person);
  const history = new Map();
  const output = [];
  for (let i = 0; i < 65; i++) {
    const date = addDays(march, i);
    const stories = publishedDay(c, day(c, date));
    output.push(stories);
    for (const [index, story] of stories.entries()) {
      const { headline, scene, action } = story;
      assert.equal(new Set([headline, scene, action]).size, 3, isoDate(date) + ' ' + index);
      if (index !== 0 && index !== 6) continue;
      for (const line of [scene, action]) {
        assert.ok(line && i - (history.get(line) ?? -99) > 14, isoDate(date) + ' ' + line);
        history.set(line, i);
      }
    }
  }
  const fresh = buildChart(person);
  for (const i of [64, 29, 0]) {
    const date = addDays(march, i);
    assert.deepEqual(publishedDay(fresh, day(fresh, date)), output[i]);
  }
});

test('60일 구간이 바뀌어도 같은 분야의 보조 조언은 14일 안에 다시 쓰지 않는다', () => {
  const c = buildChart({ ...person, y: 1993 });
  const guards = new Set(Object.values(counterGuards).flat(6));
  const seen = new Map();
  for (let i = 0; i < 65; i++) {
    const date = addDays(march, i);
    publishedDay(c, day(c, date)).forEach(({ action }, field) => {
      for (const line of action.split(/(?<=[.?!])\s+/)) {
        if (!guards.has(line)) continue;
        const id = field + line;
        assert.ok(i - (seen.get(id) ?? -99) > 14, isoDate(date) + ' ' + line);
        seen.set(id, i);
      }
    });
  }
  assert.ok(seen.size > 20);
});

test('총운과 연간 카드가 실제로 고른 분야에 맞춰 연령별 풀이를 쓴다', () => {
  const c = buildChart({ ...person, y: 1950, m: 3, d: 14, time: null });
  const date = { y: 2026, m: 12, d: 29 };
  const report = day(c, date);
  addStageNotes(c, date, report);
  assert.equal(report.focusKey, 'study');
  assert.match(report.overall.headline, /공부|배움|자료|기억/);
  assert.match(report.overall.outlook, /배운|배우|배움|익히/);
  assert.doesNotMatch(report.overall.outlook, /운동|시험|합격/);
  const annual = yearMonths(c, 2026);
  const scores = annual.map(m => m.score);
  laterMonths(c, date, annual);
  assert.deepEqual(annual.map(m => m.score), scores);
  assert.doesNotMatch(annual.map(m => m.text).join(' '), /거래처|시험|미뤄 둔 과제/);
  for (const m of annual) if (m.worst) assert.ok(m.text.includes(m.worst.name + '(' + m.worst.score + '점)'), m.text);
});

test('주간 조언은 남은 요일에서 최고점과 최저점을 찾는다', () => {
  const date = { ...march, d: 2 };
  for (const birth of [{ y: 1979, m: 7, d: 27, time: '11:37' }, { y: 2006, m: 10, d: 7, time: '17:08' }]) {
    const c = buildChart({ ...person, ...birth });
    const r = week(c, date, { published: true, today: date });
    const health = r.cats.find(cat => cat.key === 'health');
    assert.doesNotMatch(health.text, / (엔 |이에요|에 가장|은 물론)/);
    if (birth.y === 1979) assert.match(health.text, /가장 좋은 날은 목요일/);
  }
});

test('같은 궁합 설명은 두 사람의 공통점으로 한 번만 싣는다', () => {
  const people = [{ ...person, y: 1980, m: 1, d: 1 }, { ...person, y: 1991, m: 10, d: 20, gender: 'M' }];
  const { html } = createFortuneReport({ productId: 'compatibility', people, privacyConsent: true }, march);
  assert.match(html, /두 사람이 비슷하게 받아들이는 상황/);
  assert.equal(html.split('대화할 힘이 없는데 바로 답을 원할 때').length, 2);
});

test('토정비결의 부정어·조건절을 구분하고 반기별 길흉 횟수를 함께 알린다', () => {
  const plain = code => tojeongPlain({ code, targetYear: 2027, period: { start: march, end: march } }, READINGS[code]);
  const row = plain('123').months[4];
  assert.equal(row.tone, 'low');
  assert.match(row.line, /돈을 마련하기는 어렵/);
  assert.match(plain('422').months[2].line, /돈을 마련하기는 어렵/);
  assert.match(plain('551').months[10].line, /작은 수입/);
  assert.match(plain('763').months[8].line, /돈을 마련하기는 어렵/);
  const savings = plain('841').months[3];
  assert.notEqual(savings.tone, 'good');
  assert.match(savings.line, /돈을 모으기는 쉽지/);
  assert.ok(!plain('112').months[3].themes.includes('건강'));
  for (const code of Object.keys(READINGS)) {
    const { months, summary } = plain(code);
    for (const [i, name] of ['상반기', '하반기'].entries()) {
      const count = tone => months.slice(i * 6, i * 6 + 6).filter(m => m.tone === tone).length;
      assert.ok(summary[1].includes(name + '에는 좋은 달이 ' + count('good') + '달, 조심할 달이 ' + count('low') + '달'), code);
    }
  }
});
