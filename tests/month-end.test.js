import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { month } from '../src/engine/fortune.js';
import { monthView } from '../src/client/views.js';
import { withLanguage } from '../src/i18n/runtime.js';

const chart = buildChart({ calendar: 'solar', gender: 'M', y: 1990, m: 5, d: 15, time: '12:00' });

test('월말 6일부터는 남은 날짜만 별도 비교하고 기존 월간 순위와 점수를 유지한다', () => {
  const current = d => month(chart, 2027, 3, { today: { y: 2027, m: 3, d } });
  const week = current(25);
  assert.equal(week.upcoming, true);
  assert.equal(week.remainingDays, undefined);
  assert.ok([...week.goodDays, ...week.badDays].every(day => day.date.d >= 25));
  const full = month(chart, 2027, 3, { today: { y: 2027, m: 4, d: 30 } });
  assert.equal(full.remainingDays, undefined);
  for (let d = 26; d <= 31; d++) {
    const result = current(d);
    const expected = full.days.filter(day => day.date.d >= d).sort((a, b) => b.score - a.score || a.date.d - b.date.d);
    assert.deepEqual(result.remainingDays, expected);
    assert.deepEqual(result.goodDays, full.goodDays);
    assert.deepEqual(result.badDays, full.badDays);
    assert.equal(result.score, full.score);
  }
});

test('윤년 2월 말일에도 남은 하루를 영어로 구분해서 보여준다', () => {
  withLanguage('en', () => {
    const today = { y: 2028, m: 2, d: 29 };
    const result = month(chart, 2028, 2, { today });
    assert.deepEqual(result.remainingDays.map(day => day.date), [today]);
    assert.match(monthView(result, today), /Today · last day of the month/);
  });
});
